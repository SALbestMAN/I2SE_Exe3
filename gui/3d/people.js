// 3D people. Every pose is stored in a texture, so the graphics card moves them.
const PALETTE = {
  skin: ["#e2b08c", "#d9a27c", "#edc3a4", "#e8b898", "#e6b596", "#efc6aa", "#7a4a32", "#e4b491"],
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

class People {
  static LOOKS = 16;
  static MAX = 40;        // people with the same look

  constructor(scene, data, read) {
    this.meshes = [];
    this.light = { value: 0 };      // light inside the building at night
    for (let look = 0; look < People.LOOKS; look++) {
      const d = data[look % 8], n = d.count;
      if (!d.texture) {
        const p = read(d.p), m = read(d.n), a = new Float32Array(n * 36 * 4);
        for (let i = 0; i < n * 18; i++) for (let k = 0; k < 3; k++) {
          a[i * 4 + k] = p[i * 3 + k] / 65535 * 3.6 - 1.2;
          a[(n * 18 + i) * 4 + k] = m[i * 3 + k] / 127;
        }
        d.texture = new THREE.DataTexture(a, n, 36, THREE.RGBAFormat, THREE.FloatType);
        d.texture.needsUpdate = true;
      }
      const g = new THREE.BufferGeometry(), part = read(d.part), shade = read(d.shade), tab = colorsOf(look), c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const s = Math.pow(shade[i] / 200, 1.5);
        c[i * 3] = tab[part[i]].r * s; c[i * 3 + 1] = tab[part[i]].g * s; c[i * 3 + 2] = tab[part[i]].b * s;
      }
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute("color", new THREE.BufferAttribute(c, 3));
      g.setIndex(new THREE.BufferAttribute(read(d.i), 1));
      const pose = new THREE.InstancedBufferAttribute(new Float32Array(People.MAX * 4), 4);   // frame 1, frame 2, mix, light
      pose.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("pose", pose);
      const change = (shader, color) => {
        shader.uniforms.poses = { value: d.texture };
        shader.uniforms.indoor = this.light;
        shader.vertexShader = "uniform sampler2D poses;attribute vec4 pose;varying float vLit;\n" + shader.vertexShader
          .replace("#include <beginnormal_vertex>", `vec3 objectNormal=mix(texelFetch(poses,ivec2(gl_VertexID,18+int(pose.x)),0).xyz,texelFetch(poses,ivec2(gl_VertexID,18+int(pose.y)),0).xyz,pose.z);`)
          .replace("#include <begin_vertex>", `vLit=pose.w;vec3 transformed=mix(texelFetch(poses,ivec2(gl_VertexID,int(pose.x)),0).xyz,texelFetch(poses,ivec2(gl_VertexID,int(pose.y)),0).xyz,pose.z);`);
        if (color) shader.fragmentShader = "uniform float indoor;varying float vLit;\n" + shader.fragmentShader
          .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.62)*vLit*indoor;");
      };
      const material = new THREE.MeshLambertMaterial({ vertexColors: true });
      material.onBeforeCompile = s => change(s, true);
      material.customProgramCacheKey = () => "people";
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      depth.onBeforeCompile = s => change(s, false);
      const mesh = new THREE.InstancedMesh(g, material, People.MAX);
      mesh.customDepthMaterial = depth;
      mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      this.meshes.push(mesh);
    }
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0);
    this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
  }

  begin() { for (const m of this.meshes) m.count = 0; }

  // x, y (height), z, angle. step: how far this person walked. pose: "walk", "stand" or "phone"
  add(look, x, y, z, angle, pose, step, light, size = 1) {
    const mesh = this.meshes[look % People.LOOKS], i = mesh.count;
    if (i >= People.MAX) return;
    mesh.count++;
    this.q.setFromAxisAngle(this.up, angle);
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(size * .7, size * .7, size * .7));
    mesh.setMatrixAt(i, this.m);
    let a = 16, b = 16, mix = 0;
    if (pose === "phone") a = b = 17;
    if (pose === "walk") { const f = ((step * 13.5) % 16 + 16) % 16; a = Math.floor(f); b = (a + 1) % 16; mix = f - a; }
    mesh.geometry.attributes.pose.setXYZW(i, a, b, mix, light);
  }

  end() {
    for (const m of this.meshes) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      m.geometry.attributes.pose.needsUpdate = true;
    }
  }
}
