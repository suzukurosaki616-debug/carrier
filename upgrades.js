// 改装の一覧と、母港の貯金・改装の保存。?save=名前 で別の保存を使う(確認用)
export const MOVE = 8000, MAG_MOVE = 3000; // 台を1基、弾の置き場を動かす工事費
// site: 場所を決める工事。買うのは「甲板の塗り直し」で決めた時
export const UPGRADES = [
  { id: 'wide', name: '広い甲板', cost: [5000], text: '右舷の後部を張り出す。後部脇に機体を置いたまま着艦できる。' },
  { id: 'cat', name: 'カタパルト', cost: [7000], text: '前部の機体を、後ろへ押し戻さずにそのまま射出できる。1機ずつで、次まで間が空く。' },
  { id: 'cat2', name: '2基目のカタパルト', cost: [5000], text: '艦首の右舷側にもう1基。2機を続けて射出できる。ここに機体が載っている間は、緊急発艦できない。', need: lv => lv.cat },
  { id: 'angle', name: 'アングルドデッキ', cost: [15000], text: '左舷へ張り出した斜めの着艦帯。後部に機体を並べたまま、発艦しながら着艦できる。', need: lv => lv.wide && lv.cat },
  { id: 'fold', name: '新型の着艦制動装置', cost: [12000], text: '機体を止めた索がすぐ外れて巻き戻る。着艦した機体は翼をたたみながら前へどき、次の機体が早く降りられる。' },
  { id: 'plane', name: '機体の買い足し', cost: [2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000], text: '艦載機が1機増える。格納庫に入りきらない分は、甲板に並べて出撃する。', need: (lv, n) => n <= 2 || lv.hangar },
  { id: 'lift', name: 'エレベーターの高速化', cost: [1500, 3000], text: '台の上げ下ろしが速くなる。' },
  { id: 'edge', name: '舷側エレベーター', cost: [8000], text: '左舷の前寄りに2基目の台。発艦や着艦の最中でも上げ下ろしでき、前部とカタパルトにも近い。機体を載せたまま待機もできる。' },
  { id: 'swap', name: '中央の台を端の台に', cost: [30000], site: true, text: '甲板中央の穴をふさぎ、台を舷側へ移す。空いた中央に枠を置け、発着艦の最中でも上げ下ろしできる。', need: lv => lv.edge },
  { id: 'third', name: '3基目のエレベーター', cost: [35000], site: true, text: '台をもう1基。中央か端か、置く場所を選べる。', need: lv => lv.edge },
  { id: 'sponson', name: '前部の張り出し', cost: [40000], text: '左舷の前寄りを広げる。カタパルト待ちの機体を外側にも並べられる。端の台は、縁の内側にも収められる。', need: lv => lv.angle },
  { id: 'tow', name: '牽引車', cost: [2500, 3500], text: '甲板員に加わる小型の車。機体を後ろへ、人が押すより速く動かす。' },
  { id: 'arm', name: '兵装班の増員', cost: [2000], text: '甲板の兵装班が2班になる。' },
  { id: 'hoist', name: '揚弾機の増設', cost: [4000, 12000], text: n => `甲板へ弾を${n + 1}個同時に揚げられる。爆弾と機銃弾を並べて揚げてもよい。` },
  { id: 'rack', name: '弾の置き場の拡張', cost: [2000], text: '甲板に用意しておける弾が、4個から6個に増える。' },
  { id: 'push', name: '甲板員の増員', cost: [1500], text: '機体を押す甲板員が3班になる。' },
  { id: 'fuel', name: '給油班の増員', cost: [1500], text: '甲板の給油班が3班になる。' },
  { id: 'hangar', name: '格納庫の拡張', cost: [3000, 6000], text: n => `格納庫に入る機体が${n === 1 ? 2 : 3}機増える。` },
];
// 改装画面での分け方。look は寄って見る所(view.js の dryCamera)、items の値はその改装だけを選んだ時の見る所
const V = (x, y, z, a, e, d) => ({ x, y, z, a, e, d });
export const ZONES = [
  { id: 'deck', name: '飛行甲板', look: V(-40, -2, -8, -0.45, 0.62, 260), items: { wide: V(-80, -2, 14, -0.35, 0.8, 170), angle: V(-36, -4, -22, -0.55, 0.5, 230), sponson: V(66, -4, -20, 0.35, 0.55, 170) } },
  { id: 'air', name: '発艦・着艦', look: V(88, -3, 0, 0.75, 0.5, 190), items: { cat: V(104, -1, -4, 0.8, 0.55, 120), cat2: V(104, -1, 3, 0.8, 0.6, 120), fold: V(-88, -8, -6, -1.05, 0.5, 170) } },
  { id: 'hangar', name: '格納庫・エレベーター', look: V(30, -6, -8, 0.35, 0.5, 190), items: { hangar: V(20, -8, -8, 0.5, 0.35, 170), plane: V(10, 0, 4, 0.2, 0.75, 210), lift: V(10, 0, -3, 0.25, 0.85, 105), edge: V(48, -5, -20, 0.45, 0.42, 115), swap: V(10, 0, -3, 0.25, 0.85, 130), third: V(0, 0, 0, 0.1, 0.9, 240) } },
  { id: 'crew', name: '弾薬・人員', look: V(20, 0, 12, 0.15, 0.8, 200), items: { hoist: V(48, 0, 14, 0.25, 0.8, 90), rack: V(48, 0, 14, 0.25, 0.8, 90), arm: V(44, 0, 13, 0.2, 0.75, 110), push: V(-45, 0, 10, -0.2, 0.75, 120), fuel: V(-18, 0, 13, -0.1, 0.75, 110), tow: V(68, 0, 12, 0.3, 0.75, 100) } },
];
const KEY = 'carrier-' + (new URLSearchParams(globalThis.location?.search).get('save') || 'main');
export function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) return { money: s.money || 0, lv: s.lv || {}, runs: s.runs || 0, start: s.start || null, loads: s.loads || null }; } catch { /* 壊れた保存は最初から */ }
  return { money: 0, lv: {}, runs: 0 };
}
export function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存できない環境でも遊べる */ } }
// 今買えるもの。買い切ったものは出さない
export function offers(s) { return UPGRADES.map(u => ({ u, n: (s.lv[u.id] || 0) + 1 })).filter(({ u, n }) => n <= u.cost.length && (!u.need || u.need(s.lv, n))).map(({ u, n }) => ({ ...u, text: u.text.call ? u.text(n) : u.text, n, price: u.cost[n - 1] })); }
export function buy(s, id) { const o = offers(s).find(o => o.id === id); if (!o || s.money < o.price) return false; s.money -= o.price; s.lv = { ...s.lv, [id]: o.n }; return true; }
