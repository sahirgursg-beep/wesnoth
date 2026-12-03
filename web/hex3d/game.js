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
  foe: new THREE.MeshBasicMaterial({ color: 0xff5040, transparent: true, opacity: 0.22, depthTest: false }),
};
const hiGroup = new THREE.Group(); scene.add(hiGroup);
const clearHi = () => { while (hiGroup.children.length) hiGroup.remove(hiGroup.children[0]); };
function hi(cells, mat) { for (const [c, r] of cells) { const m = new THREE.Mesh(hiGeo, mat), p = hexCenter(c, r); m.position.set(p.x, 0.03, p.z); m.renderOrder = 2; hiGroup.add(m); } }

// ---------------------------------------------------------------- units: squads under a banner, heroes alone
const SPR = "./assets/painted/sprites/";
// hp, attack = [damage, strikes], optional ranged = [damage, strikes]
const KINDS = {
  konrad: { files: ["v_konrad", "konrad2", "konrad3"], h: 1.25, ranks: ["Konrad", "Komutan Konrad", "Lord Konrad"], mp: 6, hp: 38, melee: [7, 3], hero: true, align: 1 },
  delfador: { files: ["v_delfador"], h: 1.2, ranks: ["Delfador", "Başbüyücü Delfador"], mp: 5, hp: 60, melee: [8, 2], ranged: [12, 4], hero: true, align: 0 },
  ethiliel: { files: ["ethiliel"], h: 1.2, ranks: ["Ethiliel"], mp: 5, hp: 42, melee: [5, 2], ranged: [7, 3], hero: true, align: 0 },
  galdrad: { files: ["galdrad"], h: 1.2, ranks: ["Galdrad"], mp: 5, hp: 52, melee: [9, 4], hero: true, align: 0 },
  elf: { files: ["elf1", "elf2", "elf3"], thin: ["elf1h", "elf1f"], h: 1.15, ranks: ["Elf Savaşçılar", "Elf Kahramanlar", "Elf Şampiyonlar"], mp: 5, hp: 33, melee: [5, 4], ranged: [3, 3], cost: 14, align: 0 },
  elfbow: { files: ["elfbow1", "elfbow2", "elfbow3"], thin: ["elfbow1h", "elfbow1f"], h: 1.1, ranks: ["Elf Okçular", "Elf Korucular", "Elf Nişancılar"], mp: 6, hp: 29, melee: [5, 2], ranged: [5, 4], cost: 17, align: 0 },
  hsp: { files: ["hsp1", "hsp2", "hsp3"], thin: ["hsp1h", "hsp1f"], h: 1.15, ranks: ["Mızrakçılar", "Kılıç Ustaları", "Kraliyet Muhafızları"], mp: 5, hp: 36, melee: [7, 3], cost: 14, align: 1 },
  hhv: { files: ["hhv1", "hhv2", "hhv3"], thin: ["hhv1h", "hhv1f"], h: 1.1, ranks: ["Ağır Piyade", "Şok Birliği", "Demir Yumruklar"], mp: 4, hp: 38, melee: [11, 2], cost: 19, align: 1 },
  hbw: { files: ["hbw1", "hbw2", "hbw3"], thin: ["hbw1h", "hbw1f"], h: 1.1, ranks: ["Okçular", "Uzun Yaycılar", "Usta Yaycılar"], mp: 5, hp: 33, melee: [4, 2], ranged: [6, 3], cost: 14, align: 1 },
};
const texCache = {};
const tex = f => texCache[f] || (texCache[f] = loader.loadAsync(SPR + f + ".png").then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }));
const units = [];
const unitAt = (c, r) => units.find(u => u.c === c && u.r === r);
// the picture of a unit follows its state: fewer soldiers as it weakens, finer arms as it advances
function spriteOf(u) { const k = KINDS[u.kind], f = u.hp / u.maxHp; if (u.level === 1 && k.thin && f <= 0.66) return [k.thin[f <= 0.33 ? 1 : 0], k.h * (f <= 0.33 ? 0.82 : 0.92)]; return [k.files[Math.min(u.level, k.files.length) - 1], k.h * (1 + 0.06 * (Math.min(u.level, k.files.length) - 1)) * (u.leader ? 1.1 : 1)]; }
async function dress(u) {
  const [file, h] = spriteOf(u); if (u.file === file) return; u.file = file;
  const t = await tex(file); if (u.file !== file) return;
  const w = h * t.image.width / t.image.height, g = new THREE.PlaneGeometry(w, h); g.rotateX(-Math.PI / 2); g.translate(0, 0, -h / 2);
  u.body.geometry.dispose(); u.body.geometry = g; u.body.material.uniforms.map.value = t;
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, w / 2 + h * 0.6, 0, h * 0.2, -w / 2 + h * 0.6, 0, h * 0.2], 3));
  sg.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); sg.setIndex([0, 2, 1, 0, 3, 2]);
  u.sh.geometry.dispose(); u.sh.geometry = sg; u.sh.material.map = t; u.sh.material.needsUpdate = true;
}
const BODY_FS = "uniform sampler2D map; uniform float sink, dim, flash; varying vec2 vUv; void main(){ vec4 c = texture2D(map, vUv); c.a *= smoothstep(sink - 0.04, sink + 0.04, vUv.y); if (c.a < 0.02) discard; c.rgb *= 1.0 - dim * 0.45; c.rgb = mix(c.rgb, vec3(1.0, 0.25, 0.15), flash * 0.6); gl_FragColor = c;\n#include <colorspace_fragment>\n}";
async function addUnit(kind, c, r, side, opts = {}) {
  const k = KINDS[kind];
  const holder = new THREE.Group();
  const blank = new THREE.PlaneGeometry(0.01, 0.01);
  const sh = new THREE.Mesh(blank.clone(), new THREE.MeshBasicMaterial({ color: 0x0a0f05, transparent: true, opacity: 0.4, depthTest: false, side: THREE.DoubleSide })); sh.renderOrder = 3; sh.position.z = 0.28;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 48), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0, depthTest: false }));
  ring.rotation.x = -Math.PI / 2; ring.scale.y = ZS; ring.renderOrder = 3;
  const rip = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 40), new THREE.MeshBasicMaterial({ color: 0xe8f4f8, transparent: true, opacity: 0, depthTest: false }));
  rip.rotation.x = -Math.PI / 2; rip.position.z = 0.12; rip.renderOrder = 3;
  const body = new THREE.Mesh(blank.clone(), new THREE.ShaderMaterial({ transparent: true, depthTest: false, uniforms: { map: { value: null }, sink: { value: 0 }, dim: { value: 0 }, flash: { value: 0 } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }", fragmentShader: BODY_FS }));
  body.position.z = 0.3; body.renderOrder = 4;
  const bar = new THREE.Group(); bar.position.set(0, 0, 0.46);
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.09), new THREE.MeshBasicMaterial({ color: 0x1a120a, transparent: true, opacity: 0.75, depthTest: false })); bg.rotation.x = -Math.PI / 2; bg.renderOrder = 7;
  const fgG = new THREE.PlaneGeometry(0.86, 0.05); fgG.translate(0.43, 0, 0);
  const fg = new THREE.Mesh(fgG, new THREE.MeshBasicMaterial({ color: side === 1 ? 0x7fd35a : 0xe0503c, depthTest: false, transparent: true })); fg.rotation.x = -Math.PI / 2; fg.position.x = -0.43; fg.renderOrder = 8;
  bar.add(bg, fg);
  holder.add(sh, ring, rip, body, bar);
  const p = hexCenter(c, r); holder.position.set(p.x, 0.04, p.z); scene.add(holder);
  const hp = Math.round(k.hp * (opts.leader ? 1.2 : 1));
  const u = { kind, name: (opts.leader ? "Komutan · " : "") + k.ranks[0], hero: !!k.hero, leader: !!opts.leader, side, c, r, holder, body, ring, rip, sh, fg, mp: k.mp, maxMp: k.mp, hp, maxHp: hp,
    melee: [...k.melee], ranged: k.ranged ? [...k.ranged] : null, align: k.align, level: 1, xp: 0, maxXp: 28, attacked: false, walk: null, file: null };
  await dress(u); units.push(u); return u;
}
function removeUnit(u) { scene.remove(u.holder); units.splice(units.indexOf(u), 1); if (selected === u) { selected = null; clearHi(); } }

// floating numbers and messages
const fx = [];
function floatText(u, text, color) {
  const d = document.createElement("div"); d.textContent = text; d.style.cssText = "position:fixed;z-index:6;font-weight:700;font-size:17px;pointer-events:none;text-shadow:0 1px 3px #000,0 0 2px #000;color:" + color;
  document.body.appendChild(d); fx.push({ d, p: u.holder.position.clone(), t: 0 });
}
function stepFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; const v = f.p.clone().project(camera);
    f.d.style.left = ((v.x + 1) / 2 * innerWidth - 12) + "px"; f.d.style.top = ((1 - v.y) / 2 * innerHeight - 40 - f.t * 45) + "px"; f.d.style.opacity = 1 - f.t / 1.1;
    if (f.t > 1.1) { f.d.remove(); fx.splice(i, 1); } }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- time of day
const TOD = [["Şafak", 0, 0xfff0e0], ["Sabah", 1, 0xffffff], ["Öğleden sonra", 1, 0xffffff], ["Alacakaranlık", 0, 0xffd8b8], ["Gece", -1, 0x8894c8], ["Gece yarısı", -1, 0x7a86bc]];
const tod = () => TOD[(turn - 1) % 6];
function todBonus(u) { return 1 + 0.25 * u.align * tod()[1]; }
const tint = new THREE.Color(0xffffff);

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
    w.t = Math.min(1, w.t + dt / (0.26 * MOVE_COST[T(...w.path[w.i])] ** 0.6));
    u.holder.position.x = a.x + (b.x - a.x) * w.t; u.holder.position.z = a.z + (b.z - a.z) * w.t;
    u.body.position.z = 0.3 - Math.abs(Math.sin(w.t * Math.PI * 2)) * 0.04;
    if (Math.abs(b.x - a.x) > 0.01) u.body.scale.x = b.x < a.x ? -1 : 1;
    if (w.t >= 1) { w.i++; w.t = 0; if (w.i >= w.path.length) { u.walk = null; walkers.splice(i, 1); w.done(); } }
  }
}
function moveTo(u, c, r, reach) {
  return new Promise(done => {
    if (u.c === c && u.r === r) return done();
    const path = [[c, r]]; while (reach.prev[key(...path[0])]) path.unshift(reach.prev[key(...path[0])]);
    u.mp -= reach.dist[key(c, r)]; [u.c, u.r] = [c, r];
    u.walk = { path, i: 1, t: 0, done: () => { arrive(u); done(); } }; walkers.push(u);
  });
}

// ---------------------------------------------------------------- villages, gold, recruiting
const owner = {};                                      // village hex -> side
const flags = {};
const gold = { 1: 100, 2: 60 };
function arrive(u) {
  if (T(u.c, u.r) === "village" && owner[key(u.c, u.r)] !== u.side) {
    owner[key(u.c, u.r)] = u.side; u.mp = 0;
    let f = flags[key(u.c, u.r)]; if (!f) { f = flags[key(u.c, u.r)] = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshBasicMaterial({ depthTest: false })); f.rotation.x = -Math.PI / 2; const p = hexCenter(u.c, u.r); f.position.set(p.x + 0.75, 0.05, p.z - 0.45); f.renderOrder = 5; scene.add(f); }
    f.material.color.set(u.side === 1 ? 0xd8392b : 0x2f6fe0);
    if (u.side === 1) floatText(u, "Köy alındı", "#ffe9a8");
  }
  if (u.hero && u.side === 1 && u.c <= 1) {
    if (atEdge("konrad") && atEdge("delfador")) win();
    else if (!warned) { warned = true; say(u.kind === "konrad" ? [["Konrad", "Acele et Delfador! Sensiz gitmiyorum."]] : [["Delfador", "Çabuk ol Konrad! Ya birlikte gideriz ya da hiç."]]); }
  }
  updateHud();
}
const villagesOf = s => Object.values(owner).filter(v => v === s).length;
function castleHexes(c, r) {                             // free castle hexes joined to this keep
  const seen = { [key(c, r)]: 1 }, open = [[c, r]], out = [];
  while (open.length) { const cur = open.shift(); for (const n of neighbors(...cur)) { const t = T(...n); if ((t === "castle" || t === "keep") && !seen[key(...n)]) { seen[key(...n)] = 1; open.push(n); if (!unitAt(...n)) out.push(n); } } }
  return out;
}
async function recruit(leader, kind) {
  const spots = castleHexes(leader.c, leader.r), cost = KINDS[kind].cost;
  if (!spots.length || gold[leader.side] < cost) return null;
  gold[leader.side] -= cost; const u = await addUnit(kind, ...spots[0], leader.side); u.mp = 0; u.attacked = true; updateHud(); return u;
}

// ---------------------------------------------------------------- combat, in the Wesnoth manner
function weapons(a, d, dist) {                           // attacker's best weapon and the defender's answer at that range
  const wa = dist > 1 ? null : a.ranged && a.ranged[0] * a.ranged[1] > a.melee[0] * a.melee[1] ? "ranged" : "melee";
  return { wa, wd: d[wa] ? wa : null };
}
async function fight(a, d) {
  const { wa, wd } = weapons(a, d, 1); a.attacked = true; a.mp = 0;
  const hit = async (x, y, w) => {
    const dmg = Math.max(1, Math.round(x[w][0] * todBonus(x))), chance = 1 - DEFENSE[T(y.c, y.r)] / 100;
    const dx = (y.holder.position.x - x.holder.position.x) * 0.25, dz = (y.holder.position.z - x.holder.position.z) * 0.25;
    x.holder.position.x += dx; x.holder.position.z += dz; await sleep(110); x.holder.position.x -= dx; x.holder.position.z -= dz;
    if (Math.random() < chance) { y.hp -= dmg; floatText(y, "-" + dmg, "#ff7060"); y.body.material.uniforms.flash.value = 1; } else floatText(y, "ıska", "#e8e0c8");
    await sleep(230);
  };
  for (let i = 0; i < Math.max(a[wa][1], wd ? d[wd][1] : 0); i++) {
    if (i < a[wa][1] && a.hp > 0 && d.hp > 0) await hit(a, d, wa);
    if (wd && i < d[wd][1] && a.hp > 0 && d.hp > 0) await hit(d, a, wd);
  }
  for (const [x, y] of [[a, d], [d, a]]) {
    if (x.hp <= 0) continue;
    x.xp += y.hp <= 0 ? 8 * y.level : y.level;
    if (x.xp >= x.maxXp) { x.xp -= x.maxXp; x.maxXp = Math.round(x.maxXp * 1.6); x.level++; x.maxHp = Math.round(x.maxHp * 1.3); x.hp = x.maxHp; x.melee[0] += 2; if (x.ranged) x.ranged[0] += 2; const rk = KINDS[x.kind].ranks; x.name = (x.leader ? "Komutan · " : "") + rk[Math.min(x.level, rk.length) - 1]; floatText(x, x.name + " (seviye " + x.level + ")", "#ffe060"); }
  }
  for (const x of [a, d]) if (x.hp <= 0) { floatText(x, x.name + " dağıldı", "#ffb0a0"); const k = x.kind, s = x.side, l = x.leader; removeUnit(x); if (k === "konrad" || k === "delfador") lose(x.name); }
  updateHud();
}

// ---------------------------------------------------------------- selection and the player's turn
const hint = document.getElementById("hint"), title = document.getElementById("title"), panel = document.getElementById("panel");
let selected = null, reach = null, turn = 1, busy = false, over = false, warned = false;
const atEdge = id => { const u = units.find(x => x.kind === id); return u && u.c <= 1; };
function statLine(u) { return u.name + (u.level > 1 ? " (sv " + u.level + ")" : "") + " · can " + Math.max(0, u.hp) + "/" + u.maxHp + " · " + (u.ranged ? "ok/büyü " + u.ranged[0] + "×" + u.ranged[1] + ", " : "") + "yakın " + u.melee[0] + "×" + u.melee[1] + " · tecrübe " + u.xp + "/" + u.maxXp; }
function describe(c, r) { const t = T(c, r); return t ? TNAME[t] + " (savunma %" + DEFENSE[t] + ")" : ""; }
function updateHud() {
  title.textContent = "Kuşatılan Elfler · " + turn + ". tur · " + tod()[0] + " · Altın " + gold[1] + " · Köy " + villagesOf(1);
  for (const u of units) { u.fg.scale.x = Math.max(0.001, u.hp / u.maxHp); dress(u); }
  const k = selected; panel.innerHTML = "";
  if (k && k.hero && k.kind === "konrad" && T(k.c, k.r) === "keep" && !busy) for (const kind of ["elf", "elfbow"]) {
    const b = document.createElement("button"); b.textContent = KINDS[kind].ranks[0] + " topla (" + KINDS[kind].cost + " altın)"; b.disabled = gold[1] < KINDS[kind].cost || !castleHexes(k.c, k.r).length;
    b.onclick = async () => { await recruit(k, kind); showMoves(k); }; panel.appendChild(b);
  }
}
function targetsOf(u) {                                  // enemies this unit can still strike this turn, with the hex to strike from
  const out = new Map(); if (u.attacked) return out;
  for (const k of Object.keys(reach.dist)) { const h = k.split(",").map(Number); if (unitAt(...h) && unitAt(...h) !== u) continue;
    for (const n of neighbors(...h)) { const e = unitAt(...n); if (e && e.side !== u.side && (!out.has(e) || reach.dist[k] < reach.dist[key(...out.get(e))])) out.set(e, h); } }
  return out;
}
function showMoves(u) {
  clearHi(); reach = reachable(u);
  hi(Object.keys(reach.dist).map(k => k.split(",").map(Number)).filter(h => !unitAt(...h)), hiMats.move); hi([[u.c, u.r]], hiMats.sel);
  hi([...targetsOf(u).keys()].map(e => [e.c, e.r]), hiMats.foe);
  hint.textContent = statLine(u) + " · hareket " + u.mp + "/" + u.maxMp + " · " + describe(u.c, u.r); updateHud();
}
async function clickHex(c, r) {
  if (busy || over) return;
  const u = unitAt(c, r);
  if (u && u.side === 1) { selected = u; showMoves(u); return; }
  if (selected && reach) {
    if (u) { const from = targetsOf(selected).get(u); if (from) { busy = true; clearHi(); const s = selected; await moveTo(s, ...from, reach); if (units.includes(s) && units.includes(u)) await fight(s, u); busy = false; if (units.includes(s)) showMoves(s); else updateHud(); return; } }
    else if (reach.dist[key(c, r)] !== undefined) { busy = true; clearHi(); const s = selected; await moveTo(s, c, r, reach); busy = false; showMoves(s); return; }
  }
  selected = null; reach = null; clearHi(); updateHud();
  hint.textContent = u ? statLine(u) + " · " + describe(c, r) : describe(c, r) + (c <= 1 ? " · batı kenarı: kaçış yolu" : "");
}

// ---------------------------------------------------------------- the enemy's turn
const hexDist = (a, b) => { const ax = a[0], az = a[1] - (a[0] - (a[0] & 1)) / 2, bx = b[0], bz = b[1] - (b[0] - (b[0] & 1)) / 2; return Math.max(Math.abs(ax - bx), Math.abs(az - bz), Math.abs(ax + az - bx - bz)); };
async function enemyTurn() {
  busy = true; hint.textContent = "Düşman hamle yapıyor…";
  gold[2] += 1 + villagesOf(2);
  for (const u of units.filter(x => x.side === 2)) {
    if (over || !units.includes(u)) continue;
    const foes = units.filter(x => x.side === 1); if (!foes.length) break;
    const near = foes.reduce((a, b) => (hexDist([u.c, u.r], [a.c, a.r]) < hexDist([u.c, u.r], [b.c, b.r]) ? a : b));
    if (u.leader) {                                      // leaders hold their keep and raise troops
      if (T(u.c, u.r) === "keep") { const kinds = ["hsp", "hbw", "hhv"].filter(k => KINDS[k].cost <= gold[2]); if (kinds.length && turn % 2 === 0 && units.filter(x => x.side === 2).length < 16) await recruit(u, kinds[Math.floor(Math.random() * kinds.length)]); }
      if (hexDist([u.c, u.r], [near.c, near.r]) > 1) continue;
    }
    if (hexDist([u.c, u.r], [near.c, near.r]) > 12 && !u.leader && Math.random() < 0.7) continue;   // far-off troops gather slowly
    reach = reachable(u);
    const tg = u.leader ? new Map([...targetsOf(u)].filter(([e, h]) => h[0] === u.c && h[1] === u.r)) : targetsOf(u);
    if (tg.size) { const e = [...tg.keys()].reduce((a, b) => (a.hp < b.hp ? a : b)); await moveTo(u, ...tg.get(e), reach); if (units.includes(e)) await fight(u, e); continue; }
    if (u.leader) continue;
    let best = null, bs = 1e9;                           // otherwise march: toward a free village close by, else toward the nearest foe
    for (const k of Object.keys(reach.dist)) { const h = k.split(",").map(Number); if (unitAt(...h)) continue;
      let s = hexDist(h, [near.c, near.r]); if (T(...h) === "village" && owner[k] !== 2) s -= 4; if (s < bs) { bs = s; best = h; } }
    if (best) await moveTo(u, ...best, reach);
  }
  // new turn
  turn++; reach = null;
  for (const u of units) { u.mp = u.maxMp; u.attacked = false; const v = T(u.c, u.r) === "village"; if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + (v ? 8 : 2)); }
  gold[1] += 2 + villagesOf(1);
  busy = false; selected = null; clearHi(); updateHud();
  if (!over) hint.textContent = turn + ". tur · " + tod()[0] + (tod()[1] < 0 ? " · gece: insan askerler zayıf" : tod()[1] > 0 ? " · gündüz: insan askerler güçlü" : "");
  if (turn > TURNS && !over) lose(null);
}
const TURNS = 20;

// ---------------------------------------------------------------- story
const dlg = document.getElementById("dlg");
function say(lines) { return new Promise(done => { let i = 0; const show = () => { if (i >= lines.length) { dlg.style.display = "none"; return done(); } dlg.innerHTML = "<b>" + lines[i][0] + "</b><br>" + lines[i][1] + "<i>dokun</i>"; dlg.style.display = "block"; i++; }; dlg.onclick = show; show(); }); }
async function win() { if (over) return; over = true; await say([["Delfador", "Gitme vakti Konrad! Haydi!"], ["Konrad", "Elbette haklısın Delfador. Peki buradaki dostlarımıza ne olacak?"], ["Delfador", "Elfler savaşacak. Belki üstün bile gelirler. Ama korkarım onlar için işler hiç iyi görünmüyor. Şimdi bunu konuşmayalım. İleri!"], ["Zafer", "Konrad ve Delfador batıya kaçtı. İlk bölüm tamamlandı."]]); }
async function lose(who) { if (over) return; over = true; await say(who ? [["Yenilgi", who + " düştü."], ["", "Yeniden denemek için sayfayı yenile."]] : [["Asker", "Generalim, batı ormanını ele geçirdik ve elf yollarını tuttuk! Geri kalanlar birazdan burada olur."], ["Delfador", "Vaktimiz doldu! Artık kaçış yok..."], ["", "Yeniden denemek için sayfayı yenile."]]); }

const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let down = null;
renderer.domElement.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  const p = new THREE.Vector3(); if (ray.ray.intersectPlane(ground, p)) { const h = worldToHex(p.x, p.z); if (T(...h)) clickHex(...h); }
});
document.getElementById("end").onclick = () => { if (!busy && !over) { selected = null; clearHi(); enemyTurn(); } };
document.getElementById("grid").onclick = e => { gridGroup.visible = !gridGroup.visible; e.target.textContent = "Izgara: " + (gridGroup.visible ? "Açık" : "Kapalı"); };
document.getElementById("reset").onclick = () => { const k = units.find(u => u.kind === "konrad"); if (k) lookAt(k.holder.position.x, k.holder.position.z); };
addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------------------------------------------------------- frame
const clock = new THREE.Clock();
const goalMat = new THREE.MeshBasicMaterial({ color: 0x60d0ff, transparent: true, opacity: 0.3, depthTest: false });
for (let r = 0; r < NR; r++) for (let c = 0; c <= 1; c++) if (MOVE_COST[T(c, r)] < 3) { const m = new THREE.Mesh(hiGeo, goalMat), p = hexCenter(c, r); m.position.set(p.x, 0.03, p.z); m.renderOrder = 2; scene.add(m); }
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), time = clock.elapsedTime;
  controls.update();
  { const t = controls.target, hh = camera.position.y * K, hw = hh * camera.aspect, cl = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
    const nx = cl(t.x, hw, WW - hw), nz = cl(t.z, hh, WH - hh); camera.position.x += nx - t.x; camera.position.z += nz - t.z; t.x = nx; t.z = nz; }
  updateTiles(); stepWalkers(dt); stepFx(dt);
  tint.lerp(new THREE.Color(tod()[2]), 0.05); for (const g of tiles.values()) if (g.children[0]) g.children[0].material.color.copy(tint);
  goalMat.opacity = 0.2 + 0.12 * Math.sin(time * 3);
  for (const v of U.upos.value) v.set(999, 0, 999, 0);
  let fi = 0;
  units.forEach((u, i) => {
    const h = worldToHex(u.holder.position.x, u.holder.position.z), t = T(...h), wet = t === "river" || t === "swamp";
    if (t === "forest" && fi < 8) U.upos.value[fi++].set(u.holder.position.x, 0, u.holder.position.z, 1);
    const m = u.body.material.uniforms; m.sink.value += ((wet ? 0.2 : 0) - m.sink.value) * 0.15; m.flash.value *= 0.88;
    m.dim.value = u.side === 1 && u.mp === 0 && (u.attacked || true) && !u.walk && !busy ? 1 : 0;
    u.sh.material.opacity = wet ? 0 : 0.4;
    const ph = (time * 0.6 + i * 0.37) % 1; u.rip.scale.set(0.7 + ph * 0.9, (0.7 + ph * 0.9) * ZS, 1); u.rip.material.opacity = wet ? (1 - ph) * 0.4 : 0;
    u.ring.material.opacity = u === selected ? 0.85 : 0;
  });
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- set up the first scenario
const free = (c, r) => { for (const h of [[c, r], ...neighbors(c, r)]) if (T(...h) && !unitAt(...h) && MOVE_COST[T(...h)] < 3) return h; return [c, r]; };
const st = M.starts;
await addUnit("konrad", ...free(16, 7), 1); await addUnit("delfador", ...free(17, 7), 1);
// the Aethenwood elves hold their keeps and fight beside you
await addUnit("ethiliel", ...st[7], 1); await addUnit("elfbow", ...free(st[7][0] + 1, st[7][1]), 1); await addUnit("elf", ...free(st[7][0], st[7][1] - 1), 1);
await addUnit("galdrad", ...free(35, 16), 1); await addUnit("elfbow", ...free(36, 16), 1); await addUnit("elf", ...free(35, 17), 1);
// Asheviere's army closes in from five sides
for (const [id, kind, kind2] of [[2, "hhv", "hsp"], [3, "hbw", "hsp"], [4, "hhv", "hbw"], [5, "hbw", "hsp"], [6, "hsp", "hhv"]]) { await addUnit(kind, ...st[id], 2, { leader: true }); await addUnit(kind2, ...free(st[id][0] + 1, st[id][1] + 1), 2); }
lookAt(units[0].holder.position.x, units[0].holder.position.z);
updateTiles(); updateHud();
window.__dbg = { camera, controls, units, hexCenter, lookAt, tiles, M, clickHex, hiGroup, enemyTurn, gold, owner, fight, recruit, state: () => ({ turn, busy, over }) };
window.__ready = true;
{ const l = document.getElementById("loading"); l.style.opacity = 0; setTimeout(() => l.remove(), 700); }
frame();
say([["Konrad", "Buradayım Delfador! Beni yine talim için çağırdığını sanmıştım ama ormandan duman yükseliyor. Neler oluyor?"],
  ["Ethiliel", "Kraliçen Asheviere'den bela geldi çocuk! Gençliğin boyunca seni barındırdığımızı biliyor. Şimdi ateşli bir intikamla ve Aethenwood için karanlık bir çağın şafağıyla geliyor."],
  ["Delfador", "Ben çoktan yaralandım. Korkarım doğrudan senin peşinde, Efendi Konrad!"],
  ["Delfador", "Bizi neredeyse kuşattılar ama hâlâ batıya kaçabiliriz. Seni koruyacağım!"],
  ["Konrad", "Peki ya elfler? Onlar bizim dostumuz! Savaşmalarına yardım etmeliyiz!"],
  ["Galdrad", "Asheviere hepimizin düşmanı. İstilacılarla biz savaşacağız, ama sen kaçmalısın Konrad. Lord Kalenz senin güvenliğini emretti. Kaçman şart!"],
  ["Delfador", "Galdrad haklı. Hayatını bu kadar kolay harcama, Majesteleri."],
  ["Delfador", "Artık ardımıza bakamayız. Çabucak kaçmalıyız!"],
  ["Hedef", "Konrad ve Delfador'u haritanın batı kenarına (mavi yanan altıgenler) ulaştır. İkisinden biri düşerse kaybedersin. Süre: " + TURNS + " tur."]]);
