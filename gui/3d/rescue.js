// Help for the city: helicopters, ambulances and people who look for others under the stones.
// Also "Strikes": things that fly and explode (stones of the volcano, meteors, rockets).

const EMBER_LOW = new THREE.Color("#ff5a14").multiplyScalar(.28);
const FIRE_GLOW = new THREE.Color("#ff7a26").multiplyScalar(.9), HOT = new THREE.Color("#ffd9a0").multiplyScalar(1.3);

// ---------- helicopters ----------
class Copter {
  static shapes() {
    if (Copter.parts) return Copter.parts;
    const body = (main, second, lamp) => shape([
      { side: [[3.4, -.2], [3.9, .5], [3.2, 1.35], [1.9, 1.95], [-1.2, 2.1], [-2.6, 1.5], [-7.4, 1.35], [-7.5, .95], [-2.4, -.1], [-1.4, -.45], [2.4, -.5]], w: 1.9, bevel: .28, color: main },
      { side: [[3.55, .45], [3.0, 1.35], [1.85, 1.85], [1.75, .55]], w: 1.7, bevel: .1, color: "#0e161f" }, { box: [-.3, .35, 0, 3.6, .34, 2.52], color: second }, { box: [-.2, 1.2, 0, 1.7, .8, 2.5], color: "#141c26" },
      { side: [[-7.6, .8], [-6.8, .9], [-7.5, 3.1], [-8.3, 3.1]], w: .16, bevel: .03, color: second }, { box: [-6.7, 1.3, 0, .8, .1, 2.6], color: main }, { box: [-.3, 2.35, 0, 1.6, .5, .9], color: "#2a2f3a" }, { box: [-.2, 2.75, 0, .26, .6, .26], color: "#1a1c20" },
      ...[-1, 1].flatMap(z => [{ tube: [[-2.2, -1.15, z * 1.15], [2.5, -1.15, z * 1.15], .07], color: "#2a2d33" }, { tube: [[-1.2, -1.15, z * 1.15], [-1, -.4, z * .8], .05], color: "#2a2d33" }, { tube: [[1.5, -1.15, z * 1.15], [1.3, -.4, z * .8], .05], color: "#2a2d33" }]),
      { box: [3.5, -.35, 0, .4, .3, .5], color: lamp, lamp: true } ]);
    const guns = shape([-1, 1].flatMap(z => [{ box: [.2, .1, z * 1.7, .7, .12, 1.4], color: "#3a4250" }, { box: [.4, -.12, z * 2.2, 2, .5, .5], color: "#262c36" }]));
    return Copter.parts = { rescue: body("#f2f4f6", "#e8461e", "#fff6dc"), fight: body("#46525f", "#e0a516", "#d8f0ff"), guns, paint: world.painted({ metalness: .35, roughness: .38 }),
      rotor: new THREE.CircleGeometry(5.6, 40).rotateX(-Math.PI / 2), blade: shape([{ box: [0, 0, 0, 11, .06, .34], color: "#1a1d22" }, { box: [0, .01, 0, .34, .06, 11], color: "#1a1d22" }]), blur: new THREE.MeshBasicMaterial({ color: "#aab4c4", transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide }) };
  }
  constructor(event, kind) {
    const P = Copter.shapes(), g = this.group = new THREE.Group(), body = new THREE.Mesh(P[kind], P.paint); g.rotation.order = "YXZ"; body.castShadow = true; g.add(body); if (kind === "fight") g.add(new THREE.Mesh(P.guns, P.paint));
    this.blade = new THREE.Mesh(P.blade, P.paint); this.blade.position.set(-.2, 3.05, 0); const blur = new THREE.Mesh(P.rotor, P.blur); blur.position.set(-.2, 3.1, 0); this.tail = new THREE.Mesh(P.blade, P.paint); this.tail.scale.setScalar(.17); this.tail.rotation.x = Math.PI / 2; this.tail.position.set(-7.8, 2.2, .3); g.add(this.blade, blur, this.tail); g.visible = false; event.group.add(g); this.event = event; this.kind = kind;
  }
  // yaw 0: it looks to +x
  put(p, yaw, t, tilt = 0) {
    const g = this.group; g.visible = true; g.position.copy(p); g.position.y += Math.sin(t * 1.4 + p.x) * .3; g.rotation.set(Math.sin(t * .9 + p.z) * .05, yaw, -tilt); this.blade.rotation.y = at * 31; this.tail.rotation.y = at * 40; const on = Math.sin(at * 9 + p.x) > .3;
    if (on) this.event.glow.push([p.x, p.y - .9, p.z, 2.6, this.kind === "rescue" ? LAMP["#ff2020"] : SPARK]); const nose = g.localToWorld(new THREE.Vector3(3.7, -.35, 0)); this.event.glow.push([nose.x, nose.y, nose.z, 2.4, SPARK]);
  }
  hide() { this.group.visible = false; }
}

// ---------- things that fly to a place and explode ----------
// list: { from, to, t0, t1, arc, size, fire: seconds it burns, small, still: it hits something that moves }
class Strikes {
  constructor(event, list, { color = "#ff5a14", trail = "#5a504c", rock = true, until, space = false }) {
    this.space = space;
    this.event = event; this.list = list; this.until = until; const S = event.seed, puffs = [], p = new THREE.Vector3();
    list.forEach((q, i) => {
      const T = q.t1 - q.t0, n = q.small ? 5 : space ? 46 : 30; q.end = q.stop ?? q.to; for (let k = 0; k < n; k++) { const time = q.t0 + (k + .5) / n * T; this.at(q, time, p); puffs.push({ at: p.toArray(), born: time, go: [.4, .7, .2], life: q.small ? 1.1 : space ? 9 : 4.2, size: q.small ? [.3, 1.3] : [q.size * .8, q.size * 3.4], alpha: q.small ? .35 : .55, color: trail }); }
      const m = q.small ? 7 : 44; for (let k = 0; k < m; k++) { const a = dice(S + i, k) * 6.28, r = dice(S + i, k + 50), up = dice(S + i, k + 90), hot = !space && k % 3 === 0, big = q.small ? .22 : 1; puffs.push({ at: [q.end.x + Math.cos(a) * r * 2 * big, q.end.y + .4 + r, q.end.z + Math.sin(a) * r * 2 * big], born: q.t1 + r * .12, go: [Math.cos(a) * (5 + r * 14) * big, (3 + up * 19) * big, Math.sin(a) * (5 + r * 14) * big], life: (hot ? 2.2 : 5 + up * 6) * (q.small ? .35 : 1), size: [2 * big, (7 + r * 9) * big], alpha: .85, color: hot ? "#ff9a4a" : (space ? ["#8d8074", "#a8998a", "#6e6257"] : ["#4a4240", "#6a5e56", "#9a8c7c"])[k % 3] }); }
      if (q.fire) for (let k = 0; k < 26; k++) puffs.push({ at: [q.end.x + (dice(S, k + i) - .5) * 2, q.end.y + 2, q.end.z + (dice(S, k + i + 40) - .5) * 2], born: q.t1 + 1 + k / 26 * q.fire, go: [1, 5, .4], life: 7, size: [1.6, 8], alpha: .5, color: "#3f3a3a" });
    });
    event.smoke(puffs);
    if (rock) {
      const g = new THREE.DodecahedronGeometry(1, 1), v = g.attributes.position; for (let i = 0; i < v.count; i++) { const k = .82 + .3 * rnd(Math.round(v.getX(i) * 91 + v.getY(i) * 57 + v.getZ(i) * 33)); v.setXYZ(i, v.getX(i) * k, v.getY(i) * k, v.getZ(i) * k); } g.computeVertexNormals();
      this.rock = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: space ? "#3a3633" : "#1d100c", emissive: color, emissiveIntensity: space ? .9 : 1.5, roughness: .9, flatShading: true }), list.length); this.rock.frustumCulled = false; event.group.add(this.rock);
    }
    // black marks on the street, and fires
    const marks = space ? [] : list.filter(q => !q.small && !q.stop && q.end.y < 1); this.marks = marks; this.mark = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, uniforms: { time: world.clock },
      vertexShader: "varying vec2 u;varying vec3 w;void main(){u=uv*2.-1.;vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}",
      fragmentShader: `uniform float time;varying vec2 u;varying vec3 w;${NOISE}void main(){float d=length(u),n=fbm(w.xz*1.4),a=1.-smoothstep(.35,.95,d+(n-.5)*.8);float crack=smoothstep(.06,.0,abs(noise(w.xz*1.1)-.5))*(1.-smoothstep(.2,.75,d));vec3 c=vec3(.02,.016,.014)+vec3(1.,.22,.03)*crack*1.7*(.7+.3*sin(time*3.+w.x));gl_FragColor=vec4(c,a*.93);}` }), Math.max(1, marks.length)); this.mark.frustumCulled = false; this.mark.renderOrder = 1; event.group.add(this.mark);
    this.fires = list.filter(q => q.fire).map((q, i) => { const f = flames(event.group, 0, 0, .3); f.mesh.position.copy(q.end); f.mesh.scale.set(1.3, 1.7, 1.3).multiplyScalar(q.size > 2 ? 1.25 : 1); f.mesh.rotation.y = i; f.q = q; return f; });
  }
  // k: 0 at the beginning of the way, 1 at the end. A building can be earlier on this way (q.k), and there the stone stops (q.stop)
  static path(q, k, out) { out.copy(q.from).lerp(q.to, k); out.y += (q.arc ?? 0) * 4 * k * (1 - k); return out; }
  at(q, t, out) { return Strikes.path(q, clamp((t - q.t0) / (q.t1 - q.t0), 0, 1) * (q.k ?? 1), out); }
  // For the camera in the sky: some of the hits, not too far from our street, with enough time between them
  next(t) {
    if (!this.show) { this.show = []; for (const q of [...this.list].sort((a, b) => a.t1 - b.t1)) { const p = q.stop ?? q.to, last = this.show.at(-1); if (Math.hypot(p.x, p.z) < 120 && (!last || q.t1 > last.t1 + 5.5)) this.show.push(q); else if (last && q.t1 < last.t1 + 2 && q.size > last.size + .8 && Math.hypot(p.x, p.z) < 120) this.show[this.show.length - 1] = q; } }
    return this.show.find(q => q.t1 > t - 2.8) ?? this.show.at(-1);
  }
  update(t) {
    const p = new THREE.Vector3(), glow = this.event.glow, e = new THREE.Euler(), s = new THREE.Vector3(), turn = new THREE.Quaternion(); let shake = 0;
    this.list.forEach((q, i) => {
      const on = t > q.t0 && t < q.t1; if (this.rock) { if (on) { turn.setFromEuler(e.set(t * 5 + i, t * 3, 0)); this.rock.setMatrixAt(i, M.compose(this.at(q, t, p), turn, s.setScalar(q.size))); } else this.rock.setMatrixAt(i, HIDE); }
      if (on) { const n = q.small ? 2 : 15; for (let k = 0; k < n; k++) { this.at(q, t - k * (q.small ? .03 : .045), p); if (t - k * .045 < q.t0) break; glow.push([p.x, p.y, p.z, (q.small ? 1.6 : q.size * 5.5) * (1 - k / n * .75), k ? this.space ? SPACE : FIRE_GLOW : HOT]); } }
      const age = t - q.t1; if (age >= 0 && age < 1.1) { const big = (q.small ? 5 : 17 + q.size * 4) * (.6 + age), f = 1 - age / 1.1; if (!q.small || age < .3) glow.push([q.end.x, q.end.y + (q.small ? 0 : big * .4), q.end.z, big, age < .14 ? HOT : (this.space ? SPACE : FIRE_GLOW).clone().multiplyScalar(f * .8)]); if (!q.small) shake = Math.max(shake, f * Math.min(1, 34 / (12 + Math.hypot(q.end.x, q.end.z)))); }
    });
    if (this.rock) this.rock.instanceMatrix.needsUpdate = true;
    this.marks.forEach((q, i) => { const k = between(t, q.t1, q.t1 + .3) * (1 - between(t, this.until - 8, this.until)); if (k <= 0) this.mark.setMatrixAt(i, HIDE); else { M.makeScale(q.size * 3.4 * k, 1, q.size * 3.4 * k); M.setPosition(q.end.x, .035 + i * .001, q.end.z); this.mark.setMatrixAt(i, M); } }); this.mark.instanceMatrix.needsUpdate = true;
    for (const f of this.fires) { const { q } = f, k = ease(between(t, q.t1 + .2, q.t1 + 1.5)) * (1 - ease(between(t, q.t1 + q.fire - 5, q.t1 + q.fire))); f.power.value = k; f.mesh.visible = k > .01; if (k > .02) glow.push([q.end.x, q.end.y + 1.6, q.end.z, 8 * k * (.88 + .12 * Math.sin(at * 13 + q.end.x)), EMBER_LOW]); }
    return shake;
  }
  // The sounds of the biggest ones
  sounds(once) { for (const q of this.list) { const v = Math.min(1, 45 / (20 + Math.hypot(q.end.x, q.end.z))) * (q.small ? .22 : .85); if (!q.small) once.push([Math.max(q.t0, q.t1 - 1.2), "fly", v * .45]); once.push([q.t1, "boom", v]); } }
}

// ---------- the rescue: ambulances for people under the stones, helicopters for people on the roofs ----------
class Rescue {
  constructor(event, hits, ready, { roofs = 2, ground = 2 } = {}) {
    this.event = event; const S = event.seed, group = event.group; event.vehicles ??= []; this.end = 0; this.lift = [];
    const paint = world.painted(); this.bed = shape([{ box: [0, 0, 0, 2.1, .1, .62], color: "#ff8a1e" }, ...[-.33, .33].map(z => ({ tube: [[-1.35, 0, z], [1.35, 0, z], .035], color: "#c8ced6" }))]);
    this.jobs = hits.filter(h => !h.b.tower && h.b.z < 3 && h.b.z > -22 && Math.abs(h.b.x) < 70).sort((a, b) => Math.abs(a.b.x) - Math.abs(b.b.x)).slice(0, ground).map((h, i) => {
      const { b } = h, start = Math.max(h.fall + 7, ready) + i * 2.5, gx = clamp(b.x, -64, 64), ez = Math.min(7.5, b.z + b.d / 2 + 2.6), x0 = gx + (gx > 0 ? -6 : 6), lane = NEAR + 3.3, back = [x0 - 3.9, lane - .2], vehicle = new Vehicle("ambulance", group); event.vehicles.push(vehicle);
      const team = [0, 1, 2].map(k => walkPath([[x0 - 2 + k, lane - 1.8], [mix(x0, gx, .5), 10.5], [gx + (k - 1) * 1.7, ez + (k === 1 ? 1.1 : .5)]], start + .8 + k * .3, 3.1)), T = Math.max(...team.map(w => w.t1)), dug = T + 6;
      const carry = walkPath([[gx, ez], [mix(x0, gx, .4) - 2, 10.5], [back[0] - 1.8, 13], back], dug + 1, 1.7), walk = walkPath([[gx + 2.6, ez], [mix(x0, gx, .4) - 1, 11.6], [back[0] - 1.6, 14], back], dug + 2.2, 1.35), leave = Math.max(carry.t1, walk.t1) + 2; this.end = Math.max(this.end, leave + 14);
      const bed = new THREE.Mesh(this.bed, paint); group.add(bed); return { h, vehicle, start, x0, lane, team, T, dug, carry, walk, leave, gx, ez, bed, look: Math.floor(dice(S, i + 3) * 16) };
    });
    const free = world.roofs().filter(r => !hits.some(h => h.b === r.b)).map((r, i) => [r, dice(S, i + 71) + Math.abs(r.x) / 200 + (r.y > 45 ? .4 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, roofs);
    this.roofs = free.map(([place], i) => {
      const { b } = place;
      const from = event.start + 3, comes = ready + 2 + i * 5, side = b.x > 0 ? 1 : -1, hover = new THREE.Vector3(place.x, place.y + 13, place.z), far = new THREE.Vector3(b.x + side * 170, place.y + 60, b.z - 60), n = 3, rope = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1, 5).translate(0, -.5, 0), new THREE.MeshBasicMaterial({ color: "#20242c" })); group.add(rope);
      const up = comes + 9, gone = up + n * 4.2 + 1; this.end = Math.max(this.end, gone + 10); this.lift.push([comes, gone + 6, b.x]);
      return { b, place, from, comes, up, gone, hover, far, n, rope, copter: new Copter(event, "rescue"), side, looks: [0, 1, 2].map(k => Math.floor(dice(S, k + i * 7 + 200) * 16)) };
    });
  }
  update(t) {
    for (const j of this.jobs) {
      j.vehicle.move(t, j.x0, j.start, j.leave, j.lane); const { gx, ez } = j, medic = TEAMS.medic; j.bed.visible = false;
      if (t < j.h.fall + 3 || t > j.leave) continue; const rise = ease(between(t, j.T + 1, j.dug)), carried = t > j.dug + 1, q = j.carry.at(t);
      // one person lies between the stones, another one is half under them and calls for help
      if (t < j.carry.t1) { const a = carried ? q.turn : 1.3, y = carried ? .86 : mix(-.22, .1, rise); people.add(j.look, q.x + Math.sin(a) * .85, y, q.z + Math.cos(a) * .85, a, "lie", 0, .4, 1.05); j.bed.visible = t > j.dug - 1; j.bed.position.set(q.x, carried ? .8 : .05, q.z); j.bed.rotation.y = a - Math.PI / 2; }
      if (t < j.walk.t1) { const w = j.walk.at(t); people.add((j.look + 7) % 16, w.x, mix(-.95, .02, rise), w.z, t < j.walk.t0 ? .3 : w.turn, t < j.dug ? "help" : t < j.walk.t0 ? "cry" : "walk", w.step, .4, 1.05); }
      j.team.forEach((path, k) => {
        if (t < path.t0) return; const p = path.at(t); if (p.moving) { people.add(medic.look, p.x, .02, p.z, p.turn, "run", p.step, .4, 1.08); return; }
        if (!carried) { people.add(k === 2 ? TEAMS.rescue.look : medic.look, p.x, .02, p.z, Math.PI + (1 - k) * .5, Math.floor(t * 1.3 + k) % 3 ? "phone" : "stand", 0, .4, 1.08); return; }
        if (k < 2) { if (t < j.carry.t1) { const s = k ? -1 : 1; people.add(medic.look, q.x + Math.sin(q.turn) * 1.5 * s, .02, q.z + Math.cos(q.turn) * 1.5 * s, q.turn, "walk", q.step, .4, 1.08); } }
        else if (t < j.walk.t1) { const w = j.walk.at(t); people.add(TEAMS.rescue.look, w.x + .75, .02, w.z + .2, w.turn, t < j.walk.t0 ? "stand" : "walk", w.step, .4, 1.08); }
      });
    }
    for (const r of this.roofs) {
      const { b, place } = r, stand = k => [place.x + (k - 1) * 1.6, place.z + (k % 2) * .7], up = k => r.up + k * 4.2;
      if (t > r.from && !b.down) for (let k = 0; k < r.n; k++) if (t < up(k)) { const [x, z] = stand(k); people.add(r.looks[k], x, place.y + .02, z, (b.z > 30 ? AWAY : FRONT) + Math.sin(t * .6 + k) * .5, (k + Math.floor(t / 3)) % 3 ? "help" : "cry", 0, .4, 1.12); }
      if (t < r.comes || t > r.gone + 9) { r.copter.hide(); r.rope.visible = false; continue; }
      const come = 1 - Math.pow(1 - between(t, r.comes, r.up - .5), 2.2), go = Math.pow(between(t, r.gone, r.gone + 9), 2), p = r.far.clone().lerp(r.hover, come); if (go > 0) p.lerp(new THREE.Vector3(r.b.x - r.side * 190, place.y + 80, r.b.z + 60), go);
      r.copter.put(p, r.side > 0 ? Math.PI : 0, t, (1 - come) * .3 + go * 1.2 * (go < .3 ? 1 : .3)); const k = Math.min(r.n - 1, Math.floor((t - r.up) / 4.2)), phase = (t - r.up - k * 4.2) / 4.2; r.rope.visible = t > r.up - 2 && t < r.gone; if (!r.rope.visible) continue;
      const roof = place.y + 2, hang = t < r.up ? mix(p.y - 1, roof, between(t, r.up - 2, r.up)) : phase < .75 ? mix(roof, p.y - 1.6, ease(phase / .75)) : mix(p.y - 1.6, roof, (phase - .75) / .25); r.rope.position.set(p.x, p.y - .6, p.z); r.rope.scale.y = Math.max(.1, p.y - .6 - hang);
      if (t >= r.up && phase < .75) people.add(r.looks[k], p.x, hang - 1.95, p.z, t * .7, "help", 0, .4, 1.12);
    }
  }
  sound(t) { let v = 0; for (const [a, b, x] of this.lift) v = Math.max(v, between(t, a, a + 6) * (1 - between(t, b - 5, b)) * Math.min(1, 50 / (20 + Math.abs(x)))); return v * .22; }
}
