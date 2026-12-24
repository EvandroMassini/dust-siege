// ═══════════════════════════════════════════════════════════
// PARTÍCULAS — até MAX quadros voltados para a câmera desenhados em 2 chamadas (normal e aditiva)
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const MAX = 900;
  const TEX = { soft: 0, smoke: 1, flame: 2, flash: 3 };

  function atlas() {
    const S = 256, c = document.createElement("canvas");
    c.width = c.height = S * 2;
    const g = c.getContext("2d");
    const blob = (x, y, r, v, a) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${v},${v},${v},${a})`);
      gr.addColorStop(0.45, `rgba(${v},${v},${v},${a * 0.5})`);
      gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    blob(128, 128, 124, 255, 1);
    // fumaça: tufos claros em cima e escuros embaixo, para dar volume
    for (let i = 0; i < 70; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 66, y = 128 + Math.sin(a) * d;
      blob(S + 128 + Math.cos(a) * d, y, 22 + rnd() * 34, Math.round(250 - (y - 60) * 0.8 - rnd() * 40), 0.2);
    }
    // chama: gota larga embaixo e fina em cima
    for (let i = 0; i < 60; i++) {
      const k = rnd(), w = (1 - k) * 46;
      blob(128 + (rnd() - 0.5) * 2 * w, S + 196 - k * 140, 16 + (1 - k) * 30, 255, 0.24);
    }
    // clarão do cano: estrela
    g.save();
    g.translate(S + 128, S + 128);
    for (let i = 0; i < 9; i++) {
      g.rotate((Math.PI * 2) / 9 + rnd() * 0.25);
      const L = 60 + rnd() * 58, gr = g.createLinearGradient(0, 0, L, 0);
      gr.addColorStop(0, "rgba(255,255,255,0.9)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, -13);
      g.lineTo(L, 0);
      g.lineTo(0, 13);
      g.fill();
    }
    g.restore();
    blob(S + 128, S + 128, 62, 255, 1);
    const t = new THREE.CanvasTexture(c);
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    return t;
  }

  class Batch {
    constructor(scene, tex, additive) {
      const g = new THREE.InstancedBufferGeometry();
      const q = new THREE.PlaneGeometry(1, 1);
      g.index = q.index;
      g.setAttribute("position", q.attributes.position);
      g.setAttribute("uv", q.attributes.uv);
      const at = (n, s) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(n, a);
        return a;
      };
      this.pos = at("iPos", 3);
      this.dat = at("iDat", 3);
      this.col = at("iCol", 4);
      g.instanceCount = 0;
      this.geo = g;
      const m = new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: null } }]),
        vertexShader: `
          attribute vec3 iPos; attribute vec3 iDat; attribute vec4 iCol;
          varying vec2 vUv; varying vec4 vC; varying float vD;
          void main(){
            float c = cos(iDat.y), s = sin(iDat.y);
            vec4 mv = viewMatrix * vec4(iPos, 1.0);
            mv.xy += mat2(c, s, -s, c) * position.xy * iDat.x;
            vec2 cell = vec2(mod(iDat.z, 2.0), 1.0 - floor(iDat.z / 2.0));
            vUv = (uv + cell) * 0.5; vC = iCol; vD = -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform sampler2D t; uniform vec3 fogColor; uniform float fogDensity;
          varying vec2 vUv; varying vec4 vC; varying float vD;
          void main(){
            vec4 k = texture2D(t, vUv);
            float f = 1.0 - exp(-fogDensity * fogDensity * vD * vD);
            float a = k.a * vC.a * smoothstep(0.1, 0.7, vD); // some ao encostar na câmera
            gl_FragColor = vec4(${additive ? "vC.rgb * k.rgb * (1.0 - f)" : "mix(vC.rgb * k.rgb, fogColor, f)"}, a);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }`,
        transparent: true,
        depthWrite: false,
        fog: true,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      m.uniforms.t.value = tex;
      this.mesh = new THREE.Mesh(g, m);
      this.mesh.frustumCulled = false;
      this.mesh.userData.isFx = true;
      this.mesh.renderOrder = additive ? 6 : 5;
      scene.add(this.mesh);
    }
    fill(list) {
      list.forEach((p, i) => {
        this.pos.setXYZ(i, p.x, p.y, p.z);
        this.dat.setXYZ(i, p.size, p.rot, p.tex);
        this.col.setXYZW(i, p.r, p.g, p.b, p.a);
      });
      this.geo.instanceCount = list.length;
      this.mesh.visible = list.length > 0;
      if (list.length) this.pos.needsUpdate = this.dat.needsUpdate = this.col.needsUpdate = true;
    }
  }

  class Particles {
    constructor(scene) {
      const tex = atlas();
      this.normal = new Batch(scene, tex, false);
      this.add = new Batch(scene, tex, true);
      this.pool = [];
      this.i = 0;
      this._c = new THREE.Color();
      for (let i = 0; i < MAX; i++) this.pool.push({ life: 0 });
    }
    // o: { s0, s1, color, opacity, grav, additive, drag, tex, spin, gain, rot }
    emit(pos, vx, vy, vz, life, o) {
      const p = this.pool[this.i];
      this.i = (this.i + 1) % MAX;
      const c = this._c.setHex(o.color), k = o.gain || (o.additive ? 3 : 1); // gain > 1 alimenta o brilho
      p.x = pos.x; p.y = pos.y; p.z = pos.z;
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.life = p.max = life;
      p.s0 = o.s0; p.s1 = o.s1; p.o = o.opacity;
      p.grav = o.grav || 0; p.drag = o.drag || 0;
      p.r = c.r * k; p.g = c.g * k; p.b = c.b * k;
      p.additive = !!o.additive;
      p.tex = TEX[o.tex] || 0;
      p.spin = o.spin || 0;
      p.rot = o.rot !== undefined ? o.rot : p.tex === 2 ? (Math.random() - 0.5) * 0.7 : Math.random() * 6.283;
    }
    clear() {
      for (const p of this.pool) p.life = 0;
      this.normal.fill([]);
      this.add.fill([]);
    }
    update(dt, cam) {
      const N = [], A = [];
      for (const p of this.pool) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) continue;
        const k = 1 - p.life / p.max;
        if (p.drag) {
          const d = Math.max(0, 1 - p.drag * dt);
          p.vx *= d; p.vy *= d; p.vz *= d;
        }
        p.vy += p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rot += p.spin * dt;
        p.size = p.s0 + (p.s1 - p.s0) * k;
        p.a = p.o * (1 - k * k);
        if (p.additive) A.push(p);
        else {
          p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
          N.push(p);
        }
      }
      N.sort((a, b) => b.d - a.d); // fumaça precisa ser desenhada de trás para a frente
      this.normal.fill(N);
      this.add.fill(A);
    }
  }
  window.Particles = Particles;
})();
