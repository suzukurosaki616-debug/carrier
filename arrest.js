// 着艦の制動索。甲板から少し浮かせて張った鋼の索と、降りてくる機体の着艦フック。引っかかった索は機体に引かれて伸び、外れると巻き戻る
import * as THREE from './lib/three.module.min.js';
import { Kit } from './kit.js';
import { asMesh } from './props.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), FWD = V(0, 0, 1), TUBE = new THREE.CylinderGeometry(1, 1, 1, 7).rotateX(Math.PI / 2), R = 0.075, HIGH = 0.2, SEG = 18;
const CABLE = new THREE.MeshStandardMaterial({ color: 0x747c80, roughness: 0.45, metalness: 0.35 }), ARM = new THREE.MeshStandardMaterial({ color: 0xdfe3e4, roughness: 0.5 });
const MOUNT = { '': [-5, -0.35], g: [-4.4, 0.05], f: [-3.9, -0.5], a: [-4.6, -0.05] }; // 機種ごとのフックの付け根
export { TUBE };
export const lay = (o, a, b, r) => { const d = b.clone().sub(a), l = d.length() || 1e-3; o.position.copy(a).add(b).multiplyScalar(0.5); o.scale.set(r, r, l); o.quaternion.setFromUnitVectors(FWD, d.divideScalar(l)); };

export class Arrest {
  // wires: 索の両端 [[x, z], [x, z]] を艦尾から順に
  constructor(to, wires) {
    const add = m => { const o = new THREE.Mesh(TUBE, m); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    this.wires = wires.map(([a, b]) => {
      const p = V(a[0], HIGH, a[1]), q = V(b[0], HIGH, b[1]), k = new Kit(), len = p.distanceTo(q), turn = Math.atan2(-(q.z - p.z), q.x - p.x);
      for (const e of [-0.45, len + 0.45]) { k.box(1.3, 0.16, 1, 0x4a565e, e, 0.08, 0).box(0.9, 0.16, 0.62, 0x7d8990, e, 0.22, 0); for (const z of [-0.44, 0.44]) k.box(1.3, 0.04, 0.1, 0xe0ac2c, e, 0.17, z); } // 端の滑車の覆い
      for (let x = 1.9; x < len - 1; x += (len - 3.8) / 4) k.box(0.09, 0.05, 1.1, 0x2b3135, x, 0.03, 0).box(0.09, 0.05, 0.62, 0x2b3135, x, 0.07, 0).box(0.09, 0.06, 0.26, 0x2b3135, x, 0.115, 0); // 索を持ち上げる板ばね
      const s = asMesh(k, to); s.position.set(p.x, 0, p.z); s.rotation.y = turn; const line = add(CABLE); lay(line, p, q, R); const d = q.clone().sub(p).normalize(); return { p, q, line, dir: V(d.z, 0, -d.x) };
    });
    this.rope = Array.from({ length: SEG }, () => add(CABLE)); this.arm = add(ARM); this.tip = add(ARM); this.live = null; this.hide();
  }
  hide() { if (this.live) this.live.w.line.visible = true; this.live = null; for (const o of this.rope) o.visible = false; }
  // p: 降りてくる機体 o: その模型 quick: すぐ外れて巻き戻る新型か
  step(dt, p, o, quick, show) {
    const down = show && p && o && (p.state === 'rollout' || p.state === 'approach' && p.t > 7), L = this.live; this.arm.visible = this.tip.visible = !!down; let hook = null;
    if (down) {
      const [x, y] = MOUNT[p.rank] || MOUNT['']; o.g.updateWorldMatrix(true, true); const a = o.P.localToWorld(V(x, y, 0)), back = o.P.localToWorld(V(x - 1, y, 0)).sub(a).setY(0).normalize();
      hook = a.clone().addScaledVector(back, 1.7); hook.y = Math.max(0.16, a.y - 1.25); lay(this.arm, a, hook, 0.055); lay(this.tip, hook, hook.clone().addScaledVector(back, -0.28).setY(hook.y + 0.12), 0.08);
      if (p.state === 'rollout' && this.id !== p.id) { const w = this.wires[1 + (p.id + this.count++) % 2]; if (this.pull(w, hook) < 1.5) { this.hide(); this.id = p.id; this.live = { w, pull: 0, side: 0.5, slack: 0, t: 0 }; } }
    }
    if (p?.state !== 'rollout') this.id = null;
    const l = this.live; if (!l) return;
    if (hook && this.id) { l.pull = Math.max(0, this.pull(l.w, hook)); const len = l.w.p.distanceTo(l.w.q); l.side = Math.max(0.2, Math.min(0.8, hook.clone().sub(l.w.p).dot(l.w.q.clone().sub(l.w.p)) / len / len)); l.from = l.pull; }
    else { l.t += dt; const wait = quick ? 0.2 : 0.9, k = Math.min(1, Math.max(0, l.t - wait) / (quick ? 1.3 : 3)); l.slack = Math.min(1, l.t / wait); l.pull = l.from * (1 - k * k * (3 - 2 * k)); if (k >= 1) return this.hide(); }
    this.draw(l);
  }
  pull(w, h) { return h.clone().sub(w.p).dot(w.dir); }
  draw(l) {
    const { w } = l, busy = l.pull > 0.02, at = s => { const f = s < l.side ? s / l.side : (1 - s) / (1 - l.side), g = f + (Math.sin(f * Math.PI / 2) - f) * l.slack, y = HIGH + (0.09 - HIGH) * Math.min(1, l.pull * 0.4) * Math.min(1, f * 5); return w.p.clone().lerp(w.q, s).addScaledVector(w.dir, l.pull * g).setY(y); }; // 張っている間はV字、外れるとゆるんだ弧
    w.line.visible = !busy; this.rope.forEach((o, i) => { o.visible = busy; if (!busy) return; const h = SEG / 2, u = j => j <= h ? l.side * j / h : l.side + (1 - l.side) * (j - h) / h; lay(o, at(u(i)), at(u(i + 1)), R); });
  }
  count = 0;
}
