// 空母の艦橋と対空砲、甲板の縁の物。前が +x、右舷が +z
import * as THREE from './lib/three.module.min.js';
import { Kit } from './kit.js';
import { asMesh, place, beam, pipe } from './props.js';
import { person } from './people.js';
const GREY = 0x7d8990, LIGHT = 0x8d989e, DECK = 0x4a565e, DARK = 0x2b3135, GLASS = 0x9fd0df, IRON = 0x5c676d, RED = 0xb8473a, LAMP = 0xf4efd8, RAFT = 0xb9a87a, NET = 0x59656d;
// 角を落とした箱の輪郭。f: 前の角 a: 後ろの角
const ring = (x0, x1, w, f, a, z = 0) => [[x0 + a, z - w], [x1 - f, z - w], [x1, z - w + f], [x1, z + w - f], [x1 - f, z + w], [x0 + a, z + w], [x0, z + w - a], [x0, z - w + a]];
const slab = (k, r, y0, y1, color) => k.loft([y0, y1].map(y => r.map(([x, z]) => [x, y, z])), color);
const sides = r => r.map((a, i) => { const b = r[(i + 1) % r.length]; return { a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]), t: -Math.atan2(b[1] - a[1], b[0] - a[0]) }; });
const plate = (k, l, h, d, color, x, y, z, t) => k.add(new THREE.BoxGeometry(l, h, d), color, new THREE.Matrix4().makeRotationY(t).setPosition(x, y, z));
// 輪郭に沿って窓を並べる・手すりを立てる・ふちの壁を立てる
const windows = (k, r, y, h, w = 0.95) => { for (const { a, b, l, t } of sides(r)) { const n = Math.floor((l - 0.2) / (w + 0.22)); for (let i = 0; i < n; i++) { const q = (i + 0.5) / n; plate(k, w, h, 0.12, GLASS, a[0] + (b[0] - a[0]) * q, y, a[1] + (b[1] - a[1]) * q, t); } } };
const rail = (k, r, y, skip = () => false) => { for (const { a, b, l, t } of sides(r)) { if (skip(a, b)) continue; const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; for (const h of [0.5, 1]) plate(k, l, 0.06, 0.06, LIGHT, x, y + h, z, t); const n = Math.max(1, Math.round(l / 1.8)); for (let i = 0; i < n; i++) k.box(0.07, 1, 0.07, LIGHT, a[0] + (b[0] - a[0]) * i / n, y + 0.5, a[1] + (b[1] - a[1]) * i / n); } };
const wall = (k, r, y, h, color) => { for (const { a, b, l, t } of sides(r)) plate(k, l + 0.08, h, 0.12, color, (a[0] + b[0]) / 2, y + h / 2, (a[1] + b[1]) / 2, t); };
const floor = (k, r, y) => slab(k, r, y - 0.12, y + 0.06, DECK);
const door = (k, x, y, z) => { k.box(0.9, 1.9, 0.1, IRON, x, y + 1.05, z).box(0.7, 1.65, 0.14, LIGHT, x, y + 1.05, z).box(0.08, 0.2, 0.2, DARK, x + 0.25, y + 1.05, z); };
const ladder = (k, x, y0, y1, z) => { for (const a of [-0.22, 0.22]) k.box(0.06, y1 - y0, 0.06, LIGHT, x + a, (y0 + y1) / 2, z); for (let y = y0 + 0.3; y < y1; y += 0.42) k.box(0.44, 0.05, 0.05, LIGHT, x, y, z); };

// 12.7cm連装砲。砲身は人の頭より上を通る
function twin() {
  const k = new Kit(); k.rod(2.2, 0.9, 'y', IRON, 0, 0.45, 0, 24);
  k.loft([[-2.3, 1.65, 2.75], [-1.7, 2, 3.05], [0.8, 2.1, 3.1], [1.9, 1.85, 2.1]].map(([x, w, t]) => [[x, 0.9, -w], [x, t - 0.25, -w], [x, t, -w + 0.3], [x, t, w - 0.3], [x, t - 0.25, w], [x, 0.9, w]]), GREY);
  for (const z of [-0.7, 0.7]) { k.box(0.9, 0.9, 0.55, DARK, 1.35, 2.35, z); beam(k, [1.2, 2.25, z], [2.6, 2.85, z], 0.42, GREY); pipe(k, [2.4, 2.76, z], [6, 4.3, z], 0.15, GREY, 10); pipe(k, [5.9, 4.26, z], [6.06, 4.33, z], 0.12, DARK, 10); }
  for (const s of [-1, 1]) { k.box(1.1, 1.5, 0.08, LIGHT, -0.7, 1.95, s * 2.08); k.box(0.5, 0.35, 0.3, IRON, 0.6, 2.75, s * 2.08); } k.rod(0.4, 0.35, 'y', IRON, -0.6, 3.2, 0.9, 12).rod(0.4, 0.35, 'y', IRON, -0.6, 3.2, -0.9, 12); return k;
}
// 40mm四連装機関砲。床が y=0、砲口は +x
export function quad() {
  const k = new Kit(); k.rod(1.15, 0.3, 'y', IRON, 0, 0.15, 0, 18).box(1.5, 0.5, 2, GREY, -0.1, 0.55, 0);
  for (const z of [-0.95, 0.95]) k.box(1, 0.9, 0.14, GREY, 0, 1.05, z); k.box(0.1, 1, 0.85, LIGHT, 0.75, 1.2, -1).box(0.1, 1, 0.85, LIGHT, 0.75, 1.2, 1);
  for (const z of [-0.62, -0.38, 0.38, 0.62]) { beam(k, [-0.7, 1.05, z], [0.4, 1.45, z], 0.22, DARK); pipe(k, [0.3, 1.42, z], [2.3, 2.15, z], 0.055, DARK, 7); pipe(k, [2.1, 2.08, z], [2.4, 2.19, z], 0.1, DARK, 7); } for (const z of [-0.5, 0.5]) k.box(0.5, 0.35, 0.4, 0xb08a45, -0.35, 1.5, z); return k;
}
// 対空砲の囲い。甲板の縁の外、一段低い所に張り出す
function tub() {
  const k = new Kit(), r = Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6 + Math.PI / 12; return [Math.cos(a) * 2.5, Math.sin(a) * 2.9]; }); slab(k, r, -0.25, 0.05, DECK); wall(k, r, 0, 1, GREY);
  for (const z of [-1.4, 1.4]) beam(k, [1.6, -0.2, z], [-2.2, -3.4, z], 0.3, IRON); return place(k, quad(), 0, 0.05, 0);
}
// 射撃指揮装置。上に小さなおわん形のレーダー
function director() {
  const k = new Kit(); k.rod(1.15, 1, 'y', GREY, 0, 0.5, 0, 18); k.loft([[-1.5, 1.2, 2.6], [-1.1, 1.45, 2.8], [1, 1.45, 2.8], [1.5, 1.1, 2.4]].map(([x, w, t]) => [[x, 1, -w], [x, t, -w], [x, t, w], [x, 1, w]]), LIGHT);
  k.rod(0.16, 3.7, 'z', IRON, 0.4, 2.1, 0, 10); for (const z of [-0.7, 0, 0.7]) k.box(0.1, 0.35, 0.4, DARK, 1.36, 2.1, z);
  const P = [[1.0, 0.95], [0.72, 0.68], [0.62, 0.25]].map(([x, q]) => Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8; return [x, 3.7 + Math.cos(a) * q, Math.sin(a) * q]; })); k.loft(P, LIGHT, [IRON, LIGHT]); k.box(0.5, 0.9, 0.5, IRON, 0.3, 3.1, 0).rod(0.05, 0.7, 'x', DARK, 1.3, 3.7, 0, 6); return k;
}
const searchlight = (k, x, y, z, s) => { k.rod(0.3, 0.7, 'y', IRON, x, y + 0.35, z, 10).rod(0.5, 0.7, 'z', GREY, x, y + 1.15, z, 16).rod(0.44, 0.04, 'z', LAMP, x, y + 1.15, z + s * 0.36, 16); };
// 回る対空レーダー。網目の四角い空中線
function mattress() { const k = new Kit(); for (let i = 0; i <= 6; i++) { k.box(0.08, 0.08, 4.8, DARK, 0.45, -2 + i * 0.67, 0).box(0.08, 4, 0.08, DARK, 0.45, 0, -2.4 + i * 0.8); } for (const y of [-1.35, 0, 1.35]) for (let i = 0; i < 6; i++) k.box(0.06, 0.5, 0.06, LIGHT, 0.75, y, -2 + i * 0.8).box(0.3, 0.05, 0.05, LIGHT, 0.6, y, -2 + i * 0.8); for (const z of [-1.2, 1.2]) for (const y of [-1.4, 1.4]) beam(k, [0.45, y, z], [-0.1, -0.2, 0], 0.12, IRON); k.box(0.5, 0.8, 0.8, IRON, -0.1, -0.2, 0).rod(0.2, 2.4, 'y', IRON, -0.1, -1.4, 0, 10); return k; }

// 艦橋と煙突。x 7～37、z 18～25 に収まる。top が回るレーダー
export function island(to, guns) {
  const g = new THREE.Group(), k = new Kit(); g.position.set(22, 0, 21.5); to.add(g);
  const A = ring(-14.8, 14.8, 3.5, 1.6, 1.2), B = ring(-13, 13.6, 3.1, 1.6, 1), C = ring(1.4, 13, 3, 1.5, 0.5), D = ring(2.4, 12.6, 3.3, 1.6, 0.5), E = ring(3.2, 11.4, 2.5, 1.3, 0.5);
  slab(k, A, 0, 3.1, GREY); floor(k, ring(-14.9, 14.9, 3.6, 1.6, 1.2), 3.1); rail(k, A, 3.1);
  slab(k, B, 3.1, 6.1, GREY); floor(k, ring(-13.2, 13.9, 3.4, 1.7, 1), 6.1); rail(k, ring(-13.1, 13.8, 3.3, 1.7, 1), 6.1);
  slab(k, C, 6.1, 8.9, GREY); windows(k, C, 7.9, 0.85); floor(k, ring(1.2, 14, 3.9, 1.8, 0.5), 8.9); wall(k, ring(1.3, 13.9, 3.8, 1.8, 0.5), 8.9, 0.95, GREY); // 司令の艦橋と、その上の見張りの通路
  slab(k, ring(2.8, 11.9, 2.5, 1.3, 0.5), 8.9, 11.6, GREY); windows(k, ring(2.8, 11.9, 2.5, 1.3, 0.5), 10.7, 0.95); floor(k, D, 11.6); wall(k, ring(2.6, 12.4, 3.15, 1.6, 0.5), 11.6, 0.95, GREY); // 操舵の艦橋
  k.rod(1.4, 0.9, 'y', GREY, 9.2, 12, 0, 18); place(k, director(), 9.2, 12.3, 0);
  // 甲板を見下ろす、発着艦指揮所の張り出し
  slab(k, ring(-3.6, 1.2, 1.5, 0.5, 0.5, -2.9), 6.1, 6.4, DECK); slab(k, ring(-3.4, 1, 1.3, 0.5, 0.5, -2.9), 6.4, 7.3, GREY); windows(k, ring(-3.4, 1, 1.3, 0.5, 0.5, -2.9), 7.9, 1, 0.85); slab(k, ring(-3.4, 1, 1.22, 0.5, 0.5, -2.9), 7.3, 8.5, DARK); slab(k, ring(-3.7, 1.2, 1.55, 0.5, 0.5, -2.9), 8.5, 8.7, DECK);
  // 扉・舷窓・はしご・救命いかだ
  for (const s of [-1, 1]) { for (const x of [-11, -3, 5.4]) door(k, x, 0, s * 3.5); for (const x of [-9, 8]) door(k, x, 3.1, s * 3.1); for (let x = -8.5; x < 13; x += 1.9) if (Math.abs(x + 3) > 0.9 && Math.abs(x - 5.4) > 0.9) k.rod(0.2, 0.1, 'z', DARK, x, 2, s * 3.5, 12); ladder(k, -12.4, 0, 3.2, s * 3.62); ladder(k, 11, 3.1, 6.2, s * 3.24); ladder(k, 2, 6.1, 9, s * 3.12); for (const x of [-6.5, -4.7, 1.4, 3.2]) { k.add(new THREE.TorusGeometry(0.62, 0.17, 6, 14).scale(1.25, 1, 1), RAFT, new THREE.Matrix4().setPosition(x, 4.6, s * 3.25)); } }
  k.box(4, 0.2, 0.2, IRON, -6, 2.9, -3.62).box(0.5, 0.9, 0.35, RED, 9.6, 0.6, -3.62); // 配管と消火具入れ
  // 煙突。ふちの帯と、口の中の仕切り
  const oval = (y, a, b) => Array.from({ length: 28 }, (_, i) => { const t = i * Math.PI / 14; return [-7 + Math.cos(t) * a - (y - 6) * 0.05, y, Math.sin(t) * b]; });
  k.loft([oval(6.1, 4.6, 2.7), oval(14, 4.3, 2.5)], GREY); k.loft([oval(6.1, 5, 3), oval(6.9, 4.8, 2.9)], IRON); k.loft([oval(12.3, 4.5, 2.7), oval(12.55, 4.5, 2.7)], IRON); k.loft([oval(14, 4.55, 2.75), oval(15.3, 4.6, 2.8)], DARK); k.loft([oval(15.3, 4.1, 2.35), oval(15.34, 4.1, 2.35)], 0x111416); for (const x of [-9, -7.4, -5.8]) k.box(0.16, 0.12, 4.4, IRON, x, 15.38, 0); k.box(7.8, 0.12, 0.16, IRON, -7.4, 15.38, 0);
  for (const s of [-1, 1]) { pipe(k, [-3.6, 6, s * 1.4], [-3.9, 15.9, s * 1.3], 0.16, LIGHT, 8); ladder(k, -7.2, 6.1, 14, s * 2.72); slab(k, ring(-9.6, -4.6, 0.75, 0.3, 0.3, s * 3.1), 9.3, 9.5, DECK); rail(k, ring(-9.6, -4.6, 0.75, 0.3, 0.3, s * 3.1), 9.5, (a, b) => Math.abs(a[1]) + Math.abs(b[1]) < 5.4); searchlight(k, -8.4, 9.5, s * 3.1, s); searchlight(k, -5.8, 9.5, s * 3.1, s); for (const x of [-9, -5.2]) beam(k, [x, 9.3, s * 3.7], [x, 7.6, s * 2.6], 0.14, IRON); }
  k.rod(1.1, 2.3, 'y', GREY, -12.4, 4.2, 0, 16); // 後ろ側
  // 三脚の柱と、その上の帆柱
  const T = 17.2; for (const [x, z] of [[-1.4, -1.9], [-1.4, 1.9]]) pipe(k, [x, 6.1, z], [0.9, T, z * 0.25], 0.2, GREY, 10); pipe(k, [1.4, 6.1, 0], [1.4, T, 0], 0.28, GREY, 12); for (const y of [11.6, 14.4]) { const q = (y - 6.1) / (T - 6.1), x = -1.4 + 2.3 * q, z = 1.9 - 1.42 * q; beam(k, [x, y, -z], [x, y, z], 0.14, GREY); for (const s of [-1, 1]) beam(k, [x, y, s * z], [1.4, y, 0], 0.14, GREY); }
  const P = ring(-1.4, 4.4, 1.8, 0.7, 0.7); floor(k, P, T); rail(k, P, T); ladder(k, 1.4, 12.6, T, -0.34);
  pipe(k, [-0.4, T, 0], [-0.4, 27.5, 0], 0.17, LIGHT, 10); for (const [y, l] of [[23.6, 4.4], [25.6, 2.6]]) { beam(k, [-0.4, y, -l], [-0.4, y, l], 0.14, LIGHT); for (const s of [-1, 1]) { beam(k, [-0.4, y, s * l * 0.8], [-0.4, y + 1.2, 0], 0.05, IRON); k.rod(0.09, 0.4, 'y', LAMP, -0.4, y + 0.25, s * l, 8); } } k.rod(0.45, 0.35, 'y', LIGHT, -0.4, 27.6, 0, 12);
  for (const s of [-1, 1]) pipe(k, [-0.4, 23.6, s * 3.6], [-2, 9, s * 3], 0.03, DARK, 4); // 信号旗の綱と旗
  [0xb8473a, 0xe8e6dc, 0xe0ac2c, 0x3b5f8f].forEach((c, i) => { const q = 0.12 + i * 0.085, x = -0.4 - 1.6 * q, y = 23.6 - 14.6 * q, z = 3.6 - 0.6 * q; k.box(1.3, 0.85, 0.05, c, x - 0.68, y, z); if (i % 2) k.box(0.45, 0.85, 0.07, 0xe8e6dc, x - 0.68, y, z); });
  for (const s of [-1, 1]) { pipe(k, [4.4, 12.6, s * 3], [4, 18.5, s * 3.6], 0.05, LIGHT, 5); } // むち形の空中線
  asMesh(k, g); const radar = asMesh(mattress(), g); radar.position.set(3, T + 2.7, 0);
  // 対空砲と、張り出しの外側の手すり
  const o = new Kit(); for (const x of guns) place(o, twin(), x, 0, 22, x < 0 ? Math.PI : 0); for (const [a, b] of [[-10.8, 6.8], [37.4, 66.8]]) { const z = 26.3, n = Math.round((b - a) / 2); for (let i = 0; i <= n; i++) o.box(0.08, 1.05, 0.08, LIGHT, a + (b - a) * i / n, 0.5, z); for (const y of [0.5, 1.02]) o.box(b - a, 0.06, 0.06, LIGHT, (a + b) / 2, y, z); } for (let x = -7; x <= 64; x += 5.9) beam(o, [x, -1.4, 26.2], [x, -7.6, 24.3], 0.35, IRON); asMesh(o, to);
  person(0xe8e6dc, 'hips', g, 12.9, 9, -1.4, 0.3, 1); person(0x8a7a55, 'point', g, 12.6, 9, 1.6, 0.6, 0); person(0x55704f, 'note', g, 4.6, 11.7, -2.6, Math.PI / 2, 2); person(0x8a7a55, 'stand', g, 13.1, 6.2, -2.4, 0.8, 3); // 当直の士官と見張り
  return radar;
}
// 甲板の縁。一段低い通路と手すり、対空砲の囲い。line: 縁の折れ線 free(x, r): 置いてよい所か
export function edges(to, line, s, free) {
  const k = new Kit(), at = x => { const i = Math.max(1, line.findIndex(q => q[0] >= x)), [a, u] = line[i - 1], [b, w] = line[i]; return u + (w - u) * (x - a) / (b - a || 1); }, used = [], walk = [];
  for (let x = -100; x <= 100; x += 2) { const a = at(x - 5), b = at(x + 5), m = at(x); if (Math.abs(a - b) > 0.4 || Math.abs(m - a) > 0.4 || !free(x, 5) || used.some(u => Math.abs(u - x) < 22)) continue; used.push(x); place(k, tub(), x, -2.3, s * (m + 2.3), -s * Math.PI / 2); }
  for (let x = -110; x < 108; x += 4) {
    const u = at(x), w = at(x + 4), c = x + 2; if (Math.abs(u - w) > 3 || !free(c, 2.2) || used.some(q => Math.abs(q - c) < 4.4)) continue; const l = Math.hypot(4, w - u) + 0.05, t = -s * Math.atan2(w - u, 4), z = s * ((u + w) / 2 + 0.65);
    walk.push({ x: c, z }); plate(k, l, 0.12, 1.3, DECK, c, -1.62, z, t); for (const y of [-1.05, -0.5]) plate(k, l, 0.06, 0.06, LIGHT, c, y, z + s * 0.62, t); for (const q of [-1, 1]) k.box(0.07, 1.15, 0.07, LIGHT, c + q, -1.05, z + s * 0.62 + q * (w - u) / 4 * s); beam(k, [c, -1.7, z + s * 0.5], [c, -2.9, z - s * 0.6], 0.16, IRON);
  }
  asMesh(k, to); return walk; // 通路の床がある所
}
// 縁の給油口。赤い箱に、弁の輪とホースの口
export function tap() { const k = new Kit(); k.box(1.3, 0.55, 0.7, RED, 0, -0.12, 0).box(1.36, 0.07, 0.76, 0x9c3a2f, 0, 0.17, 0).rod(0.12, 0.35, 'y', IRON, 0.3, 0.3, 0, 8); k.add(new THREE.TorusGeometry(0.2, 0.045, 5, 12).rotateX(Math.PI / 2), 0xe0ac2c, new THREE.Matrix4().setPosition(0.3, 0.46, 0)); return k.rod(0.13, 0.4, 'y', 0xb08a45, -0.32, 0.28, 0, 10); }
// 船体の横腹。格納庫の巻き上げ扉、舷窓、いかり。side(x) は船体の半幅
export function flank(to, shut) {
  const k = new Kit(); for (const s of [-1, 1]) {
    for (let x = -88; x <= 48; x += 17) if (shut(x, s)) { k.box(11, 5.6, 0.2, 0x4a555c, x, -7.6, s * 12.55); for (let y = -10.1; y < -5; y += 0.55) k.box(10.6, 0.12, 0.3, IRON, x, y, s * 12.55); for (const a of [-5.6, 5.6]) k.box(0.4, 6, 0.4, IRON, x + a, -7.6, s * 12.55); }
    for (let x = -98; x <= 50; x += 3.4) k.rod(0.24, 0.12, 'z', DARK, x, -12.6, s * 12.5, 10); k.box(160, 0.25, 0.25, IRON, -26, -11.4, s * 12.5);
    k.rod(0.5, 0.5, 'z', DARK, 98, -5, s * 7.4, 14); beam(k, [98, -5, s * 7.7], [98, -8, s * 7.5], 0.35, DARK); beam(k, [96.7, -7.3, s * 7.6], [98, -8.4, s * 7.6], 0.4, DARK); beam(k, [99.3, -7.3, s * 7.6], [98, -8.4, s * 7.6], 0.4, DARK); // いかり
  } asMesh(k, to);
}
// 発着艦の可否を示す灯火の柱
export function lampStand() { const k = new Kit(); k.rod(0.5, 0.3, 'y', IRON, 0, 0.1, 0, 10).rod(0.16, 1.3, 'y', IRON, 0, 0.7, 0, 8); return k.rod(0.75, 0.2, 'y', DARK, 0, 1.3, 0, 14); }
