// The city: a grid of streets, with a different building on every place.
// The buildings next to our tower were made in Blender. All the others are made here, each one from its own random numbers.

// ---------- the streets ----------
// Streets go along x: [z of the middle, half of the width]. Avenues go along z: [x of the middle, half of the width]
const STREETS = [[-331, 6], [-269, 6], [-207, 6], [-145, 6], [-83, 6], [-23.25, 5.75], [24, 10], [86, 6], [148, 6], [210, 6], [272, 6]];
const AVENUES = [[-360, 6], [-290, 6], [-220, 6], [-150, 6], [-80, 6], [80, 6], [150, 6], [220, 6], [290, 6], [360, 6]];
const MIDDLE = 11, WALKWAY = 3;                  // the avenue in the middle starts at our crossing, and is wider

// The Blender models near the tower: type, x of the middle, z of the front, turn (0 looks to the south, 2 to the north, 3 to the west)
const SPECIAL = [
  [8, -21.6, 1, 0], [16, -36.2, 1, 0], [14, -53, 1, 0], [2, -65.6, 1, 0], [17, 25.3, 1, 0], [13, 41.6, 1, 0], [25, 59.5, 1, 0],       // next to the tower
  [29, -19.4, -10.5, 0],                                                                                                      // the train goes through this one
  [31, -61.4, -32, 0], [9, -46.4, -32, 0], [5, -32.4, -32, 0], [3, -15.7, -32, 0], [18, 4.6, -32, 0], [0, 21.1, -32, 0], [28, 38.1, -32, 0], [19, 59.3, -32, 0],   // behind the railway
  [11, -21.7, 40, 2], [15, -39.9, 40, 2], [10, -60.6, 40, 2], [24, 20.6, 40, 2], [12, 39.3, 40, 2], [20, 61.5, 40, 2],          // on the other side of the crossing
  [26, 4, -92, 0], [23, 63, -92, 0], [21, -62, 95, 2], [27, -27, 95, 2], [22, 30, 95, 2], [30, 89, -2, 3],
];
// The stairs to the underground: x, z, and the direction of the stairs
const ENTRANCES = [[-34, 10.9, -1], [35, 10.9, 1], [-31, 37.3, -1], [30, 37.3, 1], [-58, 37.3, 1], [60, 10.9, -1]];
const HOLES = 24;           // the stairs, and craters of meteors
const LATTICE = [41, -113];      // Tokyo Tower

// Buildings must be low here, to leave the view from our crossing to Mount Fuji and to Tokyo Tower
function highest(x, z) {
  const far = 70 - z, angle = Math.atan2(x, far) * 180 / Math.PI; if (z > -16) return 999;
  if (angle > -29 && angle < -6) return 12 + far * .1;
  if (angle > 9 && angle < 27 && z > LATTICE[1]) return 12 + far * .09;
  return 999;
}

// All the free places: { x, z, w, d, turn }. A place is as wide as the building, so there are no holes between buildings
function makeLots(random, taken) {
  const lots = [], cuts = list => list.map(([m, half]) => [m - half - WALKWAY, m + half + WALKWAY]).sort((a, b) => a[0] - b[0]);
  const rows = cuts(STREETS), columns = cuts(AVENUES);
  const row = (x0, x1, front, depth, turn) => {          // buildings side by side along x
    let x = x0; while (x1 - x > 6) { let w = 11 + random() * 13; if (x1 - x - w < 9) w = x1 - x; if (w > 27) w /= 2; add(x + w / 2, front, w, depth, turn); x += w; }
  };
  const side = (z0, z1, front, depth, turn) => { let z = z0; while (z1 - z > 6) { let w = 11 + random() * 12; if (z1 - z - w < 9) w = z1 - z; if (w > 27) w /= 2; add(front, z + w / 2, w, depth, turn); z += w; } };
  const add = (x, z, w, d, turn) => {
    const box = turn === 0 ? [x - w / 2, x + w / 2, z - d, z] : turn === 2 ? [x - w / 2, x + w / 2, z, z + d] : turn === 1 ? [x - d, x, z - w / 2, z + w / 2] : [x, x + d, z - w / 2, z + w / 2];
    for (const t of taken) { const a = Math.min(box[1], t[1]) - Math.max(box[0], t[0]), b = Math.min(box[3], t[3]) - Math.max(box[2], t[2]); if (a > .3 && b > .3) { if (turn % 2 === 0 && a < w * .55) { const left = t[0] > box[0] ? t[0] - box[0] : 0, right = t[1] < box[1] ? box[1] - t[1] : 0; if (left > 5) add(box[0] + left / 2, z, left, d, turn); if (right > 5) add(box[1] - right / 2, z, right, d, turn); } return; } }
    lots.push({ x, z, w, d, turn, box }); taken.push(box);
  };
  for (let i = 0; i < rows.length - 1; i++) {
    const z0 = rows[i][1], z1 = rows[i + 1][0];
    const cols = [...columns]; if (z0 > 30 || z1 < -90) cols.push([-(z0 > 30 ? MIDDLE : 6) - WALKWAY, (z0 > 30 ? MIDDLE : 6) + WALKWAY]); cols.sort((a, b) => a[0] - b[0]);
    for (let j = 0; j < cols.length - 1; j++) {
      const x0 = cols[j][1], x1 = cols[j + 1][0], D = z1 - z0; if (x1 - x0 < 8) continue;
      const near = Math.abs((x0 + x1) / 2) < 20 && z0 < 0 && z1 > 0;       // the block of our tower
      if (D < 34) { row(x0, x1, near ? 1 : z1, Math.min(D, 17), 0); continue; }
      const d = Math.min(19, D * .42), inside = D - 2 * d;
      row(x0, x1, z1, d, 0); row(x0, x1, z0, d, 2);
      if (inside > 7) { side(z0 + d, z1 - d, x0, 16, 3); side(z0 + d, z1 - d, x1, 16, 1); }
    }
  }
  return lots;
}

// ---------- one building ----------
class Builder {
  constructor() { this.v = []; this.n = []; this.info = []; this.tint = []; this.count = 0; }
  // rings: [{ y, p: [[x, z], ...] }, ...] from the bottom to the top, all with the same number of corners
  loft(rings, id, style, color, roof = color) {
    const put = (p, n, u, y, s, c) => { this.v.push(...p); this.n.push(...n); this.info.push(u, y, id, s); this.tint.push(c.r, c.g, c.b); this.count++; };
    for (let i = 0; i < rings.length - 1; i++) {
      const a = rings[i], b = rings[i + 1], k = a.p.length; let u = 0;
      for (let j = 0; j < k; j++) {
        const p = a.p[j], q = a.p[(j + 1) % k], r = b.p[(j + 1) % k], s = b.p[j], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const e1 = [q[0] - p[0], 0, q[1] - p[1]], e2 = [s[0] - p[0], b.y - a.y, s[1] - p[1]];
        let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => -x / l);
        const P = [p[0], a.y, p[1]], Q = [q[0], a.y, q[1]], R = [r[0], b.y, r[1]], S = [s[0], b.y, s[1]];
        put(P, n, u, a.y, style, color); put(R, n, u + L, b.y, style, color); put(Q, n, u + L, a.y, style, color); put(P, n, u, a.y, style, color); put(S, n, u, b.y, style, color); put(R, n, u + L, b.y, style, color);
        u += L;
      }
    }
    const top = rings.at(-1); for (let j = 1; j < top.p.length - 1; j++) for (const q of [top.p[0], top.p[j + 1], top.p[j]]) put([q[0], top.y, q[1]], [0, 1, 0], q[0], q[1], 8, roof);
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.v, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("info", new THREE.Float32BufferAttribute(this.info, 4)); g.setAttribute("tint", new THREE.Float32BufferAttribute(this.tint, 3)); return g;
  }
}
// Outlines. They go around in the direction that makes the walls look outside
const rect = (w, d, x = 0, z = 0) => [[x - w / 2, z + d / 2], [x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2]];
const round = (k, w, d, a = 0) => Array.from({ length: k }, (_, i) => { const q = a + i / k * Math.PI * 2; return [-Math.sin(q) * w / 2, Math.cos(q) * d / 2]; });
const cutCorners = (w, d, c) => [[-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c], [-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2]];
const spin = (p, a) => p.map(([x, z]) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]);
const small = (p, k, x = 0, z = 0) => p.map(([a, b]) => [a * k + x, b * k + z]);

const WALLS = ["#2b3550", "#363c58", "#2f3a46", "#463360", "#562b3a", "#28454e", "#564640", "#3c404c", "#23294a", "#4b2f52", "#3a2a2e", "#2c4a44", "#5b5a66", "#6a3f34"];
const LIGHTS = ["#25f0ff", "#ff3fa8", "#9a6bff", "#ffb052", "#4dffb0", "#ff5a4a", "#5f8dff", "#f4f0ff"];

// Every number in "choice" changes the shape, so two buildings are never the same
function makeBuilding(B, lot, id, h, random, screens) {
  const pick = list => list[Math.floor(random() * list.length)], between = (a, b) => a + random() * (b - a), color = new THREE.Color(pick(WALLS)).offsetHSL(between(-.03, .03), between(-.05, .1), between(-.03, .05));
  const second = color.clone().offsetHSL(between(-.04, .04), 0, between(-.04, .06)), light = new THREE.Color(pick(LIGHTS)), dark = new THREE.Color("#23262e"), w = lot.w - .12, d = lot.d - .2;
  const tall = h > 55, style = Math.floor(random() * 8), other = (style + 1 + Math.floor(random() * 6)) % 8;       // the style chooses one of the rendered walls
  // the building is made around its middle, and then moved and turned
  const angle = [0, -Math.PI / 2, Math.PI, Math.PI / 2][lot.turn], cx = (lot.box[0] + lot.box[1]) / 2, cz = (lot.box[2] + lot.box[3]) / 2, c = Math.cos(angle), s = Math.sin(angle);
  const place = p => p.map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]);
  const close = !!screens, plain = (rings, st, col, roof) => B.loft(rings.map(r => ({ y: r.y, p: place(r.p) })), id, st, col, roof);
  const loft = (rings, st, col, roof) => { plain(rings, st, col, roof); if (st < 8) for (let i = 0; i < rings.length - 1; i++) if (rings[i].p.length === 4 && rings[i + 1].y - rings[i].y > 5 && Math.abs(rings[i].p[0][0] - rings[i + 1].p[0][0]) < .01) parts(rings[i].p, rings[i].y, rings[i + 1].y); };
  // Things on a straight wall: edges, pipes, blocks that stick out, machines and lines of light
  const parts = (p, y0, y1) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0, H = y1 - y0; if (W < 3 || D < 3) return;
    const cube = (x, y, z, a, b, e, st, col) => plain([{ y, p: rect(a, e, x, z) }, { y: y + b, p: rect(a, e, x, z) }], st, col);
    const wall = (k, u, y, a, b, t, st, col) => k === 0 ? cube(mx + u, y, z1 + t / 2, a, b, t, st, col) : k === 1 ? cube(x1 + t / 2, y, mz + u, t, b, a, st, col) : k === 2 ? cube(mx + u, y, z0 - t / 2, a, b, t, st, col) : cube(x0 - t / 2, y, mz + u, t, b, a, st, col);
    for (let y = y0; y < y1 - 1; y += between(8, 15)) { const t = between(.18, .5); cube(mx, y, mz, W + t * 2, between(.25, .7), D + t * 2, 8, second); if (random() < .3) cube(mx, y + .1, mz, W + t * 2 + .1, .14, D + t * 2 + .1, 9, light); }
    if (!close) return;
    for (const k of [0, 1, 3, 2]) { const L = k % 2 ? D : W, many = k === 2 ? .4 : 1;
      for (let i = 0; i < Math.min(9, H / 6) * many; i++) { const a = between(1.6, Math.min(5.5, L * .5)), b = between(1.4, Math.min(6, H * .4)), y = between(y0 + .5, y1 - b - .3); wall(k, between(-.5, .5) * (L - a), y, a, b, between(.25, 1.1), random() < .7 ? other : 8, random() < .5 ? second : color); }
      for (let i = 0; i < L / 5 * many; i++) wall(k, between(-.48, .48) * L, y0, between(.14, .38), H, between(.18, .45), 8, random() < .5 ? dark : second);
      for (let i = 0; i < Math.min(12, H / 4) * many; i++) wall(k, between(-.45, .45) * L, between(y0 + 1, y1 - 1.5), 1.1, .8, .6, 12, second);
      if (random() < .55 * many) { const u = between(-.45, .45) * L, e = between(.4, 1) * H; for (let q = 0; q < 3; q++) wall(k, u + q * .42, y0, .11, e, .5, 9, light); }
    }
  };
  const box = (x, y, z, a, b, e, st = 8, col = second) => loft([{ y, p: rect(a, e, x, z) }, { y: y + b, p: rect(a, e, x, z) }], st, col);
  const band = (p, y, b = .35) => loft([{ y, p: small(p, 1.012) }, { y: y + b, p: small(p, 1.012) }], 9, light);
  const base = between(4.4, 7.5); loft([{ y: 0, p: rect(w, d) }, { y: base, p: rect(w, d) }], 10, second); band(rect(w, d), base - .1, .22);
  let top = rect(w, d), high = h; const shapes = tall ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] : h > 26 ? [0, 1, 2, 3, 6, 8, 9, 10, 11, 12, 15] : [0, 0, 1, 9, 10, 11, 16], shape = pick(shapes);
  const W = w * between(.86, .99), D = d * between(.86, .99);
  if (shape === 0) loft([{ y: base, p: top = rect(W, D) }, { y: h, p: top }], style, color);
  if (shape === 1) { let y = base, k = 1; const n = 2 + Math.floor(random() * 4); for (let i = 0; i < n; i++) { const e = i === n - 1 ? h : y + (h - y) * between(.35, .6), p = top = small(rect(W, D), k, 0, (1 - k) * between(-.3, .3) * D); loft([{ y, p }, { y: e, p }], i % 2 ? other : style, i % 2 ? second : color); band(p, e - .3); y = e; k *= between(.68, .88); } }
  if (shape === 2) { top = round(18, W, D); loft([{ y: base, p: top }, { y: h, p: top }], style, color); for (let y = base + 8; y < h; y += between(9, 22)) band(top, y); }
  if (shape === 3) { const k = pick([5, 6, 8]); top = round(k, W, D, Math.PI / k); loft([{ y: base, p: top }, { y: h * .7, p: top }, { y: h, p: top = small(top, between(.6, .95)) }], style, color); }
  if (shape === 4) { const k = between(.35, .7), p = cutCorners(W, D, between(.5, 3)); loft([{ y: base, p }, { y: h, p: top = small(p, k) }], style, color); band(top, h - .4); }
  if (shape === 5) { const turn = between(.7, 1.9) * (random() < .5 ? -1 : 1), n = 14, m = Math.min(W, D) * .8, p = cutCorners(m, m, m * .12), rings = Array.from({ length: n + 1 }, (_, i) => ({ y: base + (h - base) * i / n, p: spin(small(p, 1 - .22 * i / n), turn * i / n) })); loft(rings, style, color); top = rings.at(-1).p; }
  if (shape === 6) { const q = between(.4, .62), e = h * between(.45, .8), left = random() < .5 ? -1 : 1; box(left * W * (1 - q) / 2, base, 0, W * q, h - base, D, style, color); box(-left * W * q / 2, base, D * .06, W * (1 - q), e - base, D * .86, other, second); top = rect(W * q, D, left * W * (1 - q) / 2, 0); box(-left * W * q / 2, e, D * .06, W * (1 - q), .3, D * .86, 9, light); }
  if (shape === 7) { for (const q of [-1, 1]) box(q * W * .3, base, 0, W * .38, (q > 0 ? h : h * between(.75, .95)) - base, D * .9, style, color); const n = 1 + Math.floor(random() * 3); for (let i = 0; i < n; i++) { const y = h * (.3 + .4 * i / n); box(0, y, 0, W * .3, 3.4, D * .4, 1, second); box(0, y - .3, 0, W * .3, .3, D * .42, 9, light); } top = rect(W * .38, D * .9, W * .3, 0); }
  if (shape === 8) { const p = cutCorners(W * .92, D * .92, .4); loft([{ y: base, p }, { y: h * .84, p }], style, color); band(p, h * .84 - .4); loft([{ y: h * .84, p }, { y: h, p: top = small(p, .06) }], 2, second); }
  if (shape === 9) { const p = rect(W, D), y = h * between(.74, .9); loft([{ y: base, p }, { y, p }], style, color); const a = random() < .5; loft([{ y, p }, { y: h, p: top = a ? rect(W * .12, D, W * .44, 0) : rect(W, D * .12, 0, -D * .44) }], 2, second); }
  if (shape === 10) { let y = base, i = 0; while (y < h - 1) { const e = Math.min(h, y + between(tall ? 9 : 4.5, tall ? 22 : 9)), a = between(.7, 1), b = between(.75, 1), x = (1 - a) * W * between(-.5, .5), z = (1 - b) * D * between(-.5, .5), p = top = rect(W * a, D * b, x, z); loft([{ y, p }, { y: e, p }], i % 2 ? other : style, i % 2 ? second : color); if (random() < .45) band(p, y + .1, .25); y = e; i++; } }
  if (shape === 11) { const p = top = cutCorners(W, D, Math.min(W, D) * between(.14, .3)); loft([{ y: base, p }, { y: h, p }], style, color); if (random() < .6) band(p, h - 1); }
  if (shape === 12) { box(0, base, 0, W, h * .92 - base, D * .46, style, color); box(0, base, 0, W * .46, h - base, D, style, color); top = rect(W * .46, D); for (const q of [-1, 1]) box(q * W * .23, base, D * .5, .25, h - base, .25, 9, light); }
  if (shape === 13) { const y = h * .76; box(0, base, 0, W, y - base, D, style, color); for (const q of [-1, 1]) box(q * W * .39, y, 0, W * .22, h - y - 3, D, style, color); box(0, h - 3, 0, W, 3, D, 1, second); box(0, y, 0, W * .56, .4, D * .9, 9, light); box(0, h - 3.3, 0, W * .56, .3, D * .9, 9, light); top = rect(W, D); }
  if (shape === 14) { let y = base, k = 1; while (y < h - 3) { const e = Math.min(h, y + 7), p = small(rect(W * .84, D * .84), k), wide = small(rect(W, D), k); loft([{ y, p }, { y: e - 1, p }], style, color); loft([{ y: e - 1, p: wide }, { y: e, p }], 8, dark); loft([{ y: e - 1.15, p: wide }, { y: e - 1, p: wide }], 9, light); top = p; y = e; k *= .94; } high = y; }
  if (shape === 15) { const n = 5; for (let i = 0; i < n; i++) { const a = W / n, e = base + (h - base) * (.35 + .65 * (i + 1) / n), x = (-W / 2 + a * (i + .5)) * (id % 2 ? 1 : -1); box(x, base, 0, a, e - base, D, style, i % 2 ? second : color); box(x, e, 0, a, .25, D, i % 2 ? 9 : 11, i % 2 ? light : new THREE.Color("#3f7a45")); if (i === n - 1) top = rect(a, D, x, 0); } }
  if (shape === 16) { box(0, base, 0, W, h - base, D, style, color); loft([{ y: h, p: rect(W * 1.06, D * 1.06) }, { y: h + between(1.6, 3.4), p: rect(W * .9, .3) }], 8, new THREE.Color(pick(["#3a4552", "#6a3a32", "#40543f", "#2c2f3a"]))); high = h + 1; top = null; }
  // the roof
  if (top) {
    let mx = 0, mz = 0; for (const [x, z] of top) { mx += x / top.length; mz += z / top.length; } const rw = Math.max(...top.map(p => p[0])) - Math.min(...top.map(p => p[0])), rd = Math.max(...top.map(p => p[1])) - Math.min(...top.map(p => p[1])), y = high;
    if (rw > 4 && rd > 4) {
      const kind = Math.floor(random() * 8), q = Math.min(rw, rd);
      if (kind === 0) for (let i = 0; i < 3; i++) box(mx + between(-.3, .3) * rw, y, mz + between(-.3, .3) * rd, q * .22, between(1.2, 3), q * .22);
      if (kind === 1) loft([{ y, p: small(round(12, 1, 1), q * .36, mx, mz) }, { y: y + 2.6, p: small(round(12, 1, 1), q * .36, mx, mz) }, { y: y + 3.6, p: small(round(12, 1, 1), q * .06, mx, mz) }], 8, new THREE.Color("#7d6650"));
      if (kind === 2) { const p = round(14, 1, 1), r = q * .8, rings = [0, .3, .6, .85, 1].map(k => ({ y: y + r * .45 * k, p: small(p, r * Math.sqrt(1 - k * k * .98), mx, mz) })); loft(rings, 2, second); }
      if (kind === 3) { loft([{ y, p: small(rect(1, 1), 1, mx, mz) }, { y: y + 3, p: small(rect(1, 1), 1, mx, mz) }], 8, dark); loft([{ y: y + 3, p: small(round(16, 1, 1), q * .8, mx, mz) }, { y: y + 3.4, p: small(round(16, 1, 1), q * .8, mx, mz) }], 8, second, new THREE.Color("#4d8f62")); loft([{ y: y + 3.05, p: small(round(16, 1, 1), q * .82, mx, mz) }, { y: y + 3.25, p: small(round(16, 1, 1), q * .82, mx, mz) }], 9, light); }
      if (kind === 4) for (let i = 0; i < 7; i++) box(mx + between(-.42, .42) * rw, y, mz + between(-.42, .42) * rd, between(1.4, 3), between(.7, 2), between(1.4, 3), 11, new THREE.Color(pick(["#3c7a42", "#2f6638", "#57934a"])));
      if (kind === 5) { box(mx, y, mz, rw * .5, between(3, 6), rd * .5, other, second); }
      if (kind === 6) { for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; box(mx + Math.cos(a) * rw * .4, y, mz + Math.sin(a) * rd * .4, .3, 4, .3, 8, dark); } box(mx, y + 4, mz, rw * .9, .5, rd * .9, 9, light); }
      if (kind === 7) box(mx, y, mz, rw * .16, between(5, 9), rd * .7, 8, second);
      if (tall || random() < .3) { const L = tall ? between(8, 26) : between(3, 8), x = mx + between(-.2, .2) * rw, z = mz + between(-.2, .2) * rd; box(x, y, z, .35, L, .35, 8, dark); box(x, y + L, z, .5, .5, .5, 9, new THREE.Color("#ff2a2a")); }
    }
  }
  // screens on the front
  if (screens && h > 14) {
    const front = new THREE.Vector3(-s, 0, c), z = d / 2 + .4, n = h > 40 ? 2 : 1;
    for (let i = 0; i < n; i++) if (random() < .62) { const a = Math.min(W * .7, between(5, 11)), b = Math.min(h * .3, a * pick([.62, .62, 1.6])), x = between(-.5, .5) * (W - a - 1), y = Math.min(h - b / 2 - 1.5, base + b / 2 + 1 + i * h * .4 + random() * 4), q = place([[x, z]])[0]; screens(q[0], y, q[1], Math.atan2(front.x, front.z), a, b, id); box(x, y - b / 2 - .25, d / 2 + .1, a + .5, b + .5, .55, 8, dark); }
    if (random() < .7) { const x = (random() < .5 ? -1 : 1) * (w / 2 - .4); let y = base + 1; for (let i = 0; i < 4 && y < h - 3; i++) { const q = place([[x, d / 2 + 1.05]])[0], turn = Math.atan2(front.x, front.z); for (const k of [-1, 1]) { const e = place([[x + k * .17, d / 2 + 1.05]])[0]; screens(e[0], y + 1.1, e[1], turn + k * Math.PI / 2, 1.5, 2.1, id, "sign"); } box(x, y, d / 2 + 1.05, .26, 2.25, 1.6, 8, dark); y += 2.5; } }
  }
  return { id, x: cx, z: cz, w: lot.box[1] - lot.box[0], d: lot.box[3] - lot.box[2], h, box: new THREE.Box3(new THREE.Vector3(lot.box[0], 0, lot.box[2]), new THREE.Vector3(lot.box[1], h + 4, lot.box[3])) };
}

// The edge of a broken wall
const BROKEN = `float bh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float bn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y);}
        // how high the broken wall is here: big teeth, small teeth, and some panels that are missing
        float teeth(vec3 p,float cut){vec2 q=vec2(p.x+p.z,p.x-p.z);float a=cut-bn(q*.16)*7.-bn(q*.6)*2.4-bh(floor(q*1.1))*.8;vec2 cell=vec2(floor((p.x+p.z*1.7)/2.6),floor(p.y/3.3));float left=a-p.y;if(left<11.&&bh(cell)>.35+left*.055)return -1.;return left;}
`;
// ---------- how the walls look: windows, shops, neon ----------
const FALLS = 20;      // so many buildings can be damaged at the same time
const FALL_CODE = `uniform vec4 fallWhat[${FALLS}],fallWhere[${FALLS}];varying float vJag;     // what: id, how deep, lean x, lean z. where: x, z, height, how much is built
  vec4 falling(vec3 p,float id,inout float cut){vJag=0.;for(int i=0;i<${FALLS};i++){if(abs(fallWhat[i].x-id)<.5){vec4 a=fallWhat[i],b=fallWhere[i];cut=b.w;vJag=b.z;p.y-=a.y;p.x+=sin(a.z)*max(0.,p.y);p.z+=sin(a.w)*max(0.,p.y);return vec4(p,1.);}}return vec4(p,1.);}`;
function wallMaterial(world) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.FrontSide }), U = world.wallUniforms;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { night: world.night, lean: world.lean, time: world.clock, horizon: world.skyUniforms.horizon, zenith: world.skyUniforms.top });
    s.vertexShader = LEAN + "\n" + FALL_CODE + "\nattribute vec4 info;attribute vec3 tint;varying vec4 vInfo;varying vec3 vTint,vPlace,vFace;varying float vCut;\n" + s.vertexShader
      .replace("#include <begin_vertex>", "float cut=9e3;vec3 transformed=falling(position,info.z,cut).xyz;vCut=cut;vInfo=info;vTint=tint;vPlace=position;vFace=normal;")
      .replace("#include <project_vertex>", "vec4 place=modelMatrix*vec4(transformed,1.);place.x+=leaning(place.xyz);vPlace.y=info.w>7.5&&normal.y>.5?transformed.y:vPlace.y;vec4 mvPosition=viewMatrix*place;gl_Position=projectionMatrix*mvPosition;");
    s.fragmentShader = `precision highp sampler2DArray;uniform sampler2DArray wallDay,wallNight;uniform float night,time,dark,broken,ash;uniform vec3 horizon,zenith;uniform vec2 ghosts[8];varying vec4 vInfo;varying vec3 vTint,vPlace,vFace;varying float vCut;
      float h1(float n){return fract(sin(n*91.345)*47453.5453);}float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float line(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}\n` + s.fragmentShader
      .replace("void main() {", "varying float vJag;\n" + BROKEN + "void main() {\nfloat stands=vJag>.5?teeth(vPlace,vCut):9.;if(vPlace.y>vCut||stands<0.)discard;for(int i=0;i<8;i++)if(abs(ghosts[i].x-vInfo.z)<.5&&mod(gl_FragCoord.x+gl_FragCoord.y*2.,5.)>=5.*ghosts[i].y)discard;")
      .replace("#include <map_fragment>", `
        float id=floor(vInfo.z+.5),st=floor(vInfo.w+.5),r1=h1(id),r2=h1(id+7.3),r3=h1(id+3.9);vec3 wall=vTint,shine=vec3(0.);float u=vInfo.x,v=vInfo.y;
        float power=step(dark,h1(id+.77));if(dark>.01&&dark<.99&&abs(h1(id+.77)-dark)<.08)power*=step(.5,fract(sin(floor(time*13.)+id)*431.7));
        if(vFace.y>.5&&st<8.5){float n=h2(floor(vPlace.xz*1.7));wall=mix(vTint*.8,vec3(.05,.055,.068),.55)*(.82+.36*n)*(.8+.4*h2(floor(vPlace.xz*.21)+id));wall=mix(wall,vec3(.36,.35,.34),ash*.85);if(h2(floor(vPlace.xz*.9)+id)>.985)shine=vec3(1.,.5,.25)*night*.6*power;}
        else if(st<7.5){
          float r=h1(id*1.7+st*13.1),layer=floor(h1(id*.83+st*5.7)*24.),size=mix(.82,1.18,r1);vec2 q=vec2(u/16./size+r*7.,v/32./size+r2);if(r3>.5)q.x=-q.x;
          vec3 day=texture(wallDay,vec3(q,layer)).rgb,lamp=texture(wallNight,vec3(q,layer)).rgb;vec3 tone=vTint/max(.02,dot(vTint,vec3(.3,.55,.15)));day*=mix(vec3(1.),tone,.5);lamp*=mix(vec3(1.),tone,.16);
          // the same wall looks different on every building: other windows are on
          vec2 cell=floor(vec2(u/2.,v/3.2));float far=clamp(max(fwidth(u/2.),fwidth(v/3.2))*1.4-.3,0.,1.),who=h2(cell+id*3.1);float top=max(lamp.r,max(lamp.g,lamp.b));lamp*=mix(mix(.35,1.25,step(.36,who))*mix(1.,.8+.4*who,1.),1.,far);lamp*=1.+1.6*top*top*top*top;
          float hole=step(h2(cell*2.7+id),broken*.45)*(1.-far)*smoothstep(.16,.4,top);lamp*=1.-hole;day*=1.-.85*hole;
          float f=pow(1.-abs(dot(normalize(vPlace-cameraPosition),normalize(vFace))),4.);wall=day*1.12*mix(.8,1.,smoothstep(0.,9.,v));shine=lamp*night*(.04+.96*power)+mix(horizon,zenith,.4)*f*.12*(1.-.6*night);
        }
        else if(st<8.5){wall*=.8+.25*h2(floor(vec2(u,v)*1.3)+id);}
        else if(st<9.5){shine=vTint*(.5+2.1*night)*power*(.8+.2*sin(time*2.+id+u*.2));wall=vTint*.3;}
        else if(st<10.5){          // shops in the street
          float w0=mix(3.2,5.4,r1),q=u/w0,f=fract(q),n=floor(q),k=h2(vec2(n,id)),aa=fwidth(q)+.002;vec3 c=k<.3?vec3(1.,.82,.55):k<.55?vec3(.8,.94,1.):k<.75?vec3(1.,.72,.72):vec3(.86,1.,.8);
          float shop=line(f,.05,.95,aa)*line(v,.35,2.9,fwidth(v)),open=step(.12,h2(vec2(n*3.1,id+2.)));vec3 sign=k<.2?vec3(.85,.12,.12):k<.4?vec3(.08,.35,.75):k<.6?vec3(.95,.65,.1):k<.8?vec3(.1,.55,.35):vec3(.75,.15,.5);
          float shelf=.55+.45*step(.35,fract(v*1.7))*step(.2,fract(u*1.9+k*7.));float door=line(f,.4,.6,aa);
          float board=line(f,.04,.96,aa)*line(v,3.1,4.1,fwidth(v)),mark=board*step(.35,h2(floor(vec2(u*5.,v*3.2))+id))*line(f,.2,.8,aa)*line(v,3.35,3.85,fwidth(v));
          wall=mix(wall*.8,vec3(.03),shop);shine=c*shop*open*shelf*(1.-.35*door)*(.3+1.15*night)*power;if(open<.5)wall=mix(wall,vec3(.35,.36,.38)*(.8+.2*step(.5,fract(v*5.))),shop);
          wall=mix(wall,sign,board);shine+=board*mix(sign*.6,vec3(1.),mark)*(.12+1.1*night)*power;
          float awn=line(v,2.55,3.05,fwidth(v))*line(f,.03,.97,aa)*step(.5,h2(vec2(n,id+5.)));wall=mix(wall,mix(sign,vec3(.92),step(.5,fract(u*1.6))),awn);shine*=1.-awn*.9;
        }
        else if(st>11.5){float slit=step(.45,fract(v*7.));wall=mix(vec3(.2,.21,.23),vec3(.05),slit*.8);}
        else wall*=.7+.6*h2(floor(vPlace.xz*3.)+floor(vPlace.y*3.));
        if(st>7.5&&st<8.5)shine+=wall*night*mix(vec3(.5,.4,1.3),vec3(1.3,.5,1.),h1(id+.31))*mix(1.3,.6,smoothstep(0.,60.,v));diffuseColor.rgb=wall;`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=max(shine,vec3(0.))*(vJag>.5?.12:1.)+vec3(.3,.9,1.)*2.5*smoothstep(.45,0.,vCut-vPlace.y)*step(vCut,900.)*(1.-vJag);if(vJag>.5){float k=smoothstep(8.,0.,stands);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.155,.14)*(.6+.8*bn(vPlace.xz*3.+vPlace.y*2.)),max(k*.9,.35*bn(vPlace.xy*.4+vPlace.z)));}");
  };
  m.customProgramCacheKey = () => "walls";
  return m;
}
function wallShadow(world) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, world.wallUniforms); s.vertexShader = FALL_CODE + "\nattribute vec4 info;varying float vCut,vHigh;\n" + s.vertexShader.replace("#include <begin_vertex>", "float cut=9e3;vec3 transformed=falling(position,info.z,cut).xyz;vCut=cut;vHigh=position.y;"); s.fragmentShader = "varying float vCut,vHigh,vJag;\n" + s.fragmentShader.replace("void main() {", "void main() {\nif(vHigh>vCut)discard;"); };
  return m;
}

// ---------- things in the street ----------
const THINGS = {
  vending: color => shape([{ box: [0, .95, 0, 1, 1.9, .75], color }, { box: [0, 1.25, .385, .84, 1, .02], color: "#e9fbff", lamp: true }, ...[0, 1, 2].flatMap(r => [0, 1, 2, 3, 4].map(i => ({ box: [-.32 + i * .16, .92 + r * .32, .4, .09, .2, .03], color: ["#d8262c", "#2a62c8", "#2f9a4a", "#e8a51c", "#7a3a22"][(i + r * 2) % 5] }))), { box: [-.1, .4, .385, .56, .2, .03], color: "#15171c" }, { box: [.38, 1, .39, .1, .3, .03], color: "#3a3f48" }]),
  bench: () => shape([{ box: [0, .45, 0, 1.8, .07, .5], color: "#8a5a34" }, { box: [0, .78, -.24, 1.8, .4, .06], color: "#8a5a34" }, ...[-.7, .7].map(x => ({ box: [x, .22, 0, .08, .45, .46], color: "#2b2e35" }))]),
  bins: () => shape([["#2f6fb8", -.4], ["#c8b82a", 0], ["#b8402f", .4]].flatMap(([c, x]) => [{ box: [x, .45, 0, .36, .9, .45], color: c }, { box: [x, .74, .23, .18, .1, .02], color: "#101216" }])),
  bike: () => shape([...[-.5, .5].flatMap(x => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2, b = (i + 1) / 12 * Math.PI * 2; return { tube: [[x + Math.cos(a) * .32, .33 + Math.sin(a) * .32, 0], [x + Math.cos(b) * .32, .33 + Math.sin(b) * .32, 0], .022], color: "#111317" }; })), ...[[[-.5, .33, 0], [-.15, .75, 0]], [[-.15, .75, 0], [.35, .78, 0]], [[-.05, .34, 0], [.35, .78, 0]], [[-.5, .33, 0], [-.05, .34, 0]], [[-.15, .75, 0], [-.05, .34, 0]], [[.35, .95, 0], [.5, .33, 0]]].map(([a, b]) => ({ tube: [a, b, .024], color: "#c8413a" })), { box: [-.2, .85, 0, .26, .06, .14], color: "#1a1c20" }, { box: [.34, .98, 0, .05, .04, .5], color: "#c9ced4" }, { box: [.55, .8, 0, .28, .22, .3], color: "#8d8f94" }]),
  scooter: () => shape([{ wheel: [-.55, 0, .25, .14], color: "#101114" }, { wheel: [.6, 0, .25, .14], color: "#101114" }, { side: [[-.8, .35], [.1, .3], [.25, .45], [.5, .45], [.62, 1], [.48, 1], [.3, .55], [.05, .5], [-.1, .75], [-.8, .75]], w: .32, bevel: .03, color: "#3fa7a0" }, { box: [-.4, .8, 0, .75, .1, .3], color: "#22252b" }, { box: [.52, 1.03, 0, .05, .05, .6], color: "#c9ced4" }, { box: [.66, .85, 0, .05, .12, .16], color: "#fff4d0", lamp: true }]),
  phone: () => shape([...[-.45, .45].flatMap(x => [-.45, .45].map(z => ({ box: [x, 1.15, z, .07, 2.3, .07], color: "#2f7d4f" }))), { box: [0, 2.32, 0, 1, .16, 1], color: "#2f7d4f" }, { box: [0, 2.2, 0, .8, .05, .8], color: "#f4fff0", lamp: true }, { box: [0, 1.2, -.36, .4, .55, .16], color: "#58b35a" }, { box: [0, .06, 0, 1, .12, 1], color: "#8d9094" }]),
  flag: () => shape([{ box: [0, 1.25, 0, .04, 2.5, .04], color: "#e8e8ea" }, { box: [.28, 1.5, 0, .5, 1.75, .02], color: "#d8262c" }, { box: [.28, 1.5, 0, .16, 1.4, .03], color: "#ffffff" }, { box: [0, .05, 0, .4, .1, .4], color: "#4a4d54" }]),
  cart: () => shape([{ box: [0, .75, 0, 2.2, .9, 1.1], color: "#7a4326" }, { box: [0, 1.25, 0, 2.3, .08, 1.2], color: "#c98f55" }, { box: [0, 2.35, 0, 2.7, .12, 1.7], color: "#b8261f" }, ...[-1.05, 1.05].map(x => ({ box: [x, 1.8, -.45, .07, 1.1, .07], color: "#5a3420" })), ...[-1.05, 1.05].map(x => ({ box: [x, 1.8, .45, .07, 1.1, .07], color: "#5a3420" })), ...[-.8, 0, .8].map(x => ({ box: [x, 2.08, .72, .26, .34, .26], color: "#ff6a3a", lamp: true })), { box: [0, 1.4, 0, 1.4, .22, .6], color: "#e8e2d2" }, { wheel: [-.7, .6, .3, .08], color: "#22201c" }, { wheel: [.7, .6, .3, .08], color: "#22201c" }]),
  toys: () => shape([0, 1, 2].flatMap(i => [0, 1].flatMap(r => [{ box: [-.55 + i * .55, .32 + r * .66, 0, .5, .62, .45], color: ["#e23a3a", "#f0b429", "#3a7be0"][(i + r) % 3] }, { box: [-.55 + i * .55, .42 + r * .66, .23, .38, .3, .02], color: "#e6fbff", lamp: true }]))),
  plant: () => shape([{ box: [0, .3, 0, 1.6, .6, .6], color: "#6d6f75" }, ...Array.from({ length: 12 }, (_, i) => ({ box: [(i % 6 - 2.5) * .25, .72 + (i % 3) * .1, (i > 5 ? -1 : 1) * .13, .3, .34, .28], color: ["#3c7a42", "#4f9450", "#e58bb0"][i % 3] }))]),
  board: () => shape([{ box: [0, .5, 0, .6, .95, .06], color: "#f1ead8" }, { box: [0, .72, .04, .46, .12, .01], color: "#b8261f" }, { box: [0, .5, .04, .46, .06, .01], color: "#33353c" }, { box: [0, .36, .04, .4, .06, .01], color: "#33353c" }]),
  stop: () => shape([{ box: [0, 2.5, 0, 3.6, .12, 1.5], color: "#3d444f" }, { box: [0, 1.3, -.68, 3.4, 2.2, .05], color: "#8fb0bf" }, ...[-1.7, 1.7].map(x => ({ box: [x, 1.25, -.65, .1, 2.5, .1], color: "#3d444f" })), { box: [0, .48, -.35, 2.6, .08, .4], color: "#b98d62" }, { box: [1.72, 1.4, 0, .1, 1.7, 1.1], color: "#eafcff", lamp: true }, { box: [0, 2.42, 0, 3, .04, .2], color: "#fff4d8", lamp: true }]),
  crates: () => shape([[0, .2, 0, "#3a78c0"], [.62, .2, .05, "#c0503a"], [.1, .6, 0, "#d8b43a"], [-.6, .2, 0, "#3f9a5a"]].map(([x, y, z, color]) => ({ box: [x, y, z, .56, .38, .4], color }))),
  post: () => shape([{ box: [0, .65, 0, .5, 1.3, .45], color: "#d0202a" }, { box: [0, 1.36, 0, .56, .12, .5], color: "#a81820" }, { box: [0, 1.05, .235, .34, .05, .02], color: "#14161a" }, { box: [0, .7, .235, .26, .2, .01], color: "#ffffff" }]),
  bollard: () => shape([{ box: [0, .45, 0, .14, .9, .14], color: "#30343c" }, { box: [0, .84, 0, .15, .06, .15], color: "#ffd9a0", lamp: true }]),
  light: () => shape([{ box: [0, 2.4, 0, .11, 4.8, .11], color: "#2d313a" }, { box: [0, 4.8, .5, .1, .08, 1.1], color: "#2d313a" }, { box: [0, 4.74, .9, .24, .05, .5], color: "#fff0d2", lamp: true }, { box: [.28, 3.3, 0, .45, 1.1, .03], color: "#7a2ad0" }]),
};

// Along every pavement: machines and shop things at the wall, lamps, trees, bikes and benches at the road
function streetThings(random) {
  const list = {}, put = (name, x, z, turn, size = 1) => (list[name] ??= []).push([x, 0, z, turn, size, size, size]);
  const WALL = ["vending0", "vending1", "vending2", "vending0", "vending1", "toys", "board", "flag", "flag", "plant", "crates", "phone", "bins", "cart", "bike", "bike"], ROAD = ["tree", "light", "bike", "bike", "scooter", "bench", "plant", "bollard", "bollard", "post", "stop", "light", "tree"];
  const line = (along, at, from, to, side, skip) => {     // side: 1 when the buildings are on the side of smaller numbers
    const turn = along === "x" ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
    for (const [things, off, step] of [[WALL, .55, 3.4], [ROAD, WALKWAY - .45, 4.6]]) for (let s = from + random() * 3; s < to; s += step * (.45 + random() * 1.1)) {
      if (skip(s, off)) continue; const name = things[Math.floor(random() * things.length)], o = at + side * off, facing = things === ROAD && name !== "bench" && name !== "stop" ? turn + Math.PI : turn;
      along === "x" ? put(name, s, o, facing) : put(name, o, s, facing);
      if (name.startsWith("vending") && random() < .6) { s += 1.08; const n = "vending" + Math.floor(random() * 3); along === "x" ? put(n, s, o, facing) : put(n, o, s, facing); }
    }
  };
  const none = () => false, atAvenue = (s, extra = 2) => AVENUES.some(([m, half]) => Math.abs(s - m) < half + extra) , atMiddle = s => Math.abs(s) < MIDDLE + 2;
  const front = s => Math.abs(s) < 17 || atAvenue(s), stairs = (x, z) => ENTRANCES.some(([a, b]) => Math.abs(a - x) < 5.5 && Math.abs(b - z) < 3);
  // our own street is wider: the wall is at z = 1 and the road starts at z = 14
  for (const [things, z, turn] of [[WALL, 1.65, 0], [ROAD, 12.9, Math.PI]]) for (let x = -140; x < 140; x += 1.8 + random() * 3.6) if (!front(x) && !stairs(x, z)) { const name = things[Math.floor(random() * things.length)]; put(name, x, z, name === "bench" ? 0 : turn); if (name.startsWith("vending") && random() < .7) { x += 1.08; put("vending" + Math.floor(random() * 3), x, z, turn); } }
  for (const [things, z, turn] of [[WALL, 39.3, Math.PI], [ROAD, 35.2, 0]]) for (let x = -140; x < 140; x += 1.8 + random() * 3.6) if (!atMiddle(x) && !atAvenue(x) && !stairs(x, z)) put(things[Math.floor(random() * things.length)], x, z, turn);
  for (const z of [-83, 86]) { line("x", z - 6 - WALKWAY, -140, 140, 1, s => atAvenue(s) || Math.abs(s) < 14); line("x", z + 6 + WALKWAY, -140, 140, -1, s => atAvenue(s) || Math.abs(s) < 14); }
  line("x", -29 - WALKWAY, -140, 140, 1, s => atAvenue(s));
  const atStreet = s => STREETS.some(([m, half]) => Math.abs(s - m) < half + 3) || (s > -30 && s < 40);
  for (const x of [-80, 80]) { line("z", x - 6 - WALKWAY, -140, 150, 1, atStreet); line("z", x + 6 + WALKWAY, -140, 150, -1, atStreet); }
  line("z", -MIDDLE - WALKWAY, 42, 200, 1, atStreet); line("z", MIDDLE + WALKWAY, 42, 200, -1, atStreet);
  return list;
}
