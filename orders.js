// 約5分の予定表、敵襲、報酬と倍率、帰投。甲板の処理(sim.js)とは分けてある。
import { SPOTS, fixed, work } from './sim.js';
export const BLOCK = 300, HITS_MAX = 3, LOSS = 500;
export const WINDOW = 60; // 攻撃は締切までのこの秒数の間に出した機体だけを数える
const OFFER = 60; // 区切りの何秒前から次を選べるか
const MULT_MAX = 2, MULT_DOWN = 0.2, EASY_FROM = 4, EASY_DOWN = 0.2, // この区切り(0始まり)から、堅実を選ぶと倍率が下がる。上げきった倍率で終わりなく稼げないように
   ATTACK_PAY = 300, RAID_PAY = 250, FIGHT = 20, REPAIR = 90;
const SEEN = { cap: 60, none: 25 }; // 敵襲の正確な時刻が、何秒前に分かるか。警戒機がいれば早い
// 並び。a: 最初の攻撃 r: 敵襲 b: 2度目の攻撃。数字は区切りの始まりからの秒
const SHORT = [[['a', 170], ['r', 245]], [['r', 150], ['a', 255]]];
const FULL = [[['a', 165], ['r', 215], ['b', 285]], [['r', 125], ['a', 205], ['b', 285]], [['a', 160], ['b', 220], ['r', 270]]];
// 4区切り目からの並び。前の攻撃隊が帰ってくる頃に、次の攻撃や敵襲が来る。c: 3度目の攻撃 q: 2度目の敵襲（いつも2機）
const RUSH = [[['a', 110], ['b', 175], ['r', 220], ['c', 285]], [['r', 115], ['a', 170], ['b', 228], ['c', 295]], [['a', 105], ['r', 155], ['b', 215], ['q', 285]]];
// 爆弾の発数と敵の機数 [a, r, b, c]。区切りを重ねるほど後ろの段を使う。4つ目の段から late の並びになる
const TIERS = [
  { name: '堅実', up: 0.1, times: SHORT, late: FULL, size: [[2, 2], [3, 2], [3, 2], [3, 3, 2], [3, 3, 3], [3, 4, 3]] },
  { name: '標準', up: 0.2, times: FULL, late: RUSH, size: [[2, 2, 2], [3, 2, 2], [3, 4, 3], [3, 3, 3, 2], [3, 3, 3, 3], [3, 4, 3, 3]] },
  { name: '強気', up: 0.3, times: FULL, late: RUSH, size: [[4, 2, 2], [4, 4, 2], [4, 4, 4], [4, 3, 3, 3], [4, 4, 3, 3], [4, 4, 4, 3]] },
];

export class Orders {
  constructor(sim, rng = Math.random) {
    this.sim = sim; this.rng = rng; this.base = 0; this.bonus = 0; this.mult = 1;
    this.done = 0; this.failed = 0; this.hits = 0; this.blocks = 0; this.clear = 0;
    this.phase = 'choose'; // choose: 選ぶまで止まる run: 進行中 home: 帰投中 end: 終了 free: 予定なし(試験用)
    this.items = []; this.t0 = 0; this.plan = null; this.next = null; this.result = null;
    this.choices = this.makeChoices(0);
  }
  get total() { return Math.max(0, Math.round(this.base + this.bonus) - this.sim.stats.lost * LOSS); }
  get offering() { return this.phase === 'choose' || (this.phase === 'run' && this.sim.t - this.t0 >= BLOCK - OFFER); }
  pick(a) { return a[Math.floor(this.rng() * a.length)]; }
  makeChoices(level) {
    return TIERS.map(T => {
      const [a, r, b, c] = T.size[Math.min(level, T.size.length - 1)], n = { a, r, b, c, q: 2 };
      const items = this.pick(level >= 3 ? T.late : T.times).map(([k, t]) => 'rq'.includes(k) ? { kind: 'raid', n: n[k], at: t + Math.round((this.rng() - 0.5) * 30), about: t } : { kind: 'attack', n: n[k], at: t, about: t, from: t - WINDOW });
      const easy = T === TIERS[0] && level >= EASY_FROM;
      return { name: T.name, up: easy ? 0 : T.up, down: easy ? EASY_DOWN : 0, items, pay: items.reduce((s, i) => s + i.n * (i.kind === 'raid' ? RAID_PAY : ATTACK_PAY), 0) };
    });
  }
  // i: 0～2 の予定表か 'home'(帰投)。区切りの前なら、終わるまで選び直せる
  choose(i) {
    if (!this.offering || (i === 'home' && !this.blocks && this.phase === 'choose')) return;
    if (this.phase === 'run') { this.next = this.next === i ? null : i; return; }
    this.begin(i);
  }
  begin(i) {
    this.next = null; this.items = [];
    if (i === 'home') { this.phase = 'home'; this.sim.setLaunching(false); this.sim.setCat(false); this.sim.say('帰投する。上空の全機を収容せよ'); return; }
    this.plan = this.choices[i]; this.phase = 'run'; this.t0 = this.sim.t;
    if (this.plan.down) { this.change(-this.plan.down); this.sim.say(`堅実な予定を選んだ。倍率 ×${this.mult.toFixed(1)}`); }
    this.items = this.plan.items.map(o => ({ ...o, at: o.at + this.t0, about: o.about + this.t0, from: o.from + this.t0, got: 0, state: 'open', known: false }));
    this.choices = this.makeChoices(this.blocks + 1);
  }
  earn(v) { this.base += v; this.bonus += v * (this.mult - 1); }
  change(d) { this.mult = Math.round(Math.max(1, Math.min(MULT_MAX, this.mult + d)) * 10) / 10; }
  close(o, ok, text) {
    o.state = ok ? 'ok' : 'bad'; ok ? this.done++ : this.failed++;
    if (!ok) this.change(-MULT_DOWN);
    this.sim.say(text + (ok ? '' : `。倍率 ×${this.mult.toFixed(1)}`));
  }
  // 上空で敵襲に備えられる機体と、何機分か
  cover() { return this.guards().reduce((s, p) => s + work(p), 0); }
  guards() { return this.sim.planes.filter(p => p.state === 'air' && p.load === 'gun' && !p.order); }
  // 今出せば数えられる攻撃
  open() { return this.items.find(o => o.kind === 'attack' && o.state === 'open' && this.sim.t >= o.from); }
  // 爆装した機体を今は出さない理由。滑走中の機体も数に入れる
  hold() {
    if (this.phase !== 'run') return '';
    const o = this.open(), out = this.sim.planes.filter(p => p.load === 'bomb' && (p.state === 'launch' || p.state === 'air' && !p.order && !p.spare)).reduce((s, p) => s + work(p), 0), t = this.early();
    return o ? (o.got + out < o.n ? '' : '攻撃の数はそろっている') : t ? `攻撃の時間帯まで${Math.ceil(t)}秒` : '次の攻撃を待つ';
  }
  // 次の時間帯が開くまでの秒数。開いているか、残りの攻撃がなければ 0
  early() {
    if (this.phase !== 'run' || this.open()) return 0;
    const o = this.items.filter(o => o.kind === 'attack' && o.state === 'open').sort((a, b) => a.at - b.at)[0];
    return o ? Math.max(0, o.from - this.sim.t) : 0;
  }
  attacks() {
    for (const o of this.items) if (o.kind === 'attack' && !o.known && this.sim.t >= o.from) { o.known = true; this.sim.say(`【攻撃】時間帯に入った。爆弾${o.n}発分を出せ`); }
    for (const o of this.items.filter(o => o.kind === 'attack' && o.state === 'open').sort((a, b) => a.at - b.at)) {
      for (const p of this.sim.planes) {
        if (o.got >= o.n) break;
        if (p.state === 'air' && p.load === 'bomb' && !p.order && this.sim.t - p.t >= o.from - 0.1) { const k = Math.min(work(p), o.n - o.got); p.order = o; o.got += k; this.earn(ATTACK_PAY * k); }
      }
      if (o.got >= o.n) this.close(o, true, `攻撃 達成（爆弾${o.n}発分）`);
      else if (this.sim.t >= o.at) this.close(o, false, `攻撃 失敗（爆弾${o.n}発分のうち${o.got}発分）`);
    }
    for (const p of this.sim.planes) if (p.state === 'air' && p.load === 'bomb' && !p.order && !p.spare) { p.spare = true; this.sim.say(`${p.id}番機は攻撃に数えられない（時間外か、数がそろった後）`); }
  }
  raids() {
    const t = this.sim.t;
    for (const p of this.sim.planes) if (p.order?.kind === 'raid' && t >= p.fight) p.order = null;
    for (const o of this.items) {
      if (o.kind !== 'raid' || o.state !== 'open') continue;
      const up = this.guards();
      if (!o.known && t >= o.at - (this.cover() >= 2 ? SEEN.cap : SEEN.none)) { o.known = true; this.sim.say(`【敵襲】${o.n}機発見。${Math.ceil(o.at - t)}秒後に到達`); }
      if (t < o.at) continue;
      while (o.got < o.n && up.length) { // 残りにちょうど足りる機体から。なければ一番働ける機体
        const need = o.n - o.got, p = [...up].sort((a, b) => (work(b) >= need) - (work(a) >= need) || (work(a) >= need ? work(a) - work(b) : work(b) - work(a)))[0], k = Math.min(work(p), need);
        up.splice(up.indexOf(p), 1); p.order = o; p.fought = true; p.fight = t + FIGHT; o.got += k; this.earn(RAID_PAY * k);
      }
      if (o.got >= o.n) this.close(o, true, `敵${o.n}機を撃退`);
      else { this.hits++; this.close(o, false, `敵${o.n - o.got}機を防げず被弾`); this.damage(); if (this.hits >= HITS_MAX) return this.finish(false); }
    }
  }
  // 空いている置き場所が1か所、しばらく使えなくなる
  damage() {
    const s = this.sim, free = Object.keys(SPOTS).filter(k => !fixed(k) && !s.isBroken(k) && !s.reserved(k) && !s.planes.some(p => p.spot === k || s.plannedSpot(p) === k));
    if (!free.length) return;
    const k = this.pick(free); s.broken[k] = s.t + REPAIR; s.say(`${SPOTS[k].name}が損傷。修理まで使えない`);
  }
  aloft() { return this.sim.planes.filter(p => ['air', 'hold', 'approach'].includes(p.state)); }
  // 帰投中だけ。上空の機体を見捨てて離脱する
  abandon() { if (this.phase !== 'home') return; for (const p of this.aloft()) this.sim.ditch(p, 'を見捨てて離脱した'); this.finish(true); }
  finish(ok) {
    this.phase = 'end'; this.result = { ok, dropped: ok ? 0 : Math.round(this.bonus) }; if (!ok) this.bonus = 0;
    this.sim.over = true;
  }
  step() {
    if (this.phase === 'home') {
      this.sim.launching = false;
      if (!this.sim.planes.some(p => ['launch', 'air', 'hold', 'approach', 'rollout', 'fold'].includes(p.state))) this.finish(true);
      return;
    }
    if (this.phase !== 'run') return;
    this.attacks(); this.raids();
    if (this.phase !== 'run' || this.sim.t < this.t0 + BLOCK) return;
    this.blocks++;
    if (this.items.every(o => o.state === 'ok')) { this.clear++; this.change(this.plan.up); this.sim.say(`予定を全て達成。倍率 ×${this.mult.toFixed(1)}`); }
    if (this.next !== null) this.begin(this.next); else this.phase = 'choose';
  }
}
