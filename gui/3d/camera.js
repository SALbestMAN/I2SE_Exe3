// The camera: views, mouse, keyboard, the buttons with arrows, and following an elevator or a passenger.
let flight = null, view = "front", rider = 0, riderY = null;
function views() {
  const h = N * FLOOR, far = Math.max(50, (h + 11) * 1.75, (halfW * 2 + 20) * 1.15 / Math.min(1.6, camera.aspect) * 1.0);
  return { front: [[0, h * .5 + 1, far], [0, h * .5 + 5.5, 0]], street: [[10, 2.1, 34], [-3, 11, 0]], sky: [[9, h + 46, 54], [0, h * .35, 6]], side: [[-46, h * .7 + 5, 34], [0, h * .45, -3]], close: [[2.5, 3.2, 10.5], [0, 2.6, -1]] };
}
function fly(name, now) {
  if (name === "ride") {           // every press goes to the next elevator
    rider = view === "ride" ? (rider + 1) % E : 0; const x = shaftX(rider), y = carAt(rider, t) * FLOOR;
    views.ride = [[x + 1.4, y + 1.7, 6.4], [x, y + .85, -2]];
  }
  if (name === "person") {         // every press goes to the next passenger
    const at = nextPerson(view === "person" ? followed : null); if (!at) return;
    followed = at; views.person = [[at.place[0] + 1.5, at.place[1] + 1.5, at.place[2] + 7.6], [at.place[0], at.place[1] + .8, at.place[2]]]; lastPlace = [...at.place];
  }
  if (name === "citizen") {        // every press goes to another person on the street
    const at = nextCitizen(view === "citizen" ? citizen : null); if (!at) return;
    citizen = at; citizenPlace = null; view = name; controls.autoRotate = false; ui(); return;
  }
  if (name === "air") { view = name; controls.autoRotate = false; flight = null; air.point = null; air.far = 1; ui(); return; }
  view = name; controls.autoRotate = false;
  flyTo(...(name === "ride" ? views.ride : name === "person" ? views.person : views()[name]), now);
}
function flyTo(p, q, now) {
  if (!["ride", "person", "citizen", "auto"].includes(view)) view = view in views() ? view : "free";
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
  if (glide.lengthSq() > 1e-5) { const part = glide.clone().multiplyScalar(Math.min(1, dt * 11)); glide.sub(part); const p = camera.position.clone().add(part); if (!inCity(p)) glide.set(0, 0, 0); else { camera.position.add(part); controls.target.add(part); } }
  if (view === "ride" && run) {     // move the camera together with the elevator
    const y = carAt(rider % E, t) * FLOOR, move = riderY === null ? 0 : y - riderY; riderY = y;
    if (flight) { flight.p1.y += move; flight.q1.y += move; } else { camera.position.y += move; controls.target.y += move; }
  } else riderY = null;
  if (view === "person" && run) followPerson(dt);
  if (view === "citizen" && run) followCitizen(dt);
  if (view === "air" && run) followFromAir(dt);
  $("phone").classList.toggle("on", view === "citizen" && !!world.alarm && world.alarm !== "fire" && crowd.since > .6);
  $("who").hidden = !["person", "citizen", "air"].includes(view);
  steer(dt);
  controls.update(dt); keepInCity();
}
// The camera can go everywhere in the city, but not under the street and not out of the city
const EDGE = 185, south = () => Math.max(EDGE, views().front[0][2] + 8);
function inCity(p) { return Math.abs(p.x) <= EDGE && p.y <= 240 && p.z >= -EDGE && p.z <= south(); }
function keepInCity() {
  const p = camera.position, q = new THREE.Vector3(clamp(p.x, -EDGE, EDGE), clamp(p.y, .8, 240), clamp(p.z, -EDGE, south())).sub(p);
  if (q.lengthSq() > 0) { p.add(q); controls.target.add(q); }
}
// How far is the first thing in this direction? Buildings are boxes here
const looker = new THREE.Raycaster(), spot = new THREE.Vector3(), towerBox = new THREE.Box3();
function depthOf(x, y) {
  looker.setFromCamera(new THREE.Vector2(x, y), camera); const ray = looker.ray; let best = ray.direction.y < -.01 ? -ray.origin.y / ray.direction.y : 400;
  towerBox.min.set(-halfW, 0, -DEPTH); towerBox.max.set(halfW, N * FLOOR + 2, 0);
  for (const box of [towerBox, ...world.boxes]) if (!box.containsPoint(ray.origin) && ray.intersectBox(box, spot)) best = Math.min(best, spot.distanceTo(ray.origin));
  return Math.min(best, 400);
}
// The wheel flies to the place under the mouse, or away from it. There is no closest point, so the camera cannot get stuck
$("c").addEventListener("wheel", event => {
  event.preventDefault(); if (!run) return; if (view === "air") { air.far = clamp(air.far * Math.exp(clamp(event.deltaY * (event.deltaMode === 1 ? 18 : 1), -60, 60) * .0025), .35, 2.2); return; } letGo();
  const x = event.clientX / innerWidth * 2 - 1, y = 1 - event.clientY / innerHeight * 2, lines = event.deltaMode === 1 ? 18 : 1, far = depthOf(x, y);
  const way = clamp(-event.deltaY * lines * (event.ctrlKey ? .012 : .0032), -.35, .35), step = way * clamp(way > 0 ? far : Math.max(far, 25), 5, 160);
  if (way > 0) { glide.addScaledVector(looker.ray.direction, step); return; }
  const front = camera.getWorldDirection(new THREE.Vector3()), out = -step; front.y = Math.min(0, front.y); glide.addScaledVector(front, -out);        // away: back, and up when the camera looks down
}, { passive: false });
const glide = new THREE.Vector3();        // the way that is still left, so the flight is smooth


// ---------- follow one passenger ----------
let followed = null, lastPlace = null, lost = 0;
function nextPerson(before) {          // somebody who still has most of the trip to do
  const here = folk.filter(p => p.place && p !== before && t < p.pick), later = here.filter(p => !before || p.call > before.call);
  return later[0] ?? here[0] ?? folk.find(p => p.place && p !== before) ?? null;
}
function followPerson(dt) {
  const p = followed && folk.find(x => x.id === followed.id); if (p) followed = p;
  if (!p?.place) {
    lost += dt; const hidden = p?.path && t >= p.left && t < p.path.list.at(-1).t1;     // on the stairs: wait
    setText("who", hidden ? `Passenger ${p.id + 1} is on the stairs` : "Waiting for the next passenger"); lastPlace = null;
    if (!hidden && lost > .8 && nextPerson(p)) { lost = 0; view = "free"; fly("person"); }
    return;
  }
  lost = 0;
  if (!lastPlace) { flyTo([p.place[0] + 1.5, p.place[1] + 1.5, p.place[2] + 7.6], [p.place[0], p.place[1] + .8, p.place[2]]); lastPlace = [...p.place]; }
  const move = new THREE.Vector3(...p.place.map((v, i) => v - lastPlace[i])); lastPlace = [...p.place];
  if (flight) { flight.p1.add(move); flight.q1.add(move); } else { camera.position.add(move); controls.target.add(move); }
  const car = "elevator " + NAMES[p.car];
  setText("who", `Passenger ${p.id + 1}, floor ${p.src} to ${p.dst}: ` + (p.path && t >= p.left ? "leaves the building" : t < p.call ? "walks to the elevator" : t < p.pick ? `waits for ${car}, ${Math.floor(t - p.call)} s` : t < p.drop ? `rides in ${car}` : `arrived after ${Math.round(p.drop - p.call)} s`));
}

// ---------- follow one person on the street ----------
let citizen = null, citizenPlace = null, citizenWait = 0;
const DOES = { walks: "walks in the city", waits: "waits at the crossing", phone: "gets an alert on the phone", afraid: "is afraid", toUnder: "runs to the underground", stairs: "runs down the stairs", under: "is safe under the ground", toUp: "runs into a building, to go up", up: "is safe, high in a building", toOpen: "runs to the open place, far from the glass", calls: "calls the family", open: "is in the open place, and waits" };
function nextCitizen(before) {       // somebody close to the camera, who is not safe yet
  const here = crowd.filter(c => c.at && c !== before && !c.in && Math.abs(c.at.x) < 60), look = controls.target; if (!here.length) return null;
  const list = here.map(c => [c, Math.hypot(c.at.x - look.x, c.at.z - look.z) + (["walks", "toUnder", "toUp", "toOpen", "afraid", "phone"].includes(c.at.what) ? 0 : 60)]).sort((a, b) => a[1] - b[1]); return list[before ? Math.floor(Math.random() * Math.min(8, list.length)) : 0][0];
}
function followCitizen(dt) {
  const at = citizen?.at; if (!at) { citizen = nextCitizen(null); citizenPlace = null; return; }
  setText("who", `Person ${crowd.indexOf(citizen) + 1} ` + DOES[at.what]);
  if (citizen.in) { { citizenWait += dt; if (citizenWait > 4) { citizenWait = 0; citizen = nextCitizen(citizen); citizenPlace = null; } } return; } citizenWait = 0;
  const p = [at.x, Math.max(at.y, -2.4), at.z]; if (!citizenPlace) { const back = at.turn + .7; controls.autoRotate = false; flyTo([p[0] - Math.sin(back) * 5.4, p[1] + 2.5, p[2] - Math.cos(back) * 5.4], [p[0], p[1] + 1.2, p[2]]); view = "citizen"; ui(); citizenPlace = p; }
  const move = new THREE.Vector3(...p.map((v, i) => v - citizenPlace[i])); if (move.length() > 12) { citizenPlace = null; return; } citizenPlace = p;
  if (at.what === "stairs") { if (!citizen.seen) { citizen.seen = true; const [ex, ez, way] = [...ENTRANCES].sort((a, b) => Math.hypot(a[0] - at.x, a[1] - at.z) - Math.hypot(b[0] - at.x, b[1] - at.z))[0]; flyTo([ex - way * 6.4, 3.5, ez + 1], [ex + way * 1.4, -1.3, ez]); view = "citizen"; ui(); } return; } citizen.seen = false;
  if (flight) { flight.p1.add(move); flight.q1.add(move); } else { move.y *= .5; camera.position.add(move); controls.target.add(move); }
}

// ---------- the camera in the sky: it flies around the disaster, and follows it ----------
const air = { point: null, angle: 1.2, goal: 1.2, far: 1, wait: 0 };
// Can we see the point from here? Buildings are boxes
function isFree(from, to) { looker.ray.origin.copy(from); looker.ray.direction.copy(to).sub(from); const L = looker.ray.direction.length(); looker.ray.direction.divideScalar(L); return !world.boxes.some((box, i) => !world.buildings[i].down && (box.containsPoint(from) || (looker.ray.intersectBox(box, spot) && spot.distanceTo(from) < L - 9))); }
function followFromAir(dt) {
  const e = events.now, f = e?.focus?.(t) ?? null, top = N * FLOOR, p = f?.p ?? (e?.data.floor !== undefined ? new THREE.Vector3(0, e.data.floor * FLOOR, 0) : new THREE.Vector3(0, top * .45, 6)), r = (f?.r ?? Math.max(46, top * .9)) * air.far, h = (f?.h ?? Math.max(26, top * .45)) * air.far * (air.lift ??= 1);
  setText("who", e ? (e.text(t)?.[0] ?? "") + ", from the sky" : "No danger now. This camera follows the next disaster");
  const first = !air.point; air.point ??= p.clone(); air.point.lerp(p, 1 - Math.exp(-dt * 1.5));
  const place = a => new THREE.Vector3(air.point.x + Math.sin(a) * r, Math.max(12, air.point.y + h), air.point.z + Math.cos(a) * r);
  air.goal += dt * .05; if ((air.wait -= dt) < 0 || first) { air.wait = .7; if (f?.side !== undefined) { const d = f.side - air.goal; air.goal += Math.atan2(Math.sin(d), Math.cos(d)) * (first ? 1 : .5); } let good = isFree(place(air.goal), air.point); if (!good) for (let k = 1; k < 13; k++) { const a = air.goal + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .5; if (isFree(place(a), air.point)) { air.goal = a; good = true; break; } } air.lift = clamp(air.lift + (good ? -.04 : .22), 1, 1.8); }
  if (first) air.angle = air.goal; air.angle += (air.goal - air.angle) * (1 - Math.exp(-dt * 1.3)); const to = place(air.angle), box = world.boxes.find((b, i) => !world.buildings[i].down && b.containsPoint(to)); if (box) to.y = box.max.y + 7;
  const k = first && camera.position.distanceTo(to) > 200 ? 1 : 1 - Math.exp(-dt * 1.9); camera.position.lerp(to, k); controls.target.lerp(air.point, 1 - Math.exp(-dt * 2.6));
}

// ---------- mouse, keyboard and arrow buttons ----------
const KEYS = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "ahead", w: "ahead", ArrowDown: "back", s: "back", q: "turnL", e: "turnR", r: "up", f: "down", "+": "in", "=": "in", "-": "out", _: "out" };
const held = new Set(), pushed = {};         // what is pressed now, and how strongly it already moves
function letGo() { flight = null; controls.autoRotate = false; if (!["ride", "person", "citizen"].includes(view)) view = "free"; ui(); }
function steer(dt) {
  const power = k => (pushed[k] = clamp((pushed[k] ?? 0) + (held.has(k) ? dt : -dt) * 5, 0, 1));      // soft start and stop
  const side = power("right") - power("left"), ahead = power("ahead") - power("back"), high = power("up") - power("down"), turn = power("turnR") - power("turnL"), zoom = power("out") - power("in");
  if (!(side || ahead || high || turn || zoom)) return;
  const front = camera.getWorldDirection(new THREE.Vector3()), look = front.clone(); front.y = 0; front.normalize(); const right = new THREE.Vector3(-front.z, 0, front.x), step = clamp(camera.position.y * 1.1, 14, 85) * dt;
  const move = right.multiplyScalar(side * step).add(front.multiplyScalar(ahead * step)).addScaledVector(look, -zoom * step * 1.3); move.y += high * step * .8;
  camera.position.add(move); controls.target.add(move);
  if (turn) { const arm = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn * dt * 1.1); camera.position.copy(controls.target).add(arm); }
}
addEventListener("keydown", event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === " ") { event.preventDefault(); if (!event.repeat) $("play").click(); return; }
  const name = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key]; if (!name) return;
  event.preventDefault(); if (!held.has(name)) letGo(); held.add(name);
});
addEventListener("keyup", event => { if (event.key === " ") event.preventDefault(); held.delete(KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key]); });
addEventListener("blur", () => held.clear());
document.querySelectorAll("[data-k]").forEach(b => {
  const stop = () => held.delete(b.dataset.k);
  b.onpointerdown = event => { b.setPointerCapture(event.pointerId); letGo(); held.add(b.dataset.k); };
  b.onpointerup = b.onpointercancel = b.onlostpointercapture = stop;
  b.onclick = event => { if (event.detail === 0) { held.add(b.dataset.k); setTimeout(stop, 250); } };       // Enter on the button
});
// When the user starts to drag, the camera turns around the thing in the middle of the picture
controls.addEventListener("start", () => { letGo(); glide.set(0, 0, 0); if (view === "free") { const far = clamp(depthOf(0, 0), 10, 110); controls.target.copy(camera.position).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), far); } });
// A double click flies to this place
$("c").ondblclick = event => {
  const far = depthOf(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2), p = looker.ray.origin.clone().addScaledVector(looker.ray.direction, far); p.y = Math.max(p.y, .8);
  letGo(); const arm = camera.position.clone().sub(p); arm.setLength(clamp(far * .4, 9, 40)); flyTo(p.clone().add(arm).toArray(), p.toArray());
};
