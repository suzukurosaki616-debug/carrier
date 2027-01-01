// 牽引車の棒。左右の主脚の車軸に掛けるV字の棒で、前輪のある機体は前輪1本につなぐ。使わない時は、すぼめて後ろへ引いている
import * as THREE from './lib/three.module.min.js';
import { lay, TUBE } from './arrest.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), BAR = new THREE.MeshStandardMaterial({ color: 0x87929a, roughness: 0.5 }), TIP = new THREE.MeshStandardMaterial({ color: 0xe0ac2c, roughness: 0.6 });
const AXLE = { '': [2.35, -2, 1.52], g: [2.5, -1.93, 1.74], f: [3.65, -1.5, 0.12], a: [2.6, -1.8, 1.93] }; // 機種ごとの車軸。左右の車輪の内側
export class Towbar {
  constructor(car) { this.car = car; this.k = 0; const add = m => { const o = new THREE.Mesh(TUBE, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; car.parent.add(o); return o; }; this.arms = [-1, 1].map(s => ({ s, bar: add(BAR), tip: add(TIP), to: null })); }
  // 車体をどれだけ前へ出すか。棒の長さの分、プロペラから離れる
  get gap() { return 1.2 * this.k; }
  step(dt, p, o, on) {
    this.k = Math.max(0, Math.min(1, this.k + (on ? dt : -dt) * 1.6)); this.car.updateWorldMatrix(true, false);
    const e = this.k * this.k * (3 - 2 * this.k), hitch = this.car.localToWorld(V(-0.95, 0.62, 0)); if (on) o.g.updateWorldMatrix(true, true);
    for (const a of this.arms) {
      if (on) { const [x, y, z] = AXLE[p.rank] || AXLE['']; a.to = o.P.localToWorld(V(x, y, a.s * z)); }
      const end = this.car.localToWorld(V(-2.9, 0.5, a.s * 0.3)); if (a.to && e) end.lerp(a.to, e);
      lay(a.bar, hitch, end, 0.075); lay(a.tip, end, end.clone().lerp(hitch, 0.32 / (end.distanceTo(hitch) || 1)), 0.12);
    }
  }
}
