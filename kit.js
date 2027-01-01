// 部品を組んで1つの形にまとめる道具。機体と人の模型で使う
import * as THREE from './lib/three.module.min.js';
export const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });

// 部品をためて1つの形にまとめる
export class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  add(geo, color, at) {
    if (at) geo.applyMatrix4(at); const g = geo.attributes, c = new THREE.Color(color), n = this.pos.length / 3;
    this.pos.push(...g.position.array); this.nor.push(...g.normal.array); for (let i = 0; i < g.position.count; i++) this.col.push(c.r, c.g, c.b);
    for (const i of geo.index ? geo.index.array : g.position.array.map((_, i) => i).slice(0, g.position.count)) this.idx.push(n + i); return this;
  }
  box(w, h, d, color, x, y, z, turn = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, new THREE.Matrix4().makeRotationZ(turn).setPosition(x, y, z)); }
  rod(r, len, axis, color, x, y, z, n = 10, r2 = r) { const g = new THREE.CylinderGeometry(r2, r, len, n); if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return this.add(g, color, new THREE.Matrix4().setPosition(x, y, z)); }
  // 輪切りの形をつないで胴体や翼にする。caps は両端のふたの色。表裏は体積の符号でそろえる
  loft(rings, color, caps = [color, color]) {
    const n = rings[0].length, p = rings.flat(2), I = []; let vol = 0;
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; I.push(a, b, a + n, b, b + n, a + n); }
    const mid = r => r.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n, s[2] + q[2] / n], [0, 0, 0]), end = [rings[0], rings[rings.length - 1]], lids = end.map((r, e) => { const m = mid(r), f = []; r.forEach((q, i) => { const w = r[(i + 1) % n]; f.push(...(e ? [m, q, w] : [m, w, q])); }); return f; });
    const tri = (a, b, c) => { vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }, at = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    for (let i = 0; i < I.length; i += 3) tri(at(I[i]), at(I[i + 1]), at(I[i + 2])); for (const f of lids) for (let i = 0; i < f.length; i += 3) tri(f[i], f[i + 1], f[i + 2]);
    const turn = l => { if (vol < 0) for (let i = 0; i < l.length; i += 3) [l[i + 1], l[i + 2]] = [l[i + 2], l[i + 1]]; return l; };
    const make = (P, index) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(index); g.computeVertexNormals(); return g; };
    this.add(make(p, turn(I)), color); lids.forEach((f, e) => { if (caps[e] !== null) this.add(make(turn(f).flat(), f.map((_, i) => i)), caps[e]); }); return this;
  }
  done() { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.pos], ['normal', this.nor], ['color', this.col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(this.idx); return g; }
}
