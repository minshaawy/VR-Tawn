// Small furniture and set dressing shared by the indoor scenes, built in code (nothing to download).
// Everything added to one kit is merged into a single mesh per finish, so a whole room of details costs two or three draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function kit(scene, { matte = {}, shiny = {} } = {}) {
  const parts = { matte: [], shiny: [], glow: [] };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  let base = new THREE.Matrix4();
  function add(geo, color, x, y, z, { rx = 0, ry = 0, rz = 0, finish = 'matte' } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one).premultiply(base); g.applyMatrix4(m4);
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts[finish].push(g); geo.dispose();
  }
  const K = {
    add,
    at(x, z, ry = 0, y = 0) { base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); return K; },   // everything added next stands here
    box: (w, h, d, color, x, y, z, o = {}) => add(o.r ? new RoundedBoxGeometry(w, h, d, 2, o.r) : new THREE.BoxGeometry(w, h, d), color, x, y, z, o),
    cyl: (r0, r1, h, color, x, y, z, o = {}) => add(new THREE.CylinderGeometry(r0, r1, h, o.seg || 20, 1, o.open || false), color, x, y, z, o),
    ball: (r, color, x, y, z, o = {}) => add(new THREE.SphereGeometry(r, 16, 10), color, x, y, z, o),
    lathe: (pts, color, x, y, z, o = {}) => add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), o.seg || 20), color, x, y, z, o),
    build() {
      const mats = {
        matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, ...matte }),
        shiny: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.75, side: THREE.DoubleSide, ...shiny }),
        glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      };
      for (const k of Object.keys(parts)) if (parts[k].length) { scene.add(new THREE.Mesh(mergeGeometries(parts[k]), mats[k])); parts[k].forEach(g => g.dispose()); parts[k] = []; }
    },
  };
  return K;
}
export function picture(w, h, draw, px = 512) {   // a flat panel painted in code
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / w); draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
}
const put = (scene, m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
const grad = (c, x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, s]) => g.addColorStop(p, s)); return g; };

// ------------------------------------------------------------------- clinic ---
export function sideTable(K, x, z) {   // round table with magazines
  K.at(x, z, x + z);
  K.cyl(0.27, 0.27, 0.025, '#b08a5e', 0, 0.43, 0, { seg: 32 }); K.cyl(0.022, 0.022, 0.42, '#8d9096', 0, 0.22, 0, { finish: 'shiny' }); K.cyl(0.17, 0.18, 0.016, '#8d9096', 0, 0.01, 0, { finish: 'shiny', seg: 28 });
  K.box(0.21, 0.008, 0.28, '#6b5aa8', -0.06, 0.447, 0.03, { ry: 0.3 }); K.box(0.21, 0.008, 0.28, '#d9d4c8', -0.05, 0.455, 0.02, { ry: 0.05 }); K.box(0.2, 0.008, 0.27, '#3f8f96', -0.04, 0.463, 0.03, { ry: -0.35 });
}
export function waterCooler(K, x, z, ry) {
  K.at(x, z, ry);
  K.box(0.33, 0.98, 0.34, '#dcdcd8', 0, 0.5, 0, { r: 0.03 }); K.box(0.25, 0.26, 0.02, '#3b3d44', 0, 0.76, 0.165);
  K.box(0.24, 0.02, 0.1, '#8d9096', 0, 0.62, 0.2, { finish: 'shiny' });
  for (const [dx, col] of [[-0.06, '#2f6fb5'], [0.06, '#b8332f']]) { K.box(0.03, 0.05, 0.05, '#e9e9e6', dx, 0.8, 0.19); K.box(0.032, 0.014, 0.052, col, dx, 0.83, 0.19); }
  K.lathe([[0.001, 0.38], [0.11, 0.38], [0.135, 0.35], [0.135, 0.22], [0.127, 0.2], [0.135, 0.18], [0.135, 0.07], [0.05, 0.0]], '#7fb0cf', 0, 0.99, 0, { finish: 'shiny' });
  K.cyl(0.035, 0.028, 0.2, '#e6e6e2', 0.2, 0.82, 0.02);   // cup tube
}
export function sanitizer(K, x, z, ry) {
  K.at(x, z, ry);
  K.cyl(0.16, 0.17, 0.02, '#8d9096', 0, 0.01, 0, { finish: 'shiny', seg: 28 }); K.cyl(0.018, 0.018, 1.05, '#8d9096', 0, 0.53, 0, { finish: 'shiny' });
  K.box(0.13, 0.26, 0.11, '#e4e4e0', 0, 1.14, 0.03, { r: 0.02 }); K.box(0.08, 0.05, 0.012, '#2f9fb0', 0, 1.2, 0.088); K.box(0.16, 0.012, 0.13, '#8d9096', 0, 0.94, 0.05, { finish: 'shiny' });
}
export function bin(K, x, z) { K.at(x, z); K.cyl(0.15, 0.13, 0.55, '#9a9ca2', 0, 0.275, 0, { finish: 'shiny', seg: 28 }); K.cyl(0.152, 0.152, 0.03, '#2b2c31', 0, 0.56, 0, { seg: 28 }); }
// Things on the reception desk. z = the middle of the working surface, `top` = height of the raised ledge
export function deskSet(K, z, accent, x0 = 0) {
  K.at(x0, z);
  for (const x of [-1.2, 1.4]) { K.box(0.42, 0.015, 0.14, '#24252a', x, 0.79, -0.22); K.box(0.06, 0.02, 0.1, '#24252a', x + 0.3, 0.79, -0.22); }
  K.box(0.21, 0.02, 0.3, '#e4e1d8', -0.55, 0.79, -0.15, { ry: 0.15 }); K.box(0.21, 0.02, 0.3, '#d8d3c6', -0.5, 0.808, -0.13, { ry: -0.1 });
  K.box(0.2, 0.05, 0.2, '#2b2c31', 2.05, 0.8, -0.1); K.box(0.05, 0.03, 0.2, '#1c1d21', 1.98, 0.84, -0.1);   // phone
  // on the ledge, towards the visitor: self check-in tablet, card reader, sanitizer, pens, flowers
  const L = 1.13, f = 0.47;
  K.box(0.27, 0.19, 0.014, '#1b1c20', 1.05, L + 0.115, f, { rx: -0.35 }); K.box(0.12, 0.015, 0.1, '#8d9096', 1.05, L + 0.008, f - 0.03, { finish: 'shiny' });
  K.box(0.08, 0.03, 0.15, '#2b2c31', 1.4, L + 0.02, f, { rx: 0.12 }); K.box(0.06, 0.004, 0.05, '#9fd6e0', 1.4, L + 0.04, f - 0.03, { rx: 0.12 });
  K.cyl(0.032, 0.032, 0.13, '#cfe3e8', -1.0, L + 0.065, f); K.cyl(0.012, 0.012, 0.05, '#e9e9e6', -1.0, L + 0.155, f); K.box(0.05, 0.012, 0.02, '#e9e9e6', -1.0, L + 0.18, f + 0.012);
  K.cyl(0.036, 0.034, 0.1, accent, -0.78, L + 0.05, f, { open: true }); for (const [a, c] of [[0.2, '#2b3f8f'], [-0.15, '#24252a'], [0.05, '#a3262b']]) K.cyl(0.004, 0.004, 0.15, c, -0.78 + a * 0.06, L + 0.1, f, { rz: a });
  K.lathe([[0.03, 0], [0.055, 0.03], [0.06, 0.09], [0.035, 0.15], [0.045, 0.18]], '#e8e4da', 2.35, L, f - 0.02);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.03 + (i % 3) * 0.03, h = 0.27 + (i % 4) * 0.035; K.cyl(0.003, 0.003, 0.2, '#5d7a4a', 2.35 + Math.cos(a) * r * 0.6, L + h - 0.08, f - 0.02 + Math.sin(a) * r * 0.6, { seg: 5 }); K.ball(0.026, ['#f0e9ee', '#c9b3e0', '#b48bc9'][i % 3], 2.35 + Math.cos(a) * r, L + h, f - 0.02 + Math.sin(a) * r); }
}
export function checkInScreen(scene, z, colors, x0 = 0) {   // the tablet's picture, facing the visitor
  const m = picture(0.245, 0.165, (c, w, h) => {
    c.fillStyle = colors[0]; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.direction = 'rtl'; c.fillStyle = '#fff';
    c.font = '800 62px Tajawal'; c.fillText('سجّل وصولك', w / 2, h * 0.36); c.fillStyle = colors[1]; c.beginPath(); c.roundRect(w * 0.2, h * 0.52, w * 0.6, h * 0.3, 24); c.fill();
    c.fillStyle = '#fff'; c.font = '700 48px Tajawal'; c.fillText('ابدأ', w / 2, h * 0.72);
  });
  m.position.set(x0 + 1.05, 1.13 + 0.115 + 0.003, z + 0.47 + 0.0085); m.rotation.x = -0.35; scene.add(m);
}
// Framed picture on a wall: frame goes into the kit, the picture is its own panel
export function framed(scene, K, w, h, draw, x, y, z, ry, { frame = '#5b4a3c', t = 0.03, px = 512, mat = 0 } = {}) {
  K.at(x, z, ry); K.box(w + 0.07, h + 0.07, t, frame, 0, y, 0);
  const n = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)).multiplyScalar(t / 2 + 0.004);
  return put(scene, picture(w, h, draw, px), x + n.x, y, z + n.z, ry);
}
const ICONS = {   // line icons for the health posters, drawn in a 100 x 100 box
  drop: c => { c.beginPath(); c.moveTo(50, 12); c.bezierCurveTo(70, 42, 80, 54, 80, 66); c.arc(50, 64, 30, 0.05, Math.PI - 0.05); c.bezierCurveTo(20, 54, 30, 42, 50, 12); c.stroke(); c.beginPath(); c.arc(50, 64, 17, 0.4, 1.5); c.stroke(); },
  heart: c => { c.beginPath(); c.moveTo(50, 86); c.bezierCurveTo(8, 56, 10, 20, 32, 20); c.bezierCurveTo(42, 20, 48, 28, 50, 34); c.bezierCurveTo(52, 28, 58, 20, 68, 20); c.bezierCurveTo(90, 20, 92, 56, 50, 86); c.stroke(); c.beginPath(); c.moveTo(16, 52); c.lineTo(38, 52); c.lineTo(46, 38); c.lineTo(55, 64); c.lineTo(61, 52); c.lineTo(84, 52); c.stroke(); },
  tooth: c => { c.beginPath(); c.moveTo(50, 26); c.bezierCurveTo(34, 12, 16, 22, 20, 46); c.bezierCurveTo(24, 64, 28, 90, 37, 90); c.bezierCurveTo(44, 90, 42, 64, 50, 64); c.bezierCurveTo(58, 64, 56, 90, 63, 90); c.bezierCurveTo(72, 90, 76, 64, 80, 46); c.bezierCurveTo(84, 22, 66, 12, 50, 26); c.stroke(); },
};
export const poster = (icon, title, sub, bg, ink) => (c, w, h) => {
  c.fillStyle = grad(c, 0, 0, 0, h, [0, bg[0]], [1, bg[1]]); c.fillRect(0, 0, w, h);
  c.save(); c.translate(w / 2 - w * 0.25, h * 0.14); c.scale(w * 0.005, w * 0.005); c.strokeStyle = ink; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; ICONS[icon](c); c.restore();
  c.direction = 'rtl'; c.textAlign = 'center'; c.fillStyle = ink;
  let s = w * 0.13; do c.font = `800 ${s}px Tajawal`; while (c.measureText(title).width > w * 0.86 && --s > 12); c.fillText(title, w / 2, h * 0.7);
  s = w * 0.08; do c.font = `500 ${s}px Tajawal`; while (c.measureText(sub).width > w * 0.86 && --s > 10); c.fillText(sub, w / 2, h * 0.8);
};
// What you see through the glass entrance: forecourt, planting, parked cars, low buildings, afternoon sky
export function forecourt(scene, z, w, x0 = 0, zg = 6) {   // zg = where the glass stands
  const H = 9, m = picture(w, H, (c, W, Hh) => {
    let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, k = W / w, hor = Hh - (0.35 + 1.65) * k;   // horizon at eye height
    c.fillStyle = grad(c, 0, 0, 0, hor, [0, '#7f9dba'], [0.6, '#a9bbc6'], [1, '#d3cdbf']); c.fillRect(0, 0, W, hor + 2);
    for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(240,238,232,.10)'; c.beginPath(); c.ellipse(rnd() * W, hor * (0.45 + rnd() * 0.4), k * (2 + rnd() * 3), k * 0.18, 0, 0, 7); c.fill(); }
    for (let x = -10; x < W;) { const bw = k * (2 + rnd() * 3.4), bh = k * (0.7 + rnd() * 1.7), v = rnd(); c.fillStyle = `rgb(${172 + v * 20 | 0},${158 + v * 18 | 0},${140 + v * 16 | 0})`; c.fillRect(x, hor - bh, bw, bh);
      c.fillStyle = 'rgba(84,92,104,.45)'; for (let wy = hor - bh + k * 0.22; wy < hor - k * 0.3; wy += k * 0.42) for (let wx = x + k * 0.2; wx < x + bw - k * 0.25; wx += k * 0.42) c.fillRect(wx, wy, k * 0.18, k * 0.2);
      c.fillStyle = 'rgba(60,50,46,.16)'; c.fillRect(x + bw * 0.86, hor - bh, bw * 0.14, bh); x += bw + k * rnd() * 0.8; }
    c.fillStyle = grad(c, 0, hor, 0, Hh, [0, '#a59f94'], [0.35, '#8d8982'], [1, '#aaa59b']); c.fillRect(0, hor, W, Hh - hor);
    c.fillStyle = '#6f7f55'; c.fillRect(0, hor + k * 0.08, W, k * 0.16); for (let i = 0; i < 260; i++) { c.fillStyle = rnd() > 0.5 ? '#5f7048' : '#7f8e60'; c.beginPath(); c.arc(rnd() * W, hor + k * (0.06 + rnd() * 0.12), k * (0.05 + rnd() * 0.08), 0, 7); c.fill(); }
    for (let x = k * 1.5; x < W; x += k * (3.4 + rnd() * 2)) {   // palms
      const th = k * (2.3 + rnd() * 1.1), y = hor + k * 0.15; c.strokeStyle = '#76604a'; c.lineWidth = k * 0.12; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + k * 0.08, y - th * 0.5, x, y - th); c.stroke();
      for (let i = 0; i < 13; i++) { const a = -Math.PI * i / 12, L = k * (0.85 + rnd() * 0.3); c.strokeStyle = i % 2 ? '#566843' : '#6b7d52'; c.lineWidth = k * 0.05; c.beginPath(); c.moveTo(x, y - th); c.quadraticCurveTo(x + Math.cos(a) * L * 0.6, y - th + Math.sin(a) * L * 0.6 - k * 0.12, x + Math.cos(a) * L, y - th + Math.sin(a) * L * 0.45 + k * 0.28); c.stroke(); } }
    const cars = ['#c9cacb', '#4b5160', '#8f3134', '#d8d6d0', '#5d6b74', '#2c2e34'];
    for (let i = 0, x = k * 2.4; x < W; i++, x += k * (4.8 + rnd() * 3)) {   // parked cars
      const y = hor + k * 0.72, L = k * 2.9; c.fillStyle = 'rgba(40,36,40,.35)'; c.beginPath(); c.ellipse(x + L / 2, y + k * 0.06, L * 0.55, k * 0.1, 0, 0, 7); c.fill();
      c.fillStyle = cars[i % 6]; c.beginPath(); c.roundRect(x, y - k * 0.52, L, k * 0.45, k * 0.14); c.fill(); c.beginPath(); c.moveTo(x + L * 0.2, y - k * 0.5); c.lineTo(x + L * 0.32, y - k * 0.86); c.lineTo(x + L * 0.7, y - k * 0.86); c.lineTo(x + L * 0.86, y - k * 0.5); c.fill();
      c.fillStyle = '#23262c'; c.beginPath(); c.moveTo(x + L * 0.25, y - k * 0.52); c.lineTo(x + L * 0.34, y - k * 0.8); c.lineTo(x + L * 0.68, y - k * 0.8); c.lineTo(x + L * 0.8, y - k * 0.52); c.fill();
      c.fillStyle = '#1c1d20'; for (const p of [0.2, 0.8]) { c.beginPath(); c.arc(x + L * p, y - k * 0.08, k * 0.17, 0, 7); c.fill(); } }
    c.fillStyle = 'rgba(224,218,204,.5)'; for (let i = 0; i < 7; i++) c.fillRect(0, hor + k * (1.15 + i * i * 0.05), W, 1.5);   // paving joints
  }, 2048);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(w, z), new THREE.MeshBasicMaterial({ color: '#aaa59b', toneMapped: false }));   // paving between the glass and the picture
  ground.rotation.x = -Math.PI / 2; ground.position.set(x0, -0.03, z / 2 + zg); scene.add(ground);
  return put(scene, m, x0, H / 2 - 0.35, z, Math.PI);
}
// Floor painting helpers (canvas in metres: X, Z map metres to pixels, k = pixels per metre)
export function rugPaint(c, X, Z, k, x0, z0, w, d, base, line) {
  c.save(); c.shadowColor = 'rgba(20,16,30,.45)'; c.shadowBlur = 0.12 * k; c.fillStyle = base; c.beginPath(); c.roundRect(X(x0), Z(z0), w * k, d * k, 0.1 * k); c.fill(); c.restore();
  let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5000; i++) { c.fillStyle = rnd() > 0.5 ? 'rgba(255,250,245,.05)' : 'rgba(10,8,20,.09)'; c.fillRect(X(x0) + rnd() * w * k, Z(z0) + rnd() * d * k, 2 + rnd() * 5, 1.5); }
  c.strokeStyle = line; c.lineWidth = 0.05 * k; c.strokeRect(X(x0 + 0.18), Z(z0 + 0.18), (w - 0.36) * k, (d - 0.36) * k); c.lineWidth = 0.015 * k; c.strokeRect(X(x0 + 0.28), Z(z0 + 0.28), (w - 0.56) * k, (d - 0.56) * k);
}
export function matPaint(c, X, Z, k, z0, d, w, color) {   // ribbed entrance mat
  c.fillStyle = color; c.fillRect(X(-w / 2), Z(z0), w * k, d * k); c.fillStyle = 'rgba(255,255,255,.06)'; for (let y = 0; y < d; y += 0.05) c.fillRect(X(-w / 2), Z(z0 + y), w * k, 0.018 * k);
  c.strokeStyle = 'rgba(20,18,26,.6)'; c.lineWidth = 0.03 * k; c.strokeRect(X(-w / 2), Z(z0), w * k, d * k);
}
export function guideLine(c, X, Z, k, pts, color, label, end = true) {   // wayfinding stripe: rounded corners, a dot at the end, the name along the start
  c.save(); c.strokeStyle = c.fillStyle = color; c.lineWidth = 0.11 * k; c.lineJoin = c.lineCap = 'round'; c.beginPath(); c.moveTo(X(pts[0][0]), Z(pts[0][1]));
  for (let i = 1; i < pts.length - 1; i++) c.arcTo(X(pts[i][0]), Z(pts[i][1]), X(pts[i + 1][0]), Z(pts[i + 1][1]), 0.5 * k); const l = pts.at(-1); c.lineTo(X(l[0]), Z(l[1])); c.stroke();
  if (end) { c.beginPath(); c.arc(X(l[0]), Z(l[1]), 0.17 * k, 0, 7); c.fill(); }
  if (label) { c.font = `800 ${0.26 * k}px Tajawal`; c.direction = 'rtl'; c.textAlign = 'center'; c.fillText(label.t, X(label.x), Z(label.z)); }
  c.restore();
}
export function ceilingPaint(c, w, h, k, panels, X, Y, spots) {   // tile grid and air vents, over the ceiling's base colour
  c.save(); c.strokeStyle = 'rgba(70,66,78,.13)'; c.lineWidth = 1; for (let x = 0; x < w; x += 0.7 * k) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 0.7 * k) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  for (const [x, z] of spots) { const s = 0.6 * k, cx = X(x), cy = Y(z); for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#8b898c' : '#c4c2bd'; const q = s * (1 - i * 0.24); c.fillRect(cx - q / 2, cy - q / 2, q, q); } }
  c.restore();
}
export function door(scene, x, z, ry, text, color, frame = '#57525f') {   // panel door; a consulting room gets its sign
  put(scene, picture(1.12, 2.3, (c, w, h) => {
    c.fillStyle = frame; c.fillRect(0, 0, w, h); c.fillStyle = grad(c, 0, 0, w, 0, [0, '#a98d6c'], [1, '#967a5b']); c.fillRect(w * 0.06, h * 0.03, w * 0.88, h);
    for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(70,46,26,.08)'; c.fillRect(w * (0.06 + 0.88 * ((i * 0.618) % 1)), h * 0.03, 2, h); }
    c.fillStyle = '#c8cdd0'; c.fillRect(w * 0.12, h * 0.52, w * 0.16, h * 0.02); if (text) { c.fillStyle = color; c.beginPath(); c.roundRect(w * 0.26, h * 0.16, w * 0.48, h * 0.1, 10); c.fill(); }
    c.fillStyle = '#fff'; c.direction = 'rtl'; c.textAlign = 'center'; c.font = `800 ${h * 0.05}px Tajawal`; if (text) c.fillText(text, w / 2, h * 0.227);
    c.fillStyle = grad(c, 0, h * 0.7, 0, h, [0, 'rgba(30,24,34,0)'], [1, 'rgba(30,24,34,.4)']); c.fillRect(0, 0, w, h);
  }, 320), x, 1.15, z, ry);
}

// ------------------------------------------------------------------- homes ---
// The view from a flat's window, in one picture: 'day' = a quiet district in the afternoon, 'dusk' = the city with its lights coming on
export const cityView = kind => (c, W, H) => {
  let s = kind === 'day' ? 21 : 34; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, day = kind === 'day', hor = H * 0.6;
  c.fillStyle = day ? grad(c, 0, 0, 0, hor, [0, '#7ea3c6'], [0.6, '#b3c6d0'], [1, '#e6d3b0']) : grad(c, 0, 0, 0, hor, [0, '#4d5f8f'], [0.5, '#a386a4'], [0.8, '#dda088'], [1, '#edc197']); c.fillRect(0, 0, W, H);
  for (let i = 0; i < 10; i++) { c.fillStyle = day ? 'rgba(255,252,244,.16)' : 'rgba(255,214,196,.16)'; c.beginPath(); c.ellipse(rnd() * W, hor * (0.2 + rnd() * 0.5), W * (0.08 + rnd() * 0.14), H * (0.008 + rnd() * 0.014), 0, 0, 7); c.fill(); }
  const row = (base, min, extra, wmin, wext, col, win, lit) => { for (let x = -rnd() * 40; x < W;) {
    const w = W * (wmin + rnd() * wext), h = H * (min + rnd() ** 2 * extra), v = (rnd() - 0.5) * 16; c.fillStyle = `rgb(${col.map(q => q + v | 0)})`; c.fillRect(x, base - h, w, H);
    c.fillStyle = 'rgba(40,30,34,.14)'; c.fillRect(x + w * 0.8, base - h, w * 0.2, H); if (rnd() > 0.5) { c.fillStyle = `rgb(${col.map(q => q - 14 + v | 0)})`; c.fillRect(x + w * 0.2, base - h - H * 0.018, w * 0.22, H * 0.02); }
    if (win) for (let y = base - h + H * 0.02; y < H; y += win * 1.7) for (let wx = x + win * 0.7; wx < x + w - win; wx += win * 1.5) { const on = rnd() < lit; c.fillStyle = on ? 'rgba(255,214,140,.92)' : day ? 'rgba(76,84,98,.5)' : 'rgba(44,40,62,.55)'; c.fillRect(wx, y, win * 0.7, win * 0.95); }
    x += w + W * 0.006 * rnd(); } };
  row(hor, 0.03, 0.22, 0.02, 0.05, day ? [178, 182, 186] : [140, 112, 134], 0, 0);
  if (!day) { const kx = W * 0.66; c.fillStyle = '#6d5473'; c.beginPath(); c.moveTo(kx - W * 0.028, H); c.lineTo(kx - W * 0.02, H * 0.2); c.lineTo(kx - W * 0.011, H * 0.15); c.bezierCurveTo(kx - W * 0.008, H * 0.33, kx + W * 0.008, H * 0.33, kx + W * 0.011, H * 0.15); c.lineTo(kx + W * 0.02, H * 0.2); c.lineTo(kx + W * 0.028, H); c.fill(); }
  row(hor + H * 0.06, 0.05, 0.16, 0.05, 0.07, day ? [186, 170, 148] : [104, 80, 104], H * 0.016, day ? 0 : 0.3);
  if (day) { const mx = W * 0.3, y = hor + H * 0.1; c.fillStyle = '#d9ccb2'; c.fillRect(mx, H * 0.27, W * 0.02, y); c.fillRect(mx - W * 0.007, H * 0.36, W * 0.034, H * 0.014); c.beginPath(); c.moveTo(mx - W * 0.002, H * 0.27); c.lineTo(mx + W * 0.01, H * 0.2); c.lineTo(mx + W * 0.022, H * 0.27); c.fill();   // minaret and dome
    c.fillStyle = '#cbbd9f'; c.beginPath(); c.arc(mx + W * 0.1, hor + H * 0.02, W * 0.045, Math.PI, 0); c.fill(); c.fillRect(mx + W * 0.045, hor + H * 0.015, W * 0.11, H * 0.2); }
  row(hor + H * 0.2, 0.06, 0.1, 0.1, 0.1, day ? [198, 180, 152] : [72, 56, 80], H * 0.03, day ? 0 : 0.4);
  for (let i = 0; i < 16; i++) { const x = rnd() * W, y = H * (0.86 + rnd() * 0.14), r = W * (0.02 + rnd() * 0.025); c.fillStyle = day ? ['#6f8352', '#5f7347', '#7d8f5e'][i % 3] : ['#3e4442', '#343a3c'][i % 2]; for (let j = 0; j < 6; j++) { c.beginPath(); c.arc(x + (rnd() - 0.5) * r * 1.6, y - rnd() * r, r * 0.62, 0, 7); c.fill(); } }
};
// Window with depth: the view sits behind a real frame, sill and pulled-back curtains. Faces -x on a wall at x
export function windowSet(scene, K, x, z, kind, { w = 1.9, h = 1.5, y = 1.6, frame = '#d9d1c2', cloth = '#cdbfa9', span = 0.55 } = {}) {
  put(scene, picture(w, h, cityView(kind), 1024), x - 0.012, y, z, -Math.PI / 2);
  K.at(x, z, -Math.PI / 2);   // local x runs along the wall, z into the room
  for (const [bw, bh, bx, by] of [[w + 0.14, 0.07, 0, h / 2 + 0.03], [w + 0.14, 0.07, 0, -h / 2 - 0.03], [0.07, h, -w / 2 - 0.035, 0], [0.07, h, w / 2 + 0.035, 0], [0.045, h, -w / 6, 0], [0.045, h, w / 6, 0]]) K.box(bw, bh, 0.07, frame, bx, y + by, 0.035);
  K.box(w - 0.1, 0.035, 0.17, frame, 0, y - h / 2 - 0.08, 0.085);
  for (const side of [-1, 1]) {   // gathered cloth, floor length
    const L = 2.42, g = new THREE.PlaneGeometry(span, L, 54, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / span + 0.5, v = 0.5 - p.getY(i) / L; p.setZ(i, Math.sin(u * Math.PI * 14 + Math.sin(v * 2.2) * 0.5) * (0.022 + v * 0.014) + Math.sin(u * 9 + v * 3) * 0.008); p.setX(i, p.getX(i) * (0.92 + v * 0.12)); }
    g.computeVertexNormals(); K.add(g, cloth, side * (w / 2 + span * 0.42), 0.03 + L / 2, 0.13);
  }
  K.cyl(0.014, 0.014, w + 1.35, '#4a3a2c', 0, 2.47, 0.13, { rz: Math.PI / 2, finish: 'shiny' }); for (const s of [-1, 1]) K.ball(0.028, '#4a3a2c', s * (w / 2 + 0.675), 2.47, 0.13, { finish: 'shiny' });
}
export function tableLamp(K, x, y, z, base, shadeCol = '#f0ddb8') {
  K.at(x, z, 0, y); K.lathe([[0.001, 0], [0.075, 0], [0.08, 0.02], [0.05, 0.05], [0.085, 0.14], [0.07, 0.22], [0.02, 0.27], [0.015, 0.33]], base, 0, 0, 0, { seg: 28 });
  K.cyl(0.1, 0.16, 0.2, shadeCol, 0, 0.42, 0, { open: true, seg: 32, finish: 'glow' });
}
export function floorLamp(K, x, z, metal, shadeCol = '#f0ddb8') { K.at(x, z); K.cyl(0.15, 0.16, 0.022, metal, 0, 0.011, 0, { finish: 'shiny', seg: 32 }); K.cyl(0.011, 0.011, 1.45, metal, 0, 0.74, 0, { finish: 'shiny' }); K.cyl(0.13, 0.2, 0.26, shadeCol, 0, 1.55, 0, { open: true, seg: 36, finish: 'glow' }); }
export function sideStand(K, x, z, wood) { K.at(x, z); K.box(0.46, 0.035, 0.42, wood, 0, 0.52, 0, { r: 0.012 }); K.box(0.42, 0.14, 0.37, wood, 0, 0.42, 0, { r: 0.008 }); K.box(0.09, 0.012, 0.015, '#b99a5e', 0, 0.42, 0.192, { finish: 'shiny' }); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.cyl(0.016, 0.011, 0.36, wood, a * 0.18, 0.18, b * 0.15); }
// Arabic coffee: brass dallah, small cups, a bowl of dates, on a round tray
export function coffeeSet(K, x, y, z, ry = 0) {
  const B = '#b98f45', o = { finish: 'shiny', seg: 28 }; K.at(x, z, ry, y);
  K.cyl(0.2, 0.19, 0.012, '#a88244', 0, 0.006, 0, { ...o, seg: 40 }); K.lathe([[0.185, 0.01], [0.2, 0.012], [0.205, 0.028], [0.2, 0.026]], B, 0, 0, 0, { ...o, seg: 40 });
  K.lathe([[0.001, 0.012], [0.05, 0.012], [0.062, 0.04], [0.058, 0.08], [0.03, 0.115], [0.027, 0.13], [0.045, 0.165], [0.047, 0.172], [0.02, 0.2], [0.006, 0.215], [0.01, 0.228], [0.001, 0.24]], B, -0.07, 0, -0.03, o);
  const spout = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.11, 0.15, -0.03), new THREE.Vector3(-0.165, 0.165, -0.03), new THREE.Vector3(-0.185, 0.135, -0.03)), 10, 0.011, 8); K.add(spout, B, 0, 0, 0, { finish: 'shiny' });
  const handle = new THREE.TubeGeometry(new THREE.CubicBezierCurve3(new THREE.Vector3(-0.03, 0.16, -0.03), new THREE.Vector3(0.05, 0.18, -0.03), new THREE.Vector3(0.045, 0.07, -0.03), new THREE.Vector3(-0.012, 0.06, -0.03)), 16, 0.007, 8); K.add(handle, B, 0, 0, 0, { finish: 'shiny' });
  for (const [a, b] of [[0.05, 0.11], [0.115, 0.06], [-0.03, 0.125]]) { K.lathe([[0.001, 0], [0.013, 0], [0.024, 0.035], [0.025, 0.04], [0.022, 0.038], [0.012, 0.005]], '#ece4d2', a, 0.013, b); K.cyl(0.0205, 0.0205, 0.002, '#8a5a24', a, 0.013 + 0.031, b); }
  K.lathe([[0.001, 0], [0.03, 0], [0.055, 0.03], [0.057, 0.034], [0.05, 0.032], [0.025, 0.008]], '#7a4a2c', 0.1, 0.013, -0.07);
  for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.012 * Math.sqrt(i); const g = new THREE.SphereGeometry(0.011, 8, 6); g.scale(1.5, 0.85, 0.9); K.add(g, ['#4a2412', '#5d2f17', '#3a1c0f'][i % 3], 0.1 + Math.cos(a) * r, 0.045 - r * 0.2, -0.07 + Math.sin(a) * r, { ry: a }); }
}
export function medicine(K, x, y, z) {   // boxes, a strip of tablets, water
  K.at(x, z, 0, y); K.box(0.1, 0.045, 0.055, '#e6e4de', -0.06, 0.023, 0.05, { ry: 0.3 }); K.box(0.102, 0.014, 0.057, '#3f7fb0', -0.06, 0.03, 0.05, { ry: 0.3 }); K.box(0.085, 0.03, 0.05, '#e6e4de', -0.03, 0.06, 0.05, { ry: -0.1 }); K.box(0.087, 0.01, 0.052, '#5aa37f', -0.03, 0.064, 0.05, { ry: -0.1 });
  K.box(0.075, 0.004, 0.035, '#b8bcc2', 0.05, 0.003, 0.12, { ry: 0.6, finish: 'shiny' }); K.cyl(0.03, 0.026, 0.1, '#b9ccd4', 0.09, 0.05, 0.03, { open: true, finish: 'shiny', seg: 24 }); K.cyl(0.027, 0.0255, 0.065, '#a3c0cc', 0.09, 0.034, 0.03, { seg: 24 });
}
export function books(K, x, y, z, ry, cols, n = cols.length) { K.at(x, z, ry, y); let u = 0; for (let i = 0; i < n; i++) { const w = 0.018 + (i * 7 % 5) * 0.006, h = 0.19 + (i * 11 % 7) * 0.012; K.box(w, h, 0.14, cols[i % cols.length], u + w / 2, h / 2, 0); u += w + 0.0015; } return u; }
// Sadu weaving (red, black, white bands and triangles), the traditional Saudi pattern, for rugs and cushions
export const sadu = (c, W, H) => {
  const R = '#7d2f2a', D = '#2a211f', L = '#cdbfa6', O = '#a8693a'; c.fillStyle = R; c.fillRect(0, 0, W, H); const tri = (y, h, n, a, b) => { c.fillStyle = b; c.fillRect(0, y, W, h); const q = W / n; c.fillStyle = a; for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(i * q, y + h); c.lineTo((i + 0.5) * q, y); c.lineTo((i + 1) * q, y + h); c.fill(); } };
  const dia = (y, h, n) => { const q = W / n; for (let i = 0; i < n; i++) { const x = (i + 0.5) * q; for (const [k, col] of [[1, L], [0.72, D], [0.42, O]]) { c.fillStyle = col; c.beginPath(); c.moveTo(x - q * 0.42 * k, y + h / 2); c.lineTo(x, y + h / 2 - h * 0.42 * k); c.lineTo(x + q * 0.42 * k, y + h / 2); c.lineTo(x, y + h / 2 + h * 0.42 * k); c.fill(); } } };
  const u = H / 40, line = (y, h, col) => { c.fillStyle = col; c.fillRect(0, y * u, W, h * u); };
  for (const m of [0, 1]) { c.save(); if (m) { c.translate(0, H); c.scale(1, -1); } line(0, 1, D); line(1, 0.5, L); tri(1.5 * u, 2 * u, 30, L, D); line(3.5, 0.5, L); line(4, 1, O); line(5, 0.5, D); line(8.6, 0.4, L); line(9, 0.8, D); line(9.8, 0.4, L); tri(10.2 * u, 1.6 * u, 36, D, L); line(11.8, 0.5, D); c.restore(); }
  dia(5.5 * u, 3.1 * u, 18); dia(31.4 * u, 3.1 * u, 18); dia(13.2 * u, 13.6 * u, 5);
  let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9000; i++) { c.fillStyle = rnd() > 0.5 ? 'rgba(255,240,220,.06)' : 'rgba(10,4,4,.1)'; c.fillRect(rnd() * W, rnd() * H, 3 + rnd() * 5, 1.4); }
};
// Carved lattice panel (mashrabiya) for the wall: eight-pointed stars
export const lattice = (c, W, H) => {
  c.fillStyle = '#3d2a1d'; c.fillRect(0, 0, W, H); const n = 4, q = W / n; c.lineJoin = 'round';
  for (const [lw, col, o] of [[q * 0.15, '#2a1b12', q * 0.03], [q * 0.12, '#8a6241', 0], [q * 0.04, '#a67c55', -q * 0.02]]) { c.strokeStyle = col; c.lineWidth = lw; for (let y = 0; y < H / q; y++) for (let x = 0; x < n; x++) { const cx = (x + 0.5) * q + o, cy = (y + 0.5) * q + o; for (const r of [0, Math.PI / 4]) { c.save(); c.translate(cx, cy); c.rotate(r); c.strokeRect(-q * 0.3, -q * 0.3, q * 0.6, q * 0.6); c.restore(); } c.beginPath(); c.moveTo(cx - q / 2, cy); c.lineTo(cx - q * 0.42, cy); c.moveTo(cx + q * 0.42, cy); c.lineTo(cx + q / 2, cy); c.moveTo(cx, cy - q / 2); c.lineTo(cx, cy - q * 0.42); c.moveTo(cx, cy + q * 0.42); c.lineTo(cx, cy + q / 2); c.stroke(); } }
  c.fillStyle = grad(c, 0, 0, W, H, [0, 'rgba(20,10,6,.25)'], [1, 'rgba(255,214,160,.12)']); c.fillRect(0, 0, W, H);
};
// Calm modern print: arches and a sun, or a botanical stem
export const print = (kind, pal) => (c, W, H) => {
  c.fillStyle = pal[0]; c.fillRect(0, 0, W, H); if (kind === 'arch') { for (const [r, col] of [[0.38, pal[1]], [0.28, pal[2]], [0.17, pal[3]]]) { c.fillStyle = col; c.beginPath(); c.arc(W * 0.46, H * 0.62, W * r, Math.PI, 0); c.lineTo(W * (0.46 + r), H * 0.88); c.lineTo(W * (0.46 - r), H * 0.88); c.fill(); } c.fillStyle = pal[2]; c.beginPath(); c.arc(W * 0.72, H * 0.2, W * 0.1, 0, 7); c.fill(); }
  else { c.strokeStyle = pal[1]; c.lineWidth = W * 0.012; c.beginPath(); c.moveTo(W * 0.5, H * 0.92); c.quadraticCurveTo(W * 0.46, H * 0.5, W * 0.54, H * 0.12); c.stroke(); for (let i = 0; i < 11; i++) { const t = i / 11, y = H * (0.82 - t * 0.68), x = W * (0.5 - Math.sin(t * 3) * 0.03 + t * 0.035), d = i % 2 ? 1 : -1; c.fillStyle = [pal[1], pal[2], pal[3]][i % 3]; c.save(); c.translate(x, y); c.rotate(d * (0.9 - t * 0.35)); c.beginPath(); c.ellipse(0, -W * 0.13, W * 0.05 * (1.2 - t * 0.5), W * 0.13 * (1.15 - t * 0.5), 0, 0, 7); c.fill(); c.restore(); } }
};
