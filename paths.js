// 甲板の移動経路。ノードの網を敷き、通れる線だけをたどって一番短い道を選ぶ。
// 何が通れないかは呼ぶ側(sim.js)が block(x, z) で答える。
const PORT = -13, STAR = 4.5, SLOPE = 0.4; // 左舷側と艦橋側の通路。出入りは隣の機体をかすめない急な角度で
let nodes = [], near = [], walls = []; // walls: 甲板に据えた物。機体の中心が入れない箱 { x, z, w, d }
const solid = (a, b) => walls.length > 0 && samples(a, [b]).some(q => walls.some(m => Math.abs(q.x - m.x) < m.w && Math.abs(q.z - m.z) < m.d));
const taxiOnly = new Set(); // 自走だけが、書いた向きにだけ通る線

// bare: 枠を消した所。機体は置けないが、通り道としては残す
// lifts: エレベーター。端の台は stages(載せる前に止まる所。外側から順)と s(左舷 -1 右舷 1)を持つ
export function build(spots, stop, lifts, slant, bare = [], solids = []) {
  walls = solids;
  const LINE = -3, wells = lifts.filter(l => !l.edge), inline = wells.filter(l => Math.abs(l.z - LINE) <= 2.5);
  nodes = []; near = []; taxiOnly.clear();
  const at = (x, z) => { let i = nodes.findIndex(n => Math.abs(n.x - x) < 0.05 && Math.abs(n.z - z) < 0.05); if (i < 0) { i = nodes.length; nodes.push({ x, z }); near.push([]); } return i; };
  const link = (a, b) => { if (a !== b && !near[a].includes(b)) { near[a].push(b); near[b].push(a); } };
  const lanes = { [PORT]: new Set(), [STAR]: new Set() };
  // 置き場所や中央の線から、通路へ斜めに出入りする線。前向き用と後ろ向き用
  const ramp = (x, z, lane, off = Math.abs(lane - z) * SLOPE) => { for (const s of [-1, 1]) { const n = at(x + s * off, lane); lanes[lane].add(n); link(at(x, z), n); } };
  const row = list => list.reduce((a, b) => (link(a, b), b));
  const id = k => at(spots[k].x, spots[k].z), S = k => [spots[k].x, spots[k].z];
  // 中央の線。後部の列からエレベーターの上を通り、前部の列とカタパルトまで一直線
  const mid = [-38, -30, -22, -14, -6].map(x => at(x, LINE)), fore = [26, 34, 42].map(x => at(x, LINE - (x - 18) * 0.1)), core = inline.map(l => at(l.x, l.z));
  if (!inline.some(l => Math.abs(l.x - 10) < 10)) core.push(at(10, LINE)); // 台がない所も、中央の線は続ける
  const pick = (...r) => Object.keys(spots).filter(k => !spots[k].free && r.includes(spots[k].role)), byX = l => [...l].sort((a, b) => spots[a].x - spots[b].x);
  const line = [...mid, ...core, ...fore, ...pick('mid').map(id)].sort((a, b) => nodes[a].x - nodes[b].x);
  const open = r => bare.filter(s => s.role === r).map(s => at(s.x, s.z)), along = r => [...pick(r).map(id), ...open(r)].sort((a, b) => nodes[a].x - nodes[b].x);
  row([...along('run'), ...line, ...along('fore'), id('C')]);
  for (const n of [...mid, ...fore, ...core]) { ramp(nodes[n].x, nodes[n].z, PORT); ramp(nodes[n].x, nodes[n].z, STAR); }
  for (const k of pick('run', 'fore', 'mid')) { ramp(...S(k), PORT); ramp(...S(k), STAR); }
  for (const s of bare) { ramp(s.x, s.z, PORT); ramp(s.x, s.z, STAR); }
  ramp(...S('C'), PORT, 0.5); ramp(...S('C'), STAR, 0.5); // カタパルトへは真横から
  for (const k of pick('side', 'alert', 'bow')) ramp(...S(k), STAR);
  for (const r of ['side', 'alert', 'bow']) { const l = byX(pick(r)).map(id); if (l.length) row(l); }
  // 好きな位置に置いた枠。両側の通路へつなぎ、同じ列の隣ともつなぐ
  for (const [k, s] of Object.entries(spots)) if (s.free) {
    ramp(s.x, s.z, s.z > STAR ? STAR : PORT); if (s.z > PORT && s.z <= STAR) ramp(s.x, s.z, STAR);
    for (const [j, o] of Object.entries(spots)) if (j !== k && !['below', 'edge'].includes(o.role) && Math.abs(o.z - s.z) < 0.6 && Math.abs(o.x - s.x) < 22) link(id(k), id(j));
  }
  lanes[STAR].add(id('C2'));
  // 中央の線から外れた台。両側の通路と、前後の中央の線へつなぐ
  const hub = [...mid, ...core, ...fore], lane = (x, z) => { const n = at(x, z); lanes[z].add(n); return n; }, nearest = (x, lo, hi) => hub.filter(n => (nodes[n].x - x) >= lo && (nodes[n].x - x) <= hi).sort((a, b) => Math.abs(nodes[a].x - x) - Math.abs(nodes[b].x - x))[0];
  for (const l of wells) if (!inline.includes(l)) {
    ramp(l.x, l.z, STAR); if (l.z < STAR) ramp(l.x, l.z, PORT);
    for (const n of [nearest(l.x, -18, -5), nearest(l.x, 5, 18)]) if (n !== undefined) link(at(l.x, l.z), n);
  }
  if (slant) {
    ramp(stop.x, stop.z, PORT);
    // 左舷側のすぐ前に機体がいても抜けられるように、内側へ横切る道も持つ
    for (const s of [1.5, 5]) { const n = at(stop.x + s, -5), m = at(stop.x + s + 3.8, STAR); link(at(stop.x, stop.z), n); link(n, mid[2]); link(n, m); lanes[STAR].add(m); hub.push(n); }
  }
  // 端の台。機首を甲板の内側へ向けて載せるので、台とはまっすぐ横に出入りする
  for (const l of lifts) if (l.edge) {
    const { x, s } = l, own = s < 0 ? PORT : STAR, far = s < 0 ? STAR : PORT, st = l.stages.map(q => at(q.x, q.z)), mouth = at(x, l.z - s * 4.5), chain = [at(x, l.z), mouth, ...st], last = st.at(-1);
    row(chain); if (Math.abs(nodes[last].z - own) < 0.05) lanes[own].add(last);
    if (s < 0) { link(last, lane(x, STAR)); link(last, lane(x + 3.4, STAR)); } else for (const n of [nearest(x, -14, -3), nearest(x, 3, 14)]) if (n !== undefined) link(last, n);
    // 前へ出る道と、前から尾部を向けて戻る道
    const out = chain.filter(n => (nodes[n].z - own) * s > 1).at(-1); link(out, lane(x + Math.max(s < 0 ? 3.5 : 2.6, Math.abs(nodes[out].z - own) * 0.4), own));
    // 後ろから自走で来る機体が、台の前で内側へ向き直る所
    const turn = (a, b) => { if (a !== undefined && a !== b && !near[a].includes(b)) { near[a].push(b); taxiOnly.add(a + '>' + b); } };
    if (Math.abs(nodes[st[0]].z - own) > 0.05) turn(lane(x - Math.max(s < 0 ? 5 : 2.6, Math.abs(nodes[st[0]].z - own) * 0.6), own), st[0]);
    turn(nearest(x, -14, -4), last); if (s < 0) turn(lane(x - 4.5, STAR), last);
  }
  for (const l of Object.values(lanes)) row([...l].sort((a, b) => nodes[a].x - nodes[b].x));
  if (walls.length) near = near.map((l, a) => l.filter(b => !solid(nodes[a], nodes[b]))); // 据えた物にかかる道は通さない
}

// プレイヤーが引いた道から網を作る。roads: [x1, z1, x2, z2] の並び
// 道は8mほどの間隔で中間の点に分け、交わる所と、端がほかの道に触れる所はつながる。枠・台・カタパルトは上下の一番近い道へ、隣り合う道どうしも、自動で斜めにつなぐ
export function weave(roads, spots, stop, lifts, slant, solids = []) {
  walls = solids; nodes = []; near = []; taxiOnly.clear();
  const at = (x, z) => { let i = nodes.findIndex(n => Math.abs(n.x - x) < 0.05 && Math.abs(n.z - z) < 0.05); if (i < 0) { i = nodes.length; nodes.push({ x, z }); near.push([]); } return i; };
  const link = (a, b) => { if (a !== b && !near[a].includes(b)) { near[a].push(b); near[b].push(a); } };
  const R = roads.map(r => { const [x1, z1, x2, z2] = r[0] <= r[2] ? r : [r[2], r[3], r[0], r[1]]; return { x1, z1, x2, z2, L: Math.hypot(x2 - x1, z2 - z1), on: [] }; }).filter(r => r.L > 0.5);
  const put = (r, t) => { t = Math.max(0, Math.min(1, t)); const n = at(r.x1 + (r.x2 - r.x1) * t, r.z1 + (r.z2 - r.z1) * t); if (!r.on.some(o => o[1] === n)) r.on.push([t, n]); return n; };
  const foot = (r, x, z) => { const t = Math.max(0, Math.min(1, ((x - r.x1) * (r.x2 - r.x1) + (z - r.z1) * (r.z2 - r.z1)) / r.L ** 2)); return { t, d: Math.hypot(r.x1 + (r.x2 - r.x1) * t - x, r.z1 + (r.z2 - r.z1) * t - z) }; };
  const long = r => Math.abs(r.x2 - r.x1) >= Math.abs(r.z2 - r.z1), tx = (r, x) => (x - r.x1) / (r.x2 - r.x1);
  // その横位置を通る道を、近い順に。d: 右舷側が +
  const across = (x, z, max = 18) => R.filter(r => long(r) && x >= r.x1 - 0.01 && x <= r.x2 + 0.01).map(r => ({ r, d: r.z1 + (r.z2 - r.z1) * tx(r, x) - z })).filter(o => Math.abs(o.d) <= max).sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
  const sides = (x, z, max) => { const l = across(x, z, max); return [l.find(o => o.d >= 2.6), l.find(o => o.d <= -2.6)].filter(o => o); };
  const slip = (n, x, o, off) => { for (const s of [-1, 1]) { const t = tx(o.r, x + s * off); if (t > -6 / o.r.L && t < 1 + 6 / o.r.L) link(n, put(o.r, t)); } };
  const join = (x, z, off) => {
    const n = at(x, z); let any = false;
    for (const o of across(x, z, 2.6)) { any = true; if (Math.abs(o.d) < 0.06) { const t = tx(o.r, x); if (!o.r.on.some(q => q[1] === n)) o.r.on.push([t, n]); } else slip(n, x, o, 2 + Math.abs(o.d) * 0.4); }
    for (const o of sides(x, z)) { any = true; slip(n, x, o, off ?? Math.abs(o.d) * 0.4); }
    for (const r of R) if (!long(r)) { const f = foot(r, x, z); if (f.d < 9) { any = true; link(n, put(r, f.t)); } }
    if (!any) { const f = R.map(r => ({ r, ...foot(r, x, z) })).sort((a, b) => a.d - b.d)[0]; if (f && f.d < 16) link(n, put(f.r, f.t)); }
    return n;
  };
  const row = list => list.reduce((a, b) => (link(a, b), b));
  const mids = R.flatMap(r => { const n = Math.max(1, Math.round(r.L / 8)); return Array.from({ length: n + 1 }, (_, i) => ({ r, n: put(r, i / n) })); });
  for (const [i, a] of R.entries()) for (const b of R.slice(i + 1)) {
    const ax = a.x2 - a.x1, az = a.z2 - a.z1, bx = b.x2 - b.x1, bz = b.z2 - b.z1, k = ax * bz - az * bx;
    if (Math.abs(k) > 1e-6) { const t = ((b.x1 - a.x1) * bz - (b.z1 - a.z1) * bx) / k, u = ((b.x1 - a.x1) * az - (b.z1 - a.z1) * ax) / k; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) link(put(a, t), put(b, u)); }
    for (const [p, q] of [[a, b], [b, a]]) for (const e of [0, 1]) { const f = foot(q, e ? p.x2 : p.x1, e ? p.z2 : p.z1); if (f.d < 2) link(put(p, e), put(q, f.t)); }
  }
  for (const { r, n } of mids) if (long(r)) for (const o of sides(nodes[n].x, nodes[n].z, 14)) slip(n, nodes[n].x, o, Math.abs(o.d) * 0.4);
  const keys = Object.keys(spots).filter(k => !['below', 'edge'].includes(spots[k].role)), id = k => at(spots[k].x, spots[k].z);
  for (const k of keys) join(spots[k].x, spots[k].z, spots[k].role === 'cat' ? 0.5 : undefined);
  for (const a of keys) for (const b of keys) if (a < b && Math.abs(spots[a].z - spots[b].z) < 0.6 && Math.abs(spots[a].x - spots[b].x) < 22 && spots[a].role !== 'cat' && spots[b].role !== 'cat') link(id(a), id(b));
  for (const l of lifts) if (!l.edge) join(l.x, l.z);
  const st = join(stop.x, stop.z); if (slant) for (const o of across(stop.x, stop.z, 40).filter(o => o.d > 2.6).slice(1, 3)) for (const e of [1.5, 5]) slip(st, stop.x + e + o.d * 0.4, o, 0); // 左舷側のすぐ前に機体がいても、内側へ抜けられる
  // 端の台。台とはまっすぐ横に出入りし、前へ出る道と、後ろから来て向き直る道を持つ
  for (const l of lifts) if (l.edge) {
    const { x, s } = l, S = l.stages.map(q => at(q.x, q.z)), chain = [at(x, l.z), at(x, l.z - s * 4.5), ...S], last = S.at(-1); row(chain);
    const turn = (a, b) => { if (a !== b && !near[a].includes(b)) { near[a].push(b); taxiOnly.add(a + '>' + b); } }, on = (o, dx) => put(o.r, tx(o.r, x + dx));
    const L = across(x, nodes[last].z, 16), own = across(x, nodes[S[0]].z, 16)[0];
    for (const o of [L.find(o => o.d >= 0), L.find(o => o.d < 0)]) if (o) { link(last, on(o, 0)); if (Math.abs(o.d) > 0.05) { link(last, on(o, 3.4)); turn(on(o, -4.5), last); } }
    if (!L.length) { const f = R.map(r => ({ r, ...foot(r, x, nodes[last].z) })).sort((a, b) => a.d - b.d)[0]; if (f && f.d < 16) link(last, put(f.r, f.t)); }
    if (own) {
      const oz = nodes[S[0]].z + own.d, out = chain.filter(n => (nodes[n].z - oz) * s > 1).at(-1); if (out !== undefined) link(out, on(own, Math.max(s < 0 ? 3.5 : 2.6, Math.abs(nodes[out].z - oz) * 0.4)));
      if (Math.abs(own.d) > 0.05) turn(on(own, -Math.max(s < 0 ? 5 : 2.6, Math.abs(own.d) * 0.6)), S[0]);
    }
  }
  for (const r of R) row(r.on.sort((a, b) => a[0] - b[0]).map(o => o[1]));
  if (walls.length) near = near.map((l, a) => l.filter(b => !solid(nodes[a], nodes[b])));
}
export const graph = () => ({ nodes, links: near.flatMap((l, a) => l.filter(b => b > a).map(b => [nodes[a], nodes[b]])) });

// 2点間を1mごとに見る
export function samples(from, pts) {
  const out = [{ x: from.x, z: from.z }]; let a = from;
  for (const b of pts) { const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))); for (let i = 1; i <= n; i++) out.push({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }); a = b; }
  return out;
}
const BACK = 6.5; // 行き先と逆向きに動いてよい距離。すぐ隣へ回り込むときだけ使う
// from から to までの道。通れる道がなければ null。ahead: 自走なので、少しも下がらない道だけ
export function find(from, to, block, ahead) {
  const s = Math.sign(to.x - from.x) || 1, lo = Math.min(from.x, to.x) - BACK, hi = Math.max(from.x, to.x) + BACK;
  const is = (n, q) => Math.abs(n.x - q.x) < 0.3 && Math.abs(n.z - q.z) < 0.3;
  const start = nodes.findIndex(n => is(n, from)), goal = nodes.findIndex(n => is(n, to)), N = nodes.length;
  const cost = new Array(N + 1).fill(Infinity), prev = new Array(N + 1).fill(-1), done = new Array(N + 1).fill(false);
  const pos = i => i === N ? from : nodes[i], first = start < 0 ? N : start;
  cost[first] = 0;
  for (;;) {
    let i = -1; for (let k = 0; k <= N; k++) if (!done[k] && cost[k] < Infinity && (i < 0 || cost[k] < cost[i])) i = k;
    if (i < 0) return null; if (i === goal) break; done[i] = true;
    const a = pos(i), next = i < N ? near[i] : nodes.map((n, k) => k).filter(k => Math.abs(nodes[k].x - a.x) <= 18 && Math.abs(nodes[k].z - a.z) <= 14); // 道の途中からは、近くのノードへ
    for (const k of next) {
      const b = nodes[k]; if (done[k] || b.x < lo || b.x > hi) continue;
      const dx = s * (b.x - a.x), c = cost[i] + Math.hypot(b.x - a.x, b.z - a.z) + (Math.abs(b.z - a.z) > 1 ? 3 : 0) + (dx < -0.05 ? 6 - 2 * dx : 0);
      if (dx < (ahead ? -0.05 : -BACK) || (!ahead && taxiOnly.has(i + '>' + k)) || c >= cost[k] || (i === N && solid(a, b)) || (block && samples(a, [b]).some(q => block(q.x, q.z)))) continue;
      cost[k] = c; prev[k] = i;
    }
  }
  const out = []; for (let i = goal; i !== first && i >= 0; i = prev[i]) out.unshift({ x: nodes[i].x, z: nodes[i].z });
  // まっすぐ続く所はまとめる
  return out.filter((q, i) => { if (i === out.length - 1) return true; const a = i ? out[i - 1] : from, b = out[i + 1]; return Math.abs((q.x - a.x) * (b.z - q.z) - (q.z - a.z) * (b.x - q.x)) > 0.01; });
}
