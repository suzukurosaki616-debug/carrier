// 甲板の段取り処理。表示には一切依存しない。
// 座標はメートル。x: 艦首が +、z: 右舷が +。
// 前へは自走、後ろへは甲板員が人力で押す。
import { Orders } from './orders.js';
import { build, weave, find, samples, graph } from './paths.js';
export const DECK = { half: 120, side: 16, line: -3, side2: 5 }; // side2: 緊急発艦の通り道。前部の機体とエレベーターの右を抜ける
export const PAD = { w: 12, d: 10 }; // エレベーターの台の大きさ
export const LIFTS = []; // 今の艦のエレベーター { x, z, edge: 端の台か, s: 左舷 -1 右舷 1, inset: 縁の内側か, stages, key: 下ろす時の行き先, pad: 台の上, name }。layout が作る
export const HANGAR = { cap: 5, speed: 1.6 }; // 収容数と、甲板に比べた整備の速さ
export const STOP = { x: -30, z: -3 }; // 着艦した機体が止まる所
// 枠を描ける場所の候補。役割 role で扱いが決まり、名前(キー)では決めない
// run: 滑走発艦の列 side: 後部脇 alert: 緊急発艦できる艦橋脇 fore: 射出を待つ前部 mid: 中央の控え bow: 右舷前部 cat: カタパルト edge: 舷側の台 below: 格納庫への入口
// need: その改装が全てないと使えない。cat, edge, below は設備なので動かせず、被弾で壊れることもない
const at = (role, x, z, need = []) => ({ role, x, z, need });
export const PLOTS = {
  L1: at('run', -50, -3), L2: at('run', -62, -3), L3: at('run', -74, -3), L4: at('run', -86, -3), L5: at('run', -98, -3),
  S1: at('side', -62, 11.5), S2: at('side', -74, 11.5), S3: at('side', -86, 11.5), S4: at('side', -98, 11.5),
  I1: at('alert', 5, 11.5), I2: at('alert', 26, 11.5),
  F1: at('fore', 58, -7), F2: at('fore', 78, -7), F3: at('fore', 98, -7),
  G1: at('fore', 70, -7), G2: at('fore', 82, -7), G3: at('fore', 94, -7), // 詰めて並べる時の前部。F2, F3 とは一緒に使えない
  M1: at('mid', 28, -4.5, ['cat2', 'angle']), M2: at('mid', 43, -4.5, ['cat2', 'angle']), // 中央。滑走発艦の通り道をふさぐ
  M3: at('mid', -12, -3, ['cat2', 'angle']), M4: at('mid', -25, -3, ['cat2', 'angle']), M5: at('mid', -38, -3, ['cat2', 'angle']),
  R1: at('bow', 62, 11.5, ['cat']), R2: at('bow', 74, 11.5, ['cat']), R3: at('bow', 86, 11.5, ['cat']), R4: at('bow', 98, 11.5, ['cat']), // 右舷前部。緊急発艦の通り道をふさぐ
  C: at('cat', 110, -6, ['cat']), // 緊急発艦の通り道は空けておく
  C2: at('cat', 110, 4.5, ['cat2']), // 2基目。機体が載っている間は緊急発艦の通り道をふさぐ
};
Object.assign(PLOTS.C, { name: 'カタパルト' }); Object.assign(PLOTS.C2, { name: '右舷カタパルト' });
export const DEFAULT = ['L1', 'L2', 'L3', 'L4', 'L5', 'S1', 'S2', 'S3', 'S4', 'I1', 'I2', 'F1', 'F2', 'F3']; // 塗り直していない艦の枠
export const SPOTS = {}; // 今の艦に描いてある枠と設備。lv.spots(使う候補の並び)から layout が作る
export const drawn = r => Object.values(SPOTS).some(s => s.role === r); // その役割の枠が描いてあるか
const role = k => SPOTS[k]?.role, FIXED = ['cat', 'edge', 'below'];
export const fixed = k => FIXED.includes(role(k));
const ready = (s, lv) => s.need.every(n => lv[n]);
// 役割ごとの枠を、使う順に並べたもの
let AFT = [], SIDE = [], FORE = [], MID = [], BOW = [];
export let CATS = [], ALERT = []; // ALERT: 緊急発艦できる場所。前の機から出る
// 好きな位置に置いた駐機場所の扱い
const parkRole = (x, z) => x >= 50 ? (z < 2 ? 'fore' : 'bow') : x < -44 && z > 6 ? 'side' : 'mid';
function sortSpots(lv) {
  // lv.spots は、候補のキーか、好きな位置に置いた枠 { k, role, x, z } の並び。role は run, alert, park
  const all = lv.spots || DEFAULT, use = all.filter(s => typeof s === 'string'); for (const k in SPOTS) delete SPOTS[k];
  for (const [k, s] of Object.entries(PLOTS)) if (FIXED.includes(s.role) || (use.includes(k) && ready(s, lv))) SPOTS[k] = s;
  for (const s of all) if (s.k) SPOTS[s.k] = { x: s.x, z: s.z, role: s.role === 'park' ? parkRole(s.x, s.z) : s.role, need: [], free: true };
  // 端の台は、機体を載せたまま待機する場所にもなる
  for (const l of LIFTS) { SPOTS[l.key] = { role: 'below', x: l.x, z: l.z, need: [], name: LIFTS.length > 1 ? `格納庫（${l.name}）` : '格納庫' }; if (l.edge) SPOTS[l.pad] = { role: 'edge', x: l.x, z: l.z, need: [], name: l.name }; }
  const pick = (r, dir) => Object.keys(SPOTS).filter(k => role(k) === r).sort((a, b) => dir * (SPOTS[a].x - SPOTS[b].x));
  AFT = pick('run', -1); SIDE = pick('side', -1); FORE = pick('fore', 1); MID = pick('mid', -1); BOW = pick('bow', -1); ALERT = pick('alert', -1); CATS = Object.keys(SPOTS).filter(k => role(k) === 'cat');
  AFT.forEach((k, i) => Object.assign(SPOTS[k], { mark: i + 1, name: `発艦${i + 1}番` })); // mark: 甲板に書く発艦の順番
  for (const [l, n] of [[SIDE, '後部脇'], [FORE, '前部'], [MID, '中央'], [[...BOW].reverse(), '右舷前部'], [[...ALERT].reverse(), '艦橋脇']]) l.forEach((k, i) => { SPOTS[k].name = n + (i + 1); });
}
// そこに機体がいると着艦できないか。斜めの着艦帯があれば関係ない
export const stopsLanding = (k, lv) => !fixed(k) && !lv.angle && SPOTS[k].x < 0 && !(lv.wide && SPOTS[k].z > 14);
export const LOADS = { gun: { name: '機銃弾', hoist: 8, fit: 8 }, bomb: { name: '爆弾', hoist: 18, fit: 14 } };
export const RACK_MAX = 4, MIN_FUEL = 50;
const AHEAD = 16; // 動いている機体が、自分の前に押さえておく長さ(m)。ノード2個ぶんほど
const T = { burn: 0.5, home: 50, minMission: 45, approach: 12, commit: 5, rollout: 3, fold: 5, spread: 3, run: 6, hook: 2, reload: 25, push: 6, tow: 9, taxi: 12, lift: 6, shift: 2, drive: 15, walk: 10, pump: 5, shot: 0.85 }; // shot: 射出の滑走
const PREP = [['hook', 2.3], ['clear', 1.4], ['power', 1.1], ['signal', 1.1]], HOOKED = 3.7, MUSTER = 6.6; // MUSTER: 射出の係が通路から出て揃うまでの秒数
// 翼が開いた後の手順と秒数。綱を掛ける、退避、全開、合図からの一拍 HOOKED: 退避が済むまで
export const TIMES = T;
// 等級ごとの強み。tank: 燃料の容量(白=1) gun: 敵襲で何機分働くか bomb: 爆弾何発分か
const CRAFT = { '': { tank: 1, gun: 1, bomb: 1 }, g: { tank: 1.6, gun: 1, bomb: 1 }, f: { tank: 1.6, gun: 2, bomb: 1 }, a: { tank: 1.6, gun: 1, bomb: 2 } };
export const crew = lv => lv.air || Array(8 + (lv.plane || 0)).fill(''); // 積んでいる機体の印
export const craft = r => CRAFT[r] || CRAFT[''];
export const work = p => p.load ? p.craft[p.load] : 0; // 今の兵装で何機分・何発分か
export const left = p => p.fuel * p.craft.tank; // 残りの燃料。白の満タンが100
const below = k => k[0] === 'H'; // 格納庫行きか
const BOW_X = 86; // ここより前に機体がいると、カタパルトは撃てない
const CROSSING = '前を人や車両が横切り中', RETREAT = '人や車両が退避中';
const LANDING = ['approach', 'rollout', 'fold'];

// 他の機体を気にしない、一番短い道筋。画面の経路表示に使う
// 自走で行けるか。飛行機は自分では下がれないので、少し前でも、下がって回り込むしかない所へは甲板員が押す
const edgeOf = d => LIFTS.find(l => l.edge && l.x === d.x && l.z === d.z); // その場所にある端の台
const forward = (p, d) => d.x > p.x && !!find(p, d, null, true);
export const routePoints = (p, d) => (d.x > p.x && find(p, d, null, true)) || find(p, d) || [{ x: d.x, z: d.z }];

// 甲板を広げると、後部脇は張り出しの上へ移る。アングルドデッキでは、着艦する線が左舷へ斜めになる
let slant = false;
export const landZ = x => slant ? -19 - (x + 82) * 0.15 : DECK.line;
function layout(lv) { slant = !!lv.angle; setLifts(lv); sortSpots(lv); runLine = lv.line ?? baseLine(lv); for (const k of SIDE) if (!SPOTS[k].free) SPOTS[k].z = lv.wide ? 15.5 : 11.5; STOP.z = landZ(STOP.x); const solid = [{ ...setMag(lv), w: MAG.w / 2 + 5.2, d: MAG.d / 2 + 2.6 }]; if (lv.roads) weave(lv.roads, SPOTS, STOP, LIFTS, slant, solid); else build(SPOTS, STOP, LIFTS, slant, DEFAULT.filter(k => (!SPOTS[k] || SPOTS[k].free) && ['run', 'fore'].includes(PLOTS[k].role)).map(k => PLOTS[k]), solid); }
// 何も引いていない艦の道を、引き直しの元にする形で返す。左舷側と艦橋側の2本と、中央の線
export const ROADS = [[-104, -13, 106, -13], [-104, 4.5, 110, 4.5], [-104, -3, 18, -3], [18, -3, 110, -6]];
const roadGap = (r, x, z) => { const [a, b, c, d] = r, L = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / L)); return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z); };

// ---- 甲板の縁とエレベーターの位置 ----
// 縁の形。艦尾から艦首へ [x, 中心線からの幅]。s: 左舷 -1 右舷 1
export function rim(lv, s) {
  const p = [[-120, 16]];
  if (s > 0) { if (lv.wide) p.push([-112, 16], [-108, 21], [-54, 21], [-48, 16]); }
  else { if (lv.angle) p.push([-115, 16], [-104, 26.5], [-40, 36], [14, 41]); if (lv.sponson) p.push([26, 27], [98, 27], [108, 16]); else if (lv.angle) p.push([40, 16]); }
  return [...p, [120, 16]];
}
const rimAt = (P, x) => { const i = Math.max(1, P.findIndex(q => q[0] >= x)), [a, u] = P[i - 1], [b, w] = P[i]; return u + (w - u) * Math.max(0, Math.min(1, (x - a) / (b - a || 1))); };
// x から前後 r の間で一番狭い所の幅
export function deckHalf(lv, s, x, r) { const P = rim(lv, s); return Math.min(rimAt(P, x - r), rimAt(P, x + r), ...P.filter(q => Math.abs(q[0] - x) < r).map(q => q[1])); }
// 端の台を置ける範囲。右舷は艦橋の前後、左舷は斜めの着艦帯の前と、その後ろの艦尾寄り
export const edgeRuns = (lv, s) => s > 0 ? [...(lv.wide ? [[-101, -61], [-41, -20]] : [[-98, -20]]), [75, 96]] : lv.angle ? [[-97, -88], lv.sponson ? [33, 91] : [47, 96]] : [[-96, 96]];
// 台の指定 { x, s, in } を、実際に置ける一番近い所に直す。in: 張り出しの内側に収めるか
export function onEdge(lv, a) {
  const x = edgeRuns(lv, a.s).map(([lo, hi]) => Math.max(lo, Math.min(hi, a.x))).sort((p, q) => Math.abs(p - a.x) - Math.abs(q - a.x))[0], half = deckHalf(lv, a.s, x, 6.2), wide = half > 20 && !(a.s < 0 && x < 15);
  const inset = wide && (a.in ?? a.s < 0), z = a.s * (inset ? Math.max(18, half - 5.5) : half + 5.5); // 左舷前部は、張り出しを足しても台の位置が変わらない
  const stages = a.s < 0 && lv.angle && x < 15 ? [{ x, z: Math.round((landZ(x) + 9.6) * 2) / 2 }] : [{ x, z: z - a.s * 10.5 }, { x, z: a.s > 0 && z < 23 ? 4.5 : z - a.s * 16 }]; // 着艦帯の後ろでは、帯の外まで出て待つ
  return { edge: true, s: a.s, x, z, inset, wide, stages };
}
export const LIFT_AT = [{ x: 10, z: -3 }, { x: 48, s: -1 }]; // 建造時の位置
function setLifts(lv) {
  const L = lv.lifts || [], put = (a, i) => LIFTS.push({ ...(a.s ? onEdge(lv, a) : { edge: false, x: a.x, z: a.z, s: 0 }), key: 'H' + (i ? i + 1 : ''), pad: 'E' + (i ? i + 1 : '') }); LIFTS.length = 0;
  put(lv.swap ? (L[0]?.s ? L[0] : { x: -24, s: 1 }) : L[0] && !L[0].s ? L[0] : LIFT_AT[0], 0);
  if (lv.edge) put(L[1] || LIFT_AT[1], 1); if (lv.third) put(L[2] || { x: 84, s: 1 }, 2);
  for (const l of LIFTS) { const same = LIFTS.filter(o => o.s === l.s).sort((a, b) => b.x - a.x), i = same.indexOf(l); l.name = `${l.s < 0 ? '左舷' : l.s > 0 ? '右舷' : '中央'}${same.length < 2 ? '' : same.length === 2 ? '前後'[i] : '前中後'[i]}の台`; }
}
// 台をそこに置けない理由
function siteBlock(l) {
  if (!l.edge && slant && l.x - 6 < 15 && l.z - 5 < landZ(l.x - 6) + 8.6) return '着艦帯にかかる';
  const o = LIFTS.find(o => o !== l && LIFTS.indexOf(o) < LIFTS.indexOf(l) && (l.edge && o.s === l.s ? Math.abs(o.x - l.x) < 14 : Math.abs(o.x - l.x) < 12.6 && Math.abs(o.z - l.z) < 10.6)); return o ? `${o.name}と重なる` : '';
}

// ---- 弾の置き場(小型の揚弾機つき)と、各班の待機所 ----
export const MAG = { w: 8, d: 3.5, x: 48, z: 14.3, out: false, stand: [] }; // 今の艦の弾の置き場。w, d: 大きさ out: 縁の外に張り出しているか stand: 兵装班が弾を受け取る所
export const MAG_AT = { x: 48, z: 14.3 }, POST_AT = { fuel: { x: -14, z: 13 }, push: { x: -32, z: 12.5 } }; // ふだんの場所
export const GUNS = [40.5, -8, 64]; // 艦橋の前後の張り出しにある対空砲。z は 22
const PLAT = [[-9, 4.5], [39.5, 65]], onPlat = (x, r = 0) => PLAT.some(([a, b]) => x >= a + r && x <= b - r); // 艦橋の前後の張り出し
// 弾の置き場を、置ける一番近い所に直す。甲板の面ならどこでも、縁の外には受け台ごと半分張り出せる。艦橋の前の張り出しにも置ける
export function onDeck(lv, m) {
  const x = Math.max(-108, Math.min(104, m.x)), r = MAG.w / 2 + 0.3, top = x >= 47.2 && x <= 59.4 ? 24 : x > 2.5 && x < 47.2 ? 15.8 : deckHalf(lv, 1, x, r) + 2;
  return { x, z: Math.max(-deckHalf(lv, -1, x, r) - 2, Math.min(top, m.z)) };
}
function setMag(lv) {
  const m = Object.assign(MAG, onDeck(lv, lv.mag || MAG_AT)), side = Math.sign(m.z) || 1;
  m.out = Math.abs(m.z) + MAG.d / 2 > deckHalf(lv, side, m.x, MAG.w / 2) + 0.1 && !(m.z > 0 && m.x > -11 && m.x < 67);
  // 弾を受け取る所。枠と台と通路を避ける
  const bad = q => (Math.abs(q.z) > deckHalf(lv, Math.sign(q.z) || 1, q.x, 1) - 0.8 && !(q.z > 0 && q.z < 25 && onPlat(q.x)) ? 100 : 0) + (Object.values(SPOTS).some(s => Math.abs(s.x - q.x) < 6.5 && Math.abs(s.z - q.z) < 4) ? 20 : 0) + (Object.values(SPOTS).some(s => ['run', 'alert'].includes(s.role) && q.x > s.x - 6 && inWing(s, q.x, q.z)) ? 30 : 0) + (lv.roads ? lv.roads.map(r => roadGap(r, q.x, q.z)) : [4.5, -13, -3].map(l => Math.abs(q.z - l))).reduce((s, d) => s + Math.max(0, 3.4 - d), 0);
  m.stand = [[-5.5, 0], [5.5, 0], [-2, -3.2], [2, -3.2], [-2, 3.2], [2, 3.2]].map(([a, b]) => ({ x: m.x + a, z: m.z + b })).map(q => ({ ...q, bad: bad(q) })).sort((a, b) => a.bad - b.bad).slice(0, 2);
  return m;
}
// 弾の置き場が、飛び立つ機体の翼にかかるか
const magHit = s => MAG.x > s.x - 5 && Math.min(...[-4, -2, 0, 2, 4].map(d => Math.abs(launchZ(s, MAG.x + d) - MAG.z))) < 7.4;
// 弾の置き場をそこに置けない理由
function magBlock(lv) {
  const m = MAG, near = (o, a, b) => Math.abs(o.x - m.x) < a && Math.abs(o.z - m.z) < b;
  for (const l of LIFTS) { if (near(l, 10.4, 7)) return `${l.name}と重なる`; if (l.edge && Math.abs(l.x - m.x) < 10.6 && (m.z - l.stages[0].z) * l.s > -7) return `${l.name}の前をふさぐ`; }
  if (lv.angle ? m.x < 19 && m.z < landZ(m.x) + 10.4 : m.x < STOP.x + 11 && Math.abs(m.z - STOP.z) < 8.4) return '着艦帯にかかる';
  for (const c of CATS) if (lv[SPOTS[c].need[0]] && m.x > SPOTS[c].x - 14 && Math.abs(m.z - SPOTS[c].z) < 7.8) return `${SPOTS[c].name}にかかる`;
  return '';
}

// 滑走の線。塗り直しで左右に動かせる(lv.line)。斜めの着艦帯がない艦は、着艦の線と同じ所を走る
export const LINE = { min: -11, max: 6 };
export const baseLine = lv => lv.angle ? 0 : DECK.line;
let runLine = 0;
// 飛び立つ機体の道。どの枠からも、滑走しながらその線へ寄る。緊急発艦だけは DECK.side2 の線へ出る。横へ大きく寄るほど長くかける
const aim = s => (s.role || SPOTS[s.spot]?.role || (s.roll ? 'run' : 'alert')) === 'alert' ? DECK.side2 : runLine;
const launchZ = (s, x) => { const to = aim(s), u = Math.max(0, Math.min(1, (x - s.x) / Math.max(26, Math.abs(to - s.z) * 4))); return s.z + (to - s.z) * u * u * (3 - 2 * u); };
const inWing = (s, x, z, r = 6.2) => Math.min(...[-2.5, 0, 2.5].map(d => Math.abs(launchZ(s, x + d) - z))) < r; // 滑走する翼が人に届く所か。待機場所選びと発艦の可否で同じ式を使う
const runGap = 8.75; // 広げた翼の端(6.15)と、たたんだ機体の半分(2.6)。滑走の線からこれより近い機体には翼が当たる
const REACH = [-7, -3, 0, 3]; // 止まっている機体の尾翼から機首まで
const offRun = (p, x, z) => Math.min(...REACH.map(d => Math.abs(launchZ(p, x + d) - z))); // 滑走の道からの離れ
const onRun = (s, p) => s.role !== 'below' && s.x > p.x && offRun(p, s.x, s.z) < runGap;
const onLift = (p, l, gap = runGap) => l.x > p.x - 6 && Math.abs(launchZ(p, l.x) - l.z) < gap; // その台の機体に翼がかかる道か
const onStrip = p => { if (slant) for (let x = p.x; x < 15; x += 4) if (launchZ(p, x) < landZ(x) + 13) return true; return false; }; // 着艦する機体と翼が重なる道か
// 滑走の線と、その道にかかる台と枠。塗り直しの画面の注意書きに使う
export function runBand() {
  const S = AFT.map(k => SPOTS[k]);
  return { line: runLine, lift: LIFTS.filter(l => S.some(s => onLift(s, l))), strip: S.some(onStrip), on: Object.keys(SPOTS).filter(j => !fixed(j) && SPOTS[j].role !== 'run' && S.some(s => onRun(SPOTS[j], s))), };
}
// 発着艦の支障になる範囲。画面の網掛けに使うので、止めるかどうかの判定と同じ式から作る
// polys: 範囲。枠の箱(奥行の半分 4)がかかれば、そこに機体がいる間は止まる
// hits: 範囲にかかる物 { x, z, w, d, k: 枠, lift: 台, mag: 弾の置き場。据えてあるので、いつも止める }
export function zones(lv) {
  const keys = Object.keys(SPOTS).filter(k => role(k) !== 'below' && ready(SPOTS[k], lv)), spot = k => ({ k, x: SPOTS[k].x, z: SPOTS[k].z, w: 5.7, d: 4 }), deck = l => ({ lift: l, x: l.x, z: l.z, w: PAD.w / 2, d: PAD.d / 2 }), mag = { mag: true, x: MAG.x, z: MAG.z, w: MAG.w / 2, d: MAG.d / 2 };
  const toMag = z => [[MAG.x - MAG.w / 2, z], [MAG.x + MAG.w / 2, z], [MAG.x + MAG.w / 2, MAG.z], [MAG.x - MAG.w / 2, MAG.z]], out = [];
  // 飛び立つ機体の翼が通る所
  const fly = (id, name, L) => {
    const S = L.map(k => ({ k, x: SPOTS[k].x, z: SPOTS[k].z, role: id })), half = runGap - 4, m = S.filter(magHit); if (!S.length) return;
    const polys = S.map(s => { const up = [], low = []; for (let x = s.x; x <= DECK.half; x += 2) { const z = REACH.map(e => launchZ(s, x + e)); low.push([x, Math.min(...z) - half]); up.push([x, Math.max(...z) + half]); } return [...low, ...up.reverse()]; });
    out.push({ id, name, polys: [...polys, ...m.map(s => toMag(launchZ(s, MAG.x)))], hits: [...keys.filter(k => role(k) !== id && S.some(s => onRun(SPOTS[k], s))).map(spot), ...LIFTS.filter(l => S.some(s => onLift(s, l))).map(deck), ...(m.length ? [mag] : [])], all: m.length === S.length });
  };
  const strip = []; for (let x = -120; x <= 9.3; x += 4.31) strip.push([x, landZ(x) + 4.6]);
  const magOn = lv.angle ? MAG.x < 19 && MAG.z < landZ(MAG.x) + 10.4 : MAG.x < STOP.x + 11 && Math.abs(MAG.z - STOP.z) < 8.4;
  out.push({ id: 'land', name: '着艦', polys: [lv.angle ? [...strip, [9.3, -50], [-120, -50]] : [[-120, -20], [-5.7, -20], [-5.7, lv.wide ? 10 : 25], [-120, lv.wide ? 10 : 25]], ...(magOn ? [toMag(landZ(MAG.x))] : [])],
    hits: [...keys.filter(k => lv.angle ? !fixed(k) && SPOTS[k].x < 15 && SPOTS[k].z < landZ(SPOTS[k].x) + 8.6 : stopsLanding(k, lv)).map(spot), ...LIFTS.filter(l => lv.angle ? l.s < 0 && l.x < 15 : !l.edge && l.x < STOP.x + 11).map(deck), ...(magOn ? [mag] : [])] });
  fly('alert', '緊急発艦', ALERT); fly('run', '滑走発艦', AFT);
  return out;
}
// 人や車両の待機場所。枠と発艦の道を避け、ふだんの場所にできるだけ近い所
function berth(lv, x, z, taken) {
  const S = Object.values(SPOTS).filter(s => !FIXED.includes(s.role)), fly = S.filter(s => ['run', 'alert'].includes(s.role));
  // 右舷寄りの枠へ出入りする機体の道もふさがない
  const door = lv.roads ? [] : S.filter(s => s.z > 4.5).flatMap(s => [-1, 1].flatMap(d => [0.25, 0.5, 0.75, 1].map(u => ({ x: s.x + d * (s.z - 4.5) * 0.4 * u, z: s.z + (4.5 - s.z) * u }))));
  // 引いた道と、そこから枠や台へ出入りする道
  const lane = []; if (lv.roads) for (const [a, b] of graph().links) if (!LIFTS.some(l => l.edge && Math.abs(a.x - l.x) < 0.1 && Math.abs(b.x - l.x) < 0.1)) for (const q of samples(a, [b])) if (Math.abs(q.z) > 6) lane.push(q);
  const clear = (x, z) => !lane.some(q => Math.abs(q.x - x) < 5.7 && Math.abs(q.z - z) < 3.3) && !door.some(q => Math.abs(q.x - x) < 5.7 && Math.abs(q.z - z) < 3.2) && !S.some(s => Math.abs(s.x - x) < 7 && Math.abs(s.z - z) < 4.4) && !fly.some(s => x > s.x - 6 && inWing(s, x, z, 6.3)) && !taken.some(t => Math.hypot(t.x - x, t.z - z) < 3.4);
  const well = (x, z) => LIFTS.some(l => l.edge ? l.s * z > 0 && Math.abs(l.x - x) < 9 : Math.abs(l.x - x) < 8.5 && Math.abs(l.z - z) < 7); // 台と、端の台の出入り口
  // 甲板の上か。左舷では、通路の外側で着艦帯の前だけ
  const on = (x, z) => onPlat(x, 2.5) && z > 0 ? true : Math.abs(z) < deckHalf(lv, Math.sign(z) || 1, x, 1.5) - 1.2 && (z > 9 || (z < -16.4 && x > 22));
  // 弾の置き場と、その奥をよける。艦橋の前後の張り出しでは、対空砲もよける
  const free = (x, z) => on(x, z) && clear(x, z) && !well(x, z) && !(Math.abs(MAG.x - x) < 7.2 && MAG.z > 0 && z > MAG.z - 3.6) && !(MAG.z <= 0 && Math.abs(MAG.x - x) < 7.2 && Math.abs(MAG.z - z) < 3.6) && (z < 16 || (onPlat(x, 2.5) && !GUNS.some(g => Math.abs(g - x) < 5 && z > 18)));
  if (free(x, z)) return { x, z };
  let best = null, bd = Infinity; for (const cz of [14, 13, 10.5, 18.4, 22.6, ...(z < 0 ? [-17.5, -20.5, -23.5] : [])]) for (let cx = -110; cx <= 104; cx += 1) { const d = Math.abs(cx - x) + Math.abs(cz - z) * 0.8; if (d < bd && free(cx, cz)) { bd = d; best = { x: cx, z: cz }; } }
  return best || { x, z };
}
// 枠をそこに描けない理由。通り道は見ない
function placeBlock(k, lv) {
  const { x, z, role: r } = SPOTS[k], over = lv.wide && x > -107 && x < -55, port = lv.sponson && x >= 20 ? 5 - deckHalf(lv, -1, x, 6) : -11;
  if (x < -113 || x > 113 || z > (over ? 16 : 11.6) || z < port) return '甲板からはみ出す';
  if (lv.angle && x < 15 && z < landZ(x) + 8.6) return '着艦帯にかかる';
  const on = LIFTS.find(l => l.edge ? Math.abs(x - l.x) < 11.2 && Math.abs(z - l.z) < 9 : Math.abs(x - l.x) < 11 && Math.abs(z - l.z) < 7); if (on) return `${on.name}にかかる`;
  if (Math.abs(x - MAG.x) < 10 && Math.abs(z - MAG.z) < 5.7) return '弾の置き場にかかる';
  for (const c of CATS) if (lv[SPOTS[c].need[0]] && Math.abs(x - SPOTS[c].x) < 11 && Math.abs(z - SPOTS[c].z) < 5.4) return `${SPOTS[c].name}にかかる`;
  if (r === 'run' && lv.angle && z < landZ(x) + 13) return '発艦する翼が着艦帯にかかる';
  if (r === 'run' && x > -30) return '滑走の長さが足りない。もっと艦尾寄りに';
  if (r === 'alert' && (z < 4 || x > 30 || x < -8)) return '緊急発艦できるのは艦橋の脇だけ';
  return '';
}
// 積める機数。全部埋まると動かす先がないので、置ける数より1つ少ない
const inside = lv => HANGAR.cap + [0, 2, 5][lv.hangar || 0];
export function capacity(lv) { layout(lv); return inside(lv) + Object.keys(SPOTS).filter(k => !fixed(k)).length - 1; }
// その枠の並びが成り立つか。だめな枠と理由の一覧を返す。warn が付いたものは注意だけで、塗ってよい。甲板の設定を書き換えるので、使った後は Sim を作り直すこと
export function checkPlan(lv, quick) { // quick: ドラッグ中。注意は調べない
  layout(lv); const keys = Object.keys(SPOTS).filter(k => !fixed(k)), out = [], add = (k, why) => { if (!out.some(o => o.k === k)) out.push({ k, why }); };
  for (const a of keys) for (const b of keys) if (a < b && Math.abs(SPOTS[a].x - SPOTS[b].x) < 11 && Math.abs(SPOTS[a].z - SPOTS[b].z) < 5.4) add(b, `${SPOTS[a].name}と重なる`);
  for (const l of LIFTS) { const w = siteBlock(l); if (w) out.push({ k: l.pad, name: l.name, why: w }); }
  const mw = magBlock(lv); if (mw) out.push({ k: 'mag', name: '弾の置き場', why: mw });
  for (const k of keys) { const w = placeBlock(k, lv); if (w) add(k, w); }
  for (const a of keys) for (const b of keys) if (a !== b && ['run', 'alert'].includes(role(a)) && Math.abs(SPOTS[a].x - SPOTS[b].x) < 9 && Math.abs(SPOTS[a].z - SPOTS[b].z) < runGap) add(b, `${SPOTS[a].name}が翼を広げると当たる`);
  const seat = out.length > 0; // 置き方がだめな枠があるうちは、それだけを知らせる
  // エレベーターから入れて、カタパルト(なければエレベーター)へ出られるか。ほかが空でも無理ならだめ、埋まると無理なら注意
  const near = (k, x, z) => Math.abs(SPOTS[k].x - x) < 9.3 && Math.abs(SPOTS[k].z - z) < 4.8, off = new Set(), goals = lv.cat ? [SPOTS.C] : LIFTS, goal = goals[0], LIFT = LIFTS[0];
  const wall = own => own === 'open' ? () => '' : (x, z) => keys.some(k => k !== own && !off.has(k) && near(k, x, z)) ? 1 : '';
  const go = (a, b, own) => !!find(a, b, wall(own), forward(a, b));
  const cut = (k, own) => !LIFTS.some(l => go(l, SPOTS[k], own)) || !goals.some(g => go(SPOTS[k], g, own)), shut = k => cut(k, k);
  let deep = [];
  if (!seat) for (const k of keys) {
    if (cut(k, 'open')) add(k, '機体が出入りできない');
    else if (!quick && shut(k)) deep.push(k);
  }
  // 通り道をふさいでいる枠を名指しする。閉じ込められた枠の道にかかる枠を、助かる数の多い順に空けてみて、要らなかったものは戻す
  const jam = !seat && !LIFTS.some(l => go(STOP, l)), all = deep, count = () => all.filter(k => !off.has(k) && shut(k));
  for (let n = 0; n < 5 && deep.length > 2; n++) {
    const hit = {}; for (const k of deep) for (const [a, b] of [[LIFT, SPOTS[k]], [SPOTS[k], goal]]) { const pts = samples(a, find(a, b, null) || []); for (const c of keys) if (c !== k && !off.has(c) && pts.some(q => near(c, q.x, q.z))) hit[c] = (hit[c] || 0) + 1; }
    let best = null, left = null;
    for (const c of Object.keys(hit).sort((a, b) => hit[b] - hit[a]).slice(0, 6)) { off.add(c); const l = count(); off.delete(c); if (!left || l.length < left.length) { best = c; left = l; } }
    if (!best) break;
    off.add(best); deep = left;
  }
  for (const c of [...off]) { off.delete(c); const l = count(); if (l.length > deep.length + 1) off.add(c); else deep = l; }
  const saved = all.filter(k => !off.has(k) && !deep.includes(k)).length;
  for (const k of off) out.push({ k, warn: true, choke: saved, why: '通り道をふさぐ' });
  for (const k of deep) out.push({ k, warn: true, why: 'まわりが埋まると出入りできない' });
  if (!seat) for (const l of LIFTS) if (l.edge) { // 載せる機体が台の前で向き直れるか
    for (const k of keys) if (Math.abs(SPOTS[k].x - l.x) < 9.3 && (SPOTS[k].z - l.stages[0].z) * l.s > -4.8) out.push({ k, warn: true, front: l.name, why: `${l.name}の前をふさぐ` });
  }
  if (!LIFTS.some(l => find(STOP, l, null))) out.push({ k: null, why: '着艦した機体が、どのエレベーターへも行けない' });
  if (jam) out.push({ k: null, warn: true, why: '甲板が埋まると、着艦した機体がエレベーターへ行けない' });
  if (!lv.cat && !AFT.length) out.push({ k: null, why: '発艦する枠がない。発艦列を1つは描く' });
  const room = crew(lv).length - inside(lv) + 1; // 1か所は動かすための空き
  if (keys.length < room) out.push({ k: null, why: `枠が足りない。あと${room - keys.length}か所` });
  return out;
}

// 台の位置がもたらす、知っておくとよいこと。checkPlan の後に使う
export function liftNotes(lv) {
  const out = [], A = ALERT.map(k => ({ ...SPOTS[k], role: 'alert' }));
  for (const l of LIFTS) {
    if (l.edge) { if (lv.angle && l.s < 0 && l.x < 0) out.push(`<b>${l.name}</b>は着艦する機体の通り道を横切るので、着艦の受け入れ中は載せ下ろしできません。`); continue; }
    if (!lv.angle && l.x < STOP.x + 11) out.push(`<b>${l.name}</b>は着艦した機体が走る所なので、使っている間は着艦できません。`);
    if (A.some(s => onLift(s, l))) out.push(`<b>${l.name}</b>が動いている間は、緊急発艦できません。`);
    if (lv.roads) continue;
    if (Math.abs(l.z - 4.5) < 7) out.push(`<b>${l.name}</b>が動いている間は、艦橋側の通路が止まります。`); else if (Math.abs(l.z + 13) < 7) out.push(`<b>${l.name}</b>が動いている間は、左舷の通路が止まります。`);
  }
  return out;
}

export class Sim {
  constructor(rng, lv = {}) {
    layout(lv); this.lv = lv; this.cap = inside(lv); this.liftTime = T.lift - 1.5 * (lv.lift || 0);
    this.catOn = false; this.catT = { C: 0, C2: 0 }; this.crew = { C: 0, C2: 0 }; // crew: 射出の係がどこまで出てきたか。0で通路、1で揃う
    // カタパルトを使うか、それぞれ次に撃てるまでの秒数
    this.t = 0; this.orders = new Orders(this, rng); this.accept = false; this.launching = false; this.launchWhy = ''; this.over = false; this.nextOp = 1;
    this.limit = 0; this.broken = {}; // limit: 試験用の打ち切り時刻 broken: 損傷した置き場所と直る時刻
    this.stats = { gun: 0, bomb: 0, landed: 0, lost: 0, waveoff: 0 };
    this.log = [];
    this.rack = ['gun', 'gun']; this.hoist = []; this.hoistT = []; // hoistT は揚げている弾の経過。hoist と同じ並び
    this.rackMax = RACK_MAX + 2 * (lv.rack || 0); this.shafts = 1 + (lv.hoist || 0); this.foldTime = lv.fold ? T.fold / 2 : T.fold; // 新型の制動装置なら止まってすぐ動けるので、前へどきながらたたむ
    this.strike = false; // 着艦機を格納庫へ下ろすか
    const lift = at => ({ y: 0, user: null, up: false, t: 0, at, dest: at.key, spot: at.pad, edge: at.edge }); // y: 0=甲板 1=格納庫 dest: 下ろすときの行き先 spot: 台の上
    this.lifts = LIFTS.map(lift);
    const air = crew(lv); this.planes = air.map((_, i) => ['L1', 'L2', 'I1', 'I2', 'F1'][i] || 'H').map(k => SPOTS[k] ? k : 'H').map((spot, i) => ({
      id: i + 1, rank: air[i], craft: craft(air[i]), state: spot === 'H' ? 'hangar' : 'deck', spot, x: SPOTS[spot].x, z: SPOTS[spot].z,
      fuel: i < 2 ? 100 : 35, load: i === 0 ? 'gun' : null, ops: [], t: 0, wing: 0, why: '', path: [], taxi: null, arrived: false, alert: false, scramble: false, order: null,
    }));
    const v = (id, kind, name, x, z) => ({ id, kind, name, x, z, home: { x, z }, state: 'idle', path: [], job: null, t: 0, carry: null, extra: null });
    const post = (k, i) => [POST_AT[k].x - i * (k === 'fuel' ? 8 : 9), POST_AT[k].z];
    const by = i => [MAG.x + 6 + i * 4, MAG.z > 0 ? Math.max(14, MAG.z) : MAG.z]; // 兵装班は弾の置き場のすぐ脇
    this.vehicles = [
      v('fuel1', 'fuel', '給油班1', ...post('fuel', 0)), v('fuel2', 'fuel', '給油班2', ...post('fuel', 1)),
      v('arm1', 'arm', '兵装班', ...by(0)),
      { ...v('hfuel', 'hfuel', '格納庫 給油班', 0, 60), below: true }, { ...v('harm', 'harm', '格納庫 兵装班', 0, 60), below: true },
      v('push1', 'push', '甲板員1班', ...post('push', 0)), v('push2', 'push', '甲板員2班', ...post('push', 1)),
      ...(lv.push ? [v('push3', 'push', '甲板員3班', ...post('push', 2))] : []), ...Array.from({ length: lv.tow || 0 }, (_, i) => ({ ...v('tow' + (i + 1), 'push', `牽引車${lv.tow > 1 ? i + 1 : ''}`, [66, 73][i], 14), tow: true })), ...(lv.arm ? [v('arm2', 'arm', '兵装班2', ...by(1))] : []), ...(lv.fuel ? [v('fuel3', 'fuel', '給油班3', ...post('fuel', 2))] : []),
    ];
    // 待機所を決めた班(lv.posts)から先に場所を取る
    const homes = [], set = v => lv.posts?.[v.id]; for (const v of this.vehicles.filter(v => !v.below).sort((a, b) => !!set(b) - !!set(a))) { const at = set(v) || v, h = berth(lv, at.x, at.z, homes); homes.push(h); v.x = h.x; v.z = h.z; v.home = h; }
    if (this.hangarCount() > this.cap) this.arrange([]); // 枠を減らした艦で、格納庫に入りきらない機体を甲板へ
  }
  say(m) { this.log.push({ t: this.t, m }); if (this.log.length > 40) this.log.shift(); }
  plane(id) { return this.planes.find(p => p.id === id); }

  // ---- 指示 ----
  // 甲板は発艦か着艦のどちらかにしか使えない
  setLaunching(on) { if (on && this.orders.phase === 'home') return; this.launching = on; if (on && !this.lv.angle) this.accept = false; else this.launchWhy = ''; }
  setAccept(on) { this.accept = on; if (on && !this.lv.angle) this.setLaunching(false); }
  liftOf(p) { return this.lifts.find(l => l.user === p); }
  // 格納庫から上げる時の台。使える台のうち行き先に近い方。どれも使えなければ、一番近い台とその理由
  liftFor(p, dest) {
    const why = l => l.user ? 'エレベーター待ち' : l.edge && this.occupant(l.spot) ? `${l.at.name}に${this.occupant(l.spot).id}番機` : l.edge && this.reserved(l.spot, p) ? 'エレベーター待ち' : this.planes.some(q => q.state === 'launch' && !q.cat && onLift(this.laneOf(q), l.at)) ? '発艦待ち' : this.inWay(l) && this.planes.some(q => LANDING.includes(q.state)) ? '着艦待ち'
      : this.planes.some(q => (this.isMoving(q) || q.arrived) && this.rest(q).some(o => this.overLift(l, o.x, o.z))) ? 'エレベーターの上を機体が通る' : '';
    const near = this.lifts.filter(l => role(dest) !== 'edge' || l.spot === dest).sort((a, b) => Math.abs(a.at.x - SPOTS[dest].x) - Math.abs(b.at.x - SPOTS[dest].x)), l = near.find(l => !why(l));
    return { l: l || near[0], why: l ? '' : why(near[0]) };
  }
  liftTo(dest) { return this.lifts.find(l => l.dest === dest); }
  padOf(p) { return this.lifts.find(l => l.spot === p.spot); } // 機体が載っている台
  // 着艦する機体が転がる所にある台。使っている間は降ろせない
  inWay(l) { return !this.lv.angle && !l.edge && l.at.x < STOP.x + 11; }
  // 端の台の前で、押し込まれるのを待っている機体なら、その台
  docking(p) { return p.arrived ? this.lifts.find(l => l.edge && [l.dest, l.spot].includes(p.ops[0]?.dest) && l.at.stages.some(q => Math.abs(q.x - p.x) < 0.3 && Math.abs(q.z - p.z) < 0.3)) : undefined; }
  // 台の前で止まっている、ほかの機体。行き先を変えて台を使わなくなった機体も含む
  before(l, p) { return this.planes.find(q => q !== p && q.arrived && l.edge && l.at.stages.some(s => Math.abs(s.x - q.x) < 0.3 && Math.abs(s.z - q.z) < 0.3)); }
  onLift(p) { const l = this.padOf(p); return !!l && (!l.edge || l.user === p); } // 台で上がってきて、これから降りる所。待機中は含めない
  // 舷側の台を、機体の置き場所として使えない理由
  edgeBusy(p, dest) { const l = this.lifts.find(l => l.spot === dest), q = this.before(l, p); return q ? `${q.id}番機が抜けるのを待つ` : (l.user && l.user !== p) || (l.y > 0 && l.user !== p) ? 'エレベーター待ち' : ''; }
  lower(p, dest) { const l = this.liftTo(dest); l.user = p; l.up = false; }
  release(p) { for (const l of this.lifts) if (l.user === p) l.user = null; }
  has(spot) { const s = SPOTS[spot]; return !!s && ready(s, this.lv); }
  setCat(on) { this.catOn = on && !!this.lv.cat && this.orders.phase !== 'home'; }
  usable(id) { const p = this.plane(id); return p && !this.over && !['lost', 'launch'].includes(p.state) ? p : null; }
  // 予約を全部終えた時点での場所(飛行中で予約なしなら null)
  plannedSpot(p) { const o = p.ops.findLast(o => o.kind === 'move'); return o ? o.dest : p.spot; }
  add(p, op) { op.id = this.nextOp++; op.state = 'wait'; p.ops.push(op); return op; }
  orderMove(id, dest) {
    const p = this.usable(id); if (!p || !this.has(dest) || this.plannedSpot(p) === dest || (p.spot === 'H' && below(dest) && !p.ops.some(o => o.kind === 'move'))) return;
    if (this.setup) { this.place(p, dest); return; }
    const last = p.ops.at(-1);
    if (last?.kind === 'move' && last.state === 'wait') p.ops.pop(); // 行き先の変更
    if (this.plannedSpot(p) === dest) return;
    const moves = p.ops.filter(o => o.kind === 'move');
    if (moves.length === 1 && moves[0].state !== 'wait' && this.redirect(p, moves[0], dest)) return;
    this.add(p, { kind: 'move', dest });
  }
  // 最初の予定表を選ぶまでは、機体をどこへでもすぐ置ける。先客がいれば入れ替える
  get setup() { return this.orders.phase === 'choose' && !this.orders.blocks; }
  place(p, dest) {
    if (below(dest)) dest = 'H';
    const q = dest === 'H' ? null : this.occupant(dest), put = (p, k) => Object.assign(p, { spot: k, state: k === 'H' ? 'hangar' : 'deck', x: SPOTS[k].x, z: SPOTS[k].z, alert: false });
    if (dest === 'H' && this.hangarCount() >= this.cap) { this.say('格納庫が満杯'); return; }
    if (q) put(q, p.spot); put(p, dest);
  }
  // 全機を整備済みにする。loads がなければ、1番機と艦橋脇は機銃弾、ほかは爆弾
  outfit(loads) { this.planes.forEach((p, i) => { p.fuel = 100; p.load = loads?.[i] || (i === 0 || p.rank === 'f' || ALERT.includes(p.spot) ? 'gun' : 'bomb'); }); }
  // 前回の並びを再現する。入りきらない機体は甲板の空きへ
  arrange(spots) {
    const used = new Set(); let inside = 0;
    const ok = k => k === 'H' ? inside < this.cap : SPOTS[k] && this.has(k) && !used.has(k);
    const plan = this.planes.map((p, i) => { const k = [spots[i] || 'H', 'H', ...FORE, ...MID, ...BOW, ...SIDE, ...ALERT, ...AFT].find(ok); if (k === 'H') inside++; else used.add(k); return k; });
    this.planes.forEach(p => { p.spot = null; p.state = 'deck'; }); this.planes.forEach((p, i) => this.place(p, plan[i]));
  }
  // その置き場所へ今すぐ向かえない理由
  destBlock(p, dest) {
    if (below(dest)) return this.strikeBlock(p, dest);
    const n = SPOTS[dest].name, q = this.occupant(dest);
    return this.isBroken(dest) ? `${n}は修理中` : q && q !== p ? `${n}が空くのを待つ` : this.reserved(dest, p) ? `${n}は別の機が使う` : role(dest) === 'edge' ? this.edgeBusy(p, dest) : '';
  }
  // 始まっている移動の行き先を変える。すぐ変えられなければ false (着いてから向かう)
  redirect(p, op, dest) {
    if (p.state === 'hangar' && below(dest)) { this.cancel(p.id, op.id); return true; }
    if (p.state === 'hangar' || p.state === 'lift') { op.dest = dest; return true; }
    if (op.state !== 'moving') { // 甲板員が向かっている所
      if (!this.canCancel(op)) return false;
      this.cancel(p.id, op.id); this.add(p, { kind: 'move', dest }); return true;
    }
    const d = SPOTS[dest], fwd = forward(p, d), v = this.vehicles.find(v => v.job?.op === op), no = b => { this.say(`${p.id}番機：${b}。着いてから向かう`); return false; };
    if (dest === op.dest) return true;
    const b = this.destBlock(p, dest); if (b) return no(b);
    if (fwd === !!p.taxi) {
      const b = this.depart(p, d, fwd); if (b) return no(b);
    } else { // 自走と人力の切り替え。その場で止まる
      if (this.planes.some(q => q !== p && (this.isMoving(q) || q.arrived))) return no('ほかの機体が動いている');
      p.taxi = null; if (v) this.free(v);
      p.arrived = true; p.path = []; op.state = 'wait'; p.ops.splice(p.ops.indexOf(op), 1); p.ops.unshift(op);
    }
    if (below(op.dest)) this.release(p);
    op.dest = dest; if (below(dest) && op.state === 'moving') this.lower(p, dest);
    return true;
  }
  // 甲板の前寄りにいる機体を、まとめて後部の空きへ。奥へ行く機体から先に動かす。待機中の機は残す
  respotList() { return this.planes.filter(p => p.state === 'deck' && !p.arrived && !p.alert && !p.scramble && role(this.plannedSpot(p)) !== 'run' && !fixed(this.plannedSpot(p))); }
  respot() {
    if (this.over) return;
    const list = this.respotList().sort((a, b) => a.x - b.x);
    const taken = this.planes.flatMap(p => [p.spot, this.plannedSpot(p)]);
    const free = AFT.filter(s => !taken.includes(s) && !this.isBroken(s)).slice(0, list.length).reverse();
    list.forEach((p, i) => { if (free[i]) this.orderMove(p.id, free[i]); });
    // 列に入りきらない機は後部脇へ
    const side = SIDE.filter(s => !taken.includes(s) && !this.isBroken(s)).reverse();
    list.slice(free.length).filter(p => role(this.plannedSpot(p)) !== 'side').forEach((p, i) => { if (side[i]) this.orderMove(p.id, side[i]); });
  }
  // 艦橋脇の機体を、後部の列を待たずに出す
  scrambleWhy(p) {
    if (p.state !== 'deck' || !ALERT.includes(p.spot)) return '艦橋脇にいない';
    if (p.ops.length) return '作業が残っている';
    return p.load !== 'gun' ? '機銃弾だけを積んだ機体が必要' : left(p) < MIN_FUEL ? '燃料が足りない' : '';
  }
  scrambleReady() { return ALERT.map(s => this.occupant(s)).filter(p => p && !this.scrambleWhy(p)); }
  scramble() {
    if (this.over || this.orders.phase === 'home') return;
    if (this.planes.some(p => p.scramble)) { for (const p of this.planes) p.scramble = false; return; }
    for (const p of this.scrambleReady()) p.scramble = true;
  }
  toggleAlert(id) { const p = this.plane(id); p.alert = !p.alert; }
  orderFuel(id, truck = null) {
    const p = this.usable(id); if (!p || (this.setup && p.fuel > 99)) return;
    const old = p.ops.find(o => o.kind === 'fuel');
    if (old) { if (old.state === 'wait') old.veh = truck; return; }
    this.add(p, { kind: 'fuel', veh: truck });
  }
  orderArm(id, load) {
    const p = this.usable(id); if (!p) return;
    if (this.setup) { p.load = load; return; } // 最初の予定表を選ぶまでは、待たずに積み替えられる
    if (left(p) < 99 && !p.ops.some(o => o.kind === 'fuel')) this.orderFuel(id); // 兵装を指示したら、足りない燃料も一緒に頼む。白の満タンほど残っていれば、そのまま出せる
    const old = p.ops.find(o => o.kind === 'arm');
    if (old) { if (old.load === load) return; this.cancel(id, old.id); }
    if (p.load === load && p.state !== 'air') { this.say(`${id}番機は${LOADS[load].name}を積んでいる`); return; } // 飛行中は、使った後の分として頼める
    this.add(p, { kind: 'arm', load });
    if (p.state === 'hangar') return; // 格納庫は弾薬庫から直接受け取る
    // 揚げてある分と揚げている分で足りなければ、弾薬庫へ注文
    const need = this.planes.filter(q => q.state !== 'hangar').flatMap(q => q.ops).filter(o => o.kind === 'arm' && o.load === load && !o.got).length;
    const have = [...this.rack, ...this.hoist, ...this.vehicles.map(v => v.extra)].filter(l => l === load).length;
    if (have < need) this.hoist.push(load);
  }
  orderHoist(load) { if (!this.over && this.rack.length + this.hoist.length < this.rackMax) this.hoist.push(load); }
  canCancel(op) { return !['moving', 'lift'].includes(op.state) && !this.planes.some(p => this.padOf(p)?.edge === false && p.ops[0] === op); }
  cancel(id, opId) {
    const p = this.plane(id), op = p?.ops.find(o => o.id === opId);
    if (!op || !this.canCancel(op)) return;
    const v = this.vehicles.find(v => v.job?.op === op);
    if (v) {
      if (v.carry && this.rack.length < this.rackMax) this.rack.push(v.carry);
      v.carry = null; this.free(v);
    }
    if (op.kind === 'move' && op.state !== 'wait') this.release(p);
    p.ops.splice(p.ops.indexOf(op), 1);
  }
  // 飛行中の機体が、あと何秒で上空に帰ってくるか。帰ってきていれば 0
  returnIn(p) {
    if (p.state !== 'air') return 0;
    const least = T.minMission - p.t, dry = f => (left(p) - f) / T.burn;
    if (p.recall) return p.order ? Math.max(0, p.fight - this.t) : 0;
    return Math.max(0, Math.min(dry(25), p.load === 'bomb' ? least : Math.max(least, dry(T.home))));
  }
  // 上空の機体を呼び戻す。攻撃に向かった機体は、終えれば自分で戻る
  canRecall(p) { return p.state === 'air' && p.load === 'gun'; }
  recall(id) { const p = this.plane(id); if (this.canRecall(p)) p.recall = !p.recall; }
  prioritize(id) { for (const p of this.planes) p.first = p.id === id && !p.first; }

  // ---- 甲板の空き判定 ----
  isBroken(spot) { return this.broken[spot] > this.t; }
  occupant(spot) { return this.planes.find(p => p.spot === spot); }
  reserved(spot, self) {
    if (this.lifts.some(l => l.user && l.user !== self && l.up && l.user.ops.find(o => o.kind === 'move')?.dest === spot)) return true;
    return this.planes.some(p => p.taxi?.dest === spot || (p !== self && this.docking(p)?.spot === spot && p.ops[0].dest === spot)) || this.vehicles.some(v => v.kind === 'push' && v.job && v.state !== 'standby' && v.job.p !== self && v.job.op.dest === spot);
  }
  hangarCount() { return this.planes.filter(p => p.state === 'hangar').length; }
  // 格納庫へ下ろせない理由
  strikeBlock(p, dest = 'H') {
    const l = this.liftTo(dest), q = this.occupant(l.spot); if ((l.user && l.user !== p) || l.y > 0) return 'エレベーター待ち';
    const f = p.spot !== l.spot && this.before(l, p); if (f) return `${f.id}番機が抜けるのを待つ`;
    if (l.edge && q && q !== p) return `${l.at.name}に${q.id}番機`;
    if (l.edge && this.reserved(l.spot, p)) return `${l.at.name}は別の機が使う`;
    if (this.inWay(l) && !p.arrived && this.planes.some(q => LANDING.includes(q.state))) return '着艦待ち';
    return this.hangarCount() + this.lifts.filter(l => l.user && l.user !== p && !l.up).length >= this.cap ? '格納庫が満杯' : '';
  }
  moving() {
    return [...this.vehicles.filter(v => v.state === 'moving').map(v => ({ p: v.job.p, dest: SPOTS[v.job.op.dest], self: false })),
      ...this.planes.filter(p => p.taxi).map(p => ({ p, dest: p.path.at(-1) || SPOTS[p.taxi.dest], self: true }))];
  }
  // 動いている機体が、これから通る所
  rest(p) { if (p.rest?.t !== this.t || p.rest.path !== p.path) p.rest = { t: this.t, path: p.path, pts: [{ x: p.x, z: p.z }, ...p.path] }; return p.rest.pts; }
  // 着艦する機体の翼が通る所。gap: 相手の幅に応じた余裕
  inStrip(x, z, gap = 8.6) { return this.lv.angle ? x < 15 && z < landZ(x) + gap : x < 0; }
  // エレベーターの穴にかかる所
  overLift(l, x, z) { return Math.abs(x - l.at.x) < 11 && Math.abs(z - l.at.z) < 7; }
  // next: 次の機を進入させてよいかの判定。前へ抜けている最中の機体は、じきに空くので数えない
  landingBlock(next = false) {
    if (this.lv.angle) { // 斜めの着艦帯だけ空いていればよい
      const on = this.planes.find(p => (p.arrived || (this.isMoving(p) && !(next && p.taxi))) && p.z < -16.5 && p.x < 15); if (on) return `${on.id}番機が抜けるのを待つ`;
      if (this.moving().some(m => !(next && m.self) && this.rest(m.p).some(q => this.inStrip(q.x, q.z)))) return '着艦帯の横を移動中';
      return this.vehicles.some(v => !v.below && this.inStrip(v.x, v.z, 6.8)) ? '人や車両が退避中' : '';
    }
    for (const s of Object.keys(SPOTS)) if (stopsLanding(s, this.lv) && this.occupant(s)) return `${SPOTS[s].name}に${this.occupant(s).id}番機`;
    const w = this.lifts.find(l => this.inWay(l) && (l.y > 0 || l.user || this.occupant(l.spot))); if (w) return `${w.at.name}を使用中`;
    const c = this.planes.find(p => p.arrived); if (c) return `${c.id}番機が抜けるのを待つ`;
    if (this.moving().some(m => !(next && m.self && m.dest.x > 0) && Math.min(m.p.x, m.dest.x) < 0)) return '機体を移動中';
    if (this.vehicles.some(v => v.z < 3.6 && v.x < 0)) return '人や車両が退避中';
    return '';
  }
  // 滑走する機体の翼が通る所にある枠か
  inRun(k, p) { return onRun(SPOTS[k], p); }
  launchBlock(p) {
    if (magHit({ ...p, role: 'run' })) return '弾の置き場が滑走の通り道にある';
    for (const s of Object.keys(SPOTS)) if (this.inRun(s, p) && this.occupant(s)) return `${SPOTS[s].name}に${this.occupant(s).id}番機`;
    if (this.liftBusy(p)) return 'エレベーター使用中';
    if (this.planes.some(q => this.lv.angle && !onStrip(p) ? q.arrived && this.nearRun(p, q.x, q.z) : LANDING.includes(q.state) || q.arrived)) return '着艦機あり';
    if (this.moving().some(m => this.rest(m.p).some(q => this.nearRun(p, q.x, q.z)))) return '機体を移動中';
    if (this.vehicles.some(v => this.inBend(p, v.x, v.z))) return RETREAT;
    return '';
  }
  // その道の上の台が動いているか、機体が載っているか
  liftBusy(p) { return this.lifts.some(l => onLift(p, l.at) && (l.y > 0 || (!l.edge && this.occupant(l.spot)) || (l.user && (l.up || l.user.state === 'lift')))); }
  // 滑走を始めた所から見た、その機体の道
  runFrom(p) { return p.phase === 'run' && p.state === 'launch' ? { x: p.x0, z: p.z0, role: 'run' } : p; }
  laneOf(p) { return { ...(p.phase === 'run' ? { x: p.x0, z: p.z0 } : { x: p.x, z: p.z }), role: p.roll ? 'run' : 'alert' }; } // 緊急発艦も含めた、飛び立つ機体の道
  // 動く機体が入ると、滑走する翼に近すぎる所
  nearRun(p, x, z) { return x > p.x - 12 && offRun(this.runFrom(p), x, z) < runGap + 0.3; }
  // 滑走する機体の翼が、人や車両に届く所
  inBend(p, x, z) { const s = this.runFrom(p); return x > p.x - 6 && inWing(s, x, z); }
  // 緊急発艦の翼が通る範囲
  inScramblePath(p, x, z) { const run = p.state === 'launch' && p.phase === 'run'; return x > p.x - 6 && inWing({ x: run ? p.x0 : p.x, z: run ? p.z0 : p.z, role: 'alert' }, x, z); }
  // 人が退けば飛び立てる機体がいる間、その滑走エリアを立ち入り禁止にする。中の人は出るだけで、新しくは入らない
  close(p, kind) { this.shut = { t: this.t, hit: kind === 'cat' ? (x, z) => z < (p.z > 0 ? 10 : 3.6) && x > p.x - 6 : kind === 'run' ? (x, z) => this.inBend(p, x, z) : (x, z) => this.inScramblePath(p, x, z) }; }
  closed(x, z) { return !!this.shut && this.t - this.shut.t < 0.12 && this.shut.hit(x, z); }
  // 立ち入り禁止の中で手を止めている人を、一番近い外へ出す。飛び立ったら元の所へ戻る
  leave(v) {
    if (v.below || v.path.length || !['idle', 'standby', 'fetch'].includes(v.state) || !this.closed(v.x, v.z)) return;
    let best = null, bd = Infinity;
    for (const dx of [0, -6, 6, -12, 12]) for (let dz = -24; dz <= 24; dz += 0.5) {
      const x = v.x + dx, z = v.z + dz, d = Math.hypot(dx, dz);
      if (d < bd && !this.shut.hit(x, z) && Math.abs(z) < deckHalf(this.lv, Math.sign(z) || 1, x, 1) - 1 && !this.planes.some(q => q.state === 'deck' && Math.abs(q.x - x) < 6 && Math.abs(q.z - z) < 3.6)) { bd = d; best = { x, z }; }
    }
    if (!best) return;
    v.path = [best, v.state === 'idle' ? { ...v.home } : { x: v.x, z: v.z }]; if (v.state === 'idle') v.state = 'home';
  }
  // 緊急発艦は右舷寄りを抜けるので、前部の機体・エレベーター・着艦とは両立する
  scrambleBlock(p) {
    if (magHit({ x: p.x, z: p.z, role: 'alert' })) return '弾の置き場が通り道にある';
    if (this.planes.some(q => q.state === 'launch' && q.cat)) return 'カタパルト射出中';
    if (this.planes.some(q => q !== p && q.state === 'launch' && q.x < 60)) return '前の機が離れるのを待つ';
    for (const k of Object.keys(SPOTS)) if (this.inRun(k, p) && this.occupant(k)) return `${SPOTS[k].name}に${this.occupant(k).id}番機`;
    if (this.liftBusy({ x: p.x, z: p.z, role: 'alert' })) return 'エレベーター使用中'; // 台の穴の上は走れない
    if (this.moving().some(m => this.rest(m.p).some(q => q.x > p.x - 12 && q.z > -4.2))) return '前を機体が移動中';
    if (this.planes.some(q => q.arrived && q.z > -4.5 && q.x > p.x - 12)) return '前に機体が止まっている';
    if (this.vehicles.some(v => this.inScramblePath(p, v.x, v.z))) return CROSSING;
    return '';
  }
  // 今、その発着艦(zones の id)を止めている機体・人車・据えた物。landingBlock, scrambleBlock, launchBlock のうち、場所をふさいでいるものと同じ条件
  inTheWay(id) {
    const line = AFT.map(k => this.occupant(k)).filter(q => q), A0 = ALERT.map(k => this.occupant(k)).filter(q => q), p = id === 'alert' ? A0.find(q => q.scramble) || A0[0] : id === 'run' ? line[0] : null; if (id !== 'land' && !p) return [];
    const A = this.lv.angle, me = p && { x: p.x, z: p.z, role: id }, zone = zones(this.lv).find(o => o.id === id); if (!zone) return [];
    const path = f => this.moving().filter(m => m.p !== p && f(m)).map(m => m.p), stopped = f => this.planes.filter(q => q.arrived && f(q)), cars = f => this.vehicles.filter(v => !v.below && f(v));
    const parked = zone.hits.filter(h => h.mag ? !me || magHit(me) : h.k ? this.occupant(h.k) && (!me || onRun(SPOTS[h.k], me)) : this.lifts.some(l => l.at === h.lift && (l.y > 0 || (!l.edge && this.occupant(l.spot)) || l.user && (id === 'land' ? !A : l.up || l.user.state === 'lift')) && (!me || onLift(me, h.lift)) && !(A && !me)));
    if (id === 'land') return [...parked, ...stopped(q => !A || (q.z < -16.5 && q.x < 15)), ...path(m => A ? (m.p.z < -16.5 && m.p.x < 15) || this.rest(m.p).some(q => this.inStrip(q.x, q.z)) : Math.min(m.p.x, m.dest.x) < 0), ...cars(v => A ? this.inStrip(v.x, v.z, 6.8) : v.z < 3.6 && v.x < 0)];
    if (id === 'alert') return [...parked, ...ALERT.map(k => this.occupant(k)).filter(q => q && q !== p && onRun(SPOTS[q.spot], me)), ...stopped(q => q.z > -4.5 && q.x > p.x - 12), ...path(m => this.rest(m.p).some(q => q.x > p.x - 12 && q.z > -4.2)), ...cars(v => this.inScramblePath(p, v.x, v.z))];
    return [...parked, ...stopped(q => !A || onStrip(p) || this.nearRun(p, q.x, q.z)), ...path(m => this.rest(m.p).some(q => this.nearRun(p, q.x, q.z))), ...cars(v => this.inBend(p, v.x, v.z))];
  }
  // カタパルトは艦首だけを使うので、着艦の最中でも撃てる
  // 艦首へ向かう機体は、そこまで押さえていなければよい。射出中は手前で待たせる(grant)
  catBlock(p) {
    if (this.catT[p.spot] > 0) return `次の射出まで${Math.ceil(this.catT[p.spot])}秒`;
    if (this.planes.some(q => q.arrived && q.x > 80)) return '着艦機あり';
    if (this.planes.some(q => q !== p && q.state === 'launch')) return '前の機が離れるのを待つ';
    if (this.moving().some(m => this.kept(m.p).some(q => q.x > BOW_X))) return '機体を移動中';
    if (this.vehicles.some(v => v.z < (p.z > 0 ? 10 : 3.6) && v.x > p.x - 6)) return RETREAT;
    return '';
  }
  unready(p) { return p.ops.length ? '作業が残っている' : left(p) < MIN_FUEL ? '燃料が足りない' : !p.load ? '兵装がない' : p.load === 'bomb' ? this.orders.hold() : ''; }
  // カタパルトに載っている機体を撃ち出す。載せるのは移動の指示で、自動では呼ばない
  stepCatapult(dt) {
    for (const k of CATS) {
      this.catT[k] = Math.max(0, this.catT[k] - dt); this.crew[k] = Math.max(0, Math.min(1, this.crew[k] + (this.catUser(k) ? dt : -dt) / MUSTER));
      if (this.catOn && this.has(k)) this.workCat(k);
    }
  }
  // そのカタパルトを使う機体。撃ち出し中、載っている、これから載る、の順に探す。係はこれを見て出てくる
  catUser(k) {
    const z = SPOTS[k]?.z, P = this.planes;
    return P.find(p => p.state === 'launch' && p.cat && Math.abs(p.z - z) < 1) || P.find(p => p.state === 'deck' && p.spot === k) || P.find(p => p.state === 'deck' && this.plannedSpot(p) === k);
  }
  workCat(k) {
    const p = this.occupant(k);
    if (p?.state !== 'deck') return;
    const b = this.unready(p) || (k !== 'C2' && this.planes.some(q => q.scramble) ? '緊急発艦が先' : this.catBlock(p)); if (b) { p.why = `射出待ち：${b}`; return; }
    Object.assign(p, { state: 'launch', phase: 'spread', t: 0, curve: false, roll: false, cat: true, alert: false, prep: 0, stage: '' });
  }
  // その機体にとって、通れない所とその理由。ひとつの道選びの間だけ使う
  // strict: 後ろについて行かず、残りの通り道を丸ごと避ける相手
  // near: 動いている機体を、押さえている所だけ避ける(1)か、まったく避けない(2)。その時は grant が安全を確かめる
  blocker(p, dest, self, strict, near = 0) {
    const list = [], inside = (q, x, z, a, b) => Math.abs(q.x - x) < a && Math.abs(q.z - z) < b, dist = (q, x, z) => Math.hypot(q.x - x, q.z - z);
    // すでに近すぎる相手からは、離れる向きなら動いてよい
    const thing = (q, a, b, why) => { const close = inside(q, p.x, p.z, a, b), d = dist(q, p.x, p.z); list.push((x, z) => inside(q, x, z, a, b) && !(close && dist(q, x, z) >= d - 0.01) ? why : ''); };
    const s = Math.sign(dest.x - p.x), landing = this.planes.some(q => q !== p && ['approach', 'rollout', 'fold'].includes(q.state)), waiting = this.accept && !p.arrived && this.planes.some(q => q.state === 'hold');
    for (const q of this.planes) {
      if (q === p) continue;
      if (q.state === 'launch') { const x0 = q.x - 12; list.push((x, z) => x > x0 && (q.roll ? this.nearRun(q, x, z) : !q.curve || z > -4.2) ? '発艦待ち' : ''); if (q.spot) thing(q, 9.3, 4.8, '発艦待ち'); }
      else if (q.arrived) thing(q, 12, 5.9, `${q.id}番機が抜けるのを待つ`);
      else if (q.state === 'deck' && q.spot) thing(q, 9.3, 4.8, `${q.id}番機がいて通れない`);
    }
    for (const m of this.moving()) {
      if (m.p === p) continue;
      const why = `${m.p.id}番機が通るのを待つ`;
      if (near) { if (near === 1) { const pts = this.kept(m.p); list.push((x, z) => pts.some(q => inside(q, x, z, 12, 5.9)) ? why : ''); } continue; }
      // 同じ向きに同じ速さで先を行く機体には、間を空けて続いてよい。止まる所だけ避ける
      if (!strict?.has(m.p) && m.self === self && Math.sign(m.dest.x - m.p.x) === s && s * (m.p.x - p.x) >= 16) { thing(m.dest, 11, 5.5, why); continue; }
      const pts = this.rest(m.p); list.push((x, z) => pts.some(q => inside(q, x, z, 12, 5.9)) ? why : ''); // 走行中に止まる幅(blockedAhead の 11, 5.5)より広く取る。同じ幅だと、出発した後に向かい合って止まる
    }
    if (landing || (waiting && this.lv.angle)) list.push((x, z) => this.inStrip(x, z) ? '着艦待ち' : '');
    // 台を別の機が予約していても、甲板の高さにあるうちは、上で止まっている機体は抜けてよい
    for (const l of this.lifts) if (l.y > 0 || (l.user && l.user !== p && !(p.arrived && this.overLift(l, p.x, p.z)))) list.push((x, z) => this.overLift(l, x, z) ? 'エレベーター待ち' : '');
    for (const v of this.vehicles) if (!v.below && v.job && v.job.p !== p && !v.path.length && ['work', 'hook', 'standby', 'pinned'].includes(v.state)) thing(v, 5.4, 2.95, '人や車両を待つ');
    return (x, z) => { for (const f of list) { const w = f(x, z); if (w) return w; } return ''; };
  }
  // その道で行くと、先に出た機体の通り道に割り込むか。前の機体はいつ足止めされるかわからないので、時間ではなく道の形で見る
  // 真後ろから同じ道に入って、ついて行く間は構わない（前が詰まれば止まる）。別の道から先回りするのは不可
  cutsIn(p, path, self) {
    const mine = samples(p, path);
    return this.moving().find(m => {
      if (m.p === p || m.self !== self) return false;
      const his = this.rest(m.p); let state = 0, left = 0; // state 0: まだ後ろ 1: 同じ道 2: 途中で分かれた left: 分かれた所
      return mine.some(a => {
        const near = his.map((b, j) => Math.abs(a.x - b.x) < 11 && Math.abs(a.z - b.z) < 5.5 ? j : -1).filter(j => j >= 0), off = b => Math.hypot(a.x - b.x, a.z - b.z);
        if (!state && off(his[0]) < 3) state = 1;
        if (!state) return near.some(j => j > 16);
        if (state === 1) { const j = near.find(j => j >= left - 2 && off(his[j]) < 1.5); if (j >= 0) { left = j; return false; } state = 2; }
        return near.some(j => j > left + 14);
      });
    })?.p;
  }
  // その道を今から行くと、動いている機体に近づきすぎる見込みか。r: 1mごとの点 speed: 自分の速さ
  // 相手が前後1秒ずれても離れていれば、道が重なっていてもぶつからない。止められている機体は先が読めないので、残りの道を全部避ける
  // 見込みが外れても、押さえた所の端(grant)と前の機体(blockedAhead)で止まれる
  meets(p, r, speed) {
    const near = (a, b) => Math.abs(a.x - b.x) < 12 && Math.abs(a.z - b.z) < 5.9, times = (pts, v) => { let s = 0; return pts.map((q, i) => (s += i ? Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z) / v : 0)); };
    const mine = times(r, speed), end = r.length - 1;
    return this.moving().some(m => {
      if (m.p === p) return false;
      const his = this.rest(m.p), last = his.length - 1, car = this.vehicles.find(v => v.state === 'moving' && v.job.p === m.p), at = times(his, m.self ? T.taxi : car?.tow ? T.tow : T.push), d0 = Math.hypot(his[0].x - p.x, his[0].z - p.z);
      return r.some((a, i) => his.some((b, j) => near(a, b)
        && (m.p.braked || (at[j] <= (i === end ? Infinity : mine[i] + 1) && (j === last ? Infinity : at[j]) >= mine[i] - 1)) // 着いた後は、どちらもそこに居続ける
        && !(j === 0 && near(r[0], b) && Math.hypot(a.x - b.x, a.z - b.z) >= d0 - 0.01))); // もともと近くにいる相手から離れていく間はよい
    });
  }
  // 動いている機体が、今押さえている所。keep: 道の残りのうち、まだ押さえていない長さ(m)
  kept(p) { const r = this.rest(p); return r.slice(0, Math.max(1, r.length - (p.keep || 0))); }
  // 道 r の先頭から、端の keep m を残した所までを押さえてよいか。だめなら相手を返す
  // どの機体も押さえた所の端で止まれるので、そこから順番に全機が行き先へ着ける並びが残る時だけ進ませる。正面から向き合って動けなくなるのを防ぐ
  grant(p, r, keep) {
    const clear = (pts, q) => { const near = o => Math.abs(q.x - o.x) < 12 && Math.abs(q.z - o.z) < 5.9, far = o => Math.hypot(q.x - o.x, q.z - o.z), close = near(pts[0]), d = far(pts[0]); return pts.every(o => !near(o) || (close && far(o) >= d - 0.01)); };
    const mine = r.slice(0, r.length - keep), others = this.moving().map(m => m.p).filter(q => q !== p);
    const by = others.find(q => this.kept(q).some(o => !clear(mine, o))) || this.planes.find(q => q !== p && q.arrived && !clear(mine, q)); if (by) return by;
    const shot = mine.some(q => q.x > BOW_X) && this.planes.find(q => q !== p && q.state === 'launch' && q.cat && !q.held); if (shot) return shot; // カタパルトが撃ち出すまで、艦首の手前で待つ
    const all = [{ p, go: r.slice(mine.length - 1) }, ...others.map(q => ({ p: q, go: this.rest(q).slice(this.kept(q).length - 1) }))];
    const held = all.map(a => all.map(b => a === b || clear(a.go, b.go[0]))), there = all.map(a => all.map(b => a === b || clear(a.go, b.go.at(-1)))), full = (1 << all.length) - 1, dead = new Set();
    const order = done => done === full || (!dead.has(done) && (all.some((a, i) => !(done >> i & 1) && all.every((b, j) => (done >> j & 1 ? there : held)[i][j]) && order(done | 1 << i)) || (dead.add(done), false)));
    return order(0) ? null : all.find((b, j) => j && !held[0][j])?.p || others.find((q, j) => !held[j + 1][0]) || others[0];
  }
  // 押さえた所の端に近づいたら、その先を押さえる。端まで来ても取れなければ理由を返す
  extend(p) {
    if (!p.keep) return '';
    const r = this.rest(p), left = r.length - 1 - p.keep; if (left > 8) return ''; // 道は1mごとの点
    if (!(this.t - p.asked < 0.2)) { p.asked = this.t; for (const n of [AHEAD, AHEAD / 2]) { const keep = Math.max(0, r.length - 1 - n); if (keep >= p.keep) continue; p.stopBy = this.grant(p, r, keep); if (!p.stopBy) { p.keep = keep; return ''; } } }
    return left <= 0 ? `${p.stopBy ? p.stopBy.id + '番機' : 'ほかの機体'}が通るのを待つ` : '';
  }
  // デバッグ表示用。網の各線・各ノードの今の状態。id を渡すと、その機体から見た状態
  // free: 空き route: 動いている機体が押さえている busy: 機体や人がいる shut: 発着艦やエレベーターで閉鎖
  netState(id) {
    const p = id && this.plane(id), me = p && p.state === 'deck' ? p : { x: -999, z: -999 }, block = this.blocker(me, { x: 999, z: 0 }, null, null, 1), { nodes, links } = graph();
    const kind = w => !w ? 'free' : w.endsWith('通るのを待つ') ? 'route' : ['着艦待ち', '発艦待ち', 'エレベーター待ち'].includes(w) ? 'shut' : 'busy';
    const own = this.isMoving(me) ? this.rest(me) : []; // 選んだ機体が自分で通る所
    const see = pts => { if (own.length && pts.every(q => own.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 1.2))) return 'route'; const k = pts.map(q => kind(block(q.x, q.z))); return ['shut', 'busy', 'route'].find(x => k.includes(x)) || 'free'; };
    return { links: links.map(([a, b]) => see(samples(a, [b]))), nodes: nodes.map(n => see([n])) };
  }
  // 空いている道を選んで動き出す。動けなければ理由を返す
  depart(p, dest, self) {
    const old = p.tried; if (old && old.dest === dest && old.x === p.x && this.t - old.t < 0.4) return old.why; // 待っている間、毎回は探し直さない
    const strict = new Set(), pad = self && edgeOf(dest); let block, path, cut, keep;
    const route = block => pad ? pad.stages.filter(q => !this.planes.some(o => o !== p && o.state === 'deck' && o.spot && o.spot !== pad.pad && Math.abs(o.x - q.x) < 9.3 && (o.z - q.z) * pad.s > -4.8)).map(q => find(p, q, (x, z) => Math.abs(x - q.x) < 0.3 && (q.z - z) * pad.s > 0.3 ? '向き直れない' : block(x, z), true)).find(q => q) || null : find(p, dest, block, self);
    const take = q => { if (!q) return null; const r = samples(p, q); keep = Math.max(0, r.length - 1 - AHEAD); return this.grant(p, r, keep) ? null : q; };
    do { block = this.blocker(p, dest, self, strict); path = route(block); cut = path && this.cutsIn(p, path, self); if (cut && strict.has(cut)) path = null; else if (cut) strict.add(cut); } while (path && cut);
    // 遠回りになるなら、動いている機体を気にしない一番短い道も見る。ぶつかる見込みがなければ、そちらで行く
    const long = q => samples(p, q).length, car = self ? null : this.vehicles.find(v => v.job?.p === p && v.kind === 'push'), direct = this.moving().some(m => m.p !== p) ? route(this.blocker(p, dest, self, null, 2)) : null;
    const quick = direct && (!path || long(direct) < long(path) - 1) && !this.meets(p, samples(p, direct), self ? T.taxi : car?.tow ? T.tow : T.push) ? take(direct) : null;
    path = quick || take(path) || take(route(this.blocker(p, dest, self, null, 1))) || take(route(this.blocker(p, dest, self, null, 2))); // 動いている機体と道が重なっても、譲り合えるなら出る
    if (!path) {
      const why = samples(p, routePoints(p, dest)).map(q => block(q.x, q.z)).find(w => w) || '通り道が空くのを待つ';
      p.tried = { dest, x: p.x, t: this.t, why }; return why;
    }
    p.path = samples(p, path).slice(1); p.keep = keep; p.rest = null; p.asked = -1; p.spot = null; p.arrived = false; p.tried = null; return '';
  }

  // ---- 進行 ----
  step(dt) {
    if (this.over || this.orders.phase === 'choose') return; // 予定表を選ぶまで止まる
    this.t += dt;
    if (this.limit && this.t >= this.limit) { this.t = this.limit; this.over = true; return; }
    // 揚弾機の数だけ同時に揚げる。置き場の空きを超えては揚げない
    for (let i = Math.min(this.shafts, this.hoist.length, this.rackMax - this.rack.length) - 1; i >= 0; i--) {
      this.hoistT[i] = (this.hoistT[i] || 0) + dt;
      if (this.hoistT[i] >= LOADS[this.hoist[i]].hoist) { this.rack.push(this.hoist[i]); this.hoist.splice(i, 1); this.hoistT.splice(i, 1); }
    }
    this.dispatch(); for (const l of this.lifts) this.stepLift(l, dt);
    for (const v of this.vehicles) { this.leave(v); this.stepVehicle(v, dt); }
    for (const p of this.planes) this.stepPlane(p, dt);
    this.startScramble();
    if (this.launching) this.startLaunch();
    this.stepCatapult(dt);
    this.startApproach();
    this.orders.step();
  }
  // この作業に今すぐ取りかかれるか（前の作業が残っていれば不可。給油と兵装は並行できる）
  ready(p, op) {
    if (!['deck', 'hangar'].includes(p.state) || op.state !== 'wait') return false;
    if (op.yield) { const at = this.side(p, 'push'); if (this.isMoving(op.yield) && this.rest(op.yield).some(q => Math.abs(q.x - at.x) < 7 && Math.abs(q.z - at.z) < 4)) { p.why = `${op.yield.id}番機が通るのを待つ`; return false; } op.yield = null; } // 道を譲った相手が通り過ぎるまで、取り付き直さない
    if (p.arrived) return op === p.ops[0] && op.kind === 'move' && !forward(p, SPOTS[op.dest]) && !this.walled(p, op.dest); // 途中で止まった機体は、人力で押す移動だけ
    for (const o of p.ops) { if (o === op) break; if (o.kind === 'move' || op.kind === 'move') return false; }
    return true;
  }
  // 給油と兵装が終わるまでの見込み秒数(両方は並行して進む)
  eta(p, ops) {
    return Math.max(0, ...ops.map(o => {
      const v = this.vehicles.find(v => v.job?.op === o), run = v ? v.path.reduce((s, q, i) => s + Math.hypot(q.x - (i ? v.path[i - 1].x : v.x), q.z - (i ? v.path[i - 1].z : v.z)), 0) / T.walk : 12;
      if (o.kind === 'fuel') return run + (100 - p.fuel) / T.pump;
      return LOADS[o.load].fit - (v?.state === 'work' ? v.t : 0) + run + (o.got ? 0 : 6 + (this.rack.includes(o.load) ? 0 : LOADS[o.load].hoist));
    }));
  }
  // 甲板員の先回り。次に押す機体のそばへ、整備が早く終わる順に向かわせる
  standby() {
    const crews = this.vehicles.filter(v => v.kind === 'push' && (!v.job || v.state === 'standby')), wants = [];
    for (const l of this.lifts) {
      const u = l.up ? l.user : null, uo = u?.ops[0];
      if (uo?.kind === 'move' && uo.dest !== l.spot && !forward(l.at, SPOTS[uo.dest]) && !this.vehicles.some(v => v.job?.p === u && v.state !== 'standby')) wants.push({ p: u, op: uo, eta: -1, at: this.waitBy(l) }); // 上がってくる台の前。舷側は、通路をふさがないよう右舷側で待つ
    }
    for (const p of this.planes) {
      const i = p.ops.findIndex(o => o.kind === 'move'), op = p.ops[i];
      if (['approach', 'rollout', 'fold'].includes(p.state) && op && !forward(STOP, SPOTS[op.dest])) { wants.push({ p, op, eta: { approach: 20, rollout: 8, fold: 5 }[p.state] - p.t, at: { x: STOP.x + 5, z: 5.5 } }); continue; }
      if (op && (p.taxi === op || (this.docking(p) && op.state === 'wait')) && edgeOf(SPOTS[op.dest])) { wants.push({ p, op, eta: -1, at: this.waitBy(this.lifts.find(l => l.at === edgeOf(SPOTS[op.dest]))) }); continue; } // 台の前へ自走中。押し込む人を呼んでおく
      if (p.state !== 'deck' || !p.spot || this.onLift(p) || p.scramble || !op || op.state !== 'wait' || forward(p, SPOTS[op.dest])) continue;
      const has = crews.some(v => v.job?.p === p);
      wants.push({ p, op, eta: this.eta(p, p.ops.slice(0, i)) - (has ? 4 : 0), at: this.side(p, 'push') }); // 僅差で行き先を変えない
    }
    // 動いている機体の通り道には立たない。待っていた人も、通り過ぎるまで離れる
    for (let i = wants.length - 1; i >= 0; i--) { const { p, at } = wants[i]; if (this.moving().some(m => m.p !== p && this.rest(m.p).some(q => Math.abs(q.x - at.x) < 7 && Math.abs(q.z - at.z) < 4))) wants.splice(i, 1); }
    wants.sort((a, b) => a.eta - b.eta || a.op.id - b.op.id); wants.length = Math.min(wants.length, crews.length);
    for (const v of crews) if (v.job && !wants.some(w => w.p === v.job.p)) this.free(v);
    for (const w of wants) {
      let v = crews.find(v => v.job?.p === w.p);
      if (!v) {
        v = crews.filter(v => !v.job).sort((a, b) => this.haul(a, w.p, w.op) - this.haul(b, w.p, w.op))[0];
        v.state = 'standby'; this.go(v, w.at);
      }
      v.job = { p: w.p, op: w.op }; v.eta = w.eta; // 途中で行き先が変わることがある
    }
  }
  // 台のそばで待つ所。端の台は、出入り口をふさがないよう右舷寄りで待つ
  waitBy(l) { return l.edge ? { x: l.at.x + 12, z: l.at.s > 0 ? 12.5 : 14 } : { x: l.at.x + 9.5, z: l.at.z }; }
  dispatch() {
    this.standby();
    const jobs = [];
    for (const p of this.planes) { p.why = ''; for (const op of p.ops) if (this.ready(p, op)) jobs.push({ p, op }); }
    jobs.sort((a, b) => this.onLift(b.p) - this.onLift(a.p) || a.op.id - b.op.id); // 台をふさいでいる機が先
    for (const j of jobs) {
      const { p, op } = j; let kind = op.kind;
      if (kind === 'move') {
        const d = SPOTS[op.dest], down = below(op.dest), who = !down && this.occupant(op.dest);
        const on = this.padOf(p); if (down && on) {
          const b = on.edge && this.strikeBlock(p, on.dest); if (b) { p.why = b; continue; }
          op.dest = on.dest; this.lower(p, op.dest); this.arrive(p, op); continue;
        }
        if (down) { const b = this.strikeBlock(p, op.dest); if (b) { p.why = b; continue; } }
        if (this.isBroken(op.dest)) { p.why = `${d.name}は修理中`; continue; }
        if (who) { p.why = `${d.name}が空くのを待つ`; continue; }
        if (!down && this.reserved(op.dest, p)) { p.why = `${d.name}は別の機が使う`; continue; }
        if (role(op.dest) === 'edge' && p.state !== 'hangar' && this.edgeBusy(p, op.dest)) { p.why = this.edgeBusy(p, op.dest); continue; }
        if (this.accept && !this.lv.angle && !p.arrived && role(op.dest) === 'run' && this.planes.some(q => ['hold', 'approach'].includes(q.state))) { p.why = '着艦受け入れ中は動かさない'; continue; }
        if (p.state === 'hangar') { // 台を呼ぶ
          const { l, why } = this.liftFor(p, op.dest); if (why) { p.why = why; continue; }
          l.user = p; l.up = true; l.t = 0; op.state = 'going'; continue;
        }
        if (forward(p, d)) { this.startTaxi(p, op); continue; }
        kind = 'push';
      } else if (p.state === 'hangar') kind = 'h' + kind;
      if (op.kind === 'fuel' && p.fuel >= 99.9) { p.ops.splice(p.ops.indexOf(op), 1); continue; }
      if (p.state !== 'hangar') { const at = this.side(p, kind); if (this.closed(at.x, at.z)) { p.why = '発艦待ち'; continue; } } // 滑走エリアの中の仕事は、飛び立ってから
      let c = this.vehicles.find(v => v.state === 'standby' && v.job.op === op) || this.vehicles.filter(v => v.kind === kind && !v.job && (v.below || !op.veh || op.veh === v.id))
        .sort((a, b) => kind === 'push' ? this.haul(a, p, op) - this.haul(b, p, op) : Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
        || (kind === 'push' && this.vehicles.filter(v => v.state === 'standby' && v.eta > 0).sort((a, b) => b.eta - a.eta)[0]); // 手が空いていなければ、一番後の先回りを回す
      if (!c && kind === 'push' && p.arrived) { // 道の途中で止まっている機体が先。まだ動いていない機体から回してもらう
        c = this.vehicles.find(v => v.kind === 'push' && ['going', 'hook', 'standby'].includes(v.state) && !v.job.p.arrived && !this.onLift(v.job.p));
        if (c && c.state !== 'standby') { c.job.op.state = 'wait'; this.release(c.job.p); }
      }
      if (!c) { p.why = p.why || { fuel: '給油班待ち', arm: '兵装班待ち', hfuel: '格納庫の給油班待ち', harm: '格納庫の兵装班待ち', push: '甲板員待ち' }[kind]; continue; }
      c.job = j; op.state = 'going';
      if (kind === 'push' && below(op.dest)) this.lower(p, op.dest);
      if (c.below) { c.state = op.state = 'work'; c.t = 0; }
      else if (kind === 'arm' && c.extra === op.load) { // 台車に残っている分をそのまま使う
        c.carry = c.extra; c.extra = null; op.got = true; c.state = 'going'; this.go(c, this.side(p, kind));
      } else if (kind === 'arm') { c.state = 'fetch'; this.go(c, MAG.stand[c.id === 'arm2' ? 1 : 0]); }
      else { c.state = 'going'; this.go(c, this.side(p, kind)); }
    }
  }
  // その班が駆けつけて押し終えるまでの見込み秒数
  haul(v, p, op) { return Math.abs(v.x - p.x) / (v.tow ? T.drive : T.walk) + Math.abs(p.x - SPOTS[op.dest].x) / (v.tow ? T.tow : T.push); }
  side(p, kind) {
    if (kind === 'push') { const l = this.padOf(p) || this.docking(p); return l?.edge ? { x: p.x, z: p.z - l.at.s * 5 } : { x: p.x + 5, z: p.z }; }
    // 機体の端に寄りすぎると、隣を通る機体の邪魔になる
    const dx = kind === 'fuel' ? -3 : 3, dz = p.z > 0 ? -4 : p.z === DECK.line ? 3.9 : 4.5, home = { x: p.x + dx, z: p.z + dz };
    // そこが滑走エリアにかかるなら、機体の反対側か、尾部か機首の脇で作業する。機体そのものがふさいでいる道は気にしない
    const fly = Object.keys(SPOTS).filter(k => ['run', 'alert'].includes(role(k)) && k !== p.spot).map(k => SPOTS[k]).filter(s => !onRun(p, s)), hit = q => fly.some(s => q.x > s.x - 6 && inWing(s, q.x, q.z));
    if (!hit(home)) return home;
    const near = (o, q, a, b) => Math.abs(o.x - q.x) < a && Math.abs(o.z - q.z) < b, ok = q => !hit(q) && Math.abs(q.z) < deckHalf(this.lv, Math.sign(q.z) || 1, q.x, 1) - 1 && !near(MAG, q, MAG.w / 2 + 1, MAG.d / 2 + 1) && !LIFTS.some(l => near(l, q, 7.5, 6)) && !Object.entries(SPOTS).some(([k, s]) => k !== p.spot && !fixed(k) && near(s, q, 5, 3));
    return [[dx, -dz], [2 * dx, -dz / 2], [2 * dx, 0], [-2 * dx, 0]].map(([a, b]) => ({ x: p.x + a, z: p.z + b })).find(ok) || home;
  }
  go(v, to) {
    const D = MAG.d / 2 + 1.4, W = MAG.w / 2 + 1.4; v.path = [];
    // 縦に進む時、弾の置き場があれば脇を回る
    const side = (x, a, b) => Math.abs(MAG.x - x) < W && (MAG.z - a) * (MAG.z - b) < 0 ? MAG.x + (x < MAG.x ? -W : W) : null;
    const down = (x, a, b) => { const s = side(x, a, b); if (s !== null) v.path.push({ x: s, z: a }, { x: s, z: b }); v.path.push({ x, z: b }); };
    const along = (x0, x1, lane) => { const d = Math.sign(x1 - x0); // 通り道にかかる中央の台と弾の置き場は、よけて回る
      const stuff = [...this.lifts.filter(l => !l.edge && Math.abs(l.at.z - lane) < 7).map(l => ({ x: l.at.x, z: l.at.z - 7.2, r: 8 })), ...(Math.abs(MAG.z - lane) < D ? [{ x: MAG.x, z: MAG.z - D - 0.4, r: W }] : [])];
      for (const { x, z, r } of stuff.filter(a => (a.x - x0) * d > 0 && (x1 - a.x) * d > 0).sort((a, b) => d * (a.x - b.x))) v.path.push({ x: x - d * (r + 1), z: lane }, { x: x - d * r, z }, { x: x + d * r, z }, { x: x + d * (r + 1), z: lane });
      v.path.push({ x: x1, z: lane });
    };
    if (Math.abs(v.x - to.x) <= 8) { down(to.x, v.z, to.z); return; }
    // ふだんは艦橋側の列を歩く。左舷前部との行き来だけは左舷側の列を歩き、緊急発艦の道はまっすぐ横切る。艦の後ろ寄りとの間は、艦橋脇の機体より後ろで渡る
    const main = 8, port = -9.5, gate = Math.min(...ALERT.map(k => SPOTS[k].x)) - 8, fore = q => ALERT.length && q.x > gate && q.z < 0;
    if (!fore(v) && !fore(to)) { down(v.x, v.z, main); along(v.x, to.x, main); down(to.x, main, to.z); return; }
    if (v.x > gate) down(v.x, v.z, port); else { down(v.x, v.z, main); along(v.x, gate, main); down(gate, main, port); }
    if (to.x > gate) { along(Math.max(v.x, gate), to.x, port); down(to.x, port, to.z); } else { along(v.x, gate, port); down(gate, port, main); along(gate, to.x, main); down(to.x, main, to.z); }
  }
  follow(o, speed, dt) {
    let d = speed * dt;
    while (o.path.length > (o.keep || 0) && d > 0) { // keep: ここまでしか押さえていないので、その手前で止まる
      const q = o.path[0], dx = q.x - o.x, dz = q.z - o.z, l = Math.hypot(dx, dz);
      if (l <= d) { o.x = q.x; o.z = q.z; o.path.shift(); d -= l; }
      else { o.x += dx / l * d; o.z += dz / l * d; d = 0; }
    }
    return !o.path.length;
  }
  // 人や車両が、入ってはいけない所へ外から踏み込むか。発艦・着艦の進路と、動いている機体のすぐ前後
  // 場所ごとに見る。1つの中にいても、別の所へは入れない
  enters(v, x, z) {
    const into = f => f(x, z) && !f(v.x0, v.z0);
    return into((x, z) => this.closed(x, z)) || this.planes.some(p => {
      if (p.state === 'launch') return !p.held && into((x, z) => x > p.x - 6 && (p.curve ? (p.roll ? this.inBend(p, x, z) : this.inScramblePath(p, x, z)) : z > p.z - 8 && z < (!p.cat ? p.z + 6.8 : p.z > 0 ? 10 : 3.8)));
      if (p.state === 'rollout' || p.state === 'fold' || (p.state === 'approach' && p.t > T.approach - T.commit)) return into((x, z) => this.lv.angle ? this.inStrip(x, z, 6.8) : x < 0 && z < 3.8);
      if (p.braked || v.job?.p === p || !this.isMoving(p)) return false; // 動いている機体のそば。機体が止まって譲っていれば通ってよい
      const near = (x, z) => Math.hypot((x - p.x) / 9, (z - p.z) / 4.2); return near(x, z) < 1 && near(x, z) < near(v.x0, v.z0);
    });
  }
  isMoving(p) { return !!p.taxi || (p.state === 'deck' && !p.spot && !p.arrived); }
  // 進路を少し先までたどり、人や車両、前で止まっている機体に当たりそうなら理由を返す
  blockedAhead(p) {
    const w = this.extend(p); if (w) return w;
    for (const s of [0.3, 1, 2, 3]) {
      const g = { x: p.x, z: p.z, path: [...p.path], keep: p.keep }; this.follow(g, 1, s);
      p.carBy = this.vehicles.find(v => !v.below && v.job?.p !== p && Math.abs(v.x - g.x) < 5.4 && Math.abs(v.z - g.z) < (v.state === 'moving' ? 3.9 : 2.95)); if (p.carBy) return '人や車両を待つ'; // 機体を押している車は、向きを変える時に横へ振れる
      const by = this.planes.find(q => q !== p && (this.isMoving(q) || q.arrived) && Math.abs(q.x - g.x) < 11 && Math.abs(q.z - g.z) < 5.5
        && Math.hypot(q.x - g.x, q.z - g.z) < Math.hypot(q.x - p.x, q.z - p.z) - 0.05); if (by) { p.stopBy = by; return '前の機体を待つ'; } // 真横へ離れる時のわずかな縮みは見逃す
    }
    return '';
  }
  // 危ない所へは踏み込まずに待つ。すでに進路の中にいるなら、そのまま抜ける
  drive(v, speed, dt) {
    const x = v.x, z = v.z, path = [...v.path]; v.x0 = x; v.z0 = z;
    const end = this.follow(v, speed, dt);
    if ((v.x !== x || v.z !== z) && this.enters(v, v.x, v.z)) { v.x = x; v.z = z; v.path = path; return false; }
    return end;
  }
  free(v) { v.job = null; if (v.below) { v.state = 'idle'; v.t = 0; return; } v.state = 'home'; v.t = 0; this.go(v, v.home); }
  done(v) { const { p, op } = v.job; const i = p.ops.indexOf(op); if (i >= 0) p.ops.splice(i, 1); this.free(v); }
  stepVehicle(v, dt) {
    const p = v.job?.p, op = v.job?.op, speed = v.tow ? T.drive : T.walk;
    switch (v.state) {
      case 'standby': this.drive(v, speed, dt); break;
      case 'home': if (this.drive(v, speed, dt)) v.state = 'idle'; break;
      case 'idle': break;
      case 'fetch': { // 弾薬置き場へ
        if (!this.drive(v, speed, dt)) break;
        if (v.extra) { if (this.rack.length < this.rackMax) this.rack.push(v.extra); v.extra = null; } // 別の弾は置いていく
        const i = this.rack.indexOf(op.load);
        if (i < 0) {
          p.why = `${LOADS[op.load].name}が揚がるのを待つ`;
          if (!this.hoist.includes(op.load)) this.hoist.push(op.load);
          if (this.rack.length >= this.rackMax) this.rack.pop(); // 別の弾で埋まっていたら1つ戻して空ける
          break;
        }
        this.rack.splice(i, 1); v.carry = op.load; op.got = true;
        // 同じ弾を待つ機がもう1機いれば、2機分をまとめて運ぶ
        const j = this.rack.indexOf(op.load);
        if (j >= 0 && this.planes.some(q => q.state === 'deck' && q.ops.some(o => o.kind === 'arm' && o.load === op.load && o.state === 'wait' && !o.got))) { this.rack.splice(j, 1); v.extra = op.load; }
        v.state = 'going'; this.go(v, this.side(p, 'arm'));
        break;
      }
      case 'going':
        if (!this.drive(v, speed, dt)) break;
        v.t = 0; v.state = op.kind === 'move' ? 'hook' : 'work'; op.state = v.state; break;
      case 'work':
        if (op.kind === 'fuel') {
          p.fuel = Math.min(100, p.fuel + T.pump * (v.below ? HANGAR.speed : 1) * dt);
          if (p.fuel >= 99.99) { p.fuel = 100; this.done(v); }
        } else {
          v.t += dt * (v.below ? HANGAR.speed : 1);
          if (v.t >= LOADS[op.load].fit) { p.load = op.load; v.carry = null; this.done(v); }
        }
        break;
      case 'hook': {
        v.t += dt; if (v.t < T.hook) break;
        const b = this.depart(p, SPOTS[op.dest], false);
        if (b) { p.why = b; const q = this.planes.find(q => q !== p && q.carBy === v && q.braked === '人や車両を待つ' && this.isMoving(q)); if (q) op.yield = q; if (q || this.closed(v.x, v.z) || (p.arrived && this.walled(p, op.dest))) { op.state = 'wait'; this.release(p); this.free(v); } break; } // 取り付いた後に道をふさがれたか、通りたい機体が自分を待っていたら、いったん離れる
        v.state = op.state = 'moving'; break;
      }
      case 'moving': {
        p.braked = this.blockedAhead(p); if (p.braked) { p.why = p.braked; // 譲る相手の道に自分が立っていれば、押している機体のかげへ寄る
          const q = this.planes.find(q => q !== p && q.carBy === v && q.braked === '人や車両を待つ' && this.isMoving(q)); if (q) { const to = { x: p.x + 5, z: p.z + Math.sign(p.z - q.z) }, d = Math.hypot(to.x - v.x, to.z - v.z), m = Math.min(1, T.walk * dt / (d || 1)); v.x += (to.x - v.x) * m; v.z += (to.z - v.z) * m; }
          break; }
        const end = this.follow(p, v.tow ? T.tow : T.push, dt); this.lead(v, p, dt);
        if (end) { this.arrive(p, op); this.free(v); }
        break;
      }
    }
  }
  // 押す人や牽引車は機首の側につく。舷側の台の前では機体の向きが変わるので、それに合わせて回り込む
  lead(v, p, dt) {
    const q = p.path[0], pad = LIFTS.find(l => l.edge && Math.abs(p.x - l.x) < 4 && (l.z - p.z) * l.s > -1 && (l.z - p.z) * l.s < 24.5), dx = q ? q.x - p.x : 0, dz = q ? q.z - p.z : 1, l = Math.hypot(dx, dz) || 1, s = dx < -0.05 ? -1 : 1;
    const to = !pad ? { x: p.x + 5, z: p.z } : Math.abs(dx) < 0.05 ? { x: p.x, z: p.z - pad.s * 5 } : { x: p.x + 5 * s * dx / l, z: p.z + 5 * s * dz / l };
    const d = Math.hypot(to.x - v.x, to.z - v.z), m = Math.min(1, 16 * dt / (d || 1)); v.x += (to.x - v.x) * m; v.z += (to.z - v.z) * m;
  }
  // 移動の終わり。格納庫行きなら、そのまま台に載って下りる
  arrive(p, op) {
    const i = p.ops.indexOf(op); if (i >= 0) p.ops.splice(i, 1);
    if (!below(op.dest)) { p.spot = op.dest; return; }
    p.spot = null; p.state = 'lift'; this.liftTo(op.dest).t = 0;
  }
  stepLift(l, dt) {
    const p = l.user, at = l.at;
    const go = to => { l.y = to > l.y ? Math.min(to, l.y + dt / this.liftTime) : Math.max(to, l.y - dt / this.liftTime); return l.y === to; };
    if (!p) { go(0); return; }
    if (p.state === 'lift' && !l.up) { // 下ろす。押してきた甲板員が離れてから
      if (l.y === 0 && this.vehicles.some(v => !v.below && Math.abs(v.z - at.z) < 6.6 && Math.abs(v.x - at.x) < 8)) return;
      if (l.y === 0 && this.planes.some(q => q !== p && this.isMoving(q) && this.rest(q).some(o => this.overLift(l, o.x, o.z)))) return; // すぐ脇を通る機体が抜けてから
      if (go(1) && (l.t += dt) >= T.shift) { p.state = 'hangar'; p.spot = 'H'; l.user = null; }
    } else if (p.state === 'hangar') { // 迎えに下りる
      if (go(1) && (l.t += dt) >= T.shift) { p.state = 'lift'; p.spot = null; p.x = at.x; p.z = at.z; p.ops[0].state = 'lift'; }
    } else if (p.state === 'lift') {
      if (go(0)) { p.state = 'deck'; p.spot = l.spot; p.ops[0].state = 'wait'; if (p.ops[0].dest === l.spot) p.ops.shift(); }
    } else if (l.up && l.edge && p.spot === l.spot && !p.ops.some(o => o.kind === 'move')) { l.user = null; // 台の上で待機に入った
    } else if (l.up && p.spot !== l.spot && (p.spot || Math.abs(p.x - at.x) > 9 || Math.abs(p.z - at.z) > 10)) l.user = null;
  }
  startTaxi(p, op) {
    const b = this.depart(p, SPOTS[op.dest], true); if (b) { p.why = b; return; }
    if (below(op.dest)) this.lower(p, op.dest);
    op.state = 'moving'; p.taxi = op;
  }
  // 駐機している機体にふさがれて、そこへ行く道がないか
  walled(p, dest) {
    const old = p.wall; if (old && old.dest === dest && old.x === p.x && this.t - old.t < 0.4) return old.v;
    const parked = this.planes.filter(q => q !== p && q.state === 'deck' && q.spot), wall = (x, z) => parked.some(q => Math.abs(q.x - x) < 9.3 && Math.abs(q.z - z) < 4.8) ? 1 : '';
    const v = !find(p, SPOTS[dest], wall, forward(p, SPOTS[dest])); p.wall = { dest, x: p.x, t: this.t, v }; return v;
  }
  touchdown(p) { p.state = 'deck'; p.arrived = true; this.stats.landed++; this.say(`${p.id}番機 着艦完了`); }
  // 着艦した機は、予約した場所か、前から順に空いている場所へ自走する
  clearDeck(p) {
    const l = this.liftOf(p); if (l && p.ops[0]?.dest !== l.dest) l.user = null; // 行き先が変わったら、取っておいた台を返す
    // 止まっている機体にふさがれて行けない所は後回しにする
    const parked = this.planes.filter(q => q !== p && q.state === 'deck' && q.spot), wall = (x, z) => parked.some(q => Math.abs(q.x - x) < 9.3 && Math.abs(q.z - z) < 4.8) ? 1 : '';
    const open = l => l.find(k => find(p, SPOTS[k], wall, true)) || l.find(k => forward(p, SPOTS[k])) || l[0];
    const free = k => !this.destBlock(p, k), want = p.ops.find(o => o.kind === 'move'), booked = want && free(want.dest) ? want : null;
    if (want && want.state !== 'wait') return; // 甲板員が向かっている
    // 予約先への道がふさがっていれば、先に行ける所へどいてから向かう
    const aside = booked && this.walled(p, booked.dest);
    if (booked && !aside) { p.ops.splice(p.ops.indexOf(booked), 1); p.ops.unshift(booked); if (!forward(p, SPOTS[booked.dest])) return; } // 後ろ行きは甲板員が押す
    const down = this.lifts.map(l => l.dest).filter(k => !this.strikeBlock(p, k)), ahead = MID.filter(k => SPOTS[k].x > p.x + 12), front = ahead.filter(k => SPOTS[k].x > 10), fore = [...[...FORE].reverse(), ...front, ...ALERT, ...BOW, ...ahead.filter(k => !front.includes(k))].filter(free);
    const list = this.strike ? [...down, ...fore] : [...fore, ...down], dest = !booked ? open(list) : aside ? list.find(k => forward(p, SPOTS[k]) && !this.walled(p, k)) : booked.dest;
    if (aside && !dest) { p.why = '駐機中の機体にふさがれて通れない'; return; }
    if (!dest) { p.why = '前に空いている場所がない'; return; }
    const own = booked && !aside, op = own ? booked : { kind: 'move', dest, id: this.nextOp++, state: 'wait' };
    if (!forward(p, SPOTS[dest])) { if (!own) p.ops.unshift(op); return; } // 後ろの台しかなければ、甲板員に押してもらう
    this.startTaxi(p, op);
    if (p.taxi && !own) p.ops.unshift(op);
  }
  startScramble() {
    const list = ALERT.map(s => this.occupant(s)).filter(p => p?.scramble);
    for (const p of this.planes) if (p.scramble && !list.includes(p)) p.scramble = false; // 場所を動かした
    if (!list.length) return;
    if (this.planes.some(p => p.state === 'launch' && (p.phase !== 'run' || p.x < 60))) { list[0].why = '緊急発艦待ち：前の機が離れるのを待つ'; return; }
    const p = list[0], ahead = ALERT.slice(0, ALERT.indexOf(p.spot)).map(s => this.occupant(s)).find(q => q);
    if (ahead && !this.scrambleWhy(ahead)) { ahead.scramble = true; return; } // 後から整った前の機体も一緒に出す
    const b = this.scrambleWhy(p) || (ahead ? `${SPOTS[ahead.spot].name}に${ahead.id}番機` : this.scrambleBlock(p));
    if (b) { p.why = `緊急発艦待ち：${b}`; if (b === CROSSING) this.close(p); return; }
    Object.assign(p, { state: 'launch', phase: 'spread', t: 0, curve: true, roll: false, cat: false, scramble: false, alert: false });
  }
  // 後部の先頭から順に出す。先頭が整わなければ後ろも待つ
  startLaunch() {
    this.launchWhy = '';
    if (this.planes.some(p => p.scramble)) { this.launchWhy = '緊急発艦が先'; return; }
    if (this.planes.some(p => p.state === 'launch' && p.phase !== 'run')) return;
    // 列が2つあれば、前が空いている先頭のうち、出られるものから。1列なら必ず一番前の機体
    const line = AFT.map(s => this.occupant(s)).filter(q => q), heads = line.filter(q => !line.some(o => o !== q && this.inRun(o.spot, q))), p = heads.find(q => !this.unready(q) && !this.launchBlock(q)) || heads[0] || line[0];
    if (!p) { this.launchWhy = this.planes.some(q => q.state === 'launch') ? '' : '後部に機体がいません'; return; }
    const doing = this.unready(p);
    const b = doing ? `先頭の${p.id}番機：${doing}` : this.launchBlock(p);
    if (b) { this.launchWhy = b; if (b === RETREAT) this.close(p, 'run'); return; }
    p.state = 'launch'; p.phase = 'spread'; p.t = 0; p.cat = false; p.curve = p.roll = true; p.alert = false;
  }
  startApproach() {
    if (!this.accept || this.landingBlock(true)) return;
    if (this.planes.some(p => LANDING.includes(p.state) || (p.state === 'launch' && p.roll && (!this.lv.angle || onStrip(this.runFrom(p)))))) return;
    const q = this.planes.filter(p => p.state === 'hold').sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0) || left(a) - left(b))[0];
    if (q) { q.state = 'approach'; q.t = 0; q.first = false; }
  }
  stepPlane(p, dt) {
    if (['air', 'hold', 'approach'].includes(p.state)) p.fuel = Math.max(0, p.fuel - T.burn / p.craft.tank * dt);
    p.t += dt;
    switch (p.state) {
      case 'deck':
        if (p.wing > 0) p.wing = Math.max(0, p.wing - dt / this.foldTime);
        if (p.taxi && (p.braked = this.blockedAhead(p))) p.why = p.braked;
        else if (p.taxi) { if (this.follow(p, T.taxi, dt)) { const op = p.taxi; p.taxi = null; if (edgeOf(SPOTS[op.dest])) { p.arrived = true; op.state = 'wait'; p.ops.splice(p.ops.indexOf(op), 1); p.ops.unshift(op); } else this.arrive(p, op); } // 舷側の台へは、前で向き直ってから甲板員が尾部から押し込む
          }
        else if (p.arrived) this.clearDeck(p);
        break;
      case 'launch':
        if (p.phase === 'spread') {
          p.wing = Math.min(1, p.wing + dt / T.spread);
          if (p.cat ? !this.catOn && p.stage !== 'signal' : !this.launching && (p.roll || !p.curve)) { p.state = 'deck'; break; } // 中止。翼をたたみ直す
          p.held = false; if (p.wing < 1) break;
          if (p.cat) { // 手順を1つずつ踏む。綱掛けと退避は、艦首が空くのを待つ間にも進める
            if (!p.prep && this.crew[p.spot] < 1) { p.why = '射出の係が揃うのを待つ'; break; }
            p.prep += dt; let t = p.prep; p.stage = PREP.find(([, n]) => (t -= n) < 0)?.[0] || 'signal'; if (p.prep < HOOKED) break;
          }
          const b = p.cat ? this.catBlock(p) : p.curve && !p.roll ? this.scrambleBlock(p) : this.launchBlock(p) || (this.planes.some(q => q !== p && q.state === 'launch' && q.x < 40) ? '前の機が離れるのを待つ' : '');
          if (b && this.planes.some(q => q.scramble) && (p.roll || p.cat && p.spot !== 'C2')) { p.state = 'deck'; break; } // 出られないまま緊急発艦と待ち合わない。翼をたたんで先に行かせる
          if (b) { p.why = b; p.held = true; if (p.cat) { p.prep = HOOKED - 0.01; p.stage = 'clear'; } if (b === CROSSING || b === RETREAT) this.close(p, p.cat ? 'cat' : p.roll ? 'run' : ''); break; } // ほかの理由で出られない間は、人や車両が前を渡ってよい
          if (p.cat) { // 全開にし、士官の合図から一拍置いて撃ち出す。合図の後は止められない
            if (p.prep < HOOKED + 2.2) break;
            this.catT[p.spot] = T.reload - 3; // 手順にかかる時間の一部を、次までの間に含める
          }
          p.phase = 'run'; p.t = 0; p.x0 = p.x; p.z0 = p.z; p.spot = null; // その場からそのまま滑走
        } else {
          const d = DECK.half + 8 - p.x0, k = p.t / (p.cat ? T.shot : T.run * Math.sqrt(d / 160)); p.x = p.x0 + d * k * k;
          if (p.curve) p.z = launchZ({ x: p.x0, z: p.z0, role: p.roll ? 'run' : 'alert' }, p.x); // 寄りながら加速
          if (k >= 1) {
            p.state = 'air'; p.t = 0; p.order = null; p.recall = p.spare = p.fought = false; this.stats[p.load]++;
            this.say(`${p.id}番機 発艦（${LOADS[p.load].name}・燃料${Math.round(p.fuel)}%）`);
          }
        }
        break;
      case 'air':
        // 爆装した機体は攻撃を終えたら戻る。警戒機は燃料が続くまで粘り、呼び戻せば交戦していない時に戻る
        if (p.load === 'bomb' ? p.t > T.minMission : p.t > T.minMission && left(p) <= T.home || left(p) < 25 || (p.recall && !p.order) || this.orders.phase === 'home') { 
          p.state = 'hold'; p.t = 0; const kept = p.load === 'gun' && !p.fought; this.say(`${p.id}番機 帰還。上空で待機${kept ? '（機銃弾は使っていない）' : ''}`);
          // 交戦しなかった戦闘機は、弾を積んだまま帰る。先に頼んであった同じ弾の積み込みは要らない
          if (!kept) p.load = null; else { const o = p.ops.find(o => o.kind === 'arm' && o.load === 'gun'); if (o) this.cancel(p.id, o.id); }
        }
        break;
      case 'hold':
        if (p.fuel <= 0) this.ditch(p); break;
      case 'approach': {
        const was = p.t - dt, commit = T.approach - T.commit;
        if (p.fuel <= 0 && p.t < commit) { this.ditch(p); break; }
        if (was < commit && p.t >= commit && this.landingBlock()) {
          this.stats.waveoff++; this.say(`${p.id}番機 着艦やり直し（${this.landingBlock()}）`); p.state = 'hold'; p.t = 0; break;
        }
        if (p.t >= T.approach) { p.state = 'rollout'; p.t = 0; p.wing = 1; p.phase = ''; p.x = -82; p.z = landZ(-82); }
        break;
      }
      case 'rollout': {
        const k = Math.min(1, p.t / T.rollout); p.x = -82 + (STOP.x + 82) * (1 - (1 - k) ** 2); p.z = landZ(p.x);
        if (k >= 1) { if (this.lv.fold) this.touchdown(p); else { p.state = 'fold'; p.t = 0; } }
        break;
      }
      case 'fold':
        p.wing = Math.max(0, 1 - p.t / T.fold);
        if (p.t >= T.fold) this.touchdown(p);
        break;
    }
  }
  ditch(p, why = '燃料切れで着水。機体を失った') { p.state = 'lost'; p.ops = []; p.spot = null; p.t = 0; this.stats.lost++; this.say(`${p.id}番機 ${why}`); }
  holdSeconds(p) { return left(p) / T.burn; }
}
