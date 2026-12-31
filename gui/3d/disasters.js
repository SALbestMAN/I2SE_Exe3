// The big disasters: earthquake, tornado, tsunami, volcano, meteors and the giant monster, and what they do to the city.
const BUILD_S = 26;         // so long it takes to build a new building
const dice = (seed, i) => rnd(seed * 1.37 + i * 7.13 + 3.3);

// Broken concrete: grey, with dust and dark places
function concrete() {
  const m = new THREE.MeshStandardMaterial({ roughness: .95 });
  m.onBeforeCompile = s => { s.vertexShader = "varying vec3 vSpot;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvec4 spot=vec4(position,1.);\n#ifdef USE_INSTANCING\nspot=instanceMatrix*spot;\n#endif\nvSpot=spot.xyz;"); s.fragmentShader = "varying vec3 vSpot;\n" + s.fragmentShader.replace("void main() {", BROKEN + "void main() {").replace("#include <color_fragment>", "#include <color_fragment>\nfloat g=bn(vSpot.xz*1.3+vSpot.y)*.6+bn(vSpot.xy*4.+vSpot.z*3.)*.4;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33))),.4)*(.42+.95*g);"); };
  return m;
}
// ---------- buildings that fall, and are built again ----------
// hits: { b: one of world.buildings, fall: when, build: when, how: "down", "lean" or "half", angle }
class Damage {
  constructor(event, hits) {
    this.hits = hits; this.event = event; const dust = [], seed = event.seed;
    hits.forEach((hit, n) => {
      const { b } = hit, half = hit.how === "half", R = i => dice(seed + n, i); const tilt = hit.how === "tilt"; hit.deep = tilt ? 1.5 + R(1) * 2 : b.h * 1.05 + (b.id ? 30 : 13); hit.keep = Math.max(7, b.h * (.42 + R(1) * .25)); hit.ruin = Math.min(b.h * .55, 6 + R(9) * 8);
      hit.lx = Math.cos(hit.angle) * (tilt ? .1 + R(2) * .11 : hit.how === "lean" ? .3 + R(2) * .3 : half ? .05 + R(2) * .07 : .05); hit.lz = Math.sin(hit.angle) * (tilt ? .1 + R(2) * .11 : hit.how === "lean" ? .3 + R(3) * .3 : half ? .05 + R(3) * .07 : .05);
      for (let k = 0; k < (half ? 90 : 170) * (event.dust ? .5 : 1) * (Math.hypot(b.x, b.z) > 90 ? .5 : 1); k++) {
        const a = R(k) * Math.PI * 2, r = R(k * 3 + 1), dx = Math.cos(a), dz = Math.sin(a), v = 2.5 + r * 5.5;
        dust.push({ at: [b.x + dx * b.w * .54, .5 + r * 5 + (k % 4 === 0 ? r * b.h * .5 : 0), b.z + dz * b.d * .56], born: hit.fall - .3 + R(k + 7) * 5.2, go: [dx * v + hit.lx * 8, 1 + R(k + 5) * 4, dz * v + hit.lz * 8], life: 11 + R(k + 1) * 10, size: [2.5, 10 + r * 9], alpha: .85, color: (event.dust ?? ["#b8aa98", "#9c9082", "#cabdaa"])[k % 3] });
      }
      for (let k = 0; k < 16; k++) dust.push({ at: [b.x + (R(k) - .5) * b.w, 1.5, b.z + (R(k + 9) - .5) * b.d], born: hit.fall + 9 + k * 1.9, go: [.8, 1.6, .3], life: 9, size: [1.5, 6], alpha: .3, color: "#6e6660" });
    });
    if (dust.length) event.smoke(dust);
    this.makeStones(); this.makeInside(); this.cranes = hits.map(hit => this.makeCrane(hit));
  }

  // Pieces of the walls. They fall with the building, stay as a hill of stones, and go away when the new building grows
  makeStones() {
    const n = this.hits.length > 9 ? 70 : 100, seed = this.event.seed; this.pieces = []; this.stones = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), concrete(), Math.max(1, n * this.hits.length));
    this.hits.forEach((hit, s) => { for (let k = 0; k < n; k++) {
      const i = s * n + k, R = q => dice(seed + s * 5, k * 11 + q), a = R(0) * Math.PI * 2, r = Math.sqrt(R(3)), beam = k % 5 === 0, big = k % 7 === 0 ? 1.7 : 1, { b } = hit, small = 1, slab = k < 15 && hit.how !== "tilt", out = hit.how === "half" ? .42 + .34 * r : r * .6, H = hit.how === "down" ? clamp(b.h * .13, 2.4, 8) : 2.6;
      if (slab) { this.pieces.push({ hit, end: new THREE.Vector3(b.x + Math.cos(a) * out * b.w * .95 + hit.lx * b.h * .2, .3 + (1 - r) * H * (.4 + .6 * R(8)), b.z + Math.sin(a) * out * b.d * .95 + hit.lz * b.h * .2), from: b.h * (hit.how === "half" ? .5 + .4 * R(1) : .2 + .6 * R(1)), t0: hit.fall + .3 + R(2) * 2.2, spin: new THREE.Euler((R(4) - .5) * 1.1, R(5) * 6, (R(6) - .5) * 1.1), size: new THREE.Vector3(2.2 + R(7) * Math.min(6, b.w * .35), .32, 1.8 + R(9) * Math.min(4.5, b.d * .3)) }); this.stones.setColorAt(i, new THREE.Color(["#8d8881", "#77736d", "#4d5664", "#a19b91"][k % 4])); continue; }
      this.pieces.push({ hit, end: new THREE.Vector3(b.x + Math.cos(a) * (hit.how === "half" ? .45 + .38 * r : r * .66) * b.w + hit.lx * b.h * .25, (1 - r) * H * R(8) + .15, b.z + Math.sin(a) * (hit.how === "half" ? .45 + .38 * r : r * .66) * b.d + hit.lz * b.h * .25),
        from: 3 + R(1) * b.h * .8, t0: hit.fall + .2 + (1 - R(1)) * 2.6 + R(2) * .8, spin: new THREE.Euler(R(4) * 6, R(5) * 6, R(6) * 6),
        size: beam ? new THREE.Vector3(.18, .18, 2 + R(7) * 2) : new THREE.Vector3((.6 + R(9) * 1.2) * big * small, .2 + R(10) * .45, (.5 + R(2) * .9) * big * small) });
      this.stones.setColorAt(i, new THREE.Color(beam ? "#5c3b30" : ["#8f8b86", "#a49d93", "#6f6d6c", "#b3a897", "#59606a"][k % 5]));
    } });
    this.stones.castShadow = this.stones.receiveShadow = true; this.stones.frustumCulled = false; this.stones.visible = false; this.event.group.add(this.stones);
  }
  // What we see behind a broken wall: a dark core, concrete floors that hang, and columns
  makeInside() {
    this.inside = []; const S = this.event.seed;
    this.hits.forEach((hit, n) => { const { b } = hit; if (b.tower || hit.how === "lean" || hit.how === "tilt") return; const top = hit.how === "half" ? hit.keep : hit.ruin, R = k => dice(S + n * 7, k), add = (x, y, z, w, h, d, rx, rz, c) => this.inside.push({ hit, m: new THREE.Matrix4().compose(new THREE.Vector3(b.x + x, y, b.z + z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(w, h, d)), y, c });
      if (hit.how === "half") add(0, (top - 6) / 2, 0, b.w * .46, Math.max(1, top - 6), b.d * .46, 0, 0, "#1c1e24");
      for (let k = 0; k < (hit.how === "half" ? 5 : 3); k++) { const y = top - 8.6 + k * (hit.how === "half" ? 2.6 : 3), size = 1 - k * .1, x = (R(k) - .5) * b.w * .12 * k, z = (R(k + 9) - .5) * b.d * .12 * k; if (y < .6) continue; add(x, y, z, b.w * .7 * size, .34, b.d * .7 * size, (R(k + 20) - .5) * .13 * k, (R(k + 30) - .5) * .13 * k, k % 2 ? "#8d8881" : "#79756f"); for (let q = 0; q < 4; q++) add(x + (q % 2 - .5) * b.w * .5 * size, y + 1.1, z + (q > 1 ? .5 : -.5) * b.d * .5 * size, .4, 1.6 + R(k * 4 + q) * 1.5, .4, (R(k + q) - .5) * .25, (R(k + q + 5) - .5) * .25, "#6c6862"); }
    });
    this.rooms = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), concrete(), Math.max(1, this.inside.length)); this.inside.forEach((q, i) => this.rooms.setColorAt(i, new THREE.Color(q.c))); this.rooms.castShadow = this.rooms.receiveShadow = true; this.rooms.frustumCulled = false; this.event.group.add(this.rooms);
  }
  static shapes() {
    if (Damage.parts) return Damage.parts; const yellow = "#f0b31a", mast = [];
    for (let y = 0; y < 1; y += .05) for (const [a, b] of [[[-.5, y, -.5], [.5, y + .05, -.5]], [[.5, y, .5], [-.5, y + .05, .5]], [[-.5, y, .5], [-.5, y + .05, -.5]], [[.5, y, -.5], [.5, y + .05, .5]]]) mast.push({ tube: [[a[0], a[1] * 40, a[2]], [b[0], b[1] * 40, b[2]], .045], color: yellow });
    const L = 24, top = Array.from({ length: 16 }, (_, i) => ({ tube: [[i * 1.5, i % 2 ? 1 : 0, 0], [(i + 1) * 1.5, i % 2 ? 0 : 1, 0], .06], color: yellow }));
    return Damage.parts = { mast: shape([...[-.5, .5].flatMap(x => [-.5, .5].map(z => ({ box: [x, 20, z, .14, 40, .14], color: yellow }))), ...mast]),
      arm: shape([...[-.4, .4].map(z => ({ box: [L / 2 - 2.5, 0, z, L + 5, .16, .16], color: yellow })), { box: [L / 2, 1, 0, L, .14, .14], color: yellow }, ...top, { box: [-4.4, -.5, 0, 1.6, 1.4, 1.2], color: "#5b6168" }, { box: [.8, -.6, .7, 1.1, 1.3, .9], color: "#e8edf0" }, { box: [0, 1.4, 0, .5, 3, .5], color: yellow }, { tube: [[0, 2.9, 0], [L * .8, 1, 0], .05], color: "#30343a" }, { tube: [[0, 2.9, 0], [-4.4, 0, 0], .05], color: "#30343a" }]),
      hook: shape([{ tube: [[0, 0, 0], [0, -5, 0], .04], color: "#22252a" }, { box: [0, -5.6, 0, 2.6, .5, 1.2], color: "#d9723a" }]), paint: world.painted() };
  }
  makeCrane({ b }) {
    const P = Damage.shapes(), g = new THREE.Group(), tower = new THREE.Mesh(P.mast, P.paint), arm = new THREE.Group(), hook = new THREE.Mesh(P.hook, P.paint), H = b.h + 9; tower.scale.y = H / 40; arm.position.y = H; arm.add(new THREE.Mesh(P.arm, P.paint), hook);
    g.position.set(b.x + b.w * .32, 0, b.z - b.d * .32); g.add(tower, arm); const slab = new THREE.Mesh(new THREE.BoxGeometry(b.w * .93, .35, b.d * .93), new THREE.MeshStandardMaterial({ color: "#8c8f93", roughness: .9 })); this.event.group.add(g, slab);
    return { g, arm, hook, slab };
  }

  update(t) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3();
    this.hits.forEach((hit, i) => {
      const { b } = hit, f = between(t, hit.fall, hit.fall + (hit.how === "half" ? 2.6 : 4.8)), k = between(t, hit.build, hit.build + BUILD_S), crane = this.cranes[i], half = hit.how === "half", gone = half ? ease(between(k, 0, .16)) : 1, grow = half ? between(k, .18, 1) : k;
      const ruin = hit.how === "down" && !b.tower && f >= .97 && k <= 0, sink = 1 - ease(between(t, hit.build - 4, hit.build)), damaged = f > 0 && k < 1, down = f >= 1 && k > 0 && gone >= 1, drop = down || half || ruin ? 0 : hit.deep * Math.pow(f, 1.9), lean = down ? 0 : ease(Math.min(1, f * 1.3));
      const height = !damaged ? 1e4 : down ? Math.max(.01, b.h * 1.03 * grow) : half ? mix(b.h + 6, hit.keep, Math.pow(f, 1.4)) * (1 - gone * (k > 0 ? 1 : 0)) : ruin ? hit.ruin * sink : 1e4;       // nothing is drawn above
      const shake = f > 0 && f < 1 ? Math.sin(at * 40) * .012 : 0; b.down = damaged;
      const hidden = f >= 1 && !half && !ruin && hit.how !== "tilt" && k <= 0, jag = (half && !down) || ruin; hit.shown = (half && f > .1 && k <= 0) || ruin ? height : 0; world.placeBuilding(b, damaged ? { drop, lx: hit.lx * lean + shake, lz: hit.lz * lean, height, hidden, jag } : null);
      const up = ease(between(t, hit.build - 4, hit.build)) * (1 - ease(between(t, hit.build + BUILD_S + 1, hit.build + BUILD_S + 5))); crane.g.visible = up > 0; crane.g.scale.y = Math.max(.01, up);
      crane.arm.rotation.y = t * .35 + i * 2; crane.hook.position.x = 13 + 7 * Math.sin(t * .7 + i); crane.slab.visible = down && k < 1; crane.slab.position.set(b.x, height - .25, b.z);
      if (down && k < 1 && Math.sin(at * 23 + i) > 0) for (const c of [0, 1]) this.event.glow.push([b.x + (rnd(Math.floor(at * 3) + c * 9 + i) - .5) * b.w, height, b.z + b.d / 2, 1.6, SPARK]);
    });
    if (!this.hits.length) return; const from = Math.min(...this.hits.map(h => h.fall)), to = Math.max(...this.hits.map(h => h.build)) + 6; this.stones.visible = t > from && t < to;
    if (this.stones.visible) this.pieces.forEach((p, i) => {
      const age = t - p.t0, y0 = Math.max(p.end.y, p.from), y = Math.max(p.end.y, y0 - 4.9 * Math.max(0, age) ** 2), fly = clamp((y - p.end.y) / (y0 - p.end.y + .01), 0, 1), away = ease(between(t, p.hit.build - 5 + (i % 9) * .5, p.hit.build + 1 + (i % 9) * .5));
      if (age < 0 || away >= 1) { this.stones.setMatrixAt(i, HIDE); return; }
      q.setFromEuler(new THREE.Euler(p.spin.x + fly * 5, p.spin.y, p.spin.z + fly * 4)); m.compose(v.set(p.end.x, y - away * 3.4, p.end.z), q, p.size); this.stones.setMatrixAt(i, m);
    });
    this.stones.instanceMatrix.needsUpdate = true;
    this.rooms.visible = this.stones.visible; this.inside.forEach((q, i) => this.rooms.setMatrixAt(i, q.hit.shown > q.y - 1 ? q.m : HIDE)); this.rooms.instanceMatrix.needsUpdate = true;
  }
  shakes(t) { return Math.max(0, ...this.hits.map(h => .7 * between(t, h.fall + 1, h.fall + 2) * (1 - between(t, h.fall + 3.5, h.fall + 6)) * Math.min(1, 70 / Math.hypot(h.b.x, h.b.z - 30)))); }
  get end() { return Math.max(0, ...this.hits.map(h => h.build + BUILD_S + 6)); }
  putBack() { for (const { b } of this.hits) { b.down = false; world.placeBuilding(b, null); } }
}
// Other buildings every time, on all sides. But always at least two in our own street, close to the tower
function chooseBuildings(seed, count, allowed = () => true, close = 2) {
  const all = world.buildings.filter(b => ![8, 29].includes(b.type) && !(Math.abs(b.x) < 21 && b.z > -30 && b.z < 6) && Math.hypot(b.x, b.z) < 230 && b.h < 125), sorted = (list, k) => list.map((b, i) => [b, dice(seed + k, i * 3) + (b.z < 0 && b.z > -75 && Math.abs(b.x) < 75 ? .16 : 0) + (b.type !== undefined ? .06 : 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0]), out = [];
  const add = (list, most, gap) => { for (const b of list) { if (out.length >= most) break; if (out.every(o => Math.hypot(o.x - b.x, o.z - b.z) > gap)) out.push(b); } };
  const street = all.filter(b => b.z < 2 && b.z > -20 && Math.abs(b.x) < 72); add(sorted(street.filter(b => Math.abs(b.x) < 48), 5), 1, 14); add(sorted(street, 9), close, 14); add(sorted(all.filter(allowed), 0), count, 24);
  return out;
}
const howItFalls = r => r < .34 ? "down" : r < .54 ? "lean" : r < .66 ? "tilt" : "half";

// ---------- broken glass: small pieces that fall from the walls and stay on the street ----------
function glassRain(event, buildings, from, to, until, n = 900) {
  if (!buildings.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-.5, -.4, 0, .5, -.3, 0, .1, .6, 0], 3));
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4), S = event.seed;
  for (let i = 0; i < n; i++) {
    const h = buildings[Math.floor(dice(S, i) * buildings.length)], side = Math.floor(dice(S, i + 1e4) * 4), s = dice(S, i + 2e4) - .5, out = .3 + dice(S, i + 3e4) * 2.6;
    const [x, z, vx, vz] = side === 0 ? [h.x + s * h.w, h.z + h.d / 2, 0, 1] : side === 1 ? [h.x + s * h.w, h.z - h.d / 2, 0, -1] : side === 2 ? [h.x + h.w / 2, h.z + s * h.d, 1, 0] : [h.x - h.w / 2, h.z + s * h.d, -1, 0];
    a.set([x, 3 + dice(S, i + 4e4) * Math.min(h.h, 60) * .9, z, from + dice(S, i + 5e4) * (to - from)], i * 4); b.set([vx * out, vz * out, .12 + dice(S, i + 6e4) * .3, dice(S, i + 7e4) * 30], i * 4);
  }
  g.setAttribute("at", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("go", new THREE.InstancedBufferAttribute(b, 4));
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { time: Clouds.time, until: { value: until }, light: Clouds.light },
    vertexShader: `uniform float time,until;attribute vec4 at,go;varying float shine;void main(){float age=time-at.w;if(age<0.||time>until){gl_Position=vec4(2.,2.,2.,1.);return;}
      float fall=sqrt(at.y/4.9),a=min(age,fall);vec3 p=vec3(at.x+go.x*a,max(.04,at.y-4.9*a*a),at.z+go.y*a);float r=go.w+a*9.,q=age>fall?0.:sin(r)*1.5;
      vec3 v=position*go.z*1.5;v=vec3(v.x*cos(r)-v.y*sin(r),v.x*sin(r)+v.y*cos(r),0.);v=age>fall?vec3(v.x,.0,v.y):vec3(v.x*cos(q),v.y,v.x*sin(q));shine=pow(abs(sin(r*1.7+p.x)),6.)+(age>fall?.15:.2);gl_Position=projectionMatrix*viewMatrix*vec4(p+v,1.);}`,
    fragmentShader: "uniform vec3 light;varying float shine;void main(){gl_FragColor=vec4(vec3(.72,.92,1.)*(light*.8+shine*1.4),.35+.5*shine);}" }), n);
  m.frustumCulled = false; m.renderOrder = 7; event.group.add(m);
}

// ---------- signs and screens that fall from the buildings ----------
class FallingSigns {
  constructor(event, from, to, until, count = 14, near = () => true) {
    const list = []; this.until = until;
    for (const kind of ["sign", "tall", "wide"]) world.adPlace[kind].forEach(([matrix, w, h, owner], i) => { const e = matrix.elements; if (owner !== -1 && w < 12.5 && e[13] < 48 && Math.hypot(e[12], e[14] - 12) < 85 && near(e[12], e[14])) list.push({ kind, i, matrix, h, owner }); });
    this.signs = list.map((s, i) => [s, dice(event.seed, i * 5)]).sort((a, b) => b[1] - a[1]).slice(0, count).map(([s], i) => ({ ...s, t0: from + dice(event.seed, i + 900) * (to - from), way: dice(event.seed, i + 950) < .5 ? -1 : 1, spin: 1 + dice(event.seed, i + 970) * 2 }));
    this.event = event;
  }
  update(t) {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), turn = new THREE.Quaternion(), out = new THREE.Vector3();
    for (const g of this.signs) {
      const age = t - g.t0, mesh = world.adMeshes[g.kind]; if (age < 0 || t > this.until) { if (g.moved) { mesh.setMatrixAt(g.i, g.matrix); mesh.instanceMatrix.needsUpdate = true; g.moved = false; world.setScreens(g.owner, null, g); } continue; }
      g.matrix.decompose(p, q, s); out.set(0, 0, 1).applyQuaternion(q); const hang = Math.min(age, .9), a = Math.max(0, age - .9), high = p.y, fall = Math.sqrt(Math.max(.1, high) / 4.9), k = Math.min(a, fall);
      turn.setFromAxisAngle(new THREE.Vector3(0, 0, 1), g.way * (.45 * ease(hang / .9))); q.multiply(turn); p.y = Math.max(.35, high - 4.9 * k * k); p.addScaledVector(out, .5 + k * 1.6);
      turn.setFromAxisAngle(new THREE.Vector3(1, 0, 0), a >= fall ? -Math.PI / 2 : -k / fall * Math.PI / 2 * g.spin); q.multiply(turn); const away = between(t, this.until - 3, this.until); s.multiplyScalar(1 - away * .98);
      mesh.setMatrixAt(g.i, M.compose(p, q, s)); mesh.instanceMatrix.needsUpdate = true; g.moved = true; if ((age < 1.2 || (a > fall && a < fall + 1)) && Math.sin(at * 37 + g.i) > .2) this.event.glow.push([p.x, p.y, p.z, 3.2, SPARK]);
    }
  }
  putBack() { this.update(1e9); }
}

const WARNINGS = { earthquake: "Earthquake warning", tornado: "Tornado warning", tsunami: "Tsunami warning", volcano: "Mount Fuji wakes up", meteors: "Meteors are coming", monster: "A giant monster is coming" };
// What all the big disasters share
class Disaster extends LiveEvent {
  // "alarm": the warning. "start": the danger begins. "over": the danger ends
  constructor(data) {
    super(data); this.alarm = data.start; this.start = data.start + data.warning; this.over = this.start + data.danger; this.once = []; this.stations = [];
    const text = this.text; this.text = t => t < this.start ? [WARNINGS[data.kind], `It starts in ${Math.ceil(this.start - t)} s. The elevators already react.`] : text.call(this, t);
  }
  // Entrances of the underground that are too close to something that falls
  station(x, z, near, time, chance = 1) { ENTRANCES.forEach(([ex, ez], i) => { if (Math.hypot(ex - x, ez - z) < near && dice(this.seed, i + 610) < chance && !this.stations.some(s => s.i === i)) this.stations.push({ i, t: time, until: this.start + 100 + i * 2 }); }); }
  // Our own building can fall too. Python decides when: after everybody took the stairs
  damage(hits) { const { fall } = this.data; if (fall) hits.push({ b: { tower: true, x: 0, z: -DEPTH / 2, w: halfW * 2, d: DEPTH, h: N * FLOOR }, fall, build: fall + 21, how: "down", angle: dice(this.seed, 77) * 6.28 });
    this.broken = new Damage(this, hits); for (const h of hits) if (!h.b.tower && Math.abs(h.b.x) < 80) this.station(clamp(h.b.x, -60, 60), h.b.z < 20 ? 7 : 41, 13, h.fall + 2.5, .6);
    for (const h of hits) this.once.push([h.fall, "fall", .8 * Math.min(1, 80 / Math.hypot(h.b.x, h.b.z - 30))]); this.until = Math.max(this.until ?? 0, this.broken.end); this.quietFrom = Math.max(this.data.end + 2, ...hits.map(h => h.build + 4)); }
  help(ready, options) { this.rescue = new Rescue(this, this.broken.hits, ready, options); this.until = Math.max(this.until, this.rescue.end); }
  // The alarm is loud from the warning until the danger is over
  siren(t) { const s = this.alarm; return { ["alarm-" + this.data.kind]: t < this.over ? 1 : 0, panic: .34 * between(t, s + 1, s + 4) * (1 - between(t, this.start + 25, this.start + 40)), heli: this.rescue?.sound(t) ?? 0 }; }
  update(t) { super.update(t); this.broken?.update(t); this.signs?.update(t); this.rescue?.update(t); this.shake = this.broken?.shakes(t) ?? 0; }
  sleep() { if (world.flood === this.water) world.flood = null; this.broken?.putBack(); this.signs?.putBack(); }
  remove() { this.sleep(); this.broken?.cranes.forEach(c => this.group.remove(c.g)); this.vehicles?.forEach(v => { if (this.group.children.includes(v.group)) v.group.removeFromParent(); }); this.group.traverse(o => { if (o.userData.keep) o.removeFromParent(); }); super.remove(); }
  // The point that the camera in the sky follows: here the last building that fell
  focus(t) { const hits = this.broken?.hits ?? [], last = hits.filter(h => h.fall - 2 < t).sort((a, b) => b.fall - a.fall)[0]; return last && t < last.fall + 14 ? { p: new THREE.Vector3(last.b.x, Math.min(18, last.b.h * .4), last.b.z + 6), r: 58, h: 44 } : { p: new THREE.Vector3(0, N * FLOOR * .35, 8), r: Math.max(60, N * FLOOR), h: 44 }; }
  place() { const h = N * FLOOR; return [[6, h * .45 + 6, Math.max(50, h * 1.6)], [-6, h * .42 + 2, 0]]; }
  safeText(t) { const { fall } = this.data; if (fall && t > fall - 14 && t < fall) return ["Our building is not safe", "Everybody goes out over the stairs, not with the elevators."]; if (fall && t >= fall && t < fall + 47) return ["Our building fell. It was empty", t < fall + 20 ? "Everybody is outside. The elevators are off." : "The builders make it again."];
    return t < this.data.end ? ["Checking the elevators", Math.ceil(this.data.end - t) + " s left"] : t < this.data.end + 8 ? ["It is safe again", "The elevators take passengers."] : null; }
}

// ---------- earthquake ----------
class QuakeEvent extends Disaster {
  constructor(data) {
    super(data); const s = this.start, S = this.seed; this.arrive = s + 52; this.x0 = Math.min(-9, -halfW - 1); this.vehicle = new Vehicle("rescue", this.group);
    this.damage(chooseBuildings(S, 16).map((b, n) => ({ b, fall: s + 3 + n * 2.6 + dice(S, n) * 3, build: s + 84 + n * 1.8, how: howItFalls(dice(S, n + 40)), angle: (b.x > 0 ? 0 : Math.PI) + (dice(S, n + 60) - .5) * 2.4 })));
    const near = world.buildings.filter(b => Math.hypot(b.x, b.z - 15) < 80); glassRain(this, near, s + .6, s + 46, s + 98, 1500); this.once.push([s, "quake", 1], [s + 15, "quake", .9], [s + 30, "quake", 1], [s + 1.4, "glass", .6], [s + 9, "glass", .5], [s + 19, "glass", .5], [s + 31, "glass", .6]);
    this.signs = new FallingSigns(this, s + 1, s + 40, s + 100, 16); this.help(s + 46);
    // the rescue team: two look at the closest broken building, two check the elevators in the lobby
    const px = this.x0, z = NEAR - 1.7, first = this.broken.hits.map(h => h.b).filter(b => b.z < 2 && b.z > -20).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0], gx = first ? clamp(first.x, -62, 62) : -28, lobby = [0, 1].map(i => shaftX(i ? E - 1 : 0));
    this.team = [0, 1, 2, 3].map(i => {
      const out = [px - 1 + i * .8, z], T = this.arrive + 1.2 + i * .4, goal = i < 2 ? [gx + (i ? 3 : -2), 4.6 + i * .5] : [lobby[i - 2] + (E === 1 ? (i - 2.5) * .8 : 0), -1.05], go = walkPath(i < 2 ? [out, [mix(px, gx, .5), 10], goal] : [out, [goal[0], 6], goal], T, 2.8);
      const home = walkPath(i < 2 ? [goal, [mix(px, gx, .5), 10], out] : [goal, [goal[0], 5], out], Math.max(data.end - 9, go.t1 + 6), 2.6);
      return [go, ...(i < 2 ? [walkPath([goal, [goal[0] - 6, 5.6]], go.t1 + 4, 1.2), walkPath([[goal[0] - 6, 5.6], goal], go.t1 + 13, 1.2)].filter(w => w.t1 < home.t0) : []), home];
    });
    this.leave = Math.max(...this.team.map(p => p.at(-1).t1)) + 1.5; this.until = Math.max(this.until, this.leave + 14);
  }
  update(t) {
    super.update(t); this.vehicle.move(t, this.x0, this.arrive, this.leave); const s = this.start, power = ease(between(t, s, s + 2)) * (1 - ease(between(t, this.over - 6, this.over))) * (.72 + .28 * Math.sin((t - s) * .42 + .6));
    this.power = power; this.shake = Math.max(this.shake, power); this.tower = power * .013 * (Math.sin(at * 6.3) + .35 * Math.sin(at * 11.2));
    if (t > this.arrive && t < this.leave - 1) this.team.forEach((path, i) => this.person(TEAMS.rescue, path, t, i < 2 ? { turn: AWAY - .5 } : { turn: AWAY, pose: Math.floor(t / 3) % 2 ? "phone" : "stand" }, t > path.at(-1).t1));
  }
  city(t) { const s = this.start; return { lean: this.power * .011 * (Math.sin(at * 8.1) + .5 * Math.sin(at * 13.7)), dark: between(t, s + 4, s + 16) * .6 * (1 - between(t, s + 86, s + 118)), broken: between(t, s + 2, s + 20) * (1 - between(t, s + 96, s + 120)), sky: t < s + 56 ? "alarm" : null }; }
  sounds(t) { const s = this.start; return { ...this.siren(t), "truck-siren": (this.vehicle.moving && t < this.arrive) || this.vehicles.some(v => v.moving) ? .16 : 0, tools: t > s + 84 && t < s + 112 ? .1 : 0, calm: t < this.data.end ? .3 : 1 }; }
  text(t) { if (this.data.fall && t > this.data.fall - 14 && t < this.data.fall + 47) return this.safeText(t); return t < this.over ? ["Earthquake", "Every elevator stops at the closest floor and lets everybody out."] : t < this.arrive + 6 ? ["The shaking is over", "The rescue team is on the way. The elevators wait."] : this.safeText(t); }
}

// ---------- tornado: it follows the big street ----------
class TornadoEvent extends Disaster {
  constructor(data) {
    super(data); const s = this.start, S = this.seed, way = this.way = dice(S, 1) < .5 ? 1 : -1; this.path = t => { const k = (t - s - 1) / 45, x = (-150 + 340 * k) * way; return [x, 24 + Math.sin(x * .035 + S) * 7]; }; this.when = x => s + 1 + (x * way + 150) / 340 * 45;
    const near = chooseBuildings(S, 9, b => Math.abs(b.z - 24) < 50 && Math.abs(b.x) > 24 && Math.abs(b.x) < 150); this.damage(near.map((b, n) => ({ b, fall: this.when(b.x), build: s + 78 + n * 3, how: n % 3 === 1 ? "half" : "lean", angle: way > 0 ? 0 : Math.PI })));
    const street = world.buildings.filter(b => Math.abs(b.z - 24) < 32 && Math.abs(b.x) < 100); glassRain(this, street, s + 6, s + 40, s + 90, 1100); this.once.push([this.when(-55 * way), "glass", .5], [this.when(-10 * way), "glass", .7], [this.when(45 * way), "glass", .5]);
    this.signs = new FallingSigns(this, s + 6, s + 40, s + 96, 16, (x, z) => Math.abs(z - 24) < 32); for (const g of this.signs.signs) g.t0 = this.when(g.matrix.elements[12]) + (dice(S, g.i) - .5) * 2;
    // the funnel: three layers that turn with another speed
    this.funnel = new THREE.Group(); this.group.add(this.funnel); this.power = { value: 0 };
    [[1, 1, 1], [.72, 1.7, 1.5], [1.35, .6, .55]].forEach(([r, v, alpha], i) => {
      const pts = Array.from({ length: 34 }, (_, k) => { const y = k / 33; return new THREE.Vector2((2.2 + 3.2 * y + 30 * Math.pow(y, 3.2)) * r, y * 128); }), g = new THREE.LatheGeometry(pts, 48);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: Clouds.time, power: this.power, light: Clouds.light, v: { value: v }, k: { value: alpha } },
        vertexShader: "uniform float time;varying vec2 u;varying vec3 n,e;void main(){u=uv;vec3 p=position;float y=p.y/128.;p.x+=(sin(time*1.3+y*5.)*7.+sin(time*.7+y*9.)*3.)*y;p.z+=cos(time*1.1+y*4.)*7.*y;vec4 q=modelViewMatrix*vec4(p,1.);n=normalMatrix*normal;e=q.xyz;gl_Position=projectionMatrix*q;}",
        fragmentShader: `uniform float time,power,v,k;uniform vec3 light;varying vec2 u;varying vec3 n,e;${NOISE}
          void main(){float s=u.x*6.2832,t=time*v*3.4;vec2 q=vec2(cos(s-t+u.y*9.),sin(s-t+u.y*9.))*2.6;float a=fbm(q+vec2(u.y*13.,-t*.35))*.65+fbm(q*2.3+u.y*30.)*.35;float rim=abs(dot(normalize(n),normalize(e)));
          float body=smoothstep(.3,.72,a)*smoothstep(.0,.55,rim)*(1.-smoothstep(.72,1.,u.y))*smoothstep(0.,.03,u.y);vec3 c=mix(vec3(.09,.09,.1),vec3(.78,.74,.68),smoothstep(.3,.8,a));gl_FragColor=vec4(c*(light*.9+.1),min(.96,body*1.25)*k*power);}` }));
      m.renderOrder = 6; m.frustumCulled = false; this.funnel.add(m);
    });
    // things that fly around it
    const n = 260; this.junk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: .8 }), n); this.junk.frustumCulled = false; this.group.add(this.junk);
    this.bits = Array.from({ length: n }, (_, i) => { const R = k => dice(S, i * 13 + k); this.junk.setColorAt(i, new THREE.Color(["#7a5a3c", "#a8a29a", "#c8413a", "#e9e4d8", "#4a5c70", "#d8b43a"][i % 6])); return { y: Math.pow(R(1), 1.6) * 75, r: 1.1 + R(2) * 1.6, a: R(3) * 6.28, v: 2 + R(4) * 3, size: i % 9 === 0 ? new THREE.Vector3(.2, .25, 3) : new THREE.Vector3(.3 + R(5), .1 + R(6) * .3, .3 + R(7) * .8), spin: R(8) * 6 }; });
    this.cars = world.many(this.group, world.geometry("car"), world.painted({ metalness: .35, roughness: .4 }), Array.from({ length: 7 }, () => [0, -90, 0])); for (let i = 0; i < 7; i++) this.cars.setColorAt(i, new THREE.Color(["#e6e9ea", "#8e1420", "#e0a516", "#1c2a3c", "#a5adb3", "#e0a516", "#2d4a3e"][i]));
    const dust = []; for (let i = 0; i < 330; i++) { const time = s + .5 + i / 330 * 47, [x, z] = this.path(time), a = dice(S, i) * 6.28; dust.push({ at: [x + Math.cos(a) * 4, .6 + dice(S, i + 400) * 2, z + Math.sin(a) * 4], born: time, go: [Math.cos(a + 1.2) * 6 + way * 7, 2 + dice(S, i + 800) * 4, Math.sin(a + 1.2) * 6], life: 3.5 + dice(S, i + 1200) * 3, size: [3, 11], alpha: .6, color: ["#8f8478", "#a89a8a", "#6e665e"][i % 3] }); } this.smoke(dust);
    this.until = Math.max(this.until, s + 100); this.help(s + 46);
  }
  update(t) {
    super.update(t); const s = this.start, [x, z] = this.path(t); this.funnel.position.set(x, 0, z); this.power.value = ease(between(t, s + .3, s + 4)) * (1 - ease(between(t, s + 43, s + 49))); this.funnel.visible = this.junk.visible = this.cars.visible = this.power.value > 0;
    const close = Math.exp(-Math.pow(x / 45, 2)) * this.power.value; this.shake = Math.max(this.shake, close * .35); this.tower = close * .004 * Math.sin(at * 5);
    const m = M.clone(), q = new THREE.Quaternion(), v = new THREE.Vector3(), radius = y => 2.2 + 3.2 * y / 128 + 30 * Math.pow(y / 128, 3.2);
    this.bits.forEach((b, i) => { const a = b.a - t * b.v, y = b.y * (.85 + .15 * Math.sin(t + b.a)) + .5, r = (radius(y) + 1.6) * b.r; q.setFromEuler(new THREE.Euler(b.spin + t * 3, t * 4 + b.a, b.spin)); m.compose(v.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r), q, b.size); this.junk.setMatrixAt(i, this.power.value > .3 ? m : HIDE); }); this.junk.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 7; i++) { const t0 = this.when((-70 + i * 21) * this.way), k = between(t, t0, t0 + 12), a = i * 2 - t * 1.8, y = 28 * Math.sin(Math.min(1, k * 1.15) * Math.PI * .8), r = 5 + y * .22; q.setFromEuler(new THREE.Euler(t * 1.4 + i, t * 2, t + i)); m.compose(v.set(x + Math.cos(a) * r, Math.max(.6, y), z + Math.sin(a) * r), q, new THREE.Vector3(1.3, 1.3, 1.3)); this.cars.setMatrixAt(i, k > 0 && k < 1 ? m : HIDE); } this.cars.instanceMatrix.needsUpdate = true;
    if (Math.sin(at * 2.1) > .985 && this.power.value > .3) this.glow.push([x + 20, 110, z - 30, 190, FLASH]);
    world.carMove = c => { const gone = t > this.when(c.x) - .6 && t < s + 58 && Math.abs(c.x) < 100; return gone ? null : { y: 0, x: 0, turn: 0 }; };
  }
  city(t) { const s = this.start; return { dark: between(t, s + 8, s + 30) * .45 * (1 - between(t, s + 75, s + 100)), broken: between(t, s + 6, s + 35) * .7 * (1 - between(t, s + 80, s + 105)), storm: between(t, s - 1, s + 2) * (1 - between(t, s + 50, s + 60)), sky: t < s + 52 ? "storm" : null }; }
  sounds(t) { const s = this.start, x = Math.abs(this.path(t)[0]); return { ...this.siren(t), wind: (.2 + .7 * between(x, 130, 0)) * between(t, s, s + 3) * (1 - between(t, s + 44, s + 52)), "truck-siren": this.vehicles.some(v => v.moving) ? .14 : 0, calm: t < this.data.end ? .25 : 1 }; }
  text(t) { return t < this.over ? ["Tornado", "The elevators bring everybody to the lobby, far from the windows. Nobody goes out."] : this.safeText(t); }
  focus(t) { if (t > this.over + 4) return super.focus(t); const [x, z] = this.path(Math.max(t, this.start)); return { p: new THREE.Vector3(clamp(x, -120, 120), 20, z), r: 74, h: 34 }; }
  place() { const h = N * FLOOR; return [[this.way * 70, 19, 29], [-this.way * 30, 25, 22]]; }
}
const FLASH = new THREE.Color("#cfe0ff").multiplyScalar(.5);

// ---------- tsunami: the water comes along the streets ----------
class TsunamiEvent extends Disaster {
  constructor(data) {
    super(data); const s = this.start, S = this.seed; this.way = -1; this.dust = ["#dfe9ea", "#b9c4c4", "#9aa6a4"];      // it comes from the right
    this.damage(chooseBuildings(S, 13, b => b.h < 45 && Math.abs(b.x) > 26).map((b, n) => ({ b, fall: this.meet(b.x) + 1.2, build: s + 92 + n * 3, how: n % 2 ? "half" : "lean", angle: Math.PI })));
    const U = this.U = { time: world.clock, front: { value: 400 }, deep: { value: 0 }, light: Clouds.light, horizon: world.skyUniforms.horizon, top: world.skyUniforms.top, sun: world.skyUniforms.sun, sunColor: world.skyUniforms.sunColor, fogColor: { value: world.scene.fog.color }, haze: world.haze, mirror: { value: world.mirror.texture }, mirrorMatrix: world.mirrorMatrix, mirrorOn: { value: 0 } };
    // "position.x" is the distance behind the front, so the grid is very fine where the wave is
    const g = new THREE.PlaneGeometry(1, 520, 230, 150); g.rotateX(-Math.PI / 2); g.translate(.5, 0, -20); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, -2.2 + 640 * Math.pow(p.getX(i), 2.9)); }
    this.water = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: U,
      vertexShader: `uniform float time,front,deep;uniform mat4 mirrorMatrix;varying vec3 w,n0;varying vec4 vm;varying float crest,h0,dist;${NOISE}
        float edge(float z){return front+sin(z*.07+1.)*3.+(noise(vec2(z*.05,3.))-.5)*9.+(noise(vec2(z*.33,time*.9))-.5)*1.5;}
        // a thin and high wall of water: steep in front, softer behind
        float bore(float d,float z){float top=(8.6+2.2*noise(vec2(z*.11,time*.4)))*min(1.,deep*.4);return top*(d<2.4?smoothstep(-1.6,2.4,d):exp(-pow((d-2.4)/4.6,1.35)));}
        float wave(float d,float z,float x){float body=smoothstep(-1.4,3.,d);float s=sin(x*.21+time*1.5+z*.05)*.16+sin(z*.29-time*1.2+x*.13)*.13+(fbm(vec2(x*.16+time*.55,z*.16-time*.2))-.5)*1.1;return deep*body+bore(d,z)+s*body*min(1.,deep)-.8*(1.-body);}
        void main(){vec3 p=position;float d=p.x,z=p.z,e=edge(z),x=e+d,y=wave(d,z,x);float a=.35+d*.004;float dx=wave(d+a,z,x+a)-y,dz=wave(d,z+a,x)-y;n0=normalize(vec3(-dx/a,1.,-dz/a));
          float b=bore(d,z);crest=clamp(b/9.,0.,1.);h0=y;dist=d;x-=pow(crest,3.)*3.4;p=vec3(x,y,z);w=p;vm=mirrorMatrix*vec4(p.x,p.y*.15,p.z,1.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float time,deep,haze,mirrorOn;uniform vec3 light,horizon,top,sun,sunColor,fogColor;uniform sampler2D mirror;varying vec3 w,n0;varying vec4 vm;varying float crest,h0,dist;${NOISE}
        vec2 slope(vec2 p){float e=.12;float a=fbm(p);return vec2(a-fbm(p+vec2(e,0.)),a-fbm(p+vec2(0.,e)))/e;}
        float lace(vec2 p){float a=abs(noise(p)-.5),b=abs(noise(p*2.3+7.)-.5);return smoothstep(.09,.0,a)*.75+smoothstep(.08,.0,b)*.45;}
        void main(){if(h0<.02)discard;float away=distance(w,cameraPosition);vec2 run=vec2(time*2.4,0.);vec2 s=(slope(w.xz*.42+run*.5)*.55+slope(w.xz*1.25+vec2(time*1.9,time*.5))*.32)*min(1.,38./away+.12);
          vec3 n=normalize(n0+vec3(s.x,0.,s.y)*.55),e=normalize(cameraPosition-w);if(dot(n,e)<0.)n=reflect(n,e);float f=.03+.97*pow(1.-max(0.,dot(n,e)),5.);
          vec3 r=reflect(-e,n);r.y=abs(r.y);vec3 sky=mix(horizon,top,clamp(r.y*1.4,0.,1.));vec2 uv=clamp(vm.xy/max(vm.w,1e-4)+n.xz*.07,vec2(.002),vec2(.998));vec3 city=min(texture2D(mirror,uv).rgb,vec3(5.));sky=mix(sky,city,mirrorOn*.85*(1.-crest));
          // muddy green in the deep part. The thin top of the wave lets the light through
          float mud=fbm(w.xz*.05+time*.03);vec3 body=mix(vec3(.018,.062,.066),vec3(.075,.082,.058),mud)*(light*1.5+.06);body+=vec3(.05,.33,.3)*(light+.05)*(pow(crest,2.)*.5+.6*smoothstep(3.,1.,dist)*smoothstep(0.,7.,h0));
          vec3 c=mix(body,sky,f);float spec=pow(max(0.,dot(r,normalize(sun))),260.);c+=sunColor*spec*2.2;
          float streak=lace(vec2(w.x*.33+time*1.1,w.z*.9)+slope(w.xz*.2)*.5);float where=smoothstep(.42,.75,fbm(w.xz*.09+vec2(time*.35,2.)));float foam=streak*where*.6*smoothstep(90.,0.,dist);
          float torn=fbm(w.xz*.8+vec2(time*1.3,0.))*.6+fbm(w.xz*2.7+vec2(time*2.1,h0))*.4,fall=fbm(vec2(w.z*1.7+fbm(w.zy*.5)*1.5,h0*.22+time*1.6))*.65+noise(vec2(w.z*5.,h0*.6+time*3.))*.35;
          float face=smoothstep(3.,1.2,dist),lip=smoothstep(.72,1.,crest+(torn-.5)*.5);foam=max(foam,lip*mix(smoothstep(.3,.6,torn),1.,face*.5));foam=max(foam,face*smoothstep(.5,.78,fall+.2*crest)*.75);foam=max(foam,face*smoothstep(1.6,.2,h0+(torn-.5)*2.5));foam=max(foam,(1.-face)*smoothstep(.5,.68,torn)*smoothstep(22.,3.,dist)*.8);
          vec3 white=vec3(.86,.93,.95)*(light*1.15+.07)*(.75+.35*torn);c=mix(c,white,clamp(foam,0.,.95));
          float k=1.-exp(-haze*haze*away*away);gl_FragColor=vec4(mix(c,fogColor,k),mix(.9,.985,smoothstep(0.,1.5,h0)));}` }));
    this.water.frustumCulled = false; this.water.renderOrder = 2; this.group.add(this.water); world.flood = this.water;
    // drops and mist that fly from the top of the wave
    const spray = []; for (let i = 0; i < 620; i++) { const time = s + 4 + i / 620 * 42, z = dice(S, i + 3e3) < .6 ? 12 + dice(S, i) * 26 : -110 + dice(S, i) * 210, x = this.frontAt(time) + (dice(S, i + 700) - .3) * 4; spray.push({ at: [x, 6 + dice(S, i + 1400) * 5, z], born: time, go: [-13 - dice(S, i + 2100) * 9, 3 + dice(S, i + 2800) * 7, (dice(S, i + 3500) - .5) * 5], life: 1.3 + dice(S, i + 4200) * 1.5, size: [1, 3.5 + dice(S, i + 4900) * 5], alpha: .55, color: "#eaf4f6" }); } this.smoke(spray);
    const n = 220; this.junk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: .8 }), n); this.junk.frustumCulled = false; this.group.add(this.junk);
    this.bits = Array.from({ length: n }, (_, i) => { const R = k => dice(S, i * 11 + k); this.junk.setColorAt(i, new THREE.Color(["#7a5a3c", "#8a6a44", "#c8413a", "#e9e4d8", "#3a78c0", "#d8b43a", "#5a4632"][i % 7])); const street = i % 3; return { x: R(1) * 240, z: street === 0 ? 16 + R(2) * 20 : street === 1 ? 2 + R(2) * 11 : -28 + R(2) * 10, a: R(3) * 6, size: i % 4 === 0 ? new THREE.Vector3(3 + R(4) * 2, .2, .3) : new THREE.Vector3(.5 + R(4), .3 + R(5) * .5, .5 + R(6)), v: 4 + R(7) * 5 }; });
    this.until = Math.max(this.until, s + 125); this.once.push([s + 22, "fall", .5], [s + 27, "glass", .5]); this.help(s + 30, { ground: 0, roofs: 3 });
  }
  update(t) {
    super.update(t); const s = this.start, front = this.front = this.frontAt(t), deep = this.deep = 3.6 * between(t, s + 1, s + 5) * (1 - ease(between(t, s + 60, s + 84)));
    world.flood = this.water; this.U.front.value = front; this.U.deep.value = deep; this.U.mirrorOn.value = world.mirrorReady ? 1 : 0; this.water.visible = t > s + 1 && deep > .02;
    const height = this.height = x => { const d = x - front, body = clamp((d + 1.4) / 4.4, 0, 1); return Math.max(0, deep * body + 5 * Math.exp(-(((d - 3) / 4) ** 2)) * Math.min(1, deep)); };
    const m = M.clone(), q = new THREE.Quaternion(), v = new THREE.Vector3(); this.junk.visible = this.water.visible;
    this.bits.forEach((b, i) => { const x = ((b.x - Math.max(0, t - s - 6) * b.v) % 240 + 240) % 240 - 120, y = height(x); if (x < front + 3 || y < .25) { this.junk.setMatrixAt(i, HIDE); return; } q.setFromEuler(new THREE.Euler(Math.sin(t * 1.3 + b.a) * .2, b.a + t * .3, Math.cos(t * 1.1 + b.a) * .2)); m.compose(v.set(x, y + .05 + Math.sin(t * 1.6 + b.a) * .12, b.z), q, b.size); this.junk.setMatrixAt(i, m); }); this.junk.instanceMatrix.needsUpdate = true;
    world.carMove = c => { const y = height(c.x), k = between(y, .4, 1.6); c.float = t > s + 4 && t < s + 84 ? (c.float ?? 0) + (y > .4 ? .02 * k : 0) : 0; return { y: Math.max(0, y - 1) * 1, x: -Math.max(0, t - this.meet(c.x)) * 1.6 * (t < s + 84 ? 1 : 0), turn: k * (Math.sin(t * .4 + c.z) * .9 + c.z), tilt: k * Math.sin(t * 1.5 + c.x) * .14, gone: t > s + 62 && t < s + 88 }; };
    if (this.water.visible && Math.abs(front) < 60) this.shake = Math.max(this.shake, .25);
  }
  // The front leaves the right side of the city 4 s after the alarm, and is at our tower after 21 s
  frontAt(t) { return t < this.start + 44 ? mix(255, -330, between(t, this.start + 4, this.start + 44)) : -400; }
  meet(x) { return this.start + 4 + (255 - x) / 585 * 40; }
  city(t) { const s = this.start; return { dark: between(t, s + 20, s + 35) * .5 * (1 - between(t, s + 88, s + 108)), broken: between(t, s + 18, s + 34) * .25 * (1 - between(t, s + 88, s + 110)), storm: .5 * between(t, s, s + 3) * (1 - between(t, s + 78, s + 90)), sky: t < s + 80 ? "sea" : null }; }
  sounds(t) { const s = this.start; return { ...this.siren(t), flood: this.deep > .1 ? Math.min(.85, .15 + this.deep * .2 * between(260 - this.front, 0, 260)) : 0, calm: t < this.data.end ? .2 : 1 }; }
  text(t) { const s = this.start; return t < s + 19 ? ["Tsunami warning", "The elevators do not go down. They bring everybody up, above the water."] : t < this.over ? ["The water is in the city", "The elevators wait on floor " + Math.max(...this.data.floors) + ". The lobby is closed."] : this.safeText(t); }
  place() { const h = N * FLOOR; return [[-31, 15, 33], [16, 5, 22]]; }
  focus(t) { return t > this.start + 34 ? super.focus(t) : { p: new THREE.Vector3(clamp(this.frontAt(t) + 4, -90, 105), 5, 23), r: 62, h: 30, side: -1.45 }; }
}

// ---------- the volcano ----------
class VolcanoEvent extends Disaster {
  constructor(data) {
    super(data); const s = this.start, S = this.seed, C = this.crater = world.fuji.localToWorld(new THREE.Vector3(0, 118 * .95, 0)), plume = [];
    for (let i = 0; i < 420; i++) { const born = s + .3 + i / 420 * 86, a = dice(S, i) * 6.28, r = dice(S, i + 500); plume.push({ at: [C.x + Math.cos(a) * 9, C.y - 4, C.z + Math.sin(a) * 9], born, go: [Math.cos(a) * 9 + 6, 7 + r * 17, Math.sin(a) * 8 + 2], life: 24 + r * 18, size: [22, 70 + r * 74], alpha: .92, color: ["#4a4346", "#5a5052", "#393438"][i % 3] }); }
    // low ash clouds that come to the city
    for (let i = 0; i < 90; i++) plume.push({ at: [-120 + dice(S, i) * 240, 45 + dice(S, i + 90) * 50, -150 + dice(S, i + 190) * 90], born: s + 14 + dice(S, i + 290) * 50, go: [4, -.4, 5], life: 22, size: [30, 62], alpha: .26, color: "#6d6664" }); this.smoke(plume);
    // burning stones: a fountain at the top, and some that fly to the city
    const n = 900, g = new THREE.PlaneGeometry(1, 1), a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const w = dice(S, i) * 6.28, r = Math.pow(dice(S, i + 600), .7); a.set([C.x, C.y - 3, C.z, dice(S, i + 700) * 7], i * 4); b.set([Math.cos(w) * r * 26, 30 + dice(S, i + 800) * 44, Math.sin(w) * r * 26, 2 + dice(S, i + 900) * 4.5], i * 4); }
    g.setAttribute("at", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("go", new THREE.InstancedBufferAttribute(b, 4)); this.power = { value: 0 };
    this.fountain = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: Clouds.time, power: this.power },
      vertexShader: "uniform float time;attribute vec4 at,go;varying vec2 u;varying float k;void main(){u=uv*2.-1.;float t=mod(time+at.w,7.);k=1.-t/7.;vec3 p=at.xyz+go.xyz*t*(.8+.2*sin(floor((time+at.w)/7.)*7.));p.y-=5.2*t*t;vec4 q=viewMatrix*vec4(p,1.);q.xy+=position.xy*go.w*2.2;gl_Position=projectionMatrix*q;}",
      fragmentShader: "uniform float power;varying vec2 u;varying float k;void main(){float f=max(0.,1.-length(u));gl_FragColor=vec4(mix(vec3(1.,.12,.01),vec3(1.,.75,.25),k)*f*f*4.5*power,1.);}" }), n); this.fountain.frustumCulled = false; this.fountain.renderOrder = 6; this.group.add(this.fountain);
    const mouth = C.clone().multiplyScalar(.5); mouth.y = C.y * .95; const goals = chooseBuildings(S, 5, b => b.x < 90, 3), wishes = [];
    for (let i = 0; i < 64; i++) { const b = i % 12 === 1 ? goals[(i - 1) / 12] : null; wishes.push({ from: mouth, aim: k => b && k < 3 ? new THREE.Vector3(b.x + (dice(S, i + k) - .5) * b.w * .5, b.h * .9, b.z) : placeToHit(S, i + k * 97, i % 3 === 0), t1: s + 4 + i / 64 * 66 + dice(S, i + 60) * 1.5, T: 5.2 + dice(S, i + 90), arc: 75 + dice(S, i + 95) * 75, size: b ? 3 : 1.1 + dice(S, i + 80) * 1.9, fire: i % 4 === 0 || b ? 24 : 0 }); }
    if (data.fall) wishes.push({ tower: true, from: mouth, aim: () => new THREE.Vector3(0, N * FLOOR * .8, -2), t1: data.fall, T: 5.6, arc: 120, size: 3.6, fire: 0 });
    const plan = planStrikes(this, wishes, 17); this.damage(plan.hits.map((h, i) => ({ ...h, build: s + 94 + i * 1.5 }))); this.bombs = new Strikes(this, plan.list, { until: s + 110 });
    // ash that falls like grey snow
    const m = 5200, v = new Float32Array(m * 3); for (let i = 0; i < m; i++) v.set([dice(S, i) * 110 - 55, dice(S, i + 6e3) * 50, dice(S, i + 12e3) * 110 - 55], i * 3); const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(v, 3)); this.ashPower = { value: 0 };
    this.flakes = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: world.clock, power: this.ashPower, eye: { value: new THREE.Vector3() }, light: Clouds.light },
      vertexShader: "uniform float time;uniform vec3 eye;varying float f;void main(){vec3 p=position;p.y=mod(p.y-time*2.4,50.);p.x+=sin(time*.7+p.y*.5+position.z)*1.2+time*1.1;p.xz=mod(p.xz-eye.xz+55.,110.)-55.+eye.xz;p.y+=max(0.,eye.y-25.);vec4 q=viewMatrix*vec4(p,1.);f=smoothstep(55.,30.,-q.z)*smoothstep(1.,3.,-q.z);gl_PointSize=clamp(95./-q.z,1.5,7.);gl_Position=projectionMatrix*q;}",
      fragmentShader: "uniform float power;uniform vec3 light;varying float f;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vec3(.7,.68,.66)*(light+.06),(1.-d*2.)*f*power);}" })); this.flakes.frustumCulled = false; this.group.add(this.flakes);
    const near = world.buildings.filter(b => Math.hypot(b.x, b.z) < 70); glassRain(this, near, s + 1.5, s + 7, s + 100, 300); this.once.push([s, "eruption", 1], [s + 2.5, "glass", .4], [s + 22, "eruption", .7], [s + 45, "eruption", .7]); this.bombs.sounds(this.once); this.until = Math.max(this.until, s + 150); this.help(s + 26);
  }
  update(t) {
    super.update(t); const s = this.start; this.power.value = between(t, s, s + 1.5) * (1 - ease(between(t, s + 72, s + 90))); this.ashPower.value = .85 * between(t, s + 8, s + 24) * (1 - between(t, s + 84, s + 100)); this.flakes.visible = this.ashPower.value > .01; this.flakes.material.uniforms.eye.value.copy(camera.position); this.fountain.visible = this.power.value > .01;
    const tremble = Math.max(between(t, s, s + 1) * (1 - between(t, s + 5, s + 9)), .7 * between(t, s + 22, s + 23) * (1 - between(t, s + 26, s + 29)), .7 * between(t, s + 45, s + 46) * (1 - between(t, s + 49, s + 52))); this.shake = Math.max(this.shake, tremble * .7); this.tower = tremble * .005 * Math.sin(at * 6.3); this.tremble = tremble;
    this.shake = Math.max(this.shake, this.bombs.update(t));
    const C = this.crater; if (this.power.value > 0) this.glow.push([C.x, C.y + 6, C.z, 270 * this.power.value * (.9 + .1 * Math.sin(at * 9)), EMBER]); if (this.power.value > .4 && Math.sin(at * 3.7) * Math.sin(at * 1.3) > .88) this.glow.push([C.x + 45 + Math.sin(Math.floor(at)) * 40, C.y + 90, C.z, 230, FLASH]);
  }
  city(t) { const s = this.start; return { lean: this.tremble * .004 * Math.sin(at * 8.1), dark: between(t, s + 12, s + 30) * .3 * (1 - between(t, s + 100, s + 120)), broken: between(t, s + 2, s + 7) * .15 * (1 - between(t, s + 100, s + 125)), ash: between(t, s + 12, s + 70) * (1 - between(t, s + 108, s + 145)), lava: between(t, s, s + 7) * (1 - between(t, s + 88, s + 125)), sky: t < s + 90 ? "ash" : null }; }
  sounds(t) { const s = this.start; return { ...this.siren(t), wind: .1 * this.ashPower.value, "truck-siren": this.vehicles.some(v => v.moving) ? .13 : 0, calm: t < this.data.end ? .25 : 1 }; }
  text(t) { if (this.data.fall && t > this.data.fall - 14 && t < this.data.fall + 47) return this.safeText(t); return t < this.over ? ["Mount Fuji erupts", "Lava and ash fall on the city. The elevators wait at the closest floor."] : this.safeText(t); }
  place() { return [[7, 50, 92], [-13, 50, -30]]; }
  focus(t) { const q = this.bombs.next(t); return { p: q ? q.stop ?? q.to : null, r: 80, h: 60 }; }
}
// Somewhere in the city, but not on our tower. "street": on the big street, where the user looks
function placeToHit(S, i, street) {
  let x = (dice(S, i + 300) - .5) * (street ? 130 : 390), z = street ? 21 + dice(S, i + 400) * 13 : -190 + dice(S, i + 400) * 320; if (Math.abs(x) < halfW + 9 && z < 11 && z > -26) x += (x < 0 ? -1 : 1) * (halfW + 14);
  const roof = world.buildings.find(b => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2); return new THREE.Vector3(x, roof ? roof.h * .9 : .1, z);
}
// The first building on the way of a flying stone, or null. gone(b): it already fell, so the stone flies over it
const NEVER = [8, 29], pen = new THREE.Ray();
function firstOnTheWay(q, gone) {
  const a = q.from.clone(), b = new THREE.Vector3(), d = new THREE.Vector3(), hit = new THREE.Vector3(), tower = new THREE.Box3(new THREE.Vector3(-halfW, 0, -DEPTH), new THREE.Vector3(halfW, N * FLOOR + 3, 0));
  for (let i = 1; i <= 70; i++) {
    const k = i / 70; b.copy(q.from).lerp(q.to, k); b.y += (q.arc ?? 0) * 4 * k * (1 - k); d.copy(b).sub(a); const L = d.length(); pen.set(a, d.clone().normalize()); let best = null, near = L + .01;
    if (a.y < 330) { if (pen.intersectBox(tower, hit) && hit.distanceTo(a) < near) { near = hit.distanceTo(a); best = { tower: true }; } world.boxes.forEach((box, n) => { if (pen.intersectBox(box, hit) && hit.distanceTo(a) < near && !gone(world.buildings[n])) { near = hit.distanceTo(a); best = { b: world.buildings[n] }; } }); }
    if (best) return { ...best, k: (i - 1 + Math.min(1, near / L)) / 70 }; a.copy(b);
  }
  return null;
}
// Every stone that hits a building destroys this building. Close to a building it can also happen, but not always.
// wishes: { from, aim(try), t1, T: seconds in the air, arc, size, fire, tower }. Returns the stones, and the buildings that fall
function planStrikes(event, wishes, most) {
  const S = event.seed, list = [], hits = [], of = b => hits.find(h => h.b === b);
  wishes.sort((a, b) => a.t1 - b.t1).forEach((w, i) => {
    for (let k = 0; k < 12; k++) {
      const to = w.aim(k), from = typeof w.from === "function" ? w.from(to) : w.from, q = { ...w, from, to, t0: w.t1 - w.T, aim: undefined }; if (w.tower) { list.push(q); return; }
      const way = firstOnTheWay(q, b => { const h = of(b); return h && h.how === "down" && h.fall + 4 < w.t1; }); if (way?.tower) continue;
      const r = dice(S, i * 3 + 811), angle = Math.atan2(to.z - from.z, to.x - from.x);
      if (way) {
        const { b } = way; if (of(b) || hits.length >= most || NEVER.includes(b.type) || b.h > 125) continue;
        q.k = way.k; q.t1 = q.t0 + way.k * w.T; q.stop = Strikes.path(q, way.k, new THREE.Vector3()); q.house = true;
        hits.push({ b, fall: q.t1 + .12, how: r < (w.size > 2.2 ? .48 : .3) ? "down" : r < .85 ? "half" : "lean", angle });
      } else {
        const b = world.buildings.find(b => !NEVER.includes(b.type) && b.h < 90 && !of(b) && Math.hypot(Math.max(0, Math.abs(to.x - b.x) - b.w / 2), Math.max(0, Math.abs(to.z - b.z) - b.d / 2)) < 3 + w.size * 1.6); if (b && hits.length < most && r < .45) hits.push({ b, fall: w.t1 + .5, how: r < .24 ? "tilt" : "half", angle: Math.atan2(b.z - to.z, b.x - to.x) });
        event.station(to.x, to.z, 5.5 + w.size, w.t1);
      }
      list.push(q); w.done?.(q); return;
    }
  });
  return { list, hits };
}

// ---------- meteors: big stones from space. They are very fast, and leave deep holes in the street ----------
class MeteorEvent extends Disaster {
  constructor(data) {
    super(data); const s = this.start, S = this.seed, side = this.side = dice(S, 1) < .5 ? -1 : 1, goals = chooseBuildings(S, 5, undefined, 3), exits = ENTRANCES.map((e, i) => [e, dice(S, i + 40)]).sort((a, b) => a[1] - b[1]).map(e => e[0]), wishes = [], holes = [];
    const from = to => new THREE.Vector3(to.x + side * (70 + dice(S, to.x) * 50), 340, to.z - 110 - dice(S, to.z) * 50);
    // a hole in the street needs a free place: not on the lane of the ambulances, and not on another hole
    const free = (i, k, r) => { for (let n = 0; n < 20; n++) { const u = dice(S, i * 31 + k * 7 + n), w = dice(S, i * 5 + k + n + 80), main = i % 5 < 2 || i % 5 === 4 && r > 5, roads = [[0, -145], [0, -23.25], [0, 86], [0, 148], [1, -150], [1, 150], [1, 0]], [side, at] = roads[Math.floor(dice(S, i * 3 + n + 7) * 7)], x = main ? (u - .5) * 118 : side ? at + (w - .5) * 3 : (u - .5) * 300, z = main ? 20.5 + r + w * Math.max(0, 13 - r * 2) : side ? (at === 0 ? 52 + u * 100 : -170 + u * 300) : at + (w - .5) * 3; if (holes.every(h => Math.hypot(h.x - x, h.z - z) > h.r + r + 3) && ENTRANCES.every(([a, b]) => Math.abs(a - x) > 7 + r || Math.abs(b - z) > 2.5 + r)) return [x, z]; } return null; };
    const n = 32; for (let i = 0; i < n; i++) {
      const kind = i === n - 3 ? "giant" : i === 7 && dice(S, 9) < .75 ? "station" : i % 5 === 1 ? "house" : i % 5 === 3 ? "city" : "street", size = kind === "giant" ? 4.6 : kind === "house" ? 3.2 : kind === "station" ? 2 : 1.8 + dice(S, i + 80) * 1.5, b = kind === "house" ? goals[Math.floor(i / 5)] ?? null : null, r = size * 1.42; let hole = null;
      wishes.push({ kind, from, t1: s + 1.5 + i / n * 43 + dice(S, i + 60) * 1.4, T: 1.7, size, fire: kind === "house" ? 20 : 0, aim: k => { if (kind === "city") return placeToHit(S, i + k * 97, false); if (b && k < 4) return new THREE.Vector3(b.x + (dice(S, i + k) - .5) * b.w * .4, b.h * .8, b.z); if (kind === "station" && k < 3) { const e = exits[k]; return new THREE.Vector3(e[0], .1, e[1]); } hole = free(i, k, r) ?? [(dice(S, i + k) - .5) * 90, 27]; return new THREE.Vector3(hole[0], .1, hole[1]); } });
      wishes.at(-1).done = q => { if (!q.house && kind !== "station") holes.push({ x: q.to.x, z: q.to.z, r }); };
    }
    if (data.fall) wishes.push({ kind: "house", tower: true, from, aim: () => new THREE.Vector3(1, N * FLOOR * .72, -1), t1: data.fall, T: 1.7, size: 4, fire: 0 });
    const plan = planStrikes(this, wishes, 17);
    this.damage(plan.hits.map((h, i) => ({ ...h, build: s + 66 + i * 1.5 }))); this.rocks = new Strikes(this, plan.list, { color: "#9fe8ff", trail: "#e6e2dc", space: true, until: s + 92 });
    // every stone that fell on the street made a crater
    this.craters = plan.list.filter(q => !q.house && !q.tower && q.kind !== "station" && q.to.y < 1).slice(0, HOLES - ENTRANCES.length).map(q => ({ x: q.to.x, z: q.to.z, full: q.size * 1.42, t: q.t1, r: 0 })); this.makeCraters();
    // many small ones burn high in the sky, already during the warning
    this.little = Array.from({ length: 120 }, (_, i) => ({ t0: this.alarm + 2 + dice(S, i + 500) * (s + 46 - this.alarm), x: (dice(S, i + 600) - .5) * 520, z: -120 - dice(S, i + 700) * 260, y: 130 + dice(S, i + 800) * 130 }));
    glassRain(this, world.buildings.filter(b => Math.hypot(b.x, b.z - 15) < 75), s + 2, s + 45, s + 88, 1300); this.signs = new FallingSigns(this, s + 3, s + 42, s + 90, 14); this.rocks.sounds(this.once); this.once.push([s + 3, "glass", .6], [s + 13, "glass", .6], [s + 24, "glass", .6], [s + 36, "glass", .6]); for (const q of plan.list) if (q.size > 2.6) this.once.push([q.t1 + .1, "quake", .7]); this.help(s + 30);
  }
  // Real holes: the street is cut open, and under it is a bowl of broken ground with a wall of earth around it
  makeCraters() {
    const line = [[0, -.56], [.2, -.55], [.42, -.46], [.62, -.3], [.8, -.1], [.92, .08], [1.02, .17], [1.14, .13], [1.32, .05], [1.62, -.03]], g = new THREE.LatheGeometry(line.map(p => new THREE.Vector2(...p)), 56), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), bump = Math.sin(a * 5 + 1) * .5 + Math.sin(a * 11 + r * 9) * .3 + Math.sin(a * 23) * .2; p.setY(i, p.getY(i) + bump * .055 * Math.min(1, r * 2) * (r > 1.5 ? 0 : 1)); const wide = r > .95 ? 1 + bump * .07 : 1; p.setX(i, x * wide); p.setZ(i, z * wide); }
    const n = Math.max(1, this.craters.length); this.heat = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute("heat", this.heat);
    this.bowls = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { light: Clouds.light, sun: world.skyUniforms.sun, time: world.clock, night: world.night },
      vertexShader: "attribute float heat;varying vec3 w,l;varying float hot;void main(){hot=heat;l=position;vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}",
      fragmentShader: `uniform vec3 light,sun;uniform float time;varying vec3 w,l;varying float hot;${NOISE}void main(){float f=fbm(w.xz*1.7),g=fbm(w.xz*5.+9.),r=length(l.xz);vec3 n=normalize(cross(dFdx(w),dFdy(w)));if(n.y<0.)n=-n;n=normalize(n+vec3(f-.5,0.,g-.5)*1.1);
        vec3 earth=mix(vec3(.13,.09,.065),vec3(.3,.235,.18),f),tar=vec3(.045,.047,.055)*(.6+g);vec3 c=mix(earth,tar,smoothstep(.72,.98,r)*smoothstep(.35,.6,g+.15));c*=.45+.75*smoothstep(0.,.95,r);float d=max(0.,dot(n,normalize(sun)));
        vec3 col=c*(light*(1.3+1.8*d)+.045);float crack=smoothstep(.1,.0,abs(fbm(w.xz*1.3+3.)-.5));col+=vec3(1.,.34,.07)*(pow(max(0.,1.-r*1.25),2.)*1.4+crack*(1.-smoothstep(.3,.9,r))*1.3)*hot;gl_FragColor=vec4(col,1.);}` }), n); this.bowls.frustumCulled = false; this.group.add(this.bowls);
    // stones around the holes, and a ring of dust that runs over the ground
    const m = 26 * n, S = this.seed; this.bits = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .95, flatShading: true }), m); this.bits.frustumCulled = false; this.bits.castShadow = true; for (let i = 0; i < m; i++) this.bits.setColorAt(i, new THREE.Color(["#4a4640", "#6b5a4a", "#2c2d31", "#85735f"][i % 4])); this.group.add(this.bits);
    this.waves = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: "varying vec2 u;varying float k;void main(){u=position.xz;k=instanceMatrix[1].y;vec4 p=instanceMatrix*vec4(position.x,0.,position.z,1.);gl_Position=projectionMatrix*viewMatrix*p;}", fragmentShader: "varying vec2 u;varying float k;void main(){float r=length(u),a=smoothstep(.72,.95,r)*(1.-smoothstep(.95,1.,r));gl_FragColor=vec4(vec3(.75,.85,1.)*a*k*.8,1.);}" }), n); this.waves.frustumCulled = false; this.waves.renderOrder = 5; this.group.add(this.waves);
    const dust = []; this.craters.forEach((c, i) => { for (let k = 0; k < 40; k++) { const a = k / 40 * 6.28, v = 13 + dice(S, i * 50 + k) * 8; dust.push({ at: [c.x + Math.cos(a) * c.full, .8, c.z + Math.sin(a) * c.full], born: c.t + .05, go: [Math.cos(a) * v, .8, Math.sin(a) * v], life: 5 + dice(S, k) * 3, size: [2, 10], alpha: .62, color: ["#a8998a", "#8d8074", "#c2b5a4"][k % 3] }); } }); this.smoke(dust);
  }
  update(t) {
    super.update(t); const hit = this.rocks.update(t), S = this.seed; this.hit = hit; this.shake = Math.max(this.shake, hit * 2.2); this.tower = hit * .016 * Math.sin(at * 9); const e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), z = new THREE.Vector3(); let near = 0;
    this.craters.forEach((c, i) => {
      const age = t - c.t, end = this.start + 92, k = age < 0 ? 0 : ease(between(age, 0, .18)) * (1 - ease(between(t, end - 6 + i * .3, end + i * .3))); c.r = c.full * k * .97; this.heat.setX(i, Math.exp(-Math.max(0, age) / 14));
      if (k > .01) { M.makeScale(c.full * k, c.full * k, c.full * k); M.setPosition(c.x, 0, c.z); this.bowls.setMatrixAt(i, M); } else this.bowls.setMatrixAt(i, HIDE);
      if (age > 0 && age < 1.5) { const r = 5 + age * 46; M.makeScale(r, Math.pow(1 - age / 1.5, 1.5), r); M.setPosition(c.x, .09, c.z); this.waves.setMatrixAt(i, M); } else this.waves.setMatrixAt(i, HIDE);
      for (let j = 0; j < 26; j++) { const R = n => dice(S + i * 3, j * 9 + n), n = i * 26 + j; if (age < 0 || k < .02) { this.bits.setMatrixAt(n, HIDE); continue; } const T = .7 + R(1) * 1.9, a = Math.min(age, T), d = c.full * (1.1 + R(2) * 2.6) * a / T, w = R(3) * 6.28, size = (.16 + R(4) * .5) * k; v.set(c.x + Math.cos(w) * d, Math.max(size * .5, 4.9 * a * (T - a) + size * .5), c.z + Math.sin(w) * d); this.bits.setMatrixAt(n, M.compose(v, q.setFromEuler(e.set(R(5) * 6 + a * 7, R(6) * 6, a * 5)), z.set(size, size * .75, size))); }
      if (age > 0 && age < .7) near = Math.max(near, 1 - age / .7);
    });
    this.heat.needsUpdate = this.bowls.instanceMatrix.needsUpdate = this.bits.instanceMatrix.needsUpdate = this.waves.instanceMatrix.needsUpdate = true;
    for (const q of this.little) { const k = (t - q.t0) / 1.3; if (k > 0 && k < 1) for (let j = 0; j < 5; j++) this.glow.push([q.x - this.side * (k - j * .02) * 130, q.y - (k - j * .02) * 90, q.z + (k - j * .02) * 60, 5 * Math.sin(k * Math.PI) * (1 - j * .17), j ? SPACE : HOT]); }
    // cars close to a hole fly away, and all the others jump
    world.carMove = car => { for (const c of this.craters) { const d = Math.hypot(car.x - c.x, car.z0 - c.z); if (c.r > .3 && d < c.full + 3.2) { const age = t - c.t, T = 1.5, a = Math.min(age, T), way = (car.x - c.x || 1) < 0 ? -1 : 1; return { x: way * (c.full + 4.5) * a / T, y: Math.max(0, 9 * a * (T - a)) + (age > T ? .35 : 0), turn: a * 1.3 * way, tilt: a / T * 2.7, gone: false }; } } return { x: 0, y: Math.abs(Math.sin(at * 17 + car.x)) * hit * .35, turn: Math.sin(at * 13 + car.x) * hit * .04 }; };
  }
  city(t) { const s = this.start; return { lean: this.hit * .013 * Math.sin(at * 11), dark: between(t, s + 4, s + 30) * .55 * (1 - between(t, s + 72, s + 96)), broken: between(t, s + 2, s + 36) * .9 * (1 - between(t, s + 78, s + 104)), sky: t < s + 52 ? "meteor" : null }; }
  sounds(t) { return { ...this.siren(t), "truck-siren": this.vehicles.some(v => v.moving) ? .13 : 0, calm: t < this.data.end ? .25 : 1 }; }
  text(t) { if (this.data.fall && t > this.data.fall - 14 && t < this.data.fall + 47) return this.safeText(t); return t < this.over ? ["Meteors", "Stones from space make holes in the street. The elevators wait at the closest floor, and people run to the underground."] : this.safeText(t); }
  place() { return [[7, 44, 96], [2, 34, -6]]; }
  // The stone that comes next
  focus(t) { const q = this.rocks.next(t); return { p: q ? q.stop ?? q.to : null, r: 76, h: 58 }; }
}
const SPACE = new THREE.Color("#7fe6ff").multiplyScalar(.75);

// ---------- the giant: a guardian lion of a temple, as an armoured machine with fire inside ----------
class MonsterEvent extends Disaster {
  constructor(data) {
    super(data); const s = this.start, S = this.seed;
    // Two ways through the city. It does not need a street: it breaks a building, walks through it, and goes on behind it.
    // [time, x, z, angle]: N to our tower, S away from it, E and W along the street. "fire": from, to, close to which building
    const A = dice(S, 2) < .5, P = Math.PI, N0 = P / 2, E0 = 0, W0 = P, way = A
      ? { keys: [[-13, 0, 150, N0], [2, 0, 52, N0], [13.5, 0, 50, N0], [17, -12, 34, P * .72], [20.5, -30, 24, P * .8], [22.5, -36, 17, N0], [25, -36, 12, N0], [29, -36, -14, N0], [31.5, -35, -23, N0 * .4], [33.5, -30, -23.5, E0], [43, 14, -23.5, E0], [46, 24, -22, -N0 * .7], [48.5, 25, -14, -N0], [53, 25, 12, -N0], [56, 27, 23, -N0 * .4], [58, 27, 24, .15], [66, 27, 24, .15], [68.5, 18, 27, N0 * 1.4], [71, 4, 33, N0], [79, 4, 33, N0], [81, 10, 32, 0], [83, 20, 31, -N0], [85.5, 21, 36, -N0], [92, 22, 70, -N0], [96, 20, 86, -N0 * 1.3], [98, 4, 90, -N0], [105, 0, 150, -N0]], fires: [[6, 13, 42, -5], [59, 65.5, 60, -6], [72, 78, -53, -6]] }
      : { keys: [[-13, 0, 150, N0], [2, 0, 52, N0], [13.5, 0, 50, N0], [17, 14, 34, P * .28], [20.5, 34, 24, P * .2], [22.5, 42, 17, N0], [25, 42, 12, N0], [29, 42, -14, N0], [31.5, 40, -23, N0 * 1.6], [33.5, 34, -23.5, W0], [44, -28, -23.5, W0], [47, -35, -22, P * 1.3], [49.5, -36, -14, P * 1.5], [54, -36, 12, P * 1.5], [57, -37, 23, P * 1.2], [59, -37, 24, P * .95], [66, -37, 24, P * .95], [69, -20, 27, .35], [71.5, -4, 33, N0], [79, -4, 33, N0], [81, -12, 32, W0], [83.5, -21, 31, P * 1.5], [85.5, -22, 36, P * 1.5], [92, -22, 70, P * 1.5], [96, -20, 86, P * 1.7], [98, -4, 90, P * 1.5], [105, 0, 150, P * 1.5]], fires: [[6, 13, -53, -6], [59.5, 65.5, -61, 49], [72, 78, 25, -6]] };
    this.side = A ? 1 : -1; this.keys = way.keys.map(([t, ...q]) => [s + t, ...q]);
    const used = [], closest = (x, z) => { const b = world.buildings.filter(b => ![8, 29].includes(b.type) && b.h < 125 && !used.includes(b)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; used.push(b); return b; };
    this.attacks = way.fires.map(([a, b, x, z], i) => ({ from: s + a, to: s + b, target: i === 2 && data.fall ? { tower: true, x: 0, z: -DEPTH / 2, w: halfW * 2, d: DEPTH, h: N * FLOOR } : closest(x, z) }));
    // every building that its body touches breaks
    const touched = world.buildings.filter(b => !used.includes(b)).map(b => { for (let q = s - 12; q < s + 104; q += .25) { const [x, angle, z] = this.at(q), c = Math.cos(angle), n = -Math.sin(angle); for (const f of [17, 8, 0, -10]) if (Math.abs(x + c * f - b.x) < b.w / 2 + 3.2 && Math.abs(z + n * f - b.z) < b.d / 2 + 3.2) return { b, time: q, angle: Math.atan2(n, c) }; } return null; }).filter(Boolean).sort((a, b) => a.time - b.time);
    this.smashes = touched.filter(q => q.b.h > 12).map(q => q.time); this.goingThrough = touched;
    this.damage([...this.attacks.filter(a => !a.target.tower).map((a, i) => ({ b: a.target, fall: a.to - 1, build: s + 112 + i * 3, how: i === 1 ? "half" : "down", angle: Math.atan2(a.target.z - 24, .01) })), ...touched.map((q, n) => ({ b: q.b, fall: q.time - .5, build: s + 116 + n * 2, how: "down", angle: q.angle }))].slice(0, 19)); this.makeBody();
    const street = world.buildings.filter(b => Math.abs(b.z - 10) < 60 && Math.abs(b.x) < 80); glassRain(this, street, s + 3, s + 80, s + 118, 1600); this.signs = new FallingSigns(this, s + 4, s + 74, s + 120, 16, (x, z) => Math.abs(z - 22) < 34);
    for (const q of touched) if (Math.abs(q.b.z - 24) < 40) this.station(q.b.x, q.b.z < 20 ? 10 : 38, 11, q.time + 1); ENTRANCES.forEach(([x, z], i) => { for (let q = s; q < s + 100; q += .3) { const [a, , b] = this.at(q); if (Math.hypot(a - x, b - z) < 8) { this.station(x, z, 1, q); break; } } });
    this.once.push([s - 12, "roar", .6], [s + 2.4, "roar", 1], [s + 3, "glass", .9], [s + 56, "roar", 1], [s + 71, "roar", .9], ...this.attacks.map(a => [a.from, "flame", 1]), ...this.smashes.flatMap(q => [[q, "boom", 1], [q + .3, "glass", .8]]));
    for (let time = s - 12.5, k = this.STEP / 2; time < s + 104; time += k) { const [x, , z, w] = this.at(time); if (w > .5) this.once.push([time, "step", .95 * Math.min(1, 55 / (20 + Math.hypot(x, z)))]); }
    const wall = f => f.z > 30 ? f.z - f.d / 2 - .5 : f.z + f.d / 2 + .5;
    this.fires = this.attacks.flatMap(({ target: f, from, to }, k) => [0, 1, 2, 3, 4, 5, 6].map(i => { const q = flames(this.group, 0, 0, .5); q.mesh.position.set(f.x + (dice(S, i + k * 9) - .5) * f.w * .7, 4 + dice(S, i + 9 + k * 9) * Math.min(f.h * .7, 30), wall(f)); q.mesh.scale.set(1.4, 2.3, 1); q.time = [from + .6 + i * .4, to + 22]; q.falls = to - 1; q.high = q.mesh.position.y; return q; }));
    this.smoke(this.attacks.flatMap(({ target: f, from }, k) => Array.from({ length: 150 }, (_, i) => ({ at: [f.x + (dice(S, i) - .5) * f.w * .7, 9 + dice(S, i + 50) * 16, wall(f)], born: from + 1.2 + i / 150 * 36, go: [1.5 - dice(S, i + 80) * 3, 5 + dice(S, i + 90) * 3, f.z > 30 ? -1.4 : 1.4], life: 11, size: [2.5, 14], alpha: .62, color: ["#3a3436", "#4a4446", "#5a5354"][i % 3] }))));
    this.fireball = this.makeBreath(); this.until = Math.max(this.until, s + 130); this.help(s + 58);
    // five helicopters fight against it. [in front, to the side, height]
    this.fighters = [[40, 6, 33], [33, -7, 43], [-36, 7, 37], [-44, -6, 47], [4, 0, 62]].map((place, i) => ({ place, copter: new Copter(this, "fight"), i })); const rockets = [];
    for (let i = 0; i < 5; i++) for (let time = s + 4 + i * .6; time < s + 92; time += 2.3 + dice(S, i * 40 + time) * 1.4) { const [x, , z] = this.at(time + .8), from = this.flight(i, time), goal = new THREE.Vector3(x + (dice(S, time) - .5) * 9, 16 + dice(S, time + 5) * 12, z + (dice(S, time + 9) - .5) * 7); rockets.push({ from, to: goal, t0: time, t1: time + clamp(from.distanceTo(goal) / 46, .4, 1.4), size: .3, small: true }); }
    this.rockets = new Strikes(this, rockets, { color: "#ffd9a0", trail: "#c9ccd2", until: s + 104 }); this.rockets.sounds(this.once);
    this.beams = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 18, 1, true).translate(0, -.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: "varying float k;void main(){k=-position.y;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}", fragmentShader: "varying float k;void main(){gl_FragColor=vec4(vec3(.6,.85,1.)*.2*(1.-k),1.);}" }), 5); this.beams.frustumCulled = false; this.group.add(this.beams);
  }
  get STEP() { return 2.3; }
  // Where it is: [x, angle, z, does it walk]
  at(t) {
    const K = this.keys; let i = 1; while (i < K.length - 1 && t > K[i][0]) i++; const a = K[i - 1], b = K[i], k = between(t, a[0], b[0]), e = ease(k), far = Math.hypot(b[1] - a[1], b[2] - a[2]);
    return [mix(a[1], b[1], k), mix(a[3], b[3], e), mix(a[2], b[2], k), (far > 3 || Math.abs(b[3] - a[3]) > .5) && k > 0 && k < 1 ? 1 : 0];
  }
  // The helicopters stay over the roofs. [in front, to the side, height]
  flight(i, t) {
    const [forward, side, high] = [[42, 8, 52], [35, -11, 60], [-34, 11, 55], [-42, -9, 64], [6, 0, 74]][i], place = t => { const [x, a, z] = this.at(t), c = Math.cos(a), n = -Math.sin(a), f = forward + Math.sin(t * .5 + i * 2) * 5, o = side + Math.sin(t * .8 + i) * 2; return [x + c * f - n * o, z + n * f + c * o]; };
    let X = 0, Z = 0, Y = 0; for (const d of [-2, -1, 0, 1, 2]) { const [x, z] = place(t + d); X += x / 5; Z += z / 5; let y = high; for (const b of this.tall ??= [...world.buildings.filter(b => b.h > 42 && Math.abs(b.x) < 110 && Math.abs(b.z) < 130), { x: 0, z: -DEPTH / 2, w: halfW * 2, d: DEPTH, h: N * FLOOR }]) if (Math.abs(x - b.x) < b.w / 2 + 9 && Math.abs(z - b.z) < b.d / 2 + 9) y = Math.max(y, b.h + 10); Y += y / 5; }
    const p = new THREE.Vector3(X, Y + Math.sin(t * .9 + i * 1.7) * 3, Z), s = this.start, come = 1 - ease(between(t, s - 3 + i * .8, s + 4 + i * .8)), go = ease(between(t, s + 97, s + 107)); return p.add(new THREE.Vector3((i % 2 ? 1 : -1) * 150 * (come + go), 50 * (come + go), 110 * (come + go)));
  }

  makeBody() {
    // "paint" of every corner: 1 on a plate, 1 on a golden part, how open the place is, 1 between the plates
    const U = this.skin = { time: world.clock, heat: { value: .4 }, sky: { value: new THREE.Color() } }, material = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: .3, metalness: .8, envMapIntensity: 1.7 });
    material.onBeforeCompile = q => {
      Object.assign(q.uniforms, U); q.vertexShader = "attribute vec4 paint;varying vec4 vPaint;varying vec3 vP;\n" + q.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvPaint=paint;vP=position;");
      q.fragmentShader = `uniform float time,heat;uniform vec3 sky;varying vec4 vPaint;varying vec3 vP;float hh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
        float nn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}\n` + q.fragmentShader
        .replace("#include <map_fragment>", `float ep=fwidth(vPaint.x)+.02,eg=fwidth(vPaint.y)+.02,plate=smoothstep(.5-ep,.5+ep,vPaint.x),gold=smoothstep(.5-eg,.5+eg,vPaint.y),open=vPaint.z,wear=nn(vP*1.1)*.6+nn(vP*3.7)*.4;
          vec3 own=mix(vec3(.012,.012,.016),mix(vec3(.042,.047,.062),vec3(.1,.108,.138),wear),plate);own=mix(own,vec3(.72,.43,.13)*(.8+.3*wear),gold);diffuseColor.rgb=own*(.35+.65*open);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.75,mix(.2,.44,wear),max(plate,gold));")
        .replace("#include <emissivemap_fragment>", "float pulse=.7+.3*sin(time*2.4-vP.x*.35+vP.y*.2);totalEmissiveRadiance+=mix(vec3(1.,.13,.02),vec3(1.,.42,.08),heat)*(1.-max(plate,gold))*pulse*(.6+3.4*heat);{float edge=pow(1.-abs(dot(normalize(vViewPosition),normal)),4.);totalEmissiveRadiance+=sky*edge*(.42+.4*gold)*open;}");
    };
    const part = (name, parent, x, y, z) => { const g = new THREE.Group(), m = new THREE.Mesh(world.geometry("lion-" + name), material); m.castShadow = m.receiveShadow = true; g.position.set(x, y, z); g.add(m); parent.add(g); return g; };
    const B = this.beast = new THREE.Group(); this.group.add(B); this.body = part("body", B, 0, 0, 0); this.head = part("head", this.body, 15.8, 25.8, 0); this.jaw = part("jaw", this.head, 2.4, -.9, 0); this.tail = part("tail", this.body, -14, 19.5, 0);
    this.legs = [[9, 4.7, 0], [9, -4.7, .5], [-9.7, 4.3, .5], [-9.7, -4.3, 0]].map(([x, z, phase]) => { const thigh = part("thigh", this.body, x, 14.8, z), foot = part("foot", thigh, -.6, -6.6, 0); return { thigh, foot, phase, back: x < 0 }; });
    // the mane: three rings of bent metal blades with a line of light
    const steel = new THREE.MeshStandardMaterial({ color: "#1c2436", roughness: .22, metalness: .9, envMapIntensity: 2, side: THREE.DoubleSide }), rim = new THREE.MeshStandardMaterial({ color: "#b98a35", roughness: .25, metalness: 1, envMapIntensity: 1.8 }), line = this.line = new THREE.MeshBasicMaterial({ color: "#ff7a2a" });
    const outline = k => { const s = new THREE.Shape(); s.moveTo(-.5 * k, 0); s.bezierCurveTo(-1.15 * k, 2.2, -.95 * k, 4.4, .25 * k, 7); s.bezierCurveTo(.75 * k, 4.8, 1.0 * k, 2.4, .5 * k, 0); s.closePath(); return s; };
    const bend = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) - .055 * y * y + Math.pow(p.getX(i), 2) * -.16); } g.computeVertexNormals(); return g; };
    const cut = (k, depth, z) => bend(new THREE.ExtrudeGeometry(outline(k), { depth, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1, steps: 1, curveSegments: 14 }).translate(0, 0, z));
    const stripe = bend(new THREE.PlaneGeometry(.11, 4.6, 1, 14).translate(0, 3.1, .3)), places = [], q = new THREE.Quaternion(), out = new THREE.Vector3(), m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    [[17, 3.7, .6, .62, .92], [19, 4.0, -1.1, .84, .72], [21, 4.1, -2.9, 1.06, .5]].forEach(([n, r, x, size, lift], ring) => { for (let i = 0; i < n; i++) {
      const a = (i + (ring % 2) * .5) / n * Math.PI * 2; if (Math.cos(a) < -.86) continue; out.set(0, Math.cos(a), Math.sin(a)); Y.set(-1, 0, 0).multiplyScalar(1 - lift * .55).addScaledVector(out, lift).normalize(); X.crossVectors(Y, out).normalize(); Z.crossVectors(X, Y).normalize();
      const s = size * (1 + .16 * Math.sin(i * 2.4)) * (Math.cos(a) < -.3 ? .78 : 1); m.makeBasis(X, Y, Z); m.scale(new THREE.Vector3(s, s, s)); m.setPosition(x, 2.2 + out.y * r, out.z * r); places.push(m.clone());
    } });
    const blades = (parent, list) => { for (const [g, material] of [[this.bladeShape ??= cut(1, .12, 0), steel], [this.rimShape ??= cut(1.09, .05, -.06), rim], [stripe, line]]) { const b = new THREE.InstancedMesh(g, material, list.length); list.forEach((x, i) => b.setMatrixAt(i, x)); b.frustumCulled = false; b.castShadow = material !== line; parent.add(b); } };
    blades(this.head, places);
    blades(this.tail, [-1.15, -.6, 0, .6, 1.15].map((a, i) => new THREE.Matrix4().compose(new THREE.Vector3(1.3, 11.6, Math.sin(a) * .9), q.setFromEuler(new THREE.Euler(a, Math.PI / 2, 0)).clone(), new THREE.Vector3(1, 1, 1).multiplyScalar([.62, .8, 1, .8, .62][i]))));
    // teeth, eyes, and the fire in the throat
    const bone = new THREE.MeshStandardMaterial({ color: "#d9d3c4", roughness: .3, metalness: .35, envMapIntensity: 1.3 }), tooth = (parent, x, y, z, r, h, down) => { const t = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10).translate(0, h / 2, 0), bone); t.position.set(x, y, z); if (down) t.rotation.x = Math.PI; t.castShadow = true; parent.add(t); };
    for (const s of [-1, 1]) { [[9.1, .4, 1.9], [8.1, .24, .8], [7.3, .26, .95], [6.5, .24, .85], [5.7, .22, .75], [4.9, .2, .65]].forEach(([x, r, h], i) => tooth(this.head, x, .05, s * (1.15 + i * .1), r, h, true)); [[6.9, .36, 1.6], [6.0, .22, .75], [5.2, .22, .8], [4.4, .2, .7], [3.6, .2, .6]].forEach(([x, r, h], i) => tooth(this.jaw, x + 1, -.75, s * (1.1 + i * .1), r, h, false)); }
    this.eyes = new THREE.MeshBasicMaterial({ color: "#ffb52a" }); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), this.eyes); e.scale.set(.85, .26, .3); e.position.set(6.15, 3.3, s * 2.0); e.rotation.set(0, s * -.25, .2); this.head.add(e); }
    this.throat = new THREE.MeshBasicMaterial({ color: "#ff6a1a" }); const fire = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), this.throat); fire.scale.set(1.5, .75, .95); fire.position.set(3.6, -.7, 0); this.head.add(fire);
    B.scale.setScalar(1.12);
  }
  // The fire from its throat: a bright core, and big flames around it
  makeBreath() {
    const n = 900, g = new THREE.PlaneGeometry(1, 1), id = new Float32Array(n * 2); for (let i = 0; i < n; i++) id.set([i / n, rnd(i + 5)], i * 2); g.setAttribute("id", new THREE.InstancedBufferAttribute(id, 2));
    const U = { time: world.clock, a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, power: { value: 0 }, reach: { value: 0 } }, mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
      vertexShader: "uniform float time,reach;uniform vec3 a,b;attribute vec2 id;varying vec2 u;varying float k,s0;void main(){u=uv;float s=fract(id.x+time*(1.5+id.y*.35));k=s;s0=id.y;if(s>reach){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 r=vec3(fract(id.y*17.),fract(id.y*31.),fract(id.y*53.))-.5;vec3 p=mix(a,b,min(1.,s*1.12))+r*(1.+11.*s*s+(s>.88?9.:0.))+vec3(0.,s*s*2.5,0.);vec4 q=viewMatrix*vec4(p,1.);float z=2.4+9.5*s,w=id.y*6.+time*3.;q.xy+=mat2(cos(w),-sin(w),sin(w),cos(w))*position.xy*z;gl_Position=projectionMatrix*q;}",
      fragmentShader: `uniform float power;varying vec2 u;varying float k,s0;${NOISE}void main(){float d=length(u-.5)*2.,f=clamp(1.15-d-(fbm(u*3.4+s0*20.)-.3)*1.05,0.,1.);f=smoothstep(0.,.7,f);if(f<.01)discard;vec3 c=mix(vec3(1.,.8,.36)*1.7,mix(vec3(1.,.36,.04)*1.35,vec3(.72,.07,.01),smoothstep(.45,1.,k)),smoothstep(.0,.42,k+(1.-f)*.35));gl_FragColor=vec4(c,f*power*(1.-smoothstep(.86,1.,k))*.62);}` }), n);
    mesh.frustumCulled = false; mesh.renderOrder = 7; this.group.add(mesh); return { U, mesh };
  }
  update(t) {
    super.update(t); const s = this.start, [x, angle, z, walks] = this.at(t); this.move = mix(this.move ?? walks, walks, .1); const p = t / this.STEP * Math.PI * 2, B = this.beast, go = ease(between(t, s + 102, s + 105)); this.now = [x, z];
    B.visible = t > s - 13 && t < s + 105; B.position.set(x, -40 * go, z); B.rotation.y = angle;
    this.body.position.y = -1.1 + Math.abs(Math.sin(p)) * .55 * this.move + Math.sin(t * 1.2) * .15; this.body.rotation.z = Math.sin(p * 2) * .012 * this.move; this.body.rotation.x = Math.sin(p) * .03 * this.move;
    for (const { thigh, foot, phase, back } of this.legs) { const a = p + phase * Math.PI * 2, swing = Math.sin(a) * .42 * this.move, lift = Math.max(0, Math.cos(a)) * this.move; thigh.rotation.z = swing + (back ? .1 : 0); foot.rotation.z = -swing * .55 - lift * .75 - (back ? .1 : 0); }
    const pulse = (a, b, c = .8) => ease(between(t, s + a, s + a + c)) * (1 - ease(between(t, s + b, s + b + 1))), roar = Math.max(pulse(2, 5), pulse(55.5, 58), pulse(70.5, 72.5)), attack = this.attacks.find(q => t > q.from - 1.6 && t < q.to + 1.2), fire = this.fire = attack ? ease(between(t, attack.from, attack.from + .6)) * (1 - ease(between(t, attack.to - .6, attack.to + .5))) : 0, warm = attack ? between(t, attack.from - 1.6, attack.from) * (1 - between(t, attack.to, attack.to + 1.2)) : 0, small = pulse(-12, -9);
    // before it breaks a building it rises on its back legs, and then it throws its weight on the wall
    let rise = 0, slam = 0; for (const q of [...this.smashes, ...(this.data.fall ? [this.data.fall] : [])]) { rise = Math.max(rise, ease(between(t, q - 1.5, q - .5)) * (1 - ease(between(t, q - .35, q + .1)))); slam = Math.max(slam, between(t, q - .3, q + .05) * (1 - between(t, q + .1, q + 1.1))); } this.slam = slam; this.body.rotation.z += .34 * rise - .1 * slam; this.body.position.y += 3.4 * rise; for (const { thigh, foot, back, phase } of this.legs) if (!back) { thigh.rotation.z += (phase ? 1.15 : .8) * rise - .5 * slam; foot.rotation.z -= .9 * rise; } else thigh.rotation.z -= .3 * rise;
    const goal = this.goal ??= new THREE.Vector3(); if (attack) goal.set(attack.target.x + Math.sin(t * 1.1) * attack.target.w * .25, Math.min(attack.target.h * .6, 13 + Math.sin(t * .8) * 6), attack.target.z + attack.target.d / 2 * (attack.target.z > 30 ? -1 : 1)); let turn = attack ? Math.atan2(-(goal.z - z), goal.x - x) - angle : 0; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); this.look = mix(this.look ?? 0, clamp(turn, -1.25, 1.25) * (attack ? 1 : 0), .12);
    this.head.rotation.set(Math.sin(at * 23) * .02 * (roar + fire), this.look, .32 * roar + .16 * small - .24 * fire + Math.sin(p) * .05 * this.move + Math.sin(t * .9) * .03, "YXZ"); this.jaw.rotation.z = -(.06 + .46 * Math.max(roar, fire, small * .7) + .04 * Math.sin(t * 2)); this.tail.rotation.set(Math.sin(t * 1.3) * .22, 0, -.15 + Math.sin(t * .8) * .1);
    this.skin.heat.value = .3 + .7 * Math.max(roar, fire, warm);
    this.skin.sky.value.copy(world.now.horizon).lerp(new THREE.Color(1, .8, .7), .25); const heat = this.skin.heat.value; this.line.color.setRGB(1, .3, .05).multiplyScalar(.9 + 3 * heat); this.eyes.color.setRGB(1, .52, .1).multiplyScalar(2.2 + 2.5 * heat); this.throat.color.setRGB(1, .32, .05).multiplyScalar(.15 + 3.5 * Math.max(0, heat - .3));
    B.updateMatrixWorld(); const mouth = this.head.localToWorld(new THREE.Vector3(8.5, -.4, 0)), U = this.fireball.U;
    U.a.value.copy(mouth); U.b.value.copy(goal); U.power.value = fire; U.reach.value = attack ? between(t, attack.from, attack.from + .7) : 0; this.fireball.mesh.visible = fire > .01;
    if (warm > .02 && B.visible) this.glow.push([mouth.x, mouth.y, mouth.z, 12 * warm + 4 * fire, EMBER]); if (fire > .01) for (let k = 0; k < 4; k++) this.glow.push([mix(mouth.x, goal.x, k / 3), mix(mouth.y, goal.y, k / 3), mix(mouth.z, goal.z, k / 3), (11 + k * 7) * fire * (.85 + .15 * Math.sin(at * 21 + k)), EMBER]);
    for (const q of this.fires) { const down = between(t, q.falls, q.falls + 3); q.mesh.position.y = mix(q.high, Math.min(q.high, 1 + q.high * .12), down); const k = ease(between(t, q.time[0], q.time[0] + 2)) * (1 - ease(between(t, q.time[1] - 8, q.time[1]))); q.power.value = k; q.mesh.visible = k > .01; if (k > .02) this.glow.push([q.mesh.position.x, q.mesh.position.y + 2, q.mesh.position.z + 1, 13 * k * (.9 + .1 * Math.sin(at * 13 + q.high)), EMBER]); }
    if (roar > .05) for (let i = 0; i < 3; i++) this.glow.push([mouth.x, mouth.y, mouth.z, ((at * 40 + i * 25) % 75) * roar, ROAR]);
    // the helicopters
    const v = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, -1, 0);
    for (const { copter, i } of this.fighters) {
      if (t < s - 2 || t > s + 107) { copter.hide(); this.beams.setMatrixAt(i, HIDE); continue; } const h = this.flight(i, t), then = this.flight(i, t - .4), lights = between(t, s + 3, s + 5) * (1 - between(t, s + 96, s + 98)); copter.put(h, Math.atan2(-(z - h.z), x - h.x), t, .12 + Math.min(.25, h.distanceTo(then) * .02));
      v.set(x - h.x, 17 - h.y, z - h.z); const L = v.length(); q.setFromUnitVectors(up, v.normalize()); M.compose(h, q, new THREE.Vector3(4, L, 4)); this.beams.setMatrixAt(i, lights > .5 ? M : HIDE);
    }
    this.beams.instanceMatrix.needsUpdate = true; this.rockets.update(t);
    const near = Math.min(1, 40 / (15 + Math.hypot(x, z - 10))), beat = walks ? Math.pow(Math.max(0, 1 - ((t % (this.STEP / 2)) / (this.STEP / 2)) * 2.4), 2) * near : 0; this.shake = Math.max(this.shake, beat * .75, roar * .5 * near, slam * 1.3 * near); this.tower = (beat * .004 + slam * .008) * Math.sin(at * 9) + roar * .003 * Math.sin(at * 17);
    world.carMove = c => { const d = Math.hypot(c.x - x, c.z - z), close = d < 17 && B.visible, flat = t < s + 112 && t > this.whenPassed(c); return t > s + 112 ? { y: 0, x: 0, turn: 0 } : flat || close ? { y: 0, x: -3, turn: Math.sin(c.x) * 1.4, tilt: Math.sin(c.x * 3) * .5, gone: t > s + 108 } : { y: Math.abs(Math.sin(at * 20 + c.x)) * beat * .25, x: 0, turn: 0 }; };
  }
  // When does it step on this car? (never: a very late time)
  whenPassed(c) { if (t < this.start) return 1e9; this.crushed ??= new Map(); if (!this.crushed.has(c)) { let time = 1e9; for (let q = this.start; q < this.start + 100; q += .3) { const [x, , z] = this.at(q); if (Math.hypot(c.x - x, c.z - z) < 10) { time = q; break; } } this.crushed.set(c, time); } return this.crushed.get(c); }
  city(t) { const s = this.start; return { dark: between(t, s + 2, s + 6) * .55 * (1 - between(t, s + 108, s + 128)), broken: between(t, s + 3, s + 40) * (1 - between(t, s + 110, s + 134)), sky: t < s + 101 ? "alarm" : null }; }
  sounds(t) { const s = this.start; return { ...this.siren(t), heli: Math.max(this.rescue.sound(t), .3 * between(t, s - 2, s + 5) * (1 - between(t, s + 97, s + 106))), "truck-siren": this.vehicles.some(v => v.moving) ? .12 : 0, calm: t < this.data.end ? .2 : 1 }; }
  text(t) { const s = this.start; if (this.data.fall && t > this.data.fall - 14 && t < this.data.fall + 47) return this.safeText(t); return t < s + 85 ? ["The monster is in the city", "It breaks buildings and walks through them. Nobody uses the elevators. Helicopters fight against it."] : t < this.over + 6 ? ["The monster walks away", "The helicopters bring it out of the city."] : this.safeText(t); }
  focus(t) { if (t > this.start + 104) return super.focus(t); const [x, a, z] = this.at(t); return { p: new THREE.Vector3(x + Math.cos(a) * 7, 19, z - Math.sin(a) * 7), r: 84, h: 48, side: Math.atan2(Math.cos(a), -Math.sin(a)) + .75 * this.side }; }
}
const ROAR = new THREE.Color("#7fd8ff").multiplyScalar(.22);
