// 港と格納庫の小物。置く所ごとに1つの形へまとめるので、数を並べても軽い
import * as THREE from './lib/three.module.min.js';
import { Kit, skin } from './kit.js';
import { propeller } from './planes.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), YELLOW = 0xe0ac2c, STEEL = 0x7d8990, DARK = 0x2b3135, TIRE = 0x24282b, GLASS = 0x9fd0df, WOOD = 0x9a7a50, WOOD2 = 0x7d6140, OLIVE = 0x55704f, RED = 0xb8473a, CLOTH = 0x6f7355, IRON = 0x5c676d, LAMP = 0xf4efd8;
export const asMesh = (k, to) => { const o = new THREE.Mesh(k.done(), skin); o.castShadow = o.receiveShadow = true; to?.add(o); return o; };
// 2点を結ぶ角材と丸棒
const between = (a, b) => new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), b.clone().sub(a).normalize()), V(1, 1, 1));
export const beam = (k, a, b, w, color) => { const A = V(...a), B = V(...b); return k.add(new THREE.BoxGeometry(w, w, A.distanceTo(B)), color, between(A, B)); };
export const pipe = (k, a, b, r, color, n = 7) => { const A = V(...a), B = V(...b); return k.add(new THREE.CylinderGeometry(r, r, A.distanceTo(B), n).rotateX(Math.PI / 2), color, between(A, B)); };
// 向きと大きさを付けて、別の Kit をまるごと置く
export const place = (k, part, x, y, z, turn = 0, size = 1) => { const n = k.col.length; k.add(part.done(), 0, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(size, size, size))); k.col.splice(n, part.col.length, ...part.col); return k; };

const tire = (k, x, y, z, r = 0.5, w = 0.32) => { k.rod(r, w, 'z', TIRE, x, y, z, 16); k.rod(r * 0.55, w + 0.03, 'z', IRON, x, y, z, 12); k.rod(r * 0.2, w + 0.08, 'z', STEEL, x, y, z, 8); };
// 軍用トラック。前が +x、長さ約7m。kind は 'cover' 幌 'stake' 荷台 'tank' 燃料車
export function truck(color, kind) {
  const k = new Kit(), dim = new THREE.Color(color).multiplyScalar(0.72).getHex();
  for (const z of [-0.42, 0.42]) k.box(6.4, 0.2, 0.14, DARK, 0.1, 0.72, z);
  k.loft([[1.75, 0.98, 1.62, 0.52], [2.6, 0.98, 1.58, 0.5], [3.1, 0.96, 1.5, 0.46]].map(([x, b, t, w]) => [[x, b, -w], [x, t - 0.16, -w], [x, t, -w * 0.6], [x, t, w * 0.6], [x, t - 0.16, w], [x, b, w]]), color); // 機関室の覆い
  k.box(0.05, 0.5, 0.82, DARK, 3.12, 1.2, 0); for (let i = 0; i < 7; i++) k.box(0.05, 0.54, 0.05, color, 3.16, 1.2, -0.39 + i * 0.13);
  k.box(0.16, 0.24, 2.1, color, 3.42, 0.72, 0); for (const z of [-0.68, 0.68]) { k.rod(0.14, 0.12, 'x', LAMP, 3.2, 1.22, z, 12); k.rod(0.16, 0.1, 'x', dim, 3.12, 1.22, z, 12); }
  for (const s of [-1, 1]) { k.box(1.1, 0.07, 0.42, color, 2.45, 1.18, s * 0.86).box(0.5, 0.07, 0.42, color, 1.72, 0.98, s * 0.86).box(0.07, 0.34, 0.42, color, 3.02, 1.04, s * 0.86); k.box(1.3, 0.07, 0.3, dim, 0.95, 0.66, s * 0.95); }
  // 運転席
  k.box(1.3, 0.75, 1.9, color, 1.05, 1.3, 0).box(1.36, 0.1, 1.98, color, 1.02, 2.42, 0).box(0.08, 0.75, 1.9, color, 0.44, 2.03, 0); for (const z of [-0.92, 0.92]) k.box(0.08, 0.72, 0.08, color, 1.66, 2.03, z).box(0.08, 0.72, 0.08, color, 0.98, 2.03, z);
  k.box(0.04, 0.6, 1.74, GLASS, 1.66, 2.02, 0).box(0.07, 0.62, 0.06, color, 1.67, 2.02, 0).box(0.56, 0.58, 0.04, GLASS, 1.34, 2.01, 0.92).box(0.56, 0.58, 0.04, GLASS, 1.34, 2.01, -0.92); for (const s of [-1, 1]) k.box(0.16, 0.04, 0.05, DARK, 0.9, 1.5, s * 0.97);
  for (const z of [-0.88, 0.88]) { tire(k, 2.42, 0.5, z); for (const x of [-1.1, -2.2]) { tire(k, x, 0.5, z, 0.5, 0.42); } }
  if (kind === 'tank') {
    k.loft([[0.2, 0.7], [0.12, 0.8], [-2.95, 0.8], [-3.03, 0.7]].map(([x, r]) => Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2; return [x, 1.78 + Math.cos(a) * r, Math.sin(a) * r * 1.22]; })), color);
    for (const x of [-0.4, -1.4, -2.4]) k.loft([x - 0.04, x + 0.04].map(q => Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2; return [q, 1.78 + Math.cos(a) * 0.83, Math.sin(a) * 1.01]; })), dim);
    for (const x of [-0.9, -1.9]) k.rod(0.26, 0.14, 'y', dim, x, 2.62, 0, 14); k.box(2.8, 0.05, 0.5, dim, -1.4, 2.62, 0.55); for (const x of [-0.2, -1.4, -2.6]) k.box(0.05, 0.3, 0.05, STEEL, x, 2.78, 0.8); k.box(2.5, 0.05, 0.05, STEEL, -1.4, 2.93, 0.8);
    k.box(0.5, 0.75, 1.5, dim, -3.25, 1.2, 0).rod(0.22, 0.12, 'x', STEEL, -3.55, 1.25, 0.3, 14).rod(0.1, 0.14, 'x', RED, -3.55, 1.25, -0.35, 10); k.add(new THREE.TorusGeometry(0.28, 0.07, 6, 16), DARK, new THREE.Matrix4().setPosition(-2.6, 1.0, 1.08));
  } else {
    k.box(3.5, 0.14, 2.05, WOOD2, -1.4, 1.1, 0); for (const s of [-1, 1]) { for (const y of [1.36, 1.64]) k.box(3.5, 0.2, 0.06, color, -1.4, y, s * 1.02); for (let i = 0; i < 5; i++) k.box(0.08, 0.72, 0.1, dim, -3.05 + i * 0.82, 1.45, s * 1.05); } for (const x of [0.33, -3.13]) k.box(0.06, 0.6, 2.05, color, x, 1.45, 0);
    if (kind === 'cover') k.loft([0.36, -0.5, -1.4, -2.3, -3.16].map((x, i) => { const g = i % 2 ? -0.035 : 0; return [[x, 1.7, -1.06], [x, 2.35 + g, -1.02 - g], [x, 2.72 + g, -0.72], [x, 2.85 + g, 0], [x, 2.72 + g, 0.72], [x, 2.35 + g, 1.02 + g], [x, 1.7, 1.06]]; }), CLOTH, [CLOTH, 0x3c3f30]);
    else { place(k, crate(1.3, 0.9, 1.5), -0.55, 1.17, 0); place(k, crate(1.1, 0.7, 1), -1.95, 1.17, -0.4, 0.06); for (const [x, z] of [[-2.7, 0.45], [-2.05, 0.62]]) place(k, drum(OLIVE), x, 1.17, z, 0, 0.8); }
  }
  return k;
}
// 木箱。板の継ぎ目と、縁の補強板。底が y=0
export function crate(w, h, d, color = WOOD) {
  const k = new Kit(), t = 0.07, n = Math.max(2, Math.round(h / 0.38)); k.box(w - t, h, d - t, WOOD2, 0, h / 2, 0);
  for (let i = 0; i < n; i++) { const y = (i + 0.5) * h / n, b = h / n - 0.035; k.box(w, b, d - 0.02, color, 0, y, 0); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.2, h + 0.03, 0.2, color, x * (w / 2 - 0.08), h / 2, z * (d / 2 - 0.08));
  for (const z of [-1, 1]) for (const y of [0.1, h - 0.1]) k.box(w + 0.02, 0.18, 0.06, color, 0, y, z * (d / 2 + 0.01)); for (const x of [-1, 1]) for (const y of [0.1, h - 0.1]) k.box(0.06, 0.18, d + 0.02, color, x * (w / 2 + 0.01), y, 0);
  for (const z of [-1, 1]) beam(k, [-w / 2 + 0.15, 0.18, z * (d / 2 + 0.01)], [w / 2 - 0.15, h - 0.18, z * (d / 2 + 0.01)], 0.12, color); k.box(w + 0.03, 0.05, d + 0.03, color, 0, h, 0); return k;
}
// ドラム缶
export function drum(color) { const k = new Kit(); k.rod(0.4, 1.18, 'y', color, 0, 0.6, 0, 18); for (const y of [0.03, 0.42, 0.8, 1.18]) k.rod(0.425, 0.05, 'y', color, 0, y, 0, 18); k.rod(0.35, 0.02, 'y', new THREE.Color(color).multiplyScalar(0.75).getHex(), 0, 1.2, 0, 16).rod(0.06, 0.06, 'y', STEEL, 0.2, 1.22, 0.05, 8); return k; }
// 帆布を掛けて縄を渡した荷
function bundle(w, h, d) { const k = new Kit(), at = (x, g) => [[x, 0.02, -d / 2 - 0.15 - g], [x, h * 0.72 + g, -d / 2 - g], [x, h + g, -d * 0.3], [x, h * 1.06 + g, 0], [x, h + g, d * 0.32], [x, h * 0.75 + g, d / 2 + g], [x, 0.02, d / 2 + 0.15 + g]]; k.loft([-0.5, -0.46, -0.15, 0.2, 0.46, 0.5].map((q, i) => at(q * w, [-0.12, 0, 0.05, -0.02, 0, -0.12][i])), CLOTH); for (const q of [-0.3, 0.05, 0.36]) k.loft([-0.035, 0.035].map(o => at(q * w + o, 0.07)), 0xb9a87a); return k; }
// 積み荷を1山置く。i で種類が変わる
export function pile(k, i, x, y, z, r) {
  const turn = (r(9) - 0.5) * 0.5, p = new Kit(), kind = i % 6;
  if (kind === 0) { place(p, crate(3.2, 2, 2.4), 0, 0, 0); if (r(1) > 0.4) place(p, crate(2, 1.3, 1.7, 0xab8a5c), -0.3, 2.05, 0, 0.2); }
  else if (kind === 1) for (let a = 0; a < 6; a++) place(p, drum([OLIVE, RED, IRON][i % 3]), (a % 3 - 1) * 0.92, 0, (a > 2 ? 0.48 : -0.48));
  else if (kind === 2) place(p, bundle(4.4 + r(2), 1.9 + r(3) * 0.8, 2.6), 0, 0, 0);
  else if (kind === 3) { for (const a of [-1.05, 1.05]) place(p, crate(1.9, 1.4, 1.9, 0x7f8a5c), a, 0, 0); place(p, crate(1.9, 1.4, 1.9, 0x7f8a5c), 0.1, 1.45, 0, 0.12); }
  else if (kind === 4) { for (let a = 0; a < 5; a++) p.box(6, 0.26, 0.34, a % 2 ? WOOD : WOOD2, 0, 0.35, -0.8 + a * 0.4).box(5.7, 0.26, 0.34, a % 2 ? WOOD2 : WOOD, 0.1, 0.64, -0.8 + a * 0.4); for (const a of [-2, 2]) p.box(0.25, 0.22, 2.2, WOOD2, a, 0.11, 0); }
  else { for (const [a, b, h] of [[-0.72, 0, 0.55], [0.72, 0, 0.55], [0, 0, 1.75]]) p.rod(0.62, 3.6, 'z', IRON, a * 0.9, h + 0.08, b, 16).rod(0.5, 3.64, 'z', DARK, a * 0.9, h + 0.08, b, 16); for (const a of [-1.35, 1.35]) p.box(0.2, 0.3, 3, WOOD2, a, 0.15, 0); } // 太い管
  return place(k, p, x, y, z, turn, 1.2);
}
// 岸壁の脚の長いクレーン。base は動かず、top が回る。腕は -z 向き
export function crane() {
  const b = new Kit(), t = new Kit(), Y = YELLOW, s = (k, a, c, w, m = Y) => beam(k, a, c, w, m);
  for (const a of [-9, 9]) for (const z of [-10, 10]) { s(b, [a, 1.6, z], [a * 0.6, 34, z * 0.45], 1.7); b.box(5, 1.1, 1.8, Y, a, 1.4, z); for (const q of [-1.6, 0, 1.6]) b.rod(0.55, 0.7, 'z', DARK, a + q, 0.55, z, 12); }
  for (const z of [-10, 10]) { s(b, [-8.4, 6, z * 0.9], [8.4, 6, z * 0.9], 1.1); s(b, [-8.2, 7, z * 0.89], [6.2, 26, z * 0.58], 0.6); s(b, [8.2, 7, z * 0.89], [-6.2, 26, z * 0.58], 0.6); }
  for (const a of [-1, 1]) s(b, [a * 6.7, 22, -6.4], [a * 6.7, 22, 6.4], 0.9);
  for (const z of [5.6, 6.6]) s(b, [9.2, 1.5, z * 1.45], [6.2, 34, z * 0.72], 0.16, STEEL); for (let i = 1; i < 22; i++) { const q = i / 22, x = 9.2 - 3 * q, z = 1.45 - 0.73 * q; s(b, [x, 1.5 + 32.5 * q, 5.6 * z], [x, 1.5 + 32.5 * q, 6.6 * z], 0.12, STEEL); } // はしご
  b.box(14, 1.6, 12, Y, 0, 34.6, 0).rod(4.6, 2, 'y', DARK, 0, 37, 0, 24); for (const a of [-6.8, 6.8]) { b.box(0.12, 0.12, 12, STEEL, a, 36.6, 0); for (const z of [-5.8, -2, 2, 5.8]) b.box(0.12, 1.3, 0.12, STEEL, a, 36, z); }
  t.box(8.6, 7, 14, 0x8b969b, 0, 4, 3).box(9, 0.6, 14.6, IRON, 0, 7.7, 3).box(9.4, 4.4, 5, DARK, 0, 3.4, 12.6); for (const a of [-4.33, 4.33]) for (const z of [-1, 3, 7]) t.box(0.08, 1.8, 2, GLASS, a, 5, z);
  t.box(3.2, 3.6, 3.8, Y, 5, 4.4, -5).box(3.3, 1.7, 3.9, GLASS, 5, 5, -5.05).box(3.5, 0.3, 4.1, Y, 5, 6.35, -5); for (const [x, z] of [[3.4, -6.95], [6.6, -6.95], [5, -6.98]]) t.box(0.14, 1.8, 0.14, Y, x, 5, z);
  for (const a of [-1, 1]) s(t, [a * 2.6, 8, 5], [a * 1.3, 27, 3], 0.7); t.box(4, 0.9, 1.3, Y, 0, 27, 3).rod(0.9, 1, 'x', DARK, 0, 27.4, 3, 14); s(t, [-2.2, 14, 4.4], [2.2, 14, 4.4], 0.4); s(t, [-1.8, 20.5, 3.7], [1.8, 20.5, 3.7], 0.4);
  const at = (k, a, up) => [a * 2.4 * (1 - 0.7 * k), 6 + 38 * k + (up ? 3 - 1.8 * k : 0), -5 - 51 * k], N = 13;
  for (const a of [-1, 1]) { for (const up of [0, 1]) s(t, at(0, a, up), at(1, a, up), 0.45); for (let k = 0; k < N; k++) s(t, at(k / N, a, k % 2), at((k + 1) / N, a, 1 - k % 2), 0.24); } for (let k = 0; k <= N; k++) { s(t, at(k / N, -1, 1), at(k / N, 1, 1), 0.22); s(t, at(k / N, -1, 0), at(k / N, 1, 0), 0.22); }
  for (const a of [-0.4, 0.4]) { s(t, [a, 27.5, 3], at(1, a, 1), 0.14, DARK); pipe(t, [a, 44, -56], [a, 15, -56], 0.1, DARK, 5); } t.rod(1, 0.9, 'x', DARK, 0, 44.4, -56, 14).box(1.8, 2, 1.2, RED, 0, 14.2, -56).rod(0.7, 0.5, 'x', DARK, 0, 14.4, -55.9, 12); t.add(new THREE.TorusGeometry(0.75, 0.22, 7, 16, Math.PI * 1.5).rotateY(Math.PI / 2), DARK, new THREE.Matrix4().setPosition(0, 12.2, -56));
  const c = new THREE.Group(), top = new THREE.Group(); asMesh(b, c); top.position.y = 38; asMesh(t, top); c.add(top); return { c, top };
}
// れんがの倉庫。正面が -z、床が y=0。棟は x の向き
export function warehouse(w, h, no) {
  const k = new Kit(), D = 60, F = -D / 2, BRICK = 0x8b5a45, STONE = 0x9a958a, ROOF = 0x4f5a60, DOOR = 0x3f5a52;
  k.box(w, h, D, BRICK, 0, h / 2, 0).box(w + 0.8, 1.6, D + 0.8, STONE, 0, 0.8, 0).box(w + 1, 0.9, D + 1, STONE, 0, h - 0.4, 0);
  k.loft([-1, 1].map(s => [[s * (w / 2 - 0.5), h - 0.5, -D / 2], [s * (w / 2 - 0.5), h + 11, 0], [s * (w / 2 - 0.5), h - 0.5, D / 2]]), BRICK); // 妻の壁
  for (const s of [-1, 1]) { const L = Math.hypot(33, 12); k.add(new THREE.BoxGeometry(w + 4, 0.8, L), ROOF, new THREE.Matrix4().makeRotationX(s * Math.atan2(12, 33)).setPosition(0, h + 6, s * 16.4)); for (let x = -w / 2; x <= w / 2; x += 5) k.add(new THREE.BoxGeometry(0.25, 0.3, L), 0x59666d, new THREE.Matrix4().makeRotationX(s * Math.atan2(12, 33)).setPosition(x, h + 6.5, s * 16.5)); }
  k.box(w * 0.7, 3, 6, 0x5d676b, 0, h + 12.6, 0).box(w * 0.72, 0.5, 7.4, ROOF, 0, h + 14.3, 0); for (let x = -w * 0.33; x < w * 0.34; x += 4) k.box(2.8, 1.7, 0.2, GLASS, x, h + 12.9, -3.05); // 棟の明かり取り
  const bays = Math.round(w / 15), step = w / bays; for (let i = 0; i <= bays; i++) k.box(1.6, h - 1, 0.9, 0x7d4f3c, -w / 2 + i * step + (i ? i === bays ? -0.8 : 0 : 0.8), h / 2, F - 0.4);
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + (i + 0.5) * step, wide = Math.min(6.6, step * 0.3);
    if (i % 2 === 1 || bays < 3) { // 荷役の扉。つり下げの引き戸と、ひさし
      k.box(wide * 1.5, 9.5, 0.3, 0x23292b, x, 4.8, F - 0.1); for (const s of [-1, 1]) { k.box(wide * 0.9, 9.4, 0.4, DOOR, x + s * wide * 0.86, 4.8, F - 0.6); beam(k, [x + s * wide * 0.45, 0.7, F - 0.85], [x + s * wide * 1.28, 8.9, F - 0.85], 0.35, 0x4c6a61); for (const y of [0.6, 9.2]) k.box(wide * 0.9, 0.4, 0.2, 0x4c6a61, x + s * wide * 0.86, y, F - 0.85); }
      k.box(wide * 3, 0.35, 0.5, IRON, x, 9.8, F - 0.7); k.add(new THREE.BoxGeometry(wide * 2.6, 0.3, 4.4), ROOF, new THREE.Matrix4().makeRotationX(-0.22).setPosition(x, 11.2, F - 2.3)); for (const s of [-1, 1]) beam(k, [x + s * wide * 1.2, 8.4, F - 0.3], [x + s * wide * 1.2, 10.9, F - 3.8], 0.25, IRON);
    } else for (const s of [-1, 1]) { const u = x + s * step * 0.2; k.box(4.2, 6.2, 0.3, STONE, u, 5.6, F - 0.05).box(3.4, 5.4, 0.3, GLASS, u, 5.6, F - 0.15); for (const a of [-0.85, 0, 0.85]) k.box(0.16, 5.4, 0.16, 0xd8d3c2, u + a, 5.6, F - 0.32); for (const a of [-1.3, 0, 1.3]) k.box(3.4, 0.16, 0.16, 0xd8d3c2, u, 5.6 + a, F - 0.32); }
    k.box(step * 0.55, 3.2, 0.3, STONE, x, h - 6, F - 0.05).box(step * 0.55 - 0.8, 2.4, 0.3, GLASS, x, h - 6, F - 0.15); for (let a = -2; a <= 2; a++) k.box(0.16, 2.4, 0.16, 0xd8d3c2, x + a * step * 0.095, h - 6, F - 0.32);
  }
  const g = new THREE.Group(); asMesh(k, g);
  const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'); q.fillStyle = '#e8e0cc'; q.beginPath(); q.arc(64, 64, 60, 0, 7); q.fill(); q.fillStyle = '#33454f'; q.font = 'bold 88px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(no, 64, 70);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24).rotateY(Math.PI), new THREE.MeshStandardMaterial({ map, roughness: 0.9 })); sign.position.set(-w / 2 + step, h - 5.6, F - 1); g.add(sign); return g; // 建屋の番号
}
// 岸壁の街灯と係船柱
export const lampPost = k => { k.rod(0.5, 0.5, 'y', IRON, 0, 0.25, 0, 10).rod(0.2, 11, 'y', IRON, 0, 5.5, 0, 8, 0.13); beam(k, [0, 10.8, 0], [0, 11.5, -2.4], 0.18, IRON); k.add(new THREE.ConeGeometry(0.9, 0.7, 14), IRON, new THREE.Matrix4().setPosition(0, 11.4, -2.6)).rod(0.4, 0.15, 'y', LAMP, 0, 11, -2.6, 12); return k; };
export const bollard = k => k.rod(0.85, 0.3, 'y', DARK, 0, 0.15, 0, 14).rod(0.55, 1.3, 'y', DARK, 0, 0.8, 0, 14, 0.45).rod(0.75, 0.4, 'y', DARK, 0, 1.55, 0, 14, 0.6);

// 格納庫の道具。どれも床が y=0
export function stand() { // 車輪付きの整備足場。段は +x へ上る。上の床は高さ約3.5m
  const k = new Kit(), Y = YELLOW, H = 3.5; for (const z of [-0.85, 0.85]) { beam(k, [0, 0.4, z], [3.1, H, z], 0.16, Y); beam(k, [0, 1.4, z], [3.1, H + 1, z], 0.07, Y); beam(k, [0, 0.4, z], [5, 0.4, z], 0.14, Y); for (const x of [3.1, 5]) { k.box(0.13, H - 0.4, 0.13, Y, x, H / 2 + 0.2, z); } beam(k, [3.1, 0.5, z], [5, H, z], 0.08, Y); beam(k, [5, 0.5, z], [3.1, H, z], 0.08, Y); for (const x of [0.3, 4.8]) k.rod(0.2, 0.16, 'z', TIRE, x, 0.2, z, 12); for (const x of [3.1, 4.05, 5]) k.box(0.07, 1, 0.07, Y, x, H + 0.5, z); k.box(1.9, 0.07, 0.07, Y, 4.05, H + 1, z).box(1.9, 0.07, 0.07, Y, 4.05, H + 0.5, z); for (const q of [0.2, 0.5, 0.8]) k.box(0.06, 1, 0.06, Y, 3.1 * q, 0.9 + (H - 0.4) * q, z); }
  for (let i = 1; i < 11; i++) { const q = i / 11; k.box(0.34, 0.06, 1.7, WOOD2, 3.1 * q, 0.4 + (H - 0.4) * q, 0); } for (let i = 0; i < 6; i++) k.box(0.29, 0.08, 1.8, WOOD, 3.25 + i * 0.32, H, 0); k.box(0.07, 0.07, 1.7, Y, 5, H + 1, 0).box(0.07, 0.07, 1.7, Y, 5, H + 0.5, 0); return k;
}
export function radial() { // 台に載せた星形エンジン。前が +x
  const k = new Kit(), y = 1.75; for (const z of [-0.95, 0.95]) { beam(k, [-1.2, 0.35, z], [1.3, 0.35, z], 0.18, YELLOW); beam(k, [-1, 0.4, z], [-0.75, y, z * 0.7], 0.16, YELLOW); beam(k, [0.9, 0.4, z], [-0.7, y - 0.3, z * 0.7], 0.12, YELLOW); for (const x of [-1, 1.1]) k.rod(0.22, 0.16, 'z', TIRE, x, 0.22, z, 12); } for (const x of [-1.15, 1.25]) k.box(0.18, 0.18, 1.9, YELLOW, x, 0.35, 0);
  k.add(new THREE.TorusGeometry(0.75, 0.1, 6, 20).rotateY(Math.PI / 2), YELLOW, new THREE.Matrix4().setPosition(-0.75, y, 0)); k.rod(0.62, 0.7, 'x', IRON, -0.5, y, 0, 18).rod(0.42, 1.1, 'x', 0x8f9aa0, 0.1, y, 0, 18).rod(0.38, 0.5, 'x', 0x9aa5ab, 0.85, y, 0, 16, 0.2).rod(0.09, 0.4, 'x', STEEL, 1.25, y, 0, 10);
  for (const [n, x, o] of [[9, 0.32, 0], [9, -0.12, 0.35]]) for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n + o, m = r => new THREE.Matrix4().makeRotationX(a).multiply(new THREE.Matrix4().setPosition(x, r, 0)).premultiply(new THREE.Matrix4().makeTranslation(0, y, 0)); k.add(new THREE.CylinderGeometry(0.15, 0.17, 0.5, 9), 0x4a5257, m(0.65)); for (let f = 0; f < 4; f++) k.add(new THREE.CylinderGeometry(0.205, 0.205, 0.03, 9), 0x6d777c, m(0.56 + f * 0.1)); k.add(new THREE.BoxGeometry(0.3, 0.16, 0.24), 0x8f9aa0, m(0.97)); k.add(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 5), 0xc9a24a, new THREE.Matrix4().makeRotationX(a + 0.13).multiply(new THREE.Matrix4().setPosition(x + 0.16, 0.65, 0)).premultiply(new THREE.Matrix4().makeTranslation(0, y, 0))); }
  return k;
}
export function propStand(n) { // 架台に立てた予備のプロペラ
  const k = new Kit(), y = 2.25; const p = new Kit(), geo = propeller(n, 1.95), c = geo.attributes.color.array; p.add(geo.clone(), 0); p.col.splice(0, c.length, ...c); place(k, p, 0, y, 0, 0); for (const z of [-1, 1]) { beam(k, [-0.7, 0.1, z * 0.7], [0, y, z * 0.12], 0.13, WOOD); beam(k, [0.35, 0.1, z * 0.7], [-0.1, y, z * 0.12], 0.13, WOOD); beam(k, [-0.7, 0.12, z * 0.7], [0.4, 0.12, z * 0.7], 0.13, WOOD2); } beam(k, [-0.45, 0.7, -0.5], [-0.45, 0.7, 0.5], 0.1, WOOD2); return k;
}
export function bench() { // 作業台。万力と工具箱と、ばらした部品。使う側が +z
  const k = new Kit(); for (let i = 0; i < 5; i++) k.box(5.6, 0.11, 0.3, i % 2 ? WOOD : 0x8c6d46, 0, 1.12, -0.64 + i * 0.32); k.box(5.2, 0.08, 1.4, WOOD2, 0, 0.35, 0); for (const x of [-2.6, 2.6]) for (const z of [-0.65, 0.65]) k.box(0.15, 1.1, 0.15, WOOD2, x, 0.55, z);
  k.box(5.6, 0.9, 0.06, WOOD2, 0, 1.75, -0.78); for (let i = 0; i < 9; i++) { const x = -2.3 + i * 0.56, l = 0.35 + i % 3 * 0.1; k.box(0.05, l, 0.04, STEEL, x, 1.75, -0.72).box(i % 2 ? 0.16 : 0.1, 0.1, 0.05, i % 3 ? STEEL : RED, x, 1.75 + l / 2, -0.72); } // 工具を掛けた板
  k.box(0.8, 0.34, 0.42, RED, -1.9, 1.35, 0.1).box(0.84, 0.05, 0.46, 0x9c3a2f, -1.9, 1.53, 0.1).box(0.4, 0.04, 0.05, STEEL, -1.9, 1.6, 0.1); k.box(0.3, 0.12, 0.3, IRON, 0.2, 1.24, 0.5).box(0.14, 0.24, 0.3, IRON, 0.1, 1.4, 0.5).box(0.14, 0.24, 0.3, IRON, 0.34, 1.4, 0.5).rod(0.03, 0.4, 'x', STEEL, 0.55, 1.36, 0.5, 6).rod(0.025, 0.3, 'z', STEEL, 0.74, 1.36, 0.5, 6);
  for (let i = 0; i < 4; i++) k.rod(0.11, 0.3, 'y', 0x9aa5ab, 1.3 + i * 0.32, 1.32, -0.1 + i % 2 * 0.2, 12); k.box(1.1, 0.42, 0.8, OLIVE, 1.5, 0.6, 0); place(k, crate(0.9, 0.5, 0.8), -1.6, 0.39, 0); return k;
}
export function shelf() { // 壁際の部品棚。正面が +z
  const k = new Kit(); for (const x of [-2.4, 0, 2.4]) for (const z of [-0.5, 0.5]) k.box(0.12, 3.6, 0.12, IRON, x, 1.8, z); for (const y of [0.3, 1.35, 2.4, 3.45]) k.box(5, 0.09, 1.1, WOOD2, 0, y, 0);
  const C = [WOOD, OLIVE, 0xab8a5c, RED, IRON]; for (let i = 0; i < 12; i++) { const x = -1.95 + i % 4 * 1.3, y = [0.35, 1.4, 2.45][i >> 2], h = 0.45 + (i * 7 % 4) * 0.12; if (i % 5 === 3) for (const a of [-0.25, 0.25]) k.rod(0.2, 0.6, 'y', C[i % 5], x + a, y + 0.3, 0, 12); else k.box(0.95, h, 0.8, C[i % 5], x, y + h / 2, 0).box(0.4, 0.15, 0.02, 0xe8e0cc, x, y + h * 0.6, 0.41); } return k;
}
export function tireStack() { const k = new Kit(); for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.42, 0.17, 8, 20).rotateX(Math.PI / 2), TIRE, new THREE.Matrix4().setPosition(i % 2 * 0.06, 0.17 + i * 0.3, 0)); return k; }
export function extinguisher() { const k = new Kit(); k.rod(0.3, 1.3, 'y', RED, 0, 1.05, 0, 14); k.add(new THREE.SphereGeometry(0.3, 14, 8), RED, new THREE.Matrix4().setPosition(0, 1.7, 0)).rod(0.08, 0.25, 'y', 0xb08a45, 0, 2.05, 0, 8); for (const z of [-0.38, 0.38]) { k.rod(0.36, 0.1, 'z', TIRE, -0.1, 0.36, z, 14); beam(k, [-0.1, 0.36, z * 0.9], [-0.55, 1.9, z * 0.9], 0.06, IRON); } beam(k, [-0.55, 1.9, -0.36], [-0.55, 1.9, 0.36], 0.06, IRON); k.add(new THREE.TorusGeometry(0.24, 0.05, 6, 14).rotateY(Math.PI / 2), DARK, new THREE.Matrix4().setPosition(0.33, 1.15, 0)); return k; } // 車輪付きの消火器
