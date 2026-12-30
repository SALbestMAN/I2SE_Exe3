// The 3D page. It shows a simulation that was calculated in Python (elevator_system/gui.py).
// "run", "t", "E", "want", "COL" and "start" are also used by panels.js.
const $ = id => document.getElementById(id);
const COL = ["#ffb81f", "#12dcd0", "#ff3f86", "#86e03f", "#ff6a24", "#4f9bff", "#f0eee4", "#bf72ff"];
const DAY = location.pathname.includes("/3d/") ? "." : "3d";        // folder of the 3D files
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const rnd = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

let N = 12, E = 3, mode = "ours", pattern = "morning", speed = 3, playing = true, t = 0, at = 0, run = null, folk = [], halfW = 0;
let shaftX = i => -E * CELL / 2 + (i + .5) * CELL;
const want = { N: 12, E: 3 };

// ---------- the graphics ----------
const renderer = new THREE.WebGLRenderer({ canvas: $("c"), powerPreference: "high-performance" });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, .5, 900);
const composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), .3, .5, 1);
composer.addPass(new THREE.RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new THREE.OutputPass());
const controls = new THREE.OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: .07, minDistance: 4, maxDistance: 150, maxPolarAngle: 1.535, minPolarAngle: .12, autoRotateSpeed: .5, zoomSpeed: .8 });

// Quality goes down by itself on a slow computer: 3 is the best
let quality = 3;
const QUALITY = [
  { pixels: .75, mirror: 0, bloom: false, shadow: 0, crowd: 40 }, { pixels: 1, mirror: .3, bloom: true, shadow: 40, crowd: 70 },
  { pixels: 1.25, mirror: .4, bloom: true, shadow: 20, crowd: 110 }, { pixels: 1.5, mirror: .5, bloom: true, shadow: 6, crowd: 150 },
];
function resize() {
  const q = QUALITY[quality], w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pixels)); renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  bloom.enabled = q.bloom; camera.aspect = w / h; camera.updateProjectionMatrix();
}

// ---------- the tower ----------
let world, people, sound, tower = null;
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
  addSigns(); addNumbers(x0);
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

// Two columns of signs at the corners. They are arranged again for every height
function addSigns() {
  const top = N * FLOOR + .4, frame = new THREE.MeshStandardMaterial({ color: "#23262d", metalness: .5, roughness: .5 });
  for (const s of [-1, 1]) {
    const list = Array.from({ length: 18 }, (_, i) => i).filter(i => i % 2 === (s + 1) / 2).sort((a, b) => rnd(a + s) - rnd(b + s));
    const chosen = []; let left = top - 3;
    for (let i = 0; left > 2.6; i++) { const k = list[i % list.length], h = 1.5 / SIGNS[k]; if (h + .25 > left && i > 30) break; if (h + .25 <= left) { chosen.push([k, h]); left -= h + .25; } if (i > 40) break; }
    let y = top; const gap = .25 + left / Math.max(1, chosen.length);
    for (const [k, h] of chosen) {
      const x = s * (halfW + .92), box = new THREE.Mesh(new THREE.BoxGeometry(1.62, h + .12, .34), frame);
      box.position.set(x, y - h / 2, -.5); box.castShadow = true; tower.add(box);
      const picture = signMaterial(k);
      for (const turn of [0, Math.PI]) {
        const face = new THREE.Mesh(new THREE.PlaneGeometry(1.5, h), picture);
        face.position.set(x, y - h / 2, -.5 + (turn ? -.18 : .18)); face.rotation.y = turn; tower.add(face);
      }
      y -= h + gap;
    }
  }
}
const SIGNS = [], signMaterials = {};
function signMaterial(k) {
  return signMaterials[k] ??= (() => {
    const map = world.texture("sv" + k), m = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: "#fff" });
    m.onBeforeCompile = s => {
      s.uniforms.night = world.night;
      s.fragmentShader = "uniform float night;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance=texture2D(emissiveMap,vEmissiveMapUv).rgb*(.05+1.5*night);");
    };
    return m;
  })();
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
  folk = run.people.map(p => ({ ...p, look: (p.id * 7) % 16, xc: shaftX(p.car), j: rnd(p.id) }));
  for (const p of folk) {
    const l = queues[p.src + "-" + p.car] ??= []; let q = 0;
    while (l[q] > p.call - 3) q++;
    l[q] = p.pick;
    p.qx = p.xc + [-.52, .5, 0][q % 3] + (p.j - .5) * .12; p.qd = 1.2 - Math.floor(q / 3) * .36 - (q % 3 === 2 ? .12 : 0);
    p.side = p.qx < 0 ? -1 : 1; if (p.j < .25) p.side *= -1;
    p.in = Math.abs(edge(p.side) - p.qx) / WALK;
  }
  for (const p of [...folk].sort((a, b) => a.pick - b.pick)) {
    const l = cars[p.car] ??= []; let q = 0;
    while (l[q] > p.pick - 1) q++;
    l[q] = p.drop;
    p.cx = p.xc + [-.5, .5, 0, -.27, .26, -.55, .55, .02][q % 8]; p.cd = [2.35, 2.4, 2.3, 2.7, 2.75, 3, 3, 3.05][q % 8];
    p.o = p.j < .5 ? -1 : 1; p.out = Math.abs(edge(p.o) - p.xc) / WALK;
  }
}
const RIGHT = Math.PI / 2, LEFT = -Math.PI / 2, AWAY = Math.PI, FRONT = 0;
function where(p, t) {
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
  crowd.umbrellas = world.many(scene, world.geometry("umbrella"), world.painted({ side: THREE.DoubleSide, transparent: true, opacity: .62, roughness: .15 }), crowd.map(() => [0, 0, 0]), false);
}
function moveCrowd(dt) {
  const m = new THREE.Matrix4(); let u = 0, n = 0; const rain = world.rainPower.value > .3;
  for (const c of crowd) {
    if (++n > QUALITY[quality].crowd) break;
    const p = c.path;
    if (p.cross && c.wait) { if (world.walk && world.phase > c.delay) c.wait = false; }
    else { c.s += c.v * dt; c.walked += c.v * dt; if (c.s > p.L) { c.s = 0; c.back = p.cross ? !c.back : c.back; c.wait = p.cross; c.delay = Math.random() * 4; } }
    const s = c.back ? p.L - c.s : c.s, k = s / p.L, nx = -p.dz / p.L, nz = p.dx / p.L, x = p.x0 + p.dx * k + nx * c.off, z = p.z0 + p.dz * k + nz * c.off;
    const turn = Math.atan2(p.dx, p.dz) + (c.back ? Math.PI : 0), still = p.cross && c.wait;
    people.add(c.look, x, .02, z, turn, still ? (c.look % 3 ? "stand" : "phone") : "walk", c.walked, .25, 1.12);
    if (rain && c.umbrella) { m.makeRotationZ(.08); m.setPosition(x + .1, 1.95, z); crowd.umbrellas.setMatrixAt(u++, m); }
  }
  crowd.umbrellas.count = u; crowd.umbrellas.instanceMatrix.needsUpdate = true;
}

// ---------- one frame of the tower ----------
let doors = [];
const M = new THREE.Matrix4(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0), white = new THREE.Color("#fff"), colors = COL.map(c => new THREE.Color(c));
function drawTower(dt) {
  const T = tower, stops = {};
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
  for (const m of [T.cabins, T.glow, T.doors, T.doorGlass]) m.instanceMatrix.needsUpdate = true;
  for (let f = 0; f < N; f++) T.floors.setColorAt(f, f in stops ? colors[stops[f]] : NUMBER);
  T.floors.instanceColor.needsUpdate = true;
  let n = 0;
  const tag = (number, color, x, y, z, size) => {
    if (n >= 260) return;
    M.makeScale(size, size, size); M.setPosition(x, y, z); T.tags.setMatrixAt(n, M); T.tags.setColorAt(n, color); T.tags.geometry.attributes.number.setX(n, number); n++;
  };
  for (const p of folk) {
    const w = where(p, t); if (!w) continue;
    const y = w.car || (w.d > 1.8) ? (w.car ? carAt(p.car, t) : (t < p.drop - 1 ? p.src : p.dst)) * FLOOR : (t < p.drop - 1 ? p.src : p.dst) * FLOOR;
    people.add(p.look, w.x, y + (w.car ? .1 : .01), -w.d, w.turn, w.pose, w.step, w.car ? .9 : .6);
    if (t < p.drop + 1.2) tag(p.dst, colors[p.car], w.x, y + 1.42, -w.d, .3);
  }
  if (run.sensors) for (let i = 0; i < E; i++) {      // "!" above an elevator with a problem
    const state = stateOf(i), now = run.sensors.alerts.some(a => a[1] === i && a[0] <= t && t < a[0] + 4);
    if (state !== "ok" || now) tag(60, state === "stopped" ? BAD : WARN, shaftX(i), carAt(i, t) * FLOOR + 2.05, .35, .72);
  }
  T.tags.count = n; T.tags.instanceMatrix.needsUpdate = true; T.tags.geometry.attributes.number.needsUpdate = true; if (T.tags.instanceColor) T.tags.instanceColor.needsUpdate = true;
}
const NUMBER = new THREE.Color("#8fe6ff"), BAD = new THREE.Color("#ff3b3b"), WARN = new THREE.Color("#ffc545");

// ---------- camera ----------
let flight = null, view = "front", rider = 0, riderY = null;
function views() {
  const h = N * FLOOR, far = Math.max(50, (h + 13) * 1.75, (halfW * 2 + 20) * 1.15 / Math.min(1.6, camera.aspect) * 1.0);
  return { front: [[0, h * .55 + 4, far], [0, h * .5 + .6, 0]], street: [[9, 2.1, 30], [-1, 6.5, 0]], sky: [[38, h + 34, 58], [0, h * .42, 4]], side: [[-46, h * .7 + 5, 34], [0, h * .45, -3]], close: [[2.5, 3.2, 10.5], [0, 2.6, -1]] };
}
function fly(name, now) {
  if (name === "ride") {           // every press goes to the next elevator
    rider = view === "ride" ? (rider + 1) % E : 0; const x = shaftX(rider), y = carAt(rider, t) * FLOOR;
    views.ride = [[x + 1.4, y + 1.7, 6.4], [x, y + .85, -2]];
  }
  view = name; controls.autoRotate = false;
  const [p, q] = name === "ride" ? views.ride : views()[name];
  if (now) { camera.position.set(...p); controls.target.set(...q); controls.update(); flight = null; }
  else flight = { k: 0, p0: camera.position.clone(), q0: controls.target.clone(), p1: new THREE.Vector3(...p), q1: new THREE.Vector3(...q) };
  ui();
}
function moveCamera(dt) {
  if (flight) {
    flight.k = Math.min(1, flight.k + dt / 1.7); const k = ease(ease(flight.k));
    camera.position.lerpVectors(flight.p0, flight.p1, k); controls.target.lerpVectors(flight.q0, flight.q1, k);
    if (flight.k >= 1) flight = null;
  }
  if (view === "ride" && run) {     // move the camera together with the elevator
    const y = carAt(rider % E, t) * FLOOR, move = riderY === null ? 0 : y - riderY; riderY = y;
    if (flight) { flight.p1.y += move; flight.q1.y += move; } else { camera.position.y += move; controls.target.y += move; }
  } else riderY = null;
  controls.update(dt);
  controls.target.x = clamp(controls.target.x, -40, 40); controls.target.y = clamp(controls.target.y, .5, 80); controls.target.z = clamp(controls.target.z, -20, 40);
  if (camera.position.y < .8) camera.position.y = .8;
}

// ---------- buttons ----------
function stats() {
  let n = 0, s = 0;
  for (const p of folk) if (t >= p.drop) { n++; s += p.drop - p.call; }
  const q = Math.floor(t);
  setText("clock", String(Math.floor(q / 60)).padStart(2, "0") + ":" + String(q % 60).padStart(2, "0")); setText("arr", n + " / " + folk.length); setText("avg", (n ? (s / n).toFixed(1) : "0") + " s");
}
function press(attribute, value) { document.querySelectorAll(`[data-${attribute}]`).forEach(b => b.setAttribute("aria-pressed", b.dataset[attribute] === String(value))); }
function ui() {
  setText("play", playing ? "Pause" : "Play"); $("fo").value = want.N; $("eo").value = want.E;
  $("f-").disabled = want.N <= 2; $("f+").disabled = want.N >= 40; $("e-").disabled = want.E <= 1; $("e+").disabled = want.E >= 8;
  press("s", speed); press("m", mode); press("p", pattern); press("v", controls.autoRotate ? "auto" : view);
}
// Ask Python to run the simulation. "want" is what the user asked for, until the answer arrives
let asked = 0;
async function start(first) {
  const me = ++asked;
  $("wait").textContent = "Python is running the simulation…"; $("wait").hidden = false; ui();
  try {
    const answer = await fetch(`${location.pathname.includes("/3d/") ? "../" : ""}run?floors=${want.N}&elevators=${want.E}&method=${mode}&pattern=${pattern}${options()}`);
    if (!answer.ok) throw Error(answer.status);
    const data = await answer.json(); if (me !== asked) return;
    const changed = !run || data.floors !== N || data.elevators !== E;
    run = data; N = want.N = data.floors; E = want.E = data.elevators; halfW = E * CELL / 2 + END_W; t = 0; doors = [];
    plan(); if (changed) { buildTower(); if (!first && view !== "free") { rider = Math.min(rider, E - 1); fly(view); } }
    world.setTime(pattern); ui(); $("wait").hidden = true;
  } catch (e) {
    if (me === asked) { $("wait").hidden = false; $("wait").textContent = "No answer from Python. Is the program still running in the Terminal?"; console.error(e); }
  }
}
$("play").onclick = () => { playing = !playing; ui(); }; $("again").onclick = () => { t = 0; playing = true; ui(); };
const change = f => () => { f(); start(); };
$("f-").onclick = change(() => want.N--); $("f+").onclick = change(() => want.N++); $("e-").onclick = change(() => want.E--); $("e+").onclick = change(() => want.E++);
document.querySelectorAll("[data-s]").forEach(b => { b.onclick = () => { speed = +b.dataset.s; ui(); }; });
document.querySelectorAll("[data-m]").forEach(b => { b.onclick = () => { mode = b.dataset.m; start(); }; });
document.querySelectorAll("[data-p]").forEach(b => { b.onclick = () => { pattern = b.dataset.p; start(); }; });
document.querySelectorAll("[data-v]").forEach(b => { b.onclick = () => { if (b.dataset.v === "auto") { controls.autoRotate = !controls.autoRotate; flight = null; ui(); } else fly(b.dataset.v); }; });
controls.addEventListener("start", () => { flight = null; controls.autoRotate = false; if (view !== "ride") view = "free"; ui(); });
$("sound").onclick = async () => {
  $("sound").textContent = "Sound: …";
  try { const on = await sound.toggle(); $("sound").textContent = on ? "Sound: on" : "Sound: off"; $("sound").setAttribute("aria-pressed", on); }
  catch (e) { $("sound").textContent = "No sound"; console.error(e); }
};
addEventListener("resize", resize);

// ---------- the loop ----------
let last = 0, frame = 16, slow = 0, count = 0;
function watchSpeed(ms) {
  if (ms > 400 || document.hidden) return;
  frame += (ms - frame) * .04; slow = frame > 27 ? slow + 1 : 0;
  if (slow > 45 && quality > 0) { quality--; slow = 0; frame = 16; resize(); }
}
function step(dt) {
  if (playing) t = Math.min(run.end + 12, t + dt * speed);
  at += dt; world.clock.value = at;
  world.moveTime(dt); moveCamera(dt);
  people.begin(); drawTower(dt); moveCrowd(dt); people.end(); people.light.value = .1 + 1.1 * world.now.night;
  world.moveCars(dt); const event = world.moveTrain(dt); world.moveHolograms(at); world.moveRain(camera);
  world.fade(camera, N * FLOOR, dt);
  const distance = camera.position.distanceTo(controls.target);
  if (event) sound.play(event, (event === "train" ? .85 : .4) * clamp(1.25 - distance / 130, .25, 1));
  sound.update(camera.position.y, distance, Math.min(1, world.now.night * 1.6));
}
function render() {
  const q = QUALITY[quality];
  renderer.shadowMap.enabled = q.shadow > 0; if (q.shadow && count % q.shadow === 0) renderer.shadowMap.needsUpdate = true;
  world.sky.position.copy(camera.position);
  world.notInMirror = [tower.tags, tower.glass, tower.doorGlass, ...(quality < 3 ? people.meshes : [])];
  world.drawMirror(camera, q.mirror);
  bloom.strength = world.now.bloom; composer.render(); count++;
}
function loop(now) {
  const ms = now - last, dt = clamp(ms / 1000, 0, .1); last = now;
  watchSpeed(ms); step(dt); render(); stats(); showPanels();
  requestAnimationFrame(loop);
}
async function main() {
  const [files, bin] = await Promise.all([fetch(DAY + "/models.json").then(r => r.json()), fetch(DAY + "/models.bin").then(r => r.arrayBuffer())]);
  SIGNS.push(...files.signs);
  world = new World(renderer, scene, files, bin, DAY); people = new People(scene, files.people, a => world.read(a)); sound = new Sound(DAY + "/sound");
  makeCrowd(); resize(); await start(true);
  if (!run) throw Error("no simulation");
  fly("front", true); await Promise.all(world.waitFor);
  step(.016); render(); $("msg").remove(); requestAnimationFrame(n => { last = n; loop(n); });
}
main().catch(e => { $("msg").textContent = "Could not start: " + e.message; console.error(e); });
