// 3D表示。sim の状態を読むだけで、書き換えない。
import * as THREE from './lib/three.module.min.js';
import { SPOTS, drawn, runBand, STOP, LIFTS, PAD, MAG, GUNS, LOADS, deckHalf, rim, DECK, TIMES, routePoints, landZ } from './sim.js';
import { graph } from './paths.js';
import { buildDock } from './dock.js';
import { RANKS } from './upgrades.js';
export const NET = { free: '#5fe0ff', route: '#ffe14d', busy: '#ff5a4a', shut: '#d77bff' }; // 移動経路の網の色

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const M = {
  hull: mat(0x59656d), steel: mat(0x7d8990), dark: mat(0x2b3135), body: mat(0x3f5d74), belly: mat(0xaeb9bd),
  glass: mat(0x9fd0df, { roughness: 0.2 }), yellow: mat(0xe0ac2c), red: mat(0xb8473a), white: mat(0xe8e6dc), fuel: mat(0x7d4fa3), green: mat(0x55704f),
  prop: new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
};
function mesh(geo, m, x = 0, y = 0, z = 0, parent) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent?.add(o); return o;
}
const box = (w, h, d, m, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);

// 動いている機体の道は1mごとの点なので、曲がり角だけにして破線をつなげる
const corners = (from, pts) => pts.filter((q, i) => { const a = i ? pts[i - 1] : from, b = pts[i + 1]; return !b || Math.abs((q.x - a.x) * (b.z - q.z) - (q.z - a.z) * (b.x - q.x)) > 0.01; });
export class View {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x2f5f78);
    this.cam = new THREE.PerspectiveCamera(30, 1, 10, 2000);
    this.angle = 60; this.zoom = 1; this.pan = 0; this.curAngle = 60;
    this.scene.add(new THREE.HemisphereLight(0xdcefff, 0x3a4c55, 1.5));
    const sun = new THREE.DirectionalLight(0xfff0d0, 2.6); sun.position.set(80, 160, -90); sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 2048);
    Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 70, bottom: -70, near: 20, far: 400 });
    this.scene.add(sun);
    this.sea(); this.ship({});
    this.planes = new Map(); this.cars = new Map();
    this.ring = mesh(new THREE.RingGeometry(7.5, 8.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd84d }), 0, 0.3, 0, this.scene);
    this.ring.castShadow = false;
    // 経路の破線。プレイヤーにだけ見える印なので、機体に隠れず影も落とさない
    this.dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }), 1500);
    this.dash.frustumCulled = false; this.scene.add(this.dash);
  }
  // 母港の景色。艦の右舷側が岸壁になる
  harbor() {
    const g = this.quay = new THREE.Group(); this.scene.add(g);
    const con = mat(0x9b9a90), dark = mat(0x5d625f), brick = mat(0x8b5a45), roof = mat(0x4f5a60), wood = mat(0x8a6b45), hill = mat(0x55705a, { roughness: 1 }), far = mat(0x7f97a0, { roughness: 1 });
    box(760, 20, 300, con, -20, -18, 182, g); box(760, 1.2, 3, dark, -20, -7.6, 33.5, g); // 岸壁の上面は y=-8
    const moor = this.moor = new THREE.Group(); g.add(moor); // 浮かんでいる時だけ見せるもの
    for (let x = -380; x < 350; x += 22) box(4, 9, 1.5, dark, x, -12, 31.6, moor); // 防舷材
    for (const [x, w, h] of [[-250, 90, 24], [-140, 80, 30], [-25, 100, 24], [95, 80, 34], [200, 90, 24]]) { // 倉庫
      box(w, h, 60, brick, x, -8 + h / 2, 150, g);
      const s = new THREE.Shape(); s.moveTo(-33, 0); s.lineTo(0, 12); s.lineTo(33, 0);
      mesh(new THREE.ExtrudeGeometry(s, { depth: w + 4, bevelEnabled: false }).rotateY(-Math.PI / 2), roof, x + w / 2 + 2, h - 8, 150, g);
      for (let i = -1; i <= 1; i++) { box(12, 13, 1, dark, x + i * w * 0.3, -1.5, 119.8, g); box(9, 3, 1, M.glass, x + i * w * 0.3, h - 13, 119.8, g); }
    }
    for (const z of [44, 62]) box(740, 0.4, 1, dark, -20, -7.8, z, moor); // クレーンの軌条
    this.cranes = [[-70, 0.35], [72, -0.3], [190, 1.4]].map(([x, turn], i) => {
      const c = new THREE.Group(); c.position.set(x, -8, 53); moor.add(c);
      for (const a of [-8, 8]) for (const b of [-9, 9]) box(1.8, 28, 1.8, M.yellow, a, 14, b, c);
      box(20, 2.5, 22, M.yellow, 0, 28, 0, c);
      const top = new THREE.Group(); top.position.y = 30; c.add(top); box(9, 7, 11, M.steel, 0, 4, 2, top); box(6, 5, 7, dark, 0, 5, 11, top);
      const arm = new THREE.Group(); arm.position.set(0, 7, -3); arm.rotation.x = 0.55; top.add(arm);
      for (const a of [-1.6, 1.6]) box(0.9, 0.9, 62, M.yellow, a, 0, -31, arm); for (let z = -4; z > -62; z -= 7) box(3.4, 0.5, 0.5, M.yellow, 0, 0, z, arm);
      const tip = 62 * Math.cos(0.55) + 3, high = 7 + 62 * Math.sin(0.55); box(0.25, 22, 0.25, M.dark, 0, high - 11, -tip, top); box(1.6, 1.6, 1.6, M.dark, 0, high - 22, -tip, top);
      return { top, turn, i };
    });
    for (let i = 0; i < 46; i++) { const r = n => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1, w = 3 + r(1) * 5, h = 2 + r(2) * 4; box(w, h, 3 + r(3) * 4, [wood, M.green, M.steel, M.red][i % 4], -210 + r(4) * 420, -8 + h / 2, 72 + r(5) * 34, g); } // 積み荷
    for (const [x, m] of [[-40, M.green], [-12, M.steel], [38, M.green], [130, M.green]]) { box(9, 3.6, 3.6, m, x, -5, 40, g); box(3, 3, 3.4, m, x + 6.3, -5.4, 40, g); for (const a of [-3, 2, 6]) box(1.6, 1.4, 4, M.dark, x + a, -7.3, 40, g); } // トラック
    for (const x of [-100, -60, 80, 108]) { // もやい綱
      box(1.6, 2, 1.6, M.dark, x + 8, -7, 36, moor); const a = new THREE.Vector3(x, -3, 13), b = new THREE.Vector3(x + 8, -6.4, 36), m = a.clone().add(b).multiplyScalar(0.5); m.y -= 2;
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, m, b]), 12, 0.28, 5), M.white, 0, 0, 0, moor);
    }
    for (const [x, z, w, h] of [[-620, 620, 420, 90], [-260, 700, 460, 130], [160, 680, 420, 100], [520, 640, 460, 140], [880, 560, 380, 80]]) { const o = mesh(new THREE.SphereGeometry(1, 24, 12), hill, x, -20, z, g); o.scale.set(w / 2, h, 130); o.castShadow = false; }
    for (const [x, z, s] of [[330, -120, 1], [420, 10, 0.8]]) { // 沖の僚艦
      box(150 * s, 9, 15, far, x, -11, z, g); box(40 * s, 12, 9, far, x + 5, -2, z, g); box(10, 12, 7, far, x - 18 * s, 0, z, g); box(1, 26, 1, far, x + 12, 12, z, g);
    }
  }
  // 景色を切り替える。false: 洋上 'port': 岸壁 'dock': 乾ドック
  setDock(on) {
    if (on && !this.quay) this.harbor();
    const dry = on === 'dock'; if (dry && !this.dry) this.scene.add(this.dry = buildDock({ mesh, box, mat, M, seaTex: this.seaTex }));
    this.dock = on; if (this.quay) { this.quay.visible = !!on; this.quay.position.z = dry ? 14 : 0; this.moor.visible = !dry; } if (this.dry) this.dry.visible = dry;
    this.water.visible = !dry; for (const f of this.foam) f.visible = !on;
    this.scene.background.setHex(on ? 0xb9d0d8 : 0x2f5f78); this.scene.fog = on ? new THREE.Fog(0xb9d0d8, 420, 1500) : null; this.w = 0; this.dash.visible = !on; this.shot = null; this.look = null;
  }
  // 改装画面のカメラ。look は { x, y, z: 見る所, a: 左右の向き, e: 見下ろす角度, d: 距離 }。なければ艦全体
  dryCamera(dt, inset) {
    this.resize(); this.dockT = (this.dockT || 0) + dt;
    const freeW = Math.max(360, this.w - inset), t = Math.tan(15 * Math.PI / 180), wide = Math.max(1, 1.15 / (freeW / this.h));
    const L = this.look || { x: 0, y: -8, z: 0, a: 0.55, e: 0.52, d: 118 / t / (freeW / this.h) / wide }, g = { ...L, a: L.a + (L.fit ? 0 : Math.sin(this.dockT * 0.09) * 0.07), d: L.fit ? L.fit / t / (freeW / this.h) : L.d * wide }; // fit: 横幅の半分がこの長さになる距離。塗り直し用で、揺らさない
    if (!this.shot) this.shot = { ...g }; else { const k = 1 - Math.exp(-dt * 3); for (const i in g) this.shot[i] += (g[i] - this.shot[i]) * k; }
    const c = this.shot; this.haze(c.d); this.cam.setViewOffset(this.w, this.h, inset / 2, 0, this.w, this.h);
    this.cam.position.set(c.x + Math.sin(c.a) * Math.cos(c.e) * c.d, c.y + Math.sin(c.e) * c.d, c.z - Math.cos(c.a) * Math.cos(c.e) * c.d); this.cam.up.set(0, 1, 0); this.cam.lookAt(c.x, c.y, c.z);
    this.cam.far = 3000; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); this.seaTex.offset.y += dt * 0.004;
    const px = this.cam.position.x, pz = this.cam.position.z, lx = c.x - px, lz = c.z - pz;
    for (const q of this.dry.userData.cranes) { // 寄った時、見る所の手前をふさぐクレーンは隠す
      const k = Math.max(0, Math.min(1, ((q.c.position.x - px) * lx + (q.c.position.z - pz) * lz) / (lx * lx + lz * lz))); q.c.visible = !L.fit && (!this.look || Math.hypot(px + lx * k - q.c.position.x, pz + lz * k - q.c.position.z) > 34);
      q.top.rotation.y = q.turn + Math.sin(this.dockT * 0.12 + q.i * 2) * 0.22;
    }
  }
  haze(d) { this.scene.fog.near = Math.max(420, d * 1.15); this.scene.fog.far = this.scene.fog.near + 1080; } // かすみは、艦より奥から始める
  dockCamera(dt, inset) {
    this.resize(); this.dockT = (this.dockT || 0) + dt;
    const freeW = Math.max(360, this.w - inset), D = Math.max(260, 146 / Math.tan(15 * Math.PI / 180) / (freeW / this.h)); this.haze(D); const a = 0.42 + Math.sin(this.dockT * 0.07) * 0.3, e = 0.34 + Math.sin(this.dockT * 0.045) * 0.05;
    this.cam.setViewOffset(this.w, this.h, inset / 2, 0, this.w, this.h);
    this.cam.position.set(Math.sin(a) * Math.cos(e) * D, Math.sin(e) * D, -Math.cos(a) * Math.cos(e) * D); this.cam.up.set(0, 1, 0); this.cam.lookAt(2, 24, 4);
    this.cam.far = 3000; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    for (const c of this.cranes) c.top.rotation.y = c.turn + Math.sin(this.dockT * 0.12 + c.i * 2) * 0.22;
    this.seaTex.offset.y += dt * 0.004;
  }
  // 移動経路の網を甲板に重ねて見せる
  showNet(on) {
    if (this.net) { this.scene.remove(this.net); this.net = null; } if (!on) return;
    const { nodes, links } = graph(), g = this.net = new THREE.Group(), v = q => new THREE.Vector3(q.x, 0.35, q.z);
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(links.flat().map(v)), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false })));
    g.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(nodes.map(v)), new THREE.PointsMaterial({ vertexColors: true, size: 7, sizeAttenuation: false, depthTest: false })));
    for (const o of g.children) { o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 3), 3)); o.renderOrder = 5; }
    this.netT = 0; this.scene.add(g);
  }
  paintNet(sim, sel, dt) {
    if ((this.netT -= dt) > 0) return; this.netT = 0.2;
    const st = sim.netState(sel), [lines, dots] = this.net.children, put = (o, kinds, each) => { const a = o.geometry.attributes.color, c = new THREE.Color(); kinds.forEach((k, i) => { c.set(NET[k]); for (let j = 0; j < each; j++) a.setXYZ(i * each + j, c.r, c.g, c.b); }); a.needsUpdate = true; };
    put(lines, st.links, 2); put(dots, st.nodes, 1);
  }
  // 発着艦の支障になる範囲を、甲板に網掛けで重ねる。list: zones() のうち見せるもの。物に on があれば塗りつぶし、なければ破線で囲む
  showZones(list, lv) {
    const key = JSON.stringify(list.map(o => [o.id, o.polys, o.hits.map(h => [h.x, h.z, !!h.on])])); if (key === this.zoneKey) return; this.zoneKey = key;
    const W = 240, H = 72, Z0 = -44, k = 8, X = x => (x + 120) * k, Z = z => (z - Z0) * k;
    if (!this.zone) {
      const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      this.zone = mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), 0, 0.22, Z0 + H / 2, this.scene); this.zone.castShadow = this.zone.receiveShadow = false; this.zone.renderOrder = 2;
    }
    this.zone.visible = list.length > 0; if (!list.length) return;
    const t = this.zone.material.map, q = t.image.getContext('2d'); q.clearRect(0, 0, W * k, H * k); q.save();
    q.beginPath(); [...rim(lv, 1).map(([x, z]) => [x, z + 3]), ...rim(lv, -1).reverse().map(([x, z]) => [x, -z - 1])].forEach(([x, z], i) => i ? q.lineTo(X(x), Z(z)) : q.moveTo(X(x), Z(z))); q.clip();
    for (const o of list) {
      const [r, g, b] = o.id === 'run' ? [255, 216, 77] : [255, 52, 40];
      // 重なった所が濃くならないよう、別の紙に描いてから貼る
      const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const s = c.getContext('2d'); s.fillStyle = `rgb(${r},${g},${b})`; for (const l of o.polys) { s.beginPath(); l.forEach(([x, z], i) => i ? s.lineTo(X(x), Z(z)) : s.moveTo(X(x), Z(z))); s.closePath(); s.fill(); }
      q.globalAlpha = o.id === 'run' ? 0.26 : 0.2; q.drawImage(c, 0, 0);
      if (o.id !== 'run') { s.globalCompositeOperation = 'source-in'; s.fillStyle = this.hatch(q, o.id === 'land' ? 1 : -1); s.fillRect(0, 0, W * k, H * k); q.globalAlpha = 0.8; q.drawImage(c, 0, 0); }
      q.globalAlpha = 1;
    }
    for (const o of list) for (const h of o.hits) {
      const c = o.id === 'run' ? '#ffd84d' : '#ff2a1c', a = [X(h.x - h.w - 0.6), Z(h.z - h.d - 0.6), (h.w + 0.6) * 2 * k, (h.d + 0.6) * 2 * k];
      if (h.on) { q.globalAlpha = 0.75; q.fillStyle = c; q.fillRect(...a); q.globalAlpha = 1; } q.strokeStyle = c; q.lineWidth = 5; q.setLineDash(h.on ? [] : [14, 9]); q.strokeRect(...a); q.setLineDash([]);
    }
    for (const o of list) { // 名前。艦首が画面の左なので、逆さに書く
      const [x, z] = o.id === 'land' ? [-62, lv.angle ? landZ(-62) : -11.5] : o.id === 'alert' ? [66, 6.5] : [34, runBand().line]; q.save(); q.translate(X(x), Z(z)); q.rotate(Math.PI); q.font = 'bold 34px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 8; q.strokeStyle = '#2a1210'; q.strokeText(o.name, 0, 0); q.fillStyle = '#fff'; q.fillText(o.name, 0, 0); q.restore();
    }
    q.restore(); t.needsUpdate = true;
  }
  hatch(q, dir) {
    const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d'); g.strokeStyle = '#ff3428'; g.lineWidth = 5;
    for (const o of [-24, 0, 24]) { g.beginPath(); g.moveTo(dir > 0 ? o : o + 24, 0); g.lineTo(dir > 0 ? o + 24 : o, 24); g.stroke(); } return q.createPattern(c, 'repeat');
  }
  // 発着艦を止めている機体や人車を、赤い輪で示す
  markCulprits(list) {
    this.rings ??= []; while (this.rings.length < list.length) { const o = mesh(this.ring.geometry, new THREE.MeshBasicMaterial({ color: 0xff2a1c, depthTest: false }), 0, 0.3, 0, this.scene); o.castShadow = o.receiveShadow = false; o.renderOrder = 4; this.rings.push(o); }
    this.rings.forEach((o, i) => { const q = list[i]; o.visible = !!q; if (q) { o.position.x = q.x; o.position.z = q.z; o.scale.setScalar(q.r || 1); } });
  }
  // 改装に合わせて艦を作り直し、前回の機体と車両を片付ける
  refit(lv) {
    for (const o of [...this.planes.values(), ...this.cars.values()]) this.scene.remove(o.g);
    this.planes.clear(); this.cars.clear(); this.scene.remove(this.hull); this.tex.dispose(); this.rackKey = this.upKey = null; this.ship(lv);
  }
  sea() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#2b5b74'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(120,175,195,.16)' : 'rgba(12,38,56,.2)'; g.lineWidth = 1 + Math.random() * 2;
      const x = 20 + Math.random() * 450, y = 10 + Math.random() * 490, l = 8 + Math.random() * 26;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 4, y + l / 2, x, y + l); g.stroke();
    }
    this.seaTex = new THREE.CanvasTexture(c); this.seaTex.wrapS = this.seaTex.wrapT = THREE.RepeatWrapping; this.seaTex.repeat.set(16, 16);
    this.seaTex.colorSpace = THREE.SRGBColorSpace;
    const s = this.water = mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.seaTex, roughness: 0.55 }), 0, -16, 0, this.scene);
    s.castShadow = false; s.receiveShadow = false;
    // 航跡
    this.foam = [];
    const fg = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
    for (let i = 0; i < 170; i++) {
      const f = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xe6f3f5, transparent: true, depthWrite: false }));
      f.userData = { k: Math.random(), side: i % 3 - 1, r: Math.random() - 0.5 }; this.scene.add(f); this.foam.push(f);
    }
  }
  ship(lv) {
    const g = this.hull = new THREE.Group(); this.scene.add(g);
    const outline = (h, w, tip) => {
      const s = new THREE.Shape();
      s.moveTo(-h, -w * 0.8); s.lineTo(-h + 8, -w); s.lineTo(h - tip, -w); s.quadraticCurveTo(h - tip * 0.3, -w * 0.7, h, -w * 0.15);
      s.lineTo(h, w * 0.15); s.quadraticCurveTo(h - tip * 0.3, w * 0.7, h - tip, w); s.lineTo(-h + 8, w); s.lineTo(-h, w * 0.8); return s;
    };
    const wells = LIFTS.filter(l => !l.edge), sides = LIFTS.filter(l => l.edge);
    const hole = (l, s) => { const h = new THREE.Path(), z = s * l.z, w = PAD.w / 2, d = PAD.d / 2; h.moveTo(l.x - w, z - d); h.lineTo(l.x + w, z - d); h.lineTo(l.x + w, z + d); h.lineTo(l.x - w, z + d); h.closePath(); return h; };
    // 甲板の縁。端の台の所は、台の内側の線まで切り欠く
    const brim = s => {
      let P = rim(lv, s); const at = x => { const i = Math.max(1, P.findIndex(q => q[0] >= x)), [a, u] = P[i - 1], [b, w] = P[i]; return u + (w - u) * (x - a) / (b - a || 1); };
      for (const l of sides) if (l.s === s) { const a = l.x - 6.2, b = l.x + 6.2, z = Math.abs(l.z) - PAD.d / 2 - 0.4, u = at(a), w = at(b); if (Math.max(u, w) - z < 0.2) continue; P = [...P.filter(q => q[0] < a), [a, u], [a, z], [b, z], [b, w], ...P.filter(q => q[0] > b)]; }
      return P;
    };
    // 張り出しを下から支える箱。内側に収めた台が下りる所は空ける
    const shelf = (x0, x1, h, y, z, d) => { let a = x0; for (const l of [...sides.filter(l => l.inset && l.z * z > 0 && l.x > x0 && l.x < x1).sort((p, q) => p.x - q.x), { x: x1 + 6.8 }]) { const b = Math.min(x1, l.x - 6.8); if (b - a > 1) box(b - a, h, d, M.hull, (a + b) / 2, y, z, g); a = l.x + 6.8; } };
    const body = outline(116, 12.5, 60); for (const l of wells) body.holes.push(hole(l, 1));
    const hull = mesh(new THREE.ExtrudeGeometry(body, { depth: 15, bevelEnabled: false }).rotateX(Math.PI / 2), M.hull, 0, -1.5, 0, g);
    hull.receiveShadow = false;
    // 飛行甲板。模様は1枚の絵として描く
    const c = document.createElement('canvas'); const port = lv.angle ? 42 : 16, wide = port + 24, k = 4096 / 240, H = Math.round(wide * k); // 張り出しまで含めた幅
    c.width = 4096; c.height = H; const q = c.getContext('2d');
    const X = x => (x + 120) * k, Z = z => (z + port) * k;
    q.fillStyle = '#8a7355'; q.fillRect(0, 0, 4096, H);
    for (let z = 0; z < H; z += 9) for (let x = -Math.random() * 200; x < 4096;) {
      const l = 120 + Math.random() * 160; q.fillStyle = `rgba(${Math.random() < 0.5 ? '45,30,18' : '205,180,140'},${Math.random() * 0.17})`; q.fillRect(x, z, l, 8); x += l + 2;
    }
    q.fillStyle = 'rgba(40,40,40,.55)'; for (let x = -110; x < 118; x += 24) q.fillRect(X(x), 0, 3, H);
    q.strokeStyle = '#e9e4d2'; q.lineWidth = 7; q.setLineDash([70, 45]);
    if (drawn('run')) { q.beginPath(); q.moveTo(X(-116), Z(runBand().line)); q.lineTo(X(118), Z(runBand().line)); q.stroke(); } q.setLineDash([]); // 滑走の線。発艦列のない艦には引かない
    const edge = (...a) => { q.beginPath(); a.forEach(([x, z], i) => i ? q.lineTo(X(x), Z(z)) : q.moveTo(X(x), Z(z))); q.stroke(); };
    for (const s of [-1, 1]) edge(...brim(s).map(([x, z]) => [x, s * (z - 0.9)]));
    if (lv.angle) {
      for (const o of [-8, 8]) edge([-104, landZ(-104) + o], [o < 0 ? 8 : 20, landZ(o < 0 ? 8 : 20) + o]);
      q.strokeStyle = '#ffd84d'; q.setLineDash([60, 40]); edge([-108, landZ(-108)], [14, landZ(14)]); q.setLineDash([]); q.strokeStyle = '#e9e4d2';
    }
    for (const z of [lv.cat && SPOTS.C.z, lv.cat2 && SPOTS.C2.z]) if (z) { q.fillStyle = '#23292c'; q.fillRect(X(103), Z(z - 0.5), 17 * k, k); q.fillStyle = '#e0ac2c'; for (let x = 104; x < 119; x += 4) q.fillRect(X(x), Z(z - 1.4), 2 * k, 5); }
    q.strokeStyle = 'rgba(25,25,25,.85)'; q.lineWidth = 4;
    for (let x = -92; x <= -64; x += 7) { q.beginPath(); const z = lv.angle ? landZ(x) : -2; q.moveTo(X(x - (lv.angle ? 1.2 : 0)), Z(z - (lv.angle ? 7.5 : 11))); q.lineTo(X(x + (lv.angle ? 1.2 : 0)), Z(z + (lv.angle ? 7.5 : 11))); q.stroke(); }
    for (const s of Object.values(SPOTS)) {
      if (['below', 'edge'].includes(s.role) || !s.need.every(n => lv[n])) continue;
      q.strokeStyle = '#f3efe0'; q.lineWidth = 6;
      if (s.role === 'run') { q.save(); q.translate(X(s.x), Z(s.z - 6.2)); q.rotate(Math.PI); q.fillStyle = '#f3efe0'; q.font = 'bold 46px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(s.mark, 0, 0); q.restore(); }
      const w = 5.7, d = 4; for (const a of [-1, 1]) for (const b of [-1, 1]) {
        q.beginPath(); q.moveTo(X(s.x + a * w - a * 2.5), Z(s.z + b * d)); q.lineTo(X(s.x + a * w), Z(s.z + b * d)); q.lineTo(X(s.x + a * w), Z(s.z + b * d - b * 2)); q.stroke();
      }
    }
    const tex = this.tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const top = mat(0xffffff, { map: tex, roughness: 0.95 });
    // エレベーターの穴を抜いた甲板
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1 / 240, 1 / wide); tex.offset.set(0.5, 24 / wide);
    const dk = new THREE.Shape([...brim(1).map(([x, z]) => new THREE.Vector2(x, -z)), ...brim(-1).reverse().map(([x, z]) => new THREE.Vector2(x, z))]); for (const l of wells) dk.holes.push(hole(l, -1));
    mesh(new THREE.ExtrudeGeometry(dk, { depth: 1.5, bevelEnabled: false }).rotateX(-Math.PI / 2), [top, M.steel], 0, -1.5, 0, g);
    this.pads = LIFTS.map(l => {
      const e = new THREE.Group(), y = l.edge ? 0.03 : 0.02, b = l.edge ? 0.4 : 0.5; e.position.set(l.x, 0, l.z); g.add(e);
      for (const s of [-1, 1]) { box(PAD.w - 0.6, 0.05, 0.35, M.yellow, 0, y, s * (PAD.d / 2 - b), e); box(0.35, 0.05, PAD.d - 0.6, M.yellow, s * (PAD.w / 2 - b), y, 0, e); }
      if (!l.edge) { box(PAD.w + 1, 0.4, PAD.d + 1, M.dark, l.x, -9.5, l.z, g); box(PAD.w - 0.3, 0.6, PAD.d - 0.3, mat(0x7d6a50), 0, -0.3, 0, e); return e; }
      // 端の台。船体の横の柱に沿って上下する。船体から離れた台には、つなぎの箱を足す
      box(PAD.w, 0.8, PAD.d, mat(0x7d6a50), 0, -0.4, 0, e); for (const x of [-4, 4]) box(0.8, 1.4, PAD.d, M.steel, x, -1.4, 0, e);
      const z = Math.abs(l.z) - PAD.d / 2; if (z > 17) box(13.6, 9, z - 12, M.hull, l.x, -6.2, l.s * (z + 11.4) / 2, g);
      for (const x of [-6.6, 6.6]) box(0.9, 12, 1.4, M.steel, l.x + x, -6, l.s * (z + 0.1), g); box(PAD.w, 8.5, 0.6, M.dark, l.x, -7, l.s * Math.max(12.9, z > 17 ? z - 0.7 : 0), g);
      return e;
    });
    if (lv.angle) { box(112, 4, 8, M.hull, -42, -3.6, -19, g); box(64, 3, 8, M.hull, -18, -3, -27, g); }
    if (lv.wide) shelf(-107, -55, 4, -3.6, 17.5, 4); if (lv.sponson) { shelf(29, 98, 4, -3.6, -16.5, 8); shelf(31, 96, 2.6, -2.9, -23, 6); }
    // カタパルトの先に突き出した、引き綱(ブライドル)の受け具。射出した機体から外れた綱を受け止める
    this.horns = [['C', lv.cat], ['C2', lv.cat2]].filter(a => a[1]).map(([k]) => {
      const h = new THREE.Group(); h.position.set(119, -0.8, SPOTS[k].z); h.rotation.z = -0.2; g.add(h);
      const s = new THREE.Shape(); s.moveTo(0, -1.5); s.lineTo(9, -0.6); s.lineTo(9, 0.6); s.lineTo(0, 1.5);
      mesh(new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false }).rotateX(-Math.PI / 2), M.steel, 0, -0.35, 0, h); box(8.6, 0.12, 0.5, M.yellow, 4.4, 0.42, 0, h);
      const c = new THREE.Group(); h.add(c); for (const z of [-0.75, 0.75]) box(0.16, 3.6, 0.16, M.dark, 7.6, -1.5, z, c); box(0.16, 0.16, 1.7, M.dark, 7.6, 0.55, 0, c); box(0.16, 0.16, 1.7, M.dark, 7.6, -3.3, 0, c); // 掛かった綱
      return { k, c };
    });
    this.lsoStand(lv, g);
    // 艦橋(右舷)と張り出し
    box(78, 1.5, 11, M.steel, 28, -0.8, 21, g); box(74, 7, 9, M.hull, 28, -4.8, 20, g);
    box(30, 6, 7, M.steel, 22, 3, 21.5, g); box(18, 5, 6, M.steel, 26, 8, 21.5, g); box(12, 3, 7, M.steel, 29, 12, 21.5, g);
    box(12.2, 1, 7.2, M.dark, 29, 12.3, 21.5, g);
    const st = mesh(new THREE.CylinderGeometry(2.6, 3, 8, 20), M.steel, 14, 10, 21.5, g); st.scale.x = 1.6;
    const cap = mesh(new THREE.CylinderGeometry(2.65, 2.65, 1, 20), M.dark, 14, 14.3, 21.5, g); cap.scale.x = 1.6;
    mesh(new THREE.CylinderGeometry(0.3, 0.5, 14, 8), M.steel, 25, 18, 21.5, g); box(0.5, 0.5, 8, M.steel, 25, 21, 21.5, g);
    this.radar = box(5, 2, 0.4, M.dark, 25, 25.5, 21.5, g);
    for (const x of GUNS) { mesh(new THREE.CylinderGeometry(2, 2.3, 1.6, 14), M.steel, x, 0.8, 22, g); for (const z of [-0.6, 0.6]) box(0.3, 0.3, 5, M.dark, x + z, 2.2, 23.5, g); }
    for (let x = lv.angle ? 50 : -90; x <= 90; x += 20) if (!lv.sponson && !sides.some(l => l.s < 0 && Math.abs(l.x - x) < 11.5) && !(MAG.z < -12 && Math.abs(MAG.x - x) < 10)) { box(9, 0.6, 3, M.steel, x, -1.8, -17, g); mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.3, 10), M.dark, x, -0.9, -17.3, g); }
    // 弾の置き場
    const a = this.mag = new THREE.Group(); a.position.set(MAG.x, 0, MAG.z); g.add(a); this.rack = new THREE.Group(); a.add(this.rack);
    box(MAG.w, 0.06, MAG.d, M.steel, 0, 0.03, 0, a); for (const s of [-1, 1]) { box(MAG.w, 0.1, 0.25, M.yellow, 0, 0.06, s * (MAG.d / 2 - 0.12), a); box(0.25, 0.1, MAG.d, M.yellow, s * (MAG.w / 2 - 0.12), 0.06, 0, a); }
    box(2.1, 0.06, 2.9, M.dark, MAG.w / 2 - 1.4, 0.07, 0, a); this.rising = new THREE.Group(); this.rising.position.x = MAG.w / 2 - 1.4; a.add(this.rising); // 揚弾機の口。弾がここから上がってくる
    if (MAG.out) { const s = Math.sign(MAG.z), w = deckHalf(lv, s, MAG.x, MAG.w / 2); box(MAG.w + 0.6, 0.6, MAG.d + 0.6, M.steel, 0, -0.34, 0, a); for (const x of [-3, 3]) { const b = box(0.5, 0.5, 5.5, M.steel, MAG.x + x, -2.4, s * (w + 1), g); b.rotation.x = -s * 0.7; } }
// 縁の給油口。給油班は、一番近い所から機体までホースを引く
    this.taps = []; for (const s of [-1, 1]) for (let x = -100; x <= 100; x += 10) { if (sides.some(l => l.s === s && Math.abs(l.x - x) < 7.5) || (MAG.z * s > 9 && Math.abs(MAG.x - x) < 6)) continue; const z = s * (deckHalf(lv, s, x, 1) + 0.1); this.taps.push({ x, z }); box(1.4, 0.7, 0.8, M.red, x, -0.15, z, g); }
    // 発着艦の可否を示す灯火
    this.lamp = mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff4433 }), -112, 1.5, 15, g);
  }
  // 給油中のホース。縁の給油口から機体へ伸びる
  hose(o, v, dt) {
    if (v.state !== 'work') { if (o.hose) { this.hull.remove(o.hose); o.hose.geometry.dispose(); o.hose = null; } return; }
    if (!o.hose) {
      const p = v.job.p, t = this.taps.reduce((a, b) => Math.hypot(b.x - v.x, b.z - v.z) < Math.hypot(a.x - v.x, a.z - v.z) ? b : a), at = (x, y, z) => new THREE.Vector3(x, y, z), ex = (v.x + p.x) / 2, ez = (v.z + p.z) / 2, bend = (v.id.charCodeAt(4) % 2 ? 1 : -1) * 1.6;
      const c = new THREE.CatmullRomCurve3([at(t.x, 0.2, t.z), at(t.x * 0.65 + v.x * 0.35 + bend, 0.16, t.z * 0.65 + v.z * 0.35), at(t.x * 0.3 + v.x * 0.7 - bend, 0.16, t.z * 0.3 + v.z * 0.7), at(v.x, 0.5, v.z), at(ex, 1.7, ez)]);
      o.hose = mesh(new THREE.TubeGeometry(c, 40, 0.16, 6), M.dark, 0, 0, 0, this.hull); o.out = 0;
    }
    o.out = Math.min(1, o.out + dt * 1.4); o.hose.geometry.setDrawRange(0, Math.ceil(40 * o.out) * 36);
  }
  shell(l, x, y, g) { return l === 'bomb' ? mesh(new THREE.CapsuleGeometry(0.4, 1.8, 4, 8).rotateX(Math.PI / 2), M.green, x, y, 0, g) : box(0.8, 0.8, 1.8, M.yellow, x, y, 0, g); }
  // 艦尾左舷の着艦信号士官(LSO)の台。斜めの着艦帯があれば、その縁に沿って置き、鏡式の誘導灯も並べる
  lsoStand(lv, g) {
    const at = (x, w, d) => { const o = new THREE.Group(), a = lv.angle ? 0.147 : 0; o.position.set(x, -1.3, (lv.angle ? -26.5 - (x + 104) * 0.148 : -16) - (d / 2 + 0.2)); o.rotation.y = a; g.add(o); box(w, 0.35, d, M.steel, 0, 0, 0, o); for (const q of [-w * 0.35, w * 0.35]) { const b = box(0.5, 0.5, d + 3, M.steel, q, -1.9, 1.4, o); b.rotation.x = 0.55; } return o; };
    const net = mat(0x3c4447), aft = lv.angle && LIFTS.find(l => l.s < 0 && l.x < 0), o = at(aft ? aft.x + 12 : lv.angle ? -97 : -109, 9, 5.5);
    box(0.25, 3.6, 5.2, M.dark, 3.6, 1.9, 0, o); for (const z of [-2.5, 0, 2.5]) box(0.35, 4, 0.3, M.steel, 3.75, 2, z, o); // 風よけの幕。艦首側に立てる
    const n = new THREE.Group(); n.position.set(0, -0.1, -2.75); n.rotation.x = -0.3; o.add(n); // 落下防止の網。飛び込んで逃げる
    for (let x = -4.5; x <= 4.5; x += 0.75) box(0.09, 0.09, 3.4, net, x, 0, -1.7, n); for (let z = 0; z <= 3.4; z += 0.68) box(9, 0.09, 0.09, net, 0, 0, -z, n); box(9.2, 0.2, 0.2, M.steel, 0, 0, -3.4, n);
    const man = this.lso = new THREE.Group(); man.position.set(-1.6, 0.2, 0.6); man.scale.setScalar(1.35); o.add(man);
    const body = mat(0xe8632c), bat = new THREE.MeshBasicMaterial({ color: 0xff7a2a, side: THREE.DoubleSide });
    for (const z of [-0.18, 0.18]) box(0.24, 0.8, 0.24, M.dark, 0, 0.4, z, man); mesh(new THREE.CapsuleGeometry(0.33, 0.55, 4, 10), body, 0, 1.15, 0, man); mesh(new THREE.SphereGeometry(0.25, 10, 8), M.white, 0, 1.85, 0, man);
    this.arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(0, 1.45, s * 0.3); man.add(a); box(0.16, 0.16, 0.95, body, 0, 0, s * 0.48, a); mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 14).rotateZ(Math.PI / 2), bat, -0.05, 0, s * 1.3, a); return { a, s, r: -1.2 }; });
    for (const [x, z, m] of [[1.6, -1.2, M.white], [2.2, 1.1, M.green]]) { mesh(new THREE.CapsuleGeometry(0.36, 1.1, 3, 8), m, x, 1.1, z, o); mesh(new THREE.SphereGeometry(0.32, 8, 6), M.white, x, 2.2, z, o); } // 控えの士官と記録係
    this.waveT = 0; this.waveN = 0; this.mirror = null;
    if (lv.angle) { // 鏡式の誘導灯。緑の基準灯の間に、機体の高さを示す橙の光が映る
      const m = at(-58, 7, 3.4), glow = c => new THREE.MeshBasicMaterial({ color: c }); box(0.5, 2.6, 2, M.steel, 0.3, 1.6, 0, m); box(0.2, 2.2, 1.6, M.glass, -0.05, 1.7, 0, m);
      for (const s of [-1, 1]) { box(0.3, 0.25, 2.2, M.dark, 0.1, 1.7, s * 2.1, m); for (let i = 0; i < 4; i++) mesh(new THREE.SphereGeometry(0.2, 8, 6), glow(0x3dff8a), -0.2, 1.7, s * (1.3 + i * 0.52), m).castShadow = false; }
      const ball = mesh(new THREE.SphereGeometry(0.32, 10, 8), glow(0xffb02e), -0.35, 1.7, 0, m), red = [-1, 1].map(s => mesh(new THREE.SphereGeometry(0.3, 8, 6), glow(0xff3b2e), -0.2, 2.9, s * 0.8, m)); this.mirror = { ball, red };
    }
  }
  // LSO の合図。進入中は両腕を水平に広げ、着艦やり直しでは頭上で振る
  signal(sim, dt, now) {
    this.lso.visible = !this.dock;
    if (sim.stats.waveoff > this.waveN) this.waveT = 3.5; this.waveN = sim.stats.waveoff; this.waveT = Math.max(0, this.waveT - dt);
    const p = sim.planes.find(p => p.state === 'approach'), k = p ? p.t / TIMES.approach : 0;
    for (const o of this.arms) {
      const want = this.waveT ? 1.15 + Math.sin(now * 11) * 0.4 : p ? Math.sin(now * 1.7) * 0.13 * o.s * (1 - k) : -1.2; // 傾きの直しを、機体が近づくほど小さく
      o.r += (want - o.r) * Math.min(1, dt * 9); o.a.rotation.x = -o.s * o.r;
    }
    if (this.mirror) { this.mirror.ball.position.y = 1.7 + (p ? Math.sin(now * 1.3) * 0.7 * (1 - k) : 0); this.mirror.ball.visible = !!p; for (const r of this.mirror.red) r.visible = this.waveT > 0 && Math.floor(now * 5) % 2 === 0; }
  }
  makePlane(id, rank) {
    const band = rank ? mat(RANKS[rank].color) : M.white;
    const g = new THREE.Group(), P = new THREE.Group(); g.add(P); P.position.y = 1.9;
    const prof = [[0, -5.2], [0.25, -5], [0.55, -3], [0.95, 0], [1.05, 2.5], [0.95, 4], [0.45, 4.5], [0, 4.6]].map(a => new THREE.Vector2(...a));
    mesh(new THREE.LatheGeometry(prof, 14).rotateZ(-Math.PI / 2), M.body, 0, 0, 0, P);
    mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.7, 14).rotateZ(-Math.PI / 2), band, 3.2, 0, 0, P);
    const can = mesh(new THREE.SphereGeometry(0.7, 12, 8), M.glass, 0.6, 0.95, 0, P); can.scale.set(2, 0.9, 0.8);
    box(2.4, 0.22, 5.2, M.body, 1, -0.4, 0, P);
    const tips = [-1, 1].map(s => {
      const w = new THREE.Group(); w.position.set(1, -0.35, s * 2.5); P.add(w);
      const sh = new THREE.Shape(); sh.moveTo(1.2, 0); sh.lineTo(0.7, 3.2); sh.quadraticCurveTo(0, 4, -0.7, 3.3); sh.lineTo(-1.2, 0);
      const e = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false }).rotateX(Math.PI / 2);
      const m = mesh(e, M.body, 0, 0.1, 0, w); if (s < 0) { e.scale(1, -1, -1); m.material = M.body.clone(); m.material.side = THREE.DoubleSide; }
      const disc = mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.05, 18), M.white, 0, 0.14, s * 2, w); disc.castShadow = false;
      return { w, s };
    });
    box(1.4, 0.15, 4.4, M.body, -4.3, 0.2, 0, P);
    const fin = new THREE.Shape(); fin.moveTo(-0.9, 0); fin.lineTo(-0.8, 1.7); fin.lineTo(0, 1.8); fin.lineTo(1, 0);
    mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.15, bevelEnabled: false }), rank ? band : M.body, -4.3, 0.3, -0.07, P);
    const gear = new THREE.Group(); P.add(gear);
    for (const z of [-1.6, 1.6]) { box(0.2, 1.3, 0.2, M.steel, 1.8, -0.9, z, gear); mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12).rotateX(Math.PI / 2), M.dark, 1.8, -1.5, z, gear); }
    const prop = mesh(new THREE.CircleGeometry(1.8, 24).rotateY(Math.PI / 2), M.prop, 4.7, 0, 0, P); prop.castShadow = false;
    const blade = new THREE.Group(); blade.position.x = 4.65; P.add(blade); box(0.1, 3.5, 0.25, M.dark, 0, 0, 0, blade); box(0.1, 0.25, 3.5, M.dark, 0, 0, 0, blade);
    const bombs = new THREE.Group(); P.add(bombs);
    for (const z of [-1.7, 0, 1.7]) mesh(new THREE.CapsuleGeometry(0.3, 1.3, 4, 8).rotateZ(Math.PI / 2), M.green, 1.2, -0.95, z, bombs);
    // 射出の時に、甲板の溝を走る金具と胴体の下をつなぐ引き綱
    const bridle = new THREE.Group(); g.add(bridle); box(1.2, 0.3, 0.7, M.steel, 6.4, 0.2, 0, bridle);
    for (const s of [-1, 1]) { const a = new THREE.Vector3(1.6, 1.3, s * 1.5), b = new THREE.Vector3(6.3, 0.35, 0), m = box(0.16, 0.16, a.distanceTo(b), M.dark, 0, 0, 0, bridle); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize()); }
    this.scene.add(g); return { g, P, bridle, tips, gear, prop, blade, bombs, yaw: 0, px: null };
  }
  makeCar(v) {
    const g = new THREE.Group(), wheels = (l, w) => { for (const x of [-l, l]) for (const z of [-w, w]) mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 10).rotateX(Math.PI / 2), M.dark, x, 0.45, z, g); };
    let load = null;
    if (v.kind === 'fuel') { for (const [x, z] of [[1, 0], [-0.7, 0.9], [-0.7, -0.9]]) { mesh(new THREE.CapsuleGeometry(0.3, 0.9, 3, 8), M.fuel, x, 0.8, z, g); mesh(new THREE.SphereGeometry(0.27, 8, 6), M.white, x, 1.7, z, g); } mesh(new THREE.TorusGeometry(0.55, 0.16, 6, 16).rotateX(Math.PI / 2), M.dark, -0.5, 0.2, 0, g); }
    else if (v.tow) { box(3, 0.8, 1.7, M.yellow, 0.6, 0.9, 0, g); box(0.5, 0.7, 1.4, M.dark, 1.2, 1.6, 0, g); mesh(new THREE.CapsuleGeometry(0.28, 0.8, 3, 8), M.white, 0.3, 1.8, 0, g); box(2, 0.15, 0.15, M.steel, -1.8, 0.7, 0, g); for (const x of [-0.4, 1.6]) for (const z of [-0.8, 0.8]) mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 10).rotateX(Math.PI / 2), M.dark, x, 0.45, z, g); }
    else if (v.kind === 'push') for (const [x, z] of [[-0.3, -0.9], [0, 0], [-0.3, 0.9], [-2.4, -2.2], [-2.4, 2.2], [-2.9, -3.1], [-2.9, 3.1]]) { mesh(new THREE.CapsuleGeometry(0.3, 0.9, 3, 8), M.yellow, x, 0.8, z, g); mesh(new THREE.SphereGeometry(0.27, 8, 6), M.white, x, 1.7, z, g); }
    else {
      box(2.6, 0.3, 1.4, M.steel, 0, 0.7, 0, g); wheels(0.9, 0.7);
      load = { bomb: mesh(new THREE.CapsuleGeometry(0.4, 1.6, 4, 8).rotateZ(Math.PI / 2), M.green, 0, 1.2, 0, g), gun: box(1.6, 0.7, 1, M.yellow, 0, 1.2, 0, g) };
      for (const [x, z] of [[-1.9, 0.5], [-1.9, -0.5], [1.9, 0.6]]) { mesh(new THREE.CapsuleGeometry(0.28, 0.9, 3, 8), M.red, x, 0.8, z, g); mesh(new THREE.SphereGeometry(0.26, 8, 6), M.white, x, 1.7, z, g); }
    }
    this.scene.add(g); return { g, load, yaw: 0, px: v.x, pz: v.z };
  }
  resize() {
    const w = innerWidth, h = innerHeight; if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = w / h;
    this.cam.setViewOffset(w, h, 0, 0, w, h);
  }
  // 画面の空き領域(左の甲板部分)に船が収まる距離を取る
  camera(dt, inset) {
    this.resize();
    const goal = this.angle; this.curAngle += (goal - this.curAngle) * Math.min(1, dt * 8);
    const freeW = Math.max(320, this.w - inset), t = Math.tan(15 * Math.PI / 180);
    const fit = 284 / 2 / (t * freeW / this.h), D = fit / this.zoom + 10, a = this.curAngle * Math.PI / 180;
    // 左舷側から見るので、艦首は画面の左。中心をパネルの分だけずらす
    const shift = inset / 2 * (2 * t * D / this.h), cx = -shift - 9 + this.pan;
    this.cam.position.set(cx, Math.sin(a) * D, -Math.cos(a) * D + 3); this.cam.up.set(0, 0, 1); this.cam.lookAt(cx, 0, 3);
    this.cam.far = D * 5; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }
  project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h }; }
  // 画面の点が、甲板の面のどこに当たるか
  deckAt(px, py) { const o = this.cam.position, v = new THREE.Vector3(px / this.w * 2 - 1, 1 - py / this.h * 2, 0.5).unproject(this.cam).sub(o), k = -o.y / v.y; return { x: o.x + v.x * k, z: o.z + v.z * k }; }
  planePos(p, now) {
    if (p.state === 'hold') { const a = now * 0.35 + p.id * 0.785; return { x: Math.cos(a) * 60, y: 28 + p.id * 2, z: 68 + Math.sin(a) * 16, yaw: -a - Math.PI / 2, roll: 0.35 }; }
    if (p.state === 'approach') { const k = p.t / TIMES.approach, e = 1 - k; return { x: -82 - 230 * e, y: 32 * e ** 1.3, z: landZ(-82 - 230 * e) + (landZ(0) === DECK.line ? 45 * Math.max(0, e - 0.35) : 0), yaw: landZ(0) === DECK.line ? 0 : 0.149, roll: Math.sin(now * 2.3) * 0.08 * e }; }
    if (p.state === 'air') { const k = p.t; return { x: 128 + k * 45, y: Math.max(-1, k * 5 - 3) + 1, z: p.z, yaw: 0, roll: 0, hide: k > 5 }; }
    return { x: p.x, y: p.state === 'lift' ? -8 * (this.down?.get(p.id) || 0) : 0, z: p.z, yaw: null, roll: 0, hide: ['lost', 'hangar'].includes(p.state) };
  }
  // 道筋に沿って破線を並べ、終点に矢印を置く
  drawRoute(from, pts, color, width, len, gap, flow) {
    const c = new THREE.Color(color), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const put = (x, z, a, l, w) => {
      if (this.dashN >= 1500) return;
      m.compose(new THREE.Vector3(x, 0.25, z), q.setFromAxisAngle(up, a), new THREE.Vector3(l, 1, w));
      this.dash.setMatrixAt(this.dashN, m); this.dash.setColorAt(this.dashN++, c);
    };
    let at = from, carry = flow % (len + gap), ang = 0;
    for (const to of pts) {
      const dx = to.x - at.x, dz = to.z - at.z, L = Math.hypot(dx, dz); if (L < 0.01) continue;
      ang = Math.atan2(-dz, dx); let s = carry;
      for (; s < L; s += len + gap) { const e = Math.min(L, s + len), k = (s + e) / 2 / L; put(at.x + dx * k, at.z + dz * k, ang, e - s, width); }
      carry = s - L; at = to;
    }
    for (const t of [-1, 1]) { const a = ang + t * 0.7; put(at.x - Math.cos(a) * 1.8, at.z + Math.sin(a) * 1.8, a, 4, width * 1.2); }
  }
  // 予約の線は通路の中で機体ごとに少しずらし、重なっても見分けられるようにする
  aside(p, pts) { return pts.map((q, i) => i < 2 ? { x: q.x, z: q.z + (p.id - 3) * (q.z < -9 ? 0.4 : 1.1) } : q); }
  // 台の上か、台を使っている機体なら、その台の位置
  liftAt(sim, p) { return (sim.padOf(p) || (p.state === 'lift' && sim.liftOf(p)))?.at || null; }
  // 線の始点。格納庫からは、今動かしたら使う台。もう呼んだ後なら、その台
  origin(sim, p, spot, dest) { return spot?.[0] === 'H' && dest[0] !== 'H' ? (p.state === 'hangar' && sim.liftOf(p) || sim.liftFor(p, dest).l).at : SPOTS[spot]; }
  routes(sim, now, preview) {
    this.dashN = 0;
    for (const p of sim.planes) {
      if (p.state === 'lost') continue;
      const deck = p.state === 'deck';
      let from = this.liftAt(sim, p) ? this.liftAt(sim, p) : p.spot ? SPOTS[p.spot] : STOP, first = true, below = p.state === 'hangar';
      for (const op of p.ops) {
        if (op.kind !== 'move') continue;
        const d = SPOTS[op.dest]; if (below) from = this.origin(sim, p, 'H', op.dest);
        if (op.state === 'moving') this.drawRoute(p, corners(p, p.path), p.taxi ? 0x5fe0ff : 0xffd84d, 1.1, 3, 1.6, now * 6);
        else if (!preview || preview.id === p.id) this.drawRoute(from, this.aside(p, routePoints(from, d)), deck && first && p.why ? 0xff7a50 : 0xf4f1e4, 0.55, 1.6, 2.2, 0);
        from = d; first = false; below = op.dest[0] === 'H';
      }
    }
    if (preview) {
      const p = sim.plane(preview.id), planned = p.ops.some(o => o.state === 'moving') ? p : this.origin(sim, p, sim.plannedSpot(p), preview.spot) || this.liftAt(sim, p) || STOP, d = SPOTS[preview.spot];
      if (planned !== d) this.drawRoute(planned, routePoints(planned, d), d.x > planned.x ? 0x5fe0ff : 0xffd84d, 1.1, 2.4, 1.6, now * 6);
    }
    this.dash.count = this.dashN; this.dash.instanceMatrix.needsUpdate = true; if (this.dash.instanceColor) this.dash.instanceColor.needsUpdate = true;
  }
  render(sim, sel, dt, now, simDt, inset, preview) {
    sim.lifts.forEach((l, i) => { if (this.pads[i]) this.pads[i].position.y = -8 * l.y; }); this.down = new Map(sim.lifts.filter(l => l.user).map(l => [l.user.id, l.y]));
    this.routes(sim, now, preview); if (this.net) { this.net.visible = !this.dock; if (!this.dock) this.paintNet(sim, sel, dt); }
    if (this.dock === 'dock') this.dryCamera(dt, inset); else if (this.dock) this.dockCamera(dt, inset); else this.camera(dt, inset);
    this.radar.rotation.y += dt * 1.5; this.seaTex.offset.x += simDt * 0.1;
    for (const f of this.foam) {
      const u = f.userData; u.k += simDt * 0.07; if (u.k > 1) { u.k -= 1; u.r = Math.random() - 0.5; }
      const x = 112 - u.k * 330, back = x < -110;
      const z = back ? u.r * 34 + u.side * 6 : (u.side || 1) * (13 * Math.min(1, u.k * 6 + 0.1) + u.k * 9 + u.r * 3);
      f.position.set(x, -15.7, z); f.scale.setScalar(1.5 + u.k * 4); f.material.opacity = 0.5 * (1 - u.k);
    }
    this.lamp.material.color.setHex(sim.accept ? (sim.landingBlock(true) ? 0xffcc33 : 0x44ff77) : 0xff4433);
    for (const p of sim.planes) {
      let o = this.planes.get(p.id); if (!o) this.planes.set(p.id, o = this.makePlane(p.id, p.rank));
      const q = this.planePos(p, now); o.g.visible = !q.hide && !this.look?.fit; o.g.position.set(q.x, q.y, q.z);
      if (q.yaw === null) { // 移動中は進む向きに機首を振る(後退時は尾部から)
        let want = 0;
        if (o.px !== null && simDt > 0 && !p.spot && (p.phase !== 'run' || p.curve)) { const dx = p.x - o.px, dz = p.z - o.pz; if (Math.hypot(dx, dz) > 1e-4 && Math.hypot(dx, dz) < 3) want = Math.atan(-dz / (Math.abs(dx) < 1e-5 ? 1e-5 : dx)); }
        // 端の台では、機首を甲板の内側へ向けて載る
        const on = p.state === 'lift' ? sim.liftOf(p) : sim.padOf(p) || sim.docking(p) || (!p.spot && !p.arrived && p.state === 'deck' && Math.abs(p.x - o.px) < 0.01 && sim.lifts.find(l => l.edge && Math.abs(p.x - l.at.x) < 0.3 && (l.at.z - p.z) * l.at.s < 26)), side = on?.edge && on.at.s;
        if (side) { want = side * Math.PI / 2; if (o.hid) o.yaw = want; } else if (p.state === 'deck' && !p.taxi) want = Math.max(-0.9, Math.min(0.9, want)); // 横へ押すときに真横は向かない
        o.yaw += (want - o.yaw) * Math.min(1, simDt * 2.5); o.px = p.x; o.pz = p.z; o.g.rotation.set(0, o.yaw, 0); o.hid = q.hide;
      } else { o.yaw = 0; o.px = null; o.g.rotation.set(q.roll, q.yaw, 0, 'YXZ'); }
      const fly = !!p.taxi || !['deck', 'lost', 'lift', 'hangar'].includes(p.state), wing = ['air', 'hold', 'approach', 'rollout'].includes(p.state) ? 1 : p.wing;
      for (const t of o.tips) t.w.rotation.x = -t.s * (1 - wing) * 1.75;
      o.bridle.visible = p.state === 'launch' && p.cat && p.x < 113.5;
      o.gear.visible = !['hold'].includes(p.state); o.prop.visible = fly; o.blade.visible = !fly; o.bombs.visible = p.load === 'bomb';
      if (sel === p.id) { this.ring.visible = !q.hide; this.ring.position.set(q.x, q.y + 0.3, q.z); }
    }
    for (const h of this.horns) h.c.visible = sim.catT[h.k] > TIMES.reload - 8 && sim.catT[h.k] < TIMES.reload - 0.9;
    this.signal(sim, simDt, now);
    if (!sel) this.ring.visible = false;
    for (const v of sim.vehicles) {
      if (v.below) continue;
      let o = this.cars.get(v.id); if (!o) this.cars.set(v.id, o = this.makeCar(v));
      const dx = v.x - o.px, dz = v.z - o.pz;
      if (v.state === 'moving') o.yaw = this.planes.get(v.job.p.id).yaw; else if (v.state === 'hook') o.yaw = Math.abs(v.z - v.job.p.z) > 1 ? this.planes.get(v.job.p.id).yaw : 0;
      else if (Math.hypot(dx, dz) > 0.01) o.yaw = Math.atan2(-dz, dx);
      o.px = v.x; o.pz = v.z; o.g.position.set(v.x, 0, v.z); o.g.rotation.y = o.yaw;
      if (v.kind === 'fuel') this.hose(o, v, dt);
      if (o.load) { o.load.bomb.visible = v.carry === 'bomb'; o.load.gun.visible = v.carry === 'gun'; }
    }
    const key = sim.rack.join(); if (key !== this.rackKey) {
      this.rackKey = key; this.rack.clear();
      sim.rack.forEach((l, i) => this.shell(l, -3.4 + i * (sim.rackMax > 4 ? 0.95 : 1.4), 0.6, this.rack));
    }
    // 揚げている弾。下から上がってくる
    const up = sim.hoist.slice(0, sim.shafts), key2 = up.join(); if (key2 !== this.upKey) { this.upKey = key2; this.rising.clear(); up.forEach((l, i) => this.shell(l, (i - (up.length - 1) / 2) * 0.68, 0, this.rising).scale.setScalar(up.length > 2 ? 0.7 : 0.8)); }
    this.rising.children.forEach((o, i) => { o.position.y = -1.4 + 2 * Math.min(1, (sim.hoistT[i] || 0) / LOADS[up[i]].hoist); });
    this.r.render(this.scene, this.cam);
  }
}
