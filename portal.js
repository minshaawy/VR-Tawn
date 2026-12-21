// Doorway that takes you to the other scene: walk into it, or point the VR laser at it and pull the trigger.
// Shared by reception/ and accident/. The page passes its own THREE, scene and a getLang() so labels follow the language button.
export function addPortal({ THREE, scene, x, z, face, href, color, label, getLang, inXR }) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = Math.atan2(face[0] - x, face[1] - z);   // look at the given point (usually where you start)
  scene.add(group);

  // A plain doorway: a calm matte frame (accent colour toned down) and a faint tinted pane you walk through
  const DW = 1.1, DH = 2.2, T = 0.07;
  const frameMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).lerp(new THREE.Color('#6E6A7A'), 0.45), roughness: 0.85 });
  for (const [w, h, px, py] of [[T, DH, -DW / 2, DH / 2], [T, DH, DW / 2, DH / 2], [DW + T, T, 0, DH]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, T), frameMat);
    m.position.set(px, py, 0); m.castShadow = true; group.add(m);
  }
  const paneMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(DW - T, DH - T / 2), paneMat);
  disc.position.y = (DH - T / 2) / 2; group.add(disc);

  // Sign above the door
  const cnv = document.createElement('canvas'); cnv.width = 1024; cnv.height = 400;
  const lum = new THREE.Color(color), L = 0.2126 * lum.r + 0.7152 * lum.g + 0.0722 * lum.b;
  const dark = (L + 0.05) / 0.061 > 0.95 / (L + 0.05);   // on the hover colour, use whichever ink reads better
  const g = cnv.getContext('2d');
  const tex = new THREE.CanvasTexture(cnv); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2 * 400 / 1024),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, fog: false, side: THREE.DoubleSide }));
  sign.position.y = DH + 0.33; group.add(sign);
  let drawn = '', hover = false;
  function drawSign() {
    const ar = getLang() === 'ar', key = getLang() + hover;
    if (key === drawn) return; drawn = key;
    const w = cnv.width, h = cnv.height;
    g.clearRect(0, 0, w, h);
    g.fillStyle = hover ? color : 'rgba(34,28,52,0.96)'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 60); g.fill();
    const ink = hover && dark ? '#1D1A28' : '#F4F2FA';
    g.strokeStyle = hover ? '#F4F2FA' : color; g.lineWidth = 8; g.stroke();
    g.direction = ar ? 'rtl' : 'ltr'; g.textAlign = 'center'; g.fillStyle = ink;
    // main line about 1.3 degrees tall from 4 m; a long name takes two lines rather than smaller letters
    const font = (weight, size) => { g.font = `${weight} ${size}px Tajawal, sans-serif`; };
    const words = label[ar ? 'ar' : 'en'].split(' ');
    let lines = [words.join(' ')];
    font(800, 100);
    if (g.measureText(lines[0]).width > w - 80) {   // split where the longer half is shortest
      const halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
      const wide = p => Math.max(...p.map(t => g.measureText(t).width));
      lines = halves.sort((a, b) => wide(a) - wide(b))[0] || lines;
    }
    const two = lines.length > 1;
    lines.forEach((t, i) => g.fillText(t, w / 2, two ? 125 + i * 112 : 180, w - 80));
    font(700, 56);
    g.fillText(ar ? 'ادخل من الباب أو وجّه الليزر واضغط' : 'Walk through, or point and press', w / 2, two ? 345 : 305, w - 80);
    tex.needsUpdate = true;
  }
  drawSign();

  let armed = false, leaving = false;
  function go() {
    if (leaving) return; leaving = true;
    const q = new URLSearchParams({ lang: getLang() });
    if (inXR()) q.set('vr', '1');
    location.href = `${href}?${q}`;
  }
  const api = {
    targets: [disc, sign],
    go,
    setHover(v) { hover = !!v; paneMat.opacity = hover ? 0.28 : 0.1; },
    // px/pz = where the visitor stands. You have to step away once before walking in counts, so arriving next to it is safe.
    update(t, px, pz) {
      drawSign();
      const d = Math.hypot(px - x, pz - z);
      if (d > 2) armed = true;
      if (armed && d < 0.55) go();
    },
  };
  disc.userData.portal = sign.userData.portal = api;   // the laser finds which door it hit
  return api;
}

// Read ?lang= and ?vr=1 that the portal adds. If the browser hands over the VR session on navigation (sessiongranted),
// go straight back into VR; otherwise the start card's "Enter VR" button is one click away.
export function arrival({ setLang, enterVR }) {
  const q = new URLSearchParams(location.search);
  if (q.get('lang') === 'en' || q.get('lang') === 'ar') setLang(q.get('lang'));
  if (q.get('vr') === '1' && navigator.xr) navigator.xr.addEventListener('sessiongranted', () => enterVR());
  return q.get('vr') === '1';
}
