// 関節で動く人。姿勢の間をなめらかにつなぎ、進んだ距離に合わせて足を運ぶ。見た目は people.js の人と同じ
import * as THREE from './lib/three.module.min.js';
import { Kit, skin } from './kit.js';
import { POSES, SKINS, TROUSER, SHOE, DARK, joint, ball } from './people.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), made = {}, lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const stick = (r, r2, len, color, end) => k => { k.rod(r, len, 'y', color, 0, len / 2, 0, 9, r2); ball(k, V(0, 0, 0), r * 1.02, color); ball(k, V(0, len, 0), r2 * 1.03, end ?? color); return k; };
const oval = (h, d, w) => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [Math.cos(a) * d, h, Math.sin(a) * w]; });
const trunk = color => k => k.loft([oval(-0.1, 0.1, 0.15), oval(0.06, 0.12, 0.165)], TROUSER).loft([oval(0.05, 0.125, 0.17), oval(0.24, 0.13, 0.18), oval(0.42, 0.135, 0.205), oval(0.5, 0.1, 0.17), oval(0.55, 0.06, 0.07)], color).loft([oval(0.05, 0.13, 0.175), oval(0.09, 0.13, 0.175)], SHOE);
const head = (color, face) => k => { k.rod(0.055, 0.14, 'y', face, 0, -0.12, 0, 8); ball(k, V(0, 0, 0), 0.115, face, 1, 1.15, 0.92); ball(k, V(-0.022, 0.025, 0), 0.13, color, 1, 1.08, 1.02); return k.box(0.05, 0.055, 0.2, DARK, 0.1, 0.09, 0); };
const join = parts => {
  const all = new Kit(), bone = [], weight = []; parts.forEach((f, i) => { const g = f(new Kit()), n = all.pos.length / 3; for (const k of ['pos', 'nor', 'col']) for (const x of g[k]) all[k].push(x); for (const j of g.idx) all.idx.push(n + j); for (let q = 0; q < g.pos.length / 3; q++) { bone.push(i, 0, 0, 0); weight.push(1, 0, 0, 0); } });
  const g = all.done(); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4)); return g;
};
const copy = p => ({ hip: [...p.hip], lean: p.lean, feet: p.feet.map(f => [...f]), hands: p.hands.map(h => [...h]), out: p.out || 0 });
const mix = (a, b, k) => { const m = (p, q) => p.map((x, i) => lerp(x, q[i], k)); return { hip: m(a.hip, b.hip), lean: lerp(a.lean, b.lean, k), feet: a.feet.map((f, i) => m(f, b.feet[i])), hands: a.hands.map((h, i) => m(h, b.hands[i])), out: lerp(a.out, b.out, k) }; };
const ease = x => x * x * (3 - 2 * x);

export class Rig {
  constructor(to, color, tone = 0, glove) {
    // 手足はそれぞれ動くが、描くのは1人につき1回で済むよう、骨を付けた1つの形にまとめる
    const face = SKINS[tone % SKINS.length], parts = [], bones = []; this.tone = tone; const part = f => { const o = new THREE.Bone(); bones.push(o); parts.push(f); return o; };
    this.trunk = part(trunk(color)); this.head = part(head(color, face));
    this.limbs = [0, 1].map(() => ({ thigh: part(stick(0.09, 0.07, 0.44, TROUSER)), shin: part(stick(0.072, 0.06, 0.44, TROUSER)), shoe: part(k => k.box(0.27, 0.1, 0.11, SHOE, 0.06, -0.03, 0)), arm: part(stick(0.066, 0.055, 0.3, color)), fore: part(stick(0.055, 0.045, 0.29, color, glove ?? face)) }));
    const g = this.g = new THREE.SkinnedMesh(made[color + '/' + face + '/' + glove] ??= join(parts), skin); g.add(...bones); g.castShadow = g.receiveShadow = true; g.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.6); to.add(g);
    g.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    this.pose = copy(POSES.stand); this.phase = tone * 0.37 % 1; this.walk = 0; this.t = tone * 1.7; this.look = 0; this.push = 0; this.hold = 0;
  }
  // 足の運び。床に着いている足は、体が進んだ分だけ後ろへ残すので滑らない。離れる前は、つま先を床に残してかかとを上げる
  gait(v) {
    const run = ease(clamp((v - 1.8) / 0.9, 0, 1)), C = lerp(0.75, 1, run) + 0.45 * v, duty = lerp(0.61, 0.33, run), D = C * duty, front = D * lerp(0.47, 0.36, run), top = lerp(0.95, 1.05, run), feet = [], pitch = [], beat = [];
    const toe = (x, a) => [x + 0.16 - 0.16 * Math.cos(a) + 0.08 * Math.sin(a), 0.08 * Math.cos(a) + 0.16 * Math.sin(a)], land = lerp(0.22, 0.05, run);
    for (const i of [0, 1]) {
      const p = (this.phase + i * 0.5) % 1, z = (i ? 1 : -1) * lerp(0.085, 0.05, run); beat.push(Math.cos((p + 0.02) * Math.PI * 2)); // beat: 1で足が前、-1で後ろ
      if (p < duty) { const u = p / duty, a = top * Math.max(0, (u - 0.5) / 0.5) ** 1.5; feet.push([...toe(front - D * u, a), z]); pitch.push(u < 0.14 ? land * (1 - u / 0.14) : -a); }
      else { // 振り出し。膝をたたんで前へ運び、着く直前に少し引き戻す
        const w = (p - duty) / (1 - duty), [x0, y0] = toe(front - D, top), L = front - x0, w2 = w * w, w3 = w2 * w, x = x0 * (2 * w3 - 3 * w2 + 1) + front * (3 * w2 - 2 * w3) - L * 0.35 * (w3 - 2 * w2 + w) - L * 0.45 * (w3 - w2);
        feet.push([x, lerp(y0, 0.08, ease(w)) + lerp(0.05, 0.3, run) * Math.sin(Math.PI * w ** 0.75) ** 1.3, z]); pitch.push(lerp(-top - run * 0.5 * Math.sin(Math.PI * Math.min(1, w * 1.4)), land, ease(Math.min(1, w * 1.15))));
      }
    }
    const ph = this.phase, bob = lerp(-0.018 * Math.cos((ph - 0.05) * Math.PI * 4), -0.035 * Math.cos((ph - 0.15) * Math.PI * 4), run); // 歩きは片足で立った時に一番高く、走りは宙に浮いた時に一番高い
    return { cycle: C, pitch, run, beat, sway: -Math.cos((ph - 0.3) * Math.PI * 2) * lerp(0.022, 0.012, run), pose: { hip: [0, lerp(0.9, 0.87, run) + bob], lean: lerp(0.04, 0.15, run), feet, hands: [[0, 0, 0], [0, 0, 0]], out: 0 } };
  }
  // want: 向かう姿勢(hold: 歩く間も上半身の形を保つ) v: 進む速さ(m/秒、体の大きさで割った値) push: 加速(前のめり) lead: 顔を向ける角度 ground: 足元の高さの差
  step(dt, want, v, push = 0, lead = 0, ground = null) {
    this.t += dt; const G = this.gait(Math.abs(v)); this.phase = ((this.phase + v * dt / G.cycle) % 1 + 1) % 1; this.hold += ((want.hold ? 1 : 0) - this.hold) * Math.min(1, dt * 7); this.walk += (clamp(Math.abs(v) / 0.7, 0, 1) - this.walk) * Math.min(1, dt * 12);
    this.pose = mix(this.pose, want, 1 - Math.exp(-dt * (want.quick || 7))); this.push += (push - this.push) * Math.min(1, dt * 8);
    const W = ease(this.walk), P = mix(this.pose, G.pose, W), H = this.hold, arms = W * (1 - H), calm = 1 - this.walk, br = Math.sin(this.t * 1.5), sway = Math.sin(this.t * 0.6 + this.tone);
    if (H > 0.01) { P.lean = lerp(P.lean, this.pose.lean, H); P.hip[0] = lerp(P.hip[0], this.pose.hip[0], H); P.hip[1] = lerp(P.hip[1], Math.min(P.hip[1], this.pose.hip[1]), H); P.out = lerp(P.out, this.pose.out, H); } // 物を押す、腕を上げるなど、上半身の形を保ったまま歩く
    P.hip[0] += sway * 0.018 * calm; P.lean += this.push + br * 0.012 * calm;
    if (ground) P.feet.forEach(f => { f[1] += ground(f[0], f[2]); });
    const twist = -G.beat[1] * lerp(0.13, 0.24, G.run) * arms, tc = Math.cos(P.lean), ts = Math.sin(P.lean); // 腰と肩は、互いに逆へひねる
    const hip = V(P.hip[0], P.hip[1], sway * 0.02 * calm + G.sway * W), up = V(Math.sin(P.lean), Math.cos(P.lean), 0), at = (h, z = 0) => hip.clone().addScaledVector(up, h).add(V(z * Math.sin(twist) * tc, -z * Math.sin(twist) * ts, z * Math.cos(twist)));
    this.trunk.position.copy(hip); this.trunk.rotation.set(0, twist, -P.lean, 'ZYX'); this.head.position.copy(at(0.71)); this.look += (clamp(lead, -1.2, 1.2) - this.look) * Math.min(1, dt * 5); this.head.rotation.set(0, this.look, -P.lean * 0.5, 'YZX');
    const lay = (o, a, b) => { o.position.copy(a); o.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); };
    this.limbs.forEach((l, i) => {
      const s = i ? 1 : -1, a = hip.clone().add(V(G.beat[i] * 0.03 * W, -0.02, s * 0.095)), reach = (p, q, r) => { const d = q.clone().sub(p), n = d.length(); return n > r ? p.clone().addScaledVector(d, r / n) : q; };
      const f = reach(a, V(...P.feet[i]), 0.878), n = joint(a, f, 0.44, 0.44, V(1, 0, s * 0.12)); lay(l.thigh, a, n); lay(l.shin, n, f); l.shoe.position.copy(f); l.shoe.rotation.z = lerp(0, G.pitch[i], this.walk);
      const q = at(0.45, s * 0.215), b = -Math.cos((this.phase + i * 0.5 - 0.02) * Math.PI * 2), sh = lerp(0.02 + b * 0.36, -0.22 + b * 0.62, G.run), el = sh + lerp(0.3 + b * 0.14, 1.6 + b * 0.18, G.run), inn = lerp(0.02, -0.09, G.run) - Math.max(0, b) * 0.05; // 腕は肩から弧を描いて振る。足と逆に出て、走る時はひじを曲げる
      const swing = q.clone().add(V(Math.sin(sh) * 0.3 + Math.sin(el) * 0.28, -Math.cos(sh) * 0.3 - Math.cos(el) * 0.28, s * inn)), still = V(...P.hands[i]); if (arms < 1) still.set(...this.pose.hands[i]).y += br * 0.008;
      const h = reach(q, still.lerp(swing, arms), 0.588), e = joint(q, h, 0.3, 0.29, V(-0.4, lerp(-1, 0, P.out), s * lerp(0.5, 1, P.out))); lay(l.arm, q, e); lay(l.fore, e, h);
    });
  }
}
export const poseOf = (name, quick, change) => { const p = copy(POSES[name]); p.quick = quick; change?.(p); return p; };
