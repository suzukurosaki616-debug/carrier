// 3D表示。sim の状態を読むだけで、書き換えない。
import * as THREE from './lib/three.module.min.js';
import { Squad } from './squad.js';
import { SPOTS, drawn, runBand, STOP, LIFTS, PAD, MAG, GUNS, LOADS, deckHalf, rim, DECK, TIMES, routePoints, landZ } from './sim.js';
import { graph } from './paths.js';
import { buildDock } from './dock.js';
import { buildPlane, spread } from './planes.js';
import { Kit } from './kit.js';
import { asMesh, place, truck, pile, crane, warehouse, lampPost, bollard } from './props.js';
import { deckMaterial, wear, padTop } from './deck.js';
import { island, edges, tap, flank, lampStand } from './ship.js';
import { Towbar } from './tow.js';
import { Arrest } from './arrest.js';
import { CatCrew } from './catapult.js';
import { person, cart, tractor, bombShell, ammoBox, hoseCoil } from './people.js';
import { buildHangar, STANDS, ROW, ROWS } from './hangar.js';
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
    this.angle = 60; this.zoom = 1; this.pan = this.panZ = 0; this.curAngle = 60;
    this.scene.add(this.sky = new THREE.HemisphereLight(0xdcefff, 0x3a4c55, 1.5));
    const sun = new THREE.DirectionalLight(0xfff0d0, 2.6); sun.position.set(80, 160, -90); sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 2048);
    Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 70, bottom: -70, near: 20, far: 400 });
    this.scene.add(sun, sun.target); this.sun = sun;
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
    const con = mat(0x9b9a90), dark = mat(0x5d625f), hill = mat(0x55705a, { roughness: 1 }), far = mat(0x7f97a0, { roughness: 1 });
    box(760, 20, 300, con, -20, -18, 182, g); box(760, 1.2, 3, dark, -20, -7.6, 33.5, g); // 岸壁の上面は y=-8
    const moor = this.moor = new THREE.Group(); g.add(moor); // 浮かんでいる時だけ見せるもの
    for (let x = -380; x < 350; x += 22) box(4, 9, 1.5, dark, x, -12, 31.6, moor); // 防舷材
    const sheds = this.sheds = new THREE.Group(); g.add(sheds); // 格納庫の中からは、手前に来るので隠す
    [[-250, 90, 24], [-140, 80, 30], [-25, 100, 24], [95, 80, 34], [200, 90, 24]].forEach(([x, w, h], i) => { const o = warehouse(w, h, i + 1); o.position.set(x, -8, 150); sheds.add(o); });
    for (const z of [44, 62]) box(740, 0.4, 1, dark, -20, -7.8, z, moor); // クレーンの軌条
    this.cranes = [[-70, 0.35], [72, -0.3], [190, 1.4]].map(([x, turn], i) => { const { c, top } = crane(); c.position.set(x, -7.6, 53); c.scale.setScalar(0.86); moor.add(c); return { top, turn, i }; });
    const load = new Kit(); for (let i = 0; i < 46; i++) { const r = n => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1; pile(load, i, -215 + (i % 23 + r(4) * 0.7) * 18.6, -8, i < 23 ? 78 + r(5) * 6 : 95 + r(5) * 8, r); } asMesh(load, sheds); // 積み荷
    const cars = new Kit(), post = new Kit(); for (const [x, m, kind] of [[-40, 0x55704f, 'cover'], [-14, 0x7d8990, 'stake'], [38, 0x55704f, 'stake'], [130, 0x55704f, 'cover']]) place(cars, truck(m, kind), x, -8, 40, 0, 1.4); asMesh(cars, g); // トラック
    for (let x = -340; x < 340; x += 44) place(post, lampPost(new Kit()), x, -8, 69); for (let x = -345; x < 340; x += 22) place(post, bollard(new Kit()), x, -8, 35.5); asMesh(post, g); // 街灯と係船柱
    const ropes = new Kit(); for (const x of [-100, -60, 80, 108]) { // もやい綱
      place(ropes, bollard(new Kit()), x + 8, -8, 36); const a = new THREE.Vector3(x, -3, 13), b = new THREE.Vector3(x + 8, -6.4, 36), m = a.clone().add(b).multiplyScalar(0.5); m.y -= 2;
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, m, b]), 12, 0.28, 5), M.white, 0, 0, 0, moor);
    }
    asMesh(ropes, moor);
    for (const [x, z, w, h] of [[-620, 620, 420, 90], [-260, 700, 460, 130], [160, 680, 420, 100], [520, 640, 460, 140], [880, 560, 380, 80]]) { const o = mesh(new THREE.SphereGeometry(1, 24, 12), hill, x, -20, z, g); o.scale.set(w / 2, h, 130); o.castShadow = false; }
    for (const [x, z, s] of [[330, -120, 1], [420, 10, 0.8]]) { // 沖の僚艦
      box(150 * s, 9, 15, far, x, -11, z, g); box(40 * s, 12, 9, far, x + 5, -2, z, g); box(10, 12, 7, far, x - 18 * s, 0, z, g); box(1, 26, 1, far, x + 12, 12, z, g);
    }
  }
  // 景色を切り替える。false: 洋上 'port': 岸壁 'dock': 乾ドック 'hangar': 海軍基地の格納庫
  setDock(on) {
    if (on && !this.quay) this.harbor();
    const dry = on === 'dock'; if (dry && !this.dry) this.scene.add(this.dry = buildDock({ mesh, box, mat, M, seaTex: this.seaTex }));
    this.dock = on; if (this.quay) { this.quay.visible = !!on; this.quay.position.z = dry ? 14 : 0; this.moor.visible = !dry; } if (this.dry) this.dry.visible = dry;
    const inside = on === 'hangar'; if (inside && !this.shed) { this.scene.add(this.shed = buildHangar({ mesh, box, mat, M })); this.fleet = {}; } if (this.shed) this.shed.visible = inside; if (this.sheds) this.sheds.visible = !inside;
    this.sky.intensity = inside ? 0.85 : 1.5; this.cam.fov = inside ? 50 : 30; // 屋内は広く写す。影は、屋根が日差しをさえぎるように格納庫まで含める
    this.sun.target.position.set(0, 0, inside ? 100 : 0); this.sun.position.set(80, 160, inside ? 10 : -90); Object.assign(this.sun.shadow.camera, inside ? { left: -170, right: 170, top: 170, bottom: -170 } : { left: -150, right: 150, top: 70, bottom: -70 }); this.sun.shadow.camera.updateProjectionMatrix();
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
  // 格納庫の中のカメラ。扉の向こうに艦を見る
  hangarCamera(dt, inset) {
    this.resize(); this.dockT = (this.dockT || 0) + dt; this.haze(300);
    const wide = Math.max(1, 1.12 / (Math.max(360, this.w - inset) / this.h)), a = Math.sin(this.dockT * 0.08) * 0.06;
    this.cam.setViewOffset(this.w, this.h, inset / 2, 0, this.w, this.h);
    this.cam.position.set(Math.sin(a) * 110, 15 + Math.sin(this.dockT * 0.05), Math.min(255, this.near + 46 * wide)); this.cam.up.set(0, 1, 0); this.cam.lookAt(0, 0, this.near - 55);
    this.near += (this.back - this.near) * (1 - Math.exp(-dt * 3)); this.shed.userData.front.position.z = this.near;
    this.cam.far = 3000; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    for (const c of this.cranes) c.top.rotation.y = c.turn + Math.sin(this.dockT * 0.12 + c.i * 2) * 0.22;
    this.seaTex.offset.y += dt * 0.004;
  }
  // 格納庫に並べる機体。load: 積む機体の機種 keep: 陸に残す機体の機種
  showFleet(load, keep) {
    if (!this.blot) { // 機体の真下のぼんやりした陰。車輪が床に着いて見える
      const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), d = q.createRadialGradient(32, 32, 2, 32, 32, 32); d.addColorStop(0, 'rgba(0,0,0,.6)'); d.addColorStop(0.5, 'rgba(0,0,0,.35)'); d.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = d; q.fillRect(0, 0, 64, 64);
      this.blot = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
    }
    this.back = ROWS.z + Math.max(2, Math.ceil(load.length / ROW) - 1) * ROWS.gap + 11; this.near ??= this.back; // 手前の作業場とカメラは、列の数に合わせて下がる
    const used = {}; for (const l of Object.values(this.fleet)) for (const o of l) o.g.visible = false;
    for (const [list, at] of [[load, STANDS.load], [keep, STANDS.keep]]) list.slice(0, at.length).forEach((r, i) => {
      const n = used[r] = (used[r] ?? -1) + 1, l = this.fleet[r] ??= [], fresh = !l[n], o = l[n] ??= this.makePlane(0, r); this.shed.add(o.g);
      if (fresh) { const s = mesh(new THREE.PlaneGeometry(13, 7).rotateX(-Math.PI / 2), this.blot, 0, 0.09, 0, o.g); s.castShadow = s.receiveShadow = false; }
      spread(o, 0); o.prop.visible = o.bombs.visible = false;
      o.g.visible = true; o.g.position.set(at[i].x, -7.85, at[i].z); o.g.rotation.y = at[i].yaw;
    });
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
    for (const o of [this.hull, ...[...this.cars.values()].map(c => c.g)]) o.traverse(q => q.skeleton?.dispose()); // 人の骨の後始末
    for (const o of [...this.planes.values(), ...this.cars.values()]) this.scene.remove(o.g);
    this.planes.clear(); this.cars.clear(); this.scene.remove(this.hull); this.tex.dispose(); this.stain.dispose(); this.rackKey = this.upKey = null; this.ship(lv);
  }
  sea() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#2b5b74'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1070; i++) {
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(120,175,195,.16)' : 'rgba(12,38,56,.2)'; g.lineWidth = 1 + Math.random() * 2;
      const x = 2 + Math.random() * 512, y = 2 + Math.random() * 512, l = 8 + Math.random() * 26;
      for (const a of [x, x - 512]) for (const b of [y, y - 512]) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + 4, b + l / 2, a, b + l); g.stroke(); } // 端からはみ出す線は反対側にも描き、並べた時のつなぎ目をなくす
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
    // 飛行甲板。木の板は deck.js の繰り返す絵、ここでは塗装の線だけを1枚に描く
    const c = document.createElement('canvas'); const port = lv.angle ? 42 : 16, wide = port + 24, k = 4096 / 240, H = Math.round(wide * k); // 張り出しまで含めた幅
    c.width = 4096; c.height = H; const q = c.getContext('2d');
    const X = x => (x + 120) * k, Z = z => (z + port) * k;
    q.fillStyle = '#4a4033'; for (let x = -110; x < 118; x += 24) q.fillRect(X(x), 0, 3, H); // 甲板の継ぎ目
    q.strokeStyle = '#e9e4d2'; q.lineWidth = 7; q.setLineDash([70, 45]);
    if (drawn('run')) { q.beginPath(); q.moveTo(X(-116), Z(runBand().line)); q.lineTo(X(118), Z(runBand().line)); q.stroke(); } q.setLineDash([]); // 滑走の線。発艦列のない艦には引かない
    const edge = (...a) => { q.beginPath(); a.forEach(([x, z], i) => i ? q.lineTo(X(x), Z(z)) : q.moveTo(X(x), Z(z))); q.stroke(); };
    for (const s of [-1, 1]) edge(...brim(s).map(([x, z]) => [x, s * (z - 0.9)]));
    if (lv.angle) {
      for (const o of [-8, 8]) edge([-104, landZ(-104) + o], [o < 0 ? 8 : 20, landZ(o < 0 ? 8 : 20) + o]);
      q.strokeStyle = '#ffd84d'; q.setLineDash([60, 40]); edge([-108, landZ(-108)], [14, landZ(14)]); q.setLineDash([]); q.strokeStyle = '#e9e4d2';
    }
    for (const z of [lv.cat && SPOTS.C.z, lv.cat2 && SPOTS.C2.z]) if (z) { q.fillStyle = '#23292c'; q.fillRect(X(103), Z(z - 0.5), 17 * k, k); q.fillStyle = '#e0ac2c'; for (let x = 104; x < 119; x += 4) q.fillRect(X(x), Z(z - 1.4), 2 * k, 5); }
    for (const s of Object.values(SPOTS)) {
      if (['below', 'edge'].includes(s.role) || !s.need.every(n => lv[n])) continue;
      q.strokeStyle = '#f3efe0'; q.lineWidth = 6;
      if (s.role === 'run') { q.save(); q.translate(X(s.x), Z(s.z - 6.2)); q.rotate(Math.PI); q.fillStyle = '#f3efe0'; q.font = 'bold 46px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(s.mark, 0, 0); q.restore(); }
      const w = 5.7, d = 4; for (const a of [-1, 1]) for (const b of [-1, 1]) {
        q.beginPath(); q.moveTo(X(s.x + a * w - a * 2.5), Z(s.z + b * d)); q.lineTo(X(s.x + a * w), Z(s.z + b * d)); q.lineTo(X(s.x + a * w), Z(s.z + b * d - b * 2)); q.stroke();
      }
    }
    const tex = this.tex = new THREE.CanvasTexture(c); tex.premultiplyAlpha = true; tex.anisotropy = 8;
    const slope = lv.angle ? -Math.atan2(landZ(-40) - landZ(-90), 50) : 0, marks = []; // 着艦する所はタイヤの跡、駐機する所は油で少し黒ずむ
    for (let i = 0; i < 26; i++) { const x = -92 + Math.random() * 46; marks.push([x, landZ(x) + (i % 2 ? 1.6 : -1.6) + Math.random() * 1.6 - 0.8, 9 + Math.random() * 16, 0.9, -slope, -0.75]); }
    for (const s of Object.values(SPOTS)) if (!['below', 'edge'].includes(s.role) && s.need.every(n => lv[n])) marks.push([s.x + 2, s.z, 6, 3.6, 0, -0.5]);
    const stain = this.stain = wear(wide, port, marks), top = deckMaterial(tex, stain);
    // エレベーターの穴を抜いた甲板
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1 / 240, 1 / wide); tex.offset.set(0.5, 24 / wide);
    const dk = new THREE.Shape([...brim(1).map(([x, z]) => new THREE.Vector2(x, -z)), ...brim(-1).reverse().map(([x, z]) => new THREE.Vector2(x, z))]); for (const l of wells) dk.holes.push(hole(l, -1));
    mesh(new THREE.ExtrudeGeometry(dk, { depth: 1.5, bevelEnabled: false }).rotateX(-Math.PI / 2), [top, M.steel], 0, -1.5, 0, g);
    const lid = (w, d) => { const s = mat(0x7d6a50); return [s, s, padTop(w, d), s, s, s]; }; // 台の上面にも同じ板を張る
    this.pads = LIFTS.map(l => {
      const e = new THREE.Group(), y = l.edge ? 0.03 : 0.02, b = l.edge ? 0.4 : 0.5; e.position.set(l.x, 0, l.z); g.add(e);
      for (const s of [-1, 1]) { box(PAD.w - 0.6, 0.05, 0.35, M.yellow, 0, y, s * (PAD.d / 2 - b), e); box(0.35, 0.05, PAD.d - 0.6, M.yellow, s * (PAD.w / 2 - b), y, 0, e); }
      if (!l.edge) { box(PAD.w + 1, 0.4, PAD.d + 1, M.dark, l.x, -9.5, l.z, g); box(PAD.w - 0.3, 0.6, PAD.d - 0.3, lid(PAD.w - 0.3, PAD.d - 0.3), 0, -0.3, 0, e); return e; }
      // 端の台。船体の横の柱に沿って上下する。船体から離れた台には、つなぎの箱を足す
      box(PAD.w, 0.8, PAD.d, lid(PAD.w, PAD.d), 0, -0.4, 0, e); for (const x of [-4, 4]) box(0.8, 1.4, PAD.d, M.steel, x, -1.4, 0, e);
      const z = Math.abs(l.z) - PAD.d / 2; if (z > 17) box(13.6, 9, z - 12, M.hull, l.x, -6.2, l.s * (z + 11.4) / 2, g);
      for (const x of [-6.6, 6.6]) box(0.9, 12, 1.4, M.steel, l.x + x, -6, l.s * (z + 0.1), g); box(PAD.w, 8.5, 0.6, M.dark, l.x, -7, l.s * Math.max(12.9, z > 17 ? z - 0.7 : 0), g);
      return e;
    });
    if (lv.angle) { box(112, 4, 8, M.hull, -42, -3.6, -19, g); box(64, 3, 8, M.hull, -18, -3, -27, g); }
    if (lv.wide) shelf(-107, -55, 4, -3.6, 17.5, 4); if (lv.sponson) { shelf(29, 98, 4, -3.6, -16.5, 8); shelf(31, 96, 2.6, -2.9, -23, 6); }
    // カタパルトの先に突き出した、引き綱(ブライドル)の受け具。射出した機体から外れた綱を受け止める
    for (const k of [lv.cat && 'C', lv.cat2 && 'C2'].filter(Boolean)) {
      const h = new THREE.Group(); h.position.set(119, -0.8, SPOTS[k].z); h.rotation.z = -0.2; g.add(h);
      const s = new THREE.Shape(); s.moveTo(0, -1.5); s.lineTo(9, -0.6); s.lineTo(9, 0.6); s.lineTo(0, 1.5);
      mesh(new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false }).rotateX(-Math.PI / 2), M.steel, 0, -0.35, 0, h); box(8.6, 0.12, 0.5, M.yellow, 4.4, 0.42, 0, h);
    }
    this.arrest = new Arrest(g, [-92, -85, -78, -71, -64].map(x => { const z = lv.angle ? landZ(x) : -2, [a, b] = lv.angle ? [1.2, 7.5] : [0, 11]; return [[x - a, z - b], [x + a, z + b]]; }));
    this.lsoStand(lv, g);
    // 艦橋(右舷)と張り出し
    box(78, 1.5, 11, M.steel, 28, -0.8, 21, g); box(74, 7, 9, M.hull, 28, -4.8, 20, g);
    this.radar = island(g, GUNS);
    const lso = lv.angle ? [(LIFTS.find(l => l.s < 0 && l.x < 0)?.x ?? -109) + 12, -58] : [-109]; // 着艦信号士官の台と誘導灯
    const walk = {}; for (const s of [-1, 1]) walk[s] = edges(g, brim(s), s, (x, r) => !(r === 5 && x > 84 && (s < 0 ? lv.cat : lv.cat2)) && !sides.some(l => l.s === s && Math.abs(l.x - x) < 7.4 + r) && !(MAG.out && MAG.z * s > 0 && Math.abs(MAG.x - x) < 4.6 + r) && (s > 0 ? x < -11 - r || x > 67 + r : !lso.some((q, i) => Math.abs(q - x) < (i ? 3.8 : 4.8) + r)));
    flank(g, (x, s) => !sides.some(l => l.s === s && Math.abs(l.x - x) < 14) && !(s > 0 && x > -18));
    // 弾の置き場
    const a = this.mag = new THREE.Group(); a.position.set(MAG.x, 0, MAG.z); g.add(a); this.rack = new THREE.Group(); a.add(this.rack);
    box(MAG.w, 0.06, MAG.d, M.steel, 0, 0.03, 0, a); for (const s of [-1, 1]) { box(MAG.w, 0.1, 0.25, M.yellow, 0, 0.06, s * (MAG.d / 2 - 0.12), a); box(0.25, 0.1, MAG.d, M.yellow, s * (MAG.w / 2 - 0.12), 0.06, 0, a); }
    box(2.1, 0.06, 2.9, M.dark, MAG.w / 2 - 1.4, 0.07, 0, a); this.rising = new THREE.Group(); this.rising.position.x = MAG.w / 2 - 1.4; a.add(this.rising); // 揚弾機の口。弾がここから上がってくる
    if (MAG.out) { const s = Math.sign(MAG.z), w = deckHalf(lv, s, MAG.x, MAG.w / 2); box(MAG.w + 0.6, 0.6, MAG.d + 0.6, M.steel, 0, -0.34, 0, a); for (const x of [-3, 3]) { const b = box(0.5, 0.5, 5.5, M.steel, MAG.x + x, -2.4, s * (w + 1), g); b.rotation.x = -s * 0.7; } }
// 縁の給油口。給油班は、一番近い所から機体までホースを引く
    const taps = new Kit(); this.taps = []; for (const s of [-1, 1]) for (let x = -100; x <= 100; x += 10) { if (sides.some(l => l.s === s && Math.abs(l.x - x) < 7.5) || (MAG.z * s > 9 && Math.abs(MAG.x - x) < 6)) continue; const z = s * (deckHalf(lv, s, x, 1) + 0.1); this.taps.push({ x, z }); place(taps, tap(), x, 0, z, s > 0 ? Math.PI : 0); } asMesh(taps, g);
    // 射出の士官と係。艦首寄りの通路で待つ
    this.catCrew = [['C', lv.cat], ['C2', lv.cat2]].filter(a => a[1]).map(([k]) => { const q = SPOTS[k], s = q.z < 0 ? -1 : 1; return new CatCrew(g, k, q, x => deckHalf(lv, s, x, 0.1), walk[s]); });
    // 発着艦の可否を示す灯火
    this.lamp = mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff4433 }), -112, 1.9, 15, g); this.lamp.scale.setScalar(0.8); asMesh(lampStand(), g).position.set(-112, 0, 15);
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
  shell(l, x, y, g) { const o = l === 'bomb' ? bombShell() : ammoBox(); o.position.set(x, y, 0); o.rotation.y = Math.PI / 2; g.add(o); return o; }
  // 艦尾左舷の着艦信号士官(LSO)の台。斜めの着艦帯があれば、その縁に沿って置き、鏡式の誘導灯も並べる
  lsoStand(lv, g) {
    const at = (x, w, d) => { const o = new THREE.Group(), a = lv.angle ? 0.147 : 0; o.position.set(x, -1.3, (lv.angle ? -26.5 - (x + 104) * 0.148 : -16) - (d / 2 + 0.2)); o.rotation.y = a; g.add(o); box(w, 0.35, d, M.steel, 0, 0, 0, o); for (const q of [-w * 0.35, w * 0.35]) { const b = box(0.5, 0.5, d + 3, M.steel, q, -1.9, 1.4, o); b.rotation.x = 0.55; } return o; };
    const net = mat(0x3c4447), aft = lv.angle && LIFTS.find(l => l.s < 0 && l.x < 0), o = at(aft ? aft.x + 12 : lv.angle ? -97 : -109, 9, 5.5);
    box(0.25, 3.6, 5.2, M.dark, 3.6, 1.9, 0, o); for (const z of [-2.5, 0, 2.5]) box(0.35, 4, 0.3, M.steel, 3.75, 2, z, o); // 風よけの幕。艦首側に立てる
    const n = new THREE.Group(); n.position.set(0, -0.1, -2.75); n.rotation.x = -0.3; o.add(n); // 落下防止の網。飛び込んで逃げる
    for (let x = -4.5; x <= 4.5; x += 0.75) box(0.09, 0.09, 3.4, net, x, 0, -1.7, n); for (let z = 0; z <= 3.4; z += 0.68) box(9, 0.09, 0.09, net, 0, 0, -z, n); box(9.2, 0.2, 0.2, M.steel, 0, 0, -3.4, n);
    const man = this.lso = new THREE.Group(); man.position.set(-1.6, 0.2, 0.6); man.scale.setScalar(1.35); o.add(man);
    const body = mat(0xe8632c), bat = new THREE.MeshBasicMaterial({ color: 0xff7a2a, side: THREE.DoubleSide });
    person(0xe8632c, 'signal', man, 0, 0, 0, Math.PI); // 降りてくる機体の方、艦尾を向く
    this.arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(0.04, 1.34, s * 0.21); man.add(a); mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.6, 8).rotateX(s * Math.PI / 2), body, 0, 0, s * 0.3, a); mesh(new THREE.SphereGeometry(0.055, 8, 6), mat(0xd9a47c), 0, 0, s * 0.62, a); mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 16).rotateZ(Math.PI / 2), bat, 0, 0, s * 1.08, a); return { a, s, r: -1.2 }; });
    person(0xe8e6dc, 'hips', o, 1.6, 0.17, -1.2, Math.PI, 1).scale.setScalar(1.2); person(0x55704f, 'note', o, 2.2, 0.17, 1.1, Math.PI, 3).scale.setScalar(1.2); // 控えの士官と記録係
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
    const o = buildPlane(rank, RANKS[rank].color, M.prop); this.scene.add(o.g); return { ...o, yaw: 0, px: null };
  }
  makeCar(v) {
    const all = new THREE.Group(), g = new THREE.Group(), crew = new Squad(all, v.id.charCodeAt(v.id.length - 1) % 7), put = (o, x, y, z) => { o.position.set(x, y, z); g.add(o); return o; }; all.add(g);
    let load = null, coil = null;
    if (v.kind === 'fuel') { const c = 0x7d4fa3; crew.add(c, 1, 0, 'stand', 'reach', 'haul'); crew.add(c, -0.7, 0.9, 'hips', 'crouch'); crew.add(c, -0.7, -0.9, 'stand', 'work'); coil = put(hoseCoil(), -0.5, 0, 0); }
    else if (v.tow) { put(tractor(), 0, 0, 0); person(0xe0ac2c, 'sit', g, -0.08, 0.6, 0, 0, 1); }
    else if (v.kind === 'push') { const c = 0xe0ac2c; for (const [i, [x, z]] of [[-0.3, -0.9], [0, 0], [-0.3, 0.9], [-2.4, -2.2], [-2.4, 2.2], [-2.9, -3.1]].entries()) crew.add(c, x, z, i % 2 ? 'hips' : 'stand', 'work', 'push'); crew.add(c, -2.9, 3.1, 'point', 'direct', 'direct'); }
    else {
      const c = 0xb8473a; put(cart(), 0, 0, 0); load = { bomb: put(bombShell(), 0, 1.2, 0), gun: put(ammoBox(), 0, 0.98, 0) };
      crew.add(c, -2.2, 0.32, 'stand', 'crouch', 'push'); crew.add(c, -2.2, -0.32, 'hips', 'work', 'push'); crew.add(c, 1.9, 0.6, 'stand', 'reach');
    }
    g.scale.setScalar(1.18); // 普段の画面でも見分けられる大きさにする
    this.scene.add(all); return { g: all, car: g, bar: v.tow && new Towbar(g), load, coil, crew, yaw: 0, turn: null, px: v.x, pz: v.z };
  }
  resize() {
    const w = innerWidth, h = innerHeight; if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = w / h;
    this.cam.setViewOffset(w, h, 0, 0, w, h);
  }
  // 画面の空き領域(左の甲板部分)に船が収まる距離を取る
  camera(dt, inset) {
    this.resize(); this.inset = inset;
    const goal = this.angle; this.curAngle += (goal - this.curAngle) * Math.min(1, dt * 8);
    const freeW = Math.max(320, this.w - inset), t = Math.tan(15 * Math.PI / 180);
    const fit = 284 / 2 / (t * freeW / this.h), D = fit / this.zoom + 10, near = Math.min(1, Math.max(0, (this.zoom - 2) / 7)), low = 28 * near * near * (3 - 2 * near) * Math.max(0, Math.min(1, (89.5 - this.curAngle) / 29.5)), a = (this.curAngle - low) * Math.PI / 180; // 大きく寄るほど視点を低くする。真上から見ている時は真上のまま
    // 左舷側から見るので、艦首は画面の左。中心をパネルの分だけずらす
    const shift = inset / 2 * (2 * t * D / this.h), cx = -shift - 9 + this.pan, cz = 3 + this.panZ;
    this.cam.position.set(cx, Math.sin(a) * D, -Math.cos(a) * D + cz); this.cam.up.set(0, 0, 1); this.cam.lookAt(cx, 0, cz);
    this.cam.far = Math.max(1200, D * 5); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }
  // 甲板をつかんで動かす。寄っている時は縦にも動く
  slide(dx, dz) { const w = this.zoom, X = w > 1.01 ? 150 : 90, Z = 34 * Math.min(1, w - 1); this.pan = Math.max(-X, Math.min(X, this.pan + dx)); this.panZ = Math.max(-Z, Math.min(Z, this.panZ + dz)); if (!this.dock) this.camera(0, this.inset); }
  // 画面の点 px, py の下にある場所を動かさずに、寄る・引く
  zoomAt(k, px, py) {
    const a = this.deckAt(px, py), was = this.zoom; this.zoom = Math.max(1, Math.min(14, was * k)); if (this.dock) return;
    if (this.zoom === 1) { if (was > 1) this.pan = this.panZ = 0; return; } // 引き切ったら、艦を真ん中へ戻す
    this.camera(0, this.inset); const b = this.deckAt(px, py); this.slide(a.x - b.x, a.z - b.z);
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
    if (this.dock === 'dock') this.dryCamera(dt, inset); else if (this.dock === 'hangar') this.hangarCamera(dt, inset); else if (this.dock) this.dockCamera(dt, inset); else this.camera(dt, inset);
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
      const q = this.planePos(p, now); o.g.visible = !q.hide && !this.look?.fit && this.dock !== 'hangar'; // 格納庫の画面では、積む機体も格納庫に並べる
      o.g.position.set(q.x, q.y, q.z);
      if (q.yaw === null) { // 移動中は進む向きに機首を振る(後退時は尾部から)
        let want = 0;
        if (o.px !== null && simDt > 0 && !p.spot && (p.phase !== 'run' || p.curve)) { const dx = p.x - o.px, dz = p.z - o.pz; if (Math.hypot(dx, dz) > 1e-4 && Math.hypot(dx, dz) < 3) want = Math.atan(-dz / (Math.abs(dx) < 1e-5 ? 1e-5 : dx)); }
        // 端の台では、機首を甲板の内側へ向けて載る
        const on = p.state === 'lift' ? sim.liftOf(p) : sim.padOf(p) || sim.docking(p) || (!p.spot && !p.arrived && p.state === 'deck' && Math.abs(p.x - o.px) < 0.01 && sim.lifts.find(l => l.edge && Math.abs(p.x - l.at.x) < 0.3 && (l.at.z - p.z) * l.at.s < 26)), side = on?.edge && on.at.s;
        if (side) { want = side * Math.PI / 2; if (o.hid) o.yaw = want; } else if (p.state === 'deck' && !p.taxi) want = Math.max(-0.9, Math.min(0.9, want)); // 横へ押すときに真横は向かない
        o.yaw += (want - o.yaw) * Math.min(1, simDt * 2.5); o.px = p.x; o.pz = p.z; o.g.rotation.set(0, o.yaw, 0); o.hid = q.hide;
      } else { o.yaw = 0; o.px = null; o.g.rotation.set(q.roll, q.yaw, 0, 'YXZ'); }
      const fly = !!p.taxi || !['deck', 'lost', 'lift', 'hangar'].includes(p.state), wing = ['air', 'hold', 'approach', 'rollout'].includes(p.state) ? 1 : p.wing;
      spread(o, wing); o.engine = p.taxi || o.engine && p.state === 'deck' && ['C', 'C2'].includes(p.spot); // 自走で載った機体は、発動機を回したまま待つ
      o.tail.rotation.z += ((['air', 'hold', 'approach'].includes(p.state) || p.phase === 'run' && !o.keep ? 0 : o.sit) - o.tail.rotation.z) * Math.min(1, simDt * 1.6); // 飛ぶ時と滑走中は尾部が上がる。前輪のある機種は滑走中もそのまま
      o.tail.position.y = p.state === 'launch' && p.cat && ['power', 'signal'].includes(p.stage) && p.phase !== 'run' ? Math.sin(p.prep * 47) * 0.02 : 0; // 全開で身震いする
      o.gear.visible = !['hold'].includes(p.state); o.prop.visible = fly || !!o.engine; o.blade.visible = !o.prop.visible; o.bombs.visible = p.load === 'bomb';
      if (sel === p.id) { this.ring.visible = !q.hide; this.ring.position.set(q.x, q.y + 0.3, q.z); }
    }
    { const p = sim.planes.find(p => p.state === 'rollout') || sim.planes.find(p => p.state === 'approach'); this.arrest.step(simDt, p, p && this.planes.get(p.id), !!sim.lv.fold, !this.dock); }
    this.signal(sim, simDt, now); for (const c of this.catCrew) c.step(sim, simDt, !this.dock, id => { const o = this.planes.get(id); return o && Object.assign(o.rig, { t: o.tail.rotation.z }); });
    if (!sel) this.ring.visible = false;
    for (const v of sim.vehicles) {
      if (v.below) continue;
      let o = this.cars.get(v.id); if (!o) this.cars.set(v.id, o = this.makeCar(v));
      const dx = v.x - o.px, dz = v.z - o.pz;
      if (v.state === 'moving') o.yaw = this.planes.get(v.job.p.id).yaw; else if (v.state === 'hook') o.yaw = Math.abs(v.z - v.job.p.z) > 1 ? this.planes.get(v.job.p.id).yaw : 0;
      else if (Math.hypot(dx, dz) > 0.01) o.yaw = Math.atan2(-dz, dx);
      const go = Math.hypot(dx, dz) > 0.004, q = v.state === 'moving' && v.job.p, back = q && (q.x - v.x) * Math.cos(o.yaw) - (q.z - v.z) * Math.sin(o.yaw) < 0; // 機体の前に付いた時は、機体の方を向いて押し戻す
      o.turn ??= o.yaw; const d = Math.atan2(Math.sin(o.yaw - o.turn), Math.cos(o.yaw - o.turn)); o.turn += d * Math.min(1, simDt * 10); // 台車は、くるりと向きを変える
      const fwd = o.bar ? o.bar.gap : 0; o.px = v.x; o.pz = v.z; o.car.position.set(v.x + fwd * Math.cos(o.turn), 0, v.z - fwd * Math.sin(o.turn)); o.car.rotation.y = o.turn;
      if (o.bar) o.bar.step(simDt, v.job?.p, this.planes.get(v.job?.p.id), v.state === 'moving' || v.state === 'hook' && v.t > 0.8);
      o.crew.step(simDt, v.x, v.z, v.kind === 'push' ? o.yaw : o.turn, { busy: ['work', 'hook'].includes(v.state), grip: v.state === 'moving' || v.kind === 'arm' && go, back: v.kind === 'push' && back });
      if (o.coil && simDt) { const m = o.crew.men[0].r, up = go; if (up !== o.up) { o.up = up; (up ? m.trunk : o.car).add(o.coil); if (up) { o.coil.position.set(0, 0.52, 0.2); o.coil.rotation.set(1.35, 0, 0); } else { o.coil.position.set(-0.5, 0, 0); o.coil.rotation.set(0, 0, 0); } } } // 移動中は巻いたホースを肩に掛ける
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
