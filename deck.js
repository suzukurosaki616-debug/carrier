// 飛行甲板の見た目。木の板は小さな絵を繰り返し、塗装の線は別の絵を重ねて、寄っても輪郭がぼやけないように描く
import * as THREE from './lib/three.module.min.js';
const TILE = 9.6, SIZE = 1024, ROWS = 32, PLANK = SIZE / ROWS; // 1枚の絵が受け持つ広さ(m)、絵の大きさ、板の列。板の幅は30cm
const rnd = (a, b) => a + Math.random() * (b - a);
let wood = null;
// 木の板。端が反対側とつながるように描く
export function planks() {
  if (wood) return wood;
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const q = c.getContext('2d');
  const strip = (x, y, w, h) => { q.fillRect(x, y, w, h); if (x + w > SIZE) q.fillRect(x - SIZE, y, w, h); };
  for (let r = 0; r < ROWS; r++) {
    const y = r * PLANK, cut = [rnd(0, SIZE / 2), 0]; cut[1] = cut[0] + rnd(SIZE * 0.38, SIZE * 0.62);
    q.save(); q.beginPath(); q.rect(0, y, SIZE, PLANK); q.clip();
    cut.forEach((x, i) => { // 1列に2枚。板ごとに色が少し違う
      const w = (i ? cut[0] + SIZE : cut[1]) - x, l = rnd(-8, 8), t = rnd(-3, 3); q.fillStyle = `rgb(${138 + l + t},${115 + l},${86 + l - t})`; strip(x, y, w, PLANK);
      for (let n = 0; n < 46; n++) { const a = rnd(60, 420), g = Math.random() < 0.6; q.fillStyle = g ? `rgba(60,42,26,${rnd(0.03, 0.15)})` : `rgba(214,192,156,${rnd(0.03, 0.12)})`; strip(x + rnd(0, Math.max(1, w - a)), y + rnd(0, PLANK), a, rnd(0.6, 1.8)); }
      if (Math.random() < 0.3) { const kx = x + rnd(40, w - 40), ky = y + rnd(9, PLANK - 9); for (const o of [0, -SIZE]) { q.fillStyle = 'rgba(58,38,22,.45)'; q.beginPath(); q.ellipse(kx + o, ky, 5, 3, 0, 0, 7); q.fill(); } } // 節
    });
    for (const x of cut) { q.fillStyle = 'rgba(30,22,15,.75)'; strip(x % SIZE, y, 2.5, PLANK); q.fillStyle = 'rgba(38,32,28,.7)'; for (const d of [-9, 10]) for (const e of [8, PLANK - 9]) { q.beginPath(); q.arc((x + d + SIZE) % SIZE, y + e, 1.9, 0, 7); q.fill(); } } // 継ぎ目と留め釘
    q.restore(); q.fillStyle = 'rgba(32,24,17,.7)'; q.fillRect(0, y, SIZE, 2); q.fillStyle = 'rgba(220,200,165,.13)'; q.fillRect(0, y + 2, SIZE, 1.5); // 板の間の溝
  }
  wood = new THREE.CanvasTexture(c); wood.colorSpace = THREE.SRGBColorSpace; wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.anisotropy = 16; return wood;
}
// 広い範囲のむら。marks: 汚れやすい所 [x, z, 長さ, 幅, 向き, 濃さ]
export function wear(wide, port, marks) {
  const k = 1024 / 240, c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(wide * k); const q = c.getContext('2d'); q.fillStyle = '#808080'; q.fillRect(0, 0, c.width, c.height);
  const blob = (x, z, l, w, a, s) => { q.save(); q.translate((x + 120) * k, (z + port) * k); q.rotate(a); q.scale(l * k / 2, w * k / 2); const g = q.createRadialGradient(0, 0, 0, 0, 0, 1), v = s < 0 ? '20,18,16' : '235,230,220'; g.addColorStop(0, `rgba(${v},${Math.abs(s)})`); g.addColorStop(1, `rgba(${v},0)`); q.fillStyle = g; q.beginPath(); q.arc(0, 0, 1, 0, 7); q.fill(); q.restore(); };
  for (let i = 0; i < 260; i++) blob(rnd(-120, 120), rnd(-port, wide - port), rnd(10, 46), rnd(1.5, 7), 0, rnd(-0.13, 0.13));
  for (const m of marks) blob(...m);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
// paint: 塗装の線だけを描いた、すけた絵
export function deckMaterial(paint, stain) {
  const m = new THREE.MeshStandardMaterial({ map: paint, roughness: 0.92 }), w = planks(), size = new THREE.Vector2(paint.image.width, paint.image.height);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { wood: { value: w }, stain: { value: stain }, inkSize: { value: size } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDeck;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvDeck = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vDeck; uniform sampler2D wood, stain; uniform vec2 inkSize;').replace('#include <map_fragment>', `
      vec3 base = texture2D(wood, vDeck / ${TILE.toFixed(2)}).rgb;
      float grain = dot(base, vec3(0.333)) / 0.165; // 板の明るさのむら。平均が1
      base *= 0.72 + 0.56 * texture2D(stain, vMapUv).r;
      vec4 ink = texture2D(map, vMapUv);
      vec2 step2 = fwidth(vMapUv * inkSize); float dots = max(step2.x, step2.y); // 画面の1点が、絵の何点分にあたるか
      float hard = clamp((ink.a - 0.5) / max(fwidth(ink.a), 0.004) + 0.5, 0.0, 1.0);
      float cover = mix(hard, ink.a, smoothstep(0.4, 1.0, dots)); // 寄った時は輪郭を立て、引いた時はそのまま混ぜる
      vec3 tint = pow(clamp(ink.rgb / max(ink.a, 0.02), 0.0, 1.0), vec3(2.2));
      diffuseColor.rgb *= mix(base, tint * mix(1.0, clamp(grain, 0.6, 1.2), 0.45), cover * 0.95); // 塗装は板目に沿って少しかすれる
    `);
  };
  return m;
}
export const padTop = (w, d) => { const t = planks().clone(); t.repeat.set(w / TILE, d / TILE); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, color: 0xeee6dc }); };
