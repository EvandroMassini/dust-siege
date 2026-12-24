// ═══════════════════════════════════════════════════════════
// METRÔ ABANDONADO — estação subterrânea "Aurora"
// Saguão ao sul (+Z, piso 2,9 m), três plataformas (1,1 m) com duas vias entre elas (0 m) e área técnica ao norte (-Z).
// Um trem parado de portas abertas liga as plataformas; túneis e corredores de serviço nas pontas fecham o circuito.
// ═══════════════════════════════════════════════════════════
(function () {
"use strict";
const PL = 1.1, HALL = 2.9, TOP = 7.2; // piso das plataformas, do saguão e altura do teto
const FLUO = 0xd6ffe4, AMBER = 0xff9a3c, ALARM = 0xff2a18, SKY = 0xa8c8ff;
const { canvas, rng } = window.ArenaKit;

class Metro extends window.Arena {
  materials() {
    const env = this._environment(0x0c1412, [FLUO, FLUO, AMBER]), M = this.mats, rnd = rng(41);
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, envMap: env, ...o });
    const speck = (g, S, n, lo, hi, a, max) => {
      for (let i = 0; i < n; i++) {
        const v = lo + rnd() * (hi - lo);
        g.fillStyle = `rgba(${v},${v},${v},${a})`;
        g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * max, 1 + rnd() * max);
      }
    };
    const grime = (g, S, n, a) => {
      for (let i = 0; i < n; i++) {
        const x = rnd() * S, y = rnd() * S, L = 40 + rnd() * 220, gr = g.createLinearGradient(0, y, 0, y + L);
        gr.addColorStop(0, "rgba(52,44,28,0)");
        gr.addColorStop(0.25, `rgba(52,44,28,${a * rnd()})`);
        gr.addColorStop(1, "rgba(52,44,28,0)");
        g.fillStyle = gr;
        g.fillRect(x, y, 2 + rnd() * 9, L);
      }
    };

    // azulejo branco assentado em amarração, com peças quebradas
    const S = 512, T = 1024, NX = 16, NY = 32, [tc, tg] = canvas(T, T);
    tg.fillStyle = "#5d6259";
    tg.fillRect(0, 0, T, T);
    for (let y = 0; y < NY; y++)
      for (let x = 0; x < NX; x++) {
        const v = 200 + rnd() * 34, off = y % 2 ? T / NX / 2 : 0;
        tg.fillStyle = rnd() < 0.012 ? "#8a877a" : `rgb(${v},${v + 3},${v - 6})`;
        for (const w of [0, -T]) tg.fillRect(x * (T / NX) + off + w + 1.5, y * (T / NY) + 1.5, T / NX - 3, T / NY - 3);
      }
    grime(tg, T, 170, 0.5);
    M.tile = std({
      map: this._tex(tc, true),
      normalMap: this._normal(1024, (u, v) => {
        const r = v * NY, c = u * NX + (Math.floor(r) % 2 ? 0.5 : 0), e = Math.min(r % 1, 1 - (r % 1), 2 * Math.min(c % 1, 1 - (c % 1)));
        return Math.min(1, e / 0.12);
      }, 1.4),
      roughness: 0.28, metalness: 0, envMapIntensity: 0.8,
    });

    // granilite encerado do piso
    const [fc, fg] = canvas(S, S);
    fg.fillStyle = "#7d8079";
    fg.fillRect(0, 0, S, S);
    speck(fg, S, 15000, 60, 190, 0.45, 2.4);
    grime(fg, S, 22, 0.35);
    fg.fillStyle = "rgba(30,32,28,.75)";
    for (const k of [0, S / 2]) {
      fg.fillRect(k, 0, 2, S);
      fg.fillRect(0, k, S, 2);
    }
    M.floor = std({ map: this._tex(fc, true), roughness: 0.34, metalness: 0, envMapIntensity: 0.9 });

    const [cc, cg] = canvas(S, S);
    cg.fillStyle = "#8b8d86";
    cg.fillRect(0, 0, S, S);
    speck(cg, S, 9000, 90, 170, 0.3, 3);
    grime(cg, S, 50, 0.6);
    cg.fillStyle = "rgba(30,30,28,.5)";
    cg.fillRect(0, 0, S, 3);
    cg.fillRect(0, 0, 3, S);
    M.concrete = std({ map: this._tex(cc, true), roughness: 0.88, envMapIntensity: 0.25 });

    // brita da via
    const [bc, bg] = canvas(S, S);
    bg.fillStyle = "#26251f";
    bg.fillRect(0, 0, S, S);
    speck(bg, S, 14000, 30, 105, 0.8, 7);
    M.ballast = std({ map: this._tex(bc, true), roughness: 0.95, envMapIntensity: 0.15 });

    M.metal = std({ roughness: 0.4, metalness: 0.55, envMapIntensity: 0.9 });
    M.wood = this._pbr("assets/textures/pbr/weathered_planks_diff_1k.jpg", 0.8, "assets/textures/pbr/weathered_planks_nor_gl_1k.jpg", 0.9);
    M.wood.color.setScalar(2);
    const glow = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), fog: false });
    M.fluo = glow(FLUO, 3.6);
    M.dim = glow(FLUO, 0.25);
    M.flick = glow(FLUO, 3.6);
    M.amber = glow(AMBER, 4);
    M.alarm = glow(ALARM, 5);
    M.sky = glow(0x7fa4d8, 0.9);
  }

  // ───────── peças ─────────
  // parede sólida de azulejo, com rodapé e faixa colorida da linha
  _wall(x0, z0, x1, z1, y0, y1, mat, tint) {
    this.box(x0, y0, z0, x1, y1, z1, mat || this.mats.tile, 4, tint || 0xb4b8a8, { ao: 0.5, cast: false });
  }
  _tube(x0, z0, x1, z1, y, mat) {
    const M = this.mats;
    this._deco(x0 - 0.06, y + 0.05, z0 - 0.06, x1 + 0.06, y + 0.15, z1 + 0.06, M.metal, 0x3a403c);
    this._deco(x0, y, z0, x1, y + 0.05, z1, mat);
  }
  _pillar(x, z, y) {
    const M = this.mats;
    this.box(x - 0.45, y, z - 0.45, x + 0.45, TOP, z + 0.45, M.tile, 4, 0xd8dccc, { ao: 0.7 });
    this._deco(x - 0.48, y, z - 0.48, x + 0.48, y + 0.3, z + 0.48, M.metal, 0x2a302c);
    this._deco(x - 0.47, y + 2.3, z - 0.47, x + 0.47, y + 2.55, z + 0.47, M.metal, 0x1f7a5a);
  }
  // painel com texto (placas, mapas e cartazes); face voltada para n = [nx, nz]
  _sign(x, y, z, w, h, n, draw, lit) {
    const [c, g] = canvas(512, Math.max(32, Math.round((512 * h) / w)));
    draw(g, c.width, c.height);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = this.aniso;
    const mat = lit ? new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(lit, lit, lit) }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = Math.atan2(n[0], n[1]);
    this._add(m);
  }
  _bench(x, z, y) {
    this._deco(x - 1.1, y + 0.4, z - 0.25, x + 1.1, y + 0.48, z + 0.25, this.mats.wood, 0xd8b080, true);
    for (const o of [-0.9, 0.9]) this._deco(x + o - 0.05, y, z - 0.22, x + o + 0.05, y + 0.4, z + 0.22, this.mats.metal, 0x3a4440, true);
    this.world.addSolid(x - 1.1, y, z - 0.25, x + 1.1, y + 0.48, z + 0.25);
  }
  // máquina de bebidas ou bilhetes; f = lado da frente em z
  _machine(x, z, y, f, tint, on) {
    const M = this.mats, a = z + f * 0.4;
    this.box(x - 0.55, y, z - 0.4, x + 0.55, y + 2, z + 0.4, M.metal, 2, tint);
    this._deco(x - 0.42, y + 0.8, Math.min(a, a + f * 0.02), x + 0.42, y + 1.75, Math.max(a, a + f * 0.02), on ? M.flick : M.metal, 0x101614);
    this._deco(x - 0.42, y + 0.2, Math.min(a, a + f * 0.03), x + 0.42, y + 0.42, Math.max(a, a + f * 0.03), M.metal, 0x0c100e);
  }
  _rubble(x, z, y, r, h, seed) {
    const rnd = rng(seed), m4 = [];
    for (let i = 0; i < 26; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, s = (0.25 + rnd() * 0.75) * (1.2 - d / r / 1.6);
      m4.push([x + Math.cos(a) * d, y + h * (1 - d / r) * rnd(), z + Math.sin(a) * d, s, rnd() * 3, rnd() * 3]);
    }
    if (!this._rockGeo) {
      this._rockGeo = new THREE.DodecahedronGeometry(0.8, 0);
      this._rockMat = new THREE.MeshStandardMaterial({ color: 0x6a6c66, roughness: 0.95, flatShading: true });
    }
    const im = new THREE.InstancedMesh(this._rockGeo, this._rockMat, m4.length), o = new THREE.Object3D();
    m4.forEach((k, i) => {
      o.position.set(k[0], k[1], k[2]);
      o.rotation.set(k[4], k[5], 0);
      o.scale.set(k[3] * 1.3, k[3], k[3]);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    im.castShadow = im.receiveShadow = true;
    im.frustumCulled = false;
    this._add(im);
    this.world.addSolid(x - r * 0.72, y, z - r * 0.72, x + r * 0.72, y + h, z + r * 0.72);
  }

  // ───────── traçado ─────────
  build() {
    const M = this.mats, W = this.world;
    this.playerSpawn = { x: 0, z: 42, yaw: 0 };
    this.sparks = [];

    const gg = new THREE.PlaneGeometry(102, 96).rotateX(-Math.PI / 2), gp = gg.attributes.position;
    for (let i = 0; i < gp.count; i++) gg.attributes.uv.setXY(i, gp.getX(i) / 4, gp.getZ(i) / 4);
    gg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(gp.count * 3).fill(1), 3));
    const ground = new THREE.Mesh(gg, M.ballast);
    ground.receiveShadow = true;
    this._add(ground);

    // pisos: três plataformas, área norte e saguão
    const slab = (x0, z0, x1, z1, y) => this.box(x0, 0, z0, x1, y, z1, M.floor, 2.4, 0xffffff, { walk: true, ao: 0.6 });
    slab(-40, 10, 40, 22, PL);
    slab(-40, -6, 40, 4, PL);
    slab(-40, -46, 40, -12, PL);
    slab(-49, 26.8, 49, 46, HALL);
    // faixa tátil amarela e borda branca
    for (const [z, s] of [[10, 1], [4, -1], [-6, 1], [-12, -1]]) {
      const a = z + s * 0.55, b = z + s * 1.0;
      this._deco(-40, PL, Math.min(a, b), 40, PL + 0.012, Math.max(a, b), M.metal, 0xd8a820);
      this._deco(-40, PL - 0.18, Math.min(z, z + s * 0.14) - (s > 0 ? 0.01 : 0), 40, PL + 0.01, Math.max(z, z + s * 0.14) + (s < 0 ? 0.01 : 0), M.concrete, 0xffffff);
    }

    // paredes externas e maciços entre os ambientes
    this._wall(-51, 46, 51, 48, 0, TOP);
    this._wall(-51, -14, -49, 46, 0, TOP, M.concrete);
    this._wall(49, -14, 51, 46, 0, TOP, M.concrete);
    this._wall(-42.3, -48, 42.3, -46, 0, TOP);
    for (const s of [-1, 1]) {
      const X = (a, b) => [Math.min(a * s, b * s), Math.max(a * s, b * s)];
      let [a, b] = X(40, 51);
      this._wall(a, -48, b, -12, 0, TOP, M.concrete); // fecha a lateral da área norte
      [a, b] = X(40, 42.3);
      this._wall(a, -6, b, 4, 0, TOP);
      this._wall(a, 10, b, 26.8, 0, TOP);
      for (const [z0, z1] of [[-12, -6], [4, 10]]) {
        this._wall(a, z0, b, z1, 4.9, TOP, M.concrete, 0x9a9c94); // boca do túnel
        for (const e of [a - 0.03, b]) this._deco(e, 4.9, z0, e + 0.03, 5.15, z1, M.metal, 0xc8a020);
      }
      // corredor de serviço: desce do saguão até o túnel
      [a, b] = X(42.3, 49);
      this.stairs(a, 14, b, 26.8, "+z", HALL, 13, M.concrete, 0xc8cac2);
      this._wall(a, 26.3, b, 26.8, 5.8, TOP);
      this.box(...[a, 5.8, -12], ...[b, 6.1, 26.3], M.concrete, 3, 0x7a7c74, { ao: 1, cast: false });
    }

    // entre saguão e plataforma sul: maciço com três escadarias
    const wells = [[-29, -22], [-4, 4], [22, 29]];
    let x = -40;
    for (const [a, b] of [...wells, [40, 40]]) {
      if (a > x) {
        this._wall(x, 22, a, 26.8, 0, TOP);
        this._deco(x, HALL + 2.6, 26.8, a, HALL + 2.95, 26.83, M.metal, 0x1f7a5a);
      }
      x = b;
    }
    for (const [a, b] of wells) {
      this.stairs(a, 22, b, 26.8, "+z", HALL, 8, M.floor, 0xe4e6de, PL);
      // corrimão central e amarelos nas laterais
      const c = (a + b) / 2;
      for (let i = 0; i < 6; i++) this._deco(c - 0.04, PL + 0.1 + i * 0.33, 22.4 + i * 0.8, c + 0.04, PL + 1.15 + i * 0.33, 22.5 + i * 0.8, M.metal, 0xb8bcb8, true);
    }

    this._hall();
    this._platforms();
    this._trains();
    this._north();
    this._ceiling();
    this._merge();
    this._drops();

    W.buildNav();
    this._points(
      [[0, 34], [-20, 34], [20, 34], [-44, 36], [44, 36], [-30, 16], [0, 14], [30, 16], [-20, 7], [2, 7], [24, 7], [-34, -1], [-15, 0], [6, -3], [32, 0], [-30, -9], [6, -9], [46, 7], [-46, 7], [46, -1], [-46, -1], [46, 18], [-46, 18], [-32, -17], [0, -18], [30, -18], [-26, -36], [0, -34], [27, -33], [-8, -42], [36, -42]],
      [[47, 7], [47, -9], [-47, 7], [-47, -9], [46, -2], [-46, -2], [-34, -40], [-20, -42], [-18, -29], [-6, -42], [6, -40], [10, -29], [18, -29], [37, -28], [36, -43], [17, -43]],
    );
  }

  _hall() {
    const M = this.mats, y = HALL;
    for (const px of [-34, -17, 17, 34]) for (const z of [31, 40]) this._pillar(px, z, y);
    // divisórias que separam as salas laterais, com passagem
    for (const s of [-1, 1]) {
      const a = Math.min(38 * s, 38.5 * s), b = a + 0.5;
      this._wall(a, 26.8, b, 32, 0, TOP);
      this._wall(a, 36, b, 46, 0, TOP);
      this._wall(a, 32, b, 36, y + 2.7, TOP);
    }
    // catracas com quatro passagens
    for (let x = -13; x <= 13; x += 1) {
      if (Math.abs(Math.abs(x) - 3.5) < 1.6 || Math.abs(Math.abs(x) - 9.5) < 1.6) continue;
      this.box(x - 0.16, y, 33.2, x + 0.16, y + 1.05, 34.8, M.metal, 2, 0x9aa49e);
      this._deco(x - 0.1, y + 1.05, 33.5, x + 0.1, y + 1.08, 33.8, Math.round(x) % 3 ? M.dim : M.alarm);
      this._deco(x - 0.5, y + 0.75, 33.98, x + 0.5, y + 0.8, 34.02, M.metal, 0xc8ccc8, true);
    }
    // bilheteria e quiosque
    this.box(-31, y, 43, -22, y + 1.1, 46, M.metal, 2, 0x1f5a48);
    this.box(-31, y + 2.5, 43, -22, y + 3.1, 46, M.metal, 2, 0x1f5a48, { ao: 1 });
    this.box(-31, y + 1.1, 45, -22, y + 2.5, 46, M.tile, 2, 0x8a9088);
    for (const x of [-31, -26.6, -22.2]) this._deco(x, y + 1.1, 43, x + 0.2, y + 2.5, 43.2, M.metal, 0x2a302c);
    this._sign(-26.5, y + 2.8, 42.97, 8, 0.5, [0, -1], (g, w, h) => this._text(g, w, h, "BILHETES", "#0d3a2c", "#e8fff2"), 1.6);
    this.box(23, y, 38, 28, y + 1.1, 41, M.metal, 2, 0x7a3a24);
    this.box(22.7, y + 2.5, 37.7, 28.3, y + 2.8, 41.3, M.metal, 2, 0x8a4228, { ao: 1 });
    for (const [x, z] of [[23, 38], [27.8, 38], [23, 40.8], [27.8, 40.8]]) this._deco(x, y + 1.1, z, x + 0.2, y + 2.5, z + 0.2, M.metal, 0x2a302c, true);
    this._sign(25.5, y + 2.65, 37.67, 4, 0.28, [0, -1], (g, w, h) => this._text(g, w, h, "CAFÉ  •  JORNAIS", "#3a160a", "#ffe2b8"), 1.4);
    [-12, -10.6, 11, 12.4].forEach((x, i) => this._machine(x, 45.5, y, -1, [0x2c5f9e, 0x9a2c24, 0x1f7a5a, 0x2c5f9e][i], i % 2 === 0));
    for (const [x, z] of [[-8, 29], [8, 29], [-20, 36.5], [31, 34]]) this._bench(x, z, y);
    // grades fechadas nas saídas
    for (const x of [-6, 6]) {
      for (let k = 0; k < 14; k++) this._deco(x - 3, y + k * 0.24, 45.9, x + 3, y + k * 0.24 + 0.17, 46, M.metal, 0x59625c);
      this._sign(x, y + 3.7, 45.95, 3.2, 0.5, [0, -1], (g, w, h) => this._text(g, w, h, "SAÍDA  FECHADA", "#5a1008", "#ffe8e0"), 1.6);
    }
    this._map(-19.5, y + 1.7, 26.84, [0, 1]);
    this._map(14, y + 1.7, 26.84, [0, 1]);
    for (const [x, a, b] of [[-25.5, "PLATAFORMAS", "1  •  2"], [0, "PLATAFORMAS", "1  •  2"], [25.5, "PLATAFORMAS", "1  •  2"]]) {
      this._sign(x, y + 3.2, 26.95, 5.4, 0.75, [0, 1], (g, w, h) => this._text(g, w, h, a + "   " + b, "#0d3a2c", "#e8fff2"), 1.7);
    }
    for (const [x, z] of [[-42, 30], [43, 41], [15, 37], [-13, 38.5]]) this._crateAt(x, z, 1.4, 1.2, y);
    this._barrierAt(0, 38, y);
    this._barrierAt(-7, 39.5, y);
    this._barrierAt(8, 38.5, y);
  }

  _platforms() {
    const M = this.mats, y = PL;
    for (let x = -34; x <= 34; x += 8.5) {
      this._pillar(x, 16.5, y);
      this._pillar(x, -18, y);
    }
    for (let x = -30; x <= 32; x += 12.4) this._pillar(x, -1, y);
    for (const [x, z] of [[-26, 21], [-12, 21], [12, 21], [33, 21], [-24, -1], [13, -1], [-9, -13.9], [22, -13.9]]) this._bench(x, z, y);
    [[-16, 21.5, -1, 0x9a2c24, true], [-14.7, 21.5, -1, 0x2c5f9e, false], [16, 21.5, -1, 0x1f7a5a, true], [-10, -23.5, 1, 0x2c5f9e, true], [18, -23.5, 1, 0x9a2c24, false]].forEach((m) => this._machine(m[0], m[1], y, m[2], m[3], m[4]));
    // nome da estação, cartazes e mapas
    const name = (g, w, h) => {
      this._text(g, w, h, "AURORA", "#0f4a38", "#f0fff6");
      g.fillStyle = "#d8a820";
      g.fillRect(0, h * 0.9, w, h * 0.1);
    };
    for (const x of [-34, -8, 9, 36]) this._sign(x, y + 2.9, 21.96, 5, 0.9, [0, -1], name, 1.2);
    for (const x of [-18, 9, 34]) this._sign(x, y + 2.9, -23.96, 5, 0.9, [0, 1], name, 1.2);
    for (const x of [-20, 10]) this._sign(x, y + 3.2, -1.1, 4, 0.7, [0, -1], name, 1.2), this._sign(x, y + 3.2, -0.9, 4, 0.7, [0, 1], name, 1.2);
    for (const x of [-20, 10]) for (const o of [-1.8, 1.8]) this._deco(x + o - 0.03, y + 3.5, -1.04, x + o + 0.03, TOP, -0.96, M.metal, 0x3a403c);
    this._map(-19.6, y + 1.7, 21.95, [0, -1]);
    this._map(5.5, y + 1.7, -23.95, [0, 1]);
    [[-36.5, 21.95, -1, 3], [19.5, 21.95, -1, 9], [36.5, 21.95, -1, 15], [-14.5, -23.95, 1, 21], [13.5, -23.95, 1, 27], [37, -23.95, 1, 33]].forEach((p) => this._poster(p[0], y + 1.55, p[1], p[2], p[3]));
    for (const [x, z] of [[-6, 12.6], [27, 13], [-36, 13], [21, 2], [-11, -4], [-33, -14.5], [28, -20.5], [3, -15]]) this._crateAt(x, z, 1.4, 1.2, y);
    for (const [x, z] of [[8, 12.4], [-16, 13], [-3, -4.4], [34, -4], [14, -15.5], [-17, -21]]) this._barrierAt(x, z, y);

    // trilhos, dormentes e canaletas
    for (const z of [7, -9]) {
      for (const o of [-0.8, 0.8]) this._deco(-49, 0.12, z + o - 0.05, 49, 0.26, z + o + 0.05, M.metal, 0x9a8f84);
      for (let x = -48.5; x < 49; x += 1.4) this._deco(x, 0, z - 1.5, x + 0.4, 0.12, z + 1.5, M.wood, 0x6a5a48);
    }
    // escadas de emergência entre via e plataformas
    const steps = (x0, x1, z0, z1) => {
      const m = (z0 + z1) / 2;
      this.stairs(x0, m + 0.35, x1, z1, "+z", y, 4, M.metal, 0xb89a30);
      this.stairs(x0, z0, x1, m - 0.35, "-z", y, 4, M.metal, 0xb89a30);
    };
    // bordas em metros inteiros: cada célula da malha de navegação guarda uma só altura
    steps(-38, -33, 4, 10);
    steps(25, 30, 4, 10);
    for (const x of [-30, -11, 2]) steps(x, x + 5, -12, -6);
    steps(35, 39, -12, -6);
  }

  _trains() {
    const M = this.mats, T = 4.35, R = 4.7;
    // trem de portas abertas: piso rente às duas plataformas
    const car = (x0, x1, ends) => {
      this.box(x0, 0.35, 4, x1, PL, 10, M.metal, 2.4, 0x59625e, { walk: true, ao: 0.8 });
      this.box(x0, T, 4.2, x1, R, 9.8, M.metal, 3, 0xb0b8b2, { ao: 1 });
      const L = x1 - x0, doors = [L / 6, L / 2, (L * 5) / 6].map((d) => x0 + d);
      for (const [z0, z1, f] of [[4.2, 4.35, 4.17], [9.65, 9.8, 9.83]]) {
        let a = x0;
        for (const d of [...doors, x1 + 1.5]) {
          const b = Math.min(x1, d - 1.5);
          if (b > a) {
            this.box(a, PL, z0, b, PL + 1.0, z1, M.metal, 3, 0xc4ccc6);
            this.box(a, PL + 2.15, z0, b, T, z1, M.metal, 3, 0xc4ccc6, { ao: 1 });
            for (const e of [a, b - 0.12]) this.box(e, PL + 1, z0, e + 0.12, PL + 2.15, z1, M.metal, 3, 0x8a948e, { ao: 1 });
            this._deco(a, PL + 0.55, Math.min(f, z0), b, PL + 0.8, Math.max(f, z1), M.metal, 0x1f7a5a);
            // bancos sob as janelas
            const s = z0 < 7 ? [z1, z1 + 0.5] : [z0 - 0.5, z0];
            if (b - a > 1.6) this.box(a + 0.2, PL, s[0], b - 0.2, PL + 0.45, s[1], M.metal, 2, 0xb0602a);
          }
          a = d + 1.5;
        }
        for (const d of doors) this.box(d - 1.5, PL + 2.6, z0, d + 1.5, T, z1, M.metal, 3, 0xc4ccc6, { ao: 1 });
      }
      for (const [x, open] of ends) {
        for (const [z0, z1] of open ? [[4.2, 5.6], [8.4, 9.8]] : [[4.2, 9.8]]) this.box(x - 0.08, PL, z0, x + 0.08, T, z1, M.metal, 3, 0xa8b0aa);
        if (open) this.box(x - 0.08, PL + 2.5, 5.6, x + 0.08, T, 8.4, M.metal, 3, 0xa8b0aa, { ao: 1 });
      }
      for (const d of doors) for (const z of [5.9, 8.1]) this._deco(d - 1.5, PL, z - 0.025, d - 1.45, T, z + 0.025, M.metal, 0xd8c040);
      for (let x = x0 + 1.5; x < x1 - 2; x += 3.4) this._tube(x, 6.9, x + 1.8, 7.1, T - 0.17, Math.round(x) % 3 ? M.fluo : M.flick);
      for (let x = x0 + 2.5; x < x1; x += 5) for (const z of [6.2, 7.8]) this._wheel(x, z);
    };
    car(-31, -9.2, [[-31, false], [-9.2, true]]);
    car(-8.2, 13.6, [[-8.2, true], [13.6, false]]);
    this.box(-9.2, 0.6, 5.6, -8.2, PL, 8.4, M.metal, 2, 0x3a403c, { walk: true });
    for (const z of [5.45, 8.4]) this.box(-9.2, PL, z, -8.2, T, z + 0.15, M.metal, 2, 0x262c28);
    // cabine: faróis e destino
    for (const z of [5, 9]) this._deco(13.68, 1.5, z - 0.25, 13.72, 1.75, z + 0.25, M.amber);
    this._deco(13.68, 2.4, 4.9, 13.71, 3.5, 9.1, M.metal, 0x0c1210);
    this._sign(13.73, 3.85, 7, 3, 0.45, [1, 0], (g, w, h) => this._text(g, w, h, "FORA DE SERVIÇO", "#0a0a08", "#ffb040"), 1.8);

    // trem queimado bloqueando parte da outra via
    this.box(10, 0.4, -11.5, 33, 4.5, -6.5, M.concrete, 3, 0x3a332c);
    for (let x = 11.5; x < 32; x += 3.4) for (const z of [-11.53, -6.5]) this._deco(x, 2.1, z, x + 2.1, 3.3, z + 0.03, M.metal, 0x050505);
    this._deco(10, 1.5, -6.49, 33, 1.75, -6.46, M.metal, 0x5a3a24);
    for (let x = 12; x < 33; x += 4) for (const z of [-9.8, -8.2]) this._wheel(x, z);
  }
  _wheel(x, z) {
    const g = this._wheelGeo || (this._wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.14, 14).rotateX(Math.PI / 2));
    const m = new THREE.Mesh(g, this._wheelMat || (this._wheelMat = new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.6, metalness: 0.5 })));
    m.position.set(x, 0.5, z);
    this._add(m);
  }

  _north() {
    const M = this.mats, y = PL;
    // parede da plataforma norte com três passagens
    for (const [a, b] of [[-40, -30], [-24, -3], [3, 22], [28, 40]]) this._wall(a, -24.6, b, -24, y, TOP);
    for (const [a, b] of [[-30, -24], [-3, 3], [22, 28]]) this._wall(a, -24.6, b, -24, y + 3, TOP);
    // divisórias entre sala técnica, átrio e área desabada
    for (const x of [-13, 13]) {
      this._wall(x - 0.25, -46, x + 0.25, -38, y, TOP, M.concrete);
      this._wall(x - 0.25, -34, x + 0.25, -24.6, y, TOP, M.concrete);
      this._wall(x - 0.25, -38, x + 0.25, -34, y + 2.9, TOP, M.concrete);
    }
    // sala técnica: transformadores, geradores e tubulação
    for (const [x, z] of [[-37, -30], [-37, -36], [-20, -31], [-20, -43]]) {
      this.box(x - 1.5, y, z - 1, x + 1.5, y + 2.3, z + 1, M.metal, 2, 0x4a6a5c);
      for (let k = -1.2; k < 1.3; k += 0.3) this._deco(x + k, y + 0.3, z - 1.12, x + k + 0.08, y + 2, z + 1.12, M.metal, 0x3a5448, true);
      this._deco(x - 0.2, y + 1.7, z + 1.12, x + 0.2, y + 1.95, z + 1.15, M.alarm);
    }
    for (const z of [-27, -33, -39]) this._deco(-40, 5.6, z, -13.3, 5.9, z + 0.3, M.metal, 0x8a4a30);
    for (const x of [-39.5, -31]) this._deco(x, 5.2, -46, x + 0.35, 5.55, -24.6, M.metal, 0x5a6a64);
    this._placeProps([["prop_generator", -29, -41, 0, 1.5, y], ["prop_generator", -28, -31, 1.57, 1.5, y]]);
    // átrio com quiosque central e saída soterrada
    this.box(-2, y, -36, 2, y + 1.15, -32.5, M.metal, 2, 0x1f5a48);
    this.box(-2.3, y + 2.6, -36.3, 2.3, y + 2.9, -32.2, M.metal, 2, 0x26705a, { ao: 1 });
    for (const [x, z] of [[-2, -36], [1.8, -36], [-2, -32.7], [1.8, -32.7]]) this._deco(x, y + 1.15, z, x + 0.2, y + 2.6, z + 0.2, M.metal, 0x2a302c, true);
    this._sign(0, y + 2.75, -32.17, 3.6, 0.28, [0, 1], (g, w, h) => this._text(g, w, h, "INFORMAÇÕES", "#0d3a2c", "#e8fff2"), 1.6);
    for (const [px, pz] of [[-8, -30], [8, -30], [-8, -40], [8, -40]]) this._pillar(px, pz, y);
    this._rubble(0, -44, y, 3.2, 2.6, 5);
    this._map(-10, y + 1.7, -24.65, [0, -1]);
    // área desabada, com luz de fora entrando pelo buraco
    this._rubble(27, -36, y, 4.2, 2.2, 9);
    this._rubble(19, -42.5, y, 2.4, 1.6, 13);
    this._rubble(35.5, -31, y, 2.2, 1.5, 17);
    this._rubble(33, -43, y, 2, 1.2, 25);
    for (const [x, z, r] of [[23, -31, 0.5], [31, -40, -0.4]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x5a4a3c, roughness: 0.8, metalness: 0.3 }));
      b.position.set(x, y + 2.9, z);
      b.rotation.set(0.62, r, 0);
      b.castShadow = true;
      this._add(b);
    }
    for (const [x, z] of [[-24, -36], [-33, -44], [-16, -27.5], [9.5, -35], [-10.5, -44], [17, -31], [37, -38], [6, -27]]) this._crateAt(x, z, 1.4, 1.25, y);
    this._barrierAt(-5, -28, y);
    this._barrierAt(22, -28, y);
    this.sparks.push({ x: -24, y: 5.5, z: -39, t: 2 }, { x: 22, y: 4.6, z: -9, t: 4 });
  }

  _ceiling() {
    const M = this.mats, hole = [20.5, -42, 33.5, -30];
    // não projeta sombra: a luz de cima faz o papel da iluminação geral da estação
    const roof = (x0, z0, x1, z1) => this.box(x0, TOP, z0, x1, TOP + 0.6, z1, M.concrete, 4, 0x6c6e68, { ao: 1, cast: false });
    roof(-51, hole[3], 51, 48);
    roof(-51, -48, 51, hole[1]);
    roof(-51, hole[1], hole[0], hole[3]);
    roof(hole[2], hole[1], 51, hole[3]);
    for (let x = -38; x <= 38; x += 9.5) this._deco(x - 0.35, TOP - 0.55, -24, x + 0.35, TOP, 22, M.concrete, 0x84867e);
    for (let z = 29; z < 46; z += 5.5) this._deco(-38, TOP - 0.4, z - 0.25, 38, TOP, z + 0.25, M.concrete, 0x84867e);
    // poço do desabamento até o céu
    const [a, z0, b, z1] = hole;
    for (const w of [[a - 1, z0, a, z1], [b, z0, b + 1, z1], [a, z0 - 1, b, z0], [a, z1, b, z1 + 1]]) this._deco(w[0], TOP, w[1], w[2], 13, w[3], M.concrete, 0x5a4a3a);
    this._deco(a - 1, 13, z0 - 1, b + 1, 13.1, z1 + 1, M.sky);
    this._cone(27, 13, -36, SKY, 12.4, 6.6);

    // luminárias: acesas, apagadas e com defeito
    const rnd = rng(61), row = (z, y, x0, x1, step, amp) => {
      for (let x = x0; x < x1; x += step) {
        const k = rnd();
        this._tube(x, z - 0.09, x + amp, z + 0.09, y, k < 0.4 ? M.fluo : k < 0.52 ? M.flick : M.dim);
      }
    };
    for (const z of [12, 20, 1.5, -4, -14.5, -21.5]) row(z, 6.2, -37, 37, 4.75, 2.4);
    for (const z of [31.8, 37.3, 42.8]) row(z, 6.5, -35, 35, 5, 2.6);
    row(-29, 6.4, -11, 11, 5, 2.4);
    row(-39, 6.4, -11, 11, 5, 2.4);
    for (const s of [-1, 1]) {
      for (const z of [-9, 7, -1, 17]) {
        const x = 45.6 * s;
        this._deco(x - 0.35, 5.6, z - 0.15, x + 0.35, 5.8, z + 0.15, M.amber);
      }
      this._halo(45.6 * s, 5.4, 7, AMBER, 2.4);
      this._light(45.6 * s, 4.4, 3, AMBER, 3, 24);
    }
    this._light(-20, 5, 15, FLUO, 1.5, 24);
    this._light(20, 5, 15, FLUO, 1.5, 24);
    this._light(-18, 5, -13, FLUO, 1.2, 24);
    this._light(12, 5, -16, FLUO, 1.4, 24);
    this._light(0, 5.8, 36, FLUO, 1.7, 30);
    this.trainLight = this._light(2, 3.6, 7, FLUO, 1.6, 15);
    this.alarmLight = this._light(-27, 5, -35, ALARM, 2.6, 22);
    this._halo(-27, 6.6, -35, ALARM, 2);
    this._deco(-27.2, 6.7, -35.2, -26.8, TOP, -34.8, M.alarm);
    this._light(27, 8, -36, SKY, 4.5, 24);

    const red = [[-20, 19.5, PL], [-19, 19.8, PL], [6, 19, PL], [31, 19, PL], [-37.5, 0, PL], [-5, 1.5, PL], [18, -4.3, PL], [37, 1, PL], [16, 7, 0], [35, 7.5, 0], [-14, -9, 0], [-36, -8, 0], [-38, -21, PL], [-6, -21, PL], [32, -14.5, PL], [-23, -28, PL], [-35, -41, PL], [-16, -40, PL], [10.5, -43, PL], [15.5, -36, PL], [38, -26.5, PL], [-14.8, 29, HALL], [20, 44, HALL], [36, 29, HALL], [-36, 44, HALL]];
    for (const b of red) this._barrel(b[0], b[1], b[2], true);
    for (const b of [[-11, 18.5, PL], [24, -1, PL], [-39, -13.5, PL], [10.6, -27, PL], [-20, 42, HALL], [47, 0, 0]]) this._barrel(b[0], b[1], b[2], false);
    // chamas que restam no trem queimado
    this.fires.push({ x: 17, y: 4.5, z: -9 }, { x: 26, y: 4.5, z: -8.4 });
  }

  _crateAt(x, z, s, h, y) {
    this._crate(x, z, s, h, y, Math.round(x + z));
  }
  _barrierAt(x, z, y) {
    const M = this.mats;
    this.box(x - 1.3, y, z - 0.28, x + 1.3, y + 1, z + 0.28, M.concrete, 2, 0xffffff);
    this._deco(x - 1.31, y + 0.62, z - 0.29, x + 1.31, y + 0.78, z + 0.29, M.metal, 0xd86a18);
  }

  // ───────── desenhos das placas ─────────
  _text(g, w, h, txt, bg, fg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    let s = h * 0.66;
    g.font = `700 ${s}px Arial, sans-serif`;
    s *= Math.min(1, (w * 0.9) / g.measureText(txt).width);
    g.font = `700 ${s}px Arial, sans-serif`;
    g.fillText(txt, w / 2, h * 0.52);
  }
  _map(x, y, z, n) {
    this._sign(x, y, z, 2.6, 1.7, n, (g, w, h) => {
      g.fillStyle = "#e6e8de";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#0f4a38";
      g.fillRect(0, 0, w, 40);
      g.fillStyle = "#fff";
      g.font = "700 24px Arial, sans-serif";
      g.fillText("REDE DE LINHAS", 16, 29);
      g.lineWidth = 9;
      g.lineJoin = "round";
      const lines = [["#1f7a5a", [[30, 190], [150, 190], [230, 120], [480, 120]]], ["#c03a28", [[70, 80], [150, 190], [260, 280], [470, 280]]], ["#2c5f9e", [[40, 290], [230, 290], [330, 190], [330, 70]]]];
      for (const [c, p] of lines) {
        g.strokeStyle = c;
        g.beginPath();
        p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
        g.stroke();
        for (const q of p) {
          g.beginPath();
          g.arc(q[0], q[1], 9, 0, 6.3);
          g.fillStyle = "#fff";
          g.fill();
          g.lineWidth = 4;
          g.strokeStyle = "#222";
          g.stroke();
          g.lineWidth = 9;
          g.strokeStyle = c;
        }
      }
    });
  }
  _poster(x, y, z, f, seed) {
    const rnd = rng(seed * 977), txt = ["VIAJE\nMAIS", "CINE\nLUZ", "FEIRA\n1987", "MUSEU\nVIVO", "RÁDIO\nNORTE", "CIRCO\nSOL"][Math.floor(seed / 6) % 6];
    this._sign(x, y, z, 1.3, 1.9, [0, f], (g, w, h) => {
      const hue = Math.floor(rnd() * 360);
      g.fillStyle = `hsl(${hue},38%,30%)`;
      g.fillRect(0, 0, w, h);
      g.fillStyle = `hsl(${(hue + 40) % 360},60%,62%)`;
      g.beginPath();
      g.arc(w * 0.5, h * 0.36, w * 0.3, 0, 6.3);
      g.fill();
      g.fillStyle = "#f4ecd8";
      g.textAlign = "center";
      g.font = "700 96px Arial, sans-serif";
      txt.split("\n").forEach((t, i) => g.fillText(t, w / 2, h * 0.72 + i * 94));
      // rasgos e sujeira
      for (let i = 0; i < 9; i++) {
        g.fillStyle = `rgba(40,34,24,${0.15 + rnd() * 0.3})`;
        g.fillRect(rnd() * w, rnd() * h, 20 + rnd() * 120, 8 + rnd() * 90);
      }
    });
  }

  _drops() {
    const rnd = rng(9);
    this.leaks = [];
    for (let i = 0; i < 22; i++) this.leaks.push([-46 + rnd() * 92, -44 + rnd() * 88]);
  }

  update(dt) {
    super.update(dt);
    const FX = window.FX, cam = FX.camera.position, M = this.mats;
    this.time = (this.time || 0) + dt;
    // lâmpadas com defeito: variação suave e quedas curtas, sem efeito estroboscópico
    const t = this.time, k = 0.72 + 0.2 * Math.sin(t * 1.7) + 0.08 * Math.sin(t * 5.3), v = Math.sin(t * 0.61) > 0.93 ? 0.25 : k;
    M.flick.color.setHex(FLUO).multiplyScalar(3.6 * v);
    this.trainLight.intensity = 1.6 * v;
    this.alarmLight.intensity = 1.9 + Math.sin(t * 2.4);
    for (const s of this.sparks) {
      s.t -= dt;
      if (s.t > 0) continue;
      s.t = 2.5 + Math.random() * 5;
      if (Math.hypot(s.x - cam.x, s.z - cam.z) > 40) continue;
      for (let i = 0; i < 18; i++) FX.parts.emit(s, (Math.random() - 0.5) * 3, Math.random() * 1.5, (Math.random() - 0.5) * 3, 0.5 + Math.random() * 0.5, { s0: 0.05, s1: 0.015, color: 0x9fd0ff, opacity: 1, additive: true, gain: 7, grav: -9 });
    }
    // goteiras
    if (Math.random() < dt * 9) {
      const l = this.leaks[Math.floor(Math.random() * this.leaks.length)];
      if (Math.hypot(l[0] - cam.x, l[1] - cam.z) < 25) FX.parts.emit({ x: l[0], y: 6.9, z: l[1] }, 0, 0, 0, 0.72, { s0: 0.035, s1: 0.045, color: 0xa8c0b8, opacity: 0.6, grav: -20 });
    }
  }
}

window.LEVELS.metro = {
  name: "METRÔ ABANDONADO", sub: "Estação subterrânea: plataformas, trem parado, túneis e saguão", Arena: Metro,
  special: "detonator", boss: "stoker", power: { title: "Religue a energia" },
  env: {
    bg: 0x060908, fog: 0x101a16, density: 0.013, exposure: 1.0,
    hemi: [0xb8d8c8, 0x2e342e, 0.27], ambient: [0xc8e0d4, 0.12], sun: [0xe0fff0, 0.38, [7, 52, 12]],
    fx: { impact: 0x7a7c74, blast: 0x6a6860, motes: 0xa8c0b0 }, sound: "metro",
  },
};
})();
