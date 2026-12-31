// The live events: fire and repair, and what all the events share. The big disasters are in disasters.js. Python calculated what the elevators and the passengers do
// (run.emergencies and run.repairs). This file shows it: teams, trucks, smoke and fire.
const NEAR = 15.0;                       // where the trucks stop, in front of the tower
const between = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

// ---------- shapes made of simple parts ----------
// parts: { box: [x, y, z, w, h, d] } or { side: [[x, y], ...], w } or { wheel: [x, z, radius, width] }, with a color. lamp: it shines
function shape(parts) {
  const v = [], n = [], paint = [];
  for (const p of parts) {
    let g;
    if (p.box) { const [x, y, z, w, h, d] = p.box; g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); }
    if (p.side) {
      const s = new THREE.Shape(p.side.map(([x, y]) => new THREE.Vector2(x, y))), b = p.bevel ?? .07;
      g = new THREE.ExtrudeGeometry(s, { depth: p.w - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, steps: 1 }); g.translate(0, 0, -p.w / 2 + b + (p.z ?? 0));
    }
    if (p.wheel) { const [x, z, r, w, k = 1] = p.wheel; g = new THREE.CylinderGeometry(r * k, r * k, w, 20); g.rotateX(Math.PI / 2); g.translate(x, r, z); }
    if (p.tube) { const [a, b, r] = p.tube, A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A); g = new THREE.CylinderGeometry(r, r, d.length(), 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(...A.add(B).multiplyScalar(.5).toArray()); }
    if (g.index) g = g.toNonIndexed();
    v.push(...g.attributes.position.array); n.push(...g.attributes.normal.array);
    const c = new THREE.Color(p.color), to = x => Math.round(Math.sqrt(x) * 255);
    for (let i = 0; i < g.attributes.position.count; i++) paint.push(to(c.r), to(c.g), to(c.b), p.lamp ? 0 : 60);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute("paint", new THREE.BufferAttribute(new Uint8Array(paint), 4, true));
  return g;
}
const wheels = (xs, r, z = .98) => xs.flatMap(x => [-1, 1].flatMap(s => [{ wheel: [x, s * z, r, .3], color: "#0c0c0f" }, { wheel: [x, s * (z + .15), r, .03, .56], color: "#a4abb3" }, { wheel: [x, s * (z + .17), r, .03, .2], color: "#4a4f56" }]));
const windows = (list, z) => list.flatMap(([x, y, w, h]) => [-1, 1].map(s => ({ box: [x, y, s * z, w, h, .03], color: "#0e161f" })));
const ladder = (length, wide) => [...[-1, 1].map(s => ({ box: [length / 2, 0, s * wide, length, .16, .07], color: "#d5dae0" })), ...[-1, 1].map(s => ({ box: [length / 2, .34, s * wide, length, .06, .05], color: "#d5dae0" })),
  ...Array.from({ length: Math.round(length / .42) }, (_, i) => ({ box: [.2 + i * .42, 0, 0, .06, .06, wide * 2], color: "#aeb6be" }))];

const VEHICLES = {
  ambulance: { length: 5.8, high: 2.9, team: TEAMS.medic, text: ["救急", "AMBULANCE"], textAt: [-1.1, 1.75, 1.1, 2.9, .72], parts: () => [
    { side: [[-2.85, .5], [2.75, .5], [2.8, 1.25], [2.15, 1.5], [1.5, 2.4], [1.1, 2.75], [-2.8, 2.75]], w: 2.1, color: "#f4f6f8" }, { box: [0, 1.12, 0, 5.62, .24, 2.14], color: "#d3151b" }, { box: [0, .5, 0, 5.4, .22, 1.95], color: "#1a1c20" },
    ...windows([[1.45, 1.8, .8, .55], [.1, 2.3, 1.3, .4]], 1.06), { side: [[2.21, 1.52], [1.58, 2.3], [1.54, 2.24], [2.15, 1.47]], w: 1.85, bevel: .02, color: "#0e161f" }, ...wheels([-1.8, 1.85], .43),
    { box: [2.86, .95, -.72, .06, .2, .34], color: "#fff6dc", lamp: true }, { box: [2.86, .95, .72, .06, .2, .34], color: "#fff6dc", lamp: true }, { box: [-2.9, 1.5, -.9, .05, .5, .16], color: "#ff2018", lamp: true }, { box: [-2.9, 1.5, .9, .05, .5, .16], color: "#ff2018", lamp: true }, { box: [.9, 2.86, 0, .5, .16, 1.7], color: "#2a2d33" } ],
    lights: [[.9, 3, -.6, "#ff2020"], [.9, 3, .6, "#ff2020"], [-2.7, 2.8, -.9, "#ff2020"], [-2.7, 2.8, .9, "#ff2020"]] },
  repair: { length: 5.6, high: 2.72, team: TEAMS.repair, text: ["修理", "ELEVATOR REPAIR"], textAt: [-.9, 1.75, 1.07, 2.9, .72], parts: () => [
    { side: [[-2.7, .5], [2.75, .5], [2.8, 1.25], [2.1, 1.5], [1.4, 2.35], [-2.65, 2.4]], w: 2.05, color: "#f1f3f5" }, { box: [0, .78, 0, 5.52, .2, 2.09], color: "#f07818" }, { box: [0, .5, 0, 5.3, .22, 1.9], color: "#1a1c20" },
    ...windows([[1.35, 1.72, .8, .5]], 1.03), { side: [[2.16, 1.52], [1.48, 2.26], [1.44, 2.2], [2.1, 1.47]], w: 1.8, bevel: .02, color: "#0e161f" }, ...wheels([-1.75, 1.8], .42),
    { box: [2.86, .95, -.72, .06, .2, .34], color: "#fff6dc", lamp: true }, { box: [2.86, .95, .72, .06, .2, .34], color: "#fff6dc", lamp: true }, { box: [-2.76, 1.1, -.85, .05, .4, .16], color: "#ff2018", lamp: true }, { box: [-2.76, 1.1, .85, .05, .4, .16], color: "#ff2018", lamp: true },
    ...ladder(3.8, .24).map(p => ({ ...p, box: [p.box[0] - 2.4, p.box[1] + 2.62, p.box[2] + .5, ...p.box.slice(3)] })), { box: [.9, 2.55, 0, .3, .12, 1.3], color: "#2a2d33" } ], lights: [[.9, 2.68, -.45, "#ffa21a"], [.9, 2.68, .45, "#ffa21a"]] },
  fire: { length: 8.6, high: 3.2, team: TEAMS.fire, text: ["消防", "FIRE"], textAt: [-.3, 1.55, 1.2, 3, .78], parts: () => [
    { side: [[2.2, .6], [4.25, .6], [4.3, 1.5], [4.05, 2.75], [2.2, 2.8]], w: 2.3, color: "#d3151b" }, { side: [[-4.2, .6], [2.05, .6], [2.05, 2.3], [-4.2, 2.3]], w: 2.3, color: "#d3151b" }, { box: [0, .98, 0, 8.5, .22, 2.34], color: "#f4f6f8" }, { box: [0, .55, 0, 8.2, .3, 2.1], color: "#17191d" },
    ...windows([[3.3, 2.15, 1.3, .72]], 1.16), { side: [[4.34, 1.6], [4.13, 2.6], [4.06, 2.6], [4.27, 1.6]], w: 2.0, bevel: .02, color: "#0e161f" }, ...windows([[-2.9, 1.65, 1.6, .9], [1.45, 1.65, .8, .9]], 1.155).map(p => ({ ...p, color: "#b9c1c8" })),
    ...wheels([-2.9, -1.75, 3.1], .5, 1.02), { box: [4.36, 1.0, -.8, .06, .24, .4], color: "#fff6dc", lamp: true }, { box: [4.36, 1.0, .8, .06, .24, .4], color: "#fff6dc", lamp: true }, { box: [-4.28, 1.4, -.95, .05, .5, .2], color: "#ff2018", lamp: true }, { box: [-4.28, 1.4, .95, .05, .5, .2], color: "#ff2018", lamp: true },
    { box: [3.1, 2.98, 0, .5, .16, 1.9], color: "#2a2d33" }, { box: [-2.6, 2.5, 0, 1.6, .4, 1.6], color: "#8f979f" } ], lights: [[3.1, 3.14, -.7, "#ff2020"], [3.1, 3.14, .7, "#ff2020"], [-4.1, 2.5, -.9, "#ff2020"], [-4.1, 2.5, .9, "#ff2020"]], ladder: [-2.6, 2.95] },
  rescue: { length: 7.2, high: 3, team: TEAMS.rescue, text: ["救助", "RESCUE"], textAt: [-1.2, 1.75, 1.2, 3.2, .8], parts: () => [
    { side: [[1.7, .6], [3.5, .6], [3.55, 1.4], [3.2, 2.5], [1.7, 2.55]], w: 2.2, color: "#f1f4f7" }, { side: [[-3.5, .6], [1.6, .6], [1.6, 2.75], [-3.5, 2.75]], w: 2.3, color: "#2558b8" }, { box: [0, 1.05, 0, 7.05, .2, 2.34], color: "#ff7a1c" }, { box: [0, .55, 0, 6.9, .3, 2.05], color: "#17191d" },
    ...windows([[2.6, 1.95, 1.1, .66]], 1.12), { side: [[3.6, 1.5], [3.29, 2.35], [3.22, 2.35], [3.53, 1.5]], w: 1.9, bevel: .02, color: "#0e161f" }, ...wheels([-2.2, 2.55], .5, 1.02),
    { box: [3.61, 1.0, -.76, .06, .22, .38], color: "#fff6dc", lamp: true }, { box: [3.61, 1.0, .76, .06, .22, .38], color: "#fff6dc", lamp: true }, { box: [-3.6, 1.3, -.95, .05, .5, .2], color: "#ff2018", lamp: true }, { box: [-3.6, 1.3, .95, .05, .5, .2], color: "#ff2018", lamp: true }, { box: [2.5, 2.68, 0, .4, .14, 1.8], color: "#2a2d33" } ],
    lights: [[2.5, 2.82, -.65, "#3a6cff"], [2.5, 2.82, .65, "#ff2020"], [-3.4, 2.92, -.9, "#3a6cff"], [-3.4, 2.92, .9, "#ff2020"]] },
};

function sticker([big, small], w, h, dark) {
  const c = document.createElement("canvas"); c.width = 768; c.height = Math.round(768 * h / w); const g = c.getContext("2d");
  g.textBaseline = "middle"; g.fillStyle = dark ? "#c0201c" : "#fff"; g.strokeStyle = dark ? "#fff0" : "#0009"; g.lineWidth = 6;
  const font = '"Hiragino Sans","Yu Gothic","Noto Sans CJK JP","Avenir Next",sans-serif';
  g.font = `800 150px ${font}`; g.strokeText(big, 10, c.height / 2); g.fillText(big, 10, c.height / 2); const x = 28 + g.measureText(big).width; g.font = `800 92px ${font}`; g.strokeText(small, x, c.height / 2, 750 - x); g.fillText(small, x, c.height / 2, 750 - x);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2 });
}

class Vehicle {
  constructor(kind, parent) {
    const V = this.info = VEHICLES[kind]; this.kind = kind; this.group = new THREE.Group(); parent.add(this.group);
    this.material = world.painted({ roughness: .3, metalness: .25, envMapIntensity: 1 });
    const body = new THREE.Mesh(shape(V.parts()), this.material); body.castShadow = body.receiveShadow = true; this.group.add(body);
    const [x, y, z, w, h] = V.textAt, text = sticker(V.text, w, h, kind === "repair" || kind === "ambulance");
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), text); m.position.set(x, y, s * (z + .02)); if (s < 0) m.rotation.y = Math.PI; this.group.add(m); }
    if (V.ladder) {
      this.arm = new THREE.Group(); this.arm.rotation.order = "YXZ"; this.arm.position.set(...V.ladder, 0); this.group.add(this.arm);
      this.steps = [0, 1].map(i => { const m = new THREE.Mesh(shape(ladder(6.2, i ? .3 : .42)), this.material); m.castShadow = true; this.arm.add(m); return m; });
    }
  }

  // It comes from the left, stops at x0 at the time "arrive", and goes on at the time "leave"
  move(t, x0, arrive, leave, z = NEAR) {
    const V = 11.5, way = s => s < 3 ? V * s * s / 6 : V * (s - 1.5);        // 3 seconds to brake or to speed up
    const x = x0 - way(Math.max(0, arrive - t)) + way(Math.max(0, t - leave));
    this.group.visible = x > -110 && x < 110; this.group.position.set(x, .02, z); this.moving = this.group.visible && x !== x0;
    return x;
  }
}

// ---------- smoke and dust: the graphics card calculates every cloud from its age ----------
const NOISE = `float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+4.)*.3+noise(p*4.3+9.)*.15;}`;
class Clouds {
  static time = { value: 0 }; static light = { value: new THREE.Color() };
  constructor(parent, list) {       // list: { at: [x, y, z], born, go: [x, y, z], life, size: [from, to], alpha, color }
    const g = new THREE.PlaneGeometry(1, 1), n = list.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 4), color = new Float32Array(n * 3);
    list.forEach((p, i) => { a.set([...p.at, p.born], i * 4); b.set([...p.go, p.life], i * 4); c.set([...p.size, p.alpha, rnd(i + 3) * 50], i * 4); color.set(new THREE.Color(p.color).toArray(), i * 3); });
    for (const [name, data, k] of [["at", a, 4], ["go", b, 4], ["look", c, 4], ["tint", color, 3]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(data, k));
    this.mesh = new THREE.InstancedMesh(g, Clouds.material ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: Clouds.time, light: Clouds.light },
      vertexShader: `uniform float time;attribute vec4 at,go,look;attribute vec3 tint;varying vec2 u;varying vec4 k;varying vec3 c;
        void main(){float age=(time-at.w)/go.w;u=uv;c=tint;k=vec4(age,look.z,look.w,0.);if(age<0.||age>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
          vec3 p=at.xyz+go.xyz*go.w*(1.-exp(-2.6*age))/2.6;float s=mix(look.x,look.y,1.-pow(1.-age,2.));float r=look.w+age*1.2;vec2 q=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy;
          p.y=max(p.y,s*.22);k.w=q.y;vec4 v=viewMatrix*vec4(p,1.);v.xy+=q*s;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform vec3 light;varying vec2 u;varying vec4 k;varying vec3 c;${NOISE}
        void main(){float d=length(u-.5)*2.,n=fbm(u*3.2+k.z+k.x*1.5);float a=(1.-smoothstep(.25,1.,d+(.5-n)*1.1))*k.y*smoothstep(0.,.08,k.x)*(1.-smoothstep(.5,1.,k.x));if(a<.004)discard;
          gl_FragColor=vec4(c*light*(.55+.7*n+.45*k.w),a);}` }), n);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; parent.add(this.mesh);
    this.from = Math.min(...list.map(p => p.born)); this.to = Math.max(...list.map(p => p.born + p.life));
  }
  show(t) { this.mesh.visible = t > this.from && t < this.to; }
}

// ---------- one emergency or repair on the page ----------
class LiveEvent {
  constructor(data) { this.data = data; const kind = data.kind ?? "break", time = data.kind ? data.start : data.call; this.seed = fired.filter(f => f.kind === kind && f.time <= time + .2).at(-1)?.seed ?? 1; this.group = new THREE.Group(); scene.add(this.group); this.clouds = []; this.water = { fire: 0 }; this.vehicle = null; this.glow = []; }
  smoke(list) { this.clouds.push(new Clouds(this.group, list)); }
  update(t) { for (const c of this.clouds) c.show(t); }
  sounds() { return {}; }
  walk(path, t) {             // path: walks from walkPath. The person stands at the end of the last walk
    let at = null;
    for (const w of path) { if (t < w.t0) break; at = w.at(t); }
    return at;
  }
  person(team, path, t, idle, hidden) {
    const p = this.walk(path, t); if (!p || hidden) return null;
    people.add(team.look, p.x, p.y ?? .02, p.z, p.moving ? p.turn : idle?.turn ?? p.turn, p.moving ? (p.fast ? "run" : "walk") : idle?.pose ?? "stand", p.step, .5, 1);
    return p;
  }
  remove() {
    scene.remove(this.group);
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && o.material !== Clouds.material) { o.material.map?.dispose(); o.material.dispose(); } });
  }
}

// Things on the street that people have to walk around: ellipses { x, z, c, s: the direction, a, b: half sides }
let obstacles = [];
function findObstacles(events) {
  obstacles = ENTRANCES.map(([x, z], i) => ({ x, z, c: 1, s: 0, a: 4.9, b: 2.35, entrance: i }));
  for (const c of world.cars) { const o = world.carMove ? world.carMove(c) : null; if ((o || !world.carMove) && !o?.gone && Math.abs(c.x) < 90 && !(o?.y > 1.5)) { const a = o?.turn ?? 0; obstacles.push({ x: c.x + (o?.x ?? 0), z: c.z, c: Math.cos(a), s: -Math.sin(a), a: c.truck ? 6.6 : 3.7, b: c.truck ? 2.2 : 1.8 }); } }
  for (const e of events.list) if (!e.sleeping && e.group.visible) { for (const v of [e.vehicle, ...(e.vehicles ?? [])]) if (v?.group.visible) obstacles.push({ x: v.group.position.x, z: v.group.position.z, c: 1, s: 0, a: (v.info.length ?? 7) * .68, b: 1.95 }); for (const h of e.craters ?? []) if (h.r > .5) obstacles.push({ x: h.x, z: h.z, c: 1, s: 0, a: h.r * 1.3, b: h.r * 1.3 }); }
}
// Move this point out of the obstacles, to the left or to the right of the way dx, dz
function avoid(x, z, dx, dz, own) {
  for (let turn = 0, moved = true; moved && turn < 4; turn++) { moved = false; for (const o of obstacles) {
    const X = x - o.x, Z = z - o.z; if (X * X + Z * Z > o.a * o.a || o.entrance === own && own !== undefined) continue;
    const u = (X * o.c + Z * o.s) / o.a, v = (-X * o.s + Z * o.c) / o.b, r = u * u + v * v; if (r >= 1) continue;
    let gu = (dx * o.c + dz * o.s) / o.a, gv = (-dx * o.s + dz * o.c) / o.b, L = Math.hypot(gu, gv); let nu, nv;
    if (L < 1e-6) { const k = 1 / Math.sqrt(Math.max(r, 1e-4)); nu = u * k; nv = v * k; } else { gu /= L; gv /= L; const along = u * gu + v * gv, side = -u * gv + v * gu, out = (side < 0 ? -1 : 1) * Math.sqrt(Math.max(0, 1 - along * along)); nu = along * gu - out * gv; nv = along * gv + out * gu; }
    x = o.x + (nu * o.a * o.c - nv * o.b * o.s) * 1.001; z = o.z + (nu * o.a * o.s + nv * o.b * o.c) * 1.001; moved = true;
  } }
  return [x, z];
}
// How deep is the stairs here? 0 on the street
function stairsAt(x, z) { for (const [ex, ez, way] of ENTRANCES) { const k = (x - ex) * way; if (Math.abs(z - ez) < 1.5 && k > -2.6 && k < 8) return Math.min(1, (k + 2.6) / 5.4) * 3.15; } return 0; }

// A walk along some points [x, z], from the time t0 with this speed (metres per second)
function walkPath(points, t0, v = 1.7, y = .02, own) {        // own: the stairs at the end of this way
  const length = [0]; for (let i = 1; i < points.length; i++) length.push(length[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const L = length.at(-1), t1 = t0 + L / v;
  return { t0, t1, at(t) {
    const s = clamp((t - t0) * v, 0, L); let i = 1; while (i < points.length - 1 && length[i] < s) i++;
    const [ax, az] = points[i - 1], [bx, bz] = points[i] ?? points[i - 1], k = clamp((s - length[i - 1]) / Math.max(.001, length[i] - length[i - 1]), 0, 1);
    let x = mix(ax, bx, k), z = mix(az, bz, k); if (z > 4.5) [x, z] = avoid(x, z, bx - ax, bz - az, i > 1 ? own : undefined);
    return { x, z, y, turn: Math.atan2(bx - ax, bz - az), step: s, moving: s < L && t > t0, fast: v > 2.4 };
  } };
}

// ---------- repair ----------
class RepairEvent extends LiveEvent {
  constructor(data) {
    super(data); const { call, start, end, car } = data, x = shaftX(car), px = Math.min(-9.5, -halfW + 1);
    this.x0 = px; this.arrive = start - 13; this.vehicle = new Vehicle("repair", this.group);
    const outside = k => [px - .5 + k, NEAR - 1.6], inX = x - .3, d = [2.35, 1.05];
    this.team = [0, 1].map(i => [walkPath([outside(i * 1.4), [px + 2 + i, 9], [x + (i ? .55 : 0), 3], i ? [x + .55, -d[1]] : [x, .5]], start - 12 + i * .5, 2.4), ...(i ? [] : [walkPath([[x, .5], [x, -1.2], [inX, -d[0]]], start - 1, 1.4, .1)]),
      walkPath(i ? [[x + .55, -d[1]], [x + .55, 3], [px + 3, 9], outside(1.4)] : [[inX, -d[0]], [x, -1.2], [x, 3], [px + 2, 9], outside(0)], end + .3 + i * .4, 2.0)]);
    this.leave = Math.max(...this.team.map(p => p.at(-1).t1)) + 1.5; this.until = this.leave + 13;
    const pressed = fired.filter(f => f.kind === "break" && f.detail === NAMES[car] && f.time <= call); this.start = pressed.at(-1)?.time ?? call;
  }
  update(t) {
    super.update(t); this.vehicle.move(t, this.x0, this.arrive, this.leave);
    const { start, end } = this.data, work = t > start && t < end;
    if (t > this.arrive && t < this.leave - 1) this.team.forEach((path, i) => this.person(TEAMS.repair, path, t, { turn: i ? AWAY - .5 : AWAY, pose: work && (Math.floor(t / 2.5) + i) % 3 ? "phone" : "stand" }, t > path.at(-1).t1));
    if (work && Math.sin(at * 31) * Math.sin(at * 7.3) > .25) this.glow.push([shaftX(this.data.car) - .25, carAt(this.data.car, t) * FLOOR + 1.0, -2.0, .9, SPARK]);
  }
  sounds(t) { return { tools: t > this.data.start && t < this.data.end ? .3 : 0, "alarm-break": t > this.data.call && t < this.data.start - 4 ? .8 : 0 }; }
  text(t) {
    const { call, start, end, car } = this.data, name = "Elevator " + NAMES[car];
    if (t < call) return [name + " shakes", "The sensors measure the vibration."];
    if (t < start) return [name + " is broken", "The repair team is on the way. New passengers go to the other elevators."];
    if (t < end) return [name + " is being repaired", Math.ceil(end - t) + " s left"];
    return t < end + 8 ? [name + " works again", "It takes new passengers."] : null;
  }
  place() { const x = shaftX(this.data.car); return [[x + 5, 3.4, 13], [x - 1, 1.6, 0]]; }
}
const SPARK = new THREE.Color("#bfe4ff").multiplyScalar(2);

// ---------- fire ----------
class FireEvent extends LiveEvent {
  constructor(data) {
    super(data); const s = this.start = data.start, F = this.y = data.floor * FLOOR, way = this.way = rnd(this.seed) < .5 ? -1 : 1, fx = this.fx = way * (E * CELL / 2 + END_W / 2), below = (data.floor - 1) * FLOOR, cx = shaftX(data.car);
    this.arrive = s + 12; this.x0 = way > 0 ? Math.min(2, fx - 5) : -1; this.vehicle = new Vehicle("fire", this.group);
    const puffs = 460;
    this.smoke(Array.from({ length: puffs }, (_, i) => {
      const born = s + 1 + (data.out + 9 - s) * i / puffs, late = between(born, data.up + 8, data.out + 5);       // first dark, later white steam
      return { at: [fx + (rnd(i) - .5) * 3.4, F + 1.3 + rnd(i + 9) * .6, .4], born, go: [way * (1.6 + rnd(i + 5) * 1.8), 3.6 + rnd(i + 7) * 1.8, .7 + rnd(i + 3)], life: 11 + rnd(i) * 6, size: [1.8, 8 + rnd(i + 2) * 6], alpha: .66 - .3 * late, color: late > .3 ? "#a9abb2" : ["#5a5354", "#6a6264", "#484244"][i % 3] };
    }));
    this.flames = flames(this.group, fx, F, .8); this.soot = new THREE.Mesh(new THREE.PlaneGeometry(END_W - .1, FLOOR - .1), new THREE.MeshBasicMaterial({ color: "#050303", transparent: true, depthWrite: false })); this.soot.position.set(fx, F + FLOOR / 2, .05); this.soot.renderOrder = 4; this.group.add(this.soot);
    this.light = new THREE.PointLight("#ff7a2a", 0, 26, 1.6); this.light.position.set(fx, F + 1.2, 3); this.group.add(this.light);
    this.jets = [jet(this.group), jet(this.group)];
    // the team: from the truck into the elevator, up, over the stairs to the fire, and back
    const near = way * (E * CELL / 2 - .2), left = -way * (halfW - .6);
    this.team = [0, 1, 2, 3].map(i => {
      const o = (i % 2 - .5) * .75, z = 1.1 + (i > 1) * .6, inside = [cx + o * .7, -2.3 - (i > 1) * .5], out = [this.x0 + i * .9 - 1, NEAR - 1.7];
      return { up: [walkPath([out, [cx + o, 6], [cx + o, z]], this.arrive + 1.2 + i * .4, 2.7), walkPath([[cx + o, z], [cx + o * .6, -1.2], inside], data.enter + .2 + i * .25, 1.7)],
        floor: [walkPath([inside, [cx, -1.1], [left, -.75]], data.up + i * .35, 2.7, below + .02)],
        work: [walkPath([[left, -.75], [near - way * ((i % 2) * .85 + (i > 1) * 1.1), -.55 - (i % 2) * .35]], data.up + 1 + Math.abs(cx - left) / 2.7 + 1.6 + i * .4, 2.7, F + .02), walkPath([[near - way * ((i % 2) * .85 + (i > 1) * 1.1), -.55 - (i % 2) * .35], [left, -.75]], data.out + 1 + i * .3, 2.7, F + .02)],
        back: [walkPath([[left, -.75], [cx, -1.1], inside], data.out + 1 + Math.abs(near - left) / 2.7 + 1.4 + i * .3, 2.7, below + .02)],
        home: [walkPath([inside, [cx + o * .6, -1.2], [cx + o, 4], out], data.down + 1 + i * .3, 2)] };
    });
    this.sprayFrom = Math.max(...this.team.map(p => p.work[0].t1)); this.leave = Math.max(...this.team.map(p => p.home[0].t1)) + 2; this.until = this.leave + 14;
  }
  update(t) {
    super.update(t); const d = this.data, x = this.vehicle.move(t, this.x0, this.arrive, this.leave), F = this.y;
    // the ladder comes up and turns to the fire
    const up = ease(between(t, this.arrive + 1, this.arrive + 7)) * (1 - ease(between(t, d.out + 3, d.out + 10))), arm = this.vehicle.arm, bx = this.x0 + VEHICLES.fire.ladder[0];
    const turn = Math.atan2(NEAR - 3, this.fx - bx), high = clamp(Math.atan2(F - 2.5, Math.hypot(NEAR - 4, this.fx - bx)), .35, 1.15);
    arm.rotation.set(0, turn * up, high * up); this.vehicle.steps[1].position.set(5.2 * up, .12, 0); this.vehicle.group.updateMatrixWorld();
    const tip = this.vehicle.steps[1].localToWorld(new THREE.Vector3(6.2, .3, 0)), goal = new THREE.Vector3(this.fx, F + .9, .1);
    const outside = between(t, this.arrive + 7, this.arrive + 8.5) * (1 - between(t, d.out - 1, d.out)), inside = between(t, this.sprayFrom, this.sprayFrom + 1) * (1 - between(t, d.out, d.out + .6));
    this.jets[0].aim(tip, goal, Math.min(5, tip.distanceTo(goal) * .13), outside, .5); this.jets[1].aim(new THREE.Vector3(this.way * (E * CELL / 2 - .15), F + .85, -.5), goal.clone().setZ(-.6), .15, inside, .22);
    const power = this.power = ease(between(t, d.start, d.start + 9)) * (1 - .3 * between(t, this.arrive + 8, d.up + 8)) * (1 - ease(between(t, this.sprayFrom, d.out)));
    this.flames.power.value = power; this.flames.mesh.visible = power > .01; this.light.intensity = power * (90 + 40 * Math.sin(at * 17) * Math.sin(at * 5.1)); this.soot.material.opacity = .82 * between(t, d.start + 3, d.start + 20) * (1 - between(t, d.end - 3, d.end + 6));
    if (power > .02) this.glow.push([this.fx, F + 1.1, .7, 7 * power * (.9 + .1 * Math.sin(at * 13)), EMBER]);
    // the team
    const team = TEAMS.fire, show = (path, idle, from, to) => { if (t >= from && t < to) this.person(team, path, t, idle); };
    this.team.forEach((p, i) => {
      show(p.up, { turn: AWAY }, this.arrive + 1.2, d.enter + 3.4);
      if (t >= d.enter + 3.4 && t < p.floor[0].t0 || t >= p.back[0].t1 && t < p.home[0].t0) { const q = p.up[1].at(1e9); people.add(team.look, q.x, carAt(d.car, t) * FLOOR + .1, q.z, FRONT, "stand", 0, .7, 1); }
      show(p.floor, null, p.floor[0].t0, p.floor[0].t1); show(p.work, { turn: this.way > 0 ? RIGHT : LEFT, pose: i < 2 ? "phone" : "stand" }, p.work[0].t0, p.work[1].t1); show(p.back, null, p.back[0].t0, p.back[0].t1); show(p.home, null, p.home[0].t0, p.home[0].t1);
    });
    this.x = x;
  }
  sounds(t) { return { "alarm-fire": t < this.data.out ? .85 : 0, panic: t < this.data.start + 25 ? .22 : 0, "truck-siren": this.vehicle.moving && t < this.arrive ? .22 * between(Math.abs(this.x - this.x0), 130, 20) : 0, water: t > this.arrive + 7 && t < this.data.out ? .3 : 0, calm: t < this.data.end ? .4 : 1 }; }
  text(t) {
    const d = this.data;
    if (t < d.enter) return ["Fire on floor " + d.floor, "The elevators bring everybody to the lobby, and then stop. All the others take the stairs."];
    if (t < d.up) return ["Elevator " + NAMES[d.car] + ": only for firefighters", `They use a special key. It takes them to floor ${d.floor - 1}, one floor below the fire.`];
    if (t < d.out) return ["Fire on floor " + d.floor, "The firefighters put out the fire."];
    if (t < d.end) return ["The fire is out", "Last check. The elevators still wait."];
    return t < d.end + 8 ? ["It is safe again", "The elevators take passengers."] : null;
  }
  place() { const h = this.y; return [[this.fx + this.way * 13, h * .7 + 5, 27 + h * .35], [this.fx - this.way * 3, h * .62 + 1, 1]]; }
}
const EMBER = new THREE.Color("#ff6a1e").multiplyScalar(.55);

function flames(parent, x, y, bright = 1.15) {
  const n = 26, g = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), seed = new Float32Array(n), power = { value: 0 };
  for (let i = 0; i < n; i++) seed[i] = rnd(i + 60) * 40; g.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 1));
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: world.clock, power },
    vertexShader: "attribute float seed;uniform float power;varying vec2 u;varying float s;void main(){u=uv;s=seed;vec3 p=position;p.y*=.25+.75*power;p.x*=.5+.5*power;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}",
    fragmentShader: `uniform float time,power;varying vec2 u;varying float s;${NOISE}
      void main(){float n=fbm(vec2(u.x*2.6+s,u.y*1.7-time*1.5+s));float x=abs(u.x-.5+(n-.5)*.35*u.y)*2.;float f=(1.-u.y)*1.25-x*x*1.1+(n-.5)*1.5-.12;f=smoothstep(0.,.75,f)*smoothstep(0.,.06,u.y)*(1.-smoothstep(.85,1.,x));
        vec3 c=mix(vec3(1.,.09,.01),vec3(1.,.5,.08),smoothstep(.15,.6,f));c=mix(c,vec3(1.,.86,.4),smoothstep(.6,1.,f));gl_FragColor=vec4(c*f*${bright.toFixed(2)}*min(1.,power*2.),1.);}` }), n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const out = i > 14, w = 1 + rnd(i) * .9, h = out ? 1.6 + rnd(i + 4) * 1.5 : 1.1 + rnd(i + 4) * .8; m.makeScale(w, h, 1); m.setPosition(x + (rnd(i + 20) - .5) * (END_W - 1), y + (out ? .75 : .1), out ? .3 + rnd(i) * .5 : -.3 - rnd(i) * 1.6); mesh.setMatrixAt(i, m); }
  mesh.frustumCulled = false; mesh.renderOrder = 6; parent.add(mesh);
  return { mesh, power };
}

// Water: many drops on a curve from one point to another
function jet(parent) {
  const n = 260, g = new THREE.PlaneGeometry(1, 1), id = new Float32Array(n * 2); for (let i = 0; i < n; i++) id.set([i / n, rnd(i + 11)], i * 2);
  g.setAttribute("id", new THREE.InstancedBufferAttribute(id, 2));
  const U = { time: world.clock, a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, high: { value: 0 }, power: { value: 0 }, size: { value: .3 }, light: Clouds.light };
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
    vertexShader: `uniform float time,high,size,power;uniform vec3 a,b;attribute vec2 id;varying vec2 u;varying float k;vec3 way(float s){vec3 p=mix(a,b,s);p.y+=high*4.*s*(1.-s);return p;}
      void main(){u=uv;float s=fract(id.x+time*(.8+id.y*.1));k=s;vec3 r=vec3(fract(id.y*17.),fract(id.y*31.),fract(id.y*53.))-.5;vec3 p=way(s)+r*size*(.15+2.6*s*s);
        vec4 v=viewMatrix*vec4(p,1.),w=viewMatrix*vec4(way(s+.03),1.);vec2 d=w.xy-(viewMatrix*vec4(way(s),1.)).xy;d=length(d)>1e-4?normalize(d):vec2(1.,0.);
        vec2 q=vec2(position.x*size*(2.8-s),position.y*size*(.3+1.5*s));v.xy+=d*q.x+vec2(-d.y,d.x)*q.y;gl_Position=projectionMatrix*v;}`,
    fragmentShader: "uniform float power;uniform vec3 light;varying vec2 u;varying float k;void main(){float a=max(0.,1.-length(u-.5)*2.);gl_FragColor=vec4(vec3(.86,.93,1.)*(light*.9+.12),a*mix(.5,.16,k)*power);}" }), n);
  mesh.frustumCulled = false; mesh.renderOrder = 7; parent.add(mesh);
  return { aim(a, b, high, power, size) { U.a.value.copy(a); U.b.value.copy(b); U.high.value = high; U.power.value = power; U.size.value = size; mesh.visible = power > .01; } };
}

// ---------- all the events ----------
const KINDS = () => ({ fire: FireEvent, earthquake: QuakeEvent, tornado: TornadoEvent, tsunami: TsunamiEvent, volcano: VolcanoEvent, meteors: MeteorEvent, monster: MonsterEvent });
class Events {
  constructor() {
    this.list = []; this.beacons = world.buildings.filter(b => b.h > 24 && Math.hypot(b.x, b.z) < 130).map((b, i) => ({ x: b.x, y: b.h + 2, z: b.z, b, k: rnd(i) * 6 })).slice(0, 60);
    this.lights = lightPoints(420); scene.add(this.lights);
    this.last = 0; this.now = null; this.power = 0; this.kind = null; this.dark = 0; this.shake = this.tower = 0;
  }

  // A new simulation arrived. Events that did not change stay, so the smoke does not start again
  load(run) {
    const data = [...run.emergencies.map(d => [KINDS()[d.kind], d]), ...run.repairs.map(d => [RepairEvent, d])], old = this.list, size = N + "x" + E; this.list = [];
    for (const [Kind, d] of data) {
      const key = size + JSON.stringify(d), same = old.find(e => e.key === key);
      if (same) { old.splice(old.indexOf(same), 1); this.list.push(same); continue; }
      this.list.push({ key, data: d, Kind, start: d.start - 60, until: d.end + 200, sleeping: true });     // made when its time comes
    }
    old.forEach(e => e.remove?.()); this.wake();
  }
  // Events of the evening do not need their smoke in the morning
  wake() {
    this.list = this.list.map(e => {
      if (!e.sleeping) { if (t > e.until + 30 || t < (e.alarm ?? e.start) - 30) { e.remove(); return { key: e.key, data: e.data, Kind: e.constructor, start: e.data.start ?? e.data.call, until: e.until, sleeping: true }; } return e; }
      const time = e.data.kind ? e.data.start : e.data.call; if (t < time - 20 || t > e.data.end + 160) return e;
      const made = new e.Kind(e.data); made.key = e.key; made.group.visible = false; return made;
    });
  }

  get alarm() { return run.emergencies.find(e => t >= e.start && t < e.end) ?? null; }
  get busy() { return this.list.some(e => !e.sleeping && t >= (e.alarm ?? e.start) && t < (e.quietFrom ?? e.data.end + 2)); }

  update(dt, music) {
    if (++this.count % 30 === 0 || Math.abs(t - this.last) > 5) this.wake();
    music.rate = speed; const jumped = t < this.last || t - this.last > 6; if (jumped) music.stopAll(); const started = time => !jumped && this.last < time && t >= time, alarm = this.alarm, W = world.wallUniforms;
    this.now = null; let shake = 0, tower = 0; const extra = {}, city = { lean: 0, dark: 0, broken: 0, ash: 0, storm: 0, sky: null, warn: false, lava: 0 }; world.fallen = []; world.carMove = null;
    world.alarm = alarm?.kind ?? null;
    Clouds.time.value = t; Clouds.light.value.copy(world.now.sky).multiplyScalar(.16 + .13 * world.now.ambient).add(new THREE.Color(world.now.sunColor).multiplyScalar(world.now.sunPower * .06)); { const l = Clouds.light.value, g = l.r * .3 + l.g * .55 + l.b * .15; l.lerp(new THREE.Color(g * 1.06, g, g * .94), .72); }
    let n = 0; const m = new THREE.Matrix4(), light = (x, y, z, size, color) => { if (n < 420) { m.makeScale(size, size, size); m.setPosition(x, y, z); this.lights.setMatrixAt(n, m); this.lights.setColorAt(n++, color); } };
    for (const e of this.list) {
      if (e.sleeping) continue;
      const on = t >= (e.alarm ?? e.start) - .3 && t < e.until; e.glow = [];
      if (e.group.visible !== on) { e.group.visible = on; if (!on) e.sleep?.(); }
      if (!on) continue;
      e.update(t, dt); if (e.text(t)) this.now = e;
      const c = e.city?.(t) ?? {}; for (const k in c) city[k] = typeof c[k] === "number" ? Math.max(city[k], c[k]) : c[k] || city[k];
      shake = Math.max(shake, e.shake ?? 0); if (e.tower) tower = e.tower;
      for (const vehicle of [e.vehicle, ...(e.vehicles ?? [])]) if (vehicle?.group.visible) vehicle.info.lights.forEach(([x, y, z, color], i) => { const p = vehicle.group.localToWorld(new THREE.Vector3(x, y, z)), on = Math.sin(at * 11 + i * Math.PI) > 0 ? 1 : .08; light(p.x, p.y, p.z, 3.4, LAMP[color].clone().multiplyScalar(on)); });
      e.glow.forEach(g => light(...g));
      const s = e.sounds(t); for (const k in s) extra[k] = k === "calm" ? Math.min(extra[k] ?? 1, s[k]) : Math.max(extra[k] ?? 0, s[k]);
      for (const [time, name, volume] of e.once ?? []) if (started(time)) music.play(name, volume);
      // the announcements
      const S = e.alarm ?? e.start, kind = e.data.kind ?? "repair", talk = kind === "repair" ? [e.data.call + .5] : [S + 3, S + 30, S + 58].filter((x, i) => !i || x < (e.over ?? e.data.end) - 8);
      for (const time of talk) if (started(time)) music.say("say-" + kind);
      if (e.data.fall && started(Math.min(S + 23, e.data.fall - 12))) music.say("say-out");
      if (kind !== "repair" && started(e.data.end)) { music.stopAll(); music.say("say-safe"); }
    }
    findObstacles(this); world.setHoles(this.list.flatMap(e => !e.sleeping && e.group.visible ? e.craters ?? [] : [])); world.teams = this.list.some(e => !e.sleeping && e.group.visible && (e.vehicle?.group.visible || e.vehicles?.some(v => v.group.visible)));
    for (const e of world.entrances) e.want = 0; for (const e of this.list) if (!e.sleeping && e.group.visible) for (const s of e.stations ?? []) if (t >= s.t && t < s.until) world.entrances[s.i].want = 1; world.placeEntrances(dt * Math.max(1, speed), jumped);
    // the sky, the electricity and the broken windows
    world.setMood(city.sky); world.storm = city.storm; world.lean.value = city.lean; W.broken.value = city.broken; W.ash.value += (city.ash - W.ash.value) * Math.min(1, dt * 2); world.lava.value = city.lava;
    if (city.dark > this.dark + .05 && !jumped) music.play("power", .5);
    this.dark += (city.dark - this.dark) * Math.min(1, dt * 3); if (this.dark < .004) this.dark = 0; world.setPower(this.dark); world.placeFallen();
    // the screens
    const warn = world.warning; if (alarm && this.kind !== alarm.kind) { this.kind = alarm.kind; world.writeWarning(alarm.kind); }
    warn.warnArea.value = this.kind === "fire" ? halfW + 3 : 1e4; warn.warn.value += ((alarm ? 1 : 0) - warn.warn.value) * Math.min(1, dt * 4);
    if (alarm && this.kind !== "fire") for (const b of this.beacons) light(b.x, b.y, b.z, 9, RED.clone().multiplyScalar(Math.max(0, Math.sin(at * 5 + b.k)) ** 2 * (b.b.down ? 0 : 1)));
    if (alarm && !world.towerState) for (const s of [-1, 1]) light(s * (halfW + .3), N * FLOOR + 5.5, -1, 7, RED.clone().multiplyScalar(Math.max(0, Math.sin(at * 6 + s)) ** 2));
    this.lights.count = n; this.lights.instanceMatrix.needsUpdate = true; if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true;
    this.shake = shake; this.tower = tower; this.last = t; if (speed > 3) for (const k in extra) if (k !== "calm") extra[k] *= .4;        // when the time is fast, the noises are only a background
    this.extra = playing ? extra : { calm: extra.calm };
  }
}
Events.prototype.count = 0;
const RED = new THREE.Color("#ff1414"), LAMP = Object.fromEntries(["#ffa21a", "#ff2020", "#3a6cff"].map(c => [c, new THREE.Color(c)]));
// Round lights that always look at the camera
function lightPoints(n) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec2 u;varying vec3 c;void main(){u=uv*2.-1.;c=instanceColor;vec4 q=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);q.xy+=position.xy*length(instanceMatrix[0].xyz);gl_Position=projectionMatrix*q;}",
    fragmentShader: "varying vec2 u;varying vec3 c;void main(){float f=max(0.,1.-length(u));gl_FragColor=vec4(c*(f*f*.8+pow(f,9.)*3.),1.);}" }), n);
  m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.renderOrder = 8; m.count = 0; return m;
}

// ---------- people who leave the elevators ----------
// Fire and earthquake: over the stairs to the street. Tornado: to the lobby. Tsunami: up, above the water. Others: they stay on the floor
function leavePath(from, floor, t0, alarm, id) {
  const side = from.x < 0 ? -1 : 1, edge = side * (halfW - .6), y = floor * FLOOR + .01, list = [], end = alarm.end, stay = [(rnd(id + 2) - .5) * (halfW * 2 - 3), -1.05 + rnd(id + 4) * .45];
  const stairs = (to, y1) => { const out = walkPath([[from.x, -from.d], [edge, -.7]], t0, 2.7, y); list.push(out, walkPath([[edge, -.7], ...to], out.t1 + 1 + Math.abs(y1 - floor * FLOOR) / FLOOR * (alarm.fall ? .82 : 1.25), 2.7, y1 + .01)); return out.t1; };
  const home = p => list.push(walkPath([p, [edge, -.7]], Math.max(end + 1 + rnd(id + 8) * 8, list.at(-1).t1 + 1), 1.3, list.at(-1).at(0).y));
  let inside = null;
  if (alarm.kind === "earthquake" || alarm.kind === "fire" || alarm.fall) {
    const spot = [(rnd(id + 2) - .5) * 22, 9 + rnd(id + 4) * 2.2], door = [(rnd(id + 6) - .5) * 1.6, 1.5];
    if (floor === 0) list.push(walkPath([[from.x, -from.d], [door[0], 1.2], spot], t0, 2.7)); else inside = stairs([[door[0], -.4], door, spot], 0);
    list.push(walkPath([spot, [spot[0] + side * 3, 9.5], [side * 78, 9.5 + rnd(id) * 1.6]], Math.max(end + 1 + rnd(id + 8) * 6, list.at(-1).t1 + 2), 1.3));
  } else {
    const goal = alarm.kind === "tornado" ? 0 : alarm.kind === "tsunami" ? Math.max(floor, ...alarm.floors) : floor;
    if (goal === floor) list.push(walkPath([[from.x, -from.d], stay], t0, 1.8, y)); else inside = stairs([stay], goal * FLOOR);
    home(stay);
  }
  return { list, inside };
}
function onTheWay({ list, inside }, t) {
  if (inside !== null && t >= inside && t < list[1].t0) return null;       // on the stairs
  let p = null; for (const w of list) if (t >= w.t0) p = w.at(t);
  if (!p || t > list.at(-1).t1) return null;
  return { x: p.x, d: -p.z, y: p.y, turn: p.moving ? p.turn : (p.z > 0 ? AWAY : FRONT) + (rnd(Math.round(p.x * 9)) - .5), pose: p.moving ? (p.fast ? "run" : "walk") : "stand", step: p.step };
}
// More people from the rooms, who did not use the elevators
function neighbours() {
  return run.emergencies.filter(e => e.fall || !["volcano", "monster", "meteors"].includes(e.kind)).flatMap(e => {
    const up = e.kind === "tsunami", safe = up ? Math.max(...e.floors) : 0, floors = Array.from({ length: N }, (_, f) => f).filter(f => up ? f < safe : f > 0);
    return Array.from({ length: Math.min(up ? 30 : 46, floors.length * 3) }, (_, i) => {
      const floor = floors[i % floors.length], side = i % 2 ? 1 : -1, id = i + e.start, start = e.start + 1.5 + rnd(id + 1) * 5;
      return { look: (i * 5 + 3) % 16, path: leavePath({ x: side * (halfW - .7), d: 1.2 + rnd(id) * .4 }, floor, start, e, id), start };
    });
  });
}
