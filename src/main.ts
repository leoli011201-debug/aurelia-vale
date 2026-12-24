// AURELIA VALE — a complete open-world adventure in one TypeScript file.
// Explore a hand-built island: village, lighthouse, windmill, castle ruins,
// pinewood and Sunspire. Quest chain, crystal hunt, wolf combat, NPCs,
// a rideable hover-cart, minimap, day/night cycle and localStorage saves.
// No network requests, no external assets: every mesh is procedural.
import * as THREE from "three";

// ---------------------------------------------------------------- helpers
const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
let seed = 1234567;
const rnd = (): number => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a: number, b: number): number => a + rnd() * (b - a);

// World layout: island radius ~230. Height = rolling hills + landmark bumps.
const WORLD_R = 235;
function groundH(x: number, z: number): number {
  const d = Math.hypot(x, z);
  let h = 3.2 * Math.sin(x * 0.021) * Math.cos(z * 0.017)
        + 1.8 * Math.sin(x * 0.052 + 1.7) * Math.sin(z * 0.045)
        + 0.7 * Math.sin(x * 0.13) * Math.cos(z * 0.11);
  h += 26 * Math.exp(-((x - 120) ** 2 + (z + 130) ** 2) / 5200);   // Sunspire hill NE
  h += 15 * Math.exp(-((x + 150) ** 2 + (z + 60) ** 2) / 4200);    // castle hill NW
  h += 9 * Math.exp(-((x - 40) ** 2 + (z - 150) ** 2) / 3600);     // windmill rise S
  const shore = clamp((WORLD_R - d) / 55, 0, 1);
  return h * shore * shore + 2.2 * shore - 3.5 * (1 - shore);
}
const onGround = (o: THREE.Object3D, x: number, z: number, dy = 0): void => {
  o.position.set(x, groundH(x, z) + dy, z);
};

// ---------------------------------------------------------------- renderer
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (e) {
  const err = $("err");
  err.style.display = "flex";
  err.textContent = "Aurelia Vale needs WebGL to draw its world. Please open it in a desktop browser with hardware acceleration enabled, then reload.";
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.className = "webgl";
$("game").appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xa8c8e8, 160, 620);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1600);
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- sky & light
const skyGeo = new THREE.SphereGeometry(900, 24, 12);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x3a7bd5) }, bot: { value: new THREE.Color(0xcfe6f5) } },
  vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
  fragmentShader: "uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float t=clamp(normalize(vP).y*1.6+0.25,0.0,1.0); gl_FragColor=vec4(mix(bot,top,t),1.0); }",
});
scene.add(new THREE.Mesh(skyGeo, skyMat));
const sun = new THREE.DirectionalLight(0xfff2d8, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -90; sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
sun.shadow.camera.far = 600;
scene.add(sun); scene.add(sun.target);
const hemi = new THREE.HemisphereLight(0xbfe0ff, 0x5a7a4a, 0.85);
scene.add(hemi);
const sunBall = new THREE.Mesh(new THREE.SphereGeometry(26, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0xffe9a8, fog: false }));
scene.add(sunBall);
// clouds: soft billboard puffs
const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.82 });
const clouds: THREE.Group[] = [];
for (let i = 0; i < 26; i++) {
  const c = new THREE.Group();
  const n = 3 + Math.floor(rnd() * 4);
  for (let j = 0; j < n; j++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(rr(6, 15), 10, 8), cloudMat);
    s.position.set(j * rr(7, 12) - n * 4, rr(-2, 2), rr(-5, 5));
    s.scale.y = 0.45; c.add(s);
  }
  c.position.set(rr(-520, 520), rr(105, 165), rr(-520, 520));
  scene.add(c); clouds.push(c);
}

// ---------------------------------------------------------------- terrain & sea
{
  const seg = 150, size = 640;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color(0x5da24e), cDry = new THREE.Color(0xa9b45e),
        cSand = new THREE.Color(0xe6d29a), cRock = new THREE.Color(0x8a8578),
        cSnow = new THREE.Color(0xf4f7fa), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = groundH(x, z);
    pos.setY(i, h);
    const slope = Math.abs(groundH(x + 3, z) - h) + Math.abs(groundH(x, z + 3) - h);
    if (h < 0.7) tmp.copy(cSand);
    else if (h > 24) tmp.copy(cSnow);
    else if (slope > 1.5) tmp.copy(cRock);
    else tmp.copy(cGrass).lerp(cDry, clamp(0.5 + 0.5 * Math.sin(x * 0.03 + z * 0.02), 0, 1) * 0.55);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  scene.add(ground);
}
const seaMat = new THREE.MeshPhongMaterial({ color: 0x1f6f9f, transparent: true, opacity: 0.86, shininess: 160 });
const sea = new THREE.Mesh(new THREE.CircleGeometry(880, 48), seaMat);
sea.rotation.x = -Math.PI / 2; sea.position.y = -0.55;
scene.add(sea);

// dirt roads: flattened ribbons following the terrain between landmarks
const PLACES = {
  village: new THREE.Vector2(0, 30), lighthouse: new THREE.Vector2(-185, 120),
  windmill: new THREE.Vector2(40, 150), castle: new THREE.Vector2(-150, -60),
  pinewood: new THREE.Vector2(150, 40), spire: new THREE.Vector2(120, -130),
  harbor: new THREE.Vector2(-60, 185), market: new THREE.Vector2(28, 6),
};
function road(a: THREE.Vector2, b: THREE.Vector2): void {
  const pts: THREE.Vector3[] = [];
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = lerp(a.x, b.x, t) + Math.sin(t * Math.PI) * (b.y - a.y) * 0.08;
    const z = lerp(a.y, b.y, t) + Math.sin(t * Math.PI) * (a.x - b.x) * 0.08;
    pts.push(new THREE.Vector3(x, groundH(x, z) + 0.14, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 64, 2.1, 6, false),
    new THREE.MeshLambertMaterial({ color: 0xb99a68 }));
  tube.scale.y = 0.16; tube.receiveShadow = true;
  scene.add(tube);
}
road(PLACES.village, PLACES.lighthouse); road(PLACES.village, PLACES.windmill);
road(PLACES.village, PLACES.castle); road(PLACES.village, PLACES.pinewood);
road(PLACES.pinewood, PLACES.spire); road(PLACES.village, PLACES.harbor);
road(PLACES.castle, PLACES.spire);

// ---------------------------------------------------------------- builders
const M = (c: number): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: c });
function box(w: number, h: number, d: number, c: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt: number, rb: number, h: number, c: number, x = 0, y = 0, z = 0, seg = 12): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), M(c));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cone(r: number, h: number, c: number, x = 0, y = 0, z = 0, seg = 12): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), M(c));
  m.position.set(x, y, z); m.castShadow = true;
  return m;
}
const colliders: { x: number; z: number; r: number }[] = [];
function addCollider(x: number, z: number, r: number): void { colliders.push({ x, z, r }); }

function house(x: number, z: number, rot: number, wall: number, roof: number, s = 1): void {
  const g = new THREE.Group();
  g.add(box(9 * s, 5.5 * s, 7.5 * s, wall, 0, 2.75 * s, 0));
  const rf = cone(6.4 * s, 3.6 * s, roof, 0, 7.3 * s, 0, 4);
  rf.rotation.y = Math.PI / 4; rf.scale.z = 0.82; g.add(rf);
  g.add(box(1.7 * s, 3 * s, 0.25, 0x5b3a22, 0, 1.5 * s, 3.85 * s));           // door
  const winM = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  for (const wx of [-2.6, 2.6]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.3 * s, 1.3 * s), winM);
    w.position.set(wx * s, 3.2 * s, 3.78 * s); g.add(w);
  }
  g.add(box(1 * s, 2.6 * s, 1 * s, 0x9a8f80, 2.8 * s, 7.6 * s, -1 * s));      // chimney
  onGround(g, x, z, -0.2); g.rotation.y = rot;
  scene.add(g); addCollider(x, z, 5.6 * s);
}
// village of Bramblewick + market stalls
const roofCols = [0xb5502f, 0x8a4b6e, 0x3f6d8e, 0xc07a2e, 0x6e8a3f];
for (let i = 0; i < 14; i++) {
  const a = (i / 14) * Math.PI * 2 + rr(-0.1, 0.1);
  const rad = rr(20, 44);
  house(PLACES.village.x + Math.cos(a) * rad, PLACES.village.y + Math.sin(a) * rad,
    -a + Math.PI / 2 + rr(-0.4, 0.4), [0xf2e3c2, 0xe8d3ae, 0xf7ecd4, 0xe2cfae][i % 4], roofCols[i % 5], rr(0.85, 1.25));
}
house(-52, 168, 0.6, 0xf2e3c2, 0x3f6d8e, 1.1); house(-70, 196, -0.4, 0xe8d3ae, 0xb5502f, 1);
house(58, 138, 2.4, 0xf7ecd4, 0xc07a2e, 0.95);
for (let i = 0; i < 6; i++) { // market stalls with striped awnings
  const x = PLACES.market.x + (i % 3) * 9 - 9, z = PLACES.market.y + Math.floor(i / 3) * 10 - 5;
  const g = new THREE.Group();
  g.add(box(4.6, 1.1, 2.6, 0x8a6238, 0, 1.1, 0));
  for (const px of [-2.1, 2.1]) for (const pz of [-1.1, 1.1]) g.add(cyl(0.09, 0.09, 3.1, 0x6b4a2a, px, 1.55, pz, 6));
  const awn = box(5.2, 0.16, 3.4, roofCols[i % 5], 0, 3.25, 0); awn.rotation.x = 0.16; g.add(awn);
  for (let j = 0; j < 5; j++) g.add(box(0.62, 0.62, 0.62, [0xe74c3c, 0xf39c12, 0x27ae60, 0x9b59b6][j % 4], -1.7 + j * 0.85, 1.95, rr(-0.7, 0.7)));
  onGround(g, x, z); g.rotation.y = rr(-0.3, 0.3);
  scene.add(g); addCollider(x, z, 2.8);
}
// village well + lamp posts
{
  const g = new THREE.Group();
  g.add(cyl(1.7, 1.9, 1.2, 0x9a8f80, 0, 0.6, 0, 10));
  g.add(cyl(0.12, 0.12, 3.4, 0x6b4a2a, -1.5, 1.7, 0, 6)); g.add(cyl(0.12, 0.12, 3.4, 0x6b4a2a, 1.5, 1.7, 0, 6));
  const rf = cone(2.6, 1.5, 0xb5502f, 0, 4, 0, 4); rf.rotation.y = Math.PI / 4; g.add(rf);
  onGround(g, PLACES.village.x, PLACES.village.y); scene.add(g);
  addCollider(PLACES.village.x, PLACES.village.y, 2.2);
}
const lampLights: THREE.PointLight[] = [];
function lamp(x: number, z: number): void {
  const g = new THREE.Group();
  g.add(cyl(0.1, 0.14, 3.6, 0x3a3f4a, 0, 1.8, 0, 6));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd98a }));
  bulb.position.y = 3.8; g.add(bulb);
  const li = new THREE.PointLight(0xffc978, 0, 26); li.position.y = 3.8; g.add(li);
  lampLights.push(li);
  onGround(g, x, z); scene.add(g);
}
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  lamp(PLACES.village.x + Math.cos(a) * 15, PLACES.village.y + Math.sin(a) * 15);
}
lamp(PLACES.harbor.x, PLACES.harbor.y); lamp(PLACES.windmill.x + 8, PLACES.windmill.y + 4);

// lighthouse (striped, rotating beam)
let lighthouseBeam: THREE.Group;
{
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) g.add(cyl(3.4 - i * 0.28, 3.7 - i * 0.28, 4.4, i % 2 ? 0xf5f0e6 : 0xc0392b, 0, 2.2 + i * 4.4, 0, 14));
  g.add(cyl(2.5, 2.5, 1, 0x3a3f4a, 0, 26.9, 0, 14));
  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.6, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
  lampRoom.position.y = 28.6; g.add(lampRoom);
  g.add(cone(2.4, 2.2, 0x3a3f4a, 0, 31, 0, 12));
  lighthouseBeam = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.ConeGeometry(7, 70, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  beam.rotation.z = Math.PI / 2 - 0.06; beam.position.x = 35;
  lighthouseBeam.add(beam); lighthouseBeam.position.y = 28.6;
  g.add(lighthouseBeam);
  onGround(g, PLACES.lighthouse.x, PLACES.lighthouse.y, -0.3);
  scene.add(g); addCollider(PLACES.lighthouse.x, PLACES.lighthouse.y, 4.4);
}
// windmill (turning sails)
let windmillSails: THREE.Group;
{
  const g = new THREE.Group();
  g.add(cyl(3.2, 4.6, 15, 0xf2e3c2, 0, 7.5, 0, 12));
  g.add(cone(4.1, 4.4, 0x8a4b6e, 0, 17.1, 0, 12));
  g.add(box(1.8, 3.2, 0.3, 0x5b3a22, 0, 1.6, 4.35));
  windmillSails = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.add(box(0.35, 11, 0.2, 0x8a6238, 0, 5.5, 0));
    arm.add(box(2.3, 8.6, 0.08, 0xf7ecd4, 1.25, 6.2, 0.12));
    arm.rotation.z = (i / 4) * Math.PI * 2;
    windmillSails.add(arm);
  }
  windmillSails.position.set(0, 15.4, 4.1);
  g.add(windmillSails);
  onGround(g, PLACES.windmill.x, PLACES.windmill.y, -0.3); g.rotation.y = 0.5;
  scene.add(g); addCollider(PLACES.windmill.x, PLACES.windmill.y, 5.2);
}
// castle ruins on the NW hill
{
  const g = new THREE.Group(); const stone = 0xa39a8a, dark = 0x8a8172;
  g.add(cyl(6, 7, 24, stone, 0, 12, 0, 14));
  g.add(cyl(6.6, 6.6, 2, dark, 0, 24.6, 0, 14));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.add(box(1.7, 2.6, 1, stone, Math.cos(a) * 6.1, 26.8, Math.sin(a) * 6.1));
  }
  const broken = cyl(4.2, 5, 13, dark, 17, 6.5, 9, 12); g.add(broken);
  g.add(box(20, 8, 2.4, stone, 8.5, 4, -6)); g.add(box(2.4, 6.5, 18, dark, -9, 3.25, 4));
  const flag = box(4.6, 2.4, 0.1, 0x7d3c98, 2.4, 29.6, 0); g.add(flag);
  g.add(cyl(0.09, 0.09, 6, 0x3a3f4a, 0, 28.4, 0, 6));
  onGround(g, PLACES.castle.x, PLACES.castle.y, -0.4);
  scene.add(g);
  addCollider(PLACES.castle.x, PLACES.castle.y, 7.6);
  addCollider(PLACES.castle.x + 17, PLACES.castle.y + 9, 5.4);
}
// Sunspire: the great crystal tower (goal landmark)
let spireCrystal: THREE.Mesh;
{
  const g = new THREE.Group();
  g.add(cyl(7, 10, 8, 0x9a8f80, 0, 4, 0, 8));
  g.add(cyl(3.4, 5.6, 26, 0xe8dcc0, 0, 20, 0, 8));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pillar = cyl(0.55, 1.15, 17, 0xcbb98f, Math.cos(a) * 6.4, 14, Math.sin(a) * 6.4, 8);
    g.add(pillar);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(1.15),
      new THREE.MeshPhongMaterial({ color: 0xffe9a8, emissive: 0x6b5320 }));
    orb.position.set(Math.cos(a) * 6.4, 23.4, Math.sin(a) * 6.4);
    g.add(orb);
  }
  spireCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(4.6),
    new THREE.MeshPhongMaterial({ color: 0xffd75e, emissive: 0x8a6d1f, shininess: 90, transparent: true, opacity: 0.94 }));
  spireCrystal.position.y = 39; spireCrystal.castShadow = true;
  g.add(spireCrystal);
  onGround(g, PLACES.spire.x, PLACES.spire.y, -0.4);
  scene.add(g); addCollider(PLACES.spire.x, PLACES.spire.y, 10.5);
}

// harbor: pier, boats, crates
{
  const g = new THREE.Group();
  const pier = box(5, 0.7, 34, 0x8a6238, 0, 1.1, 12); g.add(pier);
  for (let i = 0; i < 7; i++) for (const px of [-2.2, 2.2]) g.add(cyl(0.28, 0.28, 3.4, 0x6b4a2a, px, -0.4, i * 5.2 - 3, 7));
  for (const [bx, bz, col] of [[-8, 22, 0xc0392b], [8.5, 16, 0x3f6d8e], [-7.5, 6, 0x27ae60]] as [number, number, number][]) {
    const boat = new THREE.Group();
    boat.add(box(3, 1.3, 8.5, col, 0, 0.4, 0));
    boat.add(cone(1.5, 3.2, col, 0, 0.4, 5.6, 4));
    boat.children[1].rotation.x = Math.PI / 2; boat.children[1].scale.y = 0.5;
    boat.add(cyl(0.1, 0.1, 6.4, 0x6b4a2a, 0, 3.6, 0.4, 6));
    const sail = box(0.08, 4.6, 3.4, 0xf7ecd4, 0, 3.9, 2); boat.add(sail);
    boat.position.set(bx, 0.1, bz); boat.rotation.y = rr(-0.4, 0.4);
    g.add(boat);
  }
  for (let i = 0; i < 8; i++) g.add(box(1.5, 1.5, 1.5, 0xa97c50, rr(-7, 7), 0.75 + (i > 5 ? 1.5 : 0), rr(-6, 2)));
  onGround(g, PLACES.harbor.x, PLACES.harbor.y, 0.4); g.rotation.y = 2.75;
  scene.add(g);
}
// forest, rocks, flowers, grass tufts (instanced for performance)
function scatter(count: number, ok: (x: number, z: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const a = rnd() * Math.PI * 2, rad = Math.sqrt(rnd()) * (WORLD_R - 14);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (groundH(x, z) < 1.1) continue;
    let nearPlace = false;
    for (const p of Object.values(PLACES)) if (Math.hypot(x - p.x, z - p.y) < 17) nearPlace = true;
    if (nearPlace || !ok(x, z)) continue;
    out.push([x, z]);
  }
  return out;
}
{
  const pineSpots = scatter(210, (x, z) => x > 60 || rnd() < 0.35);   // dense pinewood east
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.5, 3.4, 7), M(0x6b4a2a), pineSpots.length);
  const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(2.5, 7.5, 8), M(0x2e6b3e), pineSpots.length);
  const crown2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 5, 8), M(0x3a7d4c), pineSpots.length);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  pineSpots.forEach(([x, z], i) => {
    const s = rr(0.8, 1.55), y = groundH(x, z);
    q.setFromAxisAngle(pv.set(0, 1, 0), rnd() * 6.28);
    mtx.compose(new THREE.Vector3(x, y + 1.7 * s, z), q, sc.set(s, s, s)); trunk.setMatrixAt(i, mtx);
    mtx.compose(new THREE.Vector3(x, y + (3.4 + 3.4) * s, z), q, sc.set(s, s, s)); crown.setMatrixAt(i, mtx);
    mtx.compose(new THREE.Vector3(x, y + (3.4 + 6.4) * s, z), q, sc.set(s, s, s)); crown2.setMatrixAt(i, mtx);
    if (s > 1.05) addCollider(x, z, 0.9);
  });
  trunk.castShadow = crown.castShadow = crown2.castShadow = true;
  scene.add(trunk, crown, crown2);
  const oakSpots = scatter(120, (x) => x < 70);
  const oTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.62, 4, 7), M(0x7a5636), oakSpots.length);
  const oCrown = new THREE.InstancedMesh(new THREE.SphereGeometry(3.1, 10, 8), M(0x4e9a44), oakSpots.length);
  oakSpots.forEach(([x, z], i) => {
    const s = rr(0.8, 1.4), y = groundH(x, z);
    q.setFromAxisAngle(pv.set(0, 1, 0), rnd() * 6.28);
    mtx.compose(new THREE.Vector3(x, y + 2 * s, z), q, sc.set(s, s, s)); oTrunk.setMatrixAt(i, mtx);
    mtx.compose(new THREE.Vector3(x, y + 6.1 * s, z), q, sc.set(s, s * 0.86, s)); oCrown.setMatrixAt(i, mtx);
    if (s > 1.1) addCollider(x, z, 1);
  });
  oTrunk.castShadow = oCrown.castShadow = true;
  scene.add(oTrunk, oCrown);
  const rockSpots = scatter(150, () => true);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.4), M(0x8a8578), rockSpots.length);
  rockSpots.forEach(([x, z], i) => {
    const s = rr(0.4, 2.1);
    q.setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3));
    mtx.compose(new THREE.Vector3(x, groundH(x, z) + 0.3 * s, z), q, sc.set(s, s * 0.75, s));
    rocks.setMatrixAt(i, mtx);
    if (s > 1.5) addCollider(x, z, 1.7 * s);
  });
  rocks.castShadow = true; scene.add(rocks);
  const flowerSpots = scatter(420, () => true);
  const flowers = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.3),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), flowerSpots.length);
  const fCols = [0xff6b9d, 0xffd75e, 0xbb8fce, 0xff8c42, 0xffffff].map((c) => new THREE.Color(c));
  flowerSpots.forEach(([x, z], i) => {
    mtx.compose(new THREE.Vector3(x, groundH(x, z) + 0.42, z), q.identity(), sc.set(1, 1.5, 1));
    flowers.setMatrixAt(i, mtx);
    flowers.setColorAt(i, fCols[i % fCols.length]);
  });
  scene.add(flowers);
}
// fireflies / drifting pollen particles
const P_COUNT = 340;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(P_COUNT * 3);
for (let i = 0; i < P_COUNT; i++) {
  pPos[i * 3] = rr(-220, 220); pPos[i * 3 + 1] = rr(1, 16); pPos[i * 3 + 2] = rr(-220, 220);
}
pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
  color: 0xffe9a8, size: 0.55, transparent: true, opacity: 0.75, depthWrite: false }));
scene.add(particles);

// ---------------------------------------------------------------- characters
function person(skin: number, tunic: number, hair: number, hat = -1): THREE.Group {
  const g = new THREE.Group();
  const legL = box(0.42, 1.5, 0.46, 0x4a3b2c, -0.3, 0.75, 0);
  const legR = box(0.42, 1.5, 0.46, 0x4a3b2c, 0.3, 0.75, 0);
  const body = box(1.15, 1.5, 0.68, tunic, 0, 2.25, 0);
  const belt = box(1.2, 0.3, 0.72, 0x5b3a22, 0, 1.62, 0);
  const armL = box(0.36, 1.35, 0.4, tunic, -0.78, 2.3, 0);
  const armR = box(0.36, 1.35, 0.4, tunic, 0.78, 2.3, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), M(skin));
  head.position.y = 3.55; head.castShadow = true;
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, 0, 1.5), M(hair));
  hairM.position.y = 3.66; hairM.castShadow = true;
  g.add(legL, legR, body, belt, armL, armR, head, hairM);
  if (hat >= 0) g.add(cone(0.95, 1.15, hat, 0, 4.35, 0, 12));
  g.userData = { legL, legR, armL, armR, body };
  return g;
}
function animateWalk(g: THREE.Group, phase: number, amt: number): void {
  const u = g.userData as Record<string, THREE.Mesh>;
  const s = Math.sin(phase) * 0.75 * amt;
  u.legL.rotation.x = s; u.legR.rotation.x = -s;
  u.armL.rotation.x = -s * 0.8; u.armR.rotation.x = s * 0.8;
  u.legL.position.y = 0.75; u.legR.position.y = 0.75;
}

// player Wren: green cloak, sword & shield
const player = person(0xf0c8a0, 0x2e7d5b, 0x6b3a1f);
{
  const cloak = cone(0.95, 2.6, 0x1f5c40, 0, 2.1, -0.42, 10); cloak.scale.z = 0.55; player.add(cloak);
  const sword = new THREE.Group();
  sword.add(box(0.09, 1.9, 0.2, 0xd8dee8, 0, 1.25, 0));
  sword.add(box(0.55, 0.12, 0.3, 0xc9a227, 0, 0.32, 0));
  sword.add(cyl(0.07, 0.07, 0.5, 0x5b3a22, 0, 0.05, 0, 6));
  sword.position.set(0.78, 1.7, 0.25); sword.rotation.x = 0.5;
  sword.name = "sword"; player.add(sword);
  const shield = cyl(0.72, 0.72, 0.14, 0x8a4b2f, -0.95, 2.3, 0.15, 16);
  shield.rotation.z = Math.PI / 2; player.add(shield);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), M(0xc9a227));
  boss.position.set(-1.05, 2.3, 0.15); player.add(boss);
}
scene.add(player);

// NPC villagers with names & dialogue
interface Npc { g: THREE.Group; name: string; lines: string[]; x: number; z: number; phase: number }
const npcs: Npc[] = [];
function npc(name: string, x: number, z: number, tunic: number, hat: number, lines: string[]): void {
  const g = person(0xe8b890, tunic, 0x3a2a1a, hat);
  onGround(g, x, z); g.rotation.y = rr(0, 6.28);
  scene.add(g);
  npcs.push({ g, name, lines, x, z, phase: rr(0, 6) });
}
npc("ELDER MIRA", 4, 22, 0x7d3c98, 0x5b2c6f, [
  "Wren! Thank the vale you came. Last night the Sunspire went dark, and its twelve sun-crystals scattered across the island.",
  "Without their light the wolves grow bold and the harbor lamps gutter. Gather the crystals — the golden beacon in the sky marks your road.",
  "Start with the three near Bramblewick, then follow the roads. And take the hover-cart by the well — the island is wide, and your legs are not.",
]);
npc("BAKER TOMAS", -9, 38, 0xe8e0cc, -1, [
  "Fresh honey-loaves, still warm! …Though with the spire dark, who knows if the wheat will ripen.",
  "I saw a crystal glitter by the windmill sails this morning. Mind you don't fall off the hill, eh?",
]);
npc("FISHERWOMAN INES", -58, 178, 0x3f6d8e, 0xe8c574, [
  "The tide brought strange light to the harbor last night — a crystal, sure as salt, lodged by my boats.",
  "And the lighthouse keeper swears another fell near his rocks. Sailors' luck to you, Wren.",
]);
npc("SMITH BRAM", 16, 44, 0x6e4a2f, -1, [
  "Your blade's keen, I saw to that. Wolves den in the eastern pinewood now — three packs at least.",
  "Swing with F or a click. Clear the packs and the road to the Sunspire is yours.",
]);
npc("HERBALIST SAGE", 132, 58, 0x4e7d3a, 0x2e6b3e, [
  "Shh — the pinewood listens. Crystals hum here among the roots; follow the chime of light.",
  "Chew a mint leaf if a wolf nips you. Or simply run. Running is also herbalism.",
]);
npc("KEEPER ALDO", -172, 108, 0xc0392b, 0x3a3f4a, [
  "Forty years I've kept this light, and never seen the spire dark. My beam still turns, Wren — let it guide you home.",
  "A crystal fell on the rocks below. Take it, and mind the gulls. They've opinions.",
]);

// wolves: three packs guarding the pinewood & castle road
interface Wolf { g: THREE.Group; hp: number; x: number; z: number; hx: number; hz: number; phase: number; atkCd: number; dead: boolean; respawn: number }
const wolves: Wolf[] = [];
function wolf(x: number, z: number): void {
  const g = new THREE.Group(); const fur = 0x5a5f6e, dark = 0x3f434f;
  const body = box(0.85, 0.95, 2.1, fur, 0, 1.15, 0); g.add(body);
  g.add(box(0.7, 0.7, 0.85, fur, 0, 1.55, 1.35));
  g.add(box(0.4, 0.38, 0.7, dark, 0, 1.38, 1.95));
  g.add(cone(0.18, 0.45, dark, -0.24, 2.05, 1.2, 5)); g.add(cone(0.18, 0.45, dark, 0.24, 2.05, 1.2, 5));
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xffcf4d });
  for (const ex of [-0.2, 0.2]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeM);
    eye.position.set(ex, 1.68, 1.76); g.add(eye);
  }
  const tail = box(0.3, 0.3, 1.1, dark, 0, 1.35, -1.45); tail.rotation.x = -0.6; g.add(tail);
  const legs: THREE.Mesh[] = [];
  for (const [lx, lz] of [[-0.3, 0.8], [0.3, 0.8], [-0.3, -0.8], [0.3, -0.8]] as [number, number][]) {
    const leg = box(0.3, 1.05, 0.34, dark, lx, 0.52, lz); legs.push(leg); g.add(leg);
  }
  g.userData.legs = legs;
  onGround(g, x, z); scene.add(g);
  wolves.push({ g, hp: 3, x, z, hx: x, hz: z, phase: rr(0, 6), atkCd: 0, dead: false, respawn: 0 });
}
for (let i = 0; i < 4; i++) wolf(PLACES.pinewood.x + rr(-26, 26), PLACES.pinewood.y + rr(-26, 26));
for (let i = 0; i < 3; i++) wolf(-96 + rr(-16, 16), -28 + rr(-16, 16));
for (let i = 0; i < 3; i++) wolf(86 + rr(-18, 18), -78 + rr(-18, 18));

// sun-crystals: 12 scattered relics, each with a light pillar
interface Crystal { g: THREE.Group; x: number; z: number; taken: boolean; hint: string }
const crystals: Crystal[] = [];
const CRYSTAL_SPOTS: [number, number, string][] = [
  [14, 52, "south of Bramblewick"], [-24, 8, "west fields"], [34, 34, "market east lane"],
  [46, 142, "windmill hill"], [-56, 172, "harbor boats"], [-178, 132, "lighthouse rocks"],
  [-138, -44, "castle ruins"], [146, 30, "deep pinewood"], [168, 66, "pinewood east"],
  [92, -62, "spire road"], [128, -104, "spire slopes"], [-96, -96, "northwest wilds"],
];
for (const [x, z, hint] of CRYSTAL_SPOTS) {
  const g = new THREE.Group();
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.05),
    new THREE.MeshPhongMaterial({ color: 0xffd75e, emissive: 0xa87e14, shininess: 110 }));
  gem.position.y = 2.1; gem.castShadow = true; g.add(gem);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.15, 34, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
  pillar.position.y = 17; g.add(pillar);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.12, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd75e }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.35; g.add(ring);
  const li = new THREE.PointLight(0xffd75e, 14, 22); li.position.y = 2.4; g.add(li);
  onGround(g, x, z); scene.add(g);
  crystals.push({ g, x, z, taken: false, hint });
}
// quest beacon: tall golden shaft over the current objective
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.6, 130, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
beacon.position.y = 65; scene.add(beacon);

// hover-cart: rideable vehicle parked by the village well
const cart = new THREE.Group();
{
  cart.add(box(2.5, 0.55, 4.4, 0x8a4b2f, 0, 0.95, 0));
  cart.add(box(2.3, 0.9, 0.35, 0xa97c50, 0, 1.55, -2.05));
  cart.add(box(2.3, 0.5, 1.1, 0x7d3c98, 0, 1.45, -0.9));            // seat
  cart.add(box(0.24, 1.15, 0.24, 0x5b3a22, 0, 1.75, 1.55));         // steering post
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.11, 8, 20), M(0xc9a227));
  wheel.position.set(0, 2.35, 1.5); wheel.rotation.x = 0.9; wheel.castShadow = true; cart.add(wheel);
  const crystalCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.62),
    new THREE.MeshPhongMaterial({ color: 0x7fd8ef, emissive: 0x1f6f8e }));
  crystalCore.position.set(0, 1.7, 2.15); crystalCore.name = "core"; cart.add(crystalCore);
  for (const [px, pz] of [[-1.15, 1.7], [1.15, 1.7], [-1.15, -1.7], [1.15, -1.7]] as [number, number][]) {
    const pad = cyl(0.52, 0.68, 0.3, 0x3a3f4a, px, 0.42, pz, 10); cart.add(pad);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12),
      new THREE.MeshBasicMaterial({ color: 0x7fd8ef, transparent: true, opacity: 0.55, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.set(px, 0.16, pz); cart.add(glow);
  }
  const lantern = new THREE.PointLight(0x9fd8ef, 10, 20); lantern.position.set(0, 2.4, 2.2); cart.add(lantern);
}
const cartState = { x: 7, z: 16, heading: 2.6, speed: 0, riding: false };
onGround(cart, cartState.x, cartState.z, 0.55); cart.rotation.y = cartState.heading;
scene.add(cart);

// sheep & chickens for village life
interface Critter { g: THREE.Group; x: number; z: number; heading: number; phase: number; kind: string }
const critters: Critter[] = [];
function sheep(x: number, z: number): void {
  const g = new THREE.Group();
  const wool = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 10), M(0xf5f0e6));
  wool.position.y = 1.25; wool.scale.set(1, 0.85, 1.3); wool.castShadow = true; g.add(wool);
  g.add(box(0.55, 0.6, 0.8, 0x4a3b2c, 0, 1.35, 1.45));
  for (const [lx, lz] of [[-0.45, 0.7], [0.45, 0.7], [-0.45, -0.7], [0.45, -0.7]] as [number, number][])
    g.add(box(0.24, 0.95, 0.24, 0x4a3b2c, lx, 0.47, lz));
  onGround(g, x, z); scene.add(g);
  critters.push({ g, x, z, heading: rr(0, 6.28), phase: rr(0, 6), kind: "sheep" });
}
function chicken(x: number, z: number): void {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), M(0xffffff));
  body.position.y = 0.55; body.castShadow = true; g.add(body);
  g.add(cone(0.14, 0.34, 0xf39c12, 0, 0.82, 0.48, 6)).children;
  g.children[g.children.length - 1].rotation.x = Math.PI / 2;
  g.add(box(0.16, 0.3, 0.3, 0xc0392b, 0, 1.02, 0.3));
  onGround(g, x, z); scene.add(g);
  critters.push({ g, x, z, heading: rr(0, 6.28), phase: rr(0, 6), kind: "chicken" });
}
for (let i = 0; i < 9; i++) sheep(rr(-70, -30), rr(70, 110));
for (let i = 0; i < 7; i++) chicken(PLACES.village.x + rr(-16, 16), PLACES.village.y + rr(-14, 18));

// ---------------------------------------------------------------- game state
interface Save { crystals: number[]; gold: number; xp: number; quest: number; wolvesDown: number }
const state = {
  started: false, paused: false, won: false,
  x: 0, z: 14, y: 0, vy: 0, heading: Math.PI, walkPhase: 0,
  hp: 100, stamina: 100, gold: 0, xp: 0, level: 1,
  questIdx: 0, wolvesDown: 0, timeOfDay: 0.34, // 0=dawn .5=noon 1=dusk-ish cycle
  swingT: 0, hurtT: 0,
};
interface Quest { title: string; text: string; target: () => [number, number] | null; done: () => boolean; reward: number }
const nearestCrystal = (): [number, number] | null => {
  let best: Crystal | null = null, bd = 1e9;
  for (const c of crystals) {
    if (c.taken) continue;
    const d = Math.hypot(c.x - state.x, c.z - state.z);
    if (d < bd) { bd = d; best = c; }
  }
  return best ? [best.x, best.z] : null;
};
const crystalCount = (): number => crystals.filter((c) => c.taken).length;
const QUESTS: Quest[] = [
  { title: "Speak with Elder Mira", text: "The Sunspire has gone dark. Elder Mira waits by the village well in Bramblewick — hear her plea.",
    target: () => [4, 22], done: () => talkedTo.has("ELDER MIRA"), reward: 10 },
  { title: "First light: 3 crystals", text: "Gather 3 sun-crystals near Bramblewick. Follow the golden beacon; press E at a crystal to take it. The hover-cart by the well is yours to ride (E).",
    target: nearestCrystal, done: () => crystalCount() >= 3, reward: 25 },
  { title: "The wide vale: 7 crystals", text: "Crystals fell at the windmill, the harbor, the lighthouse and the castle ruins. Cross the island — roads and beacon will guide you.",
    target: nearestCrystal, done: () => crystalCount() >= 7, reward: 40 },
  { title: "Wolf packs of the pinewood", text: "Defeat 5 wolves so the eastern road is safe. Swing your sword with F or a mouse click; sprint with Shift to dodge.",
    target: () => [PLACES.pinewood.x, PLACES.pinewood.y], done: () => state.wolvesDown >= 5, reward: 50 },
  { title: "All twelve suns", text: "Recover every last sun-crystal — pinewood, spire road and the northwest wilds still hide their light.",
    target: nearestCrystal, done: () => crystalCount() >= 12, reward: 60 },
  { title: "Relight the Sunspire", text: "Carry the twelve crystals to the Sunspire in the northeast and press E at its base. Bring back the dawn, Wren.",
    target: () => [PLACES.spire.x, PLACES.spire.y], done: () => state.won, reward: 150 },
];
const talkedTo = new Set<string>();

function save(): void {
  try {
    const s: Save = { crystals: crystals.map((c, i) => (c.taken ? i : -1)).filter((i) => i >= 0),
      gold: state.gold, xp: state.xp, quest: state.questIdx, wolvesDown: state.wolvesDown };
    localStorage.setItem("aurelia-vale-save", JSON.stringify(s));
  } catch { /* storage unavailable: play on without saving */ }
}
function load(): void {
  try {
    const raw = localStorage.getItem("aurelia-vale-save");
    if (!raw) return;
    const s = JSON.parse(raw) as Save;
    for (const i of s.crystals) if (crystals[i]) { crystals[i].taken = true; crystals[i].g.visible = false; }
    state.gold = s.gold || 0; state.xp = s.xp || 0;
    state.questIdx = clamp(s.quest || 0, 0, QUESTS.length - 1);
    state.wolvesDown = s.wolvesDown || 0;
    if (state.questIdx > 0) talkedTo.add("ELDER MIRA");
  } catch { /* corrupted save: start fresh */ }
}

// ---------------------------------------------------------------- UI
let toastTimer = 0;
function toast(msg: string, secs = 3.4): void {
  const t = $("toast"); t.innerHTML = msg; t.style.opacity = "1";
  toastTimer = secs;
}
function gainXp(n: number): void {
  state.xp += n;
  const need = state.level * 100;
  if (state.xp >= need) {
    state.xp -= need; state.level++;
    state.hp = 100; state.stamina = 100;
    toast(`✦ <b>Level ${state.level}!</b> The vale's light grows in you. Health restored.`, 4.5);
  }
}
function refreshHud(): void {
  ($("hpFill") as HTMLElement).style.width = `${clamp(state.hp, 0, 100)}%`;
  ($("stFill") as HTMLElement).style.width = `${clamp(state.stamina, 0, 100)}%`;
  ($("xpFill") as HTMLElement).style.width = `${clamp((state.xp / (state.level * 100)) * 100, 0, 100)}%`;
  $("crystals").textContent = String(crystalCount());
  $("gold").textContent = String(state.gold);
  $("lvl").textContent = `Lv ${state.level}`;
  const q = QUESTS[state.questIdx];
  $("questTitle").textContent = state.won ? "☀ The vale shines again" : q.title;
  $("questText").textContent = state.won
    ? "You relit the Sunspire. Free-roam the vale, finish the wolf packs, or press R to begin a new journey."
    : q.text;
}
const mapCtx = ($("minimap") as HTMLCanvasElement).getContext("2d") as CanvasRenderingContext2D;
let bigMap = false;
function drawMap(): void {
  const c = mapCtx, S = 176, scale = S / (WORLD_R * 2.25);
  const px = (x: number): number => S / 2 + x * scale;
  const pz = (z: number): number => S / 2 + z * scale;
  c.clearRect(0, 0, S, S);
  c.fillStyle = "#1f6f9f"; c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, 6.29); c.fill();
  c.fillStyle = "#5da24e"; c.beginPath(); c.arc(S / 2, S / 2, WORLD_R * scale, 0, 6.29); c.fill();
  c.fillStyle = "#2e6b3e"; c.beginPath(); c.arc(px(150), pz(40), 34 * scale, 0, 6.29); c.fill();
  c.strokeStyle = "rgba(185,154,104,.9)"; c.lineWidth = 2;
  const route: [THREE.Vector2, THREE.Vector2][] = [
    [PLACES.village, PLACES.lighthouse], [PLACES.village, PLACES.windmill],
    [PLACES.village, PLACES.castle], [PLACES.village, PLACES.pinewood],
    [PLACES.pinewood, PLACES.spire], [PLACES.village, PLACES.harbor]];
  for (const [a, b] of route) { c.beginPath(); c.moveTo(px(a.x), pz(a.y)); c.lineTo(px(b.x), pz(b.y)); c.stroke(); }
  const marks: [THREE.Vector2, string][] = [
    [PLACES.village, "⌂"], [PLACES.lighthouse, "♜"], [PLACES.windmill, "✿"],
    [PLACES.castle, "♞"], [PLACES.spire, "☀"], [PLACES.harbor, "⚓"]];
  c.font = "13px Georgia"; c.textAlign = "center";
  for (const [p, icon] of marks) { c.fillStyle = "#fff8e6"; c.fillText(icon, px(p.x), pz(p.y) + 4); }
  c.fillStyle = "#ffd75e";
  for (const cr of crystals) if (!cr.taken) { c.beginPath(); c.arc(px(cr.x), pz(cr.z), 2.6, 0, 6.29); c.fill(); }
  const q = QUESTS[state.questIdx];
  const tgt = state.won ? null : q.target();
  if (tgt) {
    c.strokeStyle = "#ffc93c"; c.lineWidth = 2;
    c.beginPath(); c.arc(px(tgt[0]), pz(tgt[1]), 6 + Math.sin(performance.now() / 240) * 2, 0, 6.29); c.stroke();
  }
  // player arrow
  c.save(); c.translate(px(state.x), pz(state.z)); c.rotate(Math.atan2(Math.sin(state.heading), -Math.cos(state.heading)) + Math.PI);
  c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(0, -7); c.lineTo(4.6, 5); c.lineTo(-4.6, 5); c.closePath(); c.fill();
  c.restore();
  c.fillStyle = "#f5ecd7"; c.font = "bold 12px Georgia"; c.fillText("N", S / 2, 13);
}

// ---------------------------------------------------------------- input
const keys = new Set<string>();
let camYaw = Math.PI, camPitch = 0.34, dragging = false, lastMX = 0, lastMY = 0;
window.addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.code === "KeyE") interact();
  if (e.code === "KeyF") swing();
  if (e.code === "KeyM") { bigMap = !bigMap; toast(bigMap ? "🗺 The vale, whole and bright. (M to close)" : "Map closed."); }
  if (e.code === "KeyP" && state.started) { state.paused = !state.paused; toast(state.paused ? "❚❚ Paused — press P to resume." : "▶ Resumed."); }
  if (e.code === "KeyR" && state.started) restart();
  if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
renderer.domElement.addEventListener("mousedown", (e) => { dragging = true; lastMX = e.clientX; lastMY = e.clientY; });
window.addEventListener("mouseup", () => { dragging = false; });
window.addEventListener("mousemove", (e) => {
  if (!dragging) return;
  camYaw -= (e.clientX - lastMX) * 0.0052;
  camPitch = clamp(camPitch + (e.clientY - lastMY) * 0.004, 0.05, 1.15);
  lastMX = e.clientX; lastMY = e.clientY;
});
renderer.domElement.addEventListener("click", () => { if (state.started && !dialogOpen) swing(); });
$("startBtn").addEventListener("click", () => {
  state.started = true;
  $("overlay").style.display = "none";
  toast("☀ Welcome to <b>Aurelia Vale</b>. Elder Mira waits by the well — follow the golden beacon.", 5);
  refreshHud();
});
function restart(): void {
  try { localStorage.removeItem("aurelia-vale-save"); } catch { /* ignore */ }
  location.reload();
}

// ---------------------------------------------------------------- dialogue & interaction
let dialogOpen = false, dialogNpc: Npc | null = null, dialogIdx = 0;
function openDialog(n: Npc): void {
  dialogOpen = true; dialogNpc = n; dialogIdx = 0;
  $("dialog").style.display = "block";
  showLine();
}
function showLine(): void {
  if (!dialogNpc) return;
  $("dlgWho").textContent = dialogNpc.name;
  $("dlgLine").textContent = dialogNpc.lines[dialogIdx];
}
function advanceDialog(): void {
  if (!dialogNpc) return;
  dialogIdx++;
  if (dialogIdx >= dialogNpc.lines.length) {
    talkedTo.add(dialogNpc.name);
    if (dialogNpc.name === "ELDER MIRA" && state.questIdx === 0) completeQuest();
    dialogOpen = false; dialogNpc = null;
    $("dialog").style.display = "none";
  } else showLine();
}
function completeQuest(): void {
  const q = QUESTS[state.questIdx];
  state.gold += q.reward; gainXp(40 + state.questIdx * 15);
  toast(`✦ <b>Quest complete:</b> ${q.title} &nbsp;(+${q.reward} gold)`, 4.5);
  if (state.questIdx < QUESTS.length - 1) state.questIdx++;
  save(); refreshHud();
}
function nearestInteract(): { label: string; act: () => void } | null {
  if (cartState.riding) return { label: "E — step off the hover-cart", act: () => { cartState.riding = false; toast("You step off the cart."); } };
  for (const n of npcs)
    if (Math.hypot(n.x - state.x, n.z - state.z) < 4.6)
      return { label: `E — talk to ${n.name}`, act: () => openDialog(n) };
  for (const c of crystals)
    if (!c.taken && Math.hypot(c.x - state.x, c.z - state.z) < 4.2)
      return { label: "E — take the sun-crystal ◆", act: () => {
        c.taken = true; c.g.visible = false;
        gainXp(35); state.gold += 6;
        toast(`◆ <b>Sun-crystal ${crystalCount()} of 12</b> — found ${c.hint}. (+6 gold)`, 4);
        save(); refreshHud();
      } };
  if (Math.hypot(cartState.x - state.x, cartState.z - state.z) < 4.6)
    return { label: "E — ride the hover-cart", act: () => { cartState.riding = true; toast("🛷 Hover-cart! <b>W/S</b> drive, <b>A/D</b> steer, <b>Space</b> brake, <b>E</b> step off.", 4.5); } };
  if (Math.hypot(PLACES.spire.x - state.x, PLACES.spire.y - state.z) < 13)
    return { label: crystalCount() >= 12 ? "E — relight the Sunspire ☀" : `The Sunspire needs all 12 crystals (you hold ${crystalCount()})`,
      act: () => {
        if (crystalCount() < 12) { toast("The spire hums, waiting. Twelve crystals, Wren — twelve."); return; }
        state.won = true;
        (spireCrystal.material as THREE.MeshPhongMaterial).emissive.set(0xffb52e);
        toast("☀☀☀ <b>THE SUNSPIRE BLAZES AGAIN!</b> Dawn returns to Aurelia Vale. You win, Wren of the Vale!", 9);
        gainXp(200); state.gold += 150; save(); refreshHud();
      } };
  return null;
}
function interact(): void {
  if (!state.started || state.paused) return;
  if (dialogOpen) { advanceDialog(); return; }
  const it = nearestInteract();
  if (it) it.act();
}
function swing(): void {
  if (!state.started || state.paused || cartState.riding || state.swingT > 0) return;
  state.swingT = 0.42;
  for (const w of wolves) {
    if (w.dead) continue;
    const d = Math.hypot(w.x - state.x, w.z - state.z);
    if (d < 4.4) {
      w.hp--;
      w.x += ((w.x - state.x) / (d || 1)) * 2.4;
      w.z += ((w.z - state.z) / (d || 1)) * 2.4;
      if (w.hp <= 0) {
        w.dead = true; w.respawn = 90; w.g.visible = false;
        state.wolvesDown++; state.gold += 9; gainXp(45);
        toast(`🐺 Wolf driven off! (${state.wolvesDown} packs cleared, +9 gold)`, 3.6);
        save(); refreshHud();
      } else toast("⚔ Your blade bites! The wolf snarls…", 1.8);
    }
  }
}

// ---------------------------------------------------------------- main loop
load();
state.y = groundH(state.x, state.z);
refreshHud();
const clockEl = $("clock");
const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
let last = performance.now(), elapsed = 0;

// screenshot / demo staging: ?shot=title|village|cart|pinewood|spire|castle|lighthouse
const shotMode = new URLSearchParams(location.search).get("shot");
if (shotMode && shotMode !== "title") {
  state.started = true;
  $("overlay").style.display = "none";
  const stage: Record<string, [number, number, number, number]> = {
    village: [2, 82, 3.1, 0.34], cart: [18, 30, -2.2, 0.34],
    pinewood: [118, 56, 1.95, 0.34], spire: [92, -98, 2.43, 0.3],
    castle: [-116, -28, -2.35, 0.34], lighthouse: [-152, 92, -0.85, 0.34],
    harbor: [-34, 156, -0.72, 0.34], windmill: [18, 122, 0.68, 0.34],
  };
  const s = stage[shotMode];
  if (s) { state.x = s[0]; state.z = s[1]; camYaw = s[2]; camPitch = s[3]; state.heading = s[2]; }
  if (shotMode === "cart") cartState.riding = true;
  camera.position.set(state.x - Math.sin(camYaw) * 16, groundH(state.x, state.z) + 8.5, state.z - Math.cos(camYaw) * 16);
  camera.lookAt(state.x, state.y + 3.4, state.z);
  talkedTo.add("ELDER MIRA"); state.questIdx = Math.max(state.questIdx, 1);
  refreshHud();
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (state.paused) { renderer.render(scene, camera); return; }
  elapsed += dt;

  // day/night cycle (full cycle ≈ 6 minutes)
  state.timeOfDay = (state.timeOfDay + dt / 360) % 1;
  const sunAng = state.timeOfDay * Math.PI * 2 - Math.PI / 2;
  const dayAmt = clamp(Math.sin(state.timeOfDay * Math.PI * 2) * 1.6 + 0.35, 0, 1);
  const focus = cartState.riding ? cartState : state;
  sun.position.set(focus.x + Math.cos(sunAng) * 260, Math.max(28, Math.sin(state.timeOfDay * Math.PI * 2) * 300 + 60), focus.z + 130);
  sun.target.position.set(focus.x, 0, focus.z);
  sun.intensity = 0.35 + dayAmt * 2.3;
  sun.color.setHSL(0.11, 0.75, 0.62 + dayAmt * 0.18);
  hemi.intensity = 0.32 + dayAmt * 0.6;
  sunBall.position.set(focus.x + Math.cos(sunAng) * 760, Math.sin(state.timeOfDay * Math.PI * 2) * 620 + 40, focus.z - 380);
  (skyMat.uniforms.top.value as THREE.Color).setHSL(0.6, 0.72, 0.1 + dayAmt * 0.42);
  (skyMat.uniforms.bot.value as THREE.Color).setHSL(0.09 + dayAmt * 0.45, 0.75, 0.32 + dayAmt * 0.5);
  scene.fog!.color.copy(skyMat.uniforms.bot.value as THREE.Color);
  for (const li of lampLights) li.intensity = (1 - dayAmt) * 26;
  clockEl.textContent = dayAmt > 0.75 ? "☀ Day" : dayAmt > 0.4 ? "🌤 Afternoon" : dayAmt > 0.12 ? "🌇 Dusk" : "🌙 Night";
  sea.position.y = -0.55 + Math.sin(elapsed * 0.7) * 0.14;
  for (const c of clouds) { c.position.x += dt * 1.6; if (c.position.x > 560) c.position.x = -560; }
  lighthouseBeam.rotation.y += dt * 0.55;
  windmillSails.rotation.z += dt * 0.85;
  spireCrystal.rotation.y += dt * 0.5;
  spireCrystal.position.y = 39 + Math.sin(elapsed * 1.1) * 0.8;
  if (state.won) (spireCrystal.material as THREE.MeshPhongMaterial).emissiveIntensity = 1.6 + Math.sin(elapsed * 3) * 0.5;
  const pArr = pGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P_COUNT; i++) {
    pArr.setY(i, pArr.getY(i) + Math.sin(elapsed * 1.4 + i) * dt * 0.55);
    pArr.setX(i, pArr.getX(i) + Math.cos(elapsed * 0.6 + i * 1.7) * dt * 0.8);
  }
  pArr.needsUpdate = true;
  for (const c of crystals) {
    if (c.taken) continue;
    c.g.children[0].rotation.y += dt * 1.8;
    c.g.children[0].position.y = 2.1 + Math.sin(elapsed * 2 + c.x) * 0.32;
  }

  // ---- movement
  const fwd = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
  const side = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
  const sprinting = (keys.has("ShiftLeft") || keys.has("ShiftRight")) && state.stamina > 2 && fwd > 0;
  if (state.started && !dialogOpen) {
    if (cartState.riding) {
      if (fwd !== 0) cartState.speed += fwd * 26 * dt;
      if (keys.has("Space")) cartState.speed *= Math.pow(0.02, dt);
      cartState.speed *= Math.pow(0.55, dt);
      cartState.speed = clamp(cartState.speed, -11, 30);
      cartState.heading -= side * dt * 1.5 * clamp(Math.abs(cartState.speed) / 9, 0.25, 1) * Math.sign(cartState.speed || 1);
      cartState.x += Math.sin(cartState.heading) * cartState.speed * dt;
      cartState.z += Math.cos(cartState.heading) * cartState.speed * dt;
      const dHome = Math.hypot(cartState.x, cartState.z);
      if (dHome > WORLD_R - 6) { cartState.x *= (WORLD_R - 6) / dHome; cartState.z *= (WORLD_R - 6) / dHome; cartState.speed *= 0.4; }
      state.x = cartState.x; state.z = cartState.z; state.heading = cartState.heading;
      camYaw = lerp(camYaw, cartState.heading + Math.PI, dt * 2.2);
    } else {
      const speed = sprinting ? 13.5 : 7.6;
      if (sprinting) state.stamina = clamp(state.stamina - 26 * dt, 0, 100);
      else state.stamina = clamp(state.stamina + 17 * dt, 0, 100);
      if (fwd !== 0 || side !== 0) {
        const moveAng = Math.atan2(
          Math.sin(camYaw + Math.PI) * fwd + Math.cos(camYaw + Math.PI) * side,
          Math.cos(camYaw + Math.PI) * fwd - Math.sin(camYaw + Math.PI) * side);
        state.heading = moveAng;
        state.x += Math.sin(moveAng) * speed * dt;
        state.z += Math.cos(moveAng) * speed * dt;
        state.walkPhase += dt * (sprinting ? 13 : 9.5);
        animateWalk(player, state.walkPhase, 1);
      } else animateWalk(player, state.walkPhase, 0);
      // jump & gravity
      const gy = groundH(state.x, state.z);
      if (keys.has("Space") && state.y <= gy + 0.05) state.vy = 8.6;
      state.vy -= 24 * dt;
      state.y += state.vy * dt;
      if (state.y < gy) { state.y = gy; state.vy = 0; }
      const dHome = Math.hypot(state.x, state.z);
      if (dHome > WORLD_R - 4) {
        state.x *= (WORLD_R - 4) / dHome; state.z *= (WORLD_R - 4) / dHome;
        toast("🌊 The sea is too wide to swim, Wren. The vale needs you here.", 2.6);
      }
      for (const col of colliders) {
        const dx = state.x - col.x, dz = state.z - col.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < col.r) { state.x = col.x + (dx / d) * col.r; state.z = col.z + (dz / d) * col.r; }
      }
    }
  }
  // cart & player transforms
  const cartY = groundH(cartState.x, cartState.z) + 0.55 + Math.sin(elapsed * 2.6) * 0.09;
  cart.position.set(cartState.x, cartY, cartState.z);
  cart.rotation.y = cartState.heading;
  (cart.getObjectByName("core") as THREE.Mesh).rotation.y += dt * 3;
  if (cartState.riding) {
    player.position.set(cartState.x, cartY + 1.15, cartState.z);
    player.rotation.y = cartState.heading;
    animateWalk(player, 0, 0);
  } else {
    player.position.set(state.x, state.y, state.z);
    player.rotation.y = state.heading;
  }
  // sword swing animation
  const sword = player.getObjectByName("sword") as THREE.Group;
  if (state.swingT > 0) {
    state.swingT -= dt;
    const t = 1 - state.swingT / 0.42;
    sword.rotation.x = 0.5 - Math.sin(t * Math.PI) * 2.1;
    (player.userData.armR as THREE.Mesh).rotation.x = -Math.sin(t * Math.PI) * 1.9;
  } else sword.rotation.x = 0.5;
  if (state.hurtT > 0) state.hurtT -= dt;
  player.visible = !(state.hurtT > 0 && Math.floor(elapsed * 14) % 2 === 0);

  // ---- wolves AI
  for (const w of wolves) {
    if (w.dead) {
      w.respawn -= dt;
      if (w.respawn <= 0 && !state.won) { w.dead = false; w.hp = 3; w.x = w.hx; w.z = w.hz; w.g.visible = true; }
      continue;
    }
    const d = Math.hypot(state.x - w.x, state.z - w.z);
    w.atkCd -= dt;
    let mvx = 0, mvz = 0, spd = 0;
    if (state.started && d < 34 && !cartState.riding) {
      mvx = (state.x - w.x) / (d || 1); mvz = (state.z - w.z) / (d || 1); spd = d > 3.1 ? 6.4 : 0;
      if (d <= 3.4 && w.atkCd <= 0 && state.hurtT <= 0) {
        w.atkCd = 1.25; state.hurtT = 0.9; state.hp -= 9;
        toast("🐺 A wolf bites! <b>-9 health</b> — fight (F) or sprint away (Shift).", 2.6);
        if (state.hp <= 0) {
          state.hp = 60; state.x = 0; state.z = 14; state.gold = Math.max(0, state.gold - 15);
          toast("🌅 You wake by the village well, bruised but alive. (-15 gold) The vale still needs you.", 5);
        }
        refreshHud();
      }
    } else {
      w.phase += dt * 0.5;
      const tx = w.hx + Math.sin(w.phase) * 11, tz = w.hz + Math.cos(w.phase * 0.8) * 11;
      const dd = Math.hypot(tx - w.x, tz - w.z) || 1;
      mvx = (tx - w.x) / dd; mvz = (tz - w.z) / dd; spd = 2.1;
    }
    w.x += mvx * spd * dt; w.z += mvz * spd * dt;
    w.g.position.set(w.x, groundH(w.x, w.z), w.z);
    if (spd > 0) w.g.rotation.y = Math.atan2(mvx, mvz);
    const legs = w.g.userData.legs as THREE.Mesh[];
    legs.forEach((leg, i) => { leg.rotation.x = Math.sin(elapsed * (spd > 4 ? 13 : 7) + (i % 2) * Math.PI) * 0.55 * clamp(spd / 4, 0, 1); });
  }
  // ---- NPC & critter idle life
  for (const n of npcs) {
    n.phase += dt;
    n.g.position.y = groundH(n.x, n.z) + Math.abs(Math.sin(n.phase * 1.6)) * 0.06;
    n.g.rotation.y += Math.sin(n.phase * 0.35) * dt * 0.24;
    const d = Math.hypot(state.x - n.x, state.z - n.z);
    if (d < 9 && d > 0.1) n.g.rotation.y = Math.atan2(state.x - n.x, state.z - n.z);
  }
  for (const c of critters) {
    c.phase += dt;
    if (Math.sin(c.phase * 0.23) > 0.25) {
      c.heading += Math.sin(c.phase * 0.7) * dt * 0.7;
      const spd = c.kind === "sheep" ? 1.5 : 2.6;
      c.x += Math.sin(c.heading) * spd * dt;
      c.z += Math.cos(c.heading) * spd * dt;
      c.g.rotation.y = c.heading;
    }
    c.g.position.set(c.x, groundH(c.x, c.z) + (c.kind === "chicken" ? Math.abs(Math.sin(c.phase * 9)) * 0.16 : 0), c.z);
  }
  // slow health regen out of danger
  if (state.hp < 100 && state.hurtT <= 0) state.hp = clamp(state.hp + dt * 1.1, 0, 100);

  // ---- quest progression & beacon
  if (state.started && !state.won) {
    const q = QUESTS[state.questIdx];
    if (state.questIdx > 0 && q.done()) completeQuest();
    const tgt = QUESTS[state.questIdx].target();
    if (tgt) {
      beacon.visible = true;
      beacon.position.set(tgt[0], groundH(tgt[0], tgt[1]) + 62, tgt[1]);
      const dist = Math.round(Math.hypot(tgt[0] - state.x, tgt[1] - state.z));
      $("questDist").textContent = `➤ ${dist} m — follow the golden beacon`;
    } else beacon.visible = false;
  } else beacon.visible = false;

  // ---- prompt & toast timers
  const prompt = $("prompt");
  const it = state.started && !dialogOpen ? nearestInteract() : null;
  if (it) { prompt.textContent = it.label; prompt.style.display = "block"; }
  else prompt.style.display = "none";
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $("toast").style.opacity = "0"; }
  const facing = dirs[Math.round(((state.heading % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8];
  $("compass").textContent = `· · · ${facing} · · ·`;
  refreshHudLight();
  drawMap();

  // ---- camera: third person, title orbit before start
  if (!state.started) {
    const a = elapsed * 0.07;
    camera.position.set(Math.cos(a) * 62, 30 + Math.sin(elapsed * 0.16) * 5, 30 + Math.sin(a) * 62);
    camera.lookAt(0, 7, 30);
  } else {
    const dist = cartState.riding ? 21 : 17.5;
    const cx = state.x - Math.sin(camYaw) * Math.cos(camPitch) * dist;
    const cz = state.z - Math.cos(camYaw) * Math.cos(camPitch) * dist;
    const cy = Math.max(groundH(cx, cz) + 2.2, state.y + 2.6 + Math.sin(camPitch) * dist);
    camera.position.lerp(new THREE.Vector3(cx, cy, cz), 1 - Math.pow(0.0001, dt));
    camera.lookAt(state.x, state.y + 3.4, state.z);
  }
  renderer.render(scene, camera);
}
let hudTick = 0;
function refreshHudLight(): void {
  if (++hudTick % 12 !== 0) return;
  ($("hpFill") as HTMLElement).style.width = `${clamp(state.hp, 0, 100)}%`;
  ($("stFill") as HTMLElement).style.width = `${clamp(state.stamina, 0, 100)}%`;
}
requestAnimationFrame(frame);
