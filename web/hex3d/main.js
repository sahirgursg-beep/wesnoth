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

// painted mode shows the board from a raised angle: rows are drawn closer together
const ZS = new URLSearchParams(location.search).get("style") !== "kaykit" ? 0.72 : 1;
const toAxial = (c, r) => [c - (r - (r & 1)) / 2, r];
const toOffset = (q, r) => [q + (r - (r & 1)) / 2, r];
const key = (c, r) => c + "," + r;
function hexCenter(c, r) {
  const [q] = toAxial(c, r);
  return new THREE.Vector3(SQ3 * R * (q + r / 2), 0, 1.5 * R * r * ZS);
}
function worldToHex(x, z) {
  z /= ZS;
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

// ---------------------------------------------------------------- painted map mode
// Default look: a hand-painted map (Midjourney) draped over a relief built from it.
// ?style=kaykit shows the earlier modelled tiles instead.
const PAINTED = new URLSearchParams(location.search).get("style") !== "kaykit";
let PM = null, HM = null, paintMat = null;
const paintMats = [], occluders = [], canopyMats = [], paintTints = [];
let castLong = () => {};
const shadowMats = new Map();
const shadowMat = t => { if (!shadowMats.has(t)) shadowMats.set(t, new THREE.MeshBasicMaterial({ map: t, color: 0x0a0f05, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })); return shadowMats.get(t); };
const canopyU = { upos: { value: Array.from({ length: 12 }, () => new THREE.Vector3(999, 0, 999)) } };
const RELIEF = 0;     // flat: the painting already carries its own depth   // world units for the full height range
if (PAINTED) {
  // the board is assembled from pieces: the scene of the chosen picture, hex by hex
  for (const k in T) if (T[k] === "hill" || T[k] === "castle") T[k] = "grass";
  for (const [c, r] of [[8, 5], [7, 7]]) T[key(c, r)] = "grass";
  T[key(11, 3)] = "keep";
  for (const k in ELEV) ELEV[k] = 0;
  { const a = hexCenter(0, 0), b = hexCenter(W - 1, H - 1); PM = { cx: (a.x + b.x) / 2, cz: (a.z + b.z) / 2, PW: 38, PH: 19 }; }
  DECO.length = 0;
}
function heightAt(x, z) {
  if (!HM) return 0;
  // mirrored outside the painting so the world continues seamlessly
  let u = (x - PM.cx) / PM.PW + 0.5, v = (z - PM.cz) / PM.PH + 0.5;
  const mir = t => { t = Math.abs(t) % 2; return t > 1 ? 2 - t : t; };
  u = mir(u) * (HM.w - 1); v = mir(v) * (HM.h - 1);
  const x0 = Math.floor(u), y0 = Math.floor(v), x1 = Math.min(x0 + 1, HM.w - 1), y1 = Math.min(y0 + 1, HM.h - 1), fx = u - x0, fy = v - y0;
  const g = (xx, yy) => HM.d[(yy * HM.w + xx) * 4] / 255;
  const val = (g(x0, y0) * (1 - fx) + g(x1, y0) * fx) * (1 - fy) + (g(x0, y1) * (1 - fx) + g(x1, y1) * fx) * fy;
  return (val * PM.hRange + PM.hMin) * RELIEF / 2.0;
}

const MOVE_COST = { keep: 1, grass: 1, road: 1, bridge: 1, village: 1, castle: 1, hill: 2, forest: 2, river: 3, mountain: 3 };
const DEFENSE = { keep: 60, grass: 40, road: 40, bridge: 40, village: 60, castle: 60, hill: 50, forest: 50, river: 20, mountain: 60 };
const TNAME = { keep: "İç kale", grass: "Çayır", road: "Yol", bridge: "Köprü", village: "Köy", castle: "Kale", hill: "Tepe", forest: "Orman", river: "Sığ su", mountain: "Dağ" };

// ---------------------------------------------------------------- renderer
const view = document.getElementById("view");
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = PAINTED ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = PAINTED ? 1.38 : 0.92;
renderer.outputColorSpace = THREE.SRGBColorSpace;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.5, 300);
const center = hexCenter(W / 2 - 1, H / 2);
const CAM0 = PAINTED ? { pos: new THREE.Vector3(center.x + 3.2, 11, center.z - 2.17), target: new THREE.Vector3(center.x + 3.2, 0, center.z - 2.2) } : { pos: new THREE.Vector3(center.x - 4, 21, center.z + 19), target: new THREE.Vector3(center.x - 1, 0, center.z + 0.5) };
camera.position.copy(CAM0.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(CAM0.target);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = false;
controls.minDistance = PAINTED ? 7 : 7;
controls.maxDistance = 48;
controls.minPolarAngle = PAINTED ? 0 : 0.25;
controls.maxPolarAngle = PAINTED ? 0.001 : 1.15;
if (PAINTED) { controls.enableRotate = false; controls.minAzimuthAngle = controls.maxAzimuthAngle = 0; controls.maxDistance = 44; }
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: PAINTED ? THREE.TOUCH.DOLLY_PAN : THREE.TOUCH.DOLLY_ROTATE };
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

// sky dome: painted gradient with a warm glow toward the sun
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) } },
  vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }",
  fragmentShader: `uniform vec3 top, horizon, glow, sunDir; varying vec3 vDir;
    void main(){
      float h = clamp(vDir.y, 0.0, 1.0);
      vec3 col = mix(horizon, top, pow(h, 0.55));
      float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
      col += glow * (pow(s, 6.0) * 0.55 + pow(s, 60.0) * 0.8) * (1.0 - h * 0.6);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), skyMat);
sky.frustumCulled = false;
scene.add(sky);
const pmrem = new THREE.PMREMGenerator(renderer);
function updateEnv() {
  const s2 = new THREE.Scene();
  s2.add(new THREE.Mesh(sky.geometry, skyMat));
  if (scene.environment) scene.environment.dispose();
  scene.environment = pmrem.fromScene(s2, 0.02).texture;
}

const TOD0 = [
  { name: "Sabah", sun: 0xffcf98, si: 2.6, dir: [-25, 14, -6], sky: 0xbfd3e6, ground: 0x5b4a30, hi: 0.55, top: 0x6f9bd0, horizon: 0xf2dcc0, glow: 0xffc890, fog: 0xe6d6c0, env: 0.35, paint: 0xfff0e0 },
  { name: "Öğleden sonra", sun: 0xffdca8, si: 3.0, dir: [-20, 24, 14], sky: 0xd6e4f0, ground: 0x6a5530, hi: 0.5, top: 0x5e8fd0, horizon: 0xf4e2c4, glow: 0xffd9a0, fog: 0xeadcc4, env: 0.4, paint: 0xffffff },
  { name: "Akşam", sun: 0xff9850, si: 3.0, dir: [24, 9, 8], sky: 0xffb98a, ground: 0x3d2a24, hi: 0.62, top: 0x5a6aa0, horizon: 0xffb27a, glow: 0xff8a40, fog: 0xe8a880, env: 0.3, paint: 0xffd2b4 },
  { name: "Gece", sun: 0x9db8ff, si: 0.8, dir: [10, 26, -14], sky: 0x2a3a66, ground: 0x0f1220, hi: 0.4, top: 0x0a1028, horizon: 0x24345c, glow: 0x5070b0, fog: 0x1a2440, env: 0.2, paint: 0x5a6a9a },
];
const TOD = TOD0.map(t => PAINTED && t.name === "Öğleden sonra" ? { ...t, dir: [-24, 16, -10] } : t);
let todIndex = 1;
function applyTod(i) {
  const t = TOD[i];
  sun.color.set(t.sun); sun.intensity = t.si;
  sun.position.set(center.x + t.dir[0], t.dir[1], center.z + t.dir[2]);
  hemi.color.set(t.sky); hemi.groundColor.set(t.ground); hemi.intensity = t.hi;
  skyMat.uniforms.top.value.set(t.top); skyMat.uniforms.horizon.value.set(t.horizon); skyMat.uniforms.glow.value.set(t.glow);
  skyMat.uniforms.sunDir.value.set(t.dir[0], t.dir[1], t.dir[2]).normalize();
  scene.fog = new THREE.Fog(t.fog, 30, 130);
  scene.environmentIntensity = t.env;
  updateEnv();
  for (const u of paintTints) u.value.set(t.paint || 0xffffff);
  for (const m of paintMats) m.color.set(t.paint || 0xffffff);
  for (const m of canopyMats) m.uniforms.tint.value.set(t.paint || 0xffffff);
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
const texLoader = new THREE.TextureLoader();
function tex(file, srgb = true) {
  const t = texLoader.load("./assets/" + file);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const grassTex = tex("grass_paint.jpg"), dirtTex = tex("dirt_paint.jpg"), rockTex = tex("rock_paint.jpg"), waterTex = tex("water_noise.jpg", false);
const shared = { uTime: { value: 0 } };
const patched = new WeakSet();
function paintGround(mat) {
  if (patched.has(mat)) return;
  patched.add(mat);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { grassTex: { value: grassTex }, dirtTex: { value: dirtTex }, rockTex: { value: rockTex }, waterTex: { value: waterTex }, uTime: shared.uTime });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\nuniform sampler2D grassTex, dirtTex, rockTex, waterTex;\nuniform float uTime;\nfloat isWater = 0.0;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        {
          vec3 c = pow(diffuseColor.rgb, vec3(1.0 / 2.2));        // back to sRGB-ish for the tests
          float lum = dot(c, vec3(0.3, 0.59, 0.11));
          vec2 wp = vWPos.xz;
          // KayKit grass family: yellow-green, red close to green, very little blue
          if (abs(c.r - c.g) < 0.06 && c.g - c.b > 0.3 && c.b < 0.3 && c.g > 0.45) {
            vec3 g1 = texture2D(grassTex, wp * 0.085).rgb;
            vec3 g2 = texture2D(grassTex, wp * 0.021 + vec2(0.37, 0.71)).rgb;
            float shade = clamp(lum / 0.69, 0.55, 1.08);
            // large sunlit / shaded meadow patches, like brush strokes over the field
            float patchv = texture2D(waterTex, wp * 0.018 + vec2(0.2, 0.6)).r;
            vec3 warm = vec3(0.86, 0.92, 0.56), cool = vec3(0.52, 0.76, 0.58);
            vec3 tint = mix(cool, warm, smoothstep(0.35, 0.65, patchv));
            diffuseColor.rgb = mix(g1, g2, 0.4) * tint * 0.9 * shade;
          }
          // KayKit tree greens (teal): painted forest greens with variation
          else if (c.r < 0.12 && c.g > 0.3 && c.b > 0.2) {
            vec3 v = texture2D(grassTex, wp * 0.05 + vec2(0.13, 0.52)).rgb;
            float k = c.g / 0.455;
            float hue = texture2D(waterTex, wp * 0.04).r;
            vec3 pine = mix(pow(vec3(0.16, 0.30, 0.12), vec3(2.2)), pow(vec3(0.30, 0.38, 0.14), vec3(2.2)), smoothstep(0.4, 0.62, hue));
            diffuseColor.rgb = pine * k * (0.75 + 0.6 * dot(v, vec3(0.33)) / 0.35);
          }
          // water (bright atlas blue): deep green-teal river with drifting ripples
          else if (c.b > 0.6 && c.b - c.r > 0.35) {
            isWater = 1.0;
            float n1 = texture2D(waterTex, wp * 0.09 + vec2(uTime * 0.020, uTime * 0.012)).r;
            float n2 = texture2D(waterTex, wp * 0.13 - vec2(uTime * 0.016, -uTime * 0.021)).r;
            float n = (n1 + n2) * 0.5;
            vec3 deep = pow(vec3(0.10, 0.28, 0.30), vec3(2.2));
            vec3 shallow = pow(vec3(0.30, 0.55, 0.50), vec3(2.2));
            vec3 col = mix(deep, shallow, smoothstep(0.30, 0.75, n));
            col += pow(vec3(0.95, 0.92, 0.80), vec3(2.2)) * smoothstep(0.64, 0.80, n) * 0.35;   // glints / foam streaks
            diffuseColor.rgb = col;
          }
          // dirt road (beige ramp in the atlas)
          else if (c.r > 0.78 && c.g > 0.58 && c.r - c.b > 0.28) {
            vec3 d = texture2D(dirtTex, wp * 0.16).rgb;
            diffuseColor.rgb = d * 1.1;
          }
          // bright atlas reds (roofs, banners): weathered terracotta
          else if (c.r > 0.65 && c.g < 0.36 && c.b < 0.36) {
            float v = texture2D(rockTex, vWPos.xy * 0.9 + vWPos.zy * 0.5).r;
            diffuseColor.rgb = pow(vec3(0.70, 0.33, 0.22), vec3(2.2)) * (0.75 + 0.5 * v) * (lum / 0.42);
          }
          // neutral greys (rock, mountains, stone walls): warm painted stone
          else if (abs(c.r - c.g) < 0.07 && abs(c.g - c.b) < 0.08 && lum > 0.12 && lum < 0.85) {
            vec3 r1 = texture2D(rockTex, vec2(wp.x + wp.y * 0.3, vWPos.y * 1.6) * 0.18).rgb;
            vec3 r2 = texture2D(rockTex, wp * 0.07).rgb;
            vec3 rock = mix(r1, r2, 0.5);
            float shade = clamp(lum / 0.55, 0.45, 1.3);
            diffuseColor.rgb = rock * shade * vec3(1.05, 1.0, 0.92);
          }
        }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, isWater);");
  };
  mat.customProgramCacheKey = () => "paintGround2";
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
  if (PAINTED) return buildPainted();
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
async function buildPainted() {
  const tl0 = new THREE.TextureLoader();
  const ld = async (f, srgb = true) => { const t = await tl0.loadAsync("./assets/" + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4; return t; };
  const [grassT, noiseT, dirtT] = await Promise.all([ld("painted/grass.jpg"), ld("water_noise.jpg", false), ld("dirt_paint.jpg")]);
  const geo = new THREE.PlaneGeometry(120, 90); geo.rotateX(-Math.PI / 2); geo.translate(PM.cx, 0, PM.cz);
  const TINT = { value: new THREE.Color(0xffffff) }; paintTints.push(TINT);
  const VS = "varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }";
  const OUT = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
  // meadow: one grass painting laid out in world space at two scales, with slow light and dark drifts
  paintMat = new THREE.ShaderMaterial({ uniforms: { g: { value: grassT }, n: { value: noiseT }, tint: TINT }, vertexShader: VS,
    fragmentShader: `uniform sampler2D g, n; uniform vec3 tint; varying vec3 vW;
      void main(){ vec2 p = vec2(vW.x, vW.z / ${ZS.toFixed(2)});
        vec3 c = mix(texture2D(g, p * 0.055).rgb, texture2D(g, p.yx * 0.031 + 0.37).rgb, 0.4);
        float l = texture2D(n, p * 0.017).r, m = texture2D(n, p * 0.045 + 0.5).r;
        c *= 0.82 + 0.42 * smoothstep(0.25, 0.8, l);                      // broad sunlit and shaded reaches
        c = mix(c, c * vec3(1.12, 1.03, 0.78), smoothstep(0.45, 0.9, m) * 0.3);   // warmer, drier patches
        c *= vec3(0.98, 1.06, 0.86); gl_FragColor = vec4(c * tint * 0.97, 1.0);${OUT}}` });
  const ground = new THREE.Mesh(geo, paintMat);
  world.add(ground);
  groundMeshes.push(ground);
  const edgeTex = (() => { const cv = document.createElement("canvas"); cv.width = cv.height = 128; const x = cv.getContext("2d");
    const gr = x.createRadialGradient(64, 64, 4, 64, 64, 66); gr.addColorStop(0, "rgba(255,246,190,0.13)"); gr.addColorStop(0.45, "rgba(255,246,190,0.03)"); gr.addColorStop(0.62, "rgba(0,0,0,0.04)"); gr.addColorStop(1, "rgba(0,0,0,0.27)");
    x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3, rr = R / 1.16 * 64; x.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); } x.closePath(); x.clip();
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv); })();
  const edgeGeo = new THREE.PlaneGeometry(2.32, 2.32 * ZS); edgeGeo.rotateX(-Math.PI / 2);
  const edgeMat = new THREE.MeshBasicMaterial({ map: edgeTex, transparent: true, depthWrite: false });
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const p = hexCenter(c, r); const e = new THREE.Mesh(edgeGeo, edgeMat); e.position.set(p.x, 0.014, p.z); world.add(e); }
  // every hex gets its own slight tone, as on a painted board
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const p = hexCenter(c, r), v = rand(), t = T[key(c, r)];
    const hm = new THREE.Mesh(hiGeo, new THREE.MeshBasicMaterial({ color: t === "forest" ? 0x0a1608 : v < 0.5 ? 0x000000 : 0xfff2c0, transparent: true, opacity: t === "forest" ? 0.58 : Math.abs(v - 0.5) * 0.10, depthWrite: false }));
    hm.scale.setScalar(t === "forest" ? 1.3 : 1.09); hm.position.set(p.x, 0.012, p.z); world.add(hm);
  }
  // rivers and roads are ribbons laid along the hex path, so they wind freely like the painted ones
  const ribbon = (path, width, y, mat) => {
    const pts = path.map(h => { const p = hexCenter(h[0], h[1]); return new THREE.Vector3(p.x, y, p.z); });
    const cv = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5), N = path.length * 14, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const p = cv.getPoint(i / N), tg = cv.getTangent(i / N), nx = tg.z, nz = -tg.x, nl = Math.hypot(nx, nz) || 1;
      const w = width * (0.85 + 0.3 * Math.sin(i * 0.23) * Math.sin(i * 0.071));
      pos.push(p.x + nx / nl * w, y, p.z + nz / nl * w * ZS, p.x - nx / nl * w, y, p.z - nz / nl * w * ZS); uv.push(0, i / 14, 1, i / 14);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g2.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g2.setIndex(idx);
    const m = new THREE.Mesh(g2, mat); m.renderOrder = 1; world.add(m); return m;
  };
  const strip = frag => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { n: { value: noiseT }, d: { value: dirtT }, tint: TINT, uTime: shared.uTime }, vertexShader: VS,
    fragmentShader: `uniform sampler2D n, d; uniform vec3 tint; uniform float uTime; varying vec3 vW; varying vec2 vUv;
      void main(){ vec2 p = vec2(vW.x, vW.z / ${ZS.toFixed(2)}); float e = abs(vUv.x - 0.5) * 2.0; float wob = texture2D(n, p * 0.35).r - 0.5; ${frag} gl_FragColor = vec4(c * tint, a);${OUT}}` });
  // earthy banks first, then the water: blue-grey, with pale ripples drifting downstream
  ribbon(RIVER, 0.92, 0.016, strip(`vec3 c = texture2D(d, p * 0.2).rgb * vec3(0.34, 0.30, 0.20) * (0.6 + 0.6 * smoothstep(0.6, 1.0, e)); float a = (1.0 - smoothstep(0.66, 1.0, e + wob * 0.3)) * 0.95;`));
  ribbon(RIVER, 0.68, 0.02, strip(`float f1 = texture2D(n, vec2(vUv.x * 0.9 + wob * 0.2, vUv.y * 0.35 - uTime * 0.05)).r, f2 = texture2D(n, vec2(vUv.x * 2.1, vUv.y * 0.8 - uTime * 0.09) + 0.4).r;
      vec3 c = mix(vec3(0.09, 0.16, 0.20), vec3(0.26, 0.38, 0.44), smoothstep(0.3, 0.75, f1));
      c += vec3(0.75, 0.82, 0.86) * smoothstep(0.54, 0.70, f2) * (0.55 + 1.0 * smoothstep(0.45, 0.95, e));
      c *= 1.0 - 0.55 * smoothstep(0.80, 1.0, e); float a = 1.0 - smoothstep(0.86, 1.0, e + wob * 0.25);`));
  ribbon([[-2, 7], [-1, 7], [0, 7], ...ROAD], 0.3, 0.024, strip(`vec3 c = texture2D(d, p * 0.3).rgb * vec3(0.62, 0.52, 0.38); float a = (1.0 - smoothstep(0.35, 1.0, e + wob * 0.7)) * 0.6;`));
  // units and clouds still cast shadows onto the painting
  const shadow = new THREE.Mesh(geo, new THREE.ShadowMaterial({ opacity: 0.38, color: 0x2a1a08, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  shadow.receiveShadow = true;
  world.add(shadow);
  for (let i = 0; i < 6; i++) {
    const cl = await place(i % 2 ? "cloud_big" : "cloud_small", center.x + (rand() - 0.5) * 50, 14 + rand() * 4, center.z + (rand() - 0.5) * 40, rand() * 6, 2.2 + rand() * 1.5);
    cl.traverse(o => { o.layers.set(1); });
    cl.userData.drift = 0.25 + rand() * 0.25;
    clouds.push(cl);
  }
  // long painted shadows: the piece's own silhouette laid on the ground, slanting away from the light
  castLong = (t, x, z, w, h, parent = world) => {
    const g = new THREE.BufferGeometry(), sx = h * 0.85, sz = h * 0.26;
    g.setAttribute("position", new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, w / 2 + sx, 0, sz, -w / 2 + sx, 0, sz], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const q = new THREE.Mesh(g, shadowMat(t)); q.position.set(x, 0.026, z); q.renderOrder = 1; parent.add(q); return q;
  };
  // cut-out pieces standing on the ground: leaned like the figures, so the depth
  // buffer sorts them and a unit can walk behind a tree or a house
  const names = ["rpine1", "rpine2", "rpine3", "vil1", "vil2", "vil3", "castle", "g_bridge", "crag1", "crag2", "crag3", "crag4", "bank1", "bank2"];
  const tl = new THREE.TextureLoader(), SP = {};
  await Promise.all(names.map(async n => { const t = await tl.loadAsync("./assets/painted/sprites/" + n + ".png"); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; SP[n] = { t, ar: t.image.width / t.image.height }; }));
  // every piece is a quad leaned to the painting's viewing angle. `zb` is where the piece
  // really touches the ground: the quad is lowered so that line sits at ground level, which
  // leaves the picture where it is on screen but gives the depth buffer the right order.
  const stand = (n, x, z, h, fade = true, zb = z, shade = true) => {
    const w = h * SP[n].ar, g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0);
    const m = new THREE.MeshBasicMaterial({ map: SP[n].t, alphaTest: 0.5, side: THREE.DoubleSide }); paintMats.push(m);
    const q = new THREE.Mesh(g, m); q.position.set(x, 0.02 - (z - zb) * 0.716 * 0.8, z); q.rotation.x = -0.95; q.castShadow = false; world.add(q);
    if (fade) occluders.push({ q, m, x, z, w, d: h * 0.81 });
    if (zb === z && shade) castLong(SP[n].t, x, z, w, h);
    return q;
  };
  // pieces that lie on the ground (bridge, bare earth) are flat decals: units walk over them
  const flat = (n, x, z, w, op) => { const g = new THREE.PlaneGeometry(w, w / SP[n].ar * 0.9); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ map: SP[n].t, transparent: true, opacity: op, depthWrite: false }); paintMats.push(m);
    const q = new THREE.Mesh(g, m); q.position.set(x, 0.03, z); q.renderOrder = 1; world.add(q); };
  let vilN = 0;
  const earthTex = (() => { const cv = document.createElement("canvas"); cv.width = cv.height = 128; const x = cv.getContext("2d");
    const gr = x.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, "rgba(96,70,40,0.9)"); gr.addColorStop(0.5, "rgba(92,74,40,0.55)"); gr.addColorStop(1, "rgba(80,80,36,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv); })();
  const earthMat = new THREE.MeshBasicMaterial({ map: earthTex, transparent: true, depthWrite: false }); paintMats.push(earthMat);
  const earth = (x, z, w) => { const g = new THREE.PlaneGeometry(w, w * ZS); g.rotateX(-Math.PI / 2); const q = new THREE.Mesh(g, earthMat); q.position.set(x, 0.022, z); q.renderOrder = 1; world.add(q); };
  const isCastle = (c, r) => { const t = T[key(c, r)]; return t === "castle" || t === "keep"; };
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const p = hexCenter(c, r), t = T[key(c, r)];
    if (t === "forest") {
      // a dense stand of conifers, like the forest of the reference picture
      for (let i = 0; i < 13; i++) { const a = rand() * 6.28, d = Math.sqrt(rand()) * 1.05, k = rand(); stand(k < 0.5 ? "rpine1" : k < 0.75 ? "rpine2" : "rpine3", p.x + Math.cos(a) * d, p.z + Math.sin(a) * d * ZS, k < 0.5 ? 1.5 + rand() * 0.6 : 1.1 + rand() * 0.4, true, undefined, i < 4); }
    }
    else if (t === "village") { earth(p.x, p.z, 2.5); stand("vil" + (1 + (vilN++ % 3)), p.x, p.z + 0.5, 1.5); }
    else if (t === "river") { for (const sd of [-1, 1]) if (rand() < 0.75) { const rk = rand() < 0.5; stand(rk ? "bank1" : "bank2", p.x + sd * (0.72 + rand() * 0.2), p.z + (rand() - 0.5) * 0.8, rk ? 0.32 + rand() * 0.15 : 0.5 + rand() * 0.2, false); } }
    else if (t === "mountain") { const k = rand(); if (k < 0.45) stand("crag3", p.x + (rand() - 0.5) * 0.3, p.z + 0.6, 3.6 + rand() * 1.2); else if (k < 0.8) stand("crag4", p.x, p.z + 0.6, 2.2 + rand() * 0.5); else { stand("crag1", p.x - 0.3, p.z + 0.4, 2.4); stand("crag2", p.x + 0.4, p.z + 0.65, 1.1); } }
    else if (t === "bridge") flat("g_bridge", p.x, p.z + 0.1, 2.3, 1);
    else if (isCastle(c, r)) { earth(p.x, p.z + 0.1, 3.2); stand("castle", p.x, p.z + 0.62, 2.35); }
  }
}


// ---------------------------------------------------------------- grid & highlights
const gridGroup = new THREE.Group();
scene.add(gridGroup);
const hexShape = (() => { const pts = []; for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; pts.push(new THREE.Vector2(Math.cos(a) * R * 0.985, Math.sin(a) * R * 0.985 * ZS)); } return pts; })();
function buildGrid() {
  const pos = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const p = hexCenter(c, r), y = ELEV[key(c, r)] + 0.03;
    for (let i = 0; i < 6; i++) {
      const a = hexShape[i], b = hexShape[(i + 1) % 6];
      if (!PAINTED) { pos.push(p.x + a.x, y, p.z + a.y, p.x + b.x, y, p.z + b.y); continue; }
      for (let k = 0; k < 4; k++) {
        const t0 = k / 4, t1 = (k + 1) / 4;
        const ax = p.x + a.x + (b.x - a.x) * t0, az = p.z + a.y + (b.y - a.y) * t0, bx = p.x + a.x + (b.x - a.x) * t1, bz = p.z + a.y + (b.y - a.y) * t1;
        pos.push(ax, heightAt(ax, az) + 0.05, az, bx, heightAt(bx, bz) + 0.05, bz);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  gridGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: PAINTED ? 0.42 : 0.13, depthWrite: false })));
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
const USPRITE = { "Konrad": ["v_konrad", 1.4], "Delfador": ["v_delfador", 1.3], "Mızrakçı": ["v_spear", 1.3], "Okçu": ["v_archer", 1.15], "Ork Akıncı": ["v_orc", 1.1], "Haydut": ["v_bandit", 1.15], "Ork Savaşçı": ["v_orc2", 1.05] };
// painted mode: common troops are small squads under a banner, heroes stand alone
async function addSpriteUnit(type, c, r, side, name) {
  const [file, h0] = USPRITE[name], h = h0 * 1.15;
  const t = await new THREE.TextureLoader().loadAsync("./assets/painted/sprites/" + file + ".png"); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const w = h * t.image.width / t.image.height, g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0);
  const m = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide }); paintMats.push(m);
  const q = new THREE.Mesh(g, m); q.rotation.x = -0.95; q.position.set(0, 0.03, 0.3); q.castShadow = false; q.renderOrder = 2;
  const holder = new THREE.Group(); holder.add(q); holder.userData.sprite = q; castLong(t, 0, 0.3, w, h, holder); holder.userData.spin = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.71, 48), new THREE.MeshBasicMaterial({ color: side === 1 ? 0xd8392b : 0x2f6fe0, transparent: true, opacity: 0.0, depthWrite: false }));
  holder.userData.ring = ring;
  ring.rotation.x = -Math.PI / 2; ring.scale.y = ZS; ring.position.y = 0.04; ring.renderOrder = 3; holder.add(ring);
  const p = hexCenter(c, r); holder.position.set(p.x, 0, p.z); scene.add(holder);
  const u = { type, name, side, c, r, holder, model: q, mixer: { update() {} }, clip: () => null, sprite: true, mp: 5, maxMp: 5, hp: 32, maxHp: 32, action: null };
  units.push(u);
  return u;
}
async function addUnit(type, c, r, side, name) {
  if (PAINTED) return addSpriteUnit(type, c, r, side, name);
  const g = await load(type, type + ".glb");
  const model = SkeletonUtils.clone(g.scene);
  const keep = KEEP[type] || [];
  model.traverse(o => {
    if (o.isMesh || o.isSkinnedMesh) { o.renderOrder = 2; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; }
  });
  // hide weapons and shields this unit does not carry
  const weaponish = /sword|shield|axe|knife|crossbow|wand|staff|spellbook|mug|dagger|bow|smoke|throwable/i;
  model.traverse(o => { if (o.parent && /handslot/i.test(o.parent.name) && weaponish.test(o.name)) o.visible = keep.includes(o.name); });
  const holder = new THREE.Group();
  // fixed-angle painted view: the camera looks straight down at the painting, so
  // figures lean back to be seen from the same raised angle the painting was drawn at
  const spin = new THREE.Group(), tilt = new THREE.Group();
  spin.add(model); tilt.add(spin); holder.add(tilt);
  if (PAINTED) tilt.rotation.x = -0.95;
  holder.userData.spin = spin;
  model.scale.setScalar(PAINTED ? 0.36 : 0.42);
  // team ring
  const ring = new THREE.Mesh(new THREE.RingGeometry(PAINTED ? 0.34 : 0.42, PAINTED ? 0.42 : 0.55, 40), new THREE.MeshBasicMaterial({ color: side === 1 ? 0xd8392b : 0x2f6fe0, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.renderOrder = 3;
  holder.add(ring);
  const p = hexCenter(c, r);
  holder.position.set(p.x, ELEV[key(c, r)], p.z);
  holder.userData.spin.rotation.y = side === 1 ? Math.PI * 0.85 : -Math.PI * 0.15;
  scene.add(holder);
  const mixer = new THREE.AnimationMixer(model);
  const clip = n => g.animations.find(a => a.name === n);
  const u = { type, name, side, c, r, holder, model, mixer, clip, mp: 5, maxMp: 5, hp: 32, maxHp: 32, action: null };
  play(u, "Idle");
  units.push(u);
  return u;
}
function play(u, name, fade = 0.25) {
  if (u.sprite) return;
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
    u.holder.position.y += u.sprite ? Math.abs(Math.sin(w.t * Math.PI * 3)) * 0.05 : Math.sin(w.t * Math.PI) * 0.02;
    if (u.sprite && Math.abs(pb.x - pa.x) > 0.01) u.holder.userData.sprite.scale.x = pb.x < pa.x ? -1 : 1;
    const yaw = Math.atan2(pb.x - pa.x, pb.z - pa.z);
    u.holder.userData.spin.rotation.y += (((yaw - u.holder.userData.spin.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 12);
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
addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); sizePost(); });

// ---------------------------------------------------------------- start
const clock = new THREE.Clock();

// ---------------------------------------------------------------- painterly post pass
// The scene is rendered off-screen, then a Kuwahara filter flattens small detail
// into brush-like patches, followed by a warm grade and a soft vignette.
const FX = window.__noFx ? false : new URLSearchParams(location.search).get("fx") !== "0";
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const postMat = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: rt.texture }, texel: { value: new THREE.Vector2() }, radius: { value: 3 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 texel; uniform int radius; varying vec2 vUv;
    void main(){
      vec3 m[4]; vec3 s[4];
      for (int k = 0; k < 4; k++) { m[k] = vec3(0.0); s[k] = vec3(0.0); }
      vec2 sgn[4]; sgn[0] = vec2(-1.0,-1.0); sgn[1] = vec2(1.0,-1.0); sgn[2] = vec2(-1.0,1.0); sgn[3] = vec2(1.0,1.0);
      float n = 0.0;
      for (int j = 0; j <= 4; j++) { if (j > radius) break;
        for (int i = 0; i <= 4; i++) { if (i > radius) break;
          for (int k = 0; k < 4; k++) {
            vec3 c = texture2D(tDiffuse, vUv + vec2(float(i), float(j)) * sgn[k] * texel).rgb;
            c = c / (1.0 + c);                     // compress highlights so variance is fair
            m[k] += c; s[k] += c * c;
          }
        }
      }
      n = float((radius + 1) * (radius + 1));
      float best = 1e9; vec3 col = vec3(0.0);
      for (int k = 0; k < 4; k++) {
        vec3 mu = m[k] / n; vec3 v = abs(s[k] / n - mu * mu);
        float sig = v.r + v.g + v.b;
        if (sig < best) { best = sig; col = mu; }
      }
      col = col / max(1.0 - col, 1e-3);           // back to linear HDR
      // warm grade: lift shadows toward umber, push saturation a little
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, ${PAINTED ? '0.84' : '1.12'});
      col += vec3(0.010, 0.006, 0.0) * (1.0 - smoothstep(0.0, 0.25, l));
      // vignette
      ${PAINTED ? 'float lg = (vUv.x + 1.0 - vUv.y) * 0.5; col *= mix(vec3(1.13, 1.09, 0.98), vec3(0.82, 0.86, 0.92), smoothstep(0.1, 0.95, lg));' : ''}
      vec2 d = vUv - 0.5; col *= 1.0 - dot(d, d) * ${PAINTED ? '1.5' : '0.55'};
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  depthTest: false, depthWrite: false,
});
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
postQuad.frustumCulled = false;
const postScene = new THREE.Scene(); postScene.add(postQuad);
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function sizePost() {
  const v = renderer.getDrawingBufferSize(new THREE.Vector2());
  rt.setSize(v.x, v.y);
  postMat.uniforms.texel.value.set(1 / v.x, 1 / v.y);
  postMat.uniforms.radius.value = PAINTED ? 1 : Math.round(2 * renderer.getPixelRatio());
}
sizePost();
function render() {
  if (!FX) { renderer.render(scene, camera); return; }
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
}

const clock2 = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  controls.update();
  for (const u of units) u.mixer.update(dt);
  stepWalkers(dt);
  for (const cl of clouds) { cl.position.x += cl.userData.drift * dt; if (cl.position.x > center.x + 30) cl.position.x = center.x - 30; }
  units.forEach((u, i) => { if (i < 12) canopyU.upos.value[i].copy(u.holder.position); if (u.holder.userData.ring) u.holder.userData.ring.material.opacity = u === selected ? 0.8 : 0; });
  for (const o of occluders) {
    let hide = false;
    for (const u of units) { const px = u.holder.position.x, pz = u.holder.position.z; if (Math.abs(px - o.x) < o.w * 0.42 && pz < o.z - 0.05 && pz > o.z - o.d) { hide = true; break; } }
    if (hide !== !!o.hidden) { o.hidden = hide; o.m.transparent = hide; o.m.opacity = hide ? 0.3 : 1; o.m.depthWrite = !hide; o.m.alphaTest = hide ? 0.05 : 0.5; o.q.renderOrder = hide ? 5 : 0; o.m.needsUpdate = true; }
  }
  shared.uTime.value = clock2.getElapsedTime();
  render();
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
  window.__ready = true; window.__dbg = { groundMeshes, camera, controls, applyTod, scene, units, gridGroup, hexCenter, W, H, highlightGroup: typeof hiGroup !== "undefined" ? hiGroup : null };
  frame();
})();
