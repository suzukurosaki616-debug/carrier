// 飛行隊の画面の背景。海軍基地の格納庫の中。大扉は艦の側(-z)へ開いていて、岸壁の空母が見える。床は y=-8
import * as THREE from './lib/three.module.min.js';
import { person } from './people.js';
import { Kit } from './kit.js';
import { asMesh, place, truck, crate, drum, stand, radial, propStand, bench, shelf, tireStack, extinguisher } from './props.js';
const FLOOR = -8, HALF = 66, WALL = 20, RISE = 19, FRONT = 108, BACK = 262, DOOR = { w: 51, h: 27 };
const arch = x => WALL + RISE * Math.sqrt(Math.max(0, 1 - (x / HALF) ** 2)); // 床から屋根までの高さ

// 機体を置く所。真ん中は積む機体、黄色い線の外の両脇は陸に残す機体。脇に入りきらない分は扉の外へ。機首の帯と尾翼の色が両方見えるよう、斜めに並べる
const lines = (n, at) => Array.from({ length: n }, (_, i) => at(i)), out = i => (i % 2 ? 1 : -1) * Math.ceil(i / 2), YAW = -Math.PI / 2 + 0.62;
export const ROW = 5, ROWS = { z: 121, gap: 13 }; // 積む機体の1列の数と、列の場所
export const STANDS = {
  load: lines(40, i => ({ x: out(i % ROW) * 7.6, z: ROWS.z + Math.floor(i / ROW) * ROWS.gap, yaw: YAW })),
  keep: [...lines(16, i => ({ x: (i % 2 ? 1 : -1) * (i % 4 < 2 ? 26.5 : 34.1), z: 121 + Math.floor(i / 4) * 13, yaw: YAW })), ...lines(26, i => ({ x: -46 + i % 13 * 7.6, z: 93 - Math.floor(i / 13) * 13, yaw: YAW }))],
};
export function buildHangar({ mesh, box, mat, M }) {
  const g = new THREE.Group(), skin = mat(0x77827d, { side: THREE.DoubleSide }), rib = mat(0x4d5856), floor = mat(0x8f8d84), wall = mat(0x6d7873), wood = mat(0x8a6b45), paint = mat(0xd8d3bd), rust = mat(0x6d4a3c), glow = new THREE.MeshBasicMaterial({ color: 0xffefc4 }), pane = new THREE.MeshBasicMaterial({ color: 0xc9dde2 });
  let G = g; // 小物を足す先
  const long = BACK - FRONT, mid = (BACK + FRONT) / 2, Y = y => FLOOR + y;
  box(HALF * 2 + 4, 0.3, long + 4, floor, 0, Y(0), mid, g);
  // 屋根と骨組み
  const curve = (r, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const x = -(HALF + r) + 2 * (HALF + r) * i / n; return new THREE.Vector2(x, WALL + (RISE + r) * Math.sqrt(Math.max(0, 1 - (x / (HALF + r)) ** 2))); });
  const roof = new THREE.Shape([...curve(0.8), ...curve(0).reverse()]); mesh(new THREE.ExtrudeGeometry(roof, { depth: long, bevelEnabled: false }), skin, 0, FLOOR, FRONT, g);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), beam = (x1, y1, x2, y2, z, w) => { A.set(x1, Y(y1), z); B.set(x2, Y(y2), z); const o = box(w, w, A.distanceTo(B), rib, 0, 0, 0, G); o.position.copy(A).add(B).multiplyScalar(0.5); o.lookAt(B); return o; };
  for (let z = FRONT + 8; z < BACK; z += 16) {
    const p = curve(-0.6, 14), q = curve(-3.4, 14);
    for (let i = 0; i < 14; i++) { beam(p[i].x, p[i].y, p[i + 1].x, p[i + 1].y, z, 0.7); beam(q[i].x, q[i].y, q[i + 1].x, q[i + 1].y, z, 0.5); beam(...(i % 2 ? [p[i].x, p[i].y, q[i + 1].x, q[i + 1].y] : [q[i].x, q[i].y, p[i + 1].x, p[i + 1].y]), z, 0.3); }
    for (const s of [-1, 1]) box(1.4, WALL, 1.4, rib, s * (HALF - 1), Y(WALL / 2), z, g);
  }
  for (const x of [-44, -22, 0, 22, 44]) box(0.5, 0.5, long, rib, x, Y(arch(x) - 1.2), mid, g);
  // 脇の壁と窓
  for (const s of [-1, 1]) { box(1, WALL, long, wall, s * (HALF + 0.5), Y(WALL / 2), mid, g); for (let z = FRONT + 16; z < BACK - 8; z += 16) { box(0.3, 6, 10, pane, s * (HALF - 0.1), Y(14.5), z, g).castShadow = false; for (const a of [-2.5, 0, 2.5]) box(0.4, 6, 0.3, rib, s * (HALF - 0.3), Y(14.5), z + a, g); box(0.4, 0.3, 10, rib, s * (HALF - 0.3), Y(14.5), z, g); } }
  // 扉のある壁。開いた扉は左右に重なっている
  const front = new THREE.Shape([new THREE.Vector2(-HALF, 0), ...curve(0), new THREE.Vector2(HALF, 0), new THREE.Vector2(DOOR.w, 0), new THREE.Vector2(DOOR.w, DOOR.h), new THREE.Vector2(-DOOR.w, DOOR.h), new THREE.Vector2(-DOOR.w, 0)]);
  mesh(new THREE.ExtrudeGeometry(front, { depth: 1, bevelEnabled: false }), wall, 0, FLOOR, FRONT - 1, g);
  box(DOOR.w * 2 + 26, 1.2, 1.6, rib, 0, Y(DOOR.h + 0.4), FRONT + 1, g); box(DOOR.w * 2 + 26, 0.1, 2.4, M.dark, 0, Y(0.2), FRONT + 1, g);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const x = s * (DOOR.w + 6 - i * 4), z = FRONT + 1 + i * 0.9; box(13, DOOR.h - 0.6, 0.6, i ? rib : wall, x, Y(DOOR.h / 2), z, g); for (const a of [-4, 0, 4]) box(3, 5, 0.7, pane, x + a, Y(19), z + 0.05, g).castShadow = false; }
  // 扉の上の錨
  const e = new THREE.Group(); e.position.set(0, Y(32.6), FRONT + 0.5); g.add(e);
  mesh(new THREE.TorusGeometry(0.8, 0.25, 8, 20), paint, 0, 3.6, 0, e); box(0.7, 6.4, 0.5, paint, 0, -0.2, 0, e); box(3.6, 0.6, 0.5, paint, 0, 1.9, 0, e);
  mesh(new THREE.TorusGeometry(3, 0.36, 8, 24, Math.PI).rotateZ(Math.PI), paint, 0, -0.5, 0, e); for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.85, 1.6, 4), paint, s * 3, 0, 0, e);
  // 床の線
  const flat = (w, d, m, x, z) => { const o = box(w, 0.06, d, m, x, Y(0.19), z, g); o.castShadow = false; return o; };
  for (const s of [-1, 1]) flat(0.6, 100, M.yellow, s * 20.4, 163);
  const r = (i, n) => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1;
  // 吊り下げ灯
  for (const x of [-25, 25]) for (const z of [128, 158, 188]) { box(0.12, 9, 0.12, M.dark, x, Y(arch(x) - 6), z, g); mesh(new THREE.ConeGeometry(1.9, 1.3, 16, 1, true), M.green, x, Y(arch(x) - 10.4), z, g).castShadow = false; mesh(new THREE.SphereGeometry(0.75, 12, 8), glow, x, Y(arch(x) - 10.8), z, g).castShadow = false; }
  for (const [x, z, k] of [[-34, 148, 1], [34, 148, 1], [0, 190, 1.2]]) { const l = new THREE.PointLight(0xffe2ae, 260 * k, 120, 1.7); l.position.set(x, Y(23), z); g.add(l); }
  // 天井の真ん中から照らし、機体の影を床に落とす灯り
  const top = new THREE.SpotLight(0xffeccc, 2700, 190, 1.25, 0.6, 1.6); top.position.set(-14, Y(29), 116); top.target.position.set(0, Y(0), 146); top.castShadow = true;
  top.shadow.mapSize.set(2048, 2048); top.shadow.camera.near = 4; top.shadow.camera.far = 120; top.shadow.bias = -0.0006; top.shadow.normalBias = 0.05; g.add(top, top.target);
  // 整備の道具
  let who = 0; const man = (x, z, m, y = 0, pose = 'stand', turn = 0) => person(m.color.getHex(), pose, G, x, Y(0.16 + y), z, turn, who++).scale.setScalar(1.18);
  let K = new Kit(); const put = (part, x, z, turn = 0, size = 1.15) => place(K, part, x, Y(0.16), z, turn, size), cans = l => { for (const [x, z, c] of l) put(drum(c), x, z, 0, 1.25); };
  for (const s of [-1, 1]) for (const z of [140, 150, 171, 181, 196]) put(shelf(), s * 63.5, z, -s * Math.PI / 2, 1.2);
  put(bench(), 60, 126, -Math.PI / 2); put(bench(), -60, 127, Math.PI / 2); put(stand(), 49, 134, 0.5); put(radial(), -52, 118, 0.7); put(extinguisher(), 54.6, 111.5, 1); put(extinguisher(), -54.6, 111.5, 2); put(tireStack(), -60, 160.5); put(tireStack(), -61.6, 162);
  cans([[-59, 114, 0x6d4a3c], [-60.2, 115.2, 0x55704f], [59, 113, 0xb8473a], [60.3, 113.5, 0xb8473a], [59.5, 114.6, 0x7d8990]]);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(crate(1.6 + r(i, 5 + s), 1 + r(i, 7 + s) * 0.8, 1.5, i % 3 ? 0x9a7a50 : 0x7f8a5c), s * (60 + r(i, 9 + s) * 2), 206 + i * 3, r(i, 3) * 0.4);
  put(truck(0x55704f, 'tank'), -38, 78, 0, 1.35); put(truck(0x7d4fa3, 'tank'), 33, 72, 0, 1.35); asMesh(K, g);
  const team = [M.yellow, M.green, M.red, M.fuel, M.white];
  for (let i = 0; i < 14; i++) man(-40 + r(i, 8) * 80, 114.5 + Math.floor(r(i, 9) * 4) * 13, team[i % 5], 0, ['stand', 'walkA', 'hips', 'note', 'walkB', 'point', 'stand'][i % 7], r(i, 10) * 6.28);
  // 手前の作業場。機体の列が延びると、その分だけ手前へ下がる(view.js の showFleet)
  G = g.userData.front = new THREE.Group(); g.add(G);
  K = new Kit(); put(bench(), -16, 1.6, 0); put(radial(), 15.4, 1.6, 0.5); put(stand(), -25, -4.5); put(propStand(3), 9.6, 4.4, -1.1); put(propStand(4), 23.6, 4.2, -1.9); put(extinguisher(), -9.6, 3.6, 0.6); put(tireStack(), 20.4, 5.4); cans([[21.6, -3, 0xb8473a], [22.7, -2.4, 0x55704f], [21.7, -1.8, 0x55704f]]); asMesh(K, G);
  man(-16.6, 3.1, M.green, 0, 'work', Math.PI / 2); man(-12.6, -1.4, M.yellow, 0, 'note', 2.4); man(13.2, 2.4, M.red, 0, 'work', 0.5); man(15.2, -0.6, M.green, 0, 'crouch', -Math.PI / 2 + 0.3); man(-20.4, -4.5, M.fuel, 4.05, 'hips', 0.4);
  return g;
}
