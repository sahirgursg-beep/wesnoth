// A painted, turn-based hex battlefield: one long map made of painted sections,
// with the terrain of every hex taken from the original Wesnoth map.
import * as THREE from "three";
import { OrbitControls } from "./vendor/controls/OrbitControls.js";

const MAP = "./assets/map1/";
const M = await (await fetch(MAP + "map.json")).json();
const { NC, NR, S, TW, TH, NX, NY, OX, OZ, ZS } = M;
const SQ3 = Math.sqrt(3), R = 2 / SQ3;
const WW = M.WPX / S, WH = M.HPX / S;                 // world size
const T = (c, r) => (c >= 0 && c < NC && r >= 0 && r < NR ? M.T[r][c] : null);
const key = (c, r) => c + "," + r;

// flat-topped hexes, odd columns half a hex lower, rows squashed to the painting's raised angle
const hexCenter = (c, r) => new THREE.Vector3(1.5 * R * c + OX, 0, SQ3 * R * (r + 0.5 * (c & 1)) * ZS + OZ);
function worldToHex(x, z) {
  const c0 = Math.round((x - OX) / (1.5 * R));
  let best = null, bd = 1e9;
  for (let c = c0 - 1; c <= c0 + 1; c++) {
    const r0 = Math.round((z - OZ) / (SQ3 * R * ZS) - 0.5 * (c & 1));
    for (let r = r0 - 1; r <= r0 + 1; r++) { const p = hexCenter(c, r), d = (p.x - x) ** 2 + ((p.z - z) / ZS) ** 2; if (d < bd) { bd = d; best = [c, r]; } }
  }
  return best;
}
const neighbors = (c, r) => (c & 1 ? [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, 1], [1, 1]] : [[0, -1], [0, 1], [-1, -1], [1, -1], [-1, 0], [1, 0]]).map(d => [c + d[0], r + d[1]]);

const MOVE_COST = { grass: 1, road: 1, bridge: 1, village: 1, castle: 1, keep: 1, sand: 2, hill: 2, forest: 2, swamp: 3, river: 3, mountain: 3 };
const TNAME = { grass: "Çayır", road: "Yol", bridge: "Köprü", village: "Köy", castle: "Kale", keep: "İç kale", sand: "Kum", hill: "Tepe", forest: "Orman", swamp: "Bataklık", river: "Su", mountain: "Dağ" };
const DEFENSE = { grass: 40, road: 40, bridge: 40, village: 60, castle: 60, keep: 60, sand: 30, hill: 50, forest: 50, swamp: 20, river: 20, mountain: 60 };

// ---------------------------------------------------------------- renderer and camera
const view = document.getElementById("view");
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
view.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14170f);
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.5, 200);
const K = Math.tan(19 * Math.PI / 180);                 // half the view height per unit of camera height
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableRotate = false; controls.enableDamping = true; controls.dampingFactor = 0.1; controls.screenSpacePanning = false;
controls.minPolarAngle = 0; controls.maxPolarAngle = 0.001; controls.minAzimuthAngle = controls.maxAzimuthAngle = 0;
controls.minDistance = 6.5; controls.maxDistance = 24;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
function lookAt(x, z, h = 10) { controls.target.set(x, 0, z); camera.position.set(x, h, z + 0.02); controls.update(); }

// ---------------------------------------------------------------- the painted map, loaded section by section
const loader = new THREE.TextureLoader();
const tiles = new Map();
const tw = TW / S, th = TH / S;
const tileGeo = new THREE.PlaneGeometry(tw, th); tileGeo.rotateX(-Math.PI / 2);
const U = { upos: { value: Array.from({ length: 8 }, () => new THREE.Vector4(999, 0, 999, 0)) } };
const VS = "varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }";
// front layer: the painting's own dark trees drawn again over the lower part of a unit standing in a forest
const FRONT_FS = `uniform sampler2D map; uniform vec4 upos[8]; varying vec2 vUv; varying vec3 vW;
  void main(){ vec4 c = texture2D(map, vUv); float k = 0.0;
    for (int i = 0; i < 8; i++) { vec2 d = vW.xz - upos[i].xz; k = max(k, upos[i].w * (1.0 - smoothstep(0.7, 0.95, abs(d.x))) * smoothstep(-0.30, -0.08, d.y) * (1.0 - smoothstep(0.35, 0.6, d.y))); }
    float l = dot(c.rgb, vec3(0.3, 0.59, 0.11));
    float tree = (1.0 - smoothstep(0.07, 0.12, l)) * step(c.r - 0.01, c.g) * step(c.b, c.g);
    float a = tree * k; if (a < 0.02) discard;
    gl_FragColor = vec4(c.rgb, a);
    #include <colorspace_fragment>
  }`;
function loadTile(k, l) {
  const id = k + "_" + l; if (tiles.has(id)) return;
  const g = new THREE.Group(); g.position.set((k + 0.5) * tw, 0, (l + 0.5) * th); scene.add(g); tiles.set(id, g);
  loader.load(MAP + "t_" + id + ".jpg", t => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
    const m = new THREE.Mesh(tileGeo, new THREE.MeshBasicMaterial({ map: t })); m.renderOrder = 0; g.add(m);
    const f = new THREE.Mesh(tileGeo, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: t }, upos: U.upos }, vertexShader: VS, fragmentShader: FRONT_FS }));
    f.renderOrder = 6; g.add(f); g.userData.tex = t;
  });
}
function updateTiles() {
  const hh = camera.position.y * K, hw = hh * camera.aspect, t = controls.target;
  const k0 = Math.max(0, Math.floor((t.x - hw) / tw) - 1), k1 = Math.min(NX - 1, Math.floor((t.x + hw) / tw) + 1);
  const l0 = Math.max(0, Math.floor((t.z - hh) / th) - 1), l1 = Math.min(NY - 1, Math.floor((t.z + hh) / th) + 1);
  for (let l = l0; l <= l1; l++) for (let k = k0; k <= k1; k++) loadTile(k, l);
  if (tiles.size > 40) for (const [id, g] of tiles) {
    const [k, l] = id.split("_").map(Number);
    if (k < k0 - 2 || k > k1 + 2 || l < l0 - 2 || l > l1 + 2) { g.traverse(o => { if (o.material) o.material.dispose(); }); if (g.userData.tex) g.userData.tex.dispose(); scene.remove(g); tiles.delete(id); }
  }
}

// ---------------------------------------------------------------- grid and highlights
const hexPts = []; for (let i = 0; i < 6; i++) hexPts.push([Math.cos(i * Math.PI / 3) * R, Math.sin(i * Math.PI / 3) * R * ZS]);
const gridGroup = new THREE.Group(); scene.add(gridGroup);
{
  const pos = [];
  for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) { const p = hexCenter(c, r); for (let i = 0; i < 6; i++) { const a = hexPts[i], b = hexPts[(i + 1) % 6]; pos.push(p.x + a[0], 0.02, p.z + a[1], p.x + b[0], 0.02, p.z + b[1]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: 0.16, depthTest: false })); m.renderOrder = 1; gridGroup.add(m);
}
const hiGeo = (() => { const s = new THREE.Shape(hexPts.map(p => new THREE.Vector2(p[0] * 0.93, -p[1] * 0.93))); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; })();
const hiMats = {
  move: new THREE.MeshBasicMaterial({ color: 0xfff1c1, transparent: true, opacity: 0.26, depthTest: false }),
  sel: new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.5, depthTest: false }),
  foe: new THREE.MeshBasicMaterial({ color: 0xff5040, transparent: true, opacity: 0.35, depthTest: false }),
};
const hiGroup = new THREE.Group(); scene.add(hiGroup);
const clearHi = () => { while (hiGroup.children.length) hiGroup.remove(hiGroup.children[0]); };
function hi(cells, mat) { for (const [c, r] of cells) { const m = new THREE.Mesh(hiGeo, mat), p = hexCenter(c, r); m.position.set(p.x, 0.03, p.z); m.renderOrder = 2; hiGroup.add(m); } }

// ---------------------------------------------------------------- units: squads under a banner, heroes alone
const SPR = "./assets/painted/sprites/";
const KINDS = {
  konrad: { file: "v_konrad", h: 1.25, name: "Konrad", mp: 6, hero: true },
  delfador: { file: "v_delfador", h: 1.2, name: "Delfador", mp: 5, hero: true },
  spear: { file: "v_spear", h: 1.2, name: "Mızrakçılar", mp: 5 },
  archer: { file: "v_archer", h: 1.05, name: "Okçular", mp: 5 },
  orc: { file: "v_orc", h: 1.0, name: "Düşman Akıncılar", mp: 5 },
  orc2: { file: "v_orc2", h: 0.95, name: "Düşman Ağır Piyade", mp: 4 },
  bandit: { file: "v_bandit", h: 1.05, name: "Düşman Haydutlar", mp: 5 },
};
const texCache = {};
const tex = f => texCache[f] || (texCache[f] = loader.loadAsync(SPR + f + ".png").then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }));
const units = [];
const unitAt = (c, r) => units.find(u => u.c === c && u.r === r);
async function addUnit(kind, c, r, side) {
  const k = KINDS[kind], t = await tex(k.file), h = k.h, w = h * t.image.width / t.image.height;
  const holder = new THREE.Group();
  // a long soft shadow toward the lower right, the way the painting is lit
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, w / 2 + h * 0.6, 0, h * 0.2, -w / 2 + h * 0.6, 0, h * 0.2], 3));
  sg.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); sg.setIndex([0, 2, 1, 0, 3, 2]);
  const sh = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: t, color: 0x0a0f05, transparent: true, opacity: 0.4, depthTest: false, side: THREE.DoubleSide })); sh.renderOrder = 3; sh.position.z = 0.28;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 48), new THREE.MeshBasicMaterial({ color: side === 1 ? 0xffd060 : 0xff5040, transparent: true, opacity: 0, depthTest: false }));
  ring.rotation.x = -Math.PI / 2; ring.scale.y = ZS; ring.renderOrder = 3;
  const rip = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 40), new THREE.MeshBasicMaterial({ color: 0xe8f4f8, transparent: true, opacity: 0, depthTest: false }));
  rip.rotation.x = -Math.PI / 2; rip.position.z = 0.12; rip.renderOrder = 3;
  // the figure itself lies in the picture plane; its lower edge is the unit's feet
  const g = new THREE.PlaneGeometry(w, h); g.rotateX(-Math.PI / 2); g.translate(0, 0, -h / 2);
  const body = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, uniforms: { map: { value: t }, sink: { value: 0 }, dim: { value: 0 } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform sampler2D map; uniform float sink, dim; varying vec2 vUv; void main(){ vec4 c = texture2D(map, vUv); c.a *= smoothstep(sink - 0.04, sink + 0.04, vUv.y); if (c.a < 0.02) discard; c.rgb *= 1.0 - dim * 0.45; gl_FragColor = c;\n#include <colorspace_fragment>\n}" }));
  body.position.z = 0.3; body.renderOrder = 4;
  holder.add(sh, ring, rip, body);
  const p = hexCenter(c, r); holder.position.set(p.x, 0.04, p.z); scene.add(holder);
  const u = { kind, name: k.name, hero: !!k.hero, side, c, r, holder, body, ring, rip, sh, mp: k.mp, maxMp: k.mp, walk: null };
  units.push(u); return u;
}

// ---------------------------------------------------------------- movement: move costs, enemies block, zone of control
function reachable(u) {
  const dist = { [key(u.c, u.r)]: 0 }, prev = {}, open = [[u.c, u.r]];
  const zoc = (c, r) => neighbors(c, r).some(n => { const o = unitAt(n[0], n[1]); return o && o.side !== u.side; });
  while (open.length) {
    open.sort((a, b) => dist[key(...a)] - dist[key(...b)]);
    const cur = open.shift(), d = dist[key(...cur)];
    if (d > 0 && zoc(...cur)) continue;
    for (const n of neighbors(...cur)) {
      const t = T(...n); if (!t) continue;
      const o = unitAt(...n); if (o && o.side !== u.side) continue;
      const nd = d + MOVE_COST[t]; if (nd > u.mp) continue;
      const k = key(...n); if (dist[k] === undefined || nd < dist[k]) { dist[k] = nd; prev[k] = cur; open.push(n); }
    }
  }
  return { dist, prev };
}
const walkers = [];
function stepWalkers(dt) {
  for (let i = walkers.length - 1; i >= 0; i--) {
    const u = walkers[i], w = u.walk, a = hexCenter(...w.path[w.i - 1]), b = hexCenter(...w.path[w.i]);
    w.t = Math.min(1, w.t + dt / (0.3 * MOVE_COST[T(...w.path[w.i])] ** 0.6));
    u.holder.position.x = a.x + (b.x - a.x) * w.t; u.holder.position.z = a.z + (b.z - a.z) * w.t;
    u.body.position.z = 0.3 - Math.abs(Math.sin(w.t * Math.PI * 2)) * 0.04;
    if (Math.abs(b.x - a.x) > 0.01) u.body.scale.x = b.x < a.x ? -1 : 1;
    if (w.t >= 1) { w.i++; w.t = 0; if (w.i >= w.path.length) { [u.c, u.r] = w.path[w.path.length - 1]; u.walk = null; walkers.splice(i, 1); if (selected === u) showMoves(u); } }
  }
}

// ---------------------------------------------------------------- selection, turns
const hint = document.getElementById("hint"), title = document.getElementById("title");
let selected = null, reach = null, turn = 1;
function describe(c, r) { const t = T(c, r); return t ? TNAME[t] + " · savunma %" + DEFENSE[t] + " · hareket bedeli " + MOVE_COST[t] : ""; }
function showMoves(u) {
  clearHi(); reach = reachable(u);
  const cells = Object.keys(reach.dist).map(k => k.split(",").map(Number)).filter(h => !unitAt(...h));
  hi(cells, hiMats.move); hi([[u.c, u.r]], hiMats.sel);
  hint.textContent = u.name + " · hareket " + u.mp + "/" + u.maxMp + " · " + describe(u.c, u.r);
}
function clickHex(c, r) {
  const u = unitAt(c, r);
  if (u && u.side === 1 && !u.walk) { selected = u; showMoves(u); return; }
  if (selected && reach && reach.dist[key(c, r)] !== undefined && !u) {
    const path = [[c, r]]; while (reach.prev[key(...path[0])]) path.unshift(reach.prev[key(...path[0])]);
    selected.mp -= reach.dist[key(c, r)]; selected.walk = { path, i: 1, t: 0 }; walkers.push(selected); clearHi(); return;
  }
  selected = null; reach = null; clearHi();
  hint.textContent = u ? u.name + " (düşman) · " + describe(c, r) : describe(c, r);
}
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let down = null;
renderer.domElement.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  const p = new THREE.Vector3(); if (ray.ray.intersectPlane(ground, p)) { const h = worldToHex(p.x, p.z); if (T(...h)) clickHex(...h); }
});
document.getElementById("end").onclick = () => { turn++; for (const u of units) u.mp = u.maxMp; selected = null; clearHi(); title.textContent = "Kuşatılan Elfler · " + turn + ". tur"; hint.textContent = "Yeni tur: bütün birliklerin hareketi yenilendi."; };
document.getElementById("grid").onclick = e => { gridGroup.visible = !gridGroup.visible; e.target.textContent = "Izgara: " + (gridGroup.visible ? "Açık" : "Kapalı"); };
let home = null;
document.getElementById("reset").onclick = () => { const k = units[0]; lookAt(k.holder.position.x, k.holder.position.z); };
addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------------------------------------------------------- frame
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), time = clock.elapsedTime;
  controls.update();
  { // keep the view inside the map
    const t = controls.target, hh = camera.position.y * K, hw = hh * camera.aspect, cl = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
    const nx = cl(t.x, hw, WW - hw), nz = cl(t.z, hh, WH - hh); camera.position.x += nx - t.x; camera.position.z += nz - t.z; t.x = nx; t.z = nz;
  }
  updateTiles(); stepWalkers(dt);
  let fi = 0; for (const v of U.upos.value) v.set(999, 0, 999, 0);
  units.forEach((u, i) => {
    const h = worldToHex(u.holder.position.x, u.holder.position.z), t = T(...h), wet = t === "river" || t === "swamp";
    if (t === "forest" && fi < 8) U.upos.value[fi++].set(u.holder.position.x, 0, u.holder.position.z, 1);
    const m = u.body.material.uniforms; m.sink.value += ((wet ? 0.2 : 0) - m.sink.value) * 0.15; m.dim.value = u.side === 1 && u.mp === 0 && !u.walk ? 1 : 0;
    u.sh.material.opacity = wet ? 0 : 0.4;
    const ph = (time * 0.6 + i * 0.37) % 1; u.rip.scale.set(0.7 + ph * 0.9, (0.7 + ph * 0.9) * ZS, 1); u.rip.material.opacity = wet ? (1 - ph) * 0.4 : 0;
    u.ring.material.opacity = u === selected ? 0.85 : 0;
  });
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- set up the first scenario
const free = (c, r) => { for (const h of [[c, r], ...neighbors(c, r)]) if (T(...h) && !unitAt(...h) && MOVE_COST[T(...h)] < 3) return h; return [c, r]; };
const put = async (kind, c, r, side) => addUnit(kind, ...free(c, r), side);
const st = M.starts;
await put("konrad", ...st[7], 1); await put("delfador", st[7][0] + 1, st[7][1], 1);
await put("spear", st[7][0] - 1, st[7][1] + 1, 1); await put("archer", st[7][0] + 1, st[7][1] + 1, 1); await put("spear", st[7][0], st[7][1] - 1, 1);
for (const [id, kind, kind2] of [[2, "orc2", "orc"], [3, "bandit", "orc"], [4, "orc2", "bandit"], [5, "bandit", "orc"], [6, "orc", "orc2"]]) { await put(kind, ...st[id], 2); await put(kind2, st[id][0] + 1, st[id][1] + 1, 2); }
lookAt(units[0].holder.position.x, units[0].holder.position.z);
updateTiles();
window.__dbg = { camera, controls, units, hexCenter, lookAt, tiles, M, clickHex, hiGroup };
window.__ready = true;
{ const l = document.getElementById("loading"); l.style.opacity = 0; setTimeout(() => l.remove(), 700); }
frame();
