// ═══════════════════════════════════════════════════════════
// POST — pós-processamento: cena em HDR → brilho (bloom) em 4 níveis → ACES + correção de cor
// Na qualidade baixa (ou sem WebGL2) a cena vai direto para a tela, como antes.
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const LEVELS = 4;

  class Post {
    constructor(renderer) {
      this.r = renderer;
      this.enabled = false;
      this.supported = renderer.capabilities.isWebGL2;
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.scene = new THREE.Scene();
      this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
      this.quad.frustumCulled = false;
      this.scene.add(this.quad);
      const mk = (uniforms, frag, extra) =>
        new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: "varying vec2 vUv;" + frag, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
      // só o que passa do branco da cena iluminada brilha (areia ao sol fica de fora)
      this.bright = mk({ t: { value: null }, cut: { value: 2.4 } }, `
        uniform sampler2D t; uniform float cut;
        void main(){
          vec3 c = min(texture2D(t, vUv).rgb, vec3(24.0));
          float l = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(c * smoothstep(cut, cut * 1.8, l), 1.0);
        }`);
      this.down = mk({ t: { value: null }, px: { value: new THREE.Vector2() } }, `
        uniform sampler2D t; uniform vec2 px;
        void main(){
          vec3 c = texture2D(t, vUv).rgb * 4.0;
          c += texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb;
          c += texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv + vec2(-px.x, px.y)).rgb;
          gl_FragColor = vec4(c / 8.0, 1.0);
        }`);
      this.up = mk({ t: { value: null }, px: { value: new THREE.Vector2() } }, `
        uniform sampler2D t; uniform vec2 px;
        void main(){
          vec3 c = vec3(0.0);
          c += texture2D(t, vUv + vec2(-2.0, 0.0) * px).rgb + texture2D(t, vUv + vec2(2.0, 0.0) * px).rgb;
          c += texture2D(t, vUv + vec2(0.0, -2.0) * px).rgb + texture2D(t, vUv + vec2(0.0, 2.0) * px).rgb;
          c += 2.0 * (texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb);
          c += 2.0 * (texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv + vec2(-px.x, px.y)).rgb);
          gl_FragColor = vec4(c / 12.0, 1.0);
        }`, { blending: THREE.AdditiveBlending, transparent: true });
      // mesma curva ACES do three.js, para as cores baterem com o modo sem pós
      this.final = mk({ t: { value: null }, b: { value: null }, amount: { value: 0.55 }, exposure: { value: 1 }, hurt: { value: 0 } }, `
        uniform sampler2D t; uniform sampler2D b; uniform float amount; uniform float exposure; uniform float hurt;
        vec3 fit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 d = v * (0.983729 * v + 0.4329510) + 0.238081; return a / d; }
        void main(){
          vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * amount;
          const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
          const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
          c = clamp(O * fit(I * (c * exposure / 0.6)), 0.0, 1.0);
          c = mix(c * 12.92, 1.055 * pow(max(c, 0.0031308), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(vec3(l), c, 1.12 - 0.75 * hurt);                       // saturação (cai com pouca vida)
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);                     // contraste em S
          c *= mix(vec3(0.95, 1.0, 1.06), vec3(1.03, 1.0, 0.95), l);     // sombras frias, luzes quentes
          gl_FragColor = vec4(c, 1.0);
        }`);
    }

    setEnabled(on) {
      this.enabled = on && this.supported;
      // com o pós ligado, o mapeamento de tons acontece só na passada final
      this.r.toneMapping = this.enabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      if (!this.enabled) this._free();
      else this.resize();
    }
    _free() {
      if (this.main) this.main.dispose();
      (this.rt || []).forEach((r) => r.dispose());
      this.main = this.rt = null;
    }
    resize() {
      if (!this.enabled) return;
      this._free();
      const s = this.r.getDrawingBufferSize(new THREE.Vector2());
      const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
      this.main = new THREE.WebGLRenderTarget(s.x, s.y, { ...o, samples: 4 });
      this.rt = [];
      for (let i = 0, w = s.x, h = s.y; i < LEVELS; i++) {
        w = Math.max(1, w >> 1);
        h = Math.max(1, h >> 1);
        this.rt.push(new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: false }));
      }
    }
    _pass(mat, src, dst) {
      mat.uniforms.t.value = src.texture;
      if (mat.uniforms.px) mat.uniforms.px.value.set(1 / src.width, 1 / src.height);
      this.quad.material = mat;
      this.r.setRenderTarget(dst);
      this.r.render(this.scene, this.cam);
    }
    render(scene, camera, hurt) {
      const r = this.r;
      if (!this.enabled) {
        r.render(scene, camera);
        return;
      }
      r.setRenderTarget(this.main);
      r.render(scene, camera);
      const auto = r.autoClear;
      r.autoClear = false;
      this._pass(this.bright, this.main, this.rt[0]);
      for (let i = 1; i < LEVELS; i++) this._pass(this.down, this.rt[i - 1], this.rt[i]);
      for (let i = LEVELS - 1; i > 0; i--) this._pass(this.up, this.rt[i], this.rt[i - 1]);
      const u = this.final.uniforms;
      u.b.value = this.rt[0].texture;
      u.exposure.value = r.toneMappingExposure;
      u.hurt.value = hurt || 0;
      this._pass(this.final, this.main, null);
      r.autoClear = auto;
    }
  }
  window.Post = Post;
})();
