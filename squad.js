// 給油班、兵装班、甲板員の人たち。それぞれが自分の持ち場まで歩き、班と一緒に動く
import { Rig, poseOf } from './rig.js';
const SIZE = 1.18, P = { ...Object.fromEntries(['stand', 'hips', 'crouch', 'reach', 'work', 'point'].map(k => [k, poseOf(k, 6)])), push: Object.assign(poseOf('push', 8), { hold: true }), direct: Object.assign(poseOf('direct', 8), { hold: true }), haul: Object.assign(poseOf('stand', 7, p => { p.hands[1] = [0.3, 1.28, 0.2]; }), { hold: true }) };
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Squad {
  constructor(to, seed) { this.to = to; this.seed = seed; this.men = []; this.x = this.z = null; }
  // still: 止まっている時 job: 作業中 go: 移動中に保つ姿勢。なければ腕を振って歩く with: 押している物から離れない
  add(color, x, z, still, job, go = '') { const n = this.men.length, r = new Rig(this.to, color, n + this.seed); r.g.scale.setScalar(SIZE); this.men.push({ r, n, at: [x * SIZE, z * SIZE], still, job, go, x: null, z: 0, yaw: 0, v: 0 }); }
  // x, z, yaw: 班の位置と向き busy: 作業中 grip: 物を押して動いている back: 前から押し戻している
  step(dt, x, z, yaw, { busy, grip, back }) {
    if (this.x === null) { this.x = x; this.z = z; } if (!dt && this.men[0]?.x !== null) return;
    const dx = x - this.x, dz = z - this.z, c = Math.cos(yaw), s = Math.sin(yaw), speed = dt ? Math.hypot(dx, dz) / dt : 0; this.x = x; this.z = z; const far = speed > 60; // 一気に移された時は、付いていく
    for (const m of this.men) {
      const [lx, lz] = m.at, tx = x + lx * c + lz * s, tz = z - lx * s + lz * c; if (m.x === null || far) { m.x = tx; m.z = tz; m.yaw = yaw; }
      const ox = m.x, oz = m.z; m.x += dx; m.z += dz; let ex = m.x - tx, ez = m.z - tz, d = Math.hypot(ex, ez); // 班と一緒に進み、持ち場からのずれは自分の足で詰める
      const pace = Math.min(d, Math.min(d * 5, speed > 1 ? 4.5 : 3.4) * dt + 0.002); if (d > 1e-5) { m.x -= ex / d * pace; m.z -= ez / d * pace; }
      const vx = dt ? (m.x - ox) / dt : 0, vz = dt ? (m.z - oz) / dt : 0, v = Math.hypot(vx, vz), held = m.go && m.go !== 'haul' && grip && d < 0.8, moving = v > 0.5;
      const face = yaw + (back ? Math.PI : 0), want = held || !moving ? face : Math.atan2(-vz, vx), q = turn(m.yaw, want); m.yaw += Math.sign(q) * Math.min(Math.abs(q), dt * (moving ? 12 : 5) * Math.min(1, Math.abs(q) + 0.2));
      m.v += (v * (held && vx * Math.cos(m.yaw) - vz * Math.sin(m.yaw) < 0 ? -1 : 1) - m.v) * Math.min(1, dt * 12);
      m.r.g.position.set(m.x, 0, m.z); m.r.g.rotation.y = m.yaw; const idle = this.seed + m.n * 2.3, t = m.r.t;
      const glance = moving || busy ? 0 : Math.sin(t * 0.23 + idle) * Math.sin(t * 0.61 + idle * 1.7) * 1.1; // 待つ間は、時々あたりを見る
      m.r.step(Math.max(dt, 1e-4), P[held || m.go === 'haul' && moving ? m.go : moving ? 'stand' : busy ? m.job : m.still], Math.abs(m.v) < 0.15 ? 0 : m.v / SIZE, 0, glance);
    }
  }
}
