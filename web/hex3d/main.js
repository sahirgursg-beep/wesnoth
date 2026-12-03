// Wesnoth 3D prototype: a hex battlefield in a lit 3D world.
// Assets: KayKit Medieval Hexagon Pack + Adventurers (CC0, Kay Lousberg).
import * as THREE from "three";
import { GLTFLoader } from "./vendor/loaders/GLTFLoader.js";
import { OrbitControls } from "./vendor/controls/OrbitControls.js";
import * as SkeletonUtils from "./vendor/utils/SkeletonUtils.js";

// ---------------------------------------------------------------- hex maths
// Pointy-top hexes, odd rows shifted right ("odd-r" offset coordinates).
const SQ3 = Math.sqrt(3);
const R = 2 / SQ3;                       // KayKit hex: 2 units across the flats
const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]; // axial, angle k*60deg toward +z

const toAxial = (c, r) => [c - (r - (r & 1)) / 2, r];
const toOffset = (q, r) => [q + (r - (r & 1)) / 2, r];
const key = (c, r) => c + "," + r;
function hexCenter(c, r) {
  const [q] = toAxial(c, r);
  return new THREE.Vector3(SQ3 * R * (q + r / 2), 0, 1.5 * R * r);
}
function worldToHex(x, z) {
  const qf = (SQ3 / 3 * x - 1 / 3 * z) / R, rf = (2 / 3 * z) / R;
  let xq = qf, zq = rf, yq = -qf - rf;
  let rq = Math.round(xq), rr = Math.round(zq), ry = Math.round(yq);
  const dq = Math.abs(rq - xq), dr = Math.abs(rr - zq), dy = Math.abs(ry - yq);
  if (dq > dr && dq > dy) rq = -rr - ry; else if (dr > dy) rr = -rq - ry;
  return toOffset(rq, rr);
}
function neighbor(c, r, k) {
  const [q, rr] = toAxial(c, r);
  return toOffset(q + DIRS[k][0], rr + DIRS[k][1]);
}
function dirTo(a, b) {
  for (let k = 0; k < 6; k++) { const n = neighbor(a[0], a[1], k); if (n[0] === b[0] && n[1] === b[1]) return k; }
  return -1;
}

// ---------------------------------------------------------------- the map
// The scene of the chosen style picture: a river on the left with a bridge,
// a village in the middle, a castle on a hill, forest and mountains to the right.
const W = 18, H = 13;
const T = {};          // terrain per hex
const ELEV = {};       // height of the hex surface
for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { T[key(c, r)] = "grass"; ELEV[key(c, r)] = 0; }
const set = (c, r, t) => { if (c >= 0 && c < W && r >= 0 && r < H) T[key(c, r)] = t; };

const RIVER = [[7, -1], [6, 0], [5, 1], [5, 2], [4, 3], [4, 4], [3, 5], [3, 6], [3, 7], [3, 8], [3, 9], [4, 10], [4, 11], [4, 12], [4, 13]];
const BRIDGE = [3, 7];
const ROAD = [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 6], [7, 6], [8, 6]];
for (const [c, r] of RIVER) set(c, r, "river");
for (const [c, r] of ROAD) if (T[key(c, r)] !== "river") set(c, r, "road");
set(...BRIDGE, "bridge");
// village
for (const [c, r] of [[7, 5], [8, 5], [9, 6], [7, 7], [8, 7]]) set(c, r, "village");
// castle on a raised hill
const CASTLE = [11, 3];
set(...CASTLE, "castle");
for (const [c, r] of [[10, 2], [11, 2], [10, 3], [12, 3], [11, 4], [10, 4]]) { set(c, r, "hill"); }
ELEV[key(...CASTLE)] = 1.0;
for (const [c, r] of [[10, 2], [11, 2], [10, 3], [12, 3], [11, 4], [10, 4]]) ELEV[key(c, r)] = 0.5;
// forests
for (let r = 5; r < H; r++) for (let c = 10; c < 15; c++) if ((c * 7 + r * 3) % 9 !== 0 && T[key(c, r)] === "grass") set(c, r, "forest");
for (const [c, r] of [[12, 0], [13, 0], [13, 1], [12, 1], [13, 2], [14, 3], [13, 4], [12, 5], [9, 10], [9, 11], [8, 12], [9, 12], [0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [2, 0]]) if (T[key(c, r)] === "grass") set(c, r, "forest");
// mountains on the right edge
for (let r = 0; r < H; r++) for (let c = 15; c < W; c++) { set(c, r, "mountain"); ELEV[key(c, r)] = c > 15 ? 0.5 : 0.25; }
for (const [c, r] of [[14, 0], [14, 1], [14, 2]]) { set(c, r, "mountain"); ELEV[key(c, r)] = 0.25; }
// a few lone trees and rocks on the meadow
const DECO = [[1, 4, "tree_single_A"], [2, 10, "tree_single_B"], [6, 10, "tree_single_A"], [9, 1, "tree_single_B"], [7, 2, "rock_single_A"], [1, 11, "rock_single_C"], [6, 4, "tree_single_B"]];

const MOVE_COST = { grass: 1, road: 1, bridge: 1, village: 1, castle: 1, hill: 2, forest: 2, river: 3, mountain: 3 };
const DEFENSE = { grass: 40, road: 40, bridge: 40, village: 60, castle: 60, hill: 50, forest: 50, river: 20, mountain: 60 };
const TNAME = { grass: "Çayır", road: "Yol", bridge: "Köprü", village: "Köy", castle: "Kale", hill: "Tepe", forest: "Orman", river: "Sığ su", mountain: "Dağ" };

// ---------------------------------------------------------------- renderer
const view = document.getElementById("view");
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.5, 300);
const center = hexCenter(W / 2 - 1, H / 2);
const CAM0 = { pos: new THREE.Vector3(center.x - 4, 21, center.z + 19), target: new THREE.Vector3(center.x - 1, 0, center.z + 0.5) };
camera.position.copy(CAM0.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(CAM0.target);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = false;
controls.minDistance = 7;
controls.maxDistance = 48;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = 1.15;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.update();

// light
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a4a2a, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2b0, 3.0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
const sc = sun.shadow.camera;
sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120;
sc.layers.enable(1);                      // clouds only cast shadows
scene.add(sun, sun.target);
sun.target.position.copy(center);

const TOD = [
  { name: "Sabah", sun: 0xffd2a0, si: 2.4, dir: [-25, 18, -6], sky: 0xb9cfe0, ground: 0x5b4a30, hi: 0.85, bg: 0xa9c2d6, fog: 0xbfd0d8 },
  { name: "Öğleden sonra", sun: 0xffe2b0, si: 2.5, dir: [-18, 30, 12], sky: 0xcfe3ff, ground: 0x5a4a2a, hi: 0.9, bg: 0x9fc0dc, fog: 0xc7d6dd },
  { name: "Akşam", sun: 0xff9a5a, si: 2.2, dir: [24, 11, 8], sky: 0xffb98a, ground: 0x3d2a24, hi: 0.6, bg: 0xd99a72, fog: 0xd8a585 },
  { name: "Gece", sun: 0x9db8ff, si: 0.9, dir: [10, 26, -14], sky: 0x2a3a66, ground: 0x0f1220, hi: 0.45, bg: 0x141c33, fog: 0x1a2440 },
];
let todIndex = 1;
function applyTod(i) {
  const t = TOD[i];
  sun.color.set(t.sun); sun.intensity = t.si;
  sun.position.set(center.x + t.dir[0], t.dir[1], center.z + t.dir[2]);
  hemi.color.set(t.sky); hemi.groundColor.set(t.ground); hemi.intensity = t.hi;
  scene.background = new THREE.Color(t.bg);
  scene.fog = new THREE.Fog(t.fog, 45, 110);
  document.getElementById("tod").textContent = "Işık: " + t.name;
}
applyTod(todIndex);

// ---------------------------------------------------------------- assets
const loader = new GLTFLoader();
const cache = {};
function load(name, file) {
  file = file || name + ".gltf";
  if (!cache[name]) cache[name] = new Promise((ok, err) => loader.load("./assets/" + file, ok, undefined, err));
  return cache[name];
}
// painted ground: wherever a model uses the atlas' flat grass colour, show a
// hand-painted grass texture laid out in world space, so it runs on seamlessly
// from hex to hex, over hills and around trees.
const grassTex = new THREE.TextureLoader().load("./assets/grass_paint.jpg");
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
grassTex.colorSpace = THREE.SRGBColorSpace;
grassTex.anisotropy = 4;
const patched = new WeakSet();
function paintGround(mat) {
  if (patched.has(mat)) return;
  patched.add(mat);
  mat.onBeforeCompile = sh => {
    sh.uniforms.grassTex = { value: grassTex };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nuniform sampler2D grassTex;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        {
          vec3 c = pow(diffuseColor.rgb, vec3(1.0 / 2.2));        // back to sRGB-ish for the tests
          float lum = dot(c, vec3(0.3, 0.59, 0.11));
          // KayKit grass family: yellow-green, red close to green, very little blue
          if (abs(c.r - c.g) < 0.06 && c.g - c.b > 0.3 && c.b < 0.3 && c.g > 0.45) {
            vec3 g1 = texture2D(grassTex, vWPos.xz * 0.085).rgb;
            vec3 g2 = texture2D(grassTex, vWPos.xz * 0.021 + vec2(0.37, 0.71)).rgb;
            float shade = clamp(lum / 0.69, 0.55, 1.08);           // keep the model's darker sides darker
            diffuseColor.rgb = mix(g1, g2, 0.4) * vec3(0.86, 1.02, 0.72) * 1.08 * shade;
          }
          // KayKit tree greens (teal): deepen to painted forest greens with some variation
          else if (c.r < 0.12 && c.g > 0.3 && c.b > 0.2) {
            vec3 v = texture2D(grassTex, vWPos.xz * 0.05 + vec2(0.13, 0.52)).rgb;
            float k = c.g / 0.455;
            vec3 pine = pow(vec3(0.20, 0.36, 0.13), vec3(2.2));
            diffuseColor.rgb = pine * k * (0.75 + 0.6 * dot(v, vec3(0.33)) / 0.35);
          }
        }`);
  };
  mat.customProgramCacheKey = () => "paintGround";
}
function prep(obj, { cast = true, receive = true } = {}) {
  obj.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; paintGround(o.material); } });
  return obj;
}
async function place(name, x, y, z, rotY = 0, scale = 1, opts) {
  const g = await load(name);
  const m = prep(g.scene.clone(), opts);
  m.position.set(x, y, z); m.rotation.y = rotY; m.scale.setScalar(scale);
  world.add(m);
  return m;
}

const world = new THREE.Group();
scene.add(world);
let rng = 7;
const rand = () => ((rng = (rng * 16807) % 2147483647) / 2147483647);

// tiles whose openings (edge directions) we measured from the models
const RIVER_TILES = { hex_river_A: [0, 3], hex_river_A_curvy: [0, 3], hex_river_B: [3, 5], hex_river_C: [3, 4] };
const ROAD_TILES = { hex_road_A: [0, 3], hex_road_B: [3, 5], hex_road_C: [3, 4], hex_road_M: [3] };
function pickTile(tiles, wanted) {
  const want = [...new Set(wanted)].sort().join();
  for (const [name, dirs] of Object.entries(tiles)) {
    for (let m = 0; m < 6; m++) {
      if (dirs.map(d => (d + m) % 6).sort().join() === want) return { name, rot: -m * Math.PI / 3 };
    }
  }
  return null;
}
function pathDirs(path, c, r) {
  const i = path.findIndex(p => p[0] === c && p[1] === r);
  const out = [];
  if (i > 0) out.push(dirTo([c, r], path[i - 1]));
  if (i >= 0 && i < path.length - 1) out.push(dirTo([c, r], path[i + 1]));
  return out.filter(d => d >= 0);
}

const groundMeshes = [];
async function buildWorld() {
  const jobs = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const k = key(c, r), t = T[k], p = hexCenter(c, r), y = ELEV[k];
    let tile = { name: "hex_grass", rot: Math.floor(rand() * 6) * Math.PI / 3 };
    if (t === "river" || t === "bridge") tile = pickTile(RIVER_TILES, pathDirs(RIVER, c, r)) || { name: "hex_water", rot: 0 };
    else if (t === "road") tile = pickTile(ROAD_TILES, pathDirs(ROAD, c, r)) || tile;
    if (tile.name === "hex_river_A" && rand() < 0.5) tile.name = "hex_river_A_curvy";
    jobs.push(place(tile.name, p.x, y, p.z, tile.rot, 1, { cast: y > 0 }).then(m => {
      m.scale.set(1.07, 1, 1.07);   // hide the bevelled rims under the neighbours: no hard grid lines
      m.traverse(o => { if (o.isMesh) groundMeshes.push(o); });
    }));
    // decoration
    const ry = rand() * Math.PI * 2;
    if (t === "forest") jobs.push(place(rand() < 0.5 ? "trees_A_large" : "trees_B_large", p.x, y, p.z, ry));
    else if (t === "mountain") jobs.push(place(["mountain_A", "mountain_B", "mountain_C", "mountain_A_grass_trees"][Math.floor(rand() * 4)], p.x, y, p.z, ry));
    else if (t === "hill") jobs.push(place(rand() < 0.5 ? "hills_A" : "hills_B_trees", p.x, y, p.z, ry));
    else if (t === "village") jobs.push(place(["building_home_A_red", "building_home_B_red", "building_home_A_red"][Math.floor(rand() * 3)], p.x + 0.25, y, p.z - 0.45, Math.floor(rand() * 6) * Math.PI / 3 + Math.PI / 6, 0.8));
    else if (t === "castle") jobs.push(place("building_castle_red", p.x, y, p.z, Math.PI / 6));
    else if (t === "bridge") {
      const d = dirTo(BRIDGE, ROAD[ROAD.findIndex(q => q[0] === BRIDGE[0] && q[1] === BRIDGE[1]) + 1]);
      jobs.push(place("building_bridge_A", p.x, y, p.z, -d * Math.PI / 3));
    }
  }
  for (const [c, r, name] of DECO) { const p = hexCenter(c, r); jobs.push(place(name, p.x + 0.3, ELEV[key(c, r)], p.z - 0.2, rand() * 6)); }
  // village centre pieces
  { const p = hexCenter(8, 6); jobs.push(place("building_well_red", p.x + 0.5, 0, p.z + 0.3, 0.4, 0.8)); }
  { const p = hexCenter(6, 9); jobs.push(place("building_windmill_red", p.x, 0, p.z, 0.9)); T[key(6, 9)] = "village"; }
  await Promise.all(jobs);

  // a skirt of extra grass and forest around the playable area so the world does not end at the edge
  const skirt = [];
  for (let r = -4; r < H + 4; r++) for (let c = -5; c < W + 5; c++) {
    if (c >= 0 && c < W && r >= 0 && r < H) continue;
    const p = hexCenter(c, r);
    const right = c >= W;
    skirt.push(place("hex_grass", p.x, right ? 0.5 : 0, p.z, 0, 1, { cast: false }).then(m => m.scale.set(1.07, 1, 1.07)));
    if (right) skirt.push(place(["mountain_A", "mountain_B", "mountain_C"][Math.floor(rand() * 3)], p.x, 0.5, p.z, rand() * 6));
    else if (rand() < 0.55) skirt.push(place(rand() < 0.5 ? "trees_A_large" : "trees_B_medium", p.x, 0, p.z, rand() * 6));
  }
  // river continues beyond the map edge
  for (const [c, r] of [[7, -2], [8, -3], [8, -4], [4, 14], [4, 15], [5, 16]]) {
    const p = hexCenter(c, r); skirt.push(place("hex_water", p.x, -0.02, p.z, 0, 1, { cast: false }));
  }
  await Promise.all(skirt);

  // drifting clouds: only their shadows are seen
  for (let i = 0; i < 7; i++) {
    const cl = await place(i % 2 ? "cloud_big" : "cloud_small", center.x + (rand() - 0.5) * 50, 14 + rand() * 4, center.z + (rand() - 0.5) * 40, rand() * 6, 2.2 + rand() * 1.5);
    cl.traverse(o => { o.layers.set(1); });
    cl.userData.drift = 0.25 + rand() * 0.25;
    clouds.push(cl);
  }
}
const clouds = [];

// ---------------------------------------------------------------- grid & highlights
const gridGroup = new THREE.Group();
scene.add(gridGroup);
const hexShape = (() => { const pts = []; for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; pts.push(new THREE.Vector2(Math.cos(a) * R * 0.985, Math.sin(a) * R * 0.985)); } return pts; })();
function buildGrid() {
  const pos = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const p = hexCenter(c, r), y = ELEV[key(c, r)] + 0.03;
    for (let i = 0; i < 6; i++) {
      const a = hexShape[i], b = hexShape[(i + 1) % 6];
      pos.push(p.x + a.x, y, p.z + a.y, p.x + b.x, y, p.z + b.y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  gridGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfff4d6, transparent: true, opacity: 0.22, depthWrite: false })));
}
const hiGeo = (() => { const s = new THREE.Shape(hexShape.map(v => new THREE.Vector2(v.x * 0.92, -v.y * 0.92))); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; })();
const hiMats = {
  move: new THREE.MeshBasicMaterial({ color: 0xfff1c1, transparent: true, opacity: 0.28, depthWrite: false }),
  path: new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.55, depthWrite: false }),
  enemy: new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.45, depthWrite: false }),
};
const hiGroup = new THREE.Group();
scene.add(hiGroup);
function highlight(cells, mat) {
  for (const [c, r] of cells) {
    const p = hexCenter(c, r);
    const m = new THREE.Mesh(hiGeo, hiMats[mat]);
    m.position.set(p.x, ELEV[key(c, r)] + 0.05, p.z);
    m.renderOrder = 2;
    hiGroup.add(m);
  }
}
const clearHighlights = () => { while (hiGroup.children.length) hiGroup.remove(hiGroup.children[0]); };

// ---------------------------------------------------------------- units
const KEEP = {
  Knight: ["1H_Sword", "Round_Shield"],
  Barbarian: ["1H_Axe", "Barbarian_Round_Shield"],
  Rogue_Hooded: ["1H_Crossbow", "Knife_Offhand"],
  Mage: ["2H_Staff"],
};
const units = [];
async function addUnit(type, c, r, side, name) {
  const g = await load(type, type + ".glb");
  const model = SkeletonUtils.clone(g.scene);
  const keep = KEEP[type] || [];
  model.traverse(o => {
    if (o.isMesh || o.isSkinnedMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; }
  });
  // hide weapons and shields this unit does not carry
  const weaponish = /sword|shield|axe|knife|crossbow|wand|staff|spellbook|mug|dagger|bow|smoke|throwable/i;
  model.traverse(o => { if (o.parent && /handslot/i.test(o.parent.name) && weaponish.test(o.name)) o.visible = keep.includes(o.name); });
  const holder = new THREE.Group();
  holder.add(model);
  model.scale.setScalar(0.42);
  // team ring
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 40), new THREE.MeshBasicMaterial({ color: side === 1 ? 0xd8392b : 0x2f6fe0, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.renderOrder = 3;
  holder.add(ring);
  const p = hexCenter(c, r);
  holder.position.set(p.x, ELEV[key(c, r)], p.z);
  holder.rotation.y = side === 1 ? Math.PI * 0.85 : -Math.PI * 0.15;
  scene.add(holder);
  const mixer = new THREE.AnimationMixer(model);
  const clip = n => g.animations.find(a => a.name === n);
  const u = { type, name, side, c, r, holder, model, mixer, clip, mp: 5, maxMp: 5, hp: 32, maxHp: 32, action: null };
  play(u, "Idle");
  units.push(u);
  return u;
}
function play(u, name, fade = 0.25) {
  const cl = u.clip(name) || u.clip("Idle");
  const a = u.mixer.clipAction(cl);
  if (u.action === a) return;
  a.reset().fadeIn(fade).play();
  if (u.action) u.action.fadeOut(fade);
  u.action = a;
}
const unitAt = (c, r) => units.find(u => u.c === c && u.r === r);

// movement: Dijkstra over move costs, enemies block, their neighbours cost all remaining moves (zone of control)
function reachable(u) {
  const best = new Map([[key(u.c, u.r), 0]]), prev = new Map(), open = [[0, u.c, u.r]];
  const zoc = new Set();
  for (const e of units) if (e.side !== u.side) for (let k = 0; k < 6; k++) zoc.add(key(...neighbor(e.c, e.r, k)));
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [cost, c, r] = open.shift();
    if (cost > best.get(key(c, r))) continue;
    if (zoc.has(key(c, r)) && !(c === u.c && r === u.r)) continue;
    for (let k = 0; k < 6; k++) {
      const [nc, nr] = neighbor(c, r, k);
      if (nc < 0 || nr < 0 || nc >= W || nr >= H) continue;
      const other = unitAt(nc, nr);
      if (other && other.side !== u.side) continue;
      const nk = key(nc, nr), nCost = cost + MOVE_COST[T[nk]];
      if (nCost > u.mp) continue;
      if (!best.has(nk) || nCost < best.get(nk)) { best.set(nk, nCost); prev.set(nk, [c, r]); open.push([nCost, nc, nr]); }
    }
  }
  return { best, prev };
}
function pathTo(prev, from, to) {
  const out = [to];
  let cur = to;
  while (key(...cur) !== key(...from)) { cur = prev.get(key(...cur)); if (!cur) return null; out.unshift(cur); }
  return out;
}

// walking along a path, hex by hex
const walkers = [];
function walk(u, path, cost) {
  u.mp -= cost;
  u.walk = { path, i: 1, t: 0 };
  play(u, "Walking_A", 0.2);
  walkers.push(u);
}
function stepWalkers(dt) {
  for (let i = walkers.length - 1; i >= 0; i--) {
    const u = walkers[i], w = u.walk;
    const a = w.path[w.i - 1], b = w.path[w.i];
    const pa = hexCenter(...a), pb = hexCenter(...b);
    pa.y = ELEV[key(...a)]; pb.y = ELEV[key(...b)];
    const speed = 1 / (0.55 * MOVE_COST[T[key(...b)]] ** 0.6);
    w.t = Math.min(1, w.t + dt * speed);
    u.holder.position.lerpVectors(pa, pb, w.t);
    u.holder.position.y += Math.sin(w.t * Math.PI) * 0.02;
    const yaw = Math.atan2(pb.x - pa.x, pb.z - pa.z);
    u.holder.rotation.y += (((yaw - u.holder.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 12);
    if (w.t >= 1) {
      w.i++; w.t = 0;
      if (w.i >= w.path.length) {
        [u.c, u.r] = w.path[w.path.length - 1];
        u.walk = null; walkers.splice(i, 1);
        play(u, "Idle", 0.3);
        if (selected === u) showMoves(u); else clearHighlights();
      }
    }
  }
}

// ---------------------------------------------------------------- input
let selected = null, reach = null;
const hint = document.getElementById("hint");
function showMoves(u) {
  clearHighlights();
  reach = reachable(u);
  const cells = [...reach.best.keys()].map(k => k.split(",").map(Number)).filter(([c, r]) => !unitAt(c, r));
  highlight(cells, "move");
  const enemies = units.filter(e => e.side !== u.side).map(e => [e.c, e.r]);
  highlight(enemies.filter(([c, r]) => [...Array(6).keys()].some(k => { const n = neighbor(c, r, k); return reach.best.has(key(...n)); })), "enemy");
  hint.textContent = `${u.name} — Hareket: ${u.mp}/${u.maxMp} · Can: ${u.hp}/${u.maxHp} · Arazi: ${TNAME[T[key(u.c, u.r)]]} (%${DEFENSE[T[key(u.c, u.r)]]} savunma)`;
}
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let down = null;
renderer.domElement.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
renderer.domElement.addEventListener("pointerup", e => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  down = null;
  if (moved > 8) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  // a unit?
  for (const u of units) {
    if (ray.intersectObject(u.holder, true).length) { return clickHex(u.c, u.r); }
  }
  const hit = ray.intersectObjects(groundMeshes, false)[0];
  if (hit) clickHex(...worldToHex(hit.point.x, hit.point.z));
});
function clickHex(c, r) {
  if (c < 0 || r < 0 || c >= W || r >= H) return;
  const u = unitAt(c, r);
  if (u && u.side === 1 && !u.walk) { selected = u; showMoves(u); return; }
  if (selected && reach && !u && reach.best.has(key(c, r)) && !selected.walk) {
    const path = pathTo(reach.prev, [selected.c, selected.r], [c, r]);
    if (path && path.length > 1) {
      clearHighlights();
      highlight(path.slice(1), "path");
      walk(selected, path, reach.best.get(key(c, r)));
    }
    return;
  }
  selected = null; reach = null; clearHighlights();
  const t = T[key(c, r)];
  hint.textContent = u ? `${u.name} (rakip) — Can: ${u.hp}/${u.maxHp}` : `${TNAME[t]} — hareket maliyeti ${MOVE_COST[t]}, savunma %${DEFENSE[t]}`;
}

document.getElementById("tod").onclick = () => { todIndex = (todIndex + 1) % TOD.length; applyTod(todIndex); };
document.getElementById("grid").onclick = e => { gridGroup.visible = !gridGroup.visible; e.target.textContent = "Izgara: " + (gridGroup.visible ? "Açık" : "Kapalı"); };
document.getElementById("reset").onclick = () => { camera.position.copy(CAM0.pos); controls.target.copy(CAM0.target); controls.update(); };
addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------------------------------------------------------- start
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  controls.update();
  for (const u of units) u.mixer.update(dt);
  stepWalkers(dt);
  for (const cl of clouds) { cl.position.x += cl.userData.drift * dt; if (cl.position.x > center.x + 30) cl.position.x = center.x - 30; }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
(async () => {
  try {
    await buildWorld();
    buildGrid();
    await Promise.all([
      addUnit("Knight", 10, 3, 1, "Konrad"),
      addUnit("Knight", 9, 4, 1, "Mızrakçı"),
      addUnit("Mage", 10, 4, 1, "Delfador"),
      addUnit("Rogue_Hooded", 6, 3, 1, "Okçu"),
      addUnit("Barbarian", 6, 11, 2, "Ork Akıncı"),
      addUnit("Rogue_Hooded", 7, 10, 2, "Haydut"),
      addUnit("Barbarian", 12, 9, 2, "Ork Savaşçı"),
    ]);
  } catch (e) {
    document.getElementById("loading").textContent = "Yükleme hatası: " + e.message;
    console.error(e);
    return;
  }
  const l = document.getElementById("loading"); l.style.opacity = 0; setTimeout(() => l.remove(), 700);
  window.__ready = true;
  frame();
})();
