// 改装画面の乾ドック。艦の水面から下と、ドックの景色を作る。甲板の高さが y=0、岸壁の上面が y=-8、ドックの底が y=FLOOR
import * as THREE from './lib/three.module.min.js';
const FLOOR = -34, KEEL = -30, WATER = -16.4;

// 水線での船体の半幅。view.js の船体の輪郭と同じ形
function half(x) {
  if (x <= 56) return 12.5 * Math.min(1, 0.8 + (x + 116) / 40);
  let a = 0, b = 1; for (let i = 0; i < 24; i++) { const t = (a + b) / 2; if ((1 - t) ** 2 * 56 + 2 * t * (1 - t) * 98 + t * t * 116 < x) a = t; else b = t; }
  return 12.5 * ((1 - a) ** 2 + 1.4 * a * (1 - a) + 0.15 * a * a);
}
const depth = x => (WATER - KEEL) * (x < -70 ? 1 - 0.75 * ((-70 - x) / 46) ** 1.5 : x > 96 ? 1 - 0.4 * ((x - 96) / 20) ** 2 : 1);
function bottom() {
  const nx = 100, nv = 28, pos = [], col = [], idx = [], red = new THREE.Color(0x8c342b), black = new THREE.Color(0x23282b);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nv; j++) {
    const x = -116 + 232 * i / nx, f = -Math.PI / 2 + Math.PI * j / nv, s = Math.sin(f), y = WATER - depth(x) * Math.max(0, Math.cos(f)) ** 0.55;
    pos.push(x, y, half(x) * Math.sign(s) * Math.abs(s) ** 0.6); const c = j < 1 || j >= nv ? black : red; col.push(c.r, c.g, c.b);
    if (i < nx && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  for (const i of [0, nx]) for (let j = 1; j < nv; j++) idx.push(i * (nv + 1), i * (nv + 1) + j, i * (nv + 1) + j + 1); // 前後のふた
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }));
}
export function buildDock({ mesh, box, mat, M, seaTex }) {
  const g = new THREE.Group(), con = mat(0xa09e93), wall = mat(0x8d8b81), wet = mat(0x77766e), wood = mat(0x7a5b39), bronze = mat(0xb08a45, { roughness: 0.4, metalness: 0.5 }), rust = mat(0x6d4a3c), lamp = new THREE.MeshBasicMaterial({ color: 0xfff1c0 });
  // ドック本体。底、階段状の壁、艦首側の奥の壁、海をせき止める扉
  box(300, 2, 94, wet, 2, FLOOR - 1, 0, g);
  for (const z of [-22, 22]) box(280, 0.15, 1.4, M.dark, -2, FLOOR + 0.05, z, g); // 排水溝
  for (let i = 0; i < 5; i++) {
    const y = FLOOR + 2.6 + 5.2 * i, m = i % 2 ? con : wall;
    for (const s of [-1, 1]) box(296, 5.2, 16 - 3 * i, m, 2, y, s * (38 + 1.5 * i), g);
    box(16 - 3 * i, 5.2, 92, m, 142 + 1.5 * i, y, 0, g);
  }
  box(560, 20, 360, con, 134, -18, -226, g); box(270, 20, 92, con, 285, -18, 0, g); // 手前と奥の地面
  for (const s of [-1, 1]) for (let x = -138; x < 146; x += 12) box(0.4, 1.6, 0.4, M.yellow, x, -7.2, s * 47, g); // 手すり
  for (const s of [-1, 1]) for (const y of [-6.6, -7.3]) box(284, 0.15, 0.15, M.yellow, 4, y, s * 47, g);
  box(7, 27, 92, rust, -143, -20.5, 0, g); box(9, 1, 94, M.steel, -143, -6.6, 0, g); for (let z = -40; z <= 40; z += 10) box(1.5, 25, 1.2, M.steel, -139, -21, z, g);
  const sea = mesh(new THREE.PlaneGeometry(1300, 1700).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: seaTex, roughness: 0.55 }), -796, -16, 0, g); sea.castShadow = sea.receiveShadow = false;
  // 艦の水面から下。船底、舵、スクリュー
  const b = bottom(); b.castShadow = b.receiveShadow = true; g.add(b);
  box(8, 8.5, 0.9, M.dark, -110, -25.4, 0, g);
  for (const [x, y, z, r] of [[-103, -26.3, 4.8, 3.1], [-103, -26.3, -4.8, 3.1], [-93, -26, 9.6, 2.9], [-93, -26, -9.6, 2.9]]) {
    mesh(new THREE.CylinderGeometry(0.45, 0.45, 26, 10).rotateZ(Math.PI / 2 - 0.05), M.steel, x + 13, y + 0.6, z, g);
    const p = new THREE.Group(); p.position.set(x, y, z); g.add(p); mesh(new THREE.SphereGeometry(0.75, 12, 8), bronze, -0.4, 0, 0, p).scale.x = 1.8;
    for (let k = 0; k < 4; k++) { const a = new THREE.Group(); a.rotation.x = k * Math.PI / 2 + x; p.add(a); const m = mesh(new THREE.SphereGeometry(1, 14, 10), bronze, 0, r * 0.56, 0, a); m.scale.set(0.16, r * 0.46, r * 0.36); m.rotation.y = 0.6; }
  }
  // 盤木と支柱
  for (let x = -84; x <= 100; x += 8) { box(3, 4.2, 4, wood, x, FLOOR + 2, 0, g); if (x > -72 && x < 72) for (const z of [-7, 7]) box(2.6, 4.6, 2.6, wood, x, FLOOR + 2.3, z, g); }
  for (let x = -70; x <= 70; x += 28) for (const s of [-1, 1]) { const m = box(0.8, 0.8, 23, wood, x, -19, s * 23.8, g); m.rotation.x = s * 0.05; }
  // 足場
  for (const [x0, n, s] of [[62, 4, -1], [-104, 4, 1], [40, 4, 1]]) for (let i = 0; i <= n; i++) {
    const x = x0 + i * 7; for (const z of [14.6, 17.6]) box(0.35, 25, 0.35, M.steel, x, FLOOR + 12.5, s * z, g);
    if (i < n) for (let y = FLOOR + 6; y < -10; y += 6) { box(7, 0.25, 3, wood, x + 3.5, y, s * 16.1, g); box(7, 0.18, 0.18, M.yellow, x + 3.5, y + 1.6, s * 17.6, g); }
  }
  // 作業灯
  for (const s of [-1, 1]) for (let x = -120; x <= 130; x += 50) { box(0.6, 15, 0.6, M.dark, x, -0.5, s * 50, g); box(4, 1.6, 1, M.dark, x, 7.4, s * 49.6, g); for (const a of [-1.2, 0, 1.2]) box(0.9, 1, 0.3, lamp, x + a, 7.3, s * 49, g).castShadow = false; }
  // 両脇のレールと、その上を走る大型クレーン
  for (const s of [-1, 1]) for (const z of [54, 74]) {
    box(540, 0.3, 3, wet, 124, -7.9, s * z, g); for (const a of [-0.8, 0.8]) box(540, 0.45, 0.25, M.steel, 124, -7.6, s * z + a, g);
    for (let x = -142; x < 390; x += 4) box(0.9, 0.12, 3.6, wood, x, -7.8, s * z, g).castShadow = false;
  }
  const beam = (p, a, b, w, m) => { // 2点を結ぶ部材
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = box(w, w, A.distanceTo(B), m, 0, 0, 0, p); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), B.clone().sub(A).normalize()); return o;
  };
  g.userData.cranes = [[-96, 1, 0.5], [28, 1, -0.35], [118, 1, 0.4], [-112, -1, 0.5], [128, -1, -0.5]].map(([x, s, turn], i) => {
    const c = new THREE.Group(), Y = M.yellow; c.position.set(x, -7.4, s * 64); g.add(c);
    for (const a of [-9, 9]) for (const b of [-10, 10]) { beam(c, [a, 1, b], [a * 0.6, 34, b * 0.45], 1.9, Y); box(5, 1.8, 2, M.dark, a, 0.9, b, c); }
    for (const b of [-10, 10]) { beam(c, [-8.4, 6, b * 0.9], [8.4, 6, b * 0.9], 1.2, Y); beam(c, [-8.2, 7, b * 0.89], [6.2, 26, b * 0.58], 0.7, Y); beam(c, [8.2, 7, b * 0.89], [-6.2, 26, b * 0.58], 0.7, Y); }
    for (const a of [-1, 1]) beam(c, [a * 6.7, 22, -6.4], [a * 6.7, 22, 6.4], 1, Y);
    box(14, 2.4, 12, Y, 0, 35, 0, c); mesh(new THREE.CylinderGeometry(4.6, 4.6, 2, 20), M.dark, 0, 37, 0, c);
    const top = new THREE.Group(); top.position.y = 38; top.rotation.y = (s < 0 ? Math.PI : 0) + turn; c.add(top); // 腕は -z 向き。艦の側へ伸びる
    box(9, 8, 17, M.steel, 0, 4, 3, top); box(9.6, 5, 6, M.dark, 0, 4, 13.5, top); box(3.4, 4, 4, M.glass, 5, 5, -5.5, top);
    for (const a of [-1, 1]) beam(top, [a * 2.6, 8, 5], [a * 1.3, 27, 3], 0.8, Y); box(4, 1, 1.4, Y, 0, 27, 3, top);
    const at = (k, a, up) => [a * 2.4 * (1 - 0.7 * k), 6 + 38 * k + (up ? 3 - 1.8 * k : 0), -5 - 51 * k], N = 13; // 腕の骨組み
    for (const a of [-1, 1]) { for (const up of [0, 1]) beam(top, at(0, a, up), at(1, a, up), 0.5, Y); for (let k = 0; k < N; k++) beam(top, at(k / N, a, k % 2), at((k + 1) / N, a, 1 - k % 2), 0.28, Y); }
    for (let k = 0; k <= N; k += 2) beam(top, at(k / N, -1, 1), at(k / N, 1, 1), 0.28, Y);
    beam(top, [0, 27, 3], at(1, 0, 1), 0.25, M.dark); box(0.3, 30, 0.3, M.dark, 0, 29, -56, top); box(2, 2.4, 2, M.red, 0, 13, -56, top);
    return { c, top, turn: top.rotation.y, i };
  });
  // 資材と人
  const r = (i, n) => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1;
  for (let i = 0; i < 26; i++) { const w = 2 + r(i, 1) * 5, h = 1 + r(i, 2) * 2.5; box(w, h, 2 + r(i, 3) * 3, [wood, M.steel, rust, M.green][i % 4], -120 + r(i, 4) * 250, i % 2 ? -8 + h / 2 : FLOOR + h / 2, i % 2 ? -84 - r(i, 5) * 40 : (i % 4 ? -1 : 1) * (19 + r(i, 5) * 8), g); }
  for (let i = 0; i < 34; i++) { const up = i % 3 === 0, x = -110 + r(i, 6) * 235, y = up ? -8 : FLOOR, z = (r(i, 7) < 0.65 ? -1 : 1) * (up ? 49 + r(i, 8) * 8 : 16 + r(i, 8) * 11); mesh(new THREE.CapsuleGeometry(0.35, 0.9, 3, 8), [M.green, M.steel, M.yellow][i % 3], x, y + 0.8, z, g); mesh(new THREE.SphereGeometry(0.32, 8, 6), M.yellow, x, y + 1.8, z, g); }
  return g;
}
