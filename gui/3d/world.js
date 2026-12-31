// The 3D city around the tower. The light of every surface was calculated in Blender, once for the
// night (neon) and once for the day (sky). The sun and its shadows are added live.
const FLOOR = 1.9, CELL = 2.1, END_W = 4.2, DEPTH = 5.4;

// The four times of the day belong to the four traffic patterns
const TIMES = {
  morning: { sun: [.75, .34, .55], sunColor: "#ffc9a0", sunPower: 5.0, sky: "#c3c8ff", ground: "#c0a0b4", ambient: 2.5, night: .2,
             top: "#5b7fe0", middle: "#b7b4f0", horizon: "#ffcfc4", fog: "#c9b8dc", haze: .0024, wet: .3, clouds: .6, bloom: .16, exposure: 1.12 },
  lunch:   { sun: [.35, .9, .5], sunColor: "#fff6e6", sunPower: 5.6, sky: "#d3e6ff", ground: "#a8a8a4", ambient: 3.0, night: .13,
             top: "#1f6fe0", middle: "#66a6f0", horizon: "#cfe6fa", fog: "#b4d0ea", haze: .0017, wet: .12, clouds: .8, bloom: .1, exposure: 1.12 },
  evening: { sun: [-.62, .17, -.5], sunColor: "#ff7a5a", sunPower: 4.2, sky: "#a08aff", ground: "#8a4f8c", ambient: 1.35, night: .48,
             top: "#3a35b0", middle: "#a052d0", horizon: "#ff8fa0", fog: "#8a5ac0", haze: .0032, wet: .55, clouds: .8, bloom: .3, exposure: 1.02 },
  even:    { sun: [-.4, .7, .5], sunColor: "#7d92ff", sunPower: .4, sky: "#4a55b0", ground: "#33205c", ambient: .8, night: .62,
             top: "#0a0b30", middle: "#2a2178", horizon: "#7a3fae", fog: "#2c2468", haze: .0042, wet: .85, clouds: .4, bloom: .34, exposure: 1.03 },
  // a tornado, the clouds before a tsunami, and the ash of a volcano
  storm:   { sun: [.3, .5, .4], sunColor: "#c8d4b0", sunPower: 1.1, sky: "#9aa890", ground: "#4a4c44", ambient: 1.5, night: .36,
             top: "#1c2420", middle: "#3f4a40", horizon: "#8a9478", fog: "#6a7264", haze: .0042, wet: .7, clouds: 1, bloom: .22, exposure: .98 },
  sea:     { sun: [.5, .4, .3], sunColor: "#d8e4ec", sunPower: 1.8, sky: "#a4b4c4", ground: "#4c5660", ambient: 1.7, night: .3,
             top: "#1f2c3c", middle: "#4a5c70", horizon: "#a8b8c0", fog: "#74848e", haze: .0034, wet: .8, clouds: 1, bloom: .2, exposure: 1 },
  ash:     { sun: [-.5, .3, -.6], sunColor: "#ff7a3a", sunPower: 1.7, sky: "#b89a8a", ground: "#4a3a34", ambient: 1.35, night: .42,
             top: "#17110f", middle: "#4a2a1e", horizon: "#c8542a", fog: "#5e4a42", haze: .0036, wet: .15, clouds: 1, bloom: .32, exposure: 1 },
  meteor:  { sun: [-.4, .5, .5], sunColor: "#ffb27a", sunPower: 1.5, sky: "#a9a0d8", ground: "#4a3448", ambient: 1.3, night: .5,
             top: "#0d0a26", middle: "#3b1f4e", horizon: "#e0683a", fog: "#4e3850", haze: .0032, wet: .35, clouds: .5, bloom: .34, exposure: 1 },
  // the red sky of the earthquake
  alarm:   { sun: [-.5, .2, -.6], sunColor: "#ff6a40", sunPower: 2.6, sky: "#f0a596", ground: "#5a3230", ambient: 1.45, night: .42,
             top: "#22060f", middle: "#7a1219", horizon: "#f0562a", fog: "#6e3434", haze: .0036, wet: .4, clouds: 1, bloom: .3, exposure: 1 },
};

// In an earthquake every building of the city leans a little. Our tower moves by itself, see app3d.js
const LEAN = `uniform float lean;float leaning(vec3 w){float ours=step(abs(w.x),15.8)*step(-12.,w.z)*step(w.z,3.);return lean*w.y*(1.-ours);}`;

class World {
  constructor(renderer, scene, files, bin, folder) {
    Object.assign(this, { renderer, scene, files, bin, folder });
    this.night = { value: 1 };              // how strong the lamps are now
    this.clock = { value: 0 }; this.haze = { value: .005 };
    this.lean = { value: 0 }; this.lava = { value: 0 }; this.dark = { value: 0 }; this.moodPower = this.moodGoal = this.storm = 0; this.fallen = []; this.alarm = null;     // alarm: "earthquake", "fire" or null
    this.now = null; this.goal = null;      // the time of day, and where it is going
    this.textures = new Map(); this.waitFor = [];
    this.blockers = [];                     // buildings that can hide the tower
    this.tower = new THREE.Group(); scene.add(this.tower);
    this.makeSky(); this.makeLights(); this.makeGround(); this.makeCity(); this.makeProps(); this.makeCars();
    this.boxes = this.buildings.map(b => new THREE.Box3(new THREE.Vector3(b.x - b.w / 2, 0, b.z - b.d / 2), new THREE.Vector3(b.x + b.w / 2, b.h, b.z + b.d / 2)));
    this.makeTrain(); this.makeRails(); this.makeScreens(); this.makeNeon(); this.makeLandmarks(); this.makeTraffic(); this.makeHolograms(); this.makeRain();
  }

  // ---------- loading ----------
  read([offset, count, type]) {
    const T = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array }[type];
    return new T(this.bin, offset, count);
  }

  texture(name, wrap) {
    if (this.textures.has(name)) return this.textures.get(name);
    const t = this.picture(`${this.folder}/tex/${name}.webp`); t.anisotropy = 8;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    this.textures.set(name, t);
    return t;
  }

  picture(address) {
    let done; this.waitFor.push(new Promise((ok, no) => { done = [ok, no]; }));
    const t = new THREE.TextureLoader().load(address, done[0], undefined, () => done[1](Error(address)));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // 24 pictures of walls in one file. The graphics card gets them as 24 layers, so every one can repeat
  wallTexture(name) {
    const W = 512, H = 1024, n = 24, data = new Uint8Array(W * H * 4 * n), t = new THREE.DataArrayTexture(data, W, H, n), image = new Image();
    Object.assign(t, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 });
    this.waitFor.push(new Promise((ok, no) => {
      image.onerror = () => no(Error(name)); image.onload = () => {
        const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d", { willReadFrequently: true }); g.translate(0, H); g.scale(1, -1);
        for (let i = 0; i < n; i++) { g.drawImage(image, (i % 6) * W, Math.floor(i / 6) * H, W, H, 0, 0, W, H); data.set(g.getImageData(0, 0, W, H).data, i * W * H * 4); }
        t.needsUpdate = true; ok();
      }; image.src = `${this.folder}/tex/${name}.webp`;
    }));
    return t;
  }

  geometry(name, mirror) {
    const d = this.files.models[name], g = new THREE.BufferGeometry();
    let v = d.q ? Float32Array.from(this.read(d.q), (x, i) => d.lo[i % 3] + x / 65535 * d.size[i % 3]) : this.read(d.v), n = Float32Array.from(this.read(d.n), x => x / 127);
    if (mirror) { v = v.slice(); for (let i = 0; i < v.length; i += 3) { v[i] = -v[i]; n[i] = -n[i]; } }
    g.setAttribute("position", new THREE.BufferAttribute(v, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
    if (d.uv) g.setAttribute("uv", new THREE.BufferAttribute(this.read(d.uv), 2, !!d.q));
    if (d.quads) { const index = new Uint32Array(d.quads * 6); for (let i = 0; i < d.quads; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); g.setIndex(new THREE.BufferAttribute(index, 1)); }
    if (d.c) g.setAttribute("paint", new THREE.BufferAttribute(this.read(d.c), 4, true));
    if (d.i) {
      const index = this.read(d.i).slice();
      if (mirror) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
      g.setIndex(new THREE.BufferAttribute(index, 1));
    }
    if (name === "car" || name === "taxi") {          // round wheels
      const add = shape([-.95, .97].flatMap(x => [-1, 1].flatMap(s => [{ wheel: [x, s * .6, .29, .24], color: "#0b0b0d" }, { wheel: [x, s * .715, .29, .03, .6], color: "#b4bac2" }, { wheel: [x, s * .725, .29, .03, .22], color: "#3a3e45" }])));
      for (const k of ["position", "normal", "paint"]) { const A = g.attributes[k], B = add.attributes[k], all = new A.array.constructor(A.array.length + B.array.length); all.set(A.array); all.set(B.array, A.array.length); g.setAttribute(k, new THREE.BufferAttribute(all, A.itemSize, A.normalized)); }
    }
    return g;
  }

  // A surface with calculated light: one picture for the day and one for the lamps
  baked(name, options = {}) {
    const m = new THREE.MeshLambertMaterial({ map: this.texture(name + "_d"), emissiveMap: this.texture(name + "_n"), emissive: "#ffffff", ...options });
    const power = m.userData.power = { value: 1 }, built = m.userData.built = { value: 1e4 }, jag = m.userData.jag = { value: 0 };       // nothing above this height is drawn
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { night: this.night, lean: this.lean, built, power, jag });
      s.vertexShader = "varying float high;varying vec3 vSpot;" + LEAN + "\n" + s.vertexShader.replace("#include <project_vertex>", `
        vec4 place=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          place=instanceMatrix*place;
        #endif
        place=modelMatrix*place;high=place.y;vSpot=place.xyz;place.x+=leaning(place.xyz);
        vec4 mvPosition=viewMatrix*place;gl_Position=projectionMatrix*mvPosition;`);
      s.fragmentShader = "uniform float night,built,power,jag;varying float high;varying vec3 vSpot;\n" + s.fragmentShader.replace("void main() {", BROKEN + "void main() {\nfloat stands=jag>.5?teeth(vSpot,built):9.;if(high>built||stands<0.)discard;").replace("#include <emissivemap_fragment>", `
        vec3 lamp=texture2D(emissiveMap,vEmissiveMapUv).rgb;float top=max(lamp.r,max(lamp.g,lamp.b));
        lamp*=1.+1.6*top*top*top*top;                      // the brightest parts really shine
        #ifdef USE_COLOR
          lamp*=vColor*vColor;
        #endif
        totalEmissiveRadiance=lamp*night*(.06+.94*power)+vec3(.3,.9,1.)*2.5*smoothstep(.45,0.,built-high)*step(built,900.)*(1.-jag);if(jag>.5){float k=smoothstep(8.,0.,stands);totalEmissiveRadiance*=.12;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.155,.14)*(.6+.8*bn(vSpot.xz*3.+high*2.)),max(k*.9,.35*bn(vSpot.xy*.4+vSpot.z)));}`);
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
      sun: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, clouds: { value: 0 }, haze: { value: new THREE.Color() }, night: this.night, time: this.clock };
    const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyUniforms,
      vertexShader: "varying vec3 d;void main(){d=normalize(position);vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}",
      fragmentShader: `varying vec3 d;uniform vec3 top,middle,horizon,sun,sunColor,haze;uniform float clouds,night,time;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
        void main(){vec3 v=normalize(d);float y=clamp(v.y,0.,1.);
          vec3 c=mix(horizon,middle,smoothstep(0.,.22,y));c=mix(haze,c,smoothstep(-.015,.075,v.y));c=mix(c,top,smoothstep(.15,.75,y));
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

  // The light at every hour. "mood" is the sky of a disaster, such as "alarm" or "storm"
  setMood(name) { if (name) this.mood = name; this.moodGoal = name ? 1 : 0; }
  moveTime(dt, hour) {
    const color = x => (this.colors ??= new Map()).get(x) ?? this.colors.set(x, new THREE.Color(x)).get(x), HOURS = [[0, "even"], [4.8, "even"], [6.2, "morning"], [9, "morning"], [11, "lunch"], [15.5, "lunch"], [17.6, "evening"], [18.9, "evening"], [20.3, "even"], [24, "even"]];
    let i = 0; while (HOURS[i + 1][0] < hour) i++; const k = Math.min(1, (hour - HOURS[i][0]) / (HOURS[i + 1][0] - HOURS[i][0])), A = TIMES[HOURS[i][1]], B = TIMES[HOURS[i + 1][1]], C = TIMES[this.mood ?? "alarm"];
    this.moodPower = this.now ? this.moodPower + Math.max(-dt * .4, Math.min(dt * .7, this.moodGoal - this.moodPower)) : 0; const m = this.moodPower;
    // after a jump to another hour, the light needs a moment to change
    this.hour = this.now ? hour : hour; const goal = {}, speed = this.now ? Math.min(1, dt * 2.6) : 1; this.now ??= {};
    for (const n in A) {
      if (typeof A[n] === "number") { goal[n] = (A[n] + (B[n] - A[n]) * k) * (1 - m) + C[n] * m; this.now[n] = this.now[n] === undefined ? goal[n] : this.now[n] + (goal[n] - this.now[n]) * speed; }
      else { const g = n === "sun" ? new THREE.Vector3(...A.sun).lerp(new THREE.Vector3(...B.sun), k).lerp(new THREE.Vector3(...C.sun), m).normalize() : color(A[n]).clone().lerp(color(B[n]), k).lerp(color(C[n]), m); this.now[n] ? this.now[n].lerp(g, speed) : this.now[n] = g; }
    }
    this.applyTime();
  }

  applyTime() {
    const n = this.now, u = this.skyUniforms;
    this.night.value = n.night;
    u.top.value.copy(n.top); u.middle.value.copy(n.middle); u.horizon.value.copy(n.horizon); u.sun.value.copy(n.sun).normalize();
    u.sunColor.value.copy(n.sunColor); u.clouds.value = n.clouds;
    this.sun.color.copy(n.sunColor); this.sun.intensity = n.sunPower;
    this.sun.position.copy(n.sun).normalize().multiplyScalar(130); this.sun.target.position.set(0, 8, 8); this.sun.position.add(this.sun.target.position);
    this.hemi.color.copy(n.sky); this.hemi.groundColor.copy(n.ground); this.hemi.intensity = n.ambient;
    this.scene.fog.color.copy(n.fog).lerp(n.horizon, .35); u.haze.value.copy(this.scene.fog.color); this.scene.fog.density = n.haze; this.haze.value = n.haze;
    this.renderer.toneMappingExposure = n.exposure;
    this.wet.value = n.wet;
    const seen = n.middle.r + n.middle.g * 2 + n.horizon.b * 3 + n.sunPower * .1, now = performance.now();
    if (!this.environment || (Math.abs(seen - this.seen) > .05 && now - this.seenAt > 900)) {        // the reflections in the glass
      this.seen = seen; this.seenAt = now;
      const old = this.environment;
      this.environment = this.pmrem.fromScene(this.skyScene, 0, 1, 1000);
      this.scene.environment = this.environment.texture; this.scene.environmentIntensity = .7;
      if (old) old.dispose();
    }
  }

  // ---------- ground: wet street that reflects the city ----------
  makeGround() {
    this.wet = { value: .5 }; this.ash = { value: 0 };
    this.mirror = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 0 });
    this.mirrorCamera = new THREE.PerspectiveCamera(); this.mirrorMatrix = { value: new THREE.Matrix4() };
    // holes in the street: x, z, and the half sides of a rectangle, or the radius of a crater and -1
    this.holes = { value: Array.from({ length: HOLES }, (_, i) => { const e = ENTRANCES[i]; return e ? new THREE.Vector4(e[0] + e[2] * .12, e[1], 2.72, 1.36) : new THREE.Vector4(0, 0, 0, -1); }) };
    const material = new THREE.MeshLambertMaterial();
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, { mirror: { value: this.mirror.texture }, mirrorMatrix: this.mirrorMatrix, wet: this.wet, night: this.night, time: this.clock,
        street: { value: this.texture("street") }, ash: this.ash, holes: this.holes });
      s.vertexShader = "uniform mat4 mirrorMatrix;varying vec4 vMirror;varying vec3 vWorld;\n" + s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nvec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;vMirror=mirrorMatrix*w;");
      s.fragmentShader = `uniform sampler2D mirror,street;uniform vec4 holes[${HOLES}];uniform float wet,night,time,ash;varying vec4 vMirror;varying vec3 vWorld;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float tileLine(vec2 p,float size){vec2 f=abs(fract(p/size)-.5)*size,w=fwidth(p)*.8+.012;return max(smoothstep(size*.5-w.x*2.,size*.5,f.x)*step(w.x,.5),smoothstep(size*.5-w.y*2.,size*.5,f.y)*step(w.y,.5));}
        // the colour of the streets: asphalt, white lines, crossings and pavement
        vec3 ways(vec2 p){float a=1e3,b=1e3,sa=6.,sb=6.;${STREETS.map(([m, h]) => `if(abs(p.y-(${m.toFixed(2)}))-${h.toFixed(2)}<b-sb){b=abs(p.y-(${m.toFixed(2)}));sb=${h.toFixed(2)};}`).join("")}${AVENUES.map(([m, h]) => `if(abs(p.x-(${m.toFixed(1)}))-${h.toFixed(1)}<a-sa){a=abs(p.x-(${m.toFixed(1)}));sa=${h.toFixed(1)};}`).join("")}
          if(abs(p.x)>325.){float q=abs(mod(abs(p.x)+25.,70.)-35.);if(q-6.<a-sa){a=q;sa=6.;}}if(p.y>241.||p.y<-300.){float q=abs(mod(abs(p.y)-(p.y>0.?86.:83.)+31.,62.)-31.);if(q-6.<b-sb){b=q;sb=6.;}}
          float mid=p.y>30.?${MIDDLE.toFixed(1)}:p.y<-86.?6.:0.;if(mid>0.&&abs(p.x)-mid<a-sa){a=abs(p.x);sa=mid;}
          float da=a-sa,db=b-sb;vec3 tar=vec3(.024,.027,.034)*(.85+.3*n(p*2.)),stone=vec3(.115,.12,.128)*(.9+.2*n(p*.7));stone*=1.-.35*tileLine(p,1.2);vec3 c=stone;float road=max(step(da,0.),step(db,0.));
          c=mix(c,tar,road);float w=fwidth(p.x)+fwidth(p.y)+.02;
          if(db<0.&&da>4.5){c=mix(c,vec3(.55),smoothstep(.09+w,.09,b)*step(.5,fract(p.x/6.)));c=mix(c,vec3(.5),smoothstep(.07+w,.07,abs(db+.35)));}
          if(da<0.&&db>4.5){c=mix(c,vec3(.55),smoothstep(.09+w,.09,a)*step(.5,fract(p.y/6.)));c=mix(c,vec3(.5),smoothstep(.07+w,.07,abs(da+.35)));}
          if(db<-.5&&da>.8&&da<3.8)c=mix(c,vec3(.6),step(.5,fract(p.y/1.1)));if(da<-.5&&db>.8&&db<3.8)c=mix(c,vec3(.6),step(.5,fract(p.x/1.1)));
          float curb=min(abs(da),abs(db));if(road<.5)c=mix(c,vec3(.3),smoothstep(.16+w,.16,min(da>0.?da:9.,db>0.?db:9.)));return c;}
        ` + s.fragmentShader
        .replace("#include <map_fragment>", `#include <map_fragment>
          for(int i=0;i<${HOLES};i++){vec4 q=holes[i];vec2 e=abs(vWorld.xz-q.xy);if(q.w>0.?(e.x<q.z&&e.y<q.w):dot(e,e)<q.z*q.z)discard;}
          vec2 near=vec2(vWorld.x/120.+.5,(110.-vWorld.z)/120.);
          float inside=step(0.,near.x)*step(near.x,1.)*step(0.,near.y)*step(near.y,1.)*step(vWorld.z,77.)*step(-9.,vWorld.z);diffuseColor.rgb=ways(vWorld.xz);
          diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(street,near).rgb*1.15,inside);
          diffuseColor.rgb*=mix(vec3(1.75,1.68,1.58),vec3(1.),smoothstep(.1,.42,night));
          diffuseColor.rgb*=.82+.3*n(vWorld.xz*.35)*n(vWorld.xz*1.7+3.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.265,.26)*(.8+.3*n(vWorld.xz*1.3)),ash*(.65+.3*n(vWorld.xz*.3)));float pool=smoothstep(.42,.62,n(vWorld.xz*.16)*.65+n(vWorld.xz*.5+9.)*.35);`)
        .replace("#include <emissivemap_fragment>", `
          vec3 look=normalize(cameraPosition-vWorld);float fresnel=.12+.88*pow(max(0.,1.-max(look.y,0.)),4.);
          float away=length(cameraPosition-vWorld);vec2 ripple=(vec2(n(vWorld.xz*6.+time*.5),n(vWorld.xz*6.+40.-time*.4))-.5)*(.003+.016*(1.-pool))*min(1.,14./away+.25);
          vec2 uv=clamp(vMirror.xy/max(vMirror.w,1e-4)+ripple,vec2(.001),vec2(.999));float blur=(1.-pool)*.02+.0015;vec3 r=vec3(0.);
          for(int i=0;i<7;i++){float k=float(i)-3.;r+=clamp(texture2D(mirror,uv+vec2(ripple.y*k*.6,k*blur)).rgb,vec3(0.),vec3(12.));}r/=7.;
          float amount=wet*mix(.35,1.,pool)*mix(fresnel,1.,.3);
          diffuseColor.rgb*=1.-.55*wet*(.4+.6*pool);
          totalEmissiveRadiance+=r*amount;
          // light of the shops and the street lamps on the ground
          float shops=exp(-abs(vWorld.z-3.)/5.)*smoothstep(12.,15.,abs(vWorld.x))+exp(-abs(vWorld.z-41.)/5.)*smoothstep(12.,15.,abs(vWorld.x));
          shops+=.55*max(exp(-abs(abs(vWorld.z-86.)-9.)/3.),max(exp(-abs(abs(vWorld.z+83.)-9.)/3.),max(exp(-abs(abs(abs(vWorld.x)-80.)-9.)/3.),exp(-abs(abs(vWorld.x)-14.)/3.)*step(42.,vWorld.z))))*smoothstep(260.,120.,length(vWorld.xz));
          vec2 q=vec2(abs(mod(vWorld.x+7.,30.)-15.),min(abs(vWorld.z-8.5),abs(vWorld.z-36.)));float lamps=exp(-dot(q,q)/26.);
          float hall=exp(-dot(vec2(vWorld.x*.13,vWorld.z-1.5),vec2(vWorld.x*.13,vWorld.z-1.5))/14.);
          totalEmissiveRadiance+=diffuseColor.rgb*night*(vec3(1.,.72,.5)*shops*2.4+vec3(1.,.9,.74)*lamps*3.+vec3(1.,.78,.55)*hall*2.);
          totalEmissiveRadiance+=diffuseColor.rgb*night*.5*mix(vec3(.25,.4,1.),vec3(1.,.3,.6),smoothstep(-40.,40.,vWorld.x));`).replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(470.,745.,length(vWorld.xz)));");
    };
    const geometry = new THREE.PlaneGeometry(2400, 2400); geometry.rotateX(-Math.PI / 2);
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
    const hidden = [this.ground, this.rain, this.flood, ...(this.notInMirror || [])].filter(o => o && o.visible);
    hidden.forEach(o => { o.visible = false; });
    const old = this.renderer.getRenderTarget(), auto = this.renderer.shadowMap.needsUpdate, tone = this.renderer.toneMapping;
    this.renderer.shadowMap.needsUpdate = false; this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.mirror); this.renderer.clear(); this.renderer.render(this.scene, m);
    this.renderer.setRenderTarget(old); this.renderer.shadowMap.needsUpdate = auto; this.renderer.toneMapping = tone;
    hidden.forEach(o => { o.visible = true; });
  }

  get mirrorReady() { return this.mirror.width > 16; }
  clearMirror() {
    const old = this.renderer.getRenderTarget(), color = this.renderer.getClearColor(new THREE.Color());
    this.renderer.setRenderTarget(this.mirror); this.renderer.setClearColor(this.now.horizon); this.renderer.clear();
    this.renderer.setRenderTarget(old); this.renderer.setClearColor(color);
    return true;
  }

  // ---------- the other buildings (see city.js) ----------
  makeCity() {
    const V4 = () => Array.from({ length: FALLS }, () => new THREE.Vector4(-9, 0, 0, 0));
    this.wallUniforms = { wallDay: { value: this.wallTexture("walls_d") }, wallNight: { value: this.wallTexture("walls_n") }, dark: this.dark, broken: { value: 0 }, ash: this.ash, fallWhat: { value: V4() }, fallWhere: { value: V4() }, ghosts: { value: Array.from({ length: 8 }, () => new THREE.Vector2(-9, 1)) } };
    this.buildings = [];         // everything that can fall: { baked: number of the blocker } or { id }
    const taken = [[-16, 16, -16, 3], [LATTICE[0] - 11, LATTICE[0] + 11, LATTICE[1] - 11, LATTICE[1] + 11]], random = seeded(77);
    this.places = SPECIAL.filter(p => this.files.models["t" + p[0]]);
    this.places.forEach(([k, x, z, turn], i) => {
      const [w, d, h] = this.files.models["t" + k].dim, mesh = new THREE.Mesh(this.geometry("t" + k), this.baked("t" + k));
      mesh.position.set(x, 0, z); mesh.rotation.y = [0, Math.PI / 2, Math.PI, -Math.PI / 2][turn]; mesh.castShadow = mesh.receiveShadow = true;
      mesh.updateMatrixWorld(); mesh.matrixAutoUpdate = false; this.scene.add(mesh);
      const box = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d), new THREE.Vector3(w / 2, h + 3, 2)).applyMatrix4(mesh.matrixWorld), floor = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d), new THREE.Vector3(w / 2, h, 0)).applyMatrix4(mesh.matrixWorld);
      this.blockers.push({ mesh, box, alpha: 1 }); taken.push([floor.min.x, floor.max.x, floor.min.z, floor.max.z]);
      this.buildings.push({ baked: i, type: k, x: (floor.min.x + floor.max.x) / 2, z: (floor.min.z + floor.max.z) / 2, w: floor.max.x - floor.min.x, d: floor.max.z - floor.min.z, h, base: mesh.matrixWorld.clone() });
    });
    // all the free places get their own building. Skyscrapers stand together in some parts of the city
    this.citySigns = []; const parts = new Map(), CENTERS = [[-115, -120, 1], [120, -110, 1], [70, 180, .9], [-110, 170, .9], [-190, 10, .8], [200, 40, .9], [20, -200, 1], [-20, 110, .7]];
    makeLots(random, taken).forEach((lot, i) => {
      const id = i + 1, x = (lot.box[0] + lot.box[1]) / 2, z = (lot.box[2] + lot.box[3]) / 2, r = Math.hypot(x, z);
      const heart = Math.max(...CENTERS.map(([a, b, k]) => k * Math.exp(-Math.pow(Math.hypot(x - a, z - b) / 62, 2)))), sky = random() < .12 + heart * .62;
      let h = sky ? 56 + random() * 62 + heart * 74 * random() : 13 + Math.pow(random(), 1.6) * 38; h = Math.min(h, highest(x, z) * (.6 + .4 * random()), Math.min(lot.w, lot.d) * 11);
      const near = r < 150, key = Math.floor((x + 400) / 110) + "," + Math.floor((z + 400) / 110); if (!parts.has(key)) parts.set(key, new Builder());
      const made = makeBuilding(parts.get(key), lot, id, h, random, near ? (...a) => this.citySigns.push(a) : null); if (r < 175) this.buildings.push(made);
    });
    const material = wallMaterial(this), shadow = wallShadow(this);
    this.cityParts = [...parts.values()].map(b => { const m = new THREE.Mesh(b.geometry(), material); m.customDepthMaterial = shadow; m.castShadow = m.receiveShadow = true; m.geometry.computeBoundingSphere(); m.geometry.boundingSphere.radius += 30; this.scene.add(m); return m; });
    this.made = this.buildings.filter(b => b.id);
  }

  // Free places on the roofs around our street, where people can stand: { b, x, y, z }
  roofs() {
    if (this.freeRoofs) return this.freeRoofs; const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), parts = [...this.cityParts, ...this.blockers.map(b => b.mesh)], list = [];
    const high = (x, z) => { ray.set(new THREE.Vector3(x, 100, z), down); return ray.intersectObjects(parts, false)[0]?.point.y ?? 0; };
    for (const b of this.buildings) {
      if (b.h < 13 || b.h > 62 || Math.abs(b.x) > 74 || Math.abs(b.x) < 18 || !(b.z < 2 && b.z > -20 || b.z > 38 && b.z < 62)) continue; const side = b.z > 30 ? -1 : 1;
      for (const k of [.32, .1, -.12]) { const z = b.z + side * b.d * k, x = b.x; if (Math.hypot(x + 36, z + 6) < 11 || Math.hypot(x - 42.5, z + 4) < 7) continue; const y = [-2, 0, 2].map(o => high(x + o, z)); if (Math.max(...y) - Math.min(...y) < .4 && y[1] > 10) { list.push({ b, x, y: y[1], z }); break; } }
    }
    return this.freeRoofs = list;
  }

  // ---------- the warning on the screens in an emergency ----------
  makeWarning() {
    const make = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    this.warning = { warn: { value: 0 }, warnArea: { value: 1e4 }, warnWide: { value: make(1024, 640) }, warnTall: { value: make(640, 1024) } };
  }
  writeWarning(kind) {
    const [big, name, line] = { fire: ["火災", "FIRE", "USE THE STAIRS"], earthquake: ["地震", "EARTHQUAKE", "STAY CALM"], tornado: ["竜巻", "TORNADO", "GO INSIDE"], tsunami: ["津波", "TSUNAMI", "GO UP"], volcano: ["噴火", "ERUPTION", "GO INSIDE"], meteors: ["隕石", "METEORS", "GO UNDERGROUND"], monster: ["怪獣", "MONSTER", "STAY INSIDE"] }[kind];
    for (const t of [this.warning.warnWide.value, this.warning.warnTall.value]) {
      const { width: w, height: h } = t.image, g = t.image.getContext("2d"), wide = w > h;
      g.fillStyle = "#a80d12"; g.fillRect(0, 0, w, h); g.fillStyle = "#ffcf1f";
      for (const y of [0, h - 56]) for (let x = -60; x < w; x += 96) { g.beginPath(); g.moveTo(x, y + 56); g.lineTo(x + 48, y + 56); g.lineTo(x + 96, y); g.lineTo(x + 48, y); g.fill(); }
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
      const write = (text, y, size) => { g.font = `800 ${size}px "Hiragino Sans","Yu Gothic","Noto Sans CJK JP","Avenir Next",sans-serif`; g.fillText(text, w / 2, y, w * .9); };
      write(big, h * (wide ? .36 : .34), wide ? 250 : 270); write(name, h * (wide ? .67 : .6), wide ? 120 : 110); g.fillStyle = "#ffe48a"; write(line, h * (wide ? .81 : .71), wide ? 62 : 62);
      t.needsUpdate = true;
    }
  }

  // ---------- screens: all the ads of the city ----------
  adMaterial(name, columns, rows, kind) {
    this.adMaterials ??= {}; if (this.adMaterials[name]) return this.adMaterials[name];
    const map = this.picture(`${this.folder}/ads/${name}.webp`); map.anisotropy = 8;
    return this.adMaterials[name] = new THREE.ShaderMaterial({ fog: false, uniforms: { map: { value: map }, time: this.clock, night: this.night, lean: this.lean, dark: this.dark, ...this.warning, grid: { value: new THREE.Vector2(columns, rows) }, shape: { value: kind } , fogColor: { value: this.scene.fog.color }, haze: this.haze },
      vertexShader: `attribute vec4 ad;varying vec2 u;varying vec4 a;varying vec3 w;${LEAN}
        void main(){u=uv;a=ad;vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);w=p.xyz;p.x+=leaning(w);gl_Position=projectionMatrix*viewMatrix*p;}`,
      // ad: first picture, speed, width / height of the screen, height in metres
      fragmentShader: `uniform sampler2D map,warnWide,warnTall;uniform float time,night,shape,haze,warn,warnArea,dark;uniform vec2 grid;uniform vec3 fogColor;varying vec2 u;varying vec4 a;varying vec3 w;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        vec3 ad(float n,vec2 p){n=mod(n,grid.x*grid.y);p=clamp(p,.004,.996);vec2 c=vec2(mod(n,grid.x),grid.y-1.-floor(n/grid.x));return texture2D(map,(c+p)/grid).rgb;}
        vec2 cover(vec2 p){float s=pow(a.z/shape,.4);return s>1.?vec2(p.x,(p.y-.5)/s+.5):vec2((p.x-.5)*s+.5,p.y);}
        void main(){
          float t=time*a.y+a.x*7.3,turn=floor(t),k=fract(t),n=a.x+turn*5.;
          vec2 p=u;float z=1.-.05*k-.02*sin(time*.9+a.x);p=(p-.5)*z+.5;                     // the picture slowly comes closer
          float burst=step(.965,h(vec2(floor(time*9.),a.x)));p.x+=burst*(h(vec2(floor(u.y*22.),floor(time*18.)))-.5)*.09;   // digital noise
          vec3 c=ad(n,cover(p));if(burst>.5){c.r=ad(n,cover(p+vec2(.012,0.))).r;c.b=ad(n,cover(p-vec2(.012,0.))).b;}
          float go=smoothstep(.93,1.,k);                                                     // the next ad arrives
          if(go>0.){float s=mod(a.x+turn,3.);vec2 q=floor(u*vec2(a.z*14.,14.));float m=s<1.?step(h(q+turn),go):s<2.?step(1.-go,fract(u.x*.999)):step(u.y+.12*sin(u.x*14.),go*1.3);
            vec3 d=ad(n+5.,cover((u-.5)*.99+.5));c=mix(c,d,m);if(s<1.)c+=.5*m*(1.-go);}
          float red=warn*step(abs(w.x),warnArea);                                          // an emergency: all the screens show a warning
          if(red>.01){vec3 s=a.z>1.?texture2D(warnWide,u).rgb:texture2D(warnTall,u).rgb;c=mix(c,s*(.95+.25*sin(time*5.)),red);}
          float shine=smoothstep(.06,0.,abs(fract(u.x*.5+u.y*.22-time*.09-a.x*.13)-.5)-.02);c+=shine*.07;
          float metres=a.w,px=fwidth(u.y*metres*9.);vec2 led=fract(u*vec2(a.z,1.)*metres*9.)-.5;                       // small lamps, seen from close
          float lamp=smoothstep(.62,.2,length(led));c*=mix(1.,.55+.75*lamp,clamp(1.-px*2.2,0.,1.));
          vec2 e=min(u,1.-u)*vec2(a.z,1.)*metres;float edge=smoothstep(0.,.14,min(e.x,e.y));
          c=c*c*.55+c*.62;c*=edge*(.62+night*1.25);c*=mix(1.,.05,step(h(floor(a.xw*20.+.5)),dark*1.1-.02)*step(15.8,max(abs(w.x),abs(w.z+3.)+8.)));
          float f=1.-exp(-haze*haze*dot(w-cameraPosition,w-cameraPosition));c=mix(c,fogColor,f*.75);
          gl_FragColor=vec4(clamp(c,0.,6.),1.);}` });
  }

  makeScreens() {
    this.makeWarning();
    const lists = { wide: [], tall: [], sign: [] }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), random = seeded(12);
    // x, y, z of the middle, angle, width, height
    const add = (base, x, y, z, turn, w, h, kind) => {
      m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, turn), new THREE.Vector3(w, h, 1));
      const list = lists[kind ?? (w > h * .98 ? "wide" : "tall")]; list.push([base ? base.clone().multiply(m) : m.clone(), w, h, base ? this.owner : -1]);
    };
    this.adScreen = (x, y, z, turn, w, h) => { if (!ENTRANCES.some(([a, b]) => Math.abs(a - x) < 6 && Math.abs(b - z) < 4.5)) add(null, x, y, z, turn, w, h); };        // free place in front of the underground
    this.blockers.forEach(({ mesh }, i) => {
      const k = this.places[i][0], base = mesh.matrixWorld.clone(), F = this.files.models["t" + k]; this.owner = i;
      for (const s of F.screens ?? []) {
        const { x: X, y: Y, W, D, u, z, w, h } = s;
        if (s.f === "f") add(base, X + u, z, -Y + .46, 0, w, h);
        if (s.f === "l") add(base, X - W / 2 - .46, z, -(Y + D / 2 - u), -Math.PI / 2, w, h);
        if (s.f === "r") add(base, X + W / 2 + .46, z, -(Y + D / 2 + u), Math.PI / 2, w, h);
        if (s.f === "sign") { add(base, X - .18, z, -Y, -Math.PI / 2, w, h, "sign"); add(base, X + .18, z, -Y, Math.PI / 2, w, h, "sign"); }
      }
      // new screens on the older buildings
      if (k === 3) { add(base, 0, 17.5, 1.05, 0, 11.4, 12.4); add(base, 8.2, 17, -6.5, Math.PI / 2, 9, 12); add(base, -8.2, 17, -6.5, -Math.PI / 2, 9, 12); }
      if (k === 9) { add(base, -1.2, 11.8, 1.05, 0, 6.2, 7); add(base, 5.4, 10, -6, Math.PI / 2, 8, 9); }
      if (k === 0) { add(base, 4.45, 13, -5.6, Math.PI / 2, 7.6, 12); add(base, 0, 27, -.9, 0, 8, 4.8); }
      if (k === 2) { add(base, 3.9, 12.5, -5, Math.PI / 2, 6.6, 10); add(base, -3.9, 12.5, -5, -Math.PI / 2, 6.6, 10); }
      if (k === 16) { add(base, -1, 19, .95, 0, 10.4, 6.5); add(base, 2.6, 9.4, .95, 0, 6.4, 4); add(base, 8.9, 21, -7.5, Math.PI / 2, 8, 12.8); }
      if (k === 17) { add(base, .8, 16.6, .95, 0, 11.8, 7.4); add(base, -4, 8.6, .95, 0, 5.8, 3.7); add(base, -9.9, 17, -8.2, -Math.PI / 2, 8, 12.4); add(base, 9.9, 17, -8.2, Math.PI / 2, 8, 12.4); }
      if (k === 5) add(base, 0, 28.6, -.6, 0, 12, 7);
    });
    // posters at the street
    for (const x of [-46, 46]) { add(null, x, 2.3, 12.3, 0, 1.7, 2.7); add(null, x, 2.3, 12.18, Math.PI, 1.7, 2.7); add(null, x, 2.3, 35.4, 0, 1.7, 2.7); add(null, x, 2.3, 35.28, Math.PI, 1.7, 2.7); }
    this.adPlace = lists; this.adRandom = random;
    for (const [x, y, z, turn, w, h, id, kind] of this.citySigns) { this.owner = "m" + id; add(new THREE.Matrix4(), x, y, z, turn, w, h, kind); }
    this.finishScreens = () => {
      for (const [kind, name, c, r, shape] of [["wide", "wide", 4, 4, 1.6], ["tall", "tall", 4, 4, .625], ["sign", "signs", 4, 4, 2 / 3]]) {
        const list = lists[kind], g = new THREE.PlaneGeometry(1, 1), info = new Float32Array(list.length * 4);
        list.forEach(([, w, h], i) => info.set([i * 7 % 16, kind === "sign" ? 0 : 1 / (7 + random() * 8), w / h, h], i * 4));
        g.setAttribute("ad", new THREE.InstancedBufferAttribute(info, 4));
        const mesh = new THREE.InstancedMesh(g, this.adMaterial(name, c, r, shape), list.length);
        list.forEach(([matrix], i) => mesh.setMatrixAt(i, matrix)); mesh.frustumCulled = false; this.scene.add(mesh);
        (this.adMeshes ??= {})[kind] = mesh;
      }
    };
  }

  // ---------- neon: lines of light that run down the towers ----------
  neonMaterial() {
    return this.neonLight ??= new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: this.clock, night: this.night, lean: this.lean, dark: this.dark, fogColor: { value: this.scene.fog.color }, haze: this.haze },
      vertexShader: LEAN + "attribute vec2 run;attribute vec3 tint;varying vec2 r;varying vec3 c,w;void main(){r=run;c=tint;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;p.x+=leaning(w);gl_Position=projectionMatrix*viewMatrix*p;}",
      fragmentShader: `uniform float time,night,haze,dark;uniform vec3 fogColor;varying vec2 r;varying vec3 c,w;void main(){float p=fract(r.x*.045+time*.22+r.y);float pulse=smoothstep(.86,1.,p)+.35*smoothstep(.5,1.,p);
        vec3 l=c*(.5+1.5*night+pulse*(1.3+2.4*night))*mix(1.,.04,step(fract(r.y*7.3+floor(w.x*.04)*.37),dark*.9-.01)*step(15.8,abs(w.x)));float f=1.-exp(-haze*haze*dot(w-cameraPosition,w-cameraPosition));gl_FragColor=vec4(mix(l,fogColor,f*.7),1.);}` });
  }

  // lines: lists of points [x, y, z], all in one flat face with the direction "side" along it
  neonGeometry(lines, width) {
    const v = [], run = [], tint = [], index = [];
    lines.forEach(({ points, color, side }, n) => {
      const c = new THREE.Color(color); let length = 0;
      points.forEach((p, i) => {
        const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
        const du = side ? b[2] - a[2] : b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(du, dy) || 1, nu = dy / L * width, ny = -du / L * width;
        if (i) length += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1], p[2] - points[i - 1][2]);
        for (const s of [-1, 1]) { v.push(p[0] + (side ? 0 : nu * s), p[1] + ny * s, p[2] + (side ? nu * s : 0)); run.push(length, (n * .137) % 1); tint.push(c.r, c.g, c.b); }
        if (i) { const k = v.length / 3 - 4; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      });
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("run", new THREE.Float32BufferAttribute(run, 2)); g.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 3)); g.setIndex(index);
    return g;
  }

  makeNeon() {
    const shapes = {}, COLORS = ["#25f0ff", "#ff3fa8"];
    this.blockers.forEach(({ mesh }, i) => {
      const k = this.places[i][0], F = this.files.models["t" + k]; if (!F.lines?.length) return;
      const [w, d] = F.dim;
      shapes[k] ??= this.neonGeometry(F.lines.map(l => ({ color: COLORS[l.c], side: l.f !== "f",
        points: l.p.map(([u, z]) => l.f === "f" ? [u, z, 1.35] : l.f === "l" ? [-w / 2 - .85, z, -d / 2 + u] : [w / 2 + .85, z, -d / 2 - u]) })), .085);
      const n = new THREE.Mesh(shapes[k], this.neonMaterial()); n.applyMatrix4(mesh.matrixWorld); this.scene.add(n);
      this.blockers[i].neon = n;
    });
  }

  // ---------- Mount Fuji, Tokyo Tower, bridges, the light gate, the airship ----------
  makeLandmarks() {
    // Fuji: far away, so it has its own simple light
    const R = 235, H = 118, rings = 44, parts = 128, v = [], index = [], noise = (a, r) => Math.sin(a * 9 + r * 5) * .5 + Math.sin(a * 23 - r * 9) * .3 + Math.sin(a * 41 + r * 17) * .2;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= parts; j++) {
      const r = i / rings, a = j / parts * Math.PI * 2, y = r < .075 ? .955 + .03 * Math.sin(a * 5) : Math.pow(1 - (r - .075) / .925, 1.9) * .97, rough = noise(j === parts ? 0 : a, r) * .03 * Math.sin(Math.min(1, r * 3) * Math.PI / 2) * (1 - r);
      v.push(Math.cos(a) * r * R, (y + rough) * H, Math.sin(a) * r * R);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < parts; j++) { const k = i * (parts + 1) + j; index.push(k, k + 1, k + parts + 1, k + 1, k + parts + 2, k + parts + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index); g.computeVertexNormals();
    const fuji = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { sun: this.skyUniforms.sun, sunColor: this.skyUniforms.sunColor, horizon: this.skyUniforms.horizon, middle: this.skyUniforms.middle, night: this.night, lava: this.lava, time: this.clock },
      vertexShader: "varying vec3 p,n;void main(){p=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `uniform vec3 sun,sunColor,horizon,middle;uniform float night,lava,time;varying vec3 p,n;
        void main(){float a=atan(p.z,p.x),y=p.y/118.;float line=.6+.055*sin(a*17.)+.04*sin(a*41.+1.)+.03*sin(a*7.);float snow=smoothstep(line-.02,line+.025,y);
        float l=.5+.5*max(0.,dot(normalize(n),normalize(sun)));vec3 rock=mix(middle*.35,vec3(.12,.16,.34),.55);vec3 c=mix(rock,vec3(.93,.95,1.)*mix(1.,.55,smoothstep(.3,.6,night)),snow)*l;c+=snow*sunColor*.28*max(0.,dot(normalize(n),normalize(sun)));
        c=mix(c,horizon,clamp(1.02-y*1.5,.2,.95)*.8);
        if(lava>.001){float w=a*7.+sin(y*19.)*.35+sin(y*43.+a*9.)*.16,s=abs(fract(w)-.5),id=floor(w),low=1.-lava*(.35+.45*fract(sin(id*91.7)*437.5));float flow=smoothstep(.13*(1.2-y)+.025,.0,s)*smoothstep(low-.03,low+.05,y);
          float hot=.7+.3*sin(y*90.+time*2.4+id);c=mix(c,vec3(.13,.09,.08),lava*.75*smoothstep(.35,.9,y));c+=vec3(1.,.2,.03)*flow*hot*2.6+vec3(1.,.5,.12)*pow(flow,4.)*2.;c+=vec3(1.,.28,.06)*smoothstep(.86,1.,y)*lava*1.5;}gl_FragColor=vec4(c,1.);}` }));
    fuji.position.set(-232, -14, -640); fuji.scale.setScalar(1.49); this.fuji = fuji; fuji.frustumCulled = false; this.scene.add(fuji);

    const painted = this.painted();
    this.lattice = this.many(this.scene, this.geometry("lattice"), this.painted({ emissive: "#ff5a2a", emissiveIntensity: .12 }), [[LATTICE[0], 0, LATTICE[1], .35, 1.12, 1.12, 1.12]], false);
    this.lattice.material.fog = true;

    // bridges between the towers
    const steel = new THREE.MeshStandardMaterial({ color: "#4a5270", metalness: .6, roughness: .4 }), lines = [];
    const parts3 = [], bridge = (x0, x1, y, z, arch) => {
      const n = 28, P = i => { const t = i / n; return [x0 + (x1 - x0) * t, y + arch * 4 * t * (1 - t)]; }, turn = new THREE.Quaternion(), axis = new THREE.Vector3(0, 0, 1);
      const part = (x, y, a, w, h, d) => parts3.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn.setFromAxisAngle(axis, a), new THREE.Vector3(w, h, d)));
      for (let i = 0; i < n; i++) {
        const [ax, ay] = P(i), [bx, by] = P(i + 1), L = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax);
        part((ax + bx) / 2, (ay + by) / 2, a, L + .1, .5, 4.6); part((ax + bx) / 2, (ay + by) / 2 + 3.2, a, L + .1, .3, 4.6); part(ax, ay + 1.6, 0, .16, 3.2, 4.4);
      }
      const row = dy => Array.from({ length: n + 1 }, (_, i) => { const [x, yy] = P(i); return [x, yy + dy, z + 2.36]; });
      lines.push({ points: row(-.1), color: "#25f0ff" }, { points: row(3.3), color: "#ff3fa8" });
    };
    const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, parts3.length);
    parts3.forEach((m, i) => beams.setMatrixAt(i, m)); beams.castShadow = true; beams.frustumCulled = false; this.scene.add(beams);

    // the gate of light over the road
    for (let i = 0; i < 9; i++) {
      const w = 10.2, h = 8.2, c = 2.6, z = 58 + i * 5, p = [[-w, 0], [-w, h - c], [-w + c, h], [w - c, h], [w, h - c], [w, 0]];
      lines.push({ points: p.map(([x, y]) => [x, y, z]), color: i % 2 ? "#ff3fa8" : "#ff7a2f" });
    }
    this.scene.add(new THREE.Mesh(this.neonGeometry(lines, .16), this.neonMaterial()));

    // rings of light above two towers
    this.rings = [[39.3, 118, 49, 13, "#e8f6ff"], [-53, 64, -7, 9, "#ff5fc0"]].map(([x, y, z, r, color]) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, .5, 8, 72), this.ringMaterial(color));
      m.position.set(x, y, z); m.rotation.x = Math.PI / 2; this.scene.add(m); return m;
    });

    // an airship with a screen on each side
    this.airship = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshStandardMaterial({ color: "#d8def0", metalness: .35, roughness: .35 })); body.scale.set(13, 4.2, 4.2);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5, 1.3, 1.7), steel); cabin.position.y = -4.4;
    this.airship.add(body, cabin);
    for (const [y, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(3.4, y ? 3 : .2, z ? 3 : .2), steel); f.position.set(-11.4, y * 2.6, z * 2.6); this.airship.add(f); }
    this.scene.add(this.airship);
  }

  ringMaterial(color) {
    return new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(color) }, night: this.night }, vertexShader: "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "uniform vec3 c;uniform float night;void main(){gl_FragColor=vec4(c*(1.+1.6*night),1.);}" });
  }

  // the airship, the flying cars and the advertising truck
  makeTraffic() {
    const random = seeded(31), n = 46;
    this.flying = Array.from({ length: n }, (_, i) => ({ lane: i % 4, s: random() * 360, v: 15 + random() * 9, y: random() * 3, o: random() * 3 }));
    this.flyers = this.many(this.scene, this.geometry("car"), this.painted({ metalness: .6, roughness: .3, envMapIntensity: 1.2 }), this.flying.map(() => [0, -90, 0]), false);
    this.flying.forEach((_, i) => this.flyers.setColorAt(i, new THREE.Color(["#20263a", "#d8dff0", "#7a1f3a", "#1f4a6a"][i % 4])));
    const line = (x) => Array.from({ length: 2 }, (_, i) => [x - i * 7, 0, 0]);
    this.trails = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { night: this.night },
      vertexShader: "varying vec2 u;varying vec3 c;void main(){u=uv;c=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
      fragmentShader: "uniform float night;varying vec2 u;varying vec3 c;void main(){gl_FragColor=vec4(c*u.x*u.x*(1.-abs(u.y*2.-1.))*(.5+2.4*night),1.);}" }), n);
    this.trails.frustumCulled = false; this.flying.forEach((f, i) => this.trails.setColorAt(i, new THREE.Color(f.lane % 2 ? "#ff3a4a" : "#8fe0ff"))); this.scene.add(this.trails);
    // a truck with three big screens
    const steel = new THREE.MeshStandardMaterial({ color: "#171b2a", metalness: .5, roughness: .35 }), T = this.truck = new THREE.Group();
    const box = (w, h, d, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel); b.position.set(x, y, 0); b.castShadow = true; T.add(b); };
    box(7.4, 3.5, 2.5, -.6, 2.9); box(2, 2.4, 2.4, 4.3, 1.9); box(9, .5, 2.3, .3, .8); for (const x of [-3, -1.8, 3.9]) for (const z of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .4, 14), steel); w.rotation.x = Math.PI / 2; w.position.set(x, .55, z * 1.05); T.add(w); }
    this.scene.add(T);
  }

  // Screens that move: they are the last ones of the "wide" list
  addMovingScreens() {
    const list = this.adPlace.wide, m = new THREE.Matrix4(); this.moving = [];
    const add = (parent, x, y, z, turn, w, h) => { const local = m.clone().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(w, h, 1)); this.moving.push([list.length, parent, local]); list.push([local.clone(), w, h]); };
    add(this.airship, 0, .2, 4.35, 0, 13, 5); add(this.airship, 0, .2, -4.35, Math.PI, 13, 5);
    add(this.truck, -.6, 2.9, 1.3, 0, 7, 3.2); add(this.truck, -.6, 2.9, -1.3, Math.PI, 7, 3.2);
  }

  moveTraffic(t, dt) {
    const m = new THREE.Matrix4(), LANES = [[58, -20, 1], [64, -26, -1], [47, 18, 1], [70, 25, -1]];
    this.flying.forEach((f, i) => {
      f.s = (f.s + f.v * dt) % 380; const [y, z, way] = LANES[f.lane], x = (f.s - 190) * way, h = y + f.y * 1.4 + Math.sin(t * .8 + i) * .4;
      m.makeRotationY(way > 0 ? 0 : Math.PI); const k = Math.hypot(camera.position.x - x, camera.position.y - h, camera.position.z - z) < 17 ? 0 : 1; m.scale(new THREE.Vector3(1.5 * k, 1.2 * k, 1.5 * k)); m.setPosition(x, h, z + f.o * 1.6); this.flyers.setMatrixAt(i, m);
      m.makeRotationY(way > 0 ? 0 : Math.PI); m.scale(new THREE.Vector3(17, 1, .9)); m.setPosition(x - way * 10.5, h + .7, z + f.o * 1.6); this.trails.setMatrixAt(i, m);
    });
    this.flyers.instanceMatrix.needsUpdate = this.trails.instanceMatrix.needsUpdate = true;
    const a = (t * 2.4 + 150) % 520; this.airship.position.set(a - 260, 58 + Math.sin(t * .3) * 1.5, 24); this.airship.rotation.y = 0;      // it follows the big street
    const big = this.cars.find(c => c.truck), o = this.carMove ? this.carMove(big) : STILL; this.truck.visible = !!o && !o.gone; if (o) { this.truck.position.set(big.x + o.x, o.y, big.z); this.truck.rotation.set(o.tilt ?? 0, Math.PI + o.turn, 0); }
    this.airship.updateMatrixWorld(); this.truck.updateMatrixWorld();
    for (const [i, parent, local] of this.moving) this.adMeshes.wide.setMatrixAt(i, m.multiplyMatrices(parent.matrixWorld, local));
    this.adMeshes.wide.instanceMatrix.needsUpdate = true;
    this.rings.forEach((r, i) => { r.visible = camera.position.distanceTo(r.getWorldPosition(new THREE.Vector3())) > 42; r.rotation.x = Math.PI / 2 + Math.sin(t * .25 + i) * .16; r.rotation.y = Math.cos(t * .21 + i) * .16; });
  }

  cityGeometry(k) { this.cityShapes ??= {}; return this.cityShapes[k] ??= this.geometry("t" + k); }

  // Buildings between the camera and the tower become transparent
  // free: true when the camera is in one of the views of our tower. When the user flies around, buildings stay solid
  fade(camera, height, dt, free) {
    const from = camera.position, ray = new THREE.Ray(), hit = new THREE.Vector3();
    const goals = [[0, height * .8, 0], [-halfW, height * .4, 0], [halfW, height * .4, 0], [0, 2, 1]].map(p => new THREE.Vector3(...p));
    for (const b of this.blockers) {
      let blocks = b.box.containsPoint(from), close = free && b.box.distanceToPoint(from) < 30;
      for (const g of goals) {
        if (blocks || !close) break;
        const length = from.distanceTo(g);
        ray.set(from, hit.copy(g).sub(from).divideScalar(length).clone());
        const p = ray.intersectBox(b.box, hit);
        blocks = !!p && p.distanceTo(from) < length;
      }
      b.alpha += ((blocks ? .1 : 1) - b.alpha) * Math.min(1, dt * 6);
      const m = b.mesh.material, clear = b.alpha < .985;
      if (m.transparent !== clear) { m.transparent = clear; m.depthWrite = !clear; m.needsUpdate = true; }
      m.opacity = clear ? b.alpha : 1;
      if (b.neon) b.neon.visible = b.alpha > .5 && !b.down;
      if (!b.down) this.setScreens(this.blockers.indexOf(b), b.alpha < .5 ? GHOST : null);
    }
  }

  // ---------- damage ----------
  // state: null (nothing happened) or { drop, lx, lz, height, hidden }: how deep it went down, how much it leans, and how much is built
  placeBuilding(b, state) {
    if (b.tower) { this.towerState = state && { ...state, drop: state.hidden ? 500 : state.height < 9e3 ? (b.h + 26) * (1 - state.height / b.h / 1.03) : state.drop }; return; }        // our own building
    if (b.id) { if (state) this.fallen.push([b, state]); }
    else {
      const { mesh, neon } = this.blockers[b.baked], e = mesh.matrix.copy(b.base).elements;
      if (state) { e[13] -= state.drop; for (const c of [0, 4, 8, 12]) { e[c] += Math.tan(state.lx) * e[c + 1]; e[c + 2] += Math.tan(state.lz) * e[c + 1]; } }
      mesh.matrixWorld.copy(mesh.matrix); mesh.visible = !state?.hidden; mesh.material.userData.built.value = state ? state.height : 1e4; mesh.material.userData.jag.value = state?.jag ? 1 : 0; this.blockers[b.baked].down = !!state;
      const holo = b.type === 16 ? this.holoHead : b.type === 13 ? this.holoPerson : null; if (holo) holo.visible = !state;
    }
    this.setScreens(b.id ? "m" + b.id : b.baked, state);
  }
  // The screens of a building move with it
  setScreens(owner, state, only) {
    if (!this.screensOf) { this.screensOf = new Map(); for (const kind of ["wide", "tall", "sign"]) this.adPlace[kind].forEach(([matrix, , h, o], i) => { if (o !== -1) { if (!this.screensOf.has(o)) this.screensOf.set(o, []); this.screensOf.get(o).push([kind, i, matrix, h]); } }); this.screenState = new Map(); }
    const key = state ? `${state.drop.toFixed(2)},${state.lx.toFixed(4)},${state.height.toFixed(1)},${state.hidden}` : ""; if ((this.screenState.get(owner) ?? "") === key && !only) return; this.screenState.set(owner, key);
    const m = new THREE.Matrix4();
    for (const [kind, i, matrix, h] of this.screensOf.get(owner) ?? []) {
      if (only && (only.kind !== kind || only.i !== i)) continue; const e = m.copy(matrix).elements;
      if (state) { if (state.hidden || state.height < e[13] + h / 2) m.copy(HIDE); else { e[13] -= state.drop; for (const c of [0, 4, 8, 12]) { e[c] += Math.tan(state.lx) * e[c + 1]; e[c + 2] += Math.tan(state.lz) * e[c + 1]; } } }
      this.adMeshes[kind].setMatrixAt(i, m); this.adMeshes[kind].instanceMatrix.needsUpdate = true;
    }
  }
  placeFallen() {
    const U = this.wallUniforms; for (let i = 0; i < FALLS; i++) { const f = this.fallen[i]; if (!f) { U.fallWhat.value[i].set(-9, 0, 0, 0); continue; } const [b, s] = f; U.fallWhat.value[i].set(b.id, s.hidden ? 400 : s.drop, s.lx, s.lz); U.fallWhere.value[i].set(b.x, b.z, s.jag ? 1 : 0, s.height >= 9e3 ? 9e3 : s.height + s.drop); }
  }
  // Some buildings lose their electricity. dark: 0 to 1
  setPower(dark) { this.dark.value = dark; this.blockers.forEach((b, i) => { const mine = rnd(i * 3.7 + 2), flicker = dark > .02 && Math.abs(mine - dark) < .1 ? (Math.sin(at * 40 + i) > 0 ? 1 : .2) : 1; b.mesh.material.userData.power.value = (mine < dark ? 0 : 1) * flicker; }); }

  // The same for the buildings that were made here. They get holes like a fine net
  fadeMade(camera, height, dt, free) {
    const from = camera.position, ray = new THREE.Ray(), hit = new THREE.Vector3(), goals = [[0, height * .8, 0], [-halfW, height * .4, 0], [halfW, height * .4, 0], [0, 2, 1]].map(p => new THREE.Vector3(...p)); this.hidden ??= new Map();
    for (const b of this.made) {
      const close = b.box.distanceToPoint(from); let blocks = close < 1.5;
      for (const g of goals) { if (blocks || !free || close > 30) break; const length = from.distanceTo(g); ray.set(from, hit.copy(g).sub(from).divideScalar(length).clone()); const p = ray.intersectBox(b.box, hit); blocks = !!p && p.distanceTo(from) < length; }
      const now = this.hidden.get(b.id) ?? 1; if (blocks || now < .99) { const next = now + ((blocks ? .12 : 1) - now) * Math.min(1, dt * 6); if (next > .985) this.hidden.delete(b.id); else this.hidden.set(b.id, next); }
    }
    for (const b of this.made) if (!b.down) this.setScreens("m" + b.id, (this.hidden.get(b.id) ?? 1) < .5 ? GHOST : null);
    const list = [...this.hidden].sort((a, b) => a[1] - b[1]); this.wallUniforms.ghosts.value.forEach((v, i) => { list[i] ? v.set(...list[i]) : v.set(-9, 1); });
  }

  // ---------- street furniture ----------
  makeProps() {
    const pole = [], tree = [], signal = [];
    for (const x of [-52, -37, -15.6, 15.6, 37, 52]) { pole.push([x, 0, 8.5, Math.PI * 0]); pole.push([x + 1, 0, 36.2, Math.PI]); }
    for (const [x, z, s] of [[-14.2, 6.2, 1.25], [14.4, 6, 1.15], [-27, 7, 1.2], [28, 7, 1.3], [-46, 7, 1.2], [44, 7, 1.15], [-15.5, 38.4, 1.2], [15.8, 38.2, 1.3], [-37, 38, 1.1], [39, 38, 1.2]])
      tree.push([x, 0, z, x * 7, s, s * 1.05, s]);
    signal.push([-13.6, 0, 12.6, 0], [13.6, 0, 35.4, Math.PI], [-13.6, 0, 35.4, Math.PI], [13.6, 0, 12.6, 0]);
    const things = streetThings(seeded(41)), paint = this.painted({ side: THREE.DoubleSide });
    const street = (things.tree ?? []).map(at => [at[0], 0, at[2], at[0] * 7, .95, 1, .95]), few = this.geometry("tree"); few.setDrawRange(0, 5400); this.many(this.scene, few, this.painted({ side: THREE.DoubleSide, roughness: .9, metalness: 0 }), street); this.small = [];
    for (const name in things) { if (name === "tree") continue; const kind = name.replace(/\d/, ""); this.many(this.scene, THINGS[kind](["#c22a30", "#2a5fb0", "#eef1f4"][+name.at(-1)] ?? "#888888"), paint, things[name], !["board", "flag", "bollard", "toys", "crates", "bike", "plant", "bench"].includes(kind)); this.small.push(this.scene.children.at(-1)); }
    const material = this.painted();
    this.many(this.scene, this.geometry("pole"), material, pole); this.makeEntrances(paint); this.makeFarCity();
    this.many(this.scene, this.geometry("tree"), this.painted({ side: THREE.DoubleSide, roughness: .9, metalness: 0 }), tree);
    this.many(this.scene, this.geometry("signal"), material, signal);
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

  // Craters: a list of { x, z, r }
  setHoles(list) { for (let i = ENTRANCES.length; i < HOLES; i++) { const c = list[i - ENTRANCES.length]; c ? this.holes.value[i].set(c.x, c.z, c.r, -1) : this.holes.value[i].set(0, 0, 0, -1); } }
  // Far away the city never ends: every block between the streets is full of buildings with the same walls as here. They slowly disappear in the haze
  makeFarCity() {
    const boxes = [], TINTS = ["#3a4a8c", "#6a3a8a", "#2c5f7a", "#8a3a6a", "#4a4a5e", "#2f3f66", "#70406e", "#35606a"].map(c => new THREE.Color(c)); let k = 0; const R = () => rnd(++k * 1.618 + 4.2);
    const lines = (from, to, first, step) => { const out = []; for (let v = first; v <= to; v += step) if (v >= from) out.push(v); return out; }, X = lines(-710, 710, -710, 70).filter(x => Math.abs(x) > 11), Z = [...lines(-770, -83, -765, 62), -23.25, 24, ...lines(86, 660, 86, 62)];
    for (let a = 0; a < X.length - 1; a++) for (let b = 0; b < Z.length - 1; b++) {
      let x0 = X[a] + 9, x1 = X[a + 1] - 9; const z0 = Z[b] + (Z[b] === 24 ? 13 : 9), z1 = Z[b + 1] - (Z[b + 1] === 24 ? 13 : 9), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (Math.abs(cx) < 351 && cz > -330 && cz < 270) continue; if (Math.hypot(cx, cz) > 740) continue;
      const halves = x0 < 0 && x1 > 0 ? [[x0, cz > 0 ? -14 : -9], [cz > 0 ? 14 : 9, x1]] : [[x0, x1]], rows = z1 - z0 > 30 ? 2 : 1, depth = (z1 - z0) / rows, heart = .5 + .5 * Math.sin(cx * .011 + 1) * Math.cos(cz * .013), far = Math.hypot(cx, cz) > 560;
      for (const [p, q] of halves) for (let row = 0; row < rows; row++) {
        const n = Math.max(1, Math.round((q - p) / (far ? 26 : 17))); for (let i = 0; i < n; i++) {
          const w = (q - p) / n, x = p + w * (i + .5), z = z0 + depth * (row + .5), h = R() < .16 + heart * .4 ? 48 + R() * 70 : 14 + Math.pow(R(), 1.5) * 34, id = R(), low = R() < .5 ? 1 : .45 + R() * .3;
          boxes.push([x, 0, z, w - .3, h * low, depth - .3, id]); if (low < 1) boxes.push([x, h * low, z, w * .72, h * (1 - low), depth * .72, id]); boxes.push([x + (R() - .5) * w * .3, h, z + (R() - .5) * depth * .3, w * .28, 2 + R() * 3.5, depth * .3, id]);
        }
      }
    }
    const material = new THREE.MeshLambertMaterial(), U = this.wallUniforms; material.onBeforeCompile = s => {
      Object.assign(s.uniforms, { wallDay: U.wallDay, wallNight: U.wallNight, night: this.night, dark: this.dark, ash: this.ash, time: this.clock });
      s.vertexShader = "attribute float own;varying float id;varying vec3 w,n0;varying vec2 uv0;varying float top;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nid=own;n0=normal;vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;uv0=vec2(abs(normal.x)>.5?p.z:p.x,p.y);top=(1.-position.y)*instanceMatrix[1].y;");
      s.fragmentShader = `precision highp sampler2DArray;uniform sampler2DArray wallDay,wallNight;uniform float night,dark,ash,time;varying float id,top;varying vec3 w,n0;varying vec2 uv0;float h1(float n){return fract(sin(n*91.345)*47453.5453);}float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        ` + s.fragmentShader.replace("#include <map_fragment>", `vec3 tone=diffuseColor.rgb;`).replace("#include <color_fragment>", `
          #ifdef USE_COLOR
            tone=vColor;
          #endif
          float me=floor(id*4096.+.5),power=step(dark,h1(me+.7));vec3 wall,shine=vec3(0.);vec3 neon=h1(me+2.)<.34?vec3(1.,.2,.62):h1(me+2.)<.67?vec3(.15,.85,1.):vec3(1.,.55,.2);
          if(n0.y>.5){wall=mix(tone*.55,vec3(.05,.055,.07),.6)*(.75+.5*h2(floor(w.xz*.7)));wall=mix(wall,vec3(.36,.35,.34),ash*.85);}
          else{float size=mix(.9,1.25,h1(me+5.)),layer=floor(h1(me*1.7+1.)*24.);vec2 q=vec2(uv0.x/16./size+h1(me)*7.,uv0.y/32./size+h1(me+3.));wall=texture(wallDay,vec3(q,layer)).rgb*1.1;vec3 lamp=texture(wallNight,vec3(q,layer)).rgb;vec3 t=tone/max(.02,dot(tone,vec3(.3,.55,.15)));wall*=mix(vec3(1.),t,.45);float b=max(lamp.r,max(lamp.g,lamp.b));shine=lamp*(1.+1.6*b*b*b*b)*night*(.05+.95*power);
            float pick=h1(me+9.),edge=smoothstep(.9,.5,top)*step(.45,pick),strip=smoothstep(.5,.25,abs(fract(uv0.x/8.3+h1(me+11.))-.5)*8.3)*step(.72,pick),shops=smoothstep(4.2,3.4,w.y)*step(.25,fract(uv0.x/4.1));shine+=neon*(edge+strip*.8)*(.35+1.5*night)*power+vec3(1.,.82,.56)*shops*(.1+.8*night)*power;}
          diffuseColor.rgb=wall;`).replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=shine;").replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(470.,745.,length(w.xz)));");
    }; material.customProgramCacheKey = () => "far walls";
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), own = new Float32Array(boxes.length), m = new THREE.InstancedMesh(g, material, boxes.length), at4 = new THREE.Matrix4(); boxes.forEach(([x, y, z, w, h, d, id], i) => { at4.makeScale(w, h, d); at4.setPosition(x, y, z); m.setMatrixAt(i, at4); m.setColorAt(i, TINTS[Math.floor(id * 8)]); own[i] = id; }); g.setAttribute("own", new THREE.InstancedBufferAttribute(own, 1));
    m.frustumCulled = false; this.scene.add(m); this.small.push(m);
  }
  // The way down to the underground: a glass roof over real stairs
  makeEntrances(paint) {
    const s2 = document.createElement("canvas"); s2.width = 512; s2.height = 96; const q = s2.getContext("2d"); q.fillStyle = "#0b56c4"; q.fillRect(0, 0, 512, 96); q.fillStyle = "#fff"; q.beginPath(); q.arc(48, 48, 32, 0, 7); q.fill(); q.fillStyle = "#0b56c4"; q.beginPath(); q.arc(48, 48, 20, 0, 7); q.fill(); q.fillStyle = "#fff"; q.font = '800 58px "Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif'; q.textBaseline = "middle"; q.fillText("地下鉄", 98, 50); q.font = '700 38px "Avenir Next","Segoe UI",sans-serif'; q.fillText("SUBWAY", 296, 51); const map = new THREE.CanvasTexture(s2); map.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.MeshBasicMaterial({ map, color: "#c8c8c8" });
    // under the ground: 15 steps, tiled walls with a line of light, and the beginning of a passage. The street has a hole here
    const N0 = 15, steps = Array.from({ length: N0 }, (_, i) => { const x = -2.6 + (i + .5) * .36, y = -(i + 1) * .21; return [{ box: [x, y - .6, 0, .36, 1.2, 2.7], color: i % 2 ? "#8d9096" : "#7f8288" }, { box: [x - .15, y + .012, 0, .06, .03, 2.7], color: "#e8b818" }]; }).flat(), tile = "#b9b4a8", dark = "#3c5a78";
    const under = shape([...steps, ...[-1.45, 1.45].flatMap(z => [{ box: [.15, -1.75, z, 5.7, 3.5, .2], color: tile }, { box: [5.2, -1.95, z, 4.8, 3.1, .2], color: tile }, { box: [5.2, -2.35, z * .93, 4.8, .22, .04], color: dark }, { tube: [[-2.6, .86, z * .87], [2.8, -2.29, z * .87], .035], color: "#d8dce2" }, { box: [5.2, -.72, z * .8, 4.4, .07, .12], color: "#fff0d2", lamp: true }]), { tube: [[-2.6, .86, 0], [2.8, -2.29, 0], .03], color: "#d8dce2" }, ...[0, 1, 2, 3].map(i => ({ tube: [[-2.5 + i * 1.7, .8 - i * .99, 0], [-2.5 + i * 1.7, -.15 - i * .99, 0], .03], color: "#aab0b8" })), { box: [5.2, -3.32, 0, 4.9, .34, 2.9], color: "#6c6f75" }, { box: [5.2, -3.14, 0, 4.9, .02, .3], color: "#e8b818" }, { box: [5.3, -.5, 0, 4.7, .24, 2.9], color: "#cfccc4" }, { box: [7.6, -1.9, 0, .2, 3.2, 2.9], color: tile }, { box: [7.46, -1.7, 0, .06, 1.2, 2], color: "#ffd9a0", lamp: true }, { box: [2.98, -.2, 0, .12, .5, 2.9], color: "#0b56c4" }]);
    // above the ground: low walls, thin posts and a glass roof, so everybody can see the stairs
    const frame = shape([...[-1.56, 1.56].flatMap(z => [{ box: [.2, .5, z, 5.9, 1, .16], color: "#7d848f" }, { box: [.2, 1.03, z, 6, .08, .24], color: "#c9ced6" }, ...[-2.65, .2, 3.05].map(x => ({ box: [x, 1.45, z, .11, 2.9, .11], color: "#2b303b" })), { box: [.2, 2.86, z, 6.3, .12, .14], color: "#2b303b" }]), { box: [3.1, .5, 0, .16, 1, 3.1], color: "#7d848f" }, ...[-2.9, -.85, 1.2, 3.25].map(x => ({ box: [x, 2.92, 0, .09, .1, 3.2], color: "#2b303b" })), { box: [.2, 2.78, 0, 5.4, .05, .16], color: "#fff0cf", lamp: true }, { box: [-2.98, 2.62, 0, .12, .56, 3.3], color: "#0b56c4" }, { box: [-3.3, 1.6, 1.9, .16, 3.2, .5], color: "#0b56c4" }, { box: [-3.3, 3.0, 1.9, .2, .1, .56], color: "#fff0cf", lamp: true }]);
    const broken = shape(Array.from({ length: 30 }, (_, i) => { const r = k => rnd(i * 9.1 + k), x = -3.6 + r(1) * 7.4, z = (r(2) - .5) * 4.4, inside = Math.abs(z) < 1.3 && x > -2.4 && x < 2.8; return { box: [x, inside ? -.35 - (x + 2.6) * .5 * r(5) : .16 + r(3) * .3, z, .4 + r(4) * 1.3, .16 + r(6) * .4, .3 + r(7) * .9], color: ["#7d848f", "#8f8b86", "#5d636e", "#a49d93"][i % 4] }; }));
    this.many(this.scene, under, paint, ENTRANCES.map(([x, z, way]) => [x, 0, z, way > 0 ? 0 : Math.PI]), false); const deep = this.scene.children.at(-1); this.small.push(deep); deep.receiveShadow = false; deep.material = this.painted({ roughness: .6, emissive: "#6b5a48", emissiveIntensity: .55 }); const glass = new THREE.MeshStandardMaterial({ color: "#a8cfe0", transparent: true, opacity: .16, roughness: .06, metalness: .2, depthWrite: false, side: THREE.DoubleSide }), metal = this.painted({ metalness: .3, roughness: .45 });
    this.entrances = ENTRANCES.map(([x, z, way]) => {
      const g = new THREE.Group(), top = new THREE.Group(), panes = new THREE.Group(), stones = new THREE.Mesh(broken, metal); g.position.set(x, 0, z); g.rotation.y = way > 0 ? 0 : Math.PI; const body = new THREE.Mesh(frame, metal); body.castShadow = body.receiveShadow = stones.castShadow = true; stones.visible = false; top.add(body, panes); g.add(top, stones); this.scene.add(g);
      const add = (to, w, e, mat, p, r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, e), mat); m.position.set(...p); m.rotation.set(...r); to.add(m); };
      for (const k of [-1, 1]) add(panes, 5.7, 1.7, glass, [.2, 1.92, k * 1.56], [0, 0, 0]); add(panes, 6.2, 3.1, glass, [.2, 2.95, 0], [-Math.PI / 2, 0, 0]);
      add(top, 2.9, .54, sign, [-3.05, 2.62, 0], [0, -Math.PI / 2, 0]); for (const k of [-1, 1]) add(top, 2.5, .47, sign, [-3.3 + k * .1, 1.7, 1.9], [0, k * Math.PI / 2, Math.PI / 2]);
      return { x, z, way, top, panes, stones, want: 0, now: 0 };
    });
  }
  // want: 0 is new, 1 is destroyed. The roof falls down, and later it stands again
  placeEntrances(dt, jumped) {
    for (const e of this.entrances) { e.now = jumped ? e.want : e.want > e.now ? Math.min(e.want, e.now + dt * 1.1) : Math.max(e.want, e.now - dt * .4); const k = e.now * e.now; e.top.position.y = -1.95 * k; e.top.rotation.set(.2 * k, 0, -.3 * k); e.panes.visible = k < .35; e.stones.visible = k > .4; e.stones.scale.y = Math.max(.01, Math.min(1, (k - .4) * 3)); }
  }

  // ---------- cars and the traffic light ----------
  makeCars() {
    const COLORS = ["#e6e9ea", "#14161b", "#1c2a3c", "#a5adb3", "#8e1420", "#e9ecee", "#2d4a3e", "#c9ced2"], random = seeded(8);
    this.cars = [];
    [[17.4, 1], [21.6, 1], [26.6, -1], [30.8, -1]].forEach(([z, way], lane) => {
      for (let i = 0; i < 7; i++) this.cars.push({ lane, z, way, x: -100 + i * 28 + random() * 8, v: 8, taxi: random() < .3, color: COLORS[Math.floor(random() * 8)] });
    });
    { const big = this.cars.filter(c => c.lane === 3)[3]; big.truck = true; big.taxi = null; }        // the truck with the screen drives in the same line
    const of = taxi => this.cars.filter(c => c.taxi === taxi);
    this.carMeshes = [["car", of(false)], ["taxi", of(true)]].map(([name, list]) => {
      const mesh = this.many(this.scene, this.geometry(name), this.painted({ metalness: .35, roughness: .4, envMapIntensity: 1.2 }), list.map(() => [0, 0, 0]));
      list.forEach((c, i) => mesh.setColorAt(i, new THREE.Color(name === "taxi" ? "#e0a516" : c.color)));
      return [mesh, list];
    });
    this.phase = 0;     // 0-17 s: people walk. 19-38 s: cars drive
  }

  get walk() { return this.phase < 5 && !this.alarm; }     // people may start to cross

  moveCars(dt) {
    this.phase = (this.phase + dt) % 40;
    const red = this.alarm || this.phase < 19 || this.phase > 37, m = new THREE.Matrix4();
    for (const c of this.cars) {
      let free = 200;
      for (const o of this.cars) if (o !== c && o.lane === c.lane) { const gap = (((o.x - c.x) * c.way) % 230 + 230) % 230; free = Math.min(free, gap - 5.2 - (o.truck || c.truck ? 3.4 : 0)); }
      const leaves = this.alarm && Math.abs(c.x) <= 18.5;        // an alarm: first leave the crossing, so there is room for the people
      if (leaves) free = Math.max(free, 6); else for (const [x, z] of this.walkers ?? []) if (Math.abs(z - c.z) < 1.9) { const far = (x - c.x) * c.way; if (far > 0) free = Math.min(free, far - (c.truck ? 6.4 : 4)); }        // it waits for people
      const stop = -17.5 - c.x * c.way;                 // the line before the crossing
      if (red && stop > -.3) free = Math.min(free, stop);
      if (this.alarm && this.alarm !== "fire" && Math.abs(c.x) > 18.5) free = 0;       // everybody stops
      const want = Math.max(0, Math.min(10, free * 1.1));
      c.v += Math.max(-14 * dt, Math.min(3.4 * dt, want - c.v)); if (free < .05) c.v = 0;
      c.x += c.v * c.way * dt;
      if (c.x * c.way > 115) c.x -= 230 * c.way;
      // in an emergency the cars open a free lane for the teams
      c.z0 ??= c.z; const aside = this.alarm || this.teams ? 1 : 0; c.aside = (c.aside ?? 0) + Math.max(-dt * .5, Math.min(dt * .5, aside - (c.aside ?? 0))); c.z = c.z0 + [3.7, 2, 0, 0][c.lane] * c.aside * c.aside * (3 - 2 * c.aside);
    }
    for (const [mesh, list] of this.carMeshes) {
      list.forEach((c, i) => {
        const o = this.carMove ? this.carMove(c) : STILL; if (!o || o.gone) { mesh.setMatrixAt(i, HIDE); return; }
        m.makeRotationFromEuler(new THREE.Euler(o.tilt ?? 0, (c.way > 0 ? 0 : Math.PI) + o.turn, (o.tilt ?? 0) * .7)); m.scale(new THREE.Vector3(1.3, 1.3, 1.3)); m.setPosition(c.x + o.x, .02 + o.y, c.z); mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------- train ----------
  makeTrain() {
    const Z = -19, H = 9.2, track = [], leg = [], material = this.painted();
    for (let x = -390; x <= 390; x += 12) { track.push([x, H, Z]); if (Math.abs(x % 24) === 6) leg.push([x, H, Z]); }
    this.many(this.scene, this.geometry("track"), material, track);
    this.many(this.scene, this.geometry("leg"), material, leg);
    this.train = this.many(this.scene, this.geometry("coach"), this.painted({ metalness: .5, roughness: .32, envMapIntensity: 1.1 }), Array.from({ length: 6 }, () => [0, -50, 0]));
    this.trainTime = -7; this.trainWay = 1; this.trainPlace = { Z, H };
  }

  // Returns "station" or "train" at the moment when this sound should start
  moveTrain(dt) {
    if (this.alarm && this.trainTime < -3) return null;      // no new train in an emergency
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

  // ---------- trains and roads high above the street. They go through buildings ----------
  makeRails() {
    const paint = this.painted({ metalness: .4, roughness: .45 }), lines = [], portals = [], dark = new THREE.MeshBasicMaterial({ color: "#030308" }), m = new THREE.Matrix4(), V = (a, b, c) => new THREE.Vector3(a, b, c);
    // along x or z, at this place, this height. road: cars instead of a train
    const RAILS = [{ x: true, at: -39.6, y: 30, road: false, from: -642, to: 642 }, { x: false, at: 60.5, y: 35, road: false, from: -640, to: 632 }, { x: false, at: -80, y: 14, road: true, from: -644, to: 640 }, { x: false, at: 80, y: 14, road: true, from: -644, to: 640 }, { x: true, at: -83, y: 21, road: true, from: -642, to: 642 }];
    const beam = road => shape(road ? [{ box: [0, -.55, 0, 12, 1.1, 9.4], color: "#4a4f5c" }, { box: [0, .02, 0, 12, .06, 8.8], color: "#1c1f26" }, { box: [0, .45, 4.6, 12, .9, .22], color: "#5d6473" }, { box: [0, .45, -4.6, 12, .9, .22], color: "#5d6473" }, { box: [0, .07, 0, 5, .03, .16], color: "#d8d2b0" }, { box: [0, -1.4, 0, 12, .7, 4], color: "#3a3f4b" }]
      : [{ box: [0, -.5, 0, 12, 1, 1.5], color: "#4a5166" }, { box: [0, .06, .55, 12, .14, .16], color: "#aab2c0" }, { box: [0, .06, -.55, 12, .14, .16], color: "#aab2c0" }, { box: [0, -1.15, 0, 12, .3, .8], color: "#2c3040" }]);
    const leg = shape([{ box: [0, -.5, 0, 1.5, 1, 1.5], color: "#4a4f5c" }]), group = { true: [[], []], false: [[], []] }; this.lifted = [];
    for (const r of RAILS) {
      const turn = r.x ? 0 : Math.PI / 2, P = (s, h = 0, o = 0) => r.x ? [s, r.y + h, r.at + o] : [r.at + o, r.y + h, s];
      for (let s = r.from; s <= r.to; s += 12) { group[r.road][0].push([...P(s), turn]); const [x, , z] = P(s), inside = this.boxes.some(b => x > b.min.x - 1 && x < b.max.x + 1 && z > b.min.z - 1 && z < b.max.z + 1), street = STREETS.some(([a, h]) => !r.x && Math.abs(s - a) < h + 1) || AVENUES.some(([a, h]) => r.x && Math.abs(s - a) < h + 1) || (r.x && Math.abs(s) < 17 && r.at > -60); if (Math.round((s - r.from) / 12) % 2 === 0 && !inside && !street) group[r.road][1].push([...P(s, r.road ? -1.6 : -1), turn, r.road ? 1.5 : .8, r.y - 1.6, r.road ? 1.5 : .8]); }
      const side = r.road ? 4.75 : .8; for (const o of [-side, side]) lines.push({ points: [P(r.from, r.road ? .95 : -.4, o), P(r.to, r.road ? .95 : -.4, o)], color: r.road ? (o > 0 ? "#ff3fa8" : "#25f0ff") : (o > 0 ? "#25f0ff" : "#9a6bff"), side: !r.x });
      // a gate of light where it enters a building
      const walls = [...this.cityParts, ...this.blockers.map(b => b.mesh)], ray = new THREE.Raycaster();
      for (const b of this.boxes) {
        const [a0, a1, c0, c1] = r.x ? [b.min.x, b.max.x, b.min.z, b.max.z] : [b.min.z, b.max.z, b.min.x, b.max.x]; if (r.at < c0 || r.at > c1 || b.max.y < r.y + 5) continue;
        const w = r.road ? 10.4 : 4.4, h = r.road ? 6.2 : 4.6; for (const [edge, way] of [[a0, -1], [a1, 1]]) {
          // the real wall can stand further back than the box
          const from = V(...P(edge + way * 3, 2.2)); ray.set(from, r.x ? V(-way, 0, 0) : V(0, 0, -way)); ray.far = a1 - a0 + 6; const wall = ray.intersectObjects(walls, false)[0]; if (!wall) continue; const s = edge + way * (3 - wall.distance);
          const hole = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dark); hole.position.set(...P(s + way * .75, h / 2 - .5)); hole.rotation.y = r.x ? way * Math.PI / 2 : way > 0 ? 0 : Math.PI; this.scene.add(hole);
          for (const [o, y, a, c] of [[-w / 2, h / 2 - .5, .5, h + .5], [w / 2, h / 2 - .5, .5, h + .5], [0, h - .5, w + .5, .5], [0, -.6, w + .5, .4]]) portals.push([V(...P(s + way * .5, y, o)), r.x ? V(1.3, c, a) : V(a, c, 1.3)]);
          for (const o of [-w / 2 - .32, w / 2 + .32]) lines.push({ points: [P(s + way * 1.2, -.6, o), P(s + way * 1.2, h, o)], color: "#ffb052", side: r.x });
        }
      }
      if (r.road) for (let i = 0; i < 50; i++) this.lifted.push({ r, s: r.from + (r.to - r.from) * (((i * .137 + r.at * .01) % 1 + 1) % 1), way: i % 2 ? 1 : -1, v: 13 + (i * 7 % 5), color: ["#e6e9ea", "#14161b", "#8e1420", "#1c2a3c", "#e0a516", "#c9ced2"][i % 6] });
    }
    for (const road of [true, false]) { this.many(this.scene, beam(road), paint, group[road][0]); this.many(this.scene, leg, paint, group[road][1]); }
    const frames = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: "#1b2030", metalness: .6, roughness: .35 }), Math.max(1, portals.length)); portals.forEach(([p, s], i) => frames.setMatrixAt(i, m.compose(p, new THREE.Quaternion(), s))); frames.count = portals.length; frames.frustumCulled = false; this.scene.add(frames);
    for (const x of [false, true]) { const l = lines.filter(q => !!q.side === x); if (l.length) this.scene.add(new THREE.Mesh(this.neonGeometry(l, .09), this.neonMaterial())); }
    this.liftedCars = this.many(this.scene, this.geometry("car"), this.painted({ metalness: .35, roughness: .4 }), this.lifted.map(() => [0, -90, 0]), false); this.lifted.forEach((c, i) => this.liftedCars.setColorAt(i, new THREE.Color(c.color)));
    this.rails = RAILS.filter(r => !r.road); const coach = shape([{ side: [[-6.9, .3], [6.9, .3], [7, 1.2], [6.8, 2.9], [6.3, 3.3], [-6.3, 3.3], [-6.8, 2.9], [-7, 1.2]], w: 2.7, color: "#e8ecf2" }, { box: [0, .72, 0, 14, .26, 2.76], color: "#ff4f8f" }, ...[-1, 1].flatMap(s => [-4.8, -1.6, 1.6, 4.8].map(x => ({ box: [x, 2.05, s * 1.37, 2.5, 1.05, .03], color: "#fff0c8", lamp: true }))), { box: [6.95, 2.1, 0, .12, 1.1, 2], color: "#10141c" }, { box: [-6.95, 2.1, 0, .12, 1.1, 2], color: "#10141c" }, { box: [0, .1, 0, 11, .5, 1.6], color: "#20242e" }]);
    this.monorails = this.many(this.scene, coach, this.painted({ metalness: .5, roughness: .3, envMapIntensity: 1.1 }), Array.from({ length: this.rails.length * 10 }, () => [0, -90, 0]), false);
  }
  moveRails(t, dt) {
    const m = new THREE.Matrix4(); let i = 0;
    this.lifted.forEach((c, k) => { const { r } = c; c.s += c.v * c.way * (this.alarm && this.alarm !== "fire" ? .15 : 1) * dt; const L = r.to - r.from; if (c.s > r.to) c.s -= L; if (c.s < r.from) c.s += L; const o = c.way * 2.2; m.makeRotationY(r.x ? (c.way > 0 ? 0 : Math.PI) : c.way > 0 ? -Math.PI / 2 : Math.PI / 2); m.scale(new THREE.Vector3(1.2, 1.2, 1.2)); r.x ? m.setPosition(c.s, r.y + .06, r.at + o) : m.setPosition(r.at - o, r.y + .06, c.s); this.liftedCars.setMatrixAt(k, m); }); this.liftedCars.instanceMatrix.needsUpdate = true;
    this.rails.forEach((r, k) => { const L = r.to - r.from + 160, q0 = t * 21 + k * 260; for (const second of [0, 1]) { const q = (q0 + second * L) % (L * 2), way = q < L ? 1 : -1, s = r.from - 80 + (way > 0 ? q : 2 * L - q); for (let j = 0; j < 5; j++) { const a = s - way * j * 14.4, ok = a > r.from && a < r.to; m.makeRotationY(r.x ? 0 : Math.PI / 2); if (ok) r.x ? m.setPosition(a, r.y + .1, r.at) : m.setPosition(r.at, r.y + .1, a); else m.setPosition(0, -90, 0); this.monorails.setMatrixAt(i++, m); } } }); this.monorails.instanceMatrix.needsUpdate = true;
  }

  // ---------- holograms ----------
  makeHolograms() {
    this.holoLight = { value: 1 };
    const make = (geometry, inner, color, extra = "") => new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: this.clock, power: this.holoLight, a: { value: new THREE.Color(inner) }, b: { value: new THREE.Color(color) } },
      vertexShader: `uniform float time;varying vec3 n,v,w;void main(){vec3 p=position;${extra}vec4 q=modelViewMatrix*vec4(p,1.);n=normalMatrix*normal;v=-q.xyz;w=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*q;}`,
      fragmentShader: `uniform float time,power;uniform vec3 a,b;varying vec3 n,v,w;void main(){float f=pow(max(0.,1.-abs(dot(normalize(n),normalize(v)))),1.6);float line=.72+.28*sin(w.y*26.-time*5.);
        float flick=.9+.1*sin(time*23.)*sin(time*7.);gl_FragColor=vec4((a*.12+b*f)*line*flick*power,1.);}` }));
    const d = this.files.people[2], p = this.read(d.p), n = this.read(d.n), g = new THREE.BufferGeometry(), v = new Float32Array(d.count * 3), w = new Float32Array(d.count * 3), o = 16 * d.count * 3;
    for (let i = 0; i < d.count * 3; i++) { v[i] = p[o + i] / 65535 * 3.6 - 1.2; w[i] = n[o + i] / 127; }
    g.setAttribute("position", new THREE.BufferAttribute(v, 3)); g.setAttribute("normal", new THREE.BufferAttribute(w, 3)); g.setIndex(new THREE.BufferAttribute(this.read(d.i), 1));
    this.holoPerson = make(g, "#0a5a78", "#35d6ff"); this.holoPerson.scale.setScalar(6.4); this.holoPerson.position.set(42.5, 44.4, -4);
    this.scene.add(this.holoPerson);
    // only the head of the other hologram, very big
    const cut = [], idx = g.index.array; for (let i = 0; i < idx.length; i += 3) if (v[idx[i] * 3 + 1] > 1.47) cut.push(idx[i], idx[i + 1], idx[i + 2]);
    const headShape = g.clone(); headShape.setIndex(cut);
    this.holoHead = make(headShape, "#3a1a8a", "#c08aff"); this.holoHead.scale.setScalar(38); this.holoHead.position.set(-36, 39.5 - 1.47 * 38, -6); this.scene.add(this.holoHead);
    this.makeAquarium();
    this.koi = [0, 1, 2].map(i => {
      const k = make(this.geometry("koi"), ["#1a3a9a", "#8a1a5a", "#0a6a78"][i], ["#4f8dff", "#ff5aa8", "#4ff0e0"][i], "p.z+=sin(p.x*1.1-time*3.2)*.3*max(0.,2.6-p.x)/4.;");
      k.scale.setScalar([1.15, 1, .85][i]); this.scene.add(k); return k;
    });
  }

  moveHolograms(t) {
    this.holoLight.value = .3 + 1.1 * this.now.night;
    this.holoPerson.rotation.y = Math.sin(t * .35) * .8;
    this.holoHead.rotation.y = Math.sin(t * .22) * .9 + .3; this.moveFish(t);
    this.koi.forEach((k, i) => {
      const a = t * (.2 + i * .04) + i * 2.1, r = 7.5 + i * 1.6;
      k.position.set(-24 + Math.cos(a) * r, 17 + i * 3 + Math.sin(a * 1.7) * 1.1, -4 - Math.sin(a) * r * .8);
      k.rotation.set(0, a + Math.PI / 2, Math.cos(a * 1.7) * .15);
    });
  }

  makeAquarium() {
    const box = new THREE.Mesh(new THREE.BoxGeometry(10.6, 8, 6.4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: this.clock, power: this.holoLight },
      vertexShader: "varying vec3 p,w;void main(){p=position;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}",
      fragmentShader: `uniform float time,power;varying vec3 p,w;void main(){vec3 e=abs(p)/vec3(5.3,4.,3.2);float edge=step(.975,e.x)*step(.965,e.y)+step(.975,e.x)*step(.955,e.z)+step(.965,e.y)*step(.955,e.z);
        float s=sin(p.x*1.7+time*.8+sin(p.z*2.+time))*sin(p.y*2.3-time*.6+sin(p.x*1.3));float light=pow(max(0.,s),5.);
        vec3 c=vec3(.02,.2,.5)+light*vec3(.25,.7,1.)*.5+edge*vec3(.3,.95,1.)*1.6;gl_FragColor=vec4(c*(.45+.6*power),.34+min(edge,1.)*.6);}` }));
    box.position.set(-21.5, 14.2, -5.2); this.scene.add(box); this.aquarium = box; box.renderOrder = 2;
    const g = this.geometry("koi"), P = g.attributes.position.array, c = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) {
      const [x, y, z] = [P[i], P[i + 1], P[i + 2]], spot = Math.sin(x * 2.1 + 1) + Math.sin(z * 5 + x) * .5 + Math.sin(y * 3.3) * .4, fin = x < -2.7 || Math.abs(z) > .75 || y > .95;
      c.set(fin ? [1, .42, .2] : spot > .2 ? [1, .16, .04] : [1, .93, .86], i);
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    const wave = "transformed.z+=sin(transformed.x*1.1-fishTime*6.)*.26*max(0.,2.6-transformed.x)/3.;", m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .35, metalness: .1, emissive: "#ffffff", emissiveIntensity: 1 });
    m.onBeforeCompile = s => { s.uniforms.fishTime = this.clock; s.uniforms.night = this.night; s.vertexShader = "uniform float fishTime;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + wave); s.fragmentShader = "uniform float night;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance=diffuseColor.rgb*(.12+.9*night);"); };
    this.fish = [1.05, .62, .5].map(k => { const f = new THREE.Mesh(g, m); f.scale.setScalar(k); this.scene.add(f); return f; });
  }

  // The big goldfish swims inside, and every 11 seconds it jumps out towards the street
  moveFish(t) {
    const at = (i, t) => {
      const c = this.aquarium.position;
      if (i) { const a = t * (.5 + i * .13) + i * 2.4; return new THREE.Vector3(c.x + Math.cos(a) * 2.9, c.y + Math.sin(a * 1.4) * 2.1, c.z + Math.sin(a) * 1.5); }
      const k = (t % 11) / 11, a = k * Math.PI * 2, out = Math.exp(-Math.pow((k - .5) / .13, 2));
      return new THREE.Vector3(c.x - 2.6 * Math.cos(a) + out * 3, c.y + Math.sin(a * 2) * 1.2 + out * 3.4, c.z + Math.sin(a - Math.PI / 2) * .8 + .8 + out * 11);
    };
    this.fish.forEach((f, i) => { const p = at(i, t), q = at(i, t + .06), d = q.clone().sub(p); f.position.copy(p); f.rotation.set(0, Math.atan2(-d.z, d.x), 0); f.rotateZ(Math.atan2(d.y, Math.hypot(d.x, d.z)) * .8); });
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
    this.rainPower.value = Math.max(Math.max(0, Math.min(1, (this.now.night - .5) / .12)), 1.6 * this.storm);
    this.rain.visible = this.rainPower.value > .02;
    this.rain.material.uniforms.eye.value.copy(camera.position);
  }
}

const GHOST = { drop: 0, lx: 0, lz: 0, height: 1e4, hidden: true };
const STILL = { x: 0, y: 0, turn: 0 };
function seeded(n) { return () => { n = (n * 16807 + 11) % 2147483647; return n / 2147483647; }; }
