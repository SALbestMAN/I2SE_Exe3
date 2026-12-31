// 3D people. Every pose is stored in a texture, so the graphics card moves them.
const PALETTE = {
  skin: ["#d09c78", "#c48c68", "#d8a988", "#d3a180", "#cf9d7c", "#d9ad8f", "#74462f", "#cd9b78"],
  hair: ["#15110f", "#1c1512", "#241813", "#3a2418", "#4a3322", "#8a5a35", "#0e0c0c", "#5b2f22"],
  top: ["#20263a", "#7d8a94", "#b98d62", "#ddd6c8", "#33363d", "#4c6b5a", "#a8402f", "#c79a2c", "#2f5d8a", "#7b3f5d"],
  bottom: ["#1f2433", "#2f4766", "#20222b", "#6f3f45", "#3b3c42", "#2a3f5e", "#54504a", "#26262c"],
};

function colorsOf(look) {
  const k = look % 8, P = PALETTE, w = Math.floor(look / 8) % 2;
  let top = P.top[(look * 3) % 10], bottom = P.bottom[(look * 5) % 8];
  if (k === 0) { top = ["#1a2036", "#2a2b30"][w]; bottom = top; }
  if (k === 2) top = ["#b98d62", "#5a2430"][w];
  return [P.skin[k], top, bottom, "#141416", P.hair[(look * 3) % 8], "#e9e6e2", "#a8504a", P.hair[(look * 3) % 8],
          "#140c08", "#e4e7ea", P.top[(look * 7 + 4) % 10], "#c8c8c6", "#8e1f2c"].map(c => new THREE.Color(c));
}

// The three teams. Every uniform has bright stripes at two heights (as a part of the height of the person)
const TEAMS = {
  medic:   { look: 19, body: 6, top: "#e9eef4", bottom: "#2a4f86", stripe: "#35d0c0", helmet: "#f4f7fa" },
  repair:  { look: 16, body: 6, top: "#f07818", bottom: "#28405e", stripe: "#f4f6d8", helmet: "#f6c51c" },
  fire:    { look: 17, body: 4, top: "#2b3040", bottom: "#2b3040", stripe: "#f2e24a", helmet: "#e8e9ec" },
  rescue:  { look: 18, body: 0, top: "#ff6a1c", bottom: "#ff6a1c", stripe: "#f4f6f8", helmet: "#2f62c8" },
};

const FRAMES = 24;        // 16 to walk, 16: stand, 17: phone, 18: cry, 19: both hands up, 20: down on the knees, 21: arms open, 22: hands on the head, 23: half down

class People {
  static LOOKS = 20;      // 16 kinds of people and 4 teams
  static MAX = 40;        // people with the same look

  constructor(scene, data, read) {
    this.meshes = []; this.near = []; this.simple = []; this.gears = []; this.eye = new THREE.Vector3();
    this.light = { value: 0 };      // light inside the building at night
    for (let look = 0; look < People.LOOKS; look++) {
      const team = Object.values(TEAMS).find(x => x.look === look), d = data[team ? team.body : look % 8], n = d.count;
      if (!d.texture) {
        const p = read(d.p), m = read(d.n), a = new Float32Array(n * FRAMES * 2 * 4);
        for (let i = 0; i < n * FRAMES; i++) for (let k = 0; k < 3; k++) {
          a[i * 4 + k] = p[i * 3 + k] / 65535 * 3.6 - 1.2;
          a[(n * FRAMES + i) * 4 + k] = m[i * 3 + k] / 127;
        }
        d.texture = new THREE.DataTexture(a, n, FRAMES * 2, THREE.RGBAFormat, THREE.FloatType);
        d.texture.needsUpdate = true;
      }
      const g = new THREE.BufferGeometry(), part = read(d.part), shade = read(d.shade), tab = colorsOf(look), c = new Float32Array(n * 3);
      const rest = i => d.texture.image.data.subarray((16 * n + i) * 4, (16 * n + i) * 4 + 3), phone = i => d.texture.image.data.subarray((17 * n + i) * 4, (17 * n + i) * 4 + 3);
      let tall = 0; for (let i = 0; i < n; i++) tall = Math.max(tall, rest(i)[1]);
      if (team) for (const [part, color] of [[1, team.top], [2, team.bottom], [3, "#17181c"], [5, team.top], [9, team.top], [10, team.top], [12, team.top]]) tab[part] = new THREE.Color(color);
      // The arm that is raised in the "phone" pose can also hold an umbrella
      const arm = new Float32Array(n), cloth = new Float32Array(n).fill(-9); d.hand = [0, 0, 0]; let count = 0;
      for (let i = 0; i < n; i++) {
        const a = rest(i), b = phone(i), far = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        arm[i] = a[0] > .1 && a[1] < tall * .86 ? Math.min(1, Math.max(0, (far - .015) / .1)) : 0;
        const c = d.texture.image.data.subarray((19 * n + i) * 4, (19 * n + i) * 4 + 3); if (a[0] < -.1 && a[1] < tall * .86) arm[i] = -Math.min(1, Math.max(0, (Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) - .015) / .1));      // the left arm has a minus
        if (far > .6) { count++; for (let k = 0; k < 3; k++) d.hand[k] += b[k]; }
      }
      d.hand = count ? d.hand.map((x, k) => x / count - (k === 2 ? .03 : 0)) : [.2, 1.25, .44];
      for (let i = 0; i < n; i++) {
        const s = Math.pow(shade[i] / 200, 1.5);
        if (team && [1, 2, 5, 9, 10, 12].includes(part[i])) cloth[i] = rest(i)[1] / tall;
        c[i * 3] = tab[part[i]].r * s; c[i * 3 + 1] = tab[part[i]].g * s; c[i * 3 + 2] = tab[part[i]].b * s;
      }
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute("color", new THREE.BufferAttribute(c, 3));
      g.setAttribute("arm", new THREE.BufferAttribute(arm, 1)); g.setAttribute("cloth", new THREE.BufferAttribute(cloth, 1));
      g.setIndex(new THREE.BufferAttribute(read(d.i), 1));
      const pose = new THREE.InstancedBufferAttribute(new Float32Array(People.MAX * 4), 4);   // frame 1, frame 2, mix, light
      pose.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("pose", pose);
      const change = (shader, color) => {
        shader.uniforms.poses = { value: d.texture };
        shader.uniforms.indoor = this.light;
        shader.vertexShader = "uniform sampler2D poses;attribute vec4 pose;attribute float arm,cloth;varying float vLit,vCloth;\n" + shader.vertexShader
          .replace("#include <beginnormal_vertex>", `vec3 objectNormal=mix(texelFetch(poses,ivec2(gl_VertexID,${FRAMES}+int(pose.x)),0).xyz,texelFetch(poses,ivec2(gl_VertexID,${FRAMES}+int(pose.y)),0).xyz,pose.z);`)
          .replace("#include <begin_vertex>", `float hold=step(2.,pose.w);vLit=pose.w-4.*hold-4.*step(6.,pose.w);vCloth=cloth;vec3 transformed=mix(texelFetch(poses,ivec2(gl_VertexID,int(pose.x)),0).xyz,texelFetch(poses,ivec2(gl_VertexID,int(pose.y)),0).xyz,pose.z);
            transformed=mix(transformed,texelFetch(poses,ivec2(gl_VertexID,pose.w>6.?19:17),0).xyz,pose.w>6.?abs(arm):max(arm,0.)*hold);`);
        shader.uniforms.stripe = { value: new THREE.Color(team?.stripe) };
        if (color) shader.fragmentShader = "uniform float indoor;uniform vec3 stripe;varying float vLit,vCloth;\n" + shader.fragmentShader
          .replace("#include <color_fragment>", `#include <color_fragment>
            if(vCloth>0.){float y=vCloth,line=step(.62,y)*step(y,.645)+step(.70,y)*step(y,.725)+step(.15,y)*step(y,.175)+step(.19,y)*step(y,.205);diffuseColor.rgb=mix(diffuseColor.rgb,stripe*1.35,min(1.,line));}`)
          .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.62)*vLit*indoor;");
      };
      const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      material.onBeforeCompile = s => change(s, true);
      material.customProgramCacheKey = () => "people";
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      depth.onBeforeCompile = s => change(s, false);
      // people who are far away have fewer triangles
      const far = new THREE.BufferGeometry(); for (const name in g.attributes) if (name !== "pose") far.setAttribute(name, g.attributes[name]); far.setIndex(new THREE.BufferAttribute(read(d.far), 1)); far.setAttribute("pose", new THREE.InstancedBufferAttribute(new Float32Array(People.MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
      const simple = new THREE.InstancedMesh(far, material, People.MAX); simple.frustumCulled = false; simple.count = 0; simple.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(simple); this.meshes.push(simple); this.simple.push(simple);
      const mesh = new THREE.InstancedMesh(g, material, People.MAX);
      mesh.customDepthMaterial = depth;
      mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      mesh.hand = d.hand; mesh.tall = tall;
      if (team) { mesh.gear = makeGear(scene, team, d, tall); this.gears.push(mesh.gear); }
      this.meshes.push(mesh); this.near.push(mesh);
    }
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0);
    this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
  }

  begin() { for (const m of this.meshes) m.count = 0; for (const g of this.gears) g.count = 0; }

  // Where is the raised hand? The answer is a matrix for the umbrella
  handOf(look, x, z, angle, size) {
    const [a, b, c] = this.near[look].hand, k = size * .7, s = Math.sin(angle), o = Math.cos(angle);
    this.q.setFromEuler(new THREE.Euler(-.3, angle, 0, "YXZ"));
    return new THREE.Matrix4().compose(new THREE.Vector3(x + (a * o + c * s) * k, b * k, z + (c * o - a * s) * k), this.q, new THREE.Vector3(1, 1, 1));
  }

  // x, y (height), z, angle. step: how far this person walked. pose: "walk", "run", "panic", "stand", "look", "phone", "cry", "help", "head", "duck" or "lie"
  add(look, x, y, z, angle, pose, step, light, size = 1, hold = false) {
    const near = this.near[look], mesh = Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z) < 26 ? near : this.simple[look], i = mesh.count;
    if (i >= People.MAX) return;
    mesh.count++;
    // nobody stands like a statue: small movements, different for every person
    const own = look * 1.7 + step * .37 + (Math.round(size * 100) % 7), T = at + own, slow = (a, b) => { const k = (Math.sin(T * a + own) + Math.sin(T * b + own * 2.1)) * .5; return k; }, still = !["walk", "run", "panic", "lie"].includes(pose);
    if (still) this.q.setFromEuler(new THREE.Euler(slow(.9, 1.7) * .035 + (pose === "cry" ? .05 * Math.sin(T * 9) * Math.max(0, Math.sin(T * 1.6)) : 0), angle + (pose === "look" ? clamp(slow(.55, .83) * 2.4, -1.1, 1.1) : pose === "duck" ? 0 : slow(.4, .7) * .22), slow(.7, 1.3) * (pose === "duck" ? .02 : .03) + (pose === "duck" ? .012 * Math.sin(at * 31 + own) : 0), "YXZ")); else if (pose === "lie") this.q.setFromEuler(new THREE.Euler(-Math.PI / 2, angle, 0, "YXZ")); else if (pose === "run" || pose === "panic") this.q.setFromEuler(new THREE.Euler(.2, angle, 0, "YXZ")); else this.q.setFromAxisAngle(this.up, angle);
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(size * .7, size * .7, size * .7));
    mesh.setMatrixAt(i, this.m); if (near.gear) near.gear.setMatrixAt(near.gear.count++, this.m);
    let a = 16, b = 16, mix = 0;
    const wave = (v, low = 0, high = 1) => low + (high - low) * (.5 + .5 * Math.sin(T * v));
    if (pose === "phone") { a = 17; b = 16; mix = wave(1.3, 0, .1); } if (pose === "look") { b = 22; mix = Math.max(0, Math.sin(T * .5)) ** 6 * .9; }
    if (pose === "cry") { a = 18; b = 22; mix = wave(.7, 0, .35) + .06 * Math.sin(T * 9); } if (pose === "help") { a = 19; b = 21; mix = wave(6.5); } if (pose === "head") { a = 22; b = 21; mix = wave(1.1, 0, .22); } if (pose === "duck") { a = 20; b = 23; mix = wave(.8, 0, .45); }
    if (pose === "walk" || pose === "run" || pose === "panic") { const f = ((step * (pose === "walk" ? 13.5 : 8)) % 16 + 16) % 16; a = Math.floor(f); b = (a + 1) % 16; mix = f - a; }
    mesh.geometry.attributes.pose.setXYZW(i, a, b, mix, light + (pose === "panic" ? 8 : hold ? 4 : 0));
  }

  end() {
    for (const g of this.gears) { g.visible = g.count > 0; g.instanceMatrix.needsUpdate = true; }
    for (const m of this.meshes) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      m.geometry.attributes.pose.needsUpdate = true;
    }
  }
}

// Helmets and equipment of the teams
function makeGear(scene, team, d, tall) {
  const parts = [], add = (g, x, y, z, color) => { g.translate(x, y, z); parts.push([g, new THREE.Color(color)]); };
  const head = tall - .15;
  add(new THREE.SphereGeometry(.145, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.2, 1.22), 0, head + .01, .03, team.helmet);
  add(new THREE.CylinderGeometry(.15, .175, .025, 18).scale(1, 1, 1.24), 0, head + .01, .045, team.helmet);
  add(new THREE.BoxGeometry(.03, .06, .22), 0, head + .172, .02, team.stripe);
  if (team === TEAMS.fire) {          // air bottles and a visor
    for (const x of [-.075, .075]) add(new THREE.CapsuleGeometry(.065, .36, 4, 10), x, tall * .68, -.2, "#e9b81a");
    add(new THREE.BoxGeometry(.22, .09, .02), 0, head - .03, .17, "#101820");
  }
  if (team === TEAMS.repair) {        // the tool box in the left hand
    add(new THREE.BoxGeometry(.2, .2, .42), -.29, .62, .1, "#c81e1e"); add(new THREE.BoxGeometry(.03, .06, .2), -.29, .76, .1, "#222428");
  }
  if (team === TEAMS.rescue) add(new THREE.BoxGeometry(.3, .42, .16), 0, tall * .68, -.2, "#2f62c8");
  const v = [], n = [], c = [];
  for (const [g, color] of parts) {
    const q = g.toNonIndexed(); v.push(...q.attributes.position.array); n.push(...q.attributes.normal.array);
    for (let i = 0; i < q.attributes.position.count; i++) c.push(color.r, color.g, color.b);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list] of [["position", v], ["normal", n], ["color", c]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .1, emissive: "#fff", emissiveIntensity: .04 }), People.MAX);
  m.frustumCulled = false; m.castShadow = true; m.count = 0; scene.add(m);
  return m;
}
