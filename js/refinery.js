// ═══════════════════════════════════════════════════════════
// REFINARIA — complexo petroquímico ao pôr do sol
// Jogador ao sul (+Z), no pátio dos caminhões; unidade de processo sobre plataforma no centro (2,4 m);
// parque de tanques a oeste (-X); sala de controle a leste (+X); fornos e tochas ao norte (-Z).
// ═══════════════════════════════════════════════════════════
(function () {
"use strict";
const { canvas, rng } = window.ArenaKit;
const STEEL = 0xa8aeb0, WHITE = 0xdcdcd4, RUST = 0x8a4a2c, YEL = 0xd8a020, RED = 0xb83020, GREEN = 0x3c7a50, BLUE = 0x2f6090;
const SODIUM = 0xffa040, PALE = 0xffe0b0;
const DK = 2.4;

class Refinery extends window.Arena {
  materials() {
    const env = this._environment(0x7a4a38, [SODIUM, PALE, SODIUM]), M = this.mats, rnd = rng(53);
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, envMap: env, ...o });
    const S = 512;
    // concreto manchado de óleo, com juntas; as manchas são lisas no mapa de rugosidade
    const [gc, gg] = canvas(1024, 1024), [rc, rg] = canvas(1024, 1024);
    gg.fillStyle = "#7c736a";
    gg.fillRect(0, 0, 1024, 1024);
    rg.fillStyle = "rgb(0,225,0)";
    rg.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 26000; i++) {
      const v = 70 + rnd() * 110;
      gg.fillStyle = `rgba(${v},${v * 0.95},${v * 0.88},.28)`;
      gg.fillRect(rnd() * 1024, rnd() * 1024, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 1024, y = rnd() * 1024, r = 18 + rnd() * 70;
      for (const [g, col] of [[gg, "24,18,14"], [rg, "0,45,0"]])
        for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) {
          const b = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          b.addColorStop(0, `rgba(${col},.85)`);
          b.addColorStop(0.7, `rgba(${col},.5)`);
          b.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = b;
          g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
    }
    gg.fillStyle = "rgba(30,26,22,.7)";
    for (const k of [0, 512]) {
      gg.fillRect(k, 0, 4, 1024);
      gg.fillRect(0, k, 1024, 4);
    }
    M.ground = std({ map: this._tex(gc, true), roughnessMap: this._tex(rc), roughness: 1, envMapIntensity: 0.6 });

    const [cc, cg] = canvas(S, S);
    cg.fillStyle = "#a49c92";
    cg.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const v = 110 + rnd() * 90;
      cg.fillStyle = `rgba(${v},${v * 0.96},${v * 0.9},.3)`;
      cg.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    M.concrete = std({ map: this._tex(cc, true), roughness: 0.88, envMapIntensity: 0.25 });

    // chapa pintada com ferrugem escorrida e linhas de solda
    const [mc, mg] = canvas(S, S);
    mg.fillStyle = "#dcdcdc";
    mg.fillRect(0, 0, S, S);
    for (let i = 0; i < 120; i++) {
      const x = rnd() * S, y = rnd() * S, L = 20 + rnd() * 160, gr = mg.createLinearGradient(0, y, 0, y + L);
      gr.addColorStop(0, "rgba(110,52,22,0)");
      gr.addColorStop(0.2, `rgba(110,52,22,${rnd() * 0.45})`);
      gr.addColorStop(1, "rgba(110,52,22,0)");
      mg.fillStyle = gr;
      mg.fillRect(x, y, 1 + rnd() * 6, L);
    }
    mg.fillStyle = "rgba(60,50,44,.5)";
    for (const k of [0, S / 2]) {
      mg.fillRect(0, k, S, 2);
      mg.fillRect(k, 0, 2, S);
    }
    M.sheet = std({ map: this._tex(mc, true), roughness: 0.5, metalness: 0.25, envMapIntensity: 0.6 });
    M.metal = std({ roughness: 0.42, metalness: 0.45, envMapIntensity: 0.8 });

    // piso gradeado da plataforma
    const [pc, pg] = canvas(128, 128);
    pg.fillStyle = "#8c8a84";
    pg.fillRect(0, 0, 128, 128);
    pg.fillStyle = "#3a3632";
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) pg.fillRect(x * 16 + 3, y * 16 + 5, 10, 6);
    M.grate = std({ map: this._tex(pc, true), roughness: 0.55, metalness: 0.4, envMapIntensity: 0.5 });
    M.wood = this._pbr("assets/textures/pbr/weathered_planks_diff_1k.jpg", 0.85, "assets/textures/pbr/weathered_planks_nor_gl_1k.jpg", 0.9);
    M.wood.color.setScalar(1.7);
    const glow = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), fog: false });
    M.lamp = glow(SODIUM, 5);
    M.pale = glow(PALE, 3);
    M.window = glow(0xffd89a, 1.5);
    M.red = glow(0xff2010, 6);
    M.screen = glow(0x50d0a0, 1.7);
    M.hot = glow(0xff5a10, 3.2);
  }

  // ───────── peças ─────────
  _tank(x, z, r, h, col) {
    const M = this.mats;
    this._cyl(x, h / 2, z, r, h, "y", M.sheet, col, { seg: 36, tile: 4 });
    this._cyl(x, h + 0.35, z, r, 0.7, "y", M.sheet, col, { seg: 36, tile: 4, r2: r * 0.3 });
    for (const y of [0.15, h * 0.5, h - 0.1]) this._cyl(x, y, z, r + 0.07, 0.16, "y", M.metal, 0x5a5450, { seg: 36 });
    this._deco(x - r - 0.02, h * 0.58, z - 0.01, x + r + 0.02, h * 0.58 + 0.01, z + 0.01, M.metal, 0x5a5450);
    // escada em espiral
    for (let i = 0; i < 26; i++) {
      const a = i * 0.11 + x, y = (i / 26) * h, px = x + Math.cos(a) * (r + 0.42), pz = z + Math.sin(a) * (r + 0.42);
      this._deco(px - 0.32, y, pz - 0.32, px + 0.32, y + 0.05, pz + 0.32, M.metal, YEL);
    }
    this._roundSolid(x, z, r + 0.1, 0, h);
  }
  // torre de destilação com passarelas anelares e luzes
  _column(x, z, r, h, y0, col) {
    const M = this.mats;
    this._cyl(x, y0 + h / 2, z, r, h, "y", M.sheet, col, { seg: 22, tile: 3 });
    this._cyl(x, y0 + h + r * 0.4, z, r, r * 0.8, "y", M.sheet, col, { seg: 22, r2: r * 0.35 });
    this._cyl(x, y0 + 0.4, z, r * 1.25, 0.8, "y", M.concrete, 0xb8b0a6, { seg: 22 });
    for (let y = 5; y < h - 1; y += 4.5) {
      this._cyl(x, y0 + y, z, r + 0.7, 0.1, "y", M.grate, 0xb8b0a0, { seg: 22 });
      this._cyl(x, y0 + y + 0.95, z, r + 0.7, 0.06, "y", M.metal, YEL, { seg: 22, open: true });
      for (let k = 0; k < 4; k++) {
        const a = k * 1.571 + y;
        this._deco(x + Math.cos(a) * (r + 0.7) - 0.08, y0 + y - 0.12, z + Math.sin(a) * (r + 0.7) - 0.08, x + Math.cos(a) * (r + 0.7) + 0.08, y0 + y - 0.02, z + Math.sin(a) * (r + 0.7) + 0.08, M.lamp);
      }
    }
    this._cyl(x + r + 0.25, y0 + h * 0.48, z, 0.16, h * 0.94, "y", M.metal, 0x8a8480);
    this._roundSolid(x, z, r * 1.2, y0 > 0 ? y0 - 0.5 : 0, y0 + h);
    this.beacons.push(this._halo(x, y0 + h + r, z, 0xff3018, 2.4));
  }
  // suporte de tubulação elevada: pórticos com pernas sólidas e tubos coloridos
  _rack(axis, at, a, b, y) {
    const M = this.mats, cols = [STEEL, YEL, WHITE, RED, GREEN], X = axis === "x";
    for (let p = a; p <= b; p += 8) {
      for (const s of [-1.6, 1.6]) {
        const x = X ? p : at + s, z = X ? at + s : p;
        this.box(x - 0.17, 0, z - 0.17, x + 0.17, y, z + 0.17, M.metal, 2, 0x6a5a50);
      }
      if (X) this._deco(p - 0.12, y - 0.25, at - 1.9, p + 0.12, y, at + 1.9, M.metal, 0x6a5a50, true);
      else this._deco(at - 1.9, y - 0.25, p - 0.12, at + 1.9, y, p + 0.12, M.metal, 0x6a5a50, true);
    }
    cols.forEach((c, i) => {
      const o = -1.35 + i * 0.68, r = i % 2 ? 0.17 : 0.25, L = b - a + 1, m = (a + b) / 2;
      if (X) this._cyl(m, y + r, at + o, r, L, "x", M.metal, c, { seg: 12 });
      else this._cyl(at + o, y + r, m, r, L, "z", M.metal, c, { seg: 12 });
    });
  }
  // tubos baixos no chão: cobertura à altura do peito
  _lowPipes(axis, at, a, b, cols) {
    const M = this.mats, X = axis === "x";
    cols.forEach((c, i) => {
      const y = 0.32 + i * 0.52;
      if (X) this._cyl((a + b) / 2, y, at, 0.26, b - a, "x", M.metal, c, { seg: 14 });
      else this._cyl(at, y, (a + b) / 2, 0.26, b - a, "z", M.metal, c, { seg: 14 });
    });
    for (let p = a + 0.4; p < b; p += 2.6) {
      if (X) this._deco(p - 0.09, 0, at - 0.36, p + 0.09, cols.length * 0.52 + 0.1, at + 0.36, M.metal, 0x4a4440, true);
      else this._deco(at - 0.36, 0, p - 0.09, at + 0.36, cols.length * 0.52 + 0.1, p + 0.09, M.metal, 0x4a4440, true);
    }
    const h = cols.length * 0.52 + 0.1;
    if (X) this.world.addSolid(a, 0, at - 0.34, b, h, at + 0.34);
    else this.world.addSolid(at - 0.34, 0, a, at + 0.34, h, b);
  }
  _lamp(x, z, y0) {
    const M = this.mats, y = y0 || 0;
    this._cyl(x, y + 3, z, 0.09, 6, "y", M.metal, 0x6a645c, { seg: 10 });
    this.world.addSolid(x - 0.15, y, z - 0.15, x + 0.15, y + 6, z + 0.15);
    this._deco(x - 0.4, y + 5.95, z - 0.25, x + 0.4, y + 6.1, z + 0.25, M.metal, 0x2c2824);
    this._deco(x - 0.34, y + 5.88, z - 0.2, x + 0.34, y + 5.95, z + 0.2, M.lamp);
    this._halo(x, y + 5.85, z, SODIUM, 3);
    this._cone(x, y + 5.8, z, SODIUM, 5.8, 3.6);
    this._light(x, y + 5.3, z, SODIUM, 3.6, 21);
  }
  // caminhão-tanque ao longo de x
  _tanker(x, z, d, col) {
    const M = this.mats, X = (a, b) => [Math.min(x + a * d, x + b * d), Math.max(x + a * d, x + b * d)];
    this._cyl(x - 1.2 * d, 2.05, z, 1.2, 8.4, "x", M.sheet, WHITE, { seg: 24 });
    this._deco(X(-5.5, 5)[0], 0.7, z - 0.9, X(-5.5, 5)[1], 0.95, z + 0.9, M.metal, 0x24201e, true);
    let [a, b] = X(-5.4, 3);
    for (const s of [-1.21, 1.21]) this._deco(a, 1.9, z + s - 0.01, b, 2.2, z + s + 0.01, M.metal, RED);
    [a, b] = X(3.5, 5.8);
    this._deco(a, 0.6, z - 1.2, b, 3, z + 1.2, M.metal, col, true);
    [a, b] = X(5.79, 5.83);
    this._deco(a, 1.9, z - 1.05, b, 2.75, z + 1.05, M.metal, 0x14181c);
    for (const s of [-0.85, 0.85]) this._deco(a, 0.95, z + s - 0.18, b, 1.15, z + s + 0.18, M.pale);
    for (const o of [-4.6, -3.4, 2.4, 4.7]) for (const s of [-0.98, 0.98]) this._cyl(x + o * d, 0.5, z + s, 0.5, 0.32, "z", M.metal, 0x141210, { seg: 16 });
    [a, b] = X(-5.5, 5.85);
    this.world.addSolid(a, 0, z - 1.2, b, 3.1, z + 1.2);
  }
  // fosso de óleo em chamas, cercado por mureta
  _pit(x, z, hx, hz) {
    const M = this.mats, t = 0.35, h = 0.95;
    for (const [a, b, c, d] of [[x - hx, z - hz, x + hx, z - hz + t], [x - hx, z + hz - t, x + hx, z + hz], [x - hx, z - hz, x - hx + t, z + hz], [x + hx - t, z - hz, x + hx, z + hz]]) this.box(a, 0, b, c, h, d, M.concrete, 2, 0xb0a498, { solid: false });
    this.world.addSolid(x - hx, 0, z - hz, x + hx, h, z + hz);
    this._deco(x - hx + t, 0.4, z - hz + t, x + hx - t, 0.55, z + hz - t, M.hot);
    for (let i = 0; i < 3; i++) this.fires.push({ x: x + (i - 1) * hx * 0.55, y: 0.6, z: z + (i % 2 ? 0.4 : -0.4) * hz, size: 1.15 });
  }

  build() {
    const M = this.mats, W = this.world;
    this.playerSpawn = { x: 0, z: 42, yaw: 0 };
    this.beacons = [];
    this.vents = [];
    const g = new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), gp = g.attributes.position;
    for (let i = 0; i < gp.count; i++) g.attributes.uv.setXY(i, gp.getX(i) / 12, gp.getZ(i) / 12);
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(gp.count * 3).fill(1), 3));
    const ground = new THREE.Mesh(g, M.ground);
    ground.receiveShadow = true;
    this._add(ground);

    // muros com concertina
    for (const w of [[-51, 46, 51, 48], [-51, -48, 51, -46], [-51, -46, -49, 46], [49, -46, 51, 46]]) {
      this.box(w[0], 0, w[1], w[2], 3.6, w[3], M.concrete, 3, 0xb8a894, { ao: 0.6 });
      this._deco(w[0], 3.6, w[1], w[2], 3.72, w[3], M.metal, 0x4a4038, true);
      W.addSolid(w[0], 3.6, w[1], w[2], 12, w[3], { noRay: true });
    }

    this._process();
    this._tanks();
    this._control();
    this._furnaces();
    this._yard();
    this._skyline();

    this._merge();
    this._sky();

    W.buildNav();
    this._points(
      [[0, 30], [-14, 33], [16, 32], [28, 24], [40, 30], [-26, 26], [-44, 34], [-20, 10], [-21, -6], [-33, 12], [-33, -12], [-46, 0], [0, 6], [-6, -8], [7, -4], [0, 15], [16, 6], [18, -10], [34, 0], [42, -8], [42, 8], [24, -20], [0, -20], [-14, -26], [-30, -30], [4, -34], [20, -36], [38, -26], [44, -40], [-44, -40]],
      [[-46, -42], [-36, -42], [-24, -42], [-12, -42], [2, -42], [14, -42], [26, -42], [38, -43], [46, -32], [-46, -24], [46, -20], [45, 18], [-46, 14], [36, -10], [-20, -34], [8, -26]],
    );
  }

  // unidade de processo: plataforma metálica com torres
  _process() {
    const M = this.mats, W = this.world, y = DK;
    this.box(-12, 0, -13, 12, y, 10, M.concrete, 3, 0x8a7e72, { walk: true, ao: 0.55 });
    this._deco(-12, y, -13, 12, y + 0.02, 10, M.grate, 0xd0c8bc);
    for (const [a, b, c, d] of [[-12.02, 9.85, 12.02, 10.02], [-12.02, -13.02, 12.02, -12.85], [-12.02, -13, -11.85, 10], [11.85, -13, 12.02, 10]]) this._deco(a, y - 0.3, b, c, y + 0.03, d, M.metal, YEL);
    this.stairs(-3, 10, 3, 17, "-z", y, 10, M.metal, 0x9a9288);
    this.stairs(-3, -20, 3, -13, "+z", y, 10, M.metal, 0x9a9288);
    this.stairs(-19, -4, -12, 1, "+x", y, 10, M.metal, 0x9a9288);
    this.stairs(12, -4, 19, 1, "-x", y, 10, M.metal, 0x9a9288);
    // guarda-corpos entre as escadas (só visuais no alto; chapa baixa protege)
    const rail = (x0, z0, x1, z1) => {
      this.box(x0, y, z0, x1, y + 0.9, z1, M.sheet, 2, 0xb8a060);
      this._deco(x0, y + 1.15, z0, x1, y + 1.2, z1, M.metal, YEL);
    };
    for (const [a, b] of [[-11.8, -7], [7, 11.8]]) {
      rail(a, 9.6, b, 9.8);
      rail(a, -12.8, b, -12.6);
    }
    for (const [a, b] of [[-11, -8], [5, 9]]) {
      rail(-11.8, a, -11.6, b);
      rail(11.6, a, 11.8, b);
    }
    this._column(-7.5, -8, 1.5, 21, y, WHITE);
    this._column(7.5, -7.5, 1.25, 16, y, 0xb8c0c4);
    this._column(-7, 5.5, 1.1, 13, y, 0xc4b8a4);
    this._column(7.4, 5.2, 1.6, 9, y, WHITE);
    // vaso horizontal e bombas
    this._cyl(0, y + 1.35, -6.5, 1.05, 5, "x", M.sheet, YEL, { seg: 22 });
    for (const s of [-1.5, 1.5]) this._deco(s - 0.2, y, -7.3, s + 0.2, y + 0.6, -5.7, M.metal, 0x4a4440, true);
    W.addSolid(-2.6, y, -7.5, 2.6, y + 2.4, -5.5);
    for (const [x, z] of [[-2.6, 2], [3, -1.4]]) {
      this.box(x - 0.8, y, z - 0.5, x + 0.8, y + 0.5, z + 0.5, M.concrete, 2, 0xb0a498);
      this._cyl(x, y + 0.85, z, 0.42, 1.5, "x", M.metal, BLUE, { seg: 16 });
      W.addSolid(x - 0.8, y + 0.5, z - 0.45, x + 0.8, y + 1.25, z + 0.45);
    }
    this._light(0, y + 5, 2, SODIUM, 3.2, 20);
    this._light(0, y + 5, -10, SODIUM, 2.6, 18);
    this.vents.push([-7.5, y + 5.4, -6.2], [6, y + 1.2, 5], [3, y + 1.3, -1.4]);
  }

  _tanks() {
    const M = this.mats;
    this._tank(-39, 14, 5.4, 8, WHITE);
    this._tank(-27, 3, 4.4, 7, 0xc8b8a0);
    this._tank(-40, -4, 4.8, 9, STEEL);
    this._tank(-28, -14, 5, 8, WHITE);
    this._tank(-41, -22, 4.6, 7, 0xb0643c);
    this._tank(-27, 20, 3.6, 6, RUST);
    // diques de contenção com passagens
    for (const [a, b, c, d] of [[-48.6, 23.5, -34, 23.9], [-30, 25, -20, 25.4], [-20.4, 8, -20, 21], [-20.4, -11, -20, -6], [-34, -27.4, -20, -27]]) this.box(a, 0, b, c, 1.05, d, M.concrete, 2, 0xb8a894);
    this._lowPipes("x", 8.8, -33, -21.5, [STEEL, YEL]);
    this._lowPipes("z", -33.6, -18, -8, [STEEL, RED]);
    this._lowPipes("x", -9.4, -47, -38, [WHITE, GREEN]);
    this._lamp(-33.6, 23);
    this._lamp(-22, -2);
    this._lamp(-46.5, 6);
    this._lamp(-34.6, -23);
  }

  // sala de controle, atravessável
  _control() {
    const M = this.mats, H = 4.6, t = 0.4, B = 0xc4a888, wall = (a, b, c, d, y0, y1) => this.box(a, y0, b, c, y1, d, M.concrete, 3, B, { ao: y0 ? 1 : 0.6 });
    const D = 2.7;
    for (const [a, b] of [[-14, -9], [-6, 3], [6, 12]]) {
      wall(27, a, 27 + t, b, 0, 1.1);
      wall(27, a, 27 + t, b, 2.5, H);
      for (const z of [a, b - 0.4]) wall(27, z, 27 + t, z + 0.4, 1.1, 2.5);
    }
    for (const [a, b] of [[-9, -6], [3, 6]]) wall(27, a, 27 + t, b, D, H);
    for (const z of [-14, 12 - t]) {
      wall(27.4, z, 34, z + t, 0, H);
      wall(37, z, 49, z + t, 0, H);
      wall(34, z, 37, z + t, D, H);
    }
    // divisória interna
    wall(38, -13.6, 38 + t, -5, 0, H);
    wall(38, -2, 38 + t, 11.6, 0, H);
    wall(38, -5, 38 + t, -2, D, H);
    this.box(26.6, H, -14.4, 49, H + 0.35, 12.4, M.concrete, 3, 0x8a7c70, { ao: 1 });
    this._deco(27.4, 0.004, -13.6, 49, 0.02, 11.6, M.metal, 0x5a544e);
    // consoles com telas, armários e mesas
    this.box(30.5, 0, -1.2, 35, 1, 0.2, M.metal, 2, 0x5a6a70);
    for (let x = 30.8; x < 34.6; x += 1.1) this._deco(x, 1.05, -0.5, x + 0.85, 1.6, -0.42, M.screen);
    this.box(37, 0, 4, 38, 2.2, 10, M.metal, 2, 0x6a7478);
    for (let z = 4.4; z < 9.6; z += 1.2) this._deco(36.96, 1.2, z, 37, 1.9, z + 0.8, M.screen);
    this.box(41, 0, -11, 46, 1, -9.6, M.wood, 1.6, 0xd8b890);
    this.box(47.6, 0, -4, 48.8, 2.2, 6, M.metal, 2, 0x7a4a34);
    this._crate(42, 4, 1.5, 1.3, 0, 1);
    this._crate(31, 8.6, 1.4, 1.2, 0, 0);
    this._crate(32, -11, 1.5, 1.3, 0, 1);
    for (const [x, z] of [[32.5, -7], [32.5, 5], [43.5, -6], [43.5, 6]]) this._deco(x - 0.9, H - 0.14, z - 0.12, x + 0.9, H - 0.04, z + 0.12, M.pale);
    this._light(32.5, 3.7, -1, PALE, 2.8, 17);
    this._light(43.5, 3.7, 0, PALE, 2.8, 17);
    this._cyl(44, H + 3.4, -8, 0.08, 6.2, "y", M.metal, 0xc8c0b4, { seg: 8 });
    this.beacons.push(this._halo(44, H + 6.6, -8, 0xff3018, 2));
  }

  // fornos, chaminés e as grandes tochas atrás do muro
  _furnaces() {
    const M = this.mats;
    for (const x of [-15, 14]) {
      this.box(x - 4, 0, -38, x + 4, 5.5, -31, M.sheet, 3, 0x8a5a44, { ao: 0.55 });
      for (let k = -3; k <= 3; k += 2) this._deco(x + k - 0.5, 0.7, -30.98, x + k + 0.5, 1.5, -30.94, M.hot);
      for (const s of [-1, 1]) {
        this._cyl(x + s * 1.9, 13.5, -34.5, 0.95, 16, "y", M.sheet, 0xb0a090, { seg: 18, r2: 0.75 });
        for (const y of [17.5, 19.5]) this._cyl(x + s * 1.9, y, -34.5, 1, 0.7, "y", M.metal, RED, { seg: 18, r2: 0.95 });
      }
      this._light(x, 1.6, -29.5, 0xff6a20, 2.8, 13);
      this.stacks = [...(this.stacks || []), [x - 1.9, 21.8, -34.5], [x + 1.9, 21.8, -34.5]];
    }
    // tochas acesas fora da área jogável
    for (const [x, z, h] of [[-32, -66, 34], [30, -72, 40]]) {
      this._cyl(x, h / 2, z, 0.6, h, "y", M.sheet, STEEL, { seg: 14 });
      for (let y = 6; y < h; y += 6) this._deco(x - 1.4, y, z - 1.4, x + 1.4, y + 0.12, z + 1.4, M.metal, 0x6a5a50);
      this.flares = [...(this.flares || []), { x, y: h, z }];
      this._halo(x, h + 2.5, z, 0xff8a30, 26);
    }
    this._pit(0, -29, 3, 2);
    this._pit(-32, -36, 3, 2);
    this._pit(31, -24, 2.5, 2);
    this._lowPipes("x", -24.6, -13, -4, [RED, STEEL]);
    this._lowPipes("x", -24.6, 5, 15, [GREEN, STEEL]);
    this._lowPipes("z", 24, -44, -33, [YEL, WHITE]);
    this._lowPipes("z", -24, -44, -36, [STEEL, BLUE]);
    this._lamp(-7, -40);
    this._lamp(22, -28);
    this._lamp(42, -34);
    this._lamp(-42, -33);
    for (const [x, z] of [[-4, -39], [6, -38], [36, -38], [37.6, -37], [-38, -44], [-9, -22], [18, -18], [43, -24], [33, -31]]) this._crate(x, z, 1.4, 1.25, 0, Math.round(x) & 1);
    this.vents.push([-15, 1, -30.6], [14, 1, -30.6]);
  }

  // pátio de carga ao sul
  _yard() {
    const M = this.mats;
    this._rack("x", 20, -20, 20, 5);
    this._rack("z", 22, -28, 12, 5);
    this._rack("x", -24, -44, -20, 5.4);
    this._tanker(-12, 27, 1, 0x2a5a8a);
    this._tanker(15, 35, -1, 0xa83020);
    this._tanker(34, 19, 1, 0x3c7a50);
    // plataforma de carregamento coberta
    for (const x of [30, 42]) for (const z of [29, 37]) this.box(x - 0.2, 0, z - 0.2, x + 0.2, 5.4, z + 0.2, M.metal, 2, 0x6a5a50);
    this.box(29, 5.4, 28, 43, 5.7, 38, M.sheet, 3, 0xb8602c, { ao: 1 });
    for (const x of [33, 39]) this._deco(x - 0.9, 5.25, 32.9, x + 0.9, 5.38, 33.1, M.lamp);
    this._light(36, 4.6, 33, SODIUM, 3, 18);
    for (const x of [33, 36, 39]) {
      this.box(x - 0.4, 0, 32.6, x + 0.4, 1.7, 33.4, M.metal, 2, RED);
      this._deco(x - 0.3, 1.05, 33.4, x + 0.3, 1.45, 33.42, M.screen);
    }
    for (const b of [[0, 34, "x"], [-5, 22.6, "x"], [6, 24, "x"], [-22, 38, "z"], [24, 28, "z"], [-34, 33, "x"], [16, 14, "z"], [-15, 14, "x"], [45, 25, "x"], [-44, 27.5, "x"], [16, -14, "z"], [-15.5, -17, "x"]]) this._barrier(...b);
    for (const [x, z] of [[-4, 39], [7, 40], [-28, 40], [-29.6, 39.4], [-42, 40], [24, 41], [46, 42], [10, 28], [-18, 33], [15, 22.6], [19.6, 9], [-16, 6], [-46, 29], [28, 15.2]]) this._crate(x, z, 1.4, 1.25, 0, Math.round(x) & 1);
    this._placeProps([["prop_generator", 47, 14.4, 0, 1.5, 0], ["prop_generator", -38, 30, 1.57, 1.5, 0]]);
    this._lamp(-6, 30);
    this._lamp(24, 22);
    this._lamp(-30, 32);
    const red = [[-3, 36, 0], [8, 32, 0], [-19, 29.6, 0], [-20.6, 30.2, 0], [31, 35, 0], [41, 31, 0], [28.6, 21.4, 0], [-22.4, 14, 0], [-34, 5, 0], [-46, -13, 0], [-34, -24.6, 0], [-10, 8.4, DK], [10.4, -10.6, DK], [10.4, 0.4, DK], [-10.6, -3, DK], [1.6, 7.8, DK], [30, 2, 0], [46, 10, 0], [40, -12, 0], [17, -26.6, 0], [-9, -30, 0], [8.6, -33, 0], [26, -39, 0], [-27, -39, 0], [46, -42, 0], [-47, -34, 0]];
    for (const b of red) this._barrel(b[0], b[1], b[2], true);
    for (const b of [[4, 37, 0], [-24, 34, 0], [44, 36, 0], [17, 1.6, 0], [10, -42, 0]]) this._barrel(b[0], b[1], b[2], false);
  }

  // silhueta industrial no horizonte
  _skyline() {
    const M = this.mats, rnd = rng(37);
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * 6.283 + rnd() * 0.1, r = 80 + rnd() * 75, x = Math.cos(a) * r, z = Math.sin(a) * r, k = rnd(), h = 8 + rnd() * 26;
      if (k < 0.4) this._cyl(x, h / 2, z, 1 + rnd() * 1.4, h, "y", M.sheet, 0x6a5a50, { seg: 10, cast: false });
      else if (k < 0.75) this._cyl(x, 5, z, 6 + rnd() * 6, 10, "y", M.sheet, 0x8a7a6c, { seg: 18, cast: false });
      else this._deco(x - 5, 0, z - 4, x + 5, h * 0.6, z + 4, M.sheet, 0x6a5648);
      for (let j = 0; j < 3; j++) this._deco(x - 0.2, h * (0.3 + j * 0.25), z - 0.2, x + 0.2, h * (0.3 + j * 0.25) + 0.35, z + 0.2, M.lamp);
    }
  }

  _sky() {
    const [c, g] = canvas(1024, 512), rnd = rng(6), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, "#2c2a4c");
    gr.addColorStop(0.24, "#6a4460");
    gr.addColorStop(0.38, "#b85c4c");
    gr.addColorStop(0.47, "#f09a50");
    gr.addColorStop(0.505, "#ffcf88");
    gr.addColorStop(1, "#7a5a48");
    g.fillStyle = gr;
    g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 110; i++) {
      const x = rnd() * 1024, y = 90 + rnd() * 150, r = 30 + rnd() * 110, low = y > 170;
      const b = g.createRadialGradient(0, 0, 0, 0, 0, r), col = low ? "255,170,110" : "90,54,74";
      b.addColorStop(0, `rgba(${col},.4)`);
      b.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = b;
      for (const ox of [-1024, 0, 1024]) {
        // repete nas bordas para o céu fechar sem emenda
        g.save();
        g.translate(x + ox, y);
        g.scale(1, 0.16);
        g.fillRect(-r, -r, r * 2, r * 2);
        g.restore();
      }
    }
    this._add(new THREE.Mesh(new THREE.SphereGeometry(330, 32, 20), new THREE.MeshBasicMaterial({ map: this._tex(c, true), side: THREE.BackSide, depthWrite: false, fog: false })));
    const o = window.LEVELS.refinaria.env.sun[2], p = new THREE.Vector3(o[0], o[1] * 0.45, o[2]).normalize().multiplyScalar(300);
    this._halo(p.x, p.y, p.z, 0xffa050, 190).material.opacity = 0.55;
    const s = new THREE.Mesh(new THREE.CircleGeometry(13, 36), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(4), fog: false }));
    s.position.copy(p);
    s.lookAt(0, 0, 0);
    this._add(s);
  }

  update(dt) {
    super.update(dt);
    const FX = window.FX, cam = FX.camera.position, E = FX.parts;
    this.time = (this.time || 0) + dt;
    const on = this.time % 1.8 < 0.9 ? 0.85 : 0.06;
    for (const b of this.beacons) b.material.opacity = on;
    for (const f of this.flares)
      if (Math.random() < dt * 34) E.emit({ x: f.x, y: f.y + 0.6, z: f.z }, 2 + Math.random() * 2, 5 + Math.random() * 4, 0.6, 0.8 + Math.random() * 0.5, { s0: 3.4, s1: 1, color: Math.random() < 0.4 ? 0xffa030 : 0xff5810, opacity: 0.85, gain: 2.4, tex: "flame" });
    for (const f of this.stacks)
      if (Math.random() < dt * 1.6) E.emit({ x: f[0], y: f[1], z: f[2] }, 1.6, 1.8, 0.4, 7, { s0: 1.4, s1: 7, color: 0x6a5450, opacity: 0.28, tex: "smoke", spin: 0.2 });
    for (const v of this.vents)
      if (Math.sin(this.time * 0.8 + v[0]) > 0.2 && Math.random() < dt * 14 && Math.hypot(v[0] - cam.x, v[2] - cam.z) < 40) E.emit({ x: v[0], y: v[1], z: v[2] }, (Math.random() - 0.5) * 0.8, 1.6, 0.9, 1.5, { s0: 0.25, s1: 1.6, color: 0xe0d8d0, opacity: 0.26, tex: "smoke", spin: 0.8 });
  }
}

window.LEVELS.refinaria = {
  name: "REFINARIA", sub: "Complexo petroquímico ao pôr do sol: tanques, torres e fornos", Arena: Refinery,
  special: "pyro", boss: "burner", power: { title: "Feche as válvulas" },
  env: {
    bg: 0xc88860, fog: 0xb87c5c, density: 0.0085, exposure: 0.76,
    hemi: [0xb890a8, 0x6a5048, 0.45], ambient: [0xffd0b0, 0.1], sun: [0xff9a54, 1.7, [44, 30, -22]],
    fx: { impact: 0x9a8a7a, blast: 0x7a6a5c, motes: 0xffc890 }, sound: "refinaria",
  },
};
})();
