// カタパルトの人。合図の士官と、引き綱を掛ける係2人。sim の状態を見て動くだけで、発艦の時間や通り道には関わらない
import { Rig, poseOf } from './rig.js';
import { Bridle } from './bridle.js';
import { Kit } from './kit.js';
import { asMesh, beam } from './props.js';
const GREEN = 0x4f8f5a, YELLOW = 0xe0ac2c, GLOVE = 0xf4f1e6, LOW = -1.56, SIZE = 1.3, RUN = 2.6, STEPS = 6; // LOW: 縁の通路の床 RUN: 階段の長さ
const OUT = 0.85; // 通路を歩く線。縁からの距離
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// 甲板から縁の通路へ降りる短い階段。上は甲板と同じ高さの踊り場
function stairs(to, x, z, s) {
  const k = new Kit(), D = 0x4a565e, L = 0x8d989e, w = 1.15, c = z + s * 0.68; k.box(1.3, 0.1, w, D, x + 0.55, -0.05, c);
  for (let i = 1; i < STEPS; i++) k.box(RUN / STEPS + 0.03, 0.07, w, D, x - 0.1 - RUN * (i - 0.5) / STEPS, LOW * i / STEPS - 0.035, c);
  for (const o of [0.08, 1.24]) beam(k, [x - 0.05, -0.12, z + s * o], [x - 0.1 - RUN, LOW - 0.05, z + s * o], 0.12, 0x5c676d);
  for (const h of [0.55, 1.05]) { beam(k, [x + 1.2, h, z + s * 1.26], [x - 0.05, h, z + s * 1.26], 0.06, L); beam(k, [x - 0.05, h, z + s * 1.26], [x - 0.1 - RUN, LOW + h, z + s * 1.26], 0.06, L); k.box(0.06, 0.06, 1.2, L, x + 1.2, h, z + s * 0.68); }
  for (const [a, y] of [[1.2, 0], [-0.05, 0], [-0.1 - RUN, LOW]]) k.box(0.07, 1.1, 0.07, L, x + a, y + 0.52, z + s * 1.26); k.box(0.07, 1.1, 0.07, L, x + 1.2, 0.52, z + s * 0.12); asMesh(k, to);
}
export class CatCrew {
  // spot: カタパルトの位置 half(x): 甲板の半幅 walk: 縁の通路の床がある所(x の並び)
  constructor(to, key, spot, half, walk) {
    const u = spot.z < 0 ? -1 : 1; Object.assign(this, { key, spot, half, out: u, after: 0, hooked: null, time: 0 });
    // 通路が10m以上続く所のうち、カタパルトに一番近い端へ階段を付ける。なければ甲板の縁で待つ
    const xs = walk.map(w => w.x).sort((a, b) => b - a), top = xs.find(x => x <= 106 && x > 20 && xs.includes(x - 4) && xs.includes(x - 8)); this.top = top === undefined ? null : top + 0.6;
    if (this.top !== null) stairs(to, this.top, u * half(this.top), u);
    const man = (color, i, glove) => { const x = this.top === null ? 100 - i * 1.8 : this.top - RUN - 1.4 - i * 1.6, z = u * (half(x) + (this.top === null ? -1 : OUT)), r = new Rig(to, color, i + 1, glove); r.g.scale.setScalar(SIZE); return { r, i, x, z, home: { x, z }, v: 0, yaw: u * Math.PI / 2, path: [], goal: '' }; };
    this.b = man(GREEN, 0); this.boss = man(YELLOW, 1, GLOVE); this.a = man(GREEN, 2); this.all = [this.b, this.boss, this.a];
    this.strap = new Bridle(to, spot.z, this.b.r.trunk);
    const face = u > 0 ? 1 : 0; // 上げる腕は、艦首寄りの腕
    this.P = { stand: poseOf('stand', 6), hips: poseOf('hips', 6), hook: poseOf('crouch', 9), wait: poseOf('crouch', 6), haul: poseOf('crouch', 14), fire: poseOf('fire', 13), clear: poseOf('crouch', 8, p => { p.hands[face] = [0.12, 1.42, (face ? 1 : -1) * 0.3]; }), wind: poseOf('stand', 16, p => { p.feet = [[0, 0.08, -0.2], [0, 0.08, 0.2]]; p.hands[1 - face] = [0.05, 1, (face ? -1 : 1) * 0.2]; p.out = 0.6; }) }; this.face = face;
  }
  outside(m) { return Math.abs(m.z) > this.half(m.x) + 0.05; }
  // 床の高さ。踊り場、階段、通路
  floor(x, z, tread) { if (this.top === null || Math.abs(z) <= this.half(x) + 0.05 || x > this.top - 0.1) return 0; const k = Math.min(1, (this.top - 0.1 - x) / RUN); return LOW * (tread ? Math.min(1, Math.ceil(k * STEPS - 0.15) / STEPS) : k); }
  // 行き先までの道順。甲板と通路の行き来は、必ず階段を通る
  route(m, x, z) {
    const key = x.toFixed(1) + ',' + z.toFixed(1); if (m.goal === key) return; m.goal = key; const u = this.out, end = { x, z }; m.path = [end]; if (this.top === null) return;
    const from = this.outside(m), into = this.outside(end), T = this.top + 0.55, w = this.half(T), gate = [{ x: T, z: u * (w - 0.9) }, { x: T, z: u * (w + OUT) }];
    if (from && !into) m.path = [gate[1], gate[0], end]; else if (!from && into) m.path = [gate[0], gate[1], end];
  }
  go(m, x, z, pose, face, dt, speed, look = null) {
    this.route(m, x, z); const far = q => Math.hypot(q.x - m.x, q.z - m.z);
    while (m.path.length > 1 && far(m.path[0]) < 0.3) m.path.shift();
    const q = m.path[0], d = far(q); let left = d; for (let i = 1; i < m.path.length; i++) left += Math.hypot(m.path[i].x - m.path[i - 1].x, m.path[i].z - m.path[i - 1].z);
    const slope = this.outside(m); let top = Math.min(speed, slope ? 2.3 : 99, Math.sqrt(2 * 7 * Math.max(0, left - 0.02)));
    const dir = d > 0.03 ? Math.atan2(-(q.z - m.z), q.x - m.x) : m.yaw, off = Math.abs(turn(m.yaw, dir)); if (left > 0.25 && off > 0.5) top *= Math.max(0.12, 1 - (off - 0.5) / 1.4); // 向きを変えてから走り出す
    for (const o of this.all) if (o !== m && o.v > 0.3 && left > 0.4) { const dx = o.x - m.x, dz = o.z - m.z, n = Math.hypot(dx, dz); if (n < 1.9 && dx * Math.cos(dir) - dz * Math.sin(dir) > 0.5 * n && (n > 0.02 || o.i < m.i)) top = Math.min(top, o.v * 0.7); } // 前の人に追いつかない
    const was = m.v; m.v += Math.max(-11 * dt, Math.min(8 * dt, top - m.v)); const step = Math.min(d, m.v * dt); if (d > 1e-4) { m.x += (q.x - m.x) / d * step; m.z += (q.z - m.z) / d * step; } if (left < 0.03) m.v = 0;
    const moving = left > 0.25, want = moving ? dir : face, diff = turn(m.yaw, want); m.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * (moving ? 11 : 5) * Math.min(1, Math.abs(diff) + 0.25));
    const y = this.floor(m.x, m.z), g = m.r.g, c = Math.cos(m.yaw), s = Math.sin(m.yaw); g.position.set(m.x, y, m.z); g.rotation.y = m.yaw;
    const eye = look && !moving ? turn(m.yaw, Math.atan2(-(look.z - m.z), look.x - m.x)) : 0;
    m.r.step(dt, moving ? this.P.stand : pose, m.v / SIZE, Math.max(-0.12, Math.min(0.16, (m.v - was) / Math.max(dt, 1e-3) * 0.02)), eye, slope ? (fx, fz) => (this.floor(m.x + (fx * c + fz * s) * SIZE, m.z, true) - y) / SIZE : null);
    return !moving;
  }
  step(sim, dt, show, rig) {
    this.rig = rig;
    for (const m of this.all) m.r.g.visible = show; this.strap.g.visible = show; if (!show) return; for (let r = Math.max(dt, this.time ? 0 : 0.01); r > 1e-6; r -= 0.04) this.tick(sim, Math.min(r, 0.04));
  }
  tick(sim, dt) {
    this.time += dt; const s = this.spot, u = this.out, X = d => s.x + d, Z = d => s.z + u * d, side = u * Math.PI / 2, { a, b, boss, P } = this; // side: 機体の方を向く
    const p = sim.catUser(this.key), spread = p?.state === 'launch' && p.phase !== 'run', run = p?.state === 'launch' && !spread;
    if (run) this.after = 1.6; else this.after = Math.max(0, this.after - dt);
    const stage = spread ? p.stage : '', shot = run || this.after > 0 || stage === 'signal', on = p || shot, gaze = p ? { x: p.x, z: p.z } : { x: 150, z: s.z };
    if (!spread && !run) this.hooked = null; if (stage !== 'hook') this.busy = 0;
    const r = p && this.rig?.(p.id), fetch = !this.strap.idle && stage !== 'hook' && !run && this.after < 0.3; let hand = null; // fetch: 外れた綱を取りに行く
    if (fetch) { // 艦首の受けに掛かった綱を、手でたぐり寄せて肩に掛ける
      const s = this.strap.state, w = Math.sin(this.time * 7) * 0.2; P.haul.hands = [[0.45 + w, 0.75, -0.08], [0.45 - w, 0.75, 0.08]];
      if (this.go(b, s === 'down' || this.dropped ? this.strap.x + 2.6 : 118.4, Z(1), P.haul, s === 'down' || this.dropped ? side + u * 0.9 : side - u * 1.2, dt, 3.4)) { const q = Math.cos(b.yaw) * 0.6, e = Math.sin(b.yaw) * 0.6; hand = b.r.g.position.clone(); hand.x += q; hand.z -= e; hand.y += 0.95; }
    }
    this.strap.step(dt, p && (p.spot === this.key || p.state === 'launch') ? p : null, r, !!this.hooked && this.hooked === p?.id, run, hand); if (this.strap.state === 'down') this.dropped = true; else if (this.strap.idle) this.dropped = false;
    if (!on) { for (const m of fetch ? [a, boss] : [a, boss, b]) this.go(m, m.home.x, m.home.z, m === boss ? P.hips : P.stand, side, dt, 1.95); return; }
    if (stage === 'hook') { // 翼が開いてから入り、綱を胴体の下と溝の金具に掛ける。a は翼とプロペラの間、b はプロペラの脇
      const ax = r ? r.at[0] * r.d.scale + 0.9 : 2.8, end = r?.at[3] ?? 4.2, wide = r?.d.disc ? r.d.disc.r * r.d.scale + 0.45 : 1.3, f = Math.sin(this.time * 9) * 0.07; P.hook.hands = [[0.5 + f, 0.72, -0.12], [0.5 - f, 0.66, 0.12]];
      const i = this.go(a, X(ax), Z(2), P.hook, side + u * 0.6, dt, 5.4), j = this.go(b, X(end), Z(wide), P.hook, side, dt, 5.4); this.busy = i && j ? this.busy + dt : 0; if (this.busy > 0.45) this.hooked = p.id;
    } else { // 翼の届かない所で待つ。掛け終えたらしゃがみ、片手で「よし」
      if (stage && stage !== 'hook') this.hooked = p.id; const pose = shot ? P.wait : stage ? P.clear : P.stand; this.go(a, X(2.7), Z(7.6), pose, side, dt, 5.4, gaze); if (!fetch) this.go(b, X(7.4), Z(7.4), pose, side, dt, 5.4, gaze);
    }
    const t = this.time * 7.5, k = this.face, c = k ? 1 : -1; P.wind.hands[k] = [0.06 + Math.cos(t) * 0.3, 1.84, c * 0.25 + Math.sin(t) * 0.3]; // 頭の上で手を回し、発動機を全開にさせる
    this.go(boss, X(5), Z(Math.min(9, this.half(X(5)) - 1 - Math.abs(s.z))), shot ? P.fire : stage === 'power' ? P.wind : P.hips, shot ? 0 : side, dt, 5, shot ? null : gaze);
  }
}
