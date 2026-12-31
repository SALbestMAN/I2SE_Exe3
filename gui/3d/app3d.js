// The 3D page. It shows a simulation that was calculated in Python (elevator_system/gui.py).
// "run", "t", "E", "want", "COL" and "start" are also used by panels.js.
const $ = id => document.getElementById(id);
const COL = ["#ffb81f", "#12dcd0", "#ff3f86", "#86e03f", "#ff6a24", "#4f9bff", "#f0eee4", "#bf72ff"];
const DAY = "3d";       // folder of the 3D files
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const rnd = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

let N = 12, E = 3, mode = "ours", speed = 3, playing = true, t = 420, life = 0, day = 1, surprises = true, at = 0, run = null, folk = [], halfW = 0;
let shaftX = i => -E * CELL / 2 + (i + .5) * CELL;
const want = { N: 12, E: 3 };

// ---------- the graphics ----------
const renderer = new THREE.WebGLRenderer({ canvas: $("c"), powerPreference: "high-performance" });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .5, 1100);
const composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), .3, .5, 1);
// A single wrong number in the picture would become a big black square in the glow. This step removes such numbers
const clean = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;bool bad(float x){return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u;}
    void main(){vec4 c=texture2D(tDiffuse,u);if(bad(c.r)||bad(c.g)||bad(c.b))c=vec4(0.);gl_FragColor=vec4(clamp(c.rgb,0.,24.),1.);}` });
composer.addPass(new THREE.RenderPass(scene, camera)); composer.addPass(clean); composer.addPass(bloom); composer.addPass(new THREE.OutputPass());
const controls = new THREE.OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: .09, minDistance: .5, maxDistance: 2000, maxPolarAngle: 2.5, minPolarAngle: .05, autoRotateSpeed: .5, enableZoom: false, rotateSpeed: .55, panSpeed: .9 });

// Quality goes down by itself on a slow computer: 3 is the best
let quality = 3;
const QUALITY = [
  { pixels: 1.1, mirror: 0, bloom: true, shadow: 90, crowd: 60, smooth: 0 }, { pixels: 1.25, mirror: .25, bloom: true, shadow: 40, crowd: 90, smooth: 2 },
  { pixels: 1.4, mirror: .33, bloom: true, shadow: 20, crowd: 120, smooth: 4 }, { pixels: 1.6, mirror: .45, bloom: true, shadow: 8, crowd: 150, smooth: 4 },
];
function resize() {
  const q = QUALITY[quality], w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pixels)); renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  for (const target of [composer.renderTarget1, composer.renderTarget2]) if (target.samples !== q.smooth) { target.samples = q.smooth; target.dispose(); }
  bloom.enabled = q.bloom; camera.aspect = w / h; camera.updateProjectionMatrix();
}

// ---------- the tower ----------
let world, people, sound, events, tower = null;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function buildTower() {
  if (tower) { world.tower.remove(tower); tower.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
  tower = new THREE.Group(); world.tower.add(tower);
  const W = world, cells = [], x0 = -E * CELL / 2, glass = [];
  for (let f = 0; f < N; f++) for (let i = 0; i < E; i++) cells.push([shaftX(i), f * FLOOR, 0]);
  W.many(tower, W.geometry("cell"), W.baked("cell"), cells);
  for (let k = 0; k < 5; k++) for (const right of [false, true]) {
    const at = [];
    for (let f = 0; f < N; f++) if ((right ? (f * 2 + 3) % 5 : f * 3 % 5) === k) at.push([(right ? 1 : -1) * (E * CELL / 2 + END_W / 2), f * FLOOR, 0]);
    W.many(tower, W.geometry("end" + k, right), W.baked("end" + k), at);
  }
  // walls at the back and at the sides
  const back = [[], []], side = [], count = Math.max(2, Math.round(2 * halfW / 4.2)), step = 2 * halfW / count;
  for (let f = 0; f < N; f++) {
    for (let j = 0; j < count; j++) back[(j + f) % 2].push([-halfW + (j + .5) * step, f * FLOOR, -DEPTH + .1, Math.PI, step / 4.2]);
    side.push([halfW - .02, f * FLOOR, -DEPTH / 2 + .1, Math.PI / 2], [-halfW + .02, f * FLOOR, -DEPTH / 2 + .1, -Math.PI / 2]);
  }
  back.forEach((list, k) => W.many(tower, W.geometry("wall" + k), W.baked("wall" + k), list));
  W.many(tower, W.geometry("wall2"), W.baked("wall2"), side);
  W.many(tower, W.geometry("roof" + E), W.baked("roof" + E), [[0, N * FLOOR + .1, 0]]);
  // glass in front of the shafts and the rooms
  const pane = new THREE.PlaneGeometry(1, 1), glassy = new THREE.MeshStandardMaterial({ color: "#a9c4d0", transparent: true, opacity: .1, roughness: .06, metalness: .4, depthWrite: false, envMapIntensity: 1.4 });
  for (let f = 0; f < N; f++) {
    for (const s of [-1, 1]) glass.push([s * (E * CELL / 2 + END_W / 2), f * FLOOR + .86, -1.8, 0, END_W, 1.55, 1]);
    glass.push([0, f * FLOOR + .33, .02, 0, E * CELL + 2 * END_W - 2, .56, 1]);
  }
  tower.glass = W.many(tower, pane, glassy, glass, false); tower.glass.renderOrder = 3;
  // elevators and doors
  tower.cabins = W.many(tower, W.geometry("cabin"), W.baked("cabin"), Array.from({ length: E }, () => [0, 0, 0]));
  for (let i = 0; i < E; i++) tower.cabins.setColorAt(i, new THREE.Color(COL[i]).lerp(new THREE.Color("#fff"), .28).multiplyScalar(1.25));
  const frame = new THREE.MeshStandardMaterial({ color: "#8d99a3", metalness: .7, roughness: .3, envMapIntensity: 1 });
  tower.doors = W.many(tower, doorShape(), frame, Array.from({ length: N * E * 2 }, () => [0, 0, 0]), false);
  tower.doorGlass = W.many(tower, pane, glassy, Array.from({ length: N * E * 2 }, () => [0, 0, 0]), false); tower.doorGlass.renderOrder = 2;
  tower.glow = W.many(tower, new THREE.PlaneGeometry(1, 1), glowMaterial(), Array.from({ length: E }, () => [0, 0, 0]), false); tower.glow.renderOrder = 4;
  for (let i = 0; i < E; i++) tower.glow.setColorAt(i, new THREE.Color(COL[i]));
  addFuture(); addNumbers(x0);
  tower.tags = makeTags(); tower.add(tower.tags);
  renderer.shadowMap.needsUpdate = true;
}

function doorShape() {
  const list = [[-.4, .8, .04, 1.6], [.4, .8, .04, 1.6], [0, .03, .8, .06], [0, 1.57, .8, .06], [0, .8, .8, .04]], v = [], n = [];
  for (const [x, y, w, h] of list) {
    const b = new THREE.BoxGeometry(w, h, .05).toNonIndexed(); b.translate(x, y, 0);
    v.push(...b.attributes.position.array); n.push(...b.attributes.normal.array);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
  return g;
}

let glowing;
function glowMaterial() {
  return glowing ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { night: world.night },
    vertexShader: "varying vec2 u;varying vec3 c;void main(){u=uv*2.-1.;c=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float night;varying vec2 u;varying vec3 c;void main(){float f=max(0.,1.-length(u));gl_FragColor=vec4(c*f*f*.55*night,1.);}" });
}

// The future look of the tower: a frame of blades, lines of light on every floor, screens, and a cube of ads on the roof
function addFuture() {
  const H = N * FLOOR, W = world, lines = [], shell = [], dark = [], CY = "#25f0ff", PK = "#ff3fa8", VI = "#9a6bff";
  const box = (list, x, y, z, w, h, d, a = 0) => list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a), new THREE.Vector3(w, h, d)));
  // light on the edge of every floor
  for (let f = 0; f <= N; f++) lines.push({ points: [[-halfW, f * FLOOR - .1, .13], [halfW, f * FLOOR - .1, .13]], color: f % 4 === 0 ? PK : CY, thin: true });
  for (const s of [-1, 1]) {
    const x = s * (halfW + .3);
    // a tall blade at each side. It is wider at the top and at the bottom
    const steps = Math.max(2, Math.round(H / 7.6)), h = (H + 5) / steps;
    for (let i = 0; i < steps; i++) {
      const y = i * h + h / 2, wide = i === 0 || i === steps - 1 ? 1 : i % 2 ? .55 : .8;
      box(shell, x, y, -.9, .5, h - .3, 2.6 * wide + .6); box(dark, x, i * h, -.9, .62, .34, 2.6 * wide + .9);
      lines.push({ points: [[x + s * .27, i * h + .4, .55 + wide * .2], [x + s * .27, (i + 1) * h - .4, .55 + wide * .2]], color: i % 2 ? VI : CY });
    }
    // crossed beams on the side walls
    for (let y = 0; y + 5.6 <= H + .1; y += 5.7) for (const t of [-1, 1]) {
      const L = Math.hypot(5.2, 5.6), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), t * Math.atan2(5.2, 5.6));
      dark.push(new THREE.Matrix4().compose(new THREE.Vector3(s * (halfW + .42), y + 2.8, -DEPTH / 2), q, new THREE.Vector3(.2, L, .24)));
    }
    // wings above the roof
    const reach = Math.min(5, 2.2 + H * .09);
    for (let i = 0; i < 3; i++) box(shell, x - s * i * .9, H + 2 + reach / 2 - i * .8, -1.4 - i * 1.2, .34, reach + 2.4 - i * 1.2, 1.1, s * -.2);
    // lines of light like a circuit, down the side walls
    for (let i = 0; i < 5; i++) {
      const z0 = -1.1 - i * .34, p = [[x + s * .36, H + 1, z0]]; let y = H + 1, z = z0, turn = 1;
      while (y > 1) { const n = Math.max(.2, y - 3.2 - (i % 2) * .5 - rnd(Math.round(y)) * 2); p.push([x + s * .36, n, z]); y = n; if (y > 2) { z += turn * -1.1; y -= 1.1; turn *= -1; p.push([x + s * .36, y, z]); } }
      lines.push({ points: p, color: i === 2 ? PK : CY, side: true });
    }
  }
  // the roof edge, the entrance and the mast
  const y0 = H + 1.62, e = halfW + .1;
  lines.push({ points: [[-e, y0, .16], [e, y0, .16]], color: PK }, { points: [[-e, y0 + .3, .16], [e, y0 + .3, .16]], color: CY });
  for (let i = 0; i < 3; i++) { const w = E * CELL / 2 + .7 + i * .5, h = FLOOR * .93 + i * .06; lines.push({ points: [[-w, 0, .4 + i * .9], [-w, h - .5, .4 + i * .9], [-w + .5, h, .4 + i * .9], [w - .5, h, .4 + i * .9], [w, h - .5, .4 + i * .9], [w, 0, .4 + i * .9]], color: [CY, VI, PK][i], thin: i < 3 }); }
  box(dark, 0, H + 11.5, -3.2, .22, 14, .22);
  const block = new THREE.BoxGeometry(1, 1, 1);
  const metal = (color, m, r) => new THREE.MeshStandardMaterial({ color, metalness: m, roughness: r, envMapIntensity: 1.2 });
  for (const [list, material] of [[shell, metal("#dfe6f5", .35, .3)], [dark, metal("#3a4260", .7, .35)]]) {
    const m = new THREE.InstancedMesh(block, material, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; tower.add(m);
  }
  tower.add(new THREE.Mesh(W.neonGeometry(lines.filter(l => l.thin), .035), W.neonMaterial()), new THREE.Mesh(W.neonGeometry(lines.filter(l => !l.thin), .075), W.neonMaterial()));

  // screens
  const ads = { wide: [], tall: [], sign: [] }, put = (kind, x, y, z, turn, w, h) => ads[kind].push([new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(w, h, 1)), w, h]);
  for (const s of [-1, 1]) {
    const x = s * (halfW + 1.72), n = Math.max(1, Math.floor((H - 2.6) / 3.45)), step = (H - 2.4) / n;
    for (let i = 0; i < n; i++) {
      const y = 2.6 + step * (i + .5), h = Math.min(3.9, step - .24), w = Math.min(2.2, h * .68);
      for (const back of [0, Math.PI]) put((i + (s > 0)) % 3 ? "tall" : "sign", x, y, -.25 + (back ? -.17 : .17), back, w, h);
      box(tower.frames ??= [], x, y, -.25, w + .14, h + .14, .3); box(tower.frames, x - s * (w / 2 + .1), y, -.25, .4, .12, .12);
    }
    const c = Math.max(1, Math.floor((H - 1) / 7)), high = (H - 1) / c;
    for (let i = 0; i < c; i++) { const h = Math.min(high - .5, 7.4), w = Math.min(4.6, h * .64); put("tall", s * (halfW + .6), .8 + high * (i + .5), -DEPTH / 2 - .2, s * Math.PI / 2, w, h); box(tower.frames, s * (halfW + .48), .8 + high * (i + .5), -DEPTH / 2 - .2, .18, h + .24, w + .24); }
  }
  const frames = new THREE.InstancedMesh(block, metal("#1a1f33", .6, .4), tower.frames.length); tower.frames.forEach((x, i) => frames.setMatrixAt(i, x)); frames.frustumCulled = false; frames.castShadow = true; tower.add(frames);
  // the cube turns above the roof
  tower.cube = new THREE.Group(); const size = Math.min(6.4, 3.8 + halfW * .28); tower.cube.position.set(0, H + 11.2 + size * .35, -3.2);
  tower.cube.add(new THREE.Mesh(new THREE.BoxGeometry(size, size * .64, size), metal("#1a1f33", .6, .4)));
  for (const [name, columns, shape, file] of [["wide", 4, 1.6, "wide"], ["tall", 4, .625, "tall"], ["sign", 4, 2 / 3, "signs"]]) {
    tower.add(adGroup(ads[name], W.adMaterial(file, columns, 4, shape), name === "sign" ? 0 : 1, name === "sign" ? 3 : 5));
    if (name === "wide") { const faces = [0, 1, 2, 3].map(i => { const a = i * Math.PI / 2, d = size / 2 + .06; return [new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * d, 0, Math.cos(a) * d), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(size * .97, size * .62, 1)), size, size * .64]; }); tower.cube.add(adGroup(faces, W.adMaterial(file, columns, 4, shape), 1, 3)); }
  }
  tower.halo = [1, 1.16].map((k, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(size * .98 * k, .09, 6, 64), W.ringMaterial(i ? PK : CY)); m.rotation.x = Math.PI / 2; m.position.copy(tower.cube.position); m.position.y += (i ? -1 : 1) * size * .42; tower.add(m); return m; });
  tower.add(tower.cube);
}
function adGroup(list, material, speed, jump) {
  const g = new THREE.PlaneGeometry(1, 1), info = new Float32Array(Math.max(1, list.length) * 4);
  list.forEach(([, w, h], i) => info.set([(i * jump + 1) % 16, speed ? 1 / (8 + i % 5) : 0, w / h, h], i * 4));
  g.setAttribute("ad", new THREE.InstancedBufferAttribute(info, 4));
  const m = new THREE.InstancedMesh(g, material, Math.max(1, list.length)); m.count = list.length; list.forEach(([x], i) => m.setMatrixAt(i, x)); m.frustumCulled = false;
  return m;
}

// Pictures with the numbers 0 to 39: for the floors and above the passengers
let numbers;
function numberTexture() {
  if (numbers) return numbers;
  const c = document.createElement("canvas"); c.width = c.height = 1024; const g = c.getContext("2d");
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.font = '700 84px "Avenir Next","Segoe UI",sans-serif';
  for (let i = 0; i < 64; i++) g.fillText(i < 40 ? i : "!", (i % 8 + .5) * 128, (Math.floor(i / 8) + .52) * 128);
  numbers = new THREE.CanvasTexture(c); numbers.anisotropy = 4;
  return numbers;
}
function numberMaterial(round) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: !round, uniforms: { map: { value: numberTexture() } },
    vertexShader: `attribute float number;varying vec2 u;varying float k;varying vec3 c;void main(){u=uv;k=number;c=instanceColor;
      ${round ? "vec4 q=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float s=length(instanceMatrix[0].xyz);q.xy+=position.xy*s;q.z+=.9;gl_Position=projectionMatrix*q;" : "gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);"}}`,
    fragmentShader: `uniform sampler2D map;varying vec2 u;varying float k;varying vec3 c;void main(){vec2 p=(vec2(mod(k,8.),7.-floor(k/8.))+u)/8.;float a=texture2D(map,p).a;
      ${round ? "float r=length(u-.5)*2.,w=fwidth(r);float ring=smoothstep(.78-w,.78,r);gl_FragColor=vec4(mix(mix(vec3(.05,.03,.1),vec3(1.),a),c,ring),1.-smoothstep(1.-w*1.5,1.,r));" : "gl_FragColor=vec4(mix(vec3(.02,.02,.05),c,a),1.);"}
      #include <colorspace_fragment>
    }` });
}
function numbered(count, round) {
  const g = new THREE.PlaneGeometry(1, 1); g.setAttribute("number", new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  const m = new THREE.InstancedMesh(g, numberMaterial(round), count); m.frustumCulled = false; m.setColorAt(0, new THREE.Color("#fff"));
  return m;
}
function makeTags() { const m = numbered(260, true); m.renderOrder = 6; m.count = 0; return m; }
function addNumbers(x0) {
  tower.floors = numbered(N, false); const m = new THREE.Matrix4();
  for (let f = 0; f < N; f++) { m.makeScale(.3, .3, 1); m.setPosition(x0 - .3, f * FLOOR + 1.42, -1.6); tower.floors.setMatrixAt(f, m); tower.floors.geometry.attributes.number.setX(f, f); tower.floors.setColorAt(f, new THREE.Color("#8fe6ff")); }
  tower.add(tower.floors);
}

// ---------- the passengers: where each one is at every moment. Nobody jumps from place to place ----------
const WALK = 1.15, edge = s => s * (halfW - .6);
function plan() {
  const queues = {}, cars = {};
  folk = run.people.map(p => ({ ...p, pick: p.pick ?? 1e9, drop: p.drop ?? 1e9, look: (p.id * 7) % 16, xc: shaftX(p.car), j: rnd(p.id) }));
  for (const p of folk) {
    const l = queues[p.src + "-" + p.car] ??= []; let q = 0;
    while (l[q] > p.call - 3) q++;
    l[q] = Math.min(p.pick, p.left ?? 1e9);
    p.qx = p.xc + [-.52, .5, 0][q % 3] + (p.j - .5) * .12; p.qd = 1.2 - Math.floor(q / 3) * .36 - (q % 3 === 2 ? .12 : 0);
    p.side = p.qx < 0 ? -1 : 1; if (p.j < .25) p.side *= -1;
    p.in = Math.abs(edge(p.side) - p.qx) / WALK;
  }
  for (const p of [...folk].sort((a, b) => a.pick - b.pick)) {
    const l = cars[p.car] ??= []; let q = 0;
    while (l[q] > p.pick - 1) q++;
    l[q] = Math.min(p.drop, p.left ?? 1e9);
    p.cx = p.xc + [-.5, .5, 0, -.27, .26, -.55, .55, .02][q % 8]; p.cd = [2.35, 2.4, 2.3, 2.7, 2.75, 3, 3, 3.05][q % 8];
    p.o = p.j < .5 ? -1 : 1; p.out = Math.abs(edge(p.o) - p.xc) / WALK;
  }
  for (const p of folk) if (p.left !== undefined) {
    const alarm = run.emergencies.find(e => p.left >= e.start - .2 && p.left <= e.end + .2);
    p.path = leavePath(where(p, p.left - .01) ?? { x: edge(p.side), d: .7 }, p.floor, p.left, alarm, p.id);
  }
  more = neighbours();
}
let more = [];
const RIGHT = Math.PI / 2, LEFT = -Math.PI / 2, AWAY = Math.PI, FRONT = 0;
function where(p, t) {
  if (p.path && t >= p.left) return onTheWay(p.path, t);
  if (t < p.call - p.in || t > p.drop + p.out) return null;
  if (t < p.call) { const k = (t - p.call + p.in) / p.in, x = mix(edge(p.side), p.qx, k); return { x, d: mix(.7, p.qd, ease(clamp((k - .6) / .4, 0, 1))), turn: p.side > 0 ? LEFT : RIGHT, pose: "walk", step: Math.abs(x - p.qx) }; }
  if (t < p.pick - 1) return { x: p.qx, d: p.qd, turn: AWAY + (p.j - .5) * 1.1, pose: p.j > .6 ? "phone" : "stand", step: 0 };
  if (t < p.pick) { const k = ease(t - p.pick + 1); return { x: mix(p.qx, p.cx, k), d: mix(p.qd, p.cd, k), turn: AWAY, pose: "walk", step: k * 1.4, car: k > .5 }; }
  if (t < p.drop - 1) return { x: p.cx, d: p.cd, turn: FRONT + (p.j - .5) * .5 + (t < p.pick + .6 ? Math.PI * (1 - (t - p.pick) / .6) : 0), pose: p.j > .8 ? "phone" : "stand", step: 0, car: true };
  if (t < p.drop) { const k = ease(t - p.drop + 1); return { x: mix(p.cx, p.xc, k), d: mix(p.cd, .8, k), turn: FRONT, pose: "walk", step: k * 1.7, car: k < .5 }; }
  const k = (t - p.drop) / p.out, x = mix(p.xc, edge(p.o), k);
  return { x, d: mix(.8, .6, k), turn: p.o > 0 ? RIGHT : LEFT, pose: "walk", step: Math.abs(x - p.xc) };
}
const carAt = (i, t) => { const fr = run.frames[i], q = clamp(t / .2, 0, fr.length - 1), a = fr[Math.floor(q)], b = fr[Math.min(Math.floor(q) + 1, fr.length - 1)]; return a[0] + (b[0] - a[0]) * (q % 1); };
const doorAt = (i, t) => run.frames[i][clamp(Math.round(t / .2), 0, run.frames[i].length - 1)][2];

// ---------- people in the street. They wait for the green light at the crossing ----------
let crowd = [];
function makeCrowd() {
  const random = seeded(21), lane = (x0, z0, x1, z1, wide, cross) => ({ x0, z0, dx: x1 - x0, dz: z1 - z0, L: Math.hypot(x1 - x0, z1 - z0), wide, cross });
  const pavements = [lane(-75, 8.6, 75, 8.6, 4.2), lane(75, 10.6, -75, 10.6, 2.6), lane(-75, 37.2, 75, 37.2, 1.6), lane(-80, 11.4, 80, 11.4, 1.2)];
  const crossings = [lane(-8, 11.6, -8, 37, 2.6, true), lane(8, 37, 8, 11.6, 2.6, true), lane(-9, 11.8, 9, 36.6, 2.2, true), lane(9, 11.8, -9, 36.6, 2.2, true), lane(-13.6, 36.6, -13.6, 12, 2, true), lane(13.6, 12, 13.6, 36.6, 2, true), lane(0, 11.6, 0, 37, 4, true)];
  crowd = Array.from({ length: 150 }, (_, i) => {
    const path = i % 5 < 2 ? pavements[Math.floor(random() * 4)] : crossings[Math.floor(random() * 7)];
    return { path, s: path.cross ? 0 : random() * path.L, off: (random() - .5) * path.wide, back: random() < .5, v: 1.15 + random() * .45, look: Math.floor(random() * 16), umbrella: random() < .55, wait: true, delay: random() * 4, walked: random() * 5 };
  });
  crowd.pavements = pavements;
  // the phones in the hands, and the message over the heads
  crowd.phones = world.many(scene, shape([{ box: [0, .07, .01, .085, .17, .012], color: "#15171c" }, { box: [0, .07, .003, .076, .155, .004], color: "#ff3a3a", lamp: true }, { box: [0, .1, 0, .05, .02, .004], color: "#ffffff", lamp: true }]).scale(1.25, 1.25, 1.25), world.painted(), crowd.map(() => [0, -9, 0]), false); crowd.phones.count = 0;
  const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 256; const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  crowd.alerts = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, .75), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: map }, time: world.clock }, vertexShader: "uniform float time;varying vec2 u;void main(){u=uv;vec4 q=viewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float k=clamp(-q.z*.045,1.,2.4);q.xy+=(position.xy+vec2(0.,.3))*k*(1.+.05*sin(time*14.));gl_Position=projectionMatrix*q;}", fragmentShader: "uniform sampler2D map;varying vec2 u;void main(){vec4 c=texture2D(map,u);if(c.a<.05)discard;gl_FragColor=c;}" }), 150); crowd.alerts.frustumCulled = false; crowd.alerts.renderOrder = 9; crowd.alerts.count = 0; scene.add(crowd.alerts); world.small.push(crowd.alerts);
  // the origin of the umbrella is moved into the hand
  crowd.umbrellas = world.many(scene, world.geometry("umbrella").scale(.88, .95, .88).translate(0, .56, 0), world.painted({ side: THREE.DoubleSide, transparent: true, opacity: .62, roughness: .15 }), crowd.map(() => [0, 0, 0]), false);
}
function moveCrowd(dt) {
  const danger = world.alarm, scared = danger && danger !== "fire", rain = world.rainPower.value > .3 && world.storm < .1, up = danger === "tsunami", open = danger === "earthquake"; let u = 0, n = 0;
  crowd.since = scared ? (crowd.since ?? 0) + dt : 0; const rings = crowd.since > .4 && crowd.since < 9, H = crowd.phones, L = crowd.alerts; let ph = 0, al = 0; if (scared) { showAlert(danger); if (crowd.since > .4 && !crowd.rang) { crowd.rang = true; sound.play("phones", .9); } } else crowd.rang = false;
  // draw one person, and remember where this person is and what he does
  const show = (c, x, y, z, turn, pose, step, what, hold) => { c.at = { x, y, z, turn, what }; if (z > 13 && z < 35) world.walkers.push([x, z]); if (pose === "phone") H.setMatrixAt(ph++, people.handOf(c.look, x, z, turn, 1.12)); if (rings && y > -.5) L.setMatrixAt(al++, M.makeTranslation(x, 2.72 + Math.sin(at * 9 + x) * .03, z)); people.add(c.look, x, y, z, turn, pose, step, .25, 1.12, hold); };
  world.walkers = [];
  for (const c of crowd) {
    if (++n > QUALITY[quality].crowd) { c.at = null; continue; }
    const p = c.path, s0 = c.back ? p.L - c.s : c.s, k0 = s0 / p.L, way = c.back ? -1 : 1, [x0, z0] = avoid(p.x0 + p.dx * k0 - p.dz / p.L * c.off, p.z0 + p.dz * k0 + p.dx / p.L * c.off, p.dx * way, p.dz * way);
    if (scared) {          // everybody reacts in another way
      if (!c.flee && crowd.since > .6 + c.delay * .5) c.flee = fleePath(c, x0, z0, up, open);
      if (c.flee) {
        const f = c.flee, age = f.age += dt; if (age < f.look) { show(c, x0, .02, z0, Math.atan2(p.dx * way, p.dz * way), "phone", c.walked, "phone"); continue; } if (age < f.freeze) { show(c, x0, .02, z0, Math.atan2(-x0, 60) + c.off, f.mood, c.walked, "afraid"); continue; }
        const q = f.path.at(age - f.freeze), done = age - f.freeze >= f.path.t1; if (done) { c.in = open ? 0 : 1; c.at = { ...c.at, what: open ? "open" : up ? "up" : "under" }; if (open) wait(c, q, dt, show); continue; }
        const deep = f.deep ? stairsAt(q.x, q.z) : 0; show(c, q.x, .02 - deep, q.z, q.turn, deep > .1 && f.run === "panic" ? "run" : f.run, q.step, deep > .1 ? "stairs" : open ? "toOpen" : up ? "toUp" : "toUnder"); continue;
      }
    } else if (c.flee) { if (open || !c.in) c.in = 0; c.flee = null; if (c.in) c.in = 1; }
    if (c.in) { c.in = Math.max(0, c.in - dt * .1 * (.5 + c.delay * .3)); continue; }        // later they come out again
    if (p.cross && c.wait) { if (world.walk && world.phase > c.delay * .5 && world.phase < 4) c.wait = false; }
    else { const v = p.cross ? Math.max(1.55, c.v * 1.15) : c.v; c.s += v * dt; c.walked += v * dt; if (c.s > p.L) { c.s = 0; c.back = p.cross ? !c.back : c.back; c.wait = p.cross; c.delay = Math.random() * 4; } }
    const turn = Math.atan2(p.dx, p.dz) + (c.back ? Math.PI : 0), still = p.cross && c.wait, umbrella = (rain || world.wallUniforms.ash.value > .25) && c.umbrella;
    show(c, x0, .02, z0, turn, still ? (umbrella ? "stand" : c.look % 3 ? "look" : "phone") : "walk", c.walked, still ? "waits" : "walks", umbrella);
    if (umbrella) crowd.umbrellas.setMatrixAt(u++, people.handOf(c.look, x0, z0, turn, 1.12));
  }
  crowd.umbrellas.count = u; crowd.umbrellas.instanceMatrix.needsUpdate = true; H.count = ph; L.count = al; H.visible = ph > 0; L.visible = al > 0; H.instanceMatrix.needsUpdate = L.instanceMatrix.needsUpdate = true;
}
// The alert on all the phones: a red message in Japanese and English
const ALERTS = { earthquake: ["緊急地震速報", "Earthquake", "強い揺れが来ます。ガラスから離れてください。", "Strong shaking is coming. Go to an open place, away from glass."], tornado: ["竜巻警報", "Tornado", "すぐに地下へ逃げてください。", "Go to the underground now."], tsunami: ["津波警報", "Tsunami", "高い所へ逃げてください。地下は危険です。", "Go up to a high floor. Do not go underground."], volcano: ["噴火警報", "Eruption", "溶岩が飛んできます。地下へ逃げてください。", "Lava is falling. Go to the underground."], meteors: ["隕石警報", "Meteors", "隕石が落ちてきます。地下へ逃げてください。", "Stones from space are falling. Go to the underground."], monster: ["怪獣警報", "Monster", "怪獣が来ます。地下へ逃げてください。", "A giant monster is coming. Go to the underground."] };
function showAlert(kind) {
  if (crowd.alert === kind) return; crowd.alert = kind; const c = crowd.alerts.material.uniforms.map.value.image, g = c.getContext("2d"), [jp, en, how, howEn] = ALERTS[kind]; g.fillStyle = "#c4101a"; g.beginPath(); g.roundRect(0, 0, 512, 232, 34); g.fill(); g.beginPath(); g.moveTo(226, 230); g.lineTo(256, 256); g.lineTo(286, 230); g.fill();
  g.fillStyle = "#ffd21f"; g.beginPath(); g.moveTo(74, 34); g.lineTo(128, 128); g.lineTo(20, 128); g.fill(); g.fillStyle = "#1a0a0a"; g.fillRect(69, 66, 10, 34); g.fillRect(69, 108, 10, 10); g.fillStyle = "#fff"; g.textBaseline = "middle"; g.textAlign = "left"; g.font = '800 52px "Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif'; g.fillText(jp, 146, 84, 350); g.textAlign = "center"; g.font = '700 50px "Avenir Next","Segoe UI",sans-serif'; g.fillText("ALERT: " + en, 256, 180, 470); crowd.alerts.material.uniforms.map.value.needsUpdate = true;
  setText("alertJp", jp); setText("alertHow", how); setText("alertEn", en + " alert"); setText("alertHowEn", howEn);
}
// The open place: everybody has an own spot in the middle of the crossing, not on the lane of the rescue teams
function openSpot(i) { const a = i * 2.39996, r = Math.sqrt((i + .6) / 150); return [Math.cos(a) * r * 12.2, 27.4 + Math.sin(a) * r * 6.6]; }
// While the ground shakes most people go down and protect their heads. Later everybody does something else, and changes it after some seconds
function wait(c, q, dt, show) {
  const i = crowd.indexOf(c), shaking = events.shake > .25, D = ["look", "head", "cry", "phone", "help", "walk", "look", "duck", "walk", "phone"];
  c.next = (c.next ?? 0) - dt; if (c.next <= 0 || (shaking && !c.shook)) { c.doing = shaking ? (i * 7 % 10 < 7 ? "duck" : i % 2 ? "head" : "cry") : D[Math.floor(Math.random() * 10)]; c.next = c.doing === "walk" ? 6.28 : 5 + Math.random() * 7; } c.shook = shaking;
  const home = Math.atan2(-q.x, -20 - q.z) + (i % 5 - 2) * .35; if (c.doing !== "walk") { show(c, q.x, .02, q.z, home, c.doing, i * .3, c.doing === "phone" ? "calls" : "open"); return; }
  const k = 6.28 - c.next, x = q.x + Math.sin(k) * .55, z = q.z + (1 - Math.cos(k)) * .55; show(c, x, .02, z, Math.atan2(Math.cos(k), Math.sin(k)), "walk", k * .55, "open");
}
// Where a person runs to. Earthquake: the open place in the middle. Tsunami: into a building, and up. Others: over the stairs to the underground
function fleePath(c, x, z, up, open) {
  const r = c.look * 3 % 10, mood = r < 2 ? "cry" : r < 4 ? "help" : "stand", look = 1.7 + c.delay * .35, freeze = look + (r < 2 ? 1.8 : r < 4 ? 1.1 : 0), run = c.look % 5 ? "run" : "panic", v = 2.7 + c.v * .6;
  if (open) return { age: 0, look, freeze, mood, run, path: walkPath([[x, z], openSpot(crowd.indexOf(c))], 0, v) };
  if (up) { const wall = z < 24 ? 1.1 : 39.9; return { age: 0, look, freeze, mood, run, path: walkPath([[x, z], [x + c.off * 2, wall]], 0, v) }; }
  const far = ([a, b]) => Math.hypot(a - x, (b - z) * 2), whole = ENTRANCES.map((e, i) => [e, i]).filter(([, i]) => !world.entrances[i].want), [[ex, ez, way], own] = (whole.length ? whole : [[ENTRANCES[0], 0]]).sort((a, b) => far(a[0]) - far(b[0]))[0], side = clamp(c.off * .35, -.9, .9);
  return { age: 0, look, freeze, mood, run, deep: true, path: walkPath([[x, z], [ex - way * 5.4, ez + side], [ex - way * 2.8, ez + side], [ex + way * 2.9, ez + side], [ex + way * 6.4, ez + side * .8]], 0, v, .02, own) };
}

// ---------- one frame of the tower ----------
let doors = [];
const M = new THREE.Matrix4(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0), white = new THREE.Color("#fff"), colors = COL.map(c => new THREE.Color(c));
function drawTower(dt) {
  const T = tower, stops = {}, sway = events.tower;      // in an earthquake: metres to the side for every metre up
  const down = world.towerState, m4 = world.tower.matrix.elements; world.tower.matrixAutoUpdate = false; m4[4] = sway + (down ? Math.tan(down.lx) : 0); m4[6] = down ? Math.tan(down.lz) : 0; m4[13] = down ? -down.drop : 0; world.tower.matrixWorldNeedsUpdate = true;
  for (let i = 0; i < E; i++) {
    const p = carAt(i, t), open = doorAt(i, t) ? 1 : 0;
    doors[i] = (doors[i] || 0) + (open - (doors[i] || 0)) * Math.min(1, dt * (4 + speed * 2));
    if (open) stops[Math.round(p)] = i;
    M.makeTranslation(shaftX(i), p * FLOOR, 0); T.cabins.setMatrixAt(i, M);
    M.makeScale(5, 5, 1); M.setPosition(shaftX(i), p * FLOOR + .9, .15); T.glow.setMatrixAt(i, M);
    for (let f = 0; f < N; f++) for (const s of [0, 1]) {
      const o = f === Math.round(p) ? doors[i] * .8 : 0, x = shaftX(i) + (s ? 1 : -1) * (.43 + o), k = (f * E + i) * 2 + s;
      M.makeTranslation(x, f * FLOOR + .03, -1.7 - .0 + s * .02); T.doors.setMatrixAt(k, M);
      M.makeScale(.76, 1.5, 1); M.setPosition(x, f * FLOOR + .82, -1.7); T.doorGlass.setMatrixAt(k, M);
    }
  }
  T.cube.rotation.y = life * .32; T.halo.forEach((h, i) => { h.rotation.y = Math.sin(life * .5 + i * 2) * .12; });
  for (const m of [T.cabins, T.glow, T.doors, T.doorGlass]) m.instanceMatrix.needsUpdate = true;
  for (let f = 0; f < N; f++) T.floors.setColorAt(f, f in stops ? colors[stops[f]] : NUMBER);
  T.floors.instanceColor.needsUpdate = true;
  let n = 0; const empty = !!world.towerState;
  const tag = (number, color, x, y, z, size) => {
    if (n >= 260) return;
    M.makeScale(size, size, size); M.setPosition(x, y, z); T.tags.setMatrixAt(n, M); T.tags.setColorAt(n, color); T.tags.geometry.attributes.number.setX(n, number); n++;
  };
  for (const p of folk) {
    const w = empty && !(p.left <= t) ? null : where(p, t); p.place = null; if (!w) continue;
    const y = w.y ?? (w.car || (w.d > 1.8) ? (w.car ? carAt(p.car, t) : (t < p.drop - 1 ? p.src : p.dst)) * FLOOR : (t < p.drop - 1 ? p.src : p.dst) * FLOOR);
    p.place = [w.x + y * sway, y, -w.d];
    people.add(p.look, w.x + y * sway, y + (w.car ? .1 : .01), -w.d, w.turn, w.pose, w.step, w.car ? .9 : .6);
    if (t < Math.min(p.drop + 1.2, p.left ?? 1e9)) tag(p.dst, colors[p.car], w.x, y + 1.42, -w.d, .3);
  }
  for (const p of more) if (t >= p.start) { const w = onTheWay(p.path, t); if (w) people.add(p.look, w.x + w.y * sway, w.y, -w.d, w.turn, w.pose, w.step, .6); }
  if (run.sensors) for (let i = 0; i < E; i++) {      // "!" above an elevator with a problem
    const state = stateOf(i), now = run.sensors.alerts.some(a => a[1] === i && a[0] <= t && t < a[0] + 4);
    if (state !== "ok" || now) tag(60, state === "stopped" ? BAD : WARN, shaftX(i), carAt(i, t) * FLOOR + 2.05, .35, .72);
  }
  T.tags.count = n; T.tags.instanceMatrix.needsUpdate = true; T.tags.geometry.attributes.number.needsUpdate = true; if (T.tags.instanceColor) T.tags.instanceColor.needsUpdate = true;
}
const NUMBER = new THREE.Color("#8fe6ff"), BAD = new THREE.Color("#ff3b3b"), WARN = new THREE.Color("#ffc545");

// ---------- buttons ----------
let shownHour = -1;
const hourNow = () => (t / 60) % 24, clockText = t => { const q = Math.floor(t) % 1440; return String(Math.floor(q / 60)).padStart(2, "0") + ":" + String(q % 60).padStart(2, "0"); };        // one second is one minute in the city
function stats() {
  let n = 0, s = 0;
  for (const p of folk) if (t >= p.drop) { n++; s += p.drop - p.call; }
  setText("clock", clockText(t)); const hour = Math.floor(hourNow() * 10); if (hour !== shownHour) { shownHour = hour; ui(); } setText("arr", n + " / " + (folk.length + run.left.length - folk.filter(p => p.path).length)); const left = run.left.filter(time => t >= time).length; $("left").hidden = $("leftName").hidden = !left; setText("left", String(left)); setText("avg", (n ? (s / n).toFixed(1) : "0") + " s");
}
function press(attribute, value) { document.querySelectorAll(`[data-${attribute}]`).forEach(b => b.setAttribute("aria-pressed", b.dataset[attribute] === String(value))); }
function ui() {
  setText("play", playing ? "Pause" : "Play"); $("fo").value = want.N; $("eo").value = want.E;
  $("f-").disabled = want.N <= 2; $("f+").disabled = want.N >= 40; $("e-").disabled = want.E <= 1; $("e+").disabled = want.E >= 8;
  press("s", speed); press("m", mode); const h = hourNow(); press("p", h < 5.3 || h >= 19.6 ? 21 : h < 10.5 ? 7 : h < 16 ? 12 : 17.5); $("surprise").textContent = "Random: " + (surprises ? "on" : "off"); $("surprise").setAttribute("aria-pressed", surprises); press("v", controls.autoRotate ? "auto" : view);
}
// Ask Python to run the simulation. "want" is what the user asked for, until the answer arrives
let asked = 0;
let question = null, later = 0;
async function start(first) {        // the time does not change, so everything in the city goes on
  const me = ++asked; waiting = true; clearTimeout(later); question?.abort(); question = new AbortController();        // a newer question stops the old one
  $("wait").textContent = "Python is running the simulation…"; $("wait").hidden = false; ui();
  try {
    const answer = await fetch(`run?floors=${want.N}&elevators=${want.E}&method=${mode}&day=${day}${options()}${fired.length ? "&events=" + fired.map(f => [f.kind, f.time.toFixed(1), f.detail].filter(x => x !== undefined).join(":")).join() : ""}`, { signal: question.signal });
    if (!answer.ok) throw Error(answer.status);
    const data = await answer.json(); if (me !== asked) return;
    const changed = !run || data.floors !== N || data.elevators !== E;
    run = data; N = want.N = data.floors; E = want.E = data.elevators; halfW = E * CELL / 2 + END_W;
    plan(); if (changed) { buildTower(); if (!first && view !== "free") { rider = Math.min(rider, E - 1); fly(view); } }
    events.load(run); ui(); $("wait").hidden = true;
  } catch (e) {
    if (me === asked && e.name !== "AbortError") { $("wait").hidden = false; $("wait").textContent = "No answer from Python. Is the program still running in the Terminal?"; console.error(e); }
  }
  if (me === asked) waiting = false;
}
// The user starts an earthquake, a fire or a breakdown now. Everything until now stays the same
let fired = [], waiting = false;        // fired: { kind, time, detail, seed, plan }. The seed makes every event different
const LONG = 230;        // the next event waits so long
function newEvent(kind, time, detail, plan) {
  if (kind === "break") detail ??= NAMES[Math.floor(Math.random() * want.E)];
  if (kind === "fire") detail ??= 1 + Math.floor(Math.random() * (want.N - 1));        // any floor, and the flat on the left or on the right
  if (["earthquake", "volcano", "meteors", "monster"].includes(kind) && Math.random() < .25) detail = "falls";        // sometimes also our own building
  return { kind, time: Math.round(time * 10) / 10, detail, seed: 1 + Math.floor(Math.random() * 99999), plan };
}
function trigger(kind, car) {
  if (waiting || !run) return;
  if (kind === "break") { car ??= busyCar(); if (car < 0) return; }
  fired = fired.filter(f => !f.plan || f.time <= t || f.time > t + LONG); fired.push(newEvent(kind, t, kind === "break" ? NAMES[car] : undefined)); fired.sort((a, b) => a.time - b.time); speed = 1; playing = true; start();
}
// Events that nobody expects: some every day, at any hour
function planDay(from = 0) {
  if (!surprises) return []; const list = [], bag = ["break", "break", "fire", "fire", "earthquake", "tornado", "tsunami", "volcano", "meteors", "monster"].filter(k => k !== "break" || want.E > 1);
  let time = from + 40 + Math.random() * 160; while (time < 1300) { list.push(newEvent(bag.splice(Math.floor(Math.random() * bag.length), 1)[0], time, undefined, true)); time += LONG + 20 + Math.random() * 190; }
  return list;
}
// Go to another hour. An event that happens now comes with us, so a fallen building stays fallen
function jump(hour) {
  if (waiting || !run) return; const to = hour * 60, way = to - t, now = fired.filter(f => { const e = events.list.find(e => !e.sleeping && Math.abs(e.start - f.time) < .3); return e && t >= f.time && t < e.until; });
  sound.stopAll(); const next = [...now.map(f => ({ ...f, time: Math.round((f.time + way) * 10) / 10, plan: false })).filter(f => f.time >= 0), ...fired.filter(f => f.plan && !now.includes(f) && f.time > to + (now.length ? LONG : 0))].sort((a, b) => a.time - b.time);
  const same = !now.length && fired.every(f => next.includes(f) || f.time < to - 250 || f.time > to); t = to; doors = []; if (same) { ui(); return; } fired = next; start();
}
function nextDay() { day++; t = Math.max(0, t - 1440); fired = planDay(); doors = []; start(); }
// The elevator that will drive the most in the next minute and is not broken
function busyCar() {
  let best = -1, most = 0;
  for (let i = 0; i < E; i++) {
    if (broken(i)) continue;
    let way = 0; for (let s = 0; s < 60; s += 1) way += Math.abs(carAt(i, t + s + 1) - carAt(i, t + s));
    if (way > most) { most = way; best = i; }
  }
  return best;
}
const broken = i => run.repairs.some(r => r.car === i && t < r.end + 1) || run.sensors?.alerts.length && stateOf(i) === "stopped";
document.querySelectorAll("[data-e]").forEach(b => { b.onclick = () => trigger(b.dataset.e); });
$("surprise").onclick = () => { surprises = !surprises; fired = fired.filter(f => !f.plan || f.time <= t); if (surprises) fired.push(...planDay(t + 60)); ui(); start(); };
$("show").onclick = () => { if (events.now?.focus && view !== "air") { fly("air"); return; } if (!events.now) return; const [from, to] = events.now.place(), p = new THREE.Vector3(...from), box = world.boxes.find(b => b.containsPoint(p)); if (box) from[1] = box.max.y + 6;        // never inside a building
  flyTo(from, to); };
$("play").onclick = () => { playing = !playing; if (!playing) sound.stopAll(); ui(); }; $("again").onclick = () => { playing = true; sound.stopAll(); t = 420; doors = []; fired = planDay(t); start(); };
const change = f => () => { f(); fired = fired.filter(f => f.kind !== "break" || NAMES.indexOf(f.detail) < want.E); ui(); clearTimeout(later); later = setTimeout(start, 350); };        // many clicks on + are only one question
$("f-").onclick = change(() => want.N--); $("f+").onclick = change(() => want.N++); $("e-").onclick = change(() => want.E--); $("e+").onclick = change(() => want.E++);
document.querySelectorAll("[data-s]").forEach(b => { b.onclick = () => { speed = +b.dataset.s; ui(); }; });
document.querySelectorAll("[data-m]").forEach(b => { b.onclick = () => { mode = b.dataset.m; start(); }; });
document.querySelectorAll("[data-p]").forEach(b => { b.onclick = () => jump(+b.dataset.p); });
document.querySelectorAll("[data-v]").forEach(b => { b.onclick = () => { if (b.dataset.v === "auto") { controls.autoRotate = !controls.autoRotate; flight = null; ui(); } else fly(b.dataset.v); }; });
// The sound is on from the start. Browsers stay silent until the first click or key, so it waits for that
function showSound() { const on = sound.on; $("sound").textContent = on ? "Sound: on" : "Sound: off"; $("sound").setAttribute("aria-pressed", on); }
$("sound").onclick = async () => {
  try { const ready = sound.toggle(); showSound(); await ready; } catch (e) { $("sound").textContent = "No sound"; console.error(e); }
};
function soundFromTheStart() {
  sound.toggle().catch(e => { $("sound").textContent = "No sound"; console.error(e); }); showSound();
  const wake = () => { sound.ctx?.resume(); if (sound.ctx?.state === "running") for (const n of ["pointerdown", "keydown"]) removeEventListener(n, wake, true); };
  for (const n of ["pointerdown", "keydown"]) addEventListener(n, wake, true);
}
addEventListener("resize", resize);

// ---------- the loop ----------
let last = 0, frame = 16, slow = 0, fast = 0, calmFor = 0, count = 0;
function watchSpeed(ms) {
  if (ms > 400 || document.hidden) return;
  // Slower than 30 pictures in a second for a long time: a little less quality. When it is fast again, the quality comes back
  frame += (ms - frame) * .03; slow = frame > 34 ? slow + 1 : 0; fast = frame < 21 ? fast + 1 : 0; calmFor = Math.max(0, calmFor - ms);
  if (slow > 110 && quality > 0) { quality--; slow = fast = 0; frame = 24; calmFor = 45000; resize(); }
  if (fast > 500 && quality < 3 && !calmFor) { quality++; slow = fast = 0; frame = 24; resize(); }
}
function step(dt) {
  const move = playing && !waiting ? dt * speed : 0;        // everything in the city moves with the chosen speed
  t = Math.min(1440 + 500, t + move); if (t >= 1440 && !events.busy && !waiting) nextDay();
  at += dt; life += move; world.clock.value = at;
  world.moveTime(dt, hourNow()); moveCamera(dt);
  people.eye.copy(camera.position); people.begin(); events.update(dt, sound); drawTower(dt); moveCrowd(move); people.end(); people.light.value = .1 + 1.1 * world.now.night;
  for (let left = move; left > 0; left -= .06) world.moveCars(Math.min(.06, left)); if (!move) world.moveCars(0);
  const event = world.moveTrain(move); world.moveHolograms(life); world.moveTraffic(life, move); world.moveRails(life, move); world.moveRain(camera);
  const watching = view !== "free" && camera.position.length() < 200; world.fade(camera, N * FLOOR, dt, watching); world.fadeMade(camera, N * FLOOR, dt, watching);
  const distance = camera.position.distanceTo(controls.target);
  if (event && speed < 9) sound.play(event, (event === "train" ? .85 : .4) * clamp(1.25 - distance / 130, .25, 1));
  sound.update(camera.position.y, distance, Math.min(1, world.now.night * 1.6), events.extra);
}
function render() {
  const q = QUALITY[quality], still = camera.position.clone(), s = calm ? 0 : events.shake;      // the ground shakes: move the camera a little, only for this picture
  if (s) camera.position.add(new THREE.Vector3(Math.sin(at * 37) + Math.sin(at * 23.3), Math.sin(at * 41.7) * 1.2, Math.sin(at * 29.1)).multiplyScalar(s * (.02 + .0016 * camera.position.distanceTo(controls.target)))); camera.updateMatrixWorld();
  renderer.shadowMap.enabled = q.shadow > 0; if (q.shadow && count % q.shadow === 0) renderer.shadowMap.needsUpdate = true;
  world.sky.position.copy(camera.position);
  world.notInMirror = [tower.tags, tower.glass, tower.doorGlass, ...people.meshes, ...people.gears, ...world.small];
  if (count % 2 === 0 || !world.mirrorReady) world.drawMirror(camera, q.mirror);
  bloom.strength = world.now.bloom; composer.render(); count++; camera.position.copy(still);
}
function loop(now) {
  const ms = now - last, dt = clamp(ms / 1000, 0, .1); last = now;
  watchSpeed(ms); step(dt); render(); stats(); showPanels(); showEvents();
  requestAnimationFrame(loop);
}
async function main() {
  const [files, bin] = await Promise.all([fetch(DAY + "/models.json").then(r => r.json()), fetch(DAY + "/models.bin").then(r => r.arrayBuffer())]);
  world = new World(renderer, scene, files, bin, DAY); people = new People(scene, files.people, a => world.read(a)); sound = new Sound(DAY + "/sound");
  world.addMovingScreens(); world.finishScreens(); makeCrowd(); events = new Events(); resize(); fired = planDay(t); await start(true);
  if (!run) throw Error("no simulation");
  fly("front", true); await Promise.all(world.waitFor);
  step(.016); render(); $("msg").remove(); soundFromTheStart(); requestAnimationFrame(n => { last = n; loop(n); });
}
main().catch(e => { $("msg").textContent = "Could not start: " + e.message; console.error(e); });
