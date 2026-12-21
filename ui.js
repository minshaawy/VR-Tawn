// Shared interface for every scene: VR dialogue panel, talk button, end card, laser pointers, snap turn and teleport,
// plus small helpers for the 2D page (icons, language).
//
// Sizes follow Meta's Horizon OS design guidance. Everything on a VR panel is laid out in dp and shown at an angular size:
//   48dp = 3 degrees (Meta's minimum target), 60dp+ for main controls used with hands, at least 16dp (1 degree) between targets,
//   content about 1 m away and a little below eye level, no pure black or white surfaces, no thin or italic text.
const DIST = 1.1;                                   // metres from the eyes to a panel
const DP = 2 * DIST * Math.tan(Math.PI / 120) / 48; // metres per dp at DIST: 48dp covers 3 degrees
const PX = 1.75;                                    // canvas pixels per dp (about 28 per degree, a little above what a Quest 3 shows)

export const THEMES = {
  tawuniya: { bg: '#221C34', line: '#51467A', fill: '#3B3068', hover: '#6B47F5', press: '#5433D1', accent: '#8A6BFF', soft: '#CFC6FF', laser: '#B9A8FF' },
  carehub: { bg: '#142B22', line: '#33614E', fill: '#1E4C3A', hover: '#1F7A58', press: '#155C42', accent: '#2FB48A', soft: '#BFEBD6', laser: '#9FE6C7' },
};
const TEXT = '#F4F2FA', DIM = '#C2BCD2', DANGER = '#C93643', DANGER_PRESS = '#A32833';
const FONT = 'Tajawal, system-ui, sans-serif';

// ------------------------------------------------------------ canvas panel ---
// A panel that is as tall as its content. draw(g, W) works in dp and returns the height it used.
// Turn a flat direction to the right until a panel (half width `half`, as a slope) clears the face of someone `gap` metres away
const UP = { x: 0, y: 1, z: 0 };
function toSide(dir, half, gap) { return dir.applyAxisAngle(UP, -(Math.atan(half) + Math.atan(0.17 / Math.max(gap, 0.5)))); }
export function makePanel(THREE, scene, W, maxH, order = 10) {
  const cnv = document.createElement('canvas'); cnv.width = Math.round(W * PX); cnv.height = Math.round(maxH * PX);
  const g = cnv.getContext('2d');
  const tex = new THREE.CanvasTexture(cnv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, fog: false, depthTest: false, depthWrite: false }));
  mesh.renderOrder = order;
  const anchor = new THREE.Group(); anchor.visible = false; anchor.add(mesh); scene.add(anchor);   // the anchor is the top edge of the panel
  const p = {
    anchor, mesh, W, h: maxH, rects: [], g,
    render(draw) {
      g.setTransform(PX, 0, 0, PX, 0, 0); g.clearRect(0, 0, W, maxH);
      p.rects = [];
      p.h = Math.min(maxH, draw(g, W));
      mesh.scale.set(W * DP, p.h * DP, 1); mesh.position.y = -p.h * DP / 2;
      tex.repeat.y = p.h / maxH; tex.offset.y = 1 - p.h / maxH;
      tex.needsUpdate = true;
    },
    // What the laser is on. Half of the gap around each button counts as the button, so targets are bigger than they look.
    at(uv) {
      const x = uv.x * W, y = (1 - uv.y) * p.h, s = 8;
      return p.rects.find(r => x >= r.x - s && x <= r.x + r.w + s && y >= r.y - s && y <= r.y + r.h + s) || null;
    },
  };
  mesh.userData.panel = p;
  return p;
}
export const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
export function wrapText(g, text, maxW) {
  const lines = []; let cur = '';
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    const t = cur ? cur + ' ' + w : w;
    if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
function surface(g, W, h, T) {
  g.fillStyle = T.bg; box(g, 0, 0, W, h, 32); g.fill();
  g.strokeStyle = T.line; g.lineWidth = 2; box(g, 1, 1, W - 2, h - 2, 31); g.stroke();
}
function button(g, r, { fill, stroke, hot, down }) {
  const k = down ? 3 : 0;   // a pressed button sinks in a little
  g.fillStyle = fill; box(g, r.x + k, r.y + k, r.w - 2 * k, r.h - 2 * k, 20); g.fill();
  g.strokeStyle = hot ? TEXT : stroke; g.lineWidth = hot ? 3 : 2; g.stroke();
}
const images = {};
export function image(src) { if (src && !images[src]) { const i = new Image(); i.src = src; images[src] = i; } return images[src]; }
function picture(g, src, x, y, w, h) {   // fitted inside the box
  const i = image(src); if (!i || !i.complete || !i.naturalWidth) return false;
  const s = Math.min(w / i.naturalWidth, h / i.naturalHeight), iw = i.naturalWidth * s, ih = i.naturalHeight * s;
  g.drawImage(i, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); return true;
}
function avatar(g, src, x, y, d, ring) {
  g.save(); g.beginPath(); g.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2); g.fillStyle = '#E6E3EE'; g.fill(); g.clip();
  picture(g, src, x, y, d, d); g.restore();
  g.strokeStyle = ring; g.lineWidth = 3; g.beginPath(); g.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2); g.stroke();
}

// --------------------------------------------------------------- dialogue ---
// Mirrors the page's dialogue (#docname, #line, #options ...), so the story code is the same in the browser and in VR.
export function dialogUI({ THREE, scene, camera, theme = THEMES.tawuniya, characters, lang, talking, nearest, startDialog, endDialog }) {
  const T = theme, $ = id => document.getElementById(id);
  const panel = makePanel(THREE, scene, 640, 860), prompt = makePanel(THREE, scene, 440, 108), end = makePanel(THREE, scene, 720, 560, 11);
  for (const c of characters) image(c.avatar);
  let hover = null, down = false, sig = '', psig = '', esig = '', last = 0;
  const eye = new THREE.Vector3(), v = new THREE.Vector3(), right = new THREE.Vector3();
  const same = id => hover != null && hover === id;

  function draw(g, W) {
    const rtl = lang() === 'ar', P = 32, X = rtl ? W - P : P;
    const opts = [...document.querySelectorAll('#options button')], you = $('you'), says = $('line').dataset.full || $('line').textContent;
    g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = rtl ? 'right' : 'left'; g.textBaseline = 'middle';
    // measure first, so the background can be painted as tall as the content
    g.font = `500 28px ${FONT}`; const lines = wrapText(g, says, W - 2 * P);
    g.font = `500 20px ${FONT}`; const youLines = you.style.display !== 'none' && you.textContent ? wrapText(g, you.textContent, W - 2 * P) : [];
    g.font = `700 24px ${FONT}`; const rows = opts.map(b => wrapText(g, b.textContent, W - 2 * P - 48));
    const textTop = P + 72 + 20 + (youLines.length ? youLines.length * 28 + 8 : 0);
    let y = textTop + Math.max(lines.length, 2) * 42 + 20;
    const btns = rows.map((ls, i) => { const h = Math.max(64, 28 + ls.length * 34), r = { id: i, x: P, y, w: W - 2 * P, h, el: opts[i] }; y += h + 16; return r; });
    const H = y + (btns.length ? 8 : 0) + 6 + 28;
    surface(g, W, H, T);
    const A = 72, ax = rtl ? W - P - A : P, tx = rtl ? ax - 20 : ax + A + 20;
    avatar(g, $('avatar').getAttribute('src'), ax, P, A, T.accent);
    g.fillStyle = TEXT; g.font = `800 28px ${FONT}`; g.fillText($('docname').textContent, tx, P + 24);
    g.fillStyle = DIM; g.font = `500 20px ${FONT}`; g.fillText($('docrole').textContent, tx, P + 54);
    const c = { id: 'end', x: rtl ? P : W - P - 116, y: P + 4, w: 116, h: 64 };
    button(g, c, { fill: same('end') ? (down ? DANGER_PRESS : DANGER) : T.fill, stroke: T.line, hot: same('end'), down: same('end') && down });
    g.fillStyle = TEXT; g.font = `700 22px ${FONT}`; g.textAlign = 'center'; g.fillText(rtl ? 'إنهاء' : 'End', c.x + c.w / 2, c.y + c.h / 2 + 2);
    g.textAlign = rtl ? 'right' : 'left';
    panel.rects.push(c, ...btns);
    let ty = P + 72 + 20 + 14;
    g.fillStyle = T.soft; g.font = `500 20px ${FONT}`; for (const l of youLines) { g.fillText(l, X, ty); ty += 28; }
    g.fillStyle = TEXT; g.font = `500 28px ${FONT}`; lines.forEach((l, i) => g.fillText(l, X, textTop + 21 + i * 42));
    btns.forEach((r, i) => {
      const hot = same(i), muted = opts[i].classList.contains('muted');
      button(g, r, { fill: hot ? (down ? T.press : T.hover) : muted ? T.bg : T.fill, stroke: muted ? T.line : T.accent, hot, down: hot && down });
      g.fillStyle = TEXT; g.font = `700 24px ${FONT}`;
      rows[i].forEach((l, k) => g.fillText(l, rtl ? r.x + r.w - 24 : r.x + 24, r.y + r.h / 2 + 2 + (k - (rows[i].length - 1) / 2) * 34));
    });
    const steps = [...document.querySelectorAll('#steps i')], sw = (W - 2 * P - 12 * (steps.length - 1)) / steps.length;
    steps.forEach((s, i) => { g.fillStyle = s.classList.contains('on') ? T.accent : T.line; box(g, rtl ? W - P - sw - i * (sw + 12) : P + i * (sw + 12), H - 28, sw, 6, 3); g.fill(); });
    return H;
  }
  function drawPrompt(g, W) {
    const H = 108, hot = same('talk'), rtl = lang() === 'ar', r = { id: 'talk', x: 2, y: 2, w: W - 4, h: H - 4 };
    button(g, r, { fill: hot ? (down ? T.press : T.accent) : T.hover, stroke: T.soft, hot, down: hot && down });
    g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = TEXT;
    let s = 28; do g.font = `800 ${s--}px ${FONT}`; while (g.measureText(nearest().prompt[lang()] || nearest().prompt.ar).width > W - 40 && s > 18);
    g.fillText(nearest().prompt[lang()] || nearest().prompt.ar, W / 2, 40);
    g.font = `500 20px ${FONT}`; g.fillText(rtl ? 'وجّه الليزر واضغط، أو زر A' : 'Point and press, or button A', W / 2, 76);
    prompt.rects.push(r);
    return H;
  }
  let card = null;
  function drawEnd(g, W) {
    const rtl = lang() === 'ar', P = 40, H = 560;
    surface(g, W, H, T);
    g.fillStyle = '#E9E6F0'; box(g, W / 2 - 170, P, 340, 150, 24); g.fill();
    picture(g, card.logo, W / 2 - 145, P + 15, 290, 120);
    g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = TEXT; g.font = `800 28px ${FONT}`;
    let y = P + 150 + 44; g.direction = dirOf(card.title()); for (const l of wrapText(g, card.title(), W - 2 * P)) { g.fillText(l, W / 2, y); y += 40; }
    g.fillStyle = DIM; g.font = `500 20px ${FONT}`; y += 4; g.direction = dirOf(card.sub()); for (const l of wrapText(g, card.sub(), W - 2 * P)) { g.fillText(l, W / 2, y); y += 30; }
    const n = card.buttons.length, bw = (W - 2 * P - 16 * (n - 1)) / n;
    card.buttons.forEach((el, i) => {
      const id = 'card' + i, hot = same(id), k = rtl ? n - 1 - i : i, r = { id, x: P + k * (bw + 16), y: H - P - 68, w: bw, h: 68, el };
      button(g, r, { fill: hot ? (down ? T.press : T.accent) : i ? T.fill : T.hover, stroke: T.line, hot, down: hot && down });
      g.fillStyle = TEXT; g.font = `700 24px ${FONT}`; g.fillText(el.textContent, r.x + r.w / 2, r.y + 36); end.rects.push(r);
    });
    return H;
  }
  // Beside the person you are talking to, on their right as you see them, a little below eye level: turning the head
  // sideways is easier than looking down, and nobody is covered. Closer people get a nearer panel at the same angular size.
  // A character with `look` is showing a screen there: the panel sits under the
  // screen, clear of the person (its bottom is taken as 0.95 m below `lookY`) as far as the floor allows.
  let topY = 0;
  const placedFrom = new THREE.Vector3();
  function place(c) {
    camera.getWorldPosition(eye); placedFrom.copy(eye);
    v.set(c.group.position.x - eye.x, 0, c.group.position.z - eye.z); const gap = v.length(); v.normalize();
    const d = Math.max(0.85, Math.min(DIST, gap - 0.45)), a = panel.anchor;
    const under = (y, far) => eye.y + (y - eye.y) * d / Math.max(far, d);   // height at the panel that looks lower than y, `far` away
    topY = eye.y + 0.06 * d;
    if (c.look) {
      right.set(c.look[0] - eye.x, 0, c.look[1] - eye.z); const far = right.length();
      v.copy(right).normalize();
      topY = Math.min(eye.y - 0.17 * d, under((c.lookY ?? 1.75) - 0.95, far));
    } else toSide(v, panel.W * DP / 2 / DIST, gap);
    a.position.copy(eye).addScaledVector(v, d); a.position.y = NaN;
    a.scale.setScalar(d / DIST); a.visible = true; sig = '';
  }
  // The height depends on how tall the panel turned out: its bottom never goes lower than 0.45 m above the floor.
  // Its middle faces the eyes, so a low panel is not seen at a slant.
  function settle() {
    const a = panel.anchor, tall = panel.h * DP * a.scale.y, y = Math.max(topY, 0.45 + tall);
    a.position.y = y; a.lookAt(placedFrom.x, y + Math.max(0.22, placedFrom.y - y + tall / 2), placedFrom.z);
  }
  const api = {
    preview: false,   // draw the VR panels without a headset (tests)
    get targets() { return [panel, prompt, end].filter(p => p.anchor.visible).map(p => p.mesh); },
    hideDialog() { panel.anchor.visible = false; },
    showEnd(c) {
      card = c; camera.getWorldPosition(eye); camera.getWorldDirection(v); v.y = 0; v.normalize();
      end.anchor.position.copy(eye).addScaledVector(v, DIST); end.anchor.position.y = eye.y + 0.12;
      end.anchor.lookAt(eye.x, end.anchor.position.y, eye.z); end.anchor.visible = true; esig = '';
    },
    hideEnd() { end.anchor.visible = false; },
    update(inXR, t) {
      if (!inXR && !api.preview) { panel.anchor.visible = prompt.anchor.visible = end.anchor.visible = false; return; }
      const state = `${lang()}|${hover}|${down}`, c = talking(), n = nearest();
      if (end.anchor.visible) { const s = state + card.title() + (image(card.logo)?.complete); if (s !== esig) { esig = s; end.render(drawEnd); } }
      if (c) {
        camera.getWorldPosition(eye);
        if (!panel.anchor.visible || eye.distanceTo(panel.anchor.position) > 1.9) place(c);   // follow only if you really walk away
        const s = [state, $('docname').textContent, $('you').textContent, $('you').style.display, $('line').dataset.full || $('line').textContent,
          image($('avatar').getAttribute('src'))?.complete, ...[...document.querySelectorAll('#options button')].map(b => b.textContent),
          ...[...document.querySelectorAll('#steps i')].map(i => i.className)].join('|');
        if (s !== sig && t - last > 0.05) { sig = s; last = t; panel.render(draw); }
        settle();
      } else panel.anchor.visible = false;
      prompt.anchor.visible = !c && !!n && !end.anchor.visible;
      if (prompt.anchor.visible) {
        const s = state + n.key; if (s !== psig) { psig = s; prompt.render(drawPrompt); }
        // at chest height in front of the person, always the same angular size
        camera.getWorldPosition(eye); v.set(n.group.position.x - eye.x, 0, n.group.position.z - eye.z);
        const d = Math.max(0.6, v.length() - 0.4); v.normalize();
        prompt.anchor.position.copy(eye).addScaledVector(v, d); prompt.anchor.position.y = eye.y - 0.27 * d;
        prompt.anchor.scale.setScalar(d / DIST); prompt.anchor.lookAt(eye.x, prompt.anchor.position.y + 0.15 * d, eye.z);
      }
    },
    hit: h => h.object.userData.panel.at(h.uv)?.id ?? null,
    setHover(id, pressed) { hover = id ?? null; down = !!pressed; },
    press(id) {
      if (id === 'talk') { if (nearest() && !talking()) startDialog(nearest()); return; }
      if (id === 'end') { endDialog(); return; }
      [...panel.rects, ...end.rects].find(r => r.id === id)?.el?.click();
    },
  };
  return api;
}

// ------------------------------------------------- lasers, turn, teleport ---
// targets(): meshes the laser can hit. resolve(hit): what is under it (any value) or null. press(target): do it.
// turn(angle) adds to the visitor's yaw; collide(x, z) keeps them out of walls. Leave both out in seated scenes that only look around.
export function xrControls({ THREE, renderer, scene, rig, camera, color = '#B9A8FF', targets, resolve, onHover, press, turn, collide, canMove = () => true }) {
  const ray = new THREE.Raycaster(), m = new THREE.Matrix4(), v = new THREE.Vector3(), o = new THREE.Vector3(), head = new THREE.Vector3();
  let actx = null;
  function blip(freq, dur, vol) {   // short click so every press and hover is heard, also when hands are used (no vibration)
    try {
      actx = actx || new AudioContext(); const t = actx.currentTime, osc = actx.createOscillator(), gain = actx.createGain();
      osc.frequency.setValueAtTime(freq, t); osc.frequency.exponentialRampToValueAtTime(freq * 0.7, t + dur);
      gain.gain.setValueAtTime(vol, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(actx.destination); osc.start(t); osc.stop(t + dur);
    } catch (e) {}
  }
  const buzz = (c, k, ms) => { try { c.userData.src?.gamepad?.hapticActuators?.[0]?.pulse(k, ms); } catch (e) {} };
  let down = null;
  const ctls = [0, 1].map(i => {
    const c = renderer.xr.getController(i);
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -0.04), new THREE.Vector3(0, 0, -1)]);
    const k = new THREE.Color(color);
    geo.setAttribute('color', new THREE.Float32BufferAttribute([k.r, k.g, k.b, 0.9, k.r, k.g, k.b, 0.25], 4));   // fades out with distance
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, toneMapped: false, depthWrite: false }));
    line.renderOrder = 12; c.add(line);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.08, 4, 10), new THREE.MeshBasicMaterial({ color: '#3A3550' }));   // something to hold
    body.rotation.x = Math.PI / 2; c.add(body);
    // the cursor is drawn over the panels, and always looks the same size
    const dot = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color: '#F4F2FA', transparent: true, depthTest: false, toneMapped: false, fog: false }));
    dot.renderOrder = 13; dot.visible = false; scene.add(dot);
    c.userData = { line, dot, target: null, src: null };
    c.addEventListener('connected', e => { c.userData.src = e.data; body.visible = !e.data.hand; c.userData.on = true; });
    c.addEventListener('disconnected', () => { c.userData.src = null; c.userData.on = c.userData.pinch = false; c.userData.target = null; aiming = null; });
    c.addEventListener('selectstart', () => {
      const tg = c.userData.target;
      if (tg == null) c.userData.pinch = !!c.userData.src?.hand; // hands have no thumbstick: pinch on empty space, aim at the floor, let go
      if (tg == null || down) return;
      down = { tg }; blip(620, 0.07, 0.12); buzz(c, 0.6, 30);
      setTimeout(() => { down = null; press(tg); }, 90);   // long enough to see the button go down
    });
    c.addEventListener('selectend', () => { c.userData.pinch = false; });
    rig.add(c);
    return c;
  });
  // Darkens the edge of the view while you glide, which keeps motion comfortable
  const ring = new THREE.RingGeometry(0.34, 1.6, 40, 2), n = ring.attributes.position, a = new Float32Array(n.count * 4);
  for (let i = 0; i < n.count; i++) a[i * 4 + 3] = Math.hypot(n.getX(i), n.getY(i)) > 0.36 ? 1 : 0;
  ring.setAttribute('color', new THREE.BufferAttribute(a, 4));
  const vig = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  vig.position.z = -0.5; vig.renderOrder = 9; vig.visible = false; vig.frustumCulled = false; camera.add(vig);
  // Teleport arc and landing ring
  const ARC = 24, arcGeo = new THREE.BufferGeometry(); arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC * 3), 3));
  const arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color, toneMapped: false, fog: false })); arc.frustumCulled = false; arc.visible = false; scene.add(arc);
  const spot = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, toneMapped: false, fog: false }));
  spot.visible = false; scene.add(spot);
  let armed = true, aiming = null, was = null;
  function snap(angle) {   // turn around your head, not around the middle of the play area
    camera.getWorldPosition(head); const dx = rig.position.x - head.x, dz = rig.position.z - head.z, s = Math.sin(angle), k = Math.cos(angle);
    rig.position.x = head.x + dx * k + dz * s; rig.position.z = head.z - dx * s + dz * k; turn(angle);   // your head stays where it is blip(300, 0.05, 0.05);
  }
  function aim(c) {
    o.setFromMatrixPosition(c.matrixWorld); v.set(0, 0, -1).transformDirection(c.matrixWorld).multiplyScalar(5.5);
    const p = arcGeo.attributes.position; let land = null, x = o.x, y = o.y, z = o.z, vy = v.y;
    for (let i = 0; i < ARC; i++) {
      p.setXYZ(i, x, y, z); if (land) continue;
      const nx = x + v.x * 0.06, ny = y + vy * 0.06, nz = z + v.z * 0.06; vy -= 9.8 * 0.06;
      if (ny <= 0.02) land = [nx, nz];
      x = nx; y = Math.max(ny, 0.02); z = nz;
    }
    p.needsUpdate = true;
    if (land && collide) land = collide(land[0], land[1]);
    aiming = land; arc.visible = true; spot.visible = !!land; if (land) spot.position.set(land[0], 0.03, land[1]);
  }
  return {
    lasers: ctls,
    update(dt, gliding) {
      let hov = null;
      const list = targets();
      for (const c of ctls) {
        const u = c.userData; u.dot.visible = false; u.line.visible = !!u.on;
        if (!u.on) continue;
        m.identity().extractRotation(c.matrixWorld);
        ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(m);
        const hit = list.length ? ray.intersectObjects(list, false)[0] : null, tg = hit ? resolve(hit) : null;
        if (tg != null && tg !== u.target) { blip(900, 0.03, 0.03); buzz(c, 0.2, 12); }
        u.target = tg; u.line.scale.z = hit ? hit.distance : 1.6;
        if (hit) { u.dot.visible = true; u.dot.position.copy(hit.point); u.dot.scale.setScalar(hit.distance * (down ? 0.0045 : 0.0065)); }
        if (tg != null) hov = tg;
      }
      const shown = down ? down.tg : hov;
      onHover(shown, !!down); was = shown;
      const right = ctls.find(c => c.userData.src?.handedness === 'right'), ax = right?.userData.src.gamepad?.axes;
      const sx = ax ? (ax.length >= 4 ? ax[2] : ax[0]) : 0, sy = ax ? (ax.length >= 4 ? ax[3] : ax[1]) : 0;
      if (turn) {
        if (armed && Math.abs(sx) > 0.7 && Math.abs(sy) < 0.6) { armed = false; snap(sx > 0 ? -Math.PI / 6 : Math.PI / 6); }
        else if (Math.abs(sx) < 0.4) armed = true;
      }
      const pinching = ctls.find(c => c.userData.pinch && c.userData.on);
      if (collide && canMove() && pinching) aim(pinching);
      else if (collide && canMove() && right && sy < -0.7 && Math.abs(sx) < 0.6) aim(right);
      else if (aiming || arc.visible) {
        if (aiming && canMove() && sy > -0.3) { camera.getWorldPosition(head); rig.position.x += aiming[0] - head.x; rig.position.z += aiming[1] - head.z; blip(420, 0.08, 0.08); }
        aiming = null; arc.visible = spot.visible = false;
      }
      vig.material.opacity += ((gliding ? 0.85 : 0) - vig.material.opacity) * Math.min(1, dt * 8);
      vig.visible = vig.material.opacity > 0.02;
    },
    stop() { for (const c of ctls) c.userData.dot.visible = false; vig.visible = arc.visible = spot.visible = false; },
  };
}
// Where your head is, measured from the middle of the play area: walls stop your head, not the play area
let headAt = null;
export function headOffset(camera, rig) { headAt ??= camera.position.clone(); camera.getWorldPosition(headAt); return [headAt.x - rig.position.x, headAt.z - rig.position.z]; }
export const WALK_SPEED = 1.4;   // metres a second, a normal walk

// ---------------------------------------------------------------- 2D page ---
const ICONS = {   // filled, 24 x 24
  vr: 'M5 6h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-2.6a3 3 0 0 1-2.4-1.2l-1.2-1.6a1 1 0 0 0-1.6 0L10 16.8A3 3 0 0 1 7.6 18H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z',
  menu: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  up: 'M12 5l8 11H4z', down: 'M12 19L4 8h16z',
  play: 'M7 4l13 8-13 8z',
  left: 'M11 4v4a8 8 0 0 1 8 8v3h-3v-3a5 5 0 0 0-5-5v4L4 9.5z', right: 'M13 4v4a8 8 0 0 0-8 8v3h3v-3a5 5 0 0 1 5-5v4l7-5.5z',
};
export function paintIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) if (!el.querySelector('svg'))
    el.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="${ICONS[el.dataset.icon]}"/></svg>`);
}
// Every element with data-en swaps between its Arabic text and that English text
const dirOf = s => /[\u0600-\u06FF]/.test(s) ? 'rtl' : 'ltr';
export function pageLang(l) {
  for (const el of document.querySelectorAll('[data-en]')) { el.dataset.ar ??= el.textContent; el.textContent = l === 'ar' ? el.dataset.ar : el.dataset.en; }
  for (const id of ['dialog', 'sub', 'prompt']) { const el = document.getElementById(id); if (el) el.dir = l === 'ar' ? 'rtl' : 'ltr'; }
  for (const c of document.querySelectorAll('#start .card, #endCard .card, details.menu > div')) c.dir = l === 'ar' ? 'rtl' : 'ltr';
  for (const a of document.querySelectorAll('details.menu a')) { const u = new URL(a.getAttribute('href'), location.href); u.searchParams.set('lang', l); a.href = u.href; }   // the next scene opens in the same language
}
paintIcons();
addEventListener('click', e => { for (const d of document.querySelectorAll('details.menu[open]')) if (!d.contains(e.target)) d.open = false; });
// While you talk in the browser, slide the picture so the person stays visible beside (or, on a phone, above) the dialogue
let shifted = 0;
export function shiftView(camera, on, dt) {
  shifted += ((on ? 1 : 0) - shifted) * Math.min(1, dt * 4);
  if (shifted < 0.002) { if (camera.view?.enabled) camera.clearViewOffset(); return; }
  const wide = innerWidth > 700, box = document.getElementById('dialog').offsetWidth || 560;
  camera.setViewOffset(innerWidth, innerHeight, wide ? Math.min(box / 2, innerWidth * 0.26) * shifted : 0, wide ? 0 : innerHeight * 0.16 * shifted, innerWidth, innerHeight);
}

// ------------------------------------------------------- seated stories ---
// For the first-person story scenes: the subtitles (#sub), the transition caption (#fade) and the end card (#endCard)
// are read from the page and drawn with the same panel, colours and sizes as the dialogue.
// face(): where the speaker's face is. beside(): the phone mesh while it is up, so the subtitles move next to it.
export function storyUI({ THREE, scene, camera, theme: T = THEMES.tawuniya, lang, face, beside = () => null, endCard }) {
  const $ = id => document.getElementById(id), shown = el => !!el && getComputedStyle(el).display !== 'none';
  const wide = makePanel(THREE, scene, 640, 520), narrow = makePanel(THREE, scene, 460, 520), cap = makePanel(THREE, scene, 640, 320, 11), end = makePanel(THREE, scene, 720, 700, 11);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2, 16, 12), new THREE.MeshBasicMaterial({ color: T.bg, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  dome.renderOrder = 8; dome.visible = false; dome.frustumCulled = false; scene.add(dome);   // hides the jump between places
  let sub = wide, hover = null, down = false, card = null, ssig = '', csig = '', esig = '', side = null, lastT = 0;
  const eye = new THREE.Vector3(), v = new THREE.Vector3(), from = new THREE.Vector3();
  const text = g => { const rtl = lang() === 'ar'; g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = rtl ? 'right' : 'left'; g.textBaseline = 'middle'; return rtl; };

  function drawSub(g, W) {
    const rtl = text(g), P = 32, X = rtl ? W - P : P, line = $('subline').dataset.full || $('subline').textContent;
    let size = 28, lines;
    do { g.font = `500 ${size}px ${FONT}`; lines = wrapText(g, line, W - 2 * P); size -= 2; } while (lines.length > 4 && size > 18);
    size += 2;
    const lh = size * 1.5, H = P + 72 + 20 + Math.max(lines.length, 1) * lh + P - 8;
    surface(g, W, H, T);
    const A = 72, ax = rtl ? W - P - A : P, tx = rtl ? ax - 20 : ax + A + 20;
    avatar(g, $('subAvatar').getAttribute('src'), ax, P, A, T.accent);
    g.fillStyle = TEXT; g.font = `800 24px ${FONT}`; g.fillText($('subName').textContent, tx, P + 22);
    g.fillStyle = DIM; g.font = `500 18px ${FONT}`; g.fillText($('subRole').textContent, tx, P + 52);
    g.fillStyle = TEXT; g.font = `500 ${size}px ${FONT}`; lines.slice(0, 4).forEach((l, i) => g.fillText(l, X, P + 72 + 20 + lh / 2 + i * lh));
    return H;
  }
  function drawCap(g, W) {
    text(g); g.textAlign = 'center'; g.font = `800 28px ${FONT}`;
    const lines = wrapText(g, $('fadeCap').textContent, W - 64), H = 96 + lines.length * 44;
    surface(g, W, H, T); g.fillStyle = TEXT; lines.forEach((l, i) => g.fillText(l, W / 2, 70 + i * 44));
    return H;
  }
  function drawEnd(g, W) {
    const P = 40; text(g); g.textAlign = 'center';
    g.font = `800 28px ${FONT}`; const title = wrapText(g, card.title(), W - 2 * P);
    g.font = `500 20px ${FONT}`; const info = wrapText(g, card.sub(), W - 2 * P);
    const rest = card.buttons.length - 1, top = P + 150 + 24 + title.length * 40 + info.length * 30 + 24;
    const H = top + 68 + (rest ? 16 + 80 : 0) + P;
    surface(g, W, H, T);
    g.fillStyle = '#E9E6F0'; box(g, W / 2 - 170, P, 340, 150, 24); g.fill();
    picture(g, card.logo, W / 2 - 145, P + 15, 290, 120);
    let y = P + 150 + 24 + 20;
    g.fillStyle = TEXT; g.font = `800 28px ${FONT}`; for (const l of title) { g.direction = dirOf(l); g.fillText(l, W / 2, y); y += 40; }
    g.fillStyle = DIM; g.font = `500 20px ${FONT}`; for (const l of info) { g.direction = dirOf(l); g.fillText(l, W / 2, y); y += 30; }
    const bw = (W - 2 * P - 16 * (rest - 1)) / rest;
    card.buttons.forEach((el, i) => {
      const id = 'card' + i, hot = hover === id, k = lang() === 'ar' ? rest - i : i - 1;
      const r = i ? { id, x: P + k * (bw + 16), y: top + 84, w: bw, h: 80, el } : { id, x: P, y: top, w: W - 2 * P, h: 68, el };
      button(g, r, { fill: hot ? (down ? T.press : T.accent) : i ? T.fill : T.hover, stroke: T.line, hot, down: hot && down });
      g.fillStyle = TEXT; g.font = `700 22px ${FONT}`;
      const ls = wrapText(g, el.textContent.trim(), r.w - 24);
      ls.forEach((l, n) => g.fillText(l, r.x + r.w / 2, r.y + r.h / 2 + 2 + (n - (ls.length - 1) / 2) * 30));
      end.rects.push(r);
    });
    return H;
  }
  // Put a panel `d` metres away in the direction `dir` (flat), its top edge at height y, tilted towards the eyes
  function put(p, dir, d, y) {
    const a = p.anchor; a.position.set(eye.x + dir.x * d, y, eye.z + dir.z * d);
    a.scale.setScalar(d / DIST); a.lookAt(eye.x, y + 0.2, eye.z); a.visible = true; p.from = eye.clone();
  }
  const stale = p => !p.anchor.visible || eye.distanceTo(p.from) > 0.5;   // new, or the story moved you somewhere else
  const ahead = () => { camera.getWorldDirection(v); v.y = 0; return v.normalize(); };
  function placeSub() {
    const d = 1.2;
    if (side) {   // next to the phone, a little to the right of it
      v.set(side.position.x - eye.x, 0, side.position.z - eye.z).normalize().applyAxisAngle(camera.up, -29 * Math.PI / 180);
      put(sub, v, d, eye.y - 0.06 * d);
    } else {      // beside the speaker, so they stay in view
      from.copy(face()); v.set(from.x - eye.x, 0, from.z - eye.z); const gap = v.length(); v.normalize();
      toSide(v, sub.W * DP / 2 / DIST, gap); put(sub, v, d, eye.y - 0.06 * d);
    }
  }
  const api = {
    preview: false,   // draw the VR panels without a headset (tests)
    get sub() { return sub; }, cap, end,
    get targets() { return end.anchor.visible ? [end.mesh] : []; },
    update(inXR, t) {
      const on = inXR || api.preview, dt = Math.min(t - lastT, 0.1); lastT = t;
      camera.getWorldPosition(eye);
      const fading = on && !!$('fade')?.classList.contains('on');
      const m = dome.material; m.opacity = Math.max(0, Math.min(0.97, m.opacity + (fading ? dt : -dt) / 0.6)); if (!on) m.opacity = 0;
      dome.visible = m.opacity > 0.02; dome.position.copy(eye);
      if (fading) {
        if (stale(cap)) { put(cap, ahead(), 1.2, eye.y + 0.05); csig = ''; }
        const s = lang() + $('fadeCap').textContent; if (s !== csig) { csig = s; cap.render(drawCap); }
      } else cap.anchor.visible = false;
      if (on && !fading && shown($('sub'))) {
        const beam = beside(), want = beam ? narrow : wide;   // narrower next to the phone, so it stays in view
        if (want !== sub) { sub.anchor.visible = false; sub = want; }
        if (stale(sub) || beam !== side) { side = beam; placeSub(); ssig = ''; }
        const s = [lang(), $('subName').textContent, $('subRole').textContent, $('subline').dataset.full || $('subline').textContent,
          image($('subAvatar').getAttribute('src'))?.complete].join('|');
        if (s !== ssig) { ssig = s; sub.render(drawSub); }
      } else wide.anchor.visible = narrow.anchor.visible = false;
      if (on && shown($('endCard'))) {
        card = endCard();
        if (stale(end)) { put(end, ahead(), DIST, eye.y + 0.12); esig = ''; }
        const s = [lang(), hover, down, card.title(), image(card.logo)?.complete].join('|');
        if (s !== esig) { esig = s; end.render(drawEnd); }
      } else end.anchor.visible = false;
    },
    hit: h => h.object.userData.panel?.at(h.uv)?.id ?? null,
    setHover(id, pressed) { hover = id ?? null; down = !!pressed; },
    press(id) { end.rects.find(r => r.id === id)?.el.click(); },
  };
  return api;
}

// ---------------------------------------------------------------- phone ---
// Paints the live HTML of the app (#app) onto a panel: boxes, gradients, borders, images and each word of text where the
// browser laid it out. Buttons, [data-go], [data-tap] and [data-choice] are laser targets.
// 0.44 m wide at 0.95 m: one CSS px of the 370px phone is about 0.07 degrees.
export function phonePanel({ THREE, scene, camera, app, ver = '' }) {
  const W = 740, H = 1520, O = 24, PW = 0.44, DISTANCE = 0.95, SLOP = 12 * 2;   // slop: 12 CSS px in canvas px
  const cnv = document.createElement('canvas'); cnv.width = W; cnv.height = H;
  const g = cnv.getContext('2d'), tex = new THREE.CanvasTexture(cnv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PW, PW * H / W),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, fog: false, depthTest: false, depthWrite: false }));
  mesh.visible = false; mesh.renderOrder = 10; scene.add(mesh);
  const wrap = app.closest('#phoneWrap'), eye = new THREE.Vector3(), from = new THREE.Vector3(), v = new THREE.Vector3();
  let dirty = true, last = -9, hover = null, pulsing = 0, t = 0;
  const changed = () => { dirty = true; };
  new MutationObserver(changed).observe(wrap, { subtree: true, childList: true, characterData: true, attributes: true });
  app.addEventListener('scroll', changed, true);
  const cache = {};
  const img = src => { if (!cache[src]) { const i = new Image(); i.onload = changed; i.src = src; cache[src] = i; } return cache[src]; };
  const rr = (x, y, w, h, r) => box(g, x, y, w, h, r);
  const clear = c => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);
  const range = document.createRange();
  function cover(src, x, y, w, h, contain) {
    const i = img(src); if (!i.complete || !i.naturalWidth) return;
    const s = (contain ? Math.min : Math.max)(w / i.naturalWidth, h / i.naturalHeight), iw = i.naturalWidth * s, ih = i.naturalHeight * s;
    g.drawImage(i, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  function gradient(css, x, y, w, h) {
    const ang = /(-?[\d.]+)deg/.exec(css), a = (ang ? +ang[1] : 180) * Math.PI / 180;
    const stops = [...css.matchAll(/(rgba?\([^)]*\)|#[0-9a-f]{3,8})\s*([\d.]+%)?/gi)];
    const dx = Math.sin(a), dy = -Math.cos(a), L = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = x + w / 2, cy = y + h / 2;
    const gr = g.createLinearGradient(cx - dx * L, cy - dy * L, cx + dx * L, cy + dy * L);
    stops.forEach((m, i) => gr.addColorStop(m[2] ? parseFloat(m[2]) / 100 : i / Math.max(1, stops.length - 1), m[1]));
    return gr;
  }
  function draw() {
    const A = app.getBoundingClientRect(), k = (W - 2 * O) / A.width;
    const X = x => O + (x - A.left) * k, Y = y => O + (y - A.top) * k;
    p.rects = []; pulsing = 0;
    // In the headset the 2D page is not rendered, so CSS animations freeze at their first frame (screens at opacity 0).
    if (document.body.classList.contains('xr')) for (const an of app.getAnimations({ subtree: true })) an.cancel();
    let drewScreen = false;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.direction = 'ltr';
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#16141C'; rr(0, 0, W, H, 96); g.fill();
    g.save(); rr(O, O, W - 2 * O, H - 2 * O, 72); g.clip();
    g.fillStyle = getComputedStyle(app).backgroundColor; g.fillRect(0, 0, W, H);
    const textNode = (node, cs, a) => {
      const s = node.data; if (!s.trim()) return;
      g.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * k}px ${cs.fontFamily}`; g.fillStyle = cs.color; g.globalAlpha = a;
      g.textBaseline = 'middle'; g.textAlign = 'left';
      for (const m of s.matchAll(/\S+/g)) {
        range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
        const b = range.getClientRects()[0]; if (!b) continue;
        g.direction = /[؀-ۿ]/.test(m[0]) ? 'rtl' : 'ltr';
        g.fillText(m[0], X(b.left), Y(b.top + b.height / 2));
      }
    };
    const walk = (el, alpha, clip) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const a = alpha * parseFloat(cs.opacity); if (a < 0.02) return;
      if (el.classList.contains('screen')) drewScreen = true;
      const r = el.getBoundingClientRect();
      const x = X(r.left), y = Y(r.top), w = r.width * k, h = r.height * k;
      const rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2) * k;
      g.globalAlpha = a;
      if (w > 0 && h > 0) {
        if (el.classList.contains('ov')) p.rects = [];   // a sheet on top: nothing under it can be pressed
        if (!clear(cs.backgroundColor)) { g.fillStyle = cs.backgroundColor; rr(x, y, w, h, rad); g.fill(); }
        const bi = cs.backgroundImage;
        if (bi && bi !== 'none') {
          if (bi.startsWith('url(')) { g.save(); rr(x, y, w, h, rad); g.clip(); cover(bi.slice(4, -1).replace(/^["']|["']$/g, ''), x, y, w, h); g.restore(); }
          else if (bi.includes('gradient')) { g.fillStyle = gradient(bi, x, y, w, h); rr(x, y, w, h, rad); g.fill(); }
        }
        if (el.tagName === 'IMG' && el.getAttribute('src')) { g.save(); rr(x, y, w, h, rad); g.clip(); cover(el.getAttribute('src'), x, y, w, h, cs.objectFit !== 'cover'); g.restore(); }
        if (el.tagName === 'CANVAS') g.drawImage(el, x, y, w, h);
        const bt = parseFloat(cs.borderTopWidth), bb = parseFloat(cs.borderBottomWidth);
        if (bt > 0 && bt === bb && !clear(cs.borderTopColor)) { g.strokeStyle = cs.borderTopColor; g.lineWidth = bt * k; rr(x + bt * k / 2, y + bt * k / 2, w - bt * k, h - bt * k, Math.max(0, rad - bt * k / 2)); g.stroke(); }
        else {
          if (bt > 0 && !clear(cs.borderTopColor)) { g.fillStyle = cs.borderTopColor; g.fillRect(x, y, w, bt * k); }
          if (bb > 0 && !clear(cs.borderBottomColor)) { g.fillStyle = cs.borderBottomColor; g.fillRect(x, y + h - bb * k, w, bb * k); }
          const br = parseFloat(cs.borderRightWidth), bl = parseFloat(cs.borderLeftWidth);
          if (br > 0 && !clear(cs.borderRightColor) && bt === 0) { g.fillStyle = cs.borderRightColor; g.fillRect(x + w - br * k, y, br * k, h); }
          if (bl > 0 && !clear(cs.borderLeftColor) && bt === 0) { g.fillStyle = cs.borderLeftColor; g.fillRect(x, y, bl * k, h); }
        }
        if (el.classList.contains('hot')) {   // the CSS pulse, as a breathing ring
          const ph = (t * 0.8) % 1; pulsing = Math.max(pulsing, 4);
          g.strokeStyle = cs.getPropertyValue('--brand').trim() || '#6B47F5'; g.globalAlpha = a * 0.9 * (1 - ph); g.lineWidth = 4 + ph * 14; rr(x - ph * 8, y - ph * 8, w + ph * 16, h + ph * 16, rad + ph * 8); g.stroke(); g.globalAlpha = a;
        }
        if (el.classList.contains('scanning')) {   // the moving line over the QR code
          pulsing = 12; g.fillStyle = '#2FB48A'; g.fillRect(x + 16, y + 20 + ((t * 0.9) % 1) * (h - 48), w - 32, 8);
        }
        if (el.classList.contains('auto-hl')) { g.strokeStyle = '#2FB48A'; g.lineWidth = 10; rr(x - 5, y - 5, w + 10, h + 10, rad + 5); g.stroke(); }
        if (el.matches('button:not([data-inert]):not(:disabled), [data-go], [data-tap], [data-choice]')) {
          const x0 = Math.max(x, clip.x0), y0 = Math.max(y, clip.y0), x1 = Math.min(x + w, clip.x1), y1 = Math.min(y + h, clip.y1);
          if (x1 > x0 && y1 > y0) p.rects.push({ el, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
          if (hover === el) { g.globalAlpha = 0.18; g.fillStyle = '#8A8A99'; rr(x, y, w, h, rad); g.fill(); g.globalAlpha = 1; g.strokeStyle = cs.getPropertyValue('--brand').trim() || '#6B47F5'; g.lineWidth = 6; rr(x, y, w, h, rad); g.stroke(); g.globalAlpha = a; }
        }
      }
      const clips = cs.overflowY !== 'visible' || cs.overflowX !== 'visible';
      if (clips) { g.save(); rr(x, y, w, h, rad); g.clip(); clip = { x0: Math.max(clip.x0, x), y0: Math.max(clip.y0, y), x1: Math.min(clip.x1, x + w), y1: Math.min(clip.y1, y + h) }; }
      for (const n of el.childNodes) {
        if (n.nodeType === 3) textNode(n, cs, a);
        else if (n.nodeType === 1) walk(n, a, clip);
      }
      if (clips) g.restore();
      g.globalAlpha = alpha;
    };
    for (const el of app.children) walk(el, 1, { x0: O, y0: O, x1: W - O, y1: H - O });
    g.restore();
    g.globalAlpha = 1; g.direction = 'ltr';
    g.fillStyle = '#000'; rr(W / 2 - 110, 40, 220, 60, 30); g.fill();   // island
    g.fillStyle = '#777'; g.font = '700 20px system-ui'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(ver, W / 2, H - 5); g.textAlign = 'left';
    if (!drewScreen) {   // tell us on the headset why the phone is blank
      const sc = app.querySelector('.screen.on'), c = sc && getComputedStyle(sc);
      const lines = ['phone blank', 'screen: ' + (sc ? sc.id : 'none'), c ? `display ${c.display} · opacity ${c.opacity} · vis ${c.visibility}` : '',
        `app ${Math.round(A.width)}x${Math.round(A.height)} · doc ${document.visibilityState}`, 'locked: ' + document.documentElement.classList.contains('tw-locked')];
      g.fillStyle = '#D9443B'; g.font = '600 30px system-ui';
      lines.forEach((l, i) => g.fillText(l, 70, 560 + i * 48));
    }
    tex.needsUpdate = true;
  }
  const p = {
    mesh, W, H, rects: [], draws: 0,
    get targets() { return mesh.visible ? [mesh] : []; },
    // about 0.95 m in front of you, the middle a little below eye level
    update(show, now) {
      t = now; camera.getWorldPosition(eye);
      if (show && (!mesh.visible || eye.distanceTo(from) > 0.5)) {
        camera.getWorldDirection(v); v.y = 0; v.normalize();
        mesh.position.copy(eye).addScaledVector(v, DISTANCE); mesh.position.y = eye.y - DISTANCE * 0.14;
        mesh.lookAt(eye); from.copy(eye); dirty = true;
      }
      mesh.visible = show;
      if (!show) return;
      // redraw when something changed, for running pulses, and once a second to be safe
      const age = now - last;
      if ((dirty && age > 0.06) || (pulsing && age > 1 / pulsing) || age > 1) { dirty = false; last = now; p.draws++; draw(); }
    },
    // The topmost thing under the ray, or else the nearest one within the slop
    hit(h) {
      const x = h.uv.x * W, y = (1 - h.uv.y) * H; let best = null, bd = SLOP;
      for (let i = p.rects.length - 1; i >= 0; i--) {
        const r = p.rects[i], d = Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
        if (d < bd || (d === 0 && !best)) { best = r.el; bd = d; if (!d) break; }
      }
      return best;
    },
    setHover(el) { el = el ?? null; if (el !== hover) { hover = el; dirty = true; } },
  };
  return p;
}
