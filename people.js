// 甲板員と、その道具。機首と同じく前が +x、足元が y=0。同じ形は使い回す
import * as THREE from './lib/three.module.min.js';
import { Kit, skin } from './kit.js';
export { SKINS, TROUSER, SHOE, DARK };
const V = (x, y, z) => new THREE.Vector3(x, y, z), TROUSER = 0x39485a, SHOE = 0x2a2522, SKINS = [0xd9a47c, 0xc58a62, 0x8a5a3c, 0xe2b592], STEEL = 0x87929a, DARK = 0x23282c, OLIVE = 0x55704f, YELLOW = 0xe0ac2c, WOOD = 0x8a6b45;

// 2点を結ぶ丸棒。先を細くできる
const limb = (k, a, b, r, r2, color, n = 8) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), n); return k.add(g, color, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); };
export const ball = (k, p, r, color, sx = 1, sy = 1, sz = 1) => k.add(new THREE.SphereGeometry(r, 10, 7), color, new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(p.x, p.y, p.z));
// 付け根と先の間の、ひじ・ひざの位置。bend の向きへ曲がる
export const joint = (a, b, l1, l2, bend) => { const d = b.clone().sub(a), L = Math.min(d.length(), (l1 + l2) * 0.999); d.normalize(); const p = (L * L + l1 * l1 - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - p * p)), side = bend.clone().addScaledVector(d, -bend.dot(d)).normalize(); return a.clone().addScaledVector(d, p).addScaledVector(side, h); };

// 姿勢。hip: 腰の高さと前後 lean: 上体の前傾 feet・hands: 左右の足先と手 [x, y, z]
const both = (x, y, z) => [[x, y, -z], [x, y, z]];
export const POSES = {
  stand: { hip: [0, 0.93], lean: 0.02, feet: [[0.02, 0.08, -0.13], [-0.03, 0.08, 0.13]], hands: both(0.06, 0.84, 0.3) },
  hips: { hip: [0, 0.93], lean: 0, feet: both(0, 0.08, 0.18), hands: both(0.05, 1.0, 0.19), out: 1 },
  walkA: { hip: [0, 0.9], lean: 0.1, feet: [[0.34, 0.1, -0.1], [-0.34, 0.16, 0.1]], hands: [[-0.2, 0.95, -0.28], [0.3, 1.02, 0.26]] },
  walkB: { hip: [0, 0.9], lean: 0.1, feet: [[-0.34, 0.16, -0.1], [0.34, 0.1, 0.1]], hands: [[0.3, 1.02, -0.26], [-0.2, 0.95, 0.28]] },
  push: { hip: [-0.2, 0.84], lean: 0.6, feet: [[0.08, 0.08, -0.12], [-0.6, 0.14, 0.12]], hands: both(0.62, 1.28, 0.2) },
  pushB: { hip: [-0.2, 0.84], lean: 0.6, feet: [[-0.6, 0.14, -0.12], [0.08, 0.08, 0.12]], hands: both(0.62, 1.28, 0.2) },
  crouch: { hip: [-0.08, 0.5], lean: 0.35, feet: [[0.2, 0.08, -0.15], [-0.12, 0.08, 0.15]], hands: both(0.5, 0.72, 0.12) },
  reach: { hip: [0, 0.93], lean: 0.06, feet: both(0, 0.08, 0.14), hands: both(0.28, 1.92, 0.14) },
  work: { hip: [0, 0.92], lean: 0.22, feet: both(0, 0.08, 0.15), hands: both(0.5, 1.16, 0.13) },
  direct: { hip: [0, 0.93], lean: 0, feet: both(0, 0.08, 0.2), hands: both(0.12, 1.9, 0.42) },
  point: { hip: [0, 0.93], lean: 0.04, feet: both(0, 0.08, 0.17), hands: [[0.1, 1.0, -0.2], [0.6, 1.52, 0.24]] },
  note: { hip: [0, 0.93], lean: 0.08, feet: both(0, 0.08, 0.13), hands: both(0.32, 1.2, 0.09), board: true },
  sit: { hip: [0, 0.5], lean: 0.05, feet: both(0.48, 0.12, 0.13), hands: both(0.42, 0.98, 0.16) },
  fire: { hip: [0.12, 0.66], lean: 0.5, feet: [[0.5, 0.08, -0.13], [-0.55, 0.12, 0.13]], hands: [[0.95, 1.18, -0.16], [-0.1, 0.85, 0.32]] }, // 腕を前へ振り下ろして、射出
  signal: { hip: [0, 0.9], lean: 0.1, feet: both(0, 0.08, 0.27), hands: null }, // 着艦信号士官。腕は view.js で動かす
};
const made = {};
export function figure(color, pose, tone = 0) {
  tone %= SKINS.length; const key = color + pose + tone; if (made[key]) return made[key];
  const p = POSES[pose], k = new Kit(), hip = V(p.hip[0], p.hip[1], 0), up = V(Math.sin(p.lean), Math.cos(p.lean), 0), fore = V(up.y, -up.x, 0), face = SKINS[tone], at = (h, f = 0, z = 0) => hip.clone().addScaledVector(up, h).addScaledVector(fore, f).add(V(0, 0, z));
  const oval = (h, d, w) => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return at(h, Math.cos(a) * d, Math.sin(a) * w).toArray(); });
  k.loft([oval(-0.1, 0.1, 0.15), oval(0.06, 0.12, 0.165)], TROUSER).loft([oval(0.05, 0.125, 0.17), oval(0.24, 0.13, 0.18), oval(0.42, 0.135, 0.205), oval(0.5, 0.1, 0.17), oval(0.55, 0.06, 0.07)], color);
  k.loft([oval(0.05, 0.13, 0.175), oval(0.09, 0.13, 0.175)], SHOE); // ベルト
  for (const [i, s] of [[0, -1], [1, 1]]) {
    const a = hip.clone().add(V(0, -0.02, s * 0.095)), f = V(...p.feet[i]), n = joint(a, f, 0.44, 0.44, V(1, 0, s * 0.12));
    limb(k, a, n, 0.09, 0.07, TROUSER); limb(k, n, f, 0.072, 0.06, TROUSER); ball(k, n, 0.072, TROUSER); k.box(0.27, 0.1, 0.11, SHOE, f.x + 0.06, f.y - 0.03, f.z);
    if (!p.hands) continue;
    const q = at(0.45, 0, s * 0.215), h = V(...p.hands[i]), e = joint(q, h, 0.3, 0.29, p.out ? V(-0.3, 0, s) : V(-0.4, -1, s * 0.5));
    ball(k, q, 0.078, color); limb(k, q, e, 0.066, 0.055, color); limb(k, e, h, 0.055, 0.04, color); ball(k, e, 0.056, color); ball(k, h, 0.052, face);
  }
  const c = at(0.71); limb(k, at(0.52), at(0.62), 0.055, 0.055, face); ball(k, c, 0.115, face, 1, 1.15, 0.92);
  const cap = c.clone().addScaledVector(up, 0.025).addScaledVector(fore, -0.022); ball(k, cap, 0.13, color, 1, 1.08, 1.02); // 布の帽子
  k.add(new THREE.BoxGeometry(0.05, 0.055, 0.2), DARK, new THREE.Matrix4().makeRotationZ(-p.lean).setPosition(...at(0.8, 0.1).toArray())); // 額に上げたゴーグル
  if (p.board) k.box(0.26, 0.02, 0.2, 0xe8e6dc, 0.4, 1.23, 0, 0.35);
  return made[key] = k.done();
}
export function person(color, pose, to, x, y, z, turn = 0, tone = 0) { const o = new THREE.Mesh(figure(color, pose, tone), skin); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; to.add(o); return o; }

// 道具。1つの形にまとめて返す
const once = {}, tool = (name, f) => () => { const o = new THREE.Mesh(once[name] ??= f(new Kit()).done(), skin); o.castShadow = o.receiveShadow = true; return o; };
const tire = (k, x, y, z, r, w) => k.rod(r, w, 'z', DARK, x, y, z, 14).rod(r * 0.5, w + 0.03, 'z', STEEL, x, y, z, 10);
// 爆弾。先がとがり、尾に4枚の羽根
export const bombShell = tool('bomb', k => {
  const c = (x, r) => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [x, Math.cos(a) * r, Math.sin(a) * r]; });
  k.loft([c(1.2, 0.03), c(1.08, 0.2), c(0.82, 0.34), c(0.45, 0.4), c(-0.35, 0.4), c(-0.75, 0.26), c(-1.05, 0.1)], OLIVE).loft([c(0.62, 0.392), c(0.54, 0.402)], YELLOW);
  for (const t of [0, 1, 2, 3]) k.add(new THREE.BoxGeometry(0.5, 0.36, 0.03), OLIVE, new THREE.Matrix4().makeRotationX(t * Math.PI / 2 + Math.PI / 4).multiply(new THREE.Matrix4().setPosition(-0.98, 0.24, 0))); return k;
});
// 機銃弾の箱。取っ手と、のぞいた弾帯
export const ammoBox = tool('ammo', k => { for (const z of [-0.26, 0.26]) { k.box(1.5, 0.56, 0.46, OLIVE, 0, 0, z).box(1.54, 0.08, 0.5, 0x46603f, 0, 0.27, z).box(1.52, 0.1, 0.47, YELLOW, 0, -0.02, z).box(0.3, 0.05, 0.05, DARK, 0, 0.35, z); } for (let i = 0; i < 9; i++) k.rod(0.045, 0.4, 'z', 0xc79a45, -0.56 + i * 0.14, 0.34, 0.26, 6); return k; });
// 弾を運ぶ台車
export const cart = tool('cart', k => { for (const z of [-0.5, 0.5]) k.box(2.5, 0.12, 0.12, YELLOW, 0, 0.62, z); for (const x of [-1, -0.35, 0.35, 1]) k.box(0.12, 0.1, 1.1, YELLOW, x, 0.6, 0); for (const x of [-0.4, 0.45]) for (const s of [-1, 1]) k.add(new THREE.BoxGeometry(0.14, 0.34, 0.12), WOOD, new THREE.Matrix4().makeRotationX(s * 0.5).setPosition(x, 0.8, s * 0.33)); for (const x of [-0.8, 0.8]) for (const z of [-0.68, 0.68]) tire(k, x, 0.34, z, 0.34, 0.2); for (const z of [-0.36, 0.36]) limb(k, V(-1.2, 0.62, z), V(-1.62, 1.12, z), 0.035, 0.035, STEEL, 6); limb(k, V(-1.62, 1.12, -0.42), V(-1.62, 1.12, 0.42), 0.04, 0.04, STEEL, 6); return k; });
// 牽引車
export const tractor = tool('tractor', k => { k.box(2.9, 0.5, 1.5, YELLOW, 0.5, 0.72, 0).box(1.15, 0.42, 1.3, YELLOW, 1.32, 1.16, 0).box(0.04, 0.3, 0.9, DARK, 1.91, 1.14, 0).box(0.6, 0.12, 0.7, DARK, -0.1, 1.02, 0).box(0.12, 0.5, 0.7, DARK, -0.42, 1.26, 0).box(0.14, 0.24, 1.6, DARK, 2, 0.62, 0); for (const z of [-0.45, 0.45]) k.rod(0.12, 0.06, 'x', 0xf4efd8, 1.93, 1.24, z, 10); limb(k, V(0.72, 1.3, 0), V(0.42, 1.5, 0), 0.03, 0.03, DARK, 6); k.add(new THREE.TorusGeometry(0.2, 0.03, 6, 14).rotateY(Math.PI / 2), DARK, new THREE.Matrix4().makeRotationZ(0.6).setPosition(0.4, 1.51, 0)); for (const x of [-0.4, 1.4]) for (const z of [-0.8, 0.8]) tire(k, x, 0.45, z, 0.45, 0.32); for (const z of [-0.8, 0.8]) k.box(1.05, 0.08, 0.4, YELLOW, -0.4, 0.98, z).box(1.05, 0.08, 0.4, YELLOW, 1.4, 0.98, z); limb(k, V(-0.9, 0.62, 0), V(-2.8, 0.62, 0), 0.07, 0.07, STEEL, 6); return k; });
// 巻いた給油ホースと筒先
export const hoseCoil = tool('coil', k => { for (let i = 0; i < 3; i++) k.add(new THREE.TorusGeometry(0.5 - i * 0.05, 0.075, 6, 18).rotateX(Math.PI / 2), DARK, new THREE.Matrix4().setPosition(0, 0.08 + i * 0.13, 0)); limb(k, V(0.45, 0.35, 0), V(0.85, 0.12, 0.15), 0.06, 0.04, 0xb08a45, 8); return k; });
