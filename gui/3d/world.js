// The 3D city around the tower. The light of every surface was calculated in Blender, once for the
// night (neon) and once for the day (sky). The sun and its shadows are added live.
const FLOOR = 1.9, CELL = 2.1, END_W = 4.2, DEPTH = 5.4;

// The four times of the day belong to the four traffic patterns
const TIMES = {
  morning: { sun: [.75, .34, .55], sunColor: "#ffc48a", sunPower: 5.2, sky: "#b9d2ff", ground: "#c9a595", ambient: 2.1, night: .12,
             top: "#4f8fd6", middle: "#b9cbe6", horizon: "#ffd7b0", fog: "#e2cbc4", haze: .0036, wet: .25, clouds: .6, bloom: .12, exposure: 1.12 },
  lunch:   { sun: [.35, .9, .5], sunColor: "#fff6e6", sunPower: 5.6, sky: "#d3e6ff", ground: "#a8a294", ambient: 2.7, night: .05,
             top: "#2f7fd8", middle: "#7fb4ea", horizon: "#d4e8f6", fog: "#c6dcec", haze: .0026, wet: .1, clouds: .8, bloom: .06, exposure: 1.12 },
  evening: { sun: [-.88, .17, .3], sunColor: "#ff7a3a", sunPower: 5.6, sky: "#8d7cc4", ground: "#8a4f5c", ambient: 1.0, night: .42,
             top: "#2a2c66", middle: "#b9517f", horizon: "#ff9d5a", fog: "#a8607c", haze: .0042, wet: .5, clouds: .8, bloom: .28, exposure: 1.0 },
  even:    { sun: [-.4, .7, .5], sunColor: "#7d92ff", sunPower: .35, sky: "#3a3f86", ground: "#2a1a44", ambient: .5, night: .62,
             top: "#050720", middle: "#1f1748", horizon: "#6d2f72", fog: "#1e1540", haze: .0058, wet: .85, clouds: .35, bloom: .34, exposure: 1.0 },
};

class World {
  constructor(renderer, scene, files, bin, folder) {
    Object.assign(this, { renderer, scene, files, bin, folder });
    this.night = { value: 1 };              // how strong the lamps are now
    this.clock = { value: 0 };
    this.now = null; this.goal = null;      // the time of day, and where it is going
    this.textures = new Map(); this.waitFor = [];
    this.blockers = [];                     // buildings that can hide the tower
    this.tower = new THREE.Group(); scene.add(this.tower);
    this.makeSky(); this.makeLights(); this.makeGround(); this.makeCity(); this.makeProps(); this.makeCars();
    this.makeTrain(); this.makeHolograms(); this.makeRain();
  }

  // ---------- loading ----------
  read([offset, count, type]) {
    const T = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array }[type];
    return new T(this.bin, offset, count);
  }

  texture(name, wrap) {
    if (this.textures.has(name)) return this.textures.get(name);
    let done; this.waitFor.push(new Promise((ok, no) => { done = [ok, no]; }));
    const t = new THREE.TextureLoader().load(`${this.folder}/tex/${name}.webp`, done[0], undefined, () => done[1](Error(name)));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    this.textures.set(name, t);
    return t;
  }

  geometry(name, mirror) {
    const d = this.files.models[name], g = new THREE.BufferGeometry();
    let v = this.read(d.v), n = Float32Array.from(this.read(d.n), x => x / 127);
    if (mirror) { v = v.slice(); for (let i = 0; i < v.length; i += 3) { v[i] = -v[i]; n[i] = -n[i]; } }
    g.setAttribute("position", new THREE.BufferAttribute(v, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
    if (d.uv) g.setAttribute("uv", new THREE.BufferAttribute(this.read(d.uv), 2));
    if (d.c) g.setAttribute("paint", new THREE.BufferAttribute(this.read(d.c), 4, true));
    if (d.i) {
      const index = this.read(d.i).slice();
      if (mirror) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
      g.setIndex(new THREE.BufferAttribute(index, 1));
    }
    return g;
  }

  // A surface with calculated light: one picture for the day and one for the lamps
  baked(name, options = {}) {
    const m = new THREE.MeshLambertMaterial({ map: this.texture(name + "_d"), emissiveMap: this.texture(name + "_n"), emissive: "#ffffff", ...options });
    m.onBeforeCompile = s => {
      s.uniforms.night = this.night;
      s.fragmentShader = "uniform float night;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", `
        vec3 lamp=texture2D(emissiveMap,vEmissiveMapUv).rgb;float top=max(lamp.r,max(lamp.g,lamp.b));
        lamp*=1.+1.6*top*top*top*top;                      // the brightest parts really shine
        #ifdef USE_COLOR
          lamp*=vColor*vColor;
        #endif
        totalEmissiveRadiance=lamp*night;`);
    };
    m.customProgramCacheKey = () => "baked";
    return m;
  }

  // Cars, poles, trees: every corner has its own colour. Some parts are lamps, some take the paint of the car
  painted(options = {}) {
    const m = new THREE.MeshStandardMaterial({ roughness: .55, metalness: .15, envMapIntensity: .7, ...options });
    m.onBeforeCompile = s => {
      s.uniforms.night = this.night;
      s.vertexShader = "attribute vec4 paint;varying vec4 vPaint;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvPaint=paint;");
      s.fragmentShader = "uniform float night;varying vec4 vPaint;\n" + s.fragmentShader
        .replace("#include <color_fragment>", `vec3 own=vPaint.rgb*vPaint.rgb;float body=step(.4,vPaint.a),lampPart=1.-step(.1,vPaint.a);
          #ifdef USE_COLOR
            own=mix(own,vColor,body);
          #endif
          diffuseColor.rgb=own;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(roughness,.22,body);")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=own*lampPart*(.4+4.5*night);");
    };
    m.customProgramCacheKey = () => "painted";
    return m;
  }

  many(parent, geometry, material, places, shadow = true) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, places.length)), m = new THREE.Matrix4();
    places.forEach(([x, y, z, angle = 0, sx = 1, sy = 1, sz = 1], i) => {
      m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle), new THREE.Vector3(sx, sy, sz));
      mesh.setMatrixAt(i, m);
    });
    mesh.count = places.length; mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }

  // ---------- sky and light ----------
  makeSky() {
    this.skyUniforms = { top: { value: new THREE.Color() }, middle: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
      sun: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, clouds: { value: 0 }, night: this.night, time: this.clock };
    const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyUniforms,
      vertexShader: "varying vec3 d;void main(){d=normalize(position);vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}",
      fragmentShader: `varying vec3 d;uniform vec3 top,middle,horizon,sun,sunColor;uniform float clouds,night,time;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
        void main(){vec3 v=normalize(d);float y=max(v.y,0.);
          vec3 c=mix(horizon,middle,smoothstep(0.,.22,y));c=mix(c,top,smoothstep(.15,.75,y));
          float s=max(dot(v,normalize(sun)),0.);c+=sunColor*(pow(s,900.)*6.+pow(s,60.)*.35+pow(s,6.)*.12)*(1.-.85*step(.55,night));
          vec2 p=v.xz/(y+.16)*1.1+time*.004;float k=smoothstep(.48,.86,fbm(p*1.3))*smoothstep(.02,.2,y)*clouds;
          vec3 cloud=mix(middle*1.15+sunColor*.22*(.4+pow(s,3.)),horizon*1.05,.35);c=mix(c,cloud,k*.8);
          float star=step(.9975,h(floor(v.xz/(y+.3)*260.)))*smoothstep(.15,.5,y)*step(.55,night);c+=star*.6;
          gl_FragColor=vec4(c,1.);}` });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 24), material);
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.skyScene = new THREE.Scene(); this.skyScene.add(new THREE.Mesh(this.sky.geometry, material));
  }

  makeLights() {
    this.sun = new THREE.DirectionalLight("#fff", 1);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 260 });
    this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .06;
    this.hemi = new THREE.HemisphereLight("#fff", "#888", 1);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.scene.fog = new THREE.FogExp2("#000", .006);
  }

  setTime(name) {
    const T = TIMES[name], c = x => new THREE.Color(x);
    const goal = { ...T, sun: new THREE.Vector3(...T.sun).normalize() };
    for (const k of ["sunColor", "sky", "ground", "top", "middle", "horizon", "fog"]) goal[k] = c(T[k]);
    this.goal = goal; this.name = name;
    if (!this.now) { this.now = { ...goal }; for (const k in goal) if (goal[k].clone) this.now[k] = goal[k].clone(); this.moved = 1; this.applyTime(); }
    else this.moved = 0;
  }

  // The light changes slowly from one time of the day to the other
  moveTime(dt) {
    if (this.moved >= 1) return false;
    this.moved = Math.min(1, this.moved + dt / 2.2);
    const k = Math.min(1, dt * 2.6 + (this.moved === 1 ? 1 : 0));
    for (const n in this.goal) {
      if (this.goal[n].clone) this.now[n].lerp(this.goal[n], k); else this.now[n] += (this.goal[n] - this.now[n]) * k;
    }
    this.applyTime();
    return true;
  }

  applyTime() {
    const n = this.now, u = this.skyUniforms;
    this.night.value = n.night;
    u.top.value.copy(n.top); u.middle.value.copy(n.middle); u.horizon.value.copy(n.horizon); u.sun.value.copy(n.sun).normalize();
    u.sunColor.value.copy(n.sunColor); u.clouds.value = n.clouds;
    this.sun.color.copy(n.sunColor); this.sun.intensity = n.sunPower;
    this.sun.position.copy(n.sun).normalize().multiplyScalar(130); this.sun.target.position.set(0, 8, 8); this.sun.position.add(this.sun.target.position);
    this.hemi.color.copy(n.sky); this.hemi.groundColor.copy(n.ground); this.hemi.intensity = n.ambient;
    this.scene.fog.color.copy(n.fog); this.scene.fog.density = n.haze;
    this.renderer.toneMappingExposure = n.exposure;
    this.wet.value = n.wet;
    if (this.moved === 1 || !this.environment) {
      const old = this.environment;
      this.environment = this.pmrem.fromScene(this.skyScene, 0, 1, 1000);
      this.scene.environment = this.environment.texture; this.scene.environmentIntensity = .7;
      if (old) old.dispose();
    }
  }

  // ---------- ground: wet street that reflects the city ----------
  makeGround() {
    this.wet = { value: .5 };
    this.mirror = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 0 });
    this.mirrorCamera = new THREE.PerspectiveCamera(); this.mirrorMatrix = { value: new THREE.Matrix4() };
    // around the crossing: roads and pavements of the other streets
    const c = document.createElement("canvas"); c.width = c.height = 2048;
    const g = c.getContext("2d"), S = 2048 / 480, px = x => (x + 240) * S;
    g.fillStyle = "#4a4f55"; g.fillRect(0, 0, 2048, 2048);
    g.fillStyle = "#23272d";
    const road = (x0, z0, x1, z1) => g.fillRect(px(x0), px(z0), (x1 - x0) * S, (z1 - z0) * S);
    road(-240, 14, 240, 34); road(-11, 34, 11, 240); road(-240, -29, 240, -13); road(-86, -240, -74, 240); road(74, -240, 86, 240);
    g.strokeStyle = "#c9cdd0"; g.lineWidth = 1.2; g.setLineDash([12, 12]);
    for (const z of [24, -21]) { g.beginPath(); g.moveTo(0, px(z)); g.lineTo(2048, px(z)); g.stroke(); }
    const wide = new THREE.CanvasTexture(c); wide.colorSpace = THREE.SRGBColorSpace; wide.anisotropy = 8;
    const material = new THREE.MeshLambertMaterial({ map: wide });
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, { mirror: { value: this.mirror.texture }, mirrorMatrix: this.mirrorMatrix, wet: this.wet, night: this.night, time: this.clock,
        street: { value: this.texture("street") } });
      s.vertexShader = "uniform mat4 mirrorMatrix;varying vec4 vMirror;varying vec3 vWorld;\n" + s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nvec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;vMirror=mirrorMatrix*w;");
      s.fragmentShader = `uniform sampler2D mirror,street;uniform float wet,night,time;varying vec4 vMirror;varying vec3 vWorld;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        ` + s.fragmentShader
        .replace("#include <map_fragment>", `#include <map_fragment>
          vec2 near=vec2(vWorld.x/120.+.5,(110.-vWorld.z)/120.);
          float inside=step(0.,near.x)*step(near.x,1.)*step(0.,near.y)*step(near.y,1.);
          diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(street,near).rgb*1.15,inside);
          diffuseColor.rgb*=mix(vec3(1.75,1.68,1.58),vec3(1.),smoothstep(.1,.42,night));
          diffuseColor.rgb*=.82+.3*n(vWorld.xz*.35)*n(vWorld.xz*1.7+3.);
          float pool=smoothstep(.42,.62,n(vWorld.xz*.16)*.65+n(vWorld.xz*.5+9.)*.35);`)
        .replace("#include <emissivemap_fragment>", `
          vec3 look=normalize(cameraPosition-vWorld);float fresnel=.12+.88*pow(1.-max(look.y,0.),4.);
          float away=length(cameraPosition-vWorld);vec2 ripple=(vec2(n(vWorld.xz*6.+time*.5),n(vWorld.xz*6.+40.-time*.4))-.5)*(.003+.016*(1.-pool))*min(1.,14./away+.25);
          vec2 uv=vMirror.xy/vMirror.w+ripple;float blur=(1.-pool)*.02+.0015;vec3 r=vec3(0.);
          for(int i=0;i<7;i++){float k=float(i)-3.;r+=texture2D(mirror,uv+vec2(ripple.y*k*.6,k*blur)).rgb;}r/=7.;
          float amount=wet*mix(.35,1.,pool)*mix(fresnel,1.,.3);
          diffuseColor.rgb*=1.-.55*wet*(.4+.6*pool);
          totalEmissiveRadiance+=r*amount;
          // light of the shops and the street lamps on the ground
          float shops=exp(-abs(vWorld.z-3.)/5.)*smoothstep(12.,15.,abs(vWorld.x))+exp(-abs(vWorld.z-41.)/5.)*smoothstep(12.,15.,abs(vWorld.x));
          vec2 q=vec2(abs(mod(vWorld.x+7.,30.)-15.),min(abs(vWorld.z-8.5),abs(vWorld.z-36.)));float lamps=exp(-dot(q,q)/26.);
          float hall=exp(-dot(vec2(vWorld.x*.13,vWorld.z-1.5),vec2(vWorld.x*.13,vWorld.z-1.5))/14.);
          totalEmissiveRadiance+=diffuseColor.rgb*night*(vec3(1.,.72,.5)*shops*2.4+vec3(1.,.9,.74)*lamps*3.+vec3(1.,.78,.55)*hall*2.);
          totalEmissiveRadiance+=diffuseColor.rgb*night*.5*mix(vec3(.25,.4,1.),vec3(1.,.3,.6),smoothstep(-40.,40.,vWorld.x));`);
    };
    const geometry = new THREE.PlaneGeometry(480, 480); geometry.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(geometry, material); this.ground.receiveShadow = true;
    this.scene.add(this.ground);
  }

  // Draw the city upside down, for the reflection
  drawMirror(camera, size) {
    if (this.now.wet < .15 || size < .1) { this.mirrorOff ??= this.clearMirror(); return; }
    this.mirrorOff = null;
    const w = Math.round(innerWidth * size), h = Math.round(innerHeight * size), m = this.mirrorCamera;
    if (this.mirror.width !== w || this.mirror.height !== h) this.mirror.setSize(w, h);
    const p = camera.getWorldPosition(new THREE.Vector3()), look = camera.getWorldDirection(new THREE.Vector3());
    m.position.set(p.x, -p.y, p.z); m.up.set(0, -1, 0).applyQuaternion(new THREE.Quaternion());
    m.up.copy(camera.up).applyQuaternion(new THREE.Quaternion()); m.up.y *= -1;
    m.lookAt(p.x + look.x, -p.y - look.y, p.z + look.z);
    m.projectionMatrix.copy(camera.projectionMatrix); m.near = camera.near; m.far = camera.far; m.updateMatrixWorld();
    this.mirrorMatrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    // cut everything below the street
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.02).applyMatrix4(m.matrixWorldInverse), P = m.projectionMatrix, e = P.elements;
    const c = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    const hidden = [this.ground, this.rain, ...(this.notInMirror || [])].filter(o => o && o.visible);
    hidden.forEach(o => { o.visible = false; });
    const old = this.renderer.getRenderTarget(), auto = this.renderer.shadowMap.needsUpdate, tone = this.renderer.toneMapping;
    this.renderer.shadowMap.needsUpdate = false; this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.mirror); this.renderer.clear(); this.renderer.render(this.scene, m);
    this.renderer.setRenderTarget(old); this.renderer.shadowMap.needsUpdate = auto; this.renderer.toneMapping = tone;
    hidden.forEach(o => { o.visible = true; });
  }

  clearMirror() {
    const old = this.renderer.getRenderTarget(), color = this.renderer.getClearColor(new THREE.Color());
    this.renderer.setRenderTarget(this.mirror); this.renderer.setClearColor(this.now.horizon); this.renderer.clear();
    this.renderer.setRenderTarget(old); this.renderer.setClearColor(color);
    return true;
  }

  // ---------- the other buildings ----------
  makeCity() {
    // type, x of its middle, z of its front, angle (0 looks to the crossing)
    const places = [
      [9, 21.5, 1, 0], [3, 35.5, 1, 0], [1, 49, 1, 0], [4, 62, 1, 0], [8, -21.5, 1, 0], [0, -32, 1, 0], [5, -45.5, 1, 0], [2, -59, 1, 0],
      [7, -62, -33, 0], [6, -41, -33, 0], [4, -23, -33, 0], [0, -10.5, -33, 0], [5, 3.5, -33, 0], [1, 18, -33, 0], [6, 33, -33, 0], [7, 52, -33, 0], [3, 70, -33, 0],
      [2, -19.5, 40, 2], [8, -30, 40, 2], [1, -42, 40, 2], [3, -56, 40, 2], [0, 20, 40, 2], [9, 31, 40, 2], [5, 46, 40, 2], [8, 62, 40, 2],
      [4, -90, -6, 1], [6, -90, 14, 1], [7, -90, 36, 1], [5, 90, -8, 3], [7, 90, 12, 3], [6, 90, 32, 3],
      [6, -30, 92, 2], [7, -52, 88, 2], [4, 28, 90, 2], [6, 50, 92, 2], [7, 74, 80, 2], [3, -76, 84, 2],
    ].filter(p => this.files.models["t" + p[0]]);
    for (const [k, x, z, turn] of places) {
      const [w, d, h] = this.files.models["t" + k].dim, angle = turn * Math.PI / 2;
      const mesh = new THREE.Mesh(this.cityGeometry(k), this.baked("t" + k));
      mesh.position.set(x, 0, z); mesh.rotation.y = turn === 2 ? Math.PI : turn === 1 ? Math.PI / 2 : turn === 3 ? -Math.PI / 2 : 0;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.updateMatrixWorld(); mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      const box = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d), new THREE.Vector3(w / 2, h + 3, 1.5)).applyMatrix4(mesh.matrixWorld);
      this.blockers.push({ mesh, box, alpha: 1 });
    }
    // more buildings far away, in the haze
    const far = [[], []], random = seeded(5);
    for (let i = 0; i < 90; i++) {
      const a = random() * Math.PI * 2, r = 128 + random() * 110, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) < 13 && z > 0) continue;
      far[i % 2].push([x, 0, z, Math.round(random() * 3) * Math.PI / 2, .9 + random() * .4, .6 + random() * .75, 1]);
    }
    [6, 7].forEach((k, i) => { if (this.files.models["t" + k]) this.many(this.scene, this.cityGeometry(k), this.baked("t" + k), far[i], false); });
  }

  cityGeometry(k) { this.cityShapes ??= {}; return this.cityShapes[k] ??= this.geometry("t" + k); }

  // Buildings between the camera and the tower become transparent
  fade(camera, height, dt) {
    const from = camera.position, ray = new THREE.Ray(), hit = new THREE.Vector3();
    const goals = [[0, height * .85, 0], [-9, height * .5, 0], [9, height * .5, 0], [0, 2, 1]].map(p => new THREE.Vector3(...p));
    for (const b of this.blockers) {
      let blocks = b.box.containsPoint(from);
      for (const g of goals) {
        if (blocks) break;
        const length = from.distanceTo(g);
        ray.set(from, hit.copy(g).sub(from).divideScalar(length).clone());
        const p = ray.intersectBox(b.box, hit);
        blocks = !!p && p.distanceTo(from) < length;
      }
      b.alpha += ((blocks ? .1 : 1) - b.alpha) * Math.min(1, dt * 6);
      const m = b.mesh.material, clear = b.alpha < .985;
      if (m.transparent !== clear) { m.transparent = clear; m.depthWrite = !clear; m.needsUpdate = true; }
      m.opacity = clear ? b.alpha : 1;
      b.mesh.castShadow = !blocks;
    }
  }

  // ---------- street furniture ----------
  makeProps() {
    const pole = [], tree = [], signal = [];
    for (const x of [-52, -37, -15.6, 15.6, 37, 52]) { pole.push([x, 0, 8.5, Math.PI * 0]); pole.push([x + 1, 0, 36.2, Math.PI]); }
    for (const [x, z, s] of [[-14.2, 6.2, 1.25], [14.4, 6, 1.15], [-27, 7, 1.2], [28, 7, 1.3], [-46, 7, 1.2], [44, 7, 1.15], [-15.5, 38.4, 1.2], [15.8, 38.2, 1.3], [-37, 38, 1.1], [39, 38, 1.2]])
      tree.push([x, 0, z, x * 7, s, s * 1.05, s]);
    signal.push([-13.6, 0, 12.6, 0], [13.6, 0, 35.4, Math.PI], [-13.6, 0, 35.4, Math.PI], [13.6, 0, 12.6, 0]);
    const material = this.painted();
    this.many(this.scene, this.geometry("pole"), material, pole);
    this.many(this.scene, this.geometry("tree"), this.painted({ side: THREE.DoubleSide, roughness: .9, metalness: 0 }), tree);
    this.many(this.scene, this.geometry("signal"), material, signal);
    this.many(this.scene, this.geometry("lattice"), material, [[-104, 0, -150, .4, 1.15, 1.15, 1.15]], false);
    // cables from pole to pole
    const line = [], cable = (a, b, sag) => {
      let last = null;
      for (let i = 0; i <= 12; i++) {
        const t = i / 12, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t];
        if (last) line.push(...last, ...p);
        last = p;
      }
    };
    const xs = [-90, -52, -37, -15.6, 15.6, 37, 52, 90];
    for (const z of [8.5, 36.2]) for (let i = 0; i < xs.length - 1; i++) {
      if (i === 3) continue;            // nothing in front of the tower
      for (const [k, dz] of [[8.45, -.8], [8.4, .2], [8.45, .9], [7.5, 0], [6.9, .1]]) cable([xs[i], k, z + dz], [xs[i + 1], k, z + dz], .6 + k % 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(line, 3));
    this.scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#0b0b12" })));
  }

  // ---------- cars and the traffic light ----------
  makeCars() {
    const COLORS = ["#e6e9ea", "#14161b", "#1c2a3c", "#a5adb3", "#8e1420", "#e9ecee", "#2d4a3e", "#c9ced2"], random = seeded(8);
    this.cars = [];
    [[17.4, 1], [21.6, 1], [26.6, -1], [30.8, -1]].forEach(([z, way], lane) => {
      for (let i = 0; i < 7; i++) this.cars.push({ lane, z, way, x: -100 + i * 28 + random() * 8, v: 8, taxi: random() < .3, color: COLORS[Math.floor(random() * 8)] });
    });
    const of = taxi => this.cars.filter(c => c.taxi === taxi);
    this.carMeshes = [["car", of(false)], ["taxi", of(true)]].map(([name, list]) => {
      const mesh = this.many(this.scene, this.geometry(name), this.painted({ metalness: .35, roughness: .4, envMapIntensity: 1.2 }), list.map(() => [0, 0, 0]));
      list.forEach((c, i) => mesh.setColorAt(i, new THREE.Color(name === "taxi" ? "#e0a516" : c.color)));
      return [mesh, list];
    });
    this.phase = 0;     // 0-17 s: people walk. 19-38 s: cars drive
  }

  get walk() { return this.phase < 5; }     // people may start to cross

  moveCars(dt) {
    this.phase = (this.phase + dt) % 40;
    const red = this.phase < 19 || this.phase > 37, m = new THREE.Matrix4();
    for (const c of this.cars) {
      let free = 200;
      for (const o of this.cars) if (o !== c && o.lane === c.lane) { const gap = (((o.x - c.x) * c.way) % 230 + 230) % 230; free = Math.min(free, gap - 5.2); }
      const stop = -17.5 - c.x * c.way;                 // the line before the crossing
      if (red && stop > -.3) free = Math.min(free, stop);
      const want = Math.max(0, Math.min(10, free * 1.1));
      c.v += Math.max(-14 * dt, Math.min(3.4 * dt, want - c.v)); if (free < .05) c.v = 0;
      c.x += c.v * c.way * dt;
      if (c.x * c.way > 115) c.x -= 230 * c.way;
    }
    for (const [mesh, list] of this.carMeshes) {
      list.forEach((c, i) => { m.makeRotationY(c.way > 0 ? 0 : Math.PI); m.scale(new THREE.Vector3(1.3, 1.3, 1.3)); m.setPosition(c.x, .02, c.z); mesh.setMatrixAt(i, m); });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------- train ----------
  makeTrain() {
    const Z = -19, H = 9.2, track = [], leg = [], material = this.painted();
    for (let x = -174; x <= 174; x += 12) { track.push([x, H, Z]); if (x % 24 === 6 || x % 24 === -18) leg.push([x, H, Z]); }
    this.many(this.scene, this.geometry("track"), material, track);
    this.many(this.scene, this.geometry("leg"), material, leg);
    this.train = this.many(this.scene, this.geometry("coach"), this.painted({ metalness: .5, roughness: .32, envMapIntensity: 1.1 }), Array.from({ length: 6 }, () => [0, -50, 0]));
    this.trainTime = -7; this.trainWay = 1; this.trainPlace = { Z, H };
  }

  // Returns "station" or "train" at the moment when this sound should start
  moveTrain(dt) {
    const before = this.trainTime; this.trainTime += dt;
    const t = this.trainTime, { Z, H } = this.trainPlace, m = new THREE.Matrix4();
    const x = (t - 5.2) * 27 * this.trainWay;             // it passes the tower after 5.2 seconds, like its sound
    for (let i = 0; i < 6; i++) {
      m.makeRotationY(this.trainWay > 0 ? 0 : Math.PI);
      m.setPosition(x - (i - 2.5) * 16.3 * this.trainWay, t > -3 && t < 14 ? H + .12 : -50, Z);
      this.train.setMatrixAt(i, m);
    }
    this.train.instanceMatrix.needsUpdate = true;
    if (t > 26) { this.trainTime = -12; this.trainWay *= -1; }
    if (before < -9 && t >= -9) return "station";
    if (before < 0 && t >= 0) return "train";
    return null;
  }

  // ---------- holograms ----------
  makeHolograms() {
    this.holoLight = { value: 1 };
    const make = (geometry, inner, color, extra = "") => new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: this.clock, power: this.holoLight, a: { value: new THREE.Color(inner) }, b: { value: new THREE.Color(color) } },
      vertexShader: `uniform float time;varying vec3 n,v,w;void main(){vec3 p=position;${extra}vec4 q=modelViewMatrix*vec4(p,1.);n=normalMatrix*normal;v=-q.xyz;w=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*q;}`,
      fragmentShader: `uniform float time,power;uniform vec3 a,b;varying vec3 n,v,w;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),1.6);float line=.72+.28*sin(w.y*26.-time*5.);
        float flick=.9+.1*sin(time*23.)*sin(time*7.);gl_FragColor=vec4((a*.12+b*f)*line*flick*power,1.);}` }));
    const d = this.files.people[2], p = this.read(d.p), n = this.read(d.n), g = new THREE.BufferGeometry(), v = new Float32Array(d.count * 3), w = new Float32Array(d.count * 3), o = 16 * d.count * 3;
    for (let i = 0; i < d.count * 3; i++) { v[i] = p[o + i] / 65535 * 3.6 - 1.2; w[i] = n[o + i] / 127; }
    g.setAttribute("position", new THREE.BufferAttribute(v, 3)); g.setAttribute("normal", new THREE.BufferAttribute(w, 3)); g.setIndex(new THREE.BufferAttribute(this.read(d.i), 1));
    this.holoPerson = make(g, "#0a5a78", "#35d6ff"); this.holoPerson.scale.setScalar(6.4); this.holoPerson.position.set(21.5, 21.4, -4);
    this.scene.add(this.holoPerson);
    this.koi = [0, 1, 2].map(i => {
      const k = make(this.geometry("koi"), ["#1a3a9a", "#8a1a5a", "#0a6a78"][i], ["#4f8dff", "#ff5aa8", "#4ff0e0"][i], "p.z+=sin(p.x*1.1-time*3.2)*.3*max(0.,2.6-p.x)/4.;");
      k.scale.setScalar([1.15, 1, .85][i]); this.scene.add(k); return k;
    });
  }

  moveHolograms(t) {
    this.holoLight.value = .3 + 1.1 * this.now.night;
    this.holoPerson.rotation.y = Math.sin(t * .35) * .8;
    this.koi.forEach((k, i) => {
      const a = t * (.2 + i * .04) + i * 2.1, r = 7.5 + i * 1.6;
      k.position.set(-24 + Math.cos(a) * r, 17 + i * 3 + Math.sin(a * 1.7) * 1.1, -4 - Math.sin(a) * r * .8);
      k.rotation.set(0, a + Math.PI / 2, Math.cos(a * 1.7) * .15);
    });
  }

  // ---------- rain ----------
  makeRain() {
    const n = 3500, a = new Float32Array(n * 6), k = new Float32Array(n * 2), random = seeded(3);
    for (let i = 0; i < n; i++) {
      const x = random() * 120 - 60, y = random() * 60, z = random() * 120 - 60;
      a.set([x, y, z, x + .02, y + .85, z], i * 6); k.set([0, 1], i * 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3)); g.setAttribute("end", new THREE.BufferAttribute(k, 1));
    this.rainPower = { value: 0 };
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: this.clock, power: this.rainPower, eye: { value: new THREE.Vector3() } },
      vertexShader: "uniform float time;uniform vec3 eye;varying float f;void main(){vec3 p=position;float top=mod(p.y-time*34.-eye.y*0.,60.);p.y=top;p.xz+=floor((eye.xz-p.xz)/120.+.5)*120.;vec4 q=viewMatrix*vec4(p,1.);f=smoothstep(2.,8.,-q.z)*smoothstep(75.,30.,-q.z);gl_Position=projectionMatrix*q;}",
      fragmentShader: "uniform float power;varying float f;void main(){gl_FragColor=vec4(vec3(.62,.7,1.)*.16*power*f,1.);}" }));
    // both ends of a drop must fall together
    this.rain.material.vertexShader = this.rain.material.vertexShader.replace("float top=mod(p.y-time*34.-eye.y*0.,60.);p.y=top;", "float low=p.y-end*.85;p.y=mod(low-time*34.,60.)+end*.85;").replace("uniform float time;", "attribute float end;uniform float time;");
    this.rain.frustumCulled = false; this.scene.add(this.rain);
  }

  moveRain(camera) {
    this.rainPower.value = Math.max(0, this.now.night - .46) / .16;
    this.rain.visible = this.rainPower.value > .02;
    this.rain.material.uniforms.eye.value.copy(camera.position);
  }
}

function seeded(n) { return () => { n = (n * 16807 + 11) % 2147483647; return n / 2147483647; }; }
