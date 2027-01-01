// 機種ごとの機体の模型。機首が +x、右翼が +z、推進軸が y=0、単位は m。同じ機種は形を使い回す
import * as THREE from './lib/three.module.min.js';
import { Kit, skin } from './kit.js';
const BLUE = 0x41637f, DARK = 0x20262b, STEEL = 0x87929a, GLASS = 0x9cc4d2, TIRE = 0x23272a, INSIDE = 0x7d8a4e, YELLOW = 0xe0ac2c, WHITE = 0xe8e6dc;
// 胴体の輪切り。上端・下端・半幅で決まる、少し角ばった楕円
const POW = 0.9, bend = v => Math.sign(v) * Math.abs(v) ** POW;
const ring = ([x, top, bot, hw], n = 24) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [x, (top + bot) / 2 + (top - bot) / 2 * bend(Math.cos(a)), hw * bend(Math.sin(a))]; });
const between = (list, x) => { const i = Math.max(0, Math.min(list.length - 2, list.findIndex(q => q[0] <= x) - 1)), a = list[i], b = list[i + 1], k = (a[0] - x) / (a[0] - b[0]); return a.map((v, j) => v + (b[j] - v) * k); };
const sideZ = (list, x, y) => { const [, top, bot, hw] = between(list, x), c = Math.min(1, Math.abs((y - (top + bot) / 2) / ((top - bot) / 2))) ** (1 / POW); return hw * Math.sqrt(Math.max(0, 1 - c * c)) ** POW; };
// 翼の断面。前縁から後縁へ。厚みは弦の長さに対する割合
const F = [0, 0.02, 0.08, 0.2, 0.35, 0.55, 0.8, 1], U = [0, 0.32, 0.65, 0.93, 1, 0.8, 0.36, 0.03];
const foil = (le, te, up, low) => [...F.map((f, i) => [le + (te - le) * f, U[i] * up * (le - te)]), ...F.slice(1).map((f, i) => [le + (te - le) * f, -U[i + 1] * low * (le - te)]).reverse()];
const wing = l => l.map(([z, le, te, y, up = 0.095, low = 0.055]) => foil(le, te, up, low).map(([x, h]) => [x, y + h, z]));
const wingTop = (l, x, z) => { const i = Math.max(0, l.findIndex(q => Math.abs(q[0]) >= Math.abs(z)) - 1), a = l[i], b = l[i + 1], k = (z - a[0]) / (b[0] - a[0]), [, le, te, y] = a.map((v, j) => v + (b[j] - v) * k), f = Math.max(0, Math.min(1, (le - x) / (le - te))), n = Math.max(0, F.findIndex(q => q >= f) - 1); return y + (U[n] + (U[n + 1] - U[n]) * (f - F[n]) / (F[n + 1] - F[n])) * 0.095 * (le - te); };

// 米軍の星のマーク。put(横, 縦) が貼る場所を返す
let starMat;
const star = () => {
  if (starMat) return starMat; const c = document.createElement('canvas'); c.width = 256; c.height = 128; const q = c.getContext('2d');
  q.fillStyle = '#e8e6dc'; q.fillRect(10, 47, 236, 34); q.fillStyle = '#1d3047'; q.beginPath(); q.arc(128, 64, 60, 0, 7); q.fill(); q.fillStyle = '#e8e6dc'; q.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 22 : 58; q.lineTo(128 + Math.cos(a) * r, 64 + Math.sin(a) * r); } q.fill();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return starMat = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
};
const decal = (puts) => {
  const P = [], T = [], I = [], A = 8, B = 6;
  for (const put of puts) { const n = P.length / 3; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { P.push(...put(i / A - 0.5, j / B - 0.5)); T.push(i / A, j / B); } for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = n + j * (A + 1) + i; I.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
};
// 後ろへ倒して胴体の脇に沿わせる、グラマン式のたたみ方。前縁が下、上面が外を向く。lean は上端を内へ傾ける角度
const stow = (s, lean) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -s * lean).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, s), new THREE.Vector3(-s, 0, 0))));

// 真上へ立てるたたみ方。turn は水平からの角度で、90度より大きいと内へ傾く
const raise = turn => s => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -s * turn * Math.PI / 180);
const engine = (k, x, r) => { k.rod(r, 0.04, 'x', DARK, x, 0, 0, 20); for (let i = 0; i < 9; i++) k.add(new THREE.BoxGeometry(0.2, r * 0.54, 0.2), 0x59636a, new THREE.Matrix4().makeRotationX(i / 9 * Math.PI * 2).multiply(new THREE.Matrix4().setPosition(x + 0.12, r * 0.66, 0))); k.rod(0.2, 0.5, 'x', STEEL, x + 0.29, 0, 0, 12, 0.14); };
const canopy = (k, hood, bot, frames) => { const dome = ([x, top, hw], g = 0) => ring([x, top + g, bot, hw + g], 16); k.loft(hood.map(h => dome(h)), GLASS); for (const x of frames) { const h = between(hood, x); k.loft([dome([x + 0.04, h[1], h[2]], 0.02), dome([x - 0.04, h[1], h[2]], 0.02)], BLUE); } };
// 前から見たプロペラ。羽根の数と長さだけが違う
export function propeller(n, len) {
  const blade = new Kit(); blade.rod(0.17, 0.34, 'x', STEEL, 0.1, 0, 0, 12, 0.06); const L = len / 1.93;
  const oval = (y, w, t) => Array.from({ length: 8 }, (_, j) => { const a = j / 8 * Math.PI * 2, r = 0.95 - y * 0.32; return [Math.cos(a) * w * Math.sin(r) - Math.sin(a) * t * Math.cos(r), y * L, Math.cos(a) * w * Math.cos(r) + Math.sin(a) * t * Math.sin(r)]; });
  for (let i = 0; i < n; i++) { const k = new Kit().loft([oval(0.12, 0.07, 0.07), oval(0.5, 0.14, 0.05), oval(1.1, 0.19, 0.03), oval(1.72, 0.17, 0.02)], DARK).loft([oval(1.72, 0.171, 0.021), oval(1.93, 0.1, 0.012)], YELLOW); blade.add(k.done(), DARK, new THREE.Matrix4().makeRotationX(Math.PI + i * Math.PI * 2 / n)); blade.col.splice(-k.col.length, k.col.length, ...k.col); }
  return blade.done();
}
const bomb = (k, x, y, z, r = 0.24, len = 1.1, color = 0x55704f) => { k.add(new THREE.CapsuleGeometry(r, len, 5, 10).rotateZ(Math.PI / 2), color, new THREE.Matrix4().setPosition(x, y, z)); const b = x - len * 0.75, w = r * 2.1; k.box(len * 0.36, w, 0.03, color, b, y, z).box(len * 0.36, 0.03, w, color, b, y, z); };
const strut = (k, x, z, top, y, r, w = 0.24) => { k.rod(0.09, top - y, 'y', STEEL, x - 0.05, (top + y) / 2, z, 8); k.rod(r, w, 'z', TIRE, x, y, z, 18); k.rod(r / 2, w + 0.02, 'z', STEEL, x, y, z, 12); };
const fin = (k, l, color) => k.loft(l.map(([y, le, te, t]) => foil(le, te, t, t).map(([x, h]) => [x, y, h])), color);
const flank = (hull, x0, y0, w) => [-1, 1].map(s => (u, v) => { const x = x0 + u * w, y = y0 + v * w / 2; return [x, y, s * (sideZ(hull, x, y) + 0.012)]; });
// 翼の星。左翼は上面、右翼は下面。立ててたたむ機種は下面が外から見える
const wingStar = (l, s, x0, z0, w) => decal([(u, v) => { const x = x0 + v * w / 2, z = s * (z0 + u * w), up = wingTop(l, x, z), i = Math.max(0, l.findIndex(q => Math.abs(q[0]) >= Math.abs(z)) - 1), k = (z - l[i][0]) / (l[i + 1][0] - l[i][0]), mid = l[i][3] + (l[i + 1][3] - l[i][3]) * k; return [x, s < 0 ? up + 0.012 : mid - (up - mid) * 0.055 / 0.095 - 0.012, z]; }]);

function hellcat() {
  const body = new Kit(), hull = [[2.74, 0.9, -1, 0.77], [1.9, 0.98, -1.05, 0.76], [1.2, 1.03, -1.07, 0.74], [0.1, 1.06, -1.04, 0.67], [-1, 0.9, -0.97, 0.55], [-2.2, 0.72, -0.82, 0.41], [-3.4, 0.53, -0.64, 0.26], [-4.6, 0.38, -0.48, 0.13], [-5.25, 0.28, -0.34, 0.05]];
  body.loft(hull.map(h => ring(h)), BLUE, [DARK, BLUE]);
  // 太いカウリング。口の下に、笑った口のような空気取り入れ口
  body.loft([[2.66, 0.94, -1.05, 0.83], [3.1, 0.95, -1.06, 0.85], [3.6, 0.92, -1.04, 0.84], [3.95, 0.84, -0.97, 0.78], [4.12, 0.72, -0.86, 0.68], [4.16, 0.64, -0.8, 0.62]].map(h => ring(h)), BLUE, [DARK, null]);
  body.loft([[4.16, 0.64, -0.8, 0.62], [4.12, 0.57, -0.57, 0.56], [3.75, 0.56, -0.56, 0.55]].map(h => ring(h)), BLUE, [null, null]);
  body.loft([[2.72, 0.955, -1.065, 0.845], [3, 0.965, -1.075, 0.862]].map(h => ring(h)), WHITE); // 機種の色の帯
  engine(body, 3.76, 0.56);
  const smile = new THREE.Shape(), arc = (r, y, a, b) => Array.from({ length: 13 }, (_, i) => { const t = a + (b - a) * i / 12; return new THREE.Vector2(Math.cos(t) * r, Math.sin(t) * y); });
  smile.setFromPoints([...arc(0.6, 0.6, 3.6, 5.82), ...arc(0.68, 0.79, 5.82, 3.6)]); body.add(new THREE.ExtrudeGeometry(smile, { depth: 0.05, bevelEnabled: false }).rotateY(Math.PI / 2), DARK, new THREE.Matrix4().setPosition(4.125, 0, 0));
  for (const s of [-1, 1]) for (const y of [-0.5, -0.68]) body.rod(0.07, 0.4, 'x', DARK, 2.5, y, s * (y < -0.6 ? 0.62 : 0.71), 8); // 排気管
  // 風防と枠
  const hood = [[1.55, 1.0, 0.36], [1.2, 1.38, 0.4], [0.9, 1.44, 0.42], [0.5, 1.4, 0.41], [0.1, 1.24, 0.36], [-0.35, 1.02, 0.22]], dome = ([x, top, hw], g = 0) => ring([x, top + g, 0.6, hw + g], 16);
  body.loft(hood.map(h => dome(h)), GLASS); for (const x of [1.18, 0.86, 0.48, 0.12]) { const h = between(hood, x); body.loft([dome([x + 0.035, h[1], h[2]], 0.02), dome([x - 0.035, h[1], h[2]], 0.02)], BLUE); }
  body.box(1.35, 0.05, 0.06, BLUE, 0.52, 1.43, 0, 0.12);
  body.rod(0.025, 0.7, 'y', DARK, -0.45, 1.3, 0, 5); // アンテナ柱
  // 主翼の中央、尾翼
  const mid = [[-2.15, 2.46, -0.2, -0.45], [-0.7, 2.5, -0.48, -0.45], [0.7, 2.5, -0.48, -0.45], [2.15, 2.46, -0.2, -0.45]]; body.loft(wing(mid), BLUE, [INSIDE, INSIDE]);
  body.loft(wing([[-2.72, -4.5, -4.98, 0.15, 0.03, 0.03], [-2.45, -4.18, -5.12, 0.15, 0.04, 0.04], [0, -3.4, -5.12, 0.15, 0.045, 0.045], [2.45, -4.18, -5.12, 0.15, 0.04, 0.04], [2.72, -4.5, -4.98, 0.15, 0.03, 0.03]]), BLUE);
  body.loft([[0.2, -3.2, -5.3, 0.05], [0.6, -3.62, -5.34, 0.05], [1.55, -4.3, -5.28, 0.045], [1.8, -4.46, -5.18, 0.04], [1.9, -4.66, -5, 0.02]].map(([y, le, te, t]) => foil(le, te, t, t).map(([x, h]) => [x, y, h])), BLUE);
  body.box(0.5, 0.05, 0.05, STEEL, -4.05, -0.7, 0, 1.1); body.rod(0.15, 0.12, 'z', TIRE, -4.12, -0.93, 0, 12); body.box(0.7, 0.07, 0.07, STEEL, -5.3, -0.42, 0, 0.35); // 尾輪と着艦フック
  const sides = [-1, 1].map(s => (u, v) => { const x = -1.75 + u * 1.9, y = -0.05 + v * 0.95; return [x, y, s * (sideZ(hull, x, y) + 0.012)]; });
  // 折れる外翼。付け根の折れ目が原点
  const HX = 1.66, tips = [-1, 1].map(s => {
    const l = [[0, 0.8, -1.86, 0], [s * 3.95, 0.45, -1.23, 0.5], [s * 4.25, 0.3, -1.12, 0.54, 0.07, 0.04], [s * 4.38, 0.02, -0.9, 0.55, 0.03, 0.02]], k = new Kit().loft(wing(l), BLUE, [INSIDE, BLUE]);
    for (const z of [0.35, 0.6, 0.85]) k.rod(0.045, 0.4, 'x', DARK, 0.86, 0.02, s * z, 7);
    k.box(1.6, 0.015, 0.03, DARK, -0.65, wingTop(l, -0.65, s * 2.1), s * 2.1, 0.13);
    return { s, geo: k.done(), mark: s < 0 ? decal([(u, v) => { const x = -0.38 + v * 1.15, z = s * 2.5 - u * 2.3; return [x, wingTop(l, x, z) + 0.012, z]; }]) : null };
  });
  const gear = new Kit(); for (const s of [-1, 1]) { gear.rod(0.09, 1.5, 'y', STEEL, 2.25, -1.25, s * 1.68, 8); gear.rod(0.4, 0.24, 'z', TIRE, 2.35, -2, s * 1.68, 18); gear.rod(0.2, 0.26, 'z', STEEL, 2.35, -2, s * 1.68, 12); gear.box(0.07, 1.05, 0.5, BLUE, 2.42, -1.15, s * 1.68, 0.05); }
  const bombs = new Kit(); for (const z of [-1.05, 0, 1.05]) { const y = z ? -0.98 : -1.38; bombs.add(new THREE.CapsuleGeometry(0.24, 1.1, 5, 10).rotateZ(Math.PI / 2), 0x55704f, new THREE.Matrix4().setPosition(1.1, y, z)); bombs.box(0.4, 0.5, 0.03, 0x55704f, 0.25, y, z).box(0.4, 0.03, 0.5, 0x55704f, 0.25, y, z); }
  return { rig: [1.95, -0.56, 1.2, 3.95], scale: 0.95, high: 2.4, wheel: 2.35, sit: 0.2, hinge: [HX, -0.45, 2.15], shut: s => stow(s, 0.3), disc: { x: 4.45, r: 1.93 }, body: body.done(), sides: decal(sides), tips, gear: gear.done(), blade: propeller(3, 1.93), bombs: bombs.done() };
}
function corsair(color) {
  const body = new Kit(), hull = [[3.2, 0.72, -0.72, 0.66], [2.2, 0.78, -0.84, 0.67], [1, 0.82, -0.88, 0.66], [-0.5, 1.04, -0.8, 0.52], [-1.7, 0.95, -0.64, 0.4], [-3, 0.79, -0.42, 0.26], [-4.3, 0.55, -0.14, 0.13], [-5.35, 0.3, 0.12, 0.04]];
  body.loft(hull.map(h => ring(h)), BLUE, [DARK, BLUE]);
  body.loft([[3.12, 0.755, -0.755, 0.72], [3.6, 0.76, -0.76, 0.73], [4.05, 0.7, -0.7, 0.68], [4.24, 0.6, -0.6, 0.59], [4.22, 0.53, -0.53, 0.53], [3.85, 0.52, -0.52, 0.52]].map(h => ring(h)), BLUE, [DARK, null]);
  body.loft([[3.2, 0.775, -0.775, 0.745], [3.48, 0.78, -0.78, 0.75]].map(h => ring(h)), color); engine(body, 3.86, 0.53);
  // 操縦席は、長い機首のずっと後ろ
  canopy(body, [[0.95, 0.8, 0.34], [0.55, 1.24, 0.39], [0.2, 1.33, 0.4], [-0.25, 1.28, 0.38], [-0.6, 1.1, 0.32]], 0.5, [0.52, 0.14, -0.24]); body.rod(0.025, 0.6, 'y', DARK, 2.05, 1, 0, 5);
  // 折れ曲がった翼。胴体から斜めに下がり、折れ目から外は上がる
  const mid = [[0.45, 2.66, -0.2, -0.24], [0.8, 2.66, -0.15, -0.4], [1.55, 2.64, -0.04, -0.78], [1.95, 2.63, 0, -0.92], [2.3, 2.63, 0, -0.93]];
  for (const s of [-1, 1]) { body.loft(wing(mid.map(([z, ...q]) => [s * z, ...q])), BLUE, [BLUE, INSIDE]); body.add(new THREE.BoxGeometry(0.14, 0.17, 0.72), DARK, new THREE.Matrix4().makeRotationX(s * 0.46).setPosition(2.61, -0.56, s * 1.13)); }
  body.loft(wing([[-2.53, -4.3, -4.8, 0.5, 0.03, 0.03], [-2.25, -4.05, -5.02, 0.5, 0.04, 0.04], [0, -3.75, -5.05, 0.5, 0.05, 0.05], [2.25, -4.05, -5.02, 0.5, 0.04, 0.04], [2.53, -4.3, -4.8, 0.5, 0.03, 0.03]]), BLUE);
  fin(body, [[0.45, -2.95, -4.75, 0.05], [0.9, -3.12, -4.7, 0.05], [1.7, -3.38, -4.5, 0.045], [2.15, -3.56, -4.3, 0.04], [2.36, -3.8, -4.1, 0.02]], color);
  body.box(0.5, 0.06, 0.06, STEEL, -3.62, -0.5, 0, 1.2); body.rod(0.17, 0.13, 'z', TIRE, -3.68, -0.76, 0, 12); body.box(0.7, 0.07, 0.07, STEEL, -4.15, -0.36, 0, -0.3);
  const HX = 1.6, tips = [-1, 1].map(s => {
    const l = [[0, 1.03, -1.6, 0], [s * 2.9, 0.76, -1.24, 0.72], [s * 3.55, 0.6, -0.95, 0.88, 0.08, 0.05], [s * 3.85, 0.3, -0.65, 0.95, 0.05, 0.03], [s * 3.95, 0, -0.4, 0.97, 0.03, 0.02]], k = new Kit().loft(wing(l), BLUE, [INSIDE, BLUE]);
    for (const z of [0.35, 0.6, 0.85]) k.rod(0.045, 0.12, 'x', DARK, 1.02, 0.03 + z * 0.24, s * z, 7);
    return { s, geo: k.done(), mark: wingStar(l, s, -0.2, 2.1, 2) };
  });
  const gear = new Kit(); for (const s of [-1, 1]) { strut(gear, 2.5, s * 1.9, -0.95, -1.93, 0.41); gear.box(0.07, 0.75, 0.55, BLUE, 2.62, -1.4, s * 1.9, 0.05); }
  const bombs = new Kit(); bomb(bombs, 1.4, -1.24, 0, 0.27, 1.2); for (const s of [-1, 1]) bomb(bombs, 1.4, -1.12, s * 1.05, 0.23, 1);
  return { rig: [1.95, -0.62, 1.0, 4.05], scale: 0.96, high: 2.34, wheel: 2.5, sit: 0.22, hinge: [HX, -0.93, 2.3], shut: raise(116), disc: { x: 4.5, r: 2.02 }, body: body.done(), sides: decal(flank(hull, -2, 0.2, 1.7)), tips, gear: gear.done(), blade: propeller(3, 2.02), bombs: bombs.done() };
}

function panther(color) {
  const body = new Kit(), hull = [[5.9, 0.05, -0.05, 0.05], [5.7, 0.2, -0.16, 0.19], [5.2, 0.36, -0.3, 0.36], [4.4, 0.53, -0.47, 0.55], [3.5, 0.7, -0.6, 0.7], [1.8, 0.86, -0.72, 0.78], [0, 0.93, -0.75, 0.78], [-1.6, 0.9, -0.74, 0.72], [-3.4, 0.86, -0.7, 0.55], [-4.6, 0.6, -0.58, 0.4]];
  body.loft(hull.map(h => ring(h)), BLUE, [BLUE, STEEL]); body.rod(0.34, 0.05, 'x', DARK, -4.62, 0, 0, 18); // 尾部の噴射口
  body.loft([[-2.6, 0.93, 0.3, 0.3], [-3.7, 1.02, 0.2, 0.3], [-4.8, 1, 0.42, 0.2], [-6.05, 0.95, 0.72, 0.05]].map(h => ring(h, 16)), BLUE); // 噴射口の上へ張り出す尾部
  body.loft([4.55, 4.05].map(x => { const [, t, b, w] = between(hull, x); return ring([x, t + 0.012, b - 0.012, w + 0.012]); }), color);
  for (const s of [-1, 1]) for (const y of [-0.1, 0.12]) body.rod(0.05, 0.3, 'x', DARK, 5.42, y, s * 0.27, 7);
  canopy(body, [[3.45, 0.68, 0.3], [2.85, 1.06, 0.4], [2.2, 1.26, 0.43], [1.5, 1.2, 0.4], [0.8, 0.98, 0.28], [0.5, 0.86, 0.15]], 0.4, [2.7, 1.35]);
  // 翼の付け根。三角の空気取り入れ口から後ろへ、胴体に溶け込む
  for (const s of [-1, 1]) {
    const duct = ([x, z, up, low]) => [[x, up, s * 0.6], [x, up, s * 0.72], [x, up * 0.45, s * (0.72 + (z - 0.72) * 0.45)], [x, -0.03, s * z], [x, -0.17, s * z], [x, low, s * (0.72 + (z - 0.72) * 0.4)], [x, low, s * 0.6]];
    body.loft([[1.06, 1.5, 0.36, -0.42], [0.4, 1.55, 0.4, -0.46], [-1, 1.52, 0.36, -0.42], [-2, 1.4, 0.24, -0.34], [-3.7, 0.62, 0.05, -0.15]].map(duct), BLUE, [STEEL, BLUE]);
    body.loft([[1.075, 1.42, 0.29, -0.35], [1.09, 1.42, 0.29, -0.35]].map(duct), DARK);
    body.loft(wing([[0.6, 0.85, -2.6, -0.1, 0.06, 0.05], [1.55, 0.72, -1.9, -0.1]].map(([z, ...q]) => [s * z, ...q])), BLUE, [BLUE, INSIDE]);
  }
  body.loft(wing([[-2.7, -5.4, -5.8, 1.66, 0.03, 0.03], [-2.45, -5.15, -5.9, 1.66, 0.04, 0.04], [0, -4.4, -5.95, 1.6, 0.05, 0.05], [2.45, -5.15, -5.9, 1.66, 0.04, 0.04], [2.7, -5.4, -5.8, 1.66, 0.03, 0.03]]), BLUE);
  fin(body, [[0.75, -2.3, -6, 0.035], [1.05, -3.2, -6.05, 0.04], [1.6, -4.15, -6.08, 0.05], [2.5, -4.9, -6.05, 0.05], [2.95, -5.25, -5.98, 0.045], [3.08, -5.5, -5.85, 0.02]], color);
  body.box(0.9, 0.07, 0.07, STEEL, -4.3, -0.68, 0, 0.12);
  const HX = -0.3, tips = [-1, 1].map(s => {
    const l = [[0, 1.02, -1.6, 0], [s * 3.9, 0.8, -0.6, 0.28]], k = new Kit().loft(wing(l), BLUE, [INSIDE, BLUE]);
    k.loft([[1.44, 0.02], [1.3, 0.13], [0.9, 0.25], [0.3, 0.3], [-0.4, 0.27], [-1, 0.14], [-1.35, 0.02]].map(([x, r]) => ring([x, 0.28 + r, 0.28 - r, r], 14).map(([a, b, c]) => [a, b, c + s * 3.92])), BLUE); // 翼端の燃料タンク
    k.box(1.1, 0.03, 0.03, color, 0.3, 0.58, s * 3.92);
    return { s, geo: k.done(), mark: wingStar(l, s, 0.02, 2.1, 1.9) };
  });
  const gear = new Kit(); for (const s of [-1, 1]) { strut(gear, -0.05, s * 1.3, -0.1, -1.06, 0.36, 0.22); gear.box(0.6, 0.55, 0.05, BLUE, 0, -0.55, s * 1.5); } strut(gear, 3.65, 0, -0.4, -1.5, 0.24, 0.18); gear.box(0.5, 0.5, 0.05, BLUE, 3.4, -0.8, 0.28).box(0.5, 0.5, 0.05, BLUE, 3.4, -0.8, -0.28);
  const bombs = new Kit(); for (const s of [-1, 1]) for (const z of [0.98]) bomb(bombs, 0.55, -0.66, s * z, 0.2, 1);
  return { rig: [1.5, -0.36, 0.66, 4.75], scale: 0.9, high: 1.42, wheel: -0.05, sit: 0.088, keep: true, hinge: [HX, -0.1, 1.55], shut: raise(79), body: body.done(), sides: decal(flank(hull, 2.1, 0.06, 1.5)), tips, gear: gear.done(), bombs: bombs.done() };
}

function skyraider(color) {
  const body = new Kit(), hull = [[3.75, 0.86, -0.84, 0.76], [2.8, 0.96, -0.86, 0.75], [1, 1.12, -0.82, 0.72], [-0.6, 1.1, -0.72, 0.6], [-2.4, 0.98, -0.46, 0.42], [-4.2, 0.9, -0.2, 0.25], [-6.1, 0.75, 0.12, 0.06]];
  body.loft(hull.map(h => ring(h)), BLUE, [DARK, BLUE]);
  body.loft([[3.65, 0.9, -0.88, 0.82], [4.3, 0.88, -0.87, 0.82], [4.85, 0.78, -0.79, 0.75], [5.08, 0.65, -0.66, 0.63], [5.06, 0.56, -0.57, 0.56], [4.65, 0.55, -0.55, 0.55]].map(h => ring(h)), BLUE, [DARK, null]);
  body.loft([[3.75, 0.92, -0.9, 0.84], [4.05, 0.915, -0.9, 0.845]].map(h => ring(h)), color); engine(body, 4.66, 0.56);
  for (const s of [-1, 1]) for (const y of [-0.35, -0.15, 0.05]) body.rod(0.07, 0.4, 'x', DARK, 3.55, y, s * 0.77, 8); // 排気管の列
  canopy(body, [[3.1, 0.9, 0.36], [2.65, 1.42, 0.42], [2.2, 1.56, 0.44], [1.6, 1.52, 0.42], [1, 1.28, 0.34], [0.7, 1.1, 0.24]], 0.6, [2.6, 2.1, 1.5]); body.rod(0.025, 0.6, 'y', DARK, -0.6, 1.35, 0, 5);
  body.loft(wing([[-3, 2.55, -0.18, -0.38], [-0.7, 2.75, -0.4, -0.58], [0.7, 2.75, -0.4, -0.58], [3, 2.55, -0.18, -0.38]]), BLUE, [INSIDE, INSIDE]);
  body.loft(wing([[-2.95, -4.45, -5.45, 0.85, 0.035, 0.035], [0, -3.85, -5.5, 0.85, 0.05, 0.05], [2.95, -4.45, -5.45, 0.85, 0.035, 0.035]]), BLUE);
  fin(body, [[0.75, -2.6, -6.2, 0.03], [1.05, -3.35, -6.15, 0.04], [1.5, -3.95, -6.08, 0.045], [2.5, -4.35, -5.85, 0.045], [3, -4.55, -5.72, 0.04], [3.17, -4.8, -5.6, 0.02]], color);
  body.box(0.5, 0.06, 0.06, STEEL, -4, -0.42, 0, 1.2); body.rod(0.16, 0.13, 'z', TIRE, -4.08, -0.72, 0, 12); body.box(0.8, 0.07, 0.07, STEEL, -5.1, -0.22, 0, 0.1);
  for (const s of [-1, 1]) { body.box(0.9, 0.24, 0.12, STEEL, 1.3, -0.68, s * 1.35); for (const z of [2.65]) body.rod(0.05, 0.7, 'x', DARK, 2.75, -0.4, s * z, 7); }
  const HX = 1.2, racks = Array.from({ length: 6 }, (_, i) => 0.55 + i * 0.52), tips = [-1, 1].map(s => {
    const l = [[0, 1.35, -1.38, 0], [s * 4.4, 0.86, -0.92, 0.48], [s * 4.6, 0.6, -0.8, 0.5, 0.04, 0.03]], k = new Kit().loft(wing(l), BLUE, [INSIDE, BLUE]), load = new Kit();
    for (const z of racks) { const y = z * 0.109 - 0.27; k.box(0.62, 0.2, 0.09, STEEL, 0.35, y, s * z); bomb(load, 0.4, y - 0.24, s * z, 0.13, 0.75, 0x7b8a4a); } // 翼の下に並ぶ爆弾架
    return { s, geo: k.done(), load: load.done(), mark: s < 0 ? wingStar(l, s, 0, 2.5, 2.3) : null };
  });
  const gear = new Kit(); for (const s of [-1, 1]) { strut(gear, 2.6, s * 2.1, -0.5, -1.8, 0.45, 0.26); gear.box(0.07, 0.8, 0.5, BLUE, 2.74, -1.1, s * 2.1, 0.05); }
  const bombs = new Kit(); bomb(bombs, 1.4, -1.14, 0, 0.28, 1.5); for (const s of [-1, 1]) bomb(bombs, 1.4, -1.03, s * 1.35, 0.25, 1.3);
  return { rig: [2.2, -0.67, 1.0, 4.5], scale: 0.88, high: 2.25, wheel: 2.6, sit: 0.205, hinge: [HX, -0.38, 3], shut: raise(123), disc: { x: 5.4, r: 2.05 }, body: body.done(), sides: decal(flank(hull, -1.7, 0.3, 1.8)), tips, gear: gear.done(), blade: propeller(4, 2.05), bombs: bombs.done() };
}
const KINDS = { '': hellcat, g: corsair, f: panther, a: skyraider }, made = {};
// 機体を1機分組み立てる。color は機種の色で、機首の帯と尾翼に使う
export function buildPlane(rank, color, propMat) {
  const d = made[rank] ??= KINDS[rank](color), g = new THREE.Group(), tail = new THREE.Group(), P = new THREE.Group();
  const part = (geo, m, to, shade = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = shade; o.receiveShadow = true; to.add(o); return o; };
  g.add(tail); tail.position.x = d.wheel * d.scale; tail.rotation.z = d.sit; tail.add(P); P.position.set(-d.wheel * d.scale, d.high * d.scale, 0); P.scale.setScalar(d.scale);
  part(d.body, skin, P); part(d.sides, star(), P, false);
  const tips = d.tips.map(t => { const w = new THREE.Group(); w.position.set(d.hinge[0], d.hinge[1], t.s * d.hinge[2]); P.add(w); part(t.geo, skin, w); if (t.mark) part(t.mark, star(), w, false); return { w, s: t.s, load: t.load && part(t.load, skin, w), shut: d.shut(t.s) }; });
  const gear = part(d.gear, skin, P), racks = [part(d.bombs, skin, P), ...tips.flatMap(t => t.load || [])], bombs = { set visible(on) { for (const o of racks) o.visible = on; } };
  const rig = { at: d.rig, d }; // 引き綱の取り付け位置
  if (!d.disc) return { rig, g, P, tips, gear, bombs, tail, sit: d.sit, keep: d.keep, prop: {}, blade: {} }; // ジェット機
  const blade = part(d.blade, skin, P); blade.position.x = d.disc.x;
  const prop = part(made.disc ??= new THREE.CircleGeometry(1, 28).rotateY(Math.PI / 2), propMat, P, false); prop.receiveShadow = false; prop.position.x = d.disc.x; prop.scale.setScalar(d.disc.r);
  return { rig, g, P, tips, gear, prop, blade, bombs, tail, sit: d.sit };
}
// 翼を開く度合い。0でたたむ、1で開く
const OPEN = new THREE.Quaternion();
export function spread(o, k) { for (const t of o.tips) t.w.quaternion.copy(t.shut).slerp(OPEN, k); }
