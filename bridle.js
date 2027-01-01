// カタパルトの引き綱と、溝を走る金具。綱は1本を使い回す。係が掛け、射出で機体から外れ、艦首の受けに掛かり、係がたぐって回収する
import * as THREE from './lib/three.module.min.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), FWD = V(0, 0, 1), N = 13, MID = 6, R = 0.07;
const STOP = 118.6, TIP = 127.5, REST = 114.2; // 金具が止まる所、綱が受けに掛かる所、金具の戻る所
const top = x => -0.33 - 0.2027 * (x - 119) + R, wide = x => 1.5 - 0.1 * (x - 119); // 受けの上面の高さと半幅
const rail = x => { const k = Math.max(0, Math.min(1, (x - 119.2) / 2)); return R + 0.04 + (top(Math.max(x, 119.2)) - R - 0.04) * k * k * (3 - 2 * k); }; // 綱の真ん中が通る高さ。甲板から受けへなめらかに下る
const STEEL = new THREE.MeshLambertMaterial({ color: 0x7d8990 }), ROPE = new THREE.MeshLambertMaterial({ color: 0x2b3135 }), LINE = new THREE.MeshLambertMaterial({ color: 0xb9a87a });
const TUBE = new THREE.CylinderGeometry(1, 1, 1, 7).rotateX(Math.PI / 2);

export class Bridle {
  constructor(to, z, trunk) {
    const add = (geo, m, p) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; p.add(o); return o; };
    this.z = z; this.g = new THREE.Group(); to.add(this.g); this.shuttle = add(new THREE.BoxGeometry(1, 0.26, 0.6), STEEL, this.g); this.x = REST;
    this.rope = Array.from({ length: N - 1 }, () => add(TUBE, ROPE, this.g)); this.line = add(TUBE, LINE, this.g); // line: 掛かった綱をたぐり寄せる細い綱
    this.coil = new THREE.Group(); trunk.add(this.coil); for (const r of [0, 0.03]) { const o = add(new THREE.TorusGeometry(0.29 + r, 0.032, 6, 18), ROPE, this.coil); o.position.z = r * 1.6; } // 係が肩に掛けて運ぶ束
    this.coil.position.set(0, 0.32, 0); this.coil.rotation.x = -0.75; this.coil.scale.set(0.62, 1, 1);
    this.p = Array.from({ length: N }, () => V(REST, R, z)); this.old = this.p.map(q => q.clone()); this.state = 'carried'; this.t = 0; this.rest = 0.5; this.acc = 0;
  }
  set(state) { this.state = state; this.t = 0; }
  // 機体の掛け金の位置。尾部が上がり下がりしても付いていく
  hooks(p, r) { const [x, y, z] = r.at, d = r.d, k = d.scale, t = r.t || 0, u = (x - d.wheel) * k, w = (y + d.high) * k; return [-1, 1].map(s => V(p.x + d.wheel * k + u * Math.cos(t) - w * Math.sin(t), u * Math.sin(t) + w * Math.cos(t), p.z + s * z * k)); }
  taut(p, r) {
    const h = this.hooks(p, r), c = V(this.x + 0.1, 0.24, this.z); this.rest = h[0].distanceTo(c) / MID;
    this.p.forEach((q, i) => { this.old[i].copy(q); q.copy(h[i < MID ? 0 : 1]).lerp(c, i < MID ? i / MID : (N - 1 - i) / MID); });
  }
  // 機体から外れる。speed: その時の勢い
  free(speed) { this.p.forEach((q, i) => { const e = Math.abs(i - MID) / MID; this.old[i].copy(q).add(V(-speed * (1 + e * 0.8) / 90, 0, (i < MID ? 1 : -1) * speed * e * 0.16 / 90)); }); this.acc = 0; }
  // 綱の動き。at: 真ん中を留める位置
  sway(dt, at) {
    const p = this.p, old = this.old; this.acc = Math.min(0.1, this.acc + dt);
    while (this.acc >= 1 / 90) {
      this.acc -= 1 / 90;
      p.forEach((q, i) => { const v = q.clone().sub(old[i]).multiplyScalar(0.99); old[i].copy(q); q.add(v); q.y -= 9.8 / 8100; });
      for (let n = 0; n < 12; n++) {
        if (at) p[MID].copy(at);
        for (let i = 0; i < N - 1; i++) { const d = p[i + 1].clone().sub(p[i]), l = d.length() || 1e-6; if (l <= this.rest) continue; d.multiplyScalar((l - this.rest) / l / 2); p[i].add(d); p[i + 1].sub(d); }
        p.forEach((q, i) => { // 甲板、受けの上面、艦首の面
          if (q.x < 120 && q.y < R) { if (q.y > -0.7 || old[i].x < 120) q.y = R; else q.x = 120; }
          else if (q.x < 127.8 && q.x >= 120 && Math.abs(q.z - this.z) < wide(q.x) && q.y < rail(q.x) && q.y > top(q.x) - 0.75) {
            if (old[i].y > top(Math.max(120, old[i].x)) - 0.12 || i === MID) q.y = rail(q.x); // 上から乗った所だけ支え、横や前から当たった所は外へ逃がす
            else if (127.8 - q.x < 0.3) q.x = 127.8; else q.z = this.z + Math.sign(q.z - this.z || 1) * wide(q.x);
          }
        });
      }
      p.forEach((q, i) => { if (q.x < 120 ? q.y <= R + 0.01 : q.y <= rail(q.x) + 0.01 && q.y > top(q.x) - 0.1 && Math.abs(q.z - this.z) < wide(q.x)) { const k = q.x < 120 ? 0.25 : 0.015; old[i].x += (q.x - old[i].x) * k; old[i].z += (q.z - old[i].z) * k; } });
    }
  }
  // plane: このカタパルトに載っている機体 rig: 綱の取り付け位置 hooked: 掛け終えたか run: 射出の滑走中 hand: 係の手元、たぐれる所にいる時だけ
  step(dt, plane, rig, hooked, run, hand) {
    this.t += dt; const end = plane && rig ? plane.x + rig.at[3] : REST, s = this.state;
    if ((hooked || run) && plane && rig && !['on', 'thrown'].includes(s)) this.set('on');
    if (this.state === 'on') {
      if (run) { const v = (plane.x - (this.was ?? plane.x)) / Math.max(dt, 1e-3); if (v > 0) this.v = v; this.x = Math.min(STOP, end); this.was = plane.x; }
      else if (plane && Math.abs(end - this.x) < 3) this.x = end;
      if (plane && rig && (hooked || run) && end < STOP) this.taut(plane, rig);
      else if (run || this.was) { this.x = STOP; const d = STOP + 0.1 - this.p[MID].x; for (const q of this.p) q.x += d; this.free(11); this.was = null; this.set('thrown'); } // 金具が止まり、綱だけが前へ滑っていく
      else { this.free(0); this.set('down'); } // 中止。綱は甲板に落ちる
    } else if (s === 'thrown') { const x = Math.min(TIP, STOP + 0.1 + 10 * this.t); this.sway(dt, V(x, rail(x), this.z)); if (hand && this.t > 2) this.set('haul'); }
    else if (s === 'haul') { const x = Math.max(119, TIP - 3.2 * this.t); this.sway(dt, V(x, rail(x), this.z)); if (x === 119 && this.t > 2.8) this.set('gather'); }
    else if (s === 'down') { this.sway(dt, null); if (hand && this.t > 0.8) this.set('gather'); }
    else if (s === 'gather') { const k = Math.min(1, dt * 7); if (hand) this.p.forEach((q, i) => { q.lerp(hand, k * (0.6 + 0.4 * Math.abs(i - MID) / MID)); this.old[i].copy(q); }); if (this.t > 0.8) this.set('carried'); }
    if (this.state !== 'on' && !(this.state === 'thrown' || this.state === 'haul')) { const to = plane && rig && !plane.taxi ? end : REST; this.x += Math.max(-dt * 1.6, Math.min(dt * 1.6, to - this.x)); } // 金具はゆっくり戻る
    this.draw(hand);
  }
  get idle() { return this.state === 'carried' || this.state === 'on'; }
  draw(hand) {
    const lay = (o, a, b, r) => { const d = b.clone().sub(a), l = d.length() || 1e-3; o.position.copy(a).add(b).multiplyScalar(0.5); o.scale.set(r, r, l); o.quaternion.setFromUnitVectors(FWD, d.divideScalar(l)); };
    this.shuttle.position.set(this.x, 0.16, this.z); this.coil.visible = this.state === 'carried'; for (const o of this.rope) o.visible = !this.coil.visible;
    if (!this.coil.visible) this.rope.forEach((o, i) => lay(o, this.p[i], this.p[i + 1], 0.075));
    this.line.visible = this.state === 'thrown' || this.state === 'haul'; if (this.line.visible) lay(this.line, this.state === 'haul' && hand ? hand : V(118.9, 0.1, this.z), this.p[MID], 0.025);
  }
}
