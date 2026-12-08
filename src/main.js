// Day 03, the music house sign-in with a 3D fluffy monster.
// Build: see build.sh next to this file (bundles three.js and this file into ../index.html).
import * as THREE from 'three';

const $ = id => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* =========================================================
   renderer, camera, light
   ========================================================= */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const FOV = 26;
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

const hemi = new THREE.HemisphereLight(0xffe2cc, 0x2a1d24, 1.25);
const key = new THREE.DirectionalLight(0xfff0de, 2.4); key.position.set(-3, 5, 7);
const back = new THREE.DirectionalLight(0xffa860, 1.6); back.position.set(5, 3, -4);
scene.add(hemi, key, back);

// the fur shader shares these light values
const furLight = {
  uL: { value: key.position.clone().normalize() },
  uKey: { value: new THREE.Color(1.0, 0.9, 0.8) },
  uAmb: { value: new THREE.Color(0.36, 0.34, 0.44) },
  uRim: { value: new THREE.Color(1.0, 0.62, 0.36) },
  uRimDir: { value: back.position.clone().normalize() },
};

/* =========================================================
   shell fur: each furry part is drawn LAYERS times, each layer pushed
   out along the normal; strands are round cells that thin toward the tip
   ========================================================= */
const LAYERS = 46;
const furVS = /* glsl */`
uniform float uLen; uniform float uLayers; uniform vec3 uGrav;
varying vec3 vN; varying vec3 vW; varying vec3 vP; varying float vH;
void main(){
  float h = float(gl_InstanceID) / (uLayers - 1.0);
  vec3 n = normalize(normal);
  vec3 p = position + n * uLen * h;
  vec4 w = modelMatrix * vec4(p, 1.0);
  w.xyz += uGrav * h * h * uLen;
  vN = normalize(mat3(modelMatrix) * n);
  vW = w.xyz; vP = position; vH = h;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const furFS = /* glsl */`
uniform vec3 uRoot; uniform vec3 uTip; uniform vec3 uBRoot; uniform vec3 uBTip;
uniform float uBelly; uniform vec4 uBE; uniform float uDensity;
uniform vec3 uL; uniform vec3 uKey; uniform vec3 uAmb; uniform vec3 uRim; uniform vec3 uRimDir;
varying vec3 vN; varying vec3 vW; varying vec3 vP; varying float vH;
vec3 hash3(vec3 p){
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}
void main(){
  vec3 q = vP * uDensity;
  vec3 b = floor(q - 0.5);
  float best = 9.0; float lenF = 1.0; float tone = 0.5;
  for(int i = 0; i < 2; i++) for(int j = 0; j < 2; j++) for(int k = 0; k < 2; k++){
    vec3 c = b + vec3(float(i), float(j), float(k));
    vec3 r = hash3(c);
    float d = length(q - (c + r));
    if(d < best){ best = d; lenF = 0.55 + 0.45 * fract(r.x * 7.31 + r.z * 3.17); tone = r.y; }
  }
  float m = 1.0;
  if(vH > 0.001){
    if(vH > lenF) discard;
    float rad = 0.78 * (1.0 - vH / lenF) + 0.06;
    m = 1.0 - smoothstep(rad * 0.55, rad, best);
    if(m < 0.02) discard;
  }
  float bel = uBelly * (1.0 - smoothstep(0.82, 1.0, length((vP.xy - uBE.xy) / uBE.zw))) * smoothstep(0.05, 0.45, vP.z);
  vec3 root = mix(uRoot, uBRoot, bel), tip = mix(uTip, uBTip, bel);
  vec3 col = mix(root, tip, smoothstep(0.0, 1.0, vH)) * (0.9 + 0.2 * tone);
  vec3 N = normalize(vN);
  vec3 Vd = normalize(cameraPosition - vW);
  float wrap = clamp((dot(N, uL) + 0.5) / 1.5, 0.0, 1.0);
  float ao = mix(0.55, 1.0, pow(vH, 0.7));
  float rim = pow(1.0 - max(dot(N, Vd), 0.0), 2.2);
  float back = clamp(dot(N, uRimDir), 0.0, 1.0);
  vec3 lit = col * (uAmb + uKey * wrap) * ao;
  lit += uRim * (rim * 0.3 + back * 0.18) * ao * mix(0.4, 1.0, vH);
  lit += vec3(0.06) * pow(vH, 3.0) * wrap;
  gl_FragColor = vec4(lit, m);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function furMat(o) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...furLight,
      uLen: { value: o.len }, uLayers: { value: LAYERS }, uGrav: { value: V(0, -0.7, 0.1) },
      uDensity: { value: o.density },
      uRoot: { value: new THREE.Color(o.root) }, uTip: { value: new THREE.Color(o.tip) },
      uBRoot: { value: new THREE.Color(o.broot || o.root) }, uBTip: { value: new THREE.Color(o.btip || o.tip) },
      uBelly: { value: o.belly ? 1 : 0 }, uBE: { value: new THREE.Vector4(0, -0.32, 0.6, 0.58) },
    },
    vertexShader: furVS, fragmentShader: furFS, alphaToCoverage: true,
  });
}
function fur(geo, o) {
  const m = new THREE.InstancedMesh(geo, furMat(o), LAYERS);
  m.frustumCulled = false;
  return m;
}
const BLUE = { root: '#2f73cf', tip: '#94ccff' };

/* =========================================================
   the monster
   ========================================================= */
const mon = new THREE.Group();       // walks along the floor
const rig = new THREE.Group();       // bobs, rolls, shakes its head
mon.add(rig); scene.add(mon);

// body: one soft pear, head and body in one
const bodyGeo = new THREE.SphereGeometry(1, 112, 84);
{
  const p = bodyGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const w = y < 0 ? 1 + 0.16 * -y : 1 - 0.04 * y;
    x *= w * 1.0; z *= w * 0.9; y *= 1.1;
    if (y < -0.9) y = -0.9 + (y + 0.9) * 0.4;          // a flatter seat
    p.setXYZ(i, x, y, z);
  }
  bodyGeo.computeVertexNormals();
}
const body = fur(bodyGeo, { len: 0.14, density: 78, ...BLUE, belly: true, broot: '#8dbdee', btip: '#e2f1ff' });
body.position.y = 1.25;
rig.add(body);
const BODY_Y = 1.25;
// surface depth of the face, for placing features on the fur
const zs = (x, y) => 0.9 * Math.sqrt(Math.max(0, 1 - x * x - ((y - BODY_Y) / 1.1) ** 2)) * (1 - 0.04 * (y - BODY_Y));
const nrm = (x, y) => V(x, (y - BODY_Y) / 1.21, zs(x, y) / 0.81).normalize();

// feet with toes
const footGeo = new THREE.SphereGeometry(1, 48, 32); footGeo.scale(0.3, 0.2, 0.38);
const toeMat = new THREE.MeshStandardMaterial({ color: 0x7c82c2, roughness: 0.45 });
const feet = [];
for (const s of [-1, 1]) {
  const g = new THREE.Group(); g.position.set(0.42 * s, 0.15, 0.12);
  g.add(fur(footGeo, { len: 0.07, density: 95, ...BLUE }));
  for (const dx of [-0.12, 0, 0.12]) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.058, 20, 14), toeMat); t.position.set(dx, -0.07, 0.4); t.scale.set(1, 0.8, 1); g.add(t); }
  rig.add(g); feet.push(g);
}

// ears with a pink inside
const earGeo = new THREE.SphereGeometry(1, 40, 28); earGeo.scale(0.21, 0.18, 0.1);
const pink = new THREE.MeshStandardMaterial({ color: 0xd98aa6, roughness: 0.7 });
for (const s of [-1, 1]) {
  const g = new THREE.Group(); g.position.set(0.8 * s, 2.02, -0.02); g.rotation.set(0, 0.35 * s, -0.6 * s);
  g.add(fur(earGeo, { len: 0.06, density: 95, ...BLUE }));
  const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), pink); inner.scale.set(0.12, 0.1, 0.04); inner.position.set(0, 0, 0.085); g.add(inner);
  rig.add(g);
}

// horns, rounded at the tip
const hornGeo = new THREE.LatheGeometry([V(0.095, 0), V(0.092, 0.08), V(0.078, 0.17), V(0.055, 0.25), V(0.03, 0.3), V(0, 0.32)].map(v => new THREE.Vector2(v.x, v.y)), 28);
const hornMat = new THREE.MeshPhysicalMaterial({ color: 0x8e93cc, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.4 });
for (const s of [-1, 1]) { const h = new THREE.Mesh(hornGeo, hornMat); h.position.set(0.38 * s, 2.22, 0.08); h.rotation.set(0.1, 0, -0.32 * s); rig.add(h); }

// eyes: glossy, with iris, pupil and two highlights
const white = new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0x404040, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
const irisMat = new THREE.MeshPhysicalMaterial({ color: 0x2b62c8, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
const pupilMat = new THREE.MeshPhysicalMaterial({ color: 0x070b1c, roughness: 0.2, clearcoat: 1 });
const shine = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
const inkMat = new THREE.MeshStandardMaterial({ color: 0x1a2a5a, roughness: 0.6 });
const eyes = [];
for (const s of [-1, 1]) {
  const x = 0.3 * s, y = 1.8;
  const n = nrm(x, y), base = V(x, y, zs(x, y)).addScaledVector(n, 0.05);
  const g = new THREE.Group(); g.position.copy(base); g.quaternion.setFromUnitVectors(V(0, 0, 1), n);
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.16, 40, 30), white); sclera.scale.set(1, 1.08, 0.82); g.add(sclera);
  const look = new THREE.Group(); g.add(look);
  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.118, 36, 26), irisMat); iris.scale.set(1, 1.05, 0.5); iris.position.z = 0.085; look.add(iris);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.07, 28, 20), pupilMat); pupil.scale.set(1, 1.05, 0.45); pupil.position.z = 0.128; look.add(pupil);
  const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), shine); h1.position.set(-0.045, 0.055, 0.155); look.add(h1);
  const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), shine); h2.position.set(0.04, -0.035, 0.15); look.add(h2);
  // happy eyes: closed arcs
  const arcPts = [-1, -0.5, 0, 0.5, 1].map(t => { const ax = x + t * 0.12, ay = y - 0.02 + (1 - t * t) * 0.08; return V(ax, ay, zs(ax, ay) + 0.16); });
  const happy = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 24, 0.024, 8), inkMat); happy.visible = false;
  rig.add(g, happy);
  eyes.push({ g, look, happy, s });
}

// brows: soft dark tufts that tilt with the mood
const brows = [];
for (const s of [-1, 1]) {
  const pts = [-1, 0, 1].map(t => { const bx = t * 0.11, by = (1 - t * t) * 0.03; return V(bx, by, 0); });
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.032, 8), new THREE.MeshStandardMaterial({ color: 0x1c4690, roughness: 0.9 }));
  const x = 0.3 * s, y = 2.03; m.position.set(x, y, zs(x, y) + 0.13);
  m.quaternion.setFromUnitVectors(V(0, 0, 1), nrm(x, y));
  const piv = new THREE.Group(); piv.add(m); rig.add(piv);
  brows.push({ m, s, x, y });
}

// cheeks: soft pink glow sitting on the fur
const cheekTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(255,140,170,.85)'); r.addColorStop(1, 'rgba(255,140,170,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
for (const s of [-1, 1]) {
  const x = 0.54 * s, y = 1.6;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.24), new THREE.MeshBasicMaterial({ map: cheekTex, transparent: true, depthWrite: false, opacity: 0.7 }));
  m.position.set(x, y, zs(x, y) + 0.17); m.quaternion.setFromUnitVectors(V(0, 0, 1), nrm(x, y)); rig.add(m);
}

// mouth: smile with two little fangs, a frown, and a wide open cheer
const mouthCurve = (sign, w = 0.17, dip = 0.06) => new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map(t => { const mx = t * w, my = 1.5 - sign * (1 - t * t) * dip; return V(mx, my, zs(mx, my) + 0.16); }));
const smile = new THREE.Mesh(new THREE.TubeGeometry(mouthCurve(1, 0.21, 0.075), 32, 0.024, 8), inkMat);
const frown = new THREE.Mesh(new THREE.TubeGeometry(mouthCurve(-1, 0.12, 0.04), 32, 0.02, 8), inkMat); frown.visible = false;
const fangMat = new THREE.MeshPhysicalMaterial({ color: 0xfffaf0, roughness: 0.3, clearcoat: 1 });
const fangs = new THREE.Group();
for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.1, 16), fangMat); const fx = 0.12 * s, fy = 1.47; f.position.set(fx, fy, zs(fx, fy) + 0.16); fangs.add(f); }
const open = new THREE.Group(); open.visible = false;
{
  const oy = 1.44, oz = zs(0, oy) + 0.11;
  const hole = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), new THREE.MeshStandardMaterial({ color: 0x2a1030, roughness: 0.8 })); hole.scale.set(0.22, 0.15, 0.08); hole.position.set(0, oy, oz);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshStandardMaterial({ color: 0xf0708e, roughness: 0.5 })); tongue.scale.set(0.12, 0.06, 0.05); tongue.position.set(0, oy - 0.08, oz + 0.05);
  open.add(hole, tongue);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 16), fangMat); f.position.set(0.1 * s, oy - 0.1, oz + 0.07); open.add(f); }
  const lip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map(t => V(t * 0.22, oy + 0.11 - Math.abs(t) * 0.04, zs(t * 0.22, oy + 0.1) + 0.15))), 24, 0.02, 8), inkMat);
  open.add(lip);
}
rig.add(smile, frown, fangs, open);

// arms that aim at a target point, with paws and three little claws
const armGeo = new THREE.CapsuleGeometry(0.19, 0.5, 10, 28); armGeo.translate(0, -0.33, 0);
const pawGeo = new THREE.SphereGeometry(0.215, 40, 30);
const ARM_LEN = 0.72;
const arms = {};
for (const [name, s] of [['L', -1], ['R', 1]]) {
  const sh = new THREE.Group(); sh.position.set(0.84 * s, 1.58, 0.16);
  const a = fur(armGeo, { len: 0.1, density: 88, ...BLUE });
  const paw = new THREE.Group(); paw.position.y = -ARM_LEN;
  paw.add(fur(pawGeo, { len: 0.07, density: 95, ...BLUE }));
  for (const dx of [-0.09, 0, 0.09]) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), toeMat); c.position.set(dx, -0.17, 0.1); paw.add(c); }
  sh.add(a, paw); rig.add(sh);
  arms[name] = { sh, paw, cur: V(), vel: V(), s };
}
// soft contact shadow on the floor
const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const r = g.createRadialGradient(128, 128, 10, 128, 128, 126); r.addColorStop(0, 'rgba(10,4,10,.55)'); r.addColorStop(.6, 'rgba(10,4,10,.22)'); r.addColorStop(1, 'rgba(10,4,10,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); })();
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.3), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; mon.add(shadow);

/* =========================================================
   the button he carries (3D) and the real one on the card (HTML)
   ========================================================= */
const BTN_PX = { w: 150, h: 46 };
const btn3 = new THREE.Group();
{
  const ratio = BTN_PX.w / BTN_PX.h;
  const pill = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, ratio - 1, 12, 40), new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0x6a6a6a, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 }));
  pill.rotation.z = Math.PI / 2; pill.scale.set(1, 1, 0.34); btn3.add(pill);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(ratio * 0.9, 0.9 * 0.25 * ratio * 0.9 / 0.9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  label.scale.set(1, 0.9 / (0.25 * ratio), 1);
  label.position.z = 0.175; btn3.add(label);
  btn3.userData.draw = () => {
    const g = c.getContext('2d'); g.clearRect(0, 0, 1024, 256);
    g.fillStyle = '#1d1718'; g.font = '500 108px Inter, -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('Create account', 512, 136); tex.needsUpdate = true;
  };
}
scene.add(btn3);

/* =========================================================
   layout: the card, the slot on it, and where the monster stands
   ========================================================= */
const card = $('card'), cta = $('cta'), slotEl = $('slot');
const L = { holdY: 1.02, W: 1, H: 1, ppu: 200, groundY: 0, homeX: 0, dropX: 0, slot: { x: 0, y: 0 }, slotW: V(), btnW: 0.75, btnH: 0.23, mobile: false };
const ray = new THREE.Raycaster();
function screenToZ(sx, sy, z) {
  ray.setFromCamera(new THREE.Vector2(sx / L.W * 2 - 1, -(sy / L.H) * 2 + 1), camera);
  const t = (z - ray.ray.origin.z) / ray.ray.direction.z;
  return ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
}
const HOLD_Z = 0.98;
function layout() {
  L.W = innerWidth; L.H = innerHeight; L.mobile = L.W < 760; L.holdY = L.mobile ? 0.8 : 1.02;
  renderer.setSize(L.W, L.H, false);
  camera.aspect = L.W / L.H;
  const cw = card.offsetWidth, ch = card.offsetHeight;
  // pixels per world unit at the monster's plane: big enough to be taller than the card
  let ppu = L.mobile ? Math.min((L.H - ch - 90) / 2.7, L.W * 0.27) : Math.min(L.H * 0.215, (L.W - 96 - cw) / 2.6);
  ppu = Math.max(ppu, 70); L.ppu = ppu;
  const dist = L.H / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * ppu);
  camera.position.set(0, 1.25, dist); camera.lookAt(0, 1.25, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();

  let cx, cy, homeSX;
  if (!L.mobile) {
    const monW = 2.3 * ppu, total = cw + 28 + monW;
    cx = L.W / 2 - total / 2 + cw / 2; cy = L.H / 2 - 24;
    homeSX = cx + cw / 2 + 28 + monW / 2;
    L.slot = { x: cx, y: cy + ch / 2 };
  } else {
    cx = L.W / 2; cy = L.H - ch / 2 - 28;
    homeSX = L.W / 2 + L.W * 0.17;
    L.slot = { x: cx - cw * 0.1, y: cy - ch / 2 };
  }
  card.style.left = (cx - cw / 2) + 'px'; card.style.top = (cy - ch / 2) + 'px';
  slotEl.style.left = L.slot.x + 'px'; slotEl.style.top = L.slot.y + 'px';
  cta.style.left = L.slot.x + 'px'; cta.style.top = L.slot.y + 'px';
  // the held button sits at L.holdY above the floor, in front of the belly: that height lines up with the slot
  const sw = screenToZ(L.slot.x, L.slot.y, HOLD_Z);
  L.slotW = sw; L.groundY = sw.y - L.holdY;
  L.dropX = sw.x + (L.mobile ? 0.9 : 1.0);   // stand just right of the slot and reach for it
  L.homeX = screenToZ(homeSX, L.slot.y, 0).x;
  // size the 3D button to the real one
  const ppuB = L.H / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * (dist - HOLD_Z));
  L.btnW = BTN_PX.w / ppuB; L.btnH = BTN_PX.h / ppuB;
  btn3.scale.setScalar(L.btnH);
  mon.position.y = L.groundY;
  if (!S.walking && S.where === 'home') mon.position.x = L.homeX;
  if (!S.walking && S.where === 'drop') mon.position.x = L.dropX;
}

/* =========================================================
   sound (synthesised, always on, no controls)
   ========================================================= */
let AC = null, master = null, noise = null;
function ac() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    master = AC.createGain(); master.gain.value = 0.7; master.connect(AC.destination);
    noise = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
addEventListener('pointerdown', ac, { capture: true }); addEventListener('keydown', ac, { capture: true });
const live = () => AC && AC.state === 'running' ? AC : null;
function env(g, t, a, p, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function nz(a) { const n = a.createBufferSource(); n.buffer = noise; n.loop = true; return n; }
function voice(notes, bright = 1) {
  const a = live(); if (!a) return; const t0 = a.currentTime;
  for (const [off, dur, f0, f1, vol] of notes) {
    const t = t0 + off, o = a.createOscillator(), o2 = a.createOscillator(); o.type = 'triangle'; o2.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o2.frequency.setValueAtTime(f0 * 2.01, t); o2.frequency.exponentialRampToValueAtTime(f1 * 2.01, t + dur);
    const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 7; lg.gain.value = f0 * 0.025; lfo.connect(lg); lg.connect(o.frequency);
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400 * bright; lp.Q.value = 3;
    const g = a.createGain(), g2 = a.createGain(); g2.gain.value = 0.22;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.setValueAtTime(vol * 0.9, t + dur - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    o.connect(lp); o2.connect(g2).connect(lp); lp.connect(g).connect(master);
    o.start(t); o2.start(t); lfo.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  }
}
const sNo = () => voice([[0, 0.14, 300, 285, 0.3], [0.2, 0.2, 270, 210, 0.3]]);
const sHm = () => voice([[0, 0.2, 240, 320, 0.22]]);
const sYes = () => voice([[0, 0.11, 290, 310, 0.26], [0.15, 0.2, 340, 410, 0.28]]);
const sYay = () => voice([[0, 0.12, 330, 390, 0.3], [0.14, 0.34, 420, 580, 0.32]], 1.4);
function sStep(k = 1) {
  const a = live(); if (!a) return; const t = a.currentTime;
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110 * k, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.08);
  const g = a.createGain(); env(g, t, 0.004, 0.22, 0.1); o.connect(g).connect(master); o.start(t); o.stop(t + 0.15);
  const n = nz(a), lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; const g2 = a.createGain(); env(g2, t, 0.003, 0.08, 0.06); n.connect(lp).connect(g2).connect(master); n.start(t); n.stop(t + 0.1);
}
function sThunk() {
  const a = live(); if (!a) return; const t = a.currentTime;
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.1);
  const g = a.createGain(); env(g, t, 0.003, 0.45, 0.14); o.connect(g).connect(master); o.start(t); o.stop(t + 0.2);
  const n = nz(a), bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; const g2 = a.createGain(); env(g2, t, 0.001, 0.12, 0.025); n.connect(bp).connect(g2).connect(master); n.start(t); n.stop(t + 0.05);
}
function sClap() {
  const a = live(); if (!a) return; const t = a.currentTime;
  const n = nz(a), bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = rnd(1100, 1500); bp.Q.value = 0.8;
  const g = a.createGain(); env(g, t, 0.002, 0.55, 0.07); n.connect(bp).connect(g).connect(master); n.start(t); n.stop(t + 0.12);
}
// lights up in the studio: a little house groove, kick and a warm chord stab
function sGroove() {
  const a = live(); if (!a) return; const t0 = a.currentTime + 0.15, beat = 60 / 122;
  for (let i = 0; i < 8; i++) {
    const t = t0 + i * beat;
    const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = a.createGain(); env(g, t, 0.002, 0.55 * (i < 6 ? 1 : 0.6), 0.22); o.connect(g).connect(master); o.start(t); o.stop(t + 0.3);
    const h = nz(a), hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000; const hg = a.createGain(); env(hg, t + beat / 2, 0.001, 0.08, 0.05); h.connect(hp).connect(hg).connect(master); h.start(t + beat / 2); h.stop(t + beat / 2 + 0.08);
    if (i % 2 === 1) {
      const chord = i % 4 === 1 ? [261.6, 311.1, 392, 466.2] : [233.1, 293.7, 349.2, 440];
      for (const f of chord) { const c = a.createOscillator(); c.type = 'sawtooth'; c.frequency.value = f; c.detune.value = rnd(-6, 6); const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2200, t + beat / 2); lp.frequency.exponentialRampToValueAtTime(500, t + beat / 2 + 0.25); const cg = a.createGain(); env(cg, t + beat / 2, 0.005, 0.045, 0.28); c.connect(lp).connect(cg).connect(master); c.start(t + beat / 2); c.stop(t + beat / 2 + 0.4); }
    }
  }
}

/* =========================================================
   form checks
   ========================================================= */
const em = $('em'), pw = $('pw'), emPill = $('emPill'), pwPill = $('pwPill'), emErr = $('emErr'), pwErr = $('pwErr'), eyeBtn = $('eye');
const PW_HINT = '8+ characters with A–Z, a–z, 0–9 and a symbol';
const EMAIL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;
function emailProblem(v) {
  v = v.trim(); if (!v) return '';
  if (EMAIL.test(v)) return null;
  const at = (v.match(/@/g) || []).length;
  if (/\s/.test(v)) return 'No spaces in an email';
  if (at === 0) return 'It’s missing the @';
  if (at > 1) return 'Only one @, please';
  const [l, d] = v.split('@');
  if (!l) return 'Add your name before the @';
  if (!d) return 'Add the domain after the @, like example.com';
  if (!/\./.test(d)) return 'Add the ending, like .com';
  if (!/\.[A-Za-z]{2,}$/.test(d)) return 'Finish the ending, like .com';
  return 'That email doesn’t look right';
}
function pwProblem(v) {
  if (!v) return '';
  if (!/\p{Lu}/u.test(v)) return 'Add a capital letter';
  if (!/\p{Ll}/u.test(v)) return 'Add a lowercase letter';
  if (!/\p{N}/u.test(v)) return 'Add a number';
  if (!/[^\p{L}\p{N}\s]/u.test(v)) return 'Add a symbol, like ! or #';
  const n = [...v].length; if (n < 8) return `At least 8 characters, ${8 - n} more to go`;
  return null;
}

/* =========================================================
   state
   ========================================================= */
const S = {
  emOk: false, pwOk: false, ok: false, success: false,
  carrying: true, placed: false, where: 'home', walking: false, walkTarget: 0, walkPhase: 0, lastStep: 0,
  phase: 'hold', token: 0, lastErr: { em: '', pw: '' }, tm: {},
  shakeAt: 0, sadUntil: 0, happyUntil: 0, nextBlink: 0, blinkAt: -1e9, peekNext: 0, peekUntil: 0,
  clapStart: 0, claps: 0, look: V(), yaw: 0, lit: 0,
};

function showErr(which, msg) {
  const el = which === 'em' ? emErr : pwErr, pill = which === 'em' ? emPill : pwPill;
  if (which === 'pw' && !msg) { el.textContent = PW_HINT; el.classList.remove('on'); }
  else { el.textContent = msg || ''; el.classList.toggle('on', !!msg); }
  pill.classList.toggle('bad', !!msg);
}
function shake() { S.shakeAt = performance.now(); S.sadUntil = S.shakeAt + 1200; sNo(); }
function judge(which, react) {
  if (which === 'em') {
    const p = emailProblem(em.value); S.emOk = p === null;
    if (react) { showErr('em', p || ''); if (p && p !== S.lastErr.em) shake(); S.lastErr.em = p || ''; }
    else if (S.emOk || !em.value) showErr('em', '');
  } else {
    const p = pwProblem(pw.value); S.pwOk = p === null;
    if (react) { showErr('pw', p || ''); if (p && p !== S.lastErr.pw) shake(); S.lastErr.pw = p || ''; }
    else if (S.pwOk || !pw.value) showErr('pw', '');
  }
  const ok = S.emOk && S.pwOk;
  if (ok !== S.ok) { S.ok = ok; ok ? deliver() : takeBack(); }
}
function onType(which) {
  if (S.success) return;
  judge(which, false);
  const el = which === 'em' ? em : pw;
  clearTimeout(S.tm[which]);
  S.tm[which] = setTimeout(() => { if (el.value) judge(which, true); }, 900);
}
em.addEventListener('input', () => onType('em'));
pw.addEventListener('input', () => onType('pw'));
em.addEventListener('blur', () => { if (em.value && !S.success) { clearTimeout(S.tm.em); judge('em', true); } });
pw.addEventListener('blur', () => { if (pw.value && !S.success) { clearTimeout(S.tm.pw); judge('pw', true); } });
pw.addEventListener('focus', () => { if (!S.success) sHm(); });
eyeBtn.addEventListener('mousedown', e => e.preventDefault());
eyeBtn.addEventListener('click', () => { const on = pw.type === 'password'; pw.type = on ? 'text' : 'password'; eyeBtn.setAttribute('aria-pressed', on); eyeBtn.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); pw.focus(); });

function submit() {
  if (S.success) return;
  if (!S.ok || !S.placed) {
    clearTimeout(S.tm.em); clearTimeout(S.tm.pw);
    const ep = emailProblem(em.value), pp = pwProblem(pw.value);
    showErr('em', ep === '' ? 'Your email goes here' : ep || ''); showErr('pw', pp === '' ? 'And a password' : pp || '');
    S.lastErr.em = ep || ''; S.lastErr.pw = pp || '';
    shake(); return;
  }
  success();
}
card.addEventListener('submit', e => { e.preventDefault(); submit(); });
[em, pw].forEach(el => el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }));
cta.addEventListener('click', submit);

/* =========================================================
   choreography: walk over, set the button down, walk back
   ========================================================= */
const frameP = () => new Promise(r => requestAnimationFrame(r));
const wait = ms => new Promise(r => setTimeout(r, reduce ? Math.min(ms, 40) : ms));
async function walkTo(x, tok) {
  S.walkTarget = x; S.walking = true;
  while (Math.abs(mon.position.x - x) > 0.004) { if (tok !== S.token) return false; await frameP(); }
  S.walking = false; return tok === S.token;
}
async function deliver() {
  if (S.success) return;
  const tok = ++S.token;
  if (S.placed) return;
  S.phase = 'hold'; S.where = 'away';
  if (!await walkTo(L.dropX, tok)) return;
  S.where = 'drop';
  S.phase = 'place'; await wait(480); if (tok !== S.token) return;
  // hand over to the real button on the card
  S.carrying = false; S.placed = true; btn3.visible = false;
  document.body.classList.add('placed'); sThunk(); sYes(); S.happyUntil = performance.now() + 900;
  S.phase = 'free'; await wait(380); if (tok !== S.token) return;
  S.where = 'away';
  if (!await walkTo(L.homeX, tok)) return;
  S.where = 'home';
}
async function takeBack() {
  if (S.success) return;
  const tok = ++S.token;
  if (!S.placed) { S.phase = 'hold'; S.where = 'away'; if (await walkTo(L.homeX, tok)) S.where = 'home'; return; }
  S.where = 'away'; S.phase = 'free';
  if (!await walkTo(L.dropX, tok)) return;
  S.where = 'drop'; S.phase = 'place'; await wait(420); if (tok !== S.token) return;
  S.placed = false; S.carrying = true; btn3.visible = true; document.body.classList.remove('placed'); sThunk();
  S.phase = 'hold'; await wait(250); if (tok !== S.token) return;
  S.where = 'away';
  if (!await walkTo(L.homeX, tok)) return;
  S.where = 'home';
}
function success() {
  S.success = true; S.token++;
  em.readOnly = true; pw.readOnly = true; em.blur(); pw.blur();
  cta.textContent = 'You’re in'; cta.disabled = true;
  S.clapStart = performance.now(); S.claps = 0; sYay();
  setTimeout(() => { document.body.classList.add('lit'); sGroove(); }, reduce ? 0 : 260);
  $('title').textContent = 'You’re in the studio';
  $('sub').innerHTML = 'The lights are on. <button type="button" id="again">Start over</button>';
  $('again').addEventListener('click', reset);
}
async function reset() {
  S.success = false; S.clapStart = 0; document.body.classList.remove('lit');
  em.readOnly = false; pw.readOnly = false; em.value = ''; pw.value = '';
  cta.textContent = 'Create account'; cta.disabled = false;
  $('title').textContent = 'Sign in to the studio'; $('sub').textContent = 'Your sessions and stems are waiting.';
  S.lastErr = { em: '', pw: '' }; showErr('em', ''); showErr('pw', '');
  S.emOk = S.pwOk = false;
  if (S.placed) { S.ok = true; judge('em', false); } else { S.ok = false; S.where = 'away'; S.phase = 'hold'; const tok = ++S.token; if (await walkTo(L.homeX, tok)) S.where = 'home'; }
  em.focus();
}

/* =========================================================
   frame
   ========================================================= */
const tmpA = V(), tmpB = V(), DOWN = V(0, -1, 0), q = new THREE.Quaternion();
function aimArm(arm, target, dt, k) {
  // a soft spring toward the target, then point the arm at it
  if (reduce) arm.cur.copy(target);
  else {
    tmpA.copy(target).sub(arm.cur).multiplyScalar(k);
    arm.vel.addScaledVector(tmpA, dt).multiplyScalar(Math.exp(-dt * Math.sqrt(k) * 1.6));
    arm.cur.addScaledVector(arm.vel, dt);
  }
  const d = tmpB.copy(arm.cur).sub(arm.sh.position);
  const len = d.length();
  arm.sh.quaternion.setFromUnitVectors(DOWN, d.normalize());
  const sc = clamp(len / ARM_LEN, 0.75, 1.75);
  arm.sh.scale.set(1, sc, 1); arm.paw.scale.set(1, 1 / sc, 1);
}
const pawW = new THREE.Vector3(), pawW2 = new THREE.Vector3();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now;
  const emFocus = document.activeElement === em && !S.success, pwFocus = document.activeElement === pw && !S.success;
  const cover = pwFocus && !S.walking && S.phase !== 'place';

  // walking
  const dx = S.walkTarget - mon.position.x;
  let moving = 0;
  if (S.walking) {
    const sp = 2.1 * dt, step = clamp(dx, -sp, sp);
    if (reduce) mon.position.x = S.walkTarget; else mon.position.x += step;
    moving = Math.abs(dx) > 0.004 ? 1 : 0;
    S.walkPhase += dt * 9.5 * moving;
    const stepN = Math.floor(S.walkPhase / Math.PI);
    if (moving && stepN !== S.lastStep) { S.lastStep = stepN; sStep(stepN % 2 ? 1 : 0.9); }
  }
  S.yaw = damp(S.yaw, moving ? Math.sign(dx) * 0.62 : S.phase === 'place' ? -0.42 : 0, 9, dt);
  mon.rotation.y = S.yaw;

  // body: breathing, waddle, hop, head shake
  const ph = S.walkPhase, walkAmt = S.walking ? 1 : 0;
  let shakeY = 0;
  if (S.shakeAt) { const s = (now - S.shakeAt) / 1000; if (s < 1.1) shakeY = 0.32 * Math.sin(s * Math.PI * 2 * 2.6) * Math.exp(-2.8 * s); else S.shakeAt = 0; }
  let hop = 0, clapping = false, cs = 0;
  if (S.clapStart) { cs = (now - S.clapStart) / 1000; if (cs < 1.8) { clapping = true; hop = Math.abs(Math.sin(Math.PI * cs / 0.45)) * 0.12; } }
  const breath = reduce ? 0 : Math.sin(now / 1000 * 1.8) * 0.012;
  rig.position.y = walkAmt * Math.abs(Math.sin(ph)) * 0.08 + hop;
  rig.rotation.z = walkAmt * Math.sin(ph) * 0.07;
  rig.rotation.y = reduce ? 0 : shakeY;
  rig.rotation.x = S.phase === 'place' ? 0.12 : 0;
  body.scale.set(1 - breath * 0.5, 1 + breath, 1 - breath * 0.5);
  feet[0].position.y = 0.15 + walkAmt * Math.max(0, Math.sin(ph)) * 0.12;
  feet[1].position.y = 0.15 + walkAmt * Math.max(0, -Math.sin(ph)) * 0.12;
  feet[0].position.z = 0.12 + walkAmt * Math.cos(ph) * 0.08;
  feet[1].position.z = 0.12 - walkAmt * Math.cos(ph) * 0.08;

  // where the paws go
  const bw = L.btnW;
  const holdL = V(-bw / 2 - 0.06, L.holdY, HOLD_Z), holdR = V(bw / 2 + 0.06, L.holdY, HOLD_Z);
  const restL = V(-1.02, 0.95, 0.35), restR = V(1.02, 0.95, 0.35);
  if (now > S.peekNext) { S.peekNext = now + rnd(1400, 2400); S.peekUntil = now + 700; }
  const peek = cover && now < S.peekUntil ? 1 : 0;
  const eyeCover = V(-0.3, 1.78 - peek * 0.17, 1.13);
  let tL, tR, k = 140;
  if (clapping) {
    const sp = 0.3 * (1 - Math.abs(Math.sin(Math.PI * cs / 0.45)));
    tL = V(-0.2 - sp, 1.42, 1.05); tR = V(0.2 + sp, 1.42, 1.05); k = 900;
    const n = Math.floor(cs / 0.45 + 0.5); if (n > S.claps && n <= 4) { S.claps = n; sClap(); }
  } else if (S.success) { tL = V(-0.55, 1.2, 0.95); tR = V(0.55, 1.2, 0.95); }
  else if (S.phase === 'place') {
    // reach toward the slot on the card, in the rig's own space
    rig.updateMatrixWorld();
    const sl = rig.worldToLocal(L.slotW.clone());
    tL = sl.clone().add(V(-bw / 2 - 0.06, 0, 0)); tR = sl.clone().add(V(bw / 2 + 0.06, 0, 0));
  } else if (S.carrying) {
    if (cover) { tL = eyeCover; tR = V(0.42, L.holdY - 0.02, HOLD_Z); }
    else if (S.walking) { tL = holdL.clone().add(V(0, Math.sin(ph) * 0.02, 0)); tR = holdR.clone().add(V(0, -Math.sin(ph) * 0.02, 0)); }
    else { tL = holdL; tR = holdR; }
  } else {
    tL = cover ? eyeCover : restL.clone().add(V(0, 0, walkAmt * Math.sin(ph) * 0.25));
    tR = restR.clone().add(V(0, 0, -walkAmt * Math.sin(ph) * 0.25));
  }
  aimArm(arms.L, tL, dt, k); aimArm(arms.R, tR, dt, clapping ? k : 140);

  // the 3D button follows the paws
  if (S.carrying) {
    mon.updateMatrixWorld(true);
    arms.L.paw.getWorldPosition(pawW); arms.R.paw.getWorldPosition(pawW2);
    rig.getWorldQuaternion(q);
    if (cover && S.phase !== 'place') {
      btn3.position.copy(pawW2).add(V(-bw / 2 + 0.02, -0.03, 0.12).applyQuaternion(q));
      btn3.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -0.16));
    } else {
      btn3.position.copy(pawW).add(pawW2).multiplyScalar(0.5).add(V(0, -0.02, 0.1).applyQuaternion(q));
      const ang = Math.atan2(pawW2.y - pawW.y, pawW2.x - pawW.x) * 0.7;
      btn3.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), ang));
    }
  }

  // face
  let lx = 0, ly = 0;
  if (S.success) { lx = 0; ly = 0.1; }
  else if (emFocus) { lx = -0.75 + Math.min([...em.value].length, 30) / 30 * 0.45; ly = -0.25; }
  else if (pwFocus) { lx = -0.8; ly = -0.3; }
  else if (S.walking) { lx = Math.sign(dx) * 0.6; ly = -0.1; }
  else { lx = Math.sin(now / 2300) * 0.35; ly = Math.sin(now / 3100) * 0.15; }
  S.look.x = damp(S.look.x, lx, 10, dt); S.look.y = damp(S.look.y, ly, 10, dt);
  if (now > S.nextBlink) { S.blinkAt = now; S.nextBlink = now + rnd(2500, 5000); }
  const bl = now - S.blinkAt < 160 ? Math.sin(Math.PI * (now - S.blinkAt) / 160) : 0;
  const sad = now < S.sadUntil, happy = S.success || now < S.happyUntil;
  for (const e of eyes) {
    e.look.rotation.y = S.look.x * 0.45; e.look.rotation.x = -S.look.y * 0.4;
    const sly = cover && !peek && e.s > 0 ? 0.45 : 0;
    e.g.scale.y = Math.max(0.06, 1 - bl - sly);
    e.g.visible = !happy; e.happy.visible = happy;
  }
  for (const b of brows) {
    const tilt = sad ? -0.35 * b.s : happy ? 0.12 * b.s : cover && b.s > 0 ? -0.15 * b.s : 0;
    b.m.parent.rotation.z = damp(b.m.parent.rotation.z, 0, 8, dt);
    b.m.rotation.z = damp(b.m.rotation.z, tilt, 10, dt);
    b.m.position.y = damp(b.m.position.y, b.y + (happy ? 0.05 : sad ? 0.02 : cover && b.s > 0 ? 0.05 : 0), 10, dt);
  }
  smile.visible = !sad && !S.success; fangs.visible = smile.visible; frown.visible = sad && !S.success; open.visible = S.success;

  // studio lights for the fur when you get in
  S.lit = damp(S.lit, S.success ? 1 : 0, 1.6, dt);
  furLight.uAmb.value.setRGB(lerp(0.36, 0.44, S.lit), lerp(0.34, 0.42, S.lit), lerp(0.44, 0.48, S.lit));
  furLight.uKey.value.setRGB(1.0, lerp(0.9, 0.97, S.lit), lerp(0.8, 0.92, S.lit));
  hemi.intensity = lerp(1.25, 1.5, S.lit); key.intensity = lerp(2.4, 2.6, S.lit);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* =========================================================
   start
   ========================================================= */
function start() {
  btn3.userData.draw();
  layout();
  mon.position.x = L.homeX; S.walkTarget = L.homeX;
  // place the paws where they belong on the first frame
  arms.L.cur.set(-L.btnW / 2 - 0.06, L.holdY, HOLD_Z); arms.R.cur.set(L.btnW / 2 + 0.06, L.holdY, HOLD_Z);
  showErr('pw', '');
  requestAnimationFrame(t => { last = t; frame(t); document.body.classList.add('ready'); });
}
addEventListener('resize', layout);
(document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(start);
