// ═══════════════════════════════════════════════════════════
// PORTO NOTURNO — terminal de contêineres sob chuva
// Jogador ao sul (+Z), cais e navio ao norte (-Z), armazém a oeste (-X), doca elevada e escritório a leste (+X).
// No centro, uma passarela sobre contêineres (2,6 m) domina o pátio.
// ═══════════════════════════════════════════════════════════
(function () {
"use strict";
const CW = 2.44, CH = 2.6; // largura e altura de um contêiner
const RED = 0xb0402c, BLUE = 0x2c5f9e, GREEN = 0x3c7a4c, ORANGE = 0xc8742a, GREY = 0x9aa2a8, TEAL = 0x2f8088, YELLOW = 0xc9a02c;
const SODIUM = 0xff9238, LED = 0xcfe2ff;

const { canvas, rng } = window.ArenaKit;

class Harbor extends window.Arena {
  // ───────── materiais ─────────
  materials() {
    const env = this._environment(0x17233c, [LED, SODIUM, SODIUM]), M = this.mats, rnd = rng(17);
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, envMap: env, ...o });

    // contêiner: chapa ondulada com travessas e ferrugem escorrida
    const RIBS = 9, S = 512;
    const rib = (u) => Math.max(-1, Math.min(1, Math.sin(u * RIBS * 6.2832) * 2.2));
    const [c, g] = canvas(S, S);
    for (let x = 0; x < S; x++) {
      const v = 212 + rib(x / S) * 22;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, 0, 1, S);
    }
    for (let i = 0; i < 90; i++) {
      const x = rnd() * S, y = rnd() * S * 0.8, L = 30 + rnd() * 170, gr = g.createLinearGradient(0, y, 0, y + L);
      gr.addColorStop(0, `rgba(96,52,28,${0.12 + rnd() * 0.3})`);
      gr.addColorStop(1, "rgba(96,52,28,0)");
      g.fillStyle = gr;
      g.fillRect(x, y, 1 + rnd() * 5, L);
    }
    g.fillStyle = "rgb(150,150,150)";
    g.fillRect(0, 0, S, 20);
    g.fillRect(0, S - 26, S, 26);
    g.fillStyle = "rgba(0,0,0,.45)";
    g.fillRect(0, 20, S, 4);
    g.fillRect(0, S - 30, S, 4);
    M.box = std({ map: this._tex(c, true), normalMap: this._normal(256, (u, v) => (v < 0.05 || v > 0.95 ? 1 : rib(u)), 1.1), roughness: 0.42, metalness: 0.35, envMapIntensity: 0.7 });

    // asfalto com poças: a rugosidade cai onde há água
    const A = 1024, [ac, ag] = canvas(A, A), [rc, rg] = canvas(A, A);
    ag.fillStyle = "#3b3e44";
    ag.fillRect(0, 0, A, A);
    rg.fillStyle = "rgb(0,150,0)";
    rg.fillRect(0, 0, A, A);
    for (let i = 0; i < 26000; i++) {
      const v = 38 + rnd() * 48;
      ag.fillStyle = `rgba(${v},${v + 2},${v + 6},.5)`;
      ag.fillRect(rnd() * A, rnd() * A, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    ag.strokeStyle = "rgba(25,26,30,.7)";
    for (let i = 0; i < 16; i++) {
      let x = rnd() * A, y = rnd() * A;
      ag.beginPath();
      ag.moveTo(x, y);
      for (let k = 0; k < 14; k++) ag.lineTo((x += (rnd() - 0.5) * 60), (y += rnd() * 30));
      ag.stroke();
    }
    const blot = (ctx, x, y, r, col) => {
      // repete nas bordas para a textura continuar sem emenda
      for (const ox of [-A, 0, A])
        for (const oy of [-A, 0, A]) {
          if (x + ox + r < 0 || x + ox - r > A || y + oy + r < 0 || y + oy - r > A) continue;
          const gr = ctx.createRadialGradient(x + ox, y + oy, r * 0.15, x + ox, y + oy, r);
          gr.addColorStop(0, `rgba(${col},1)`);
          gr.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = gr;
          ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
    };
    for (let i = 0; i < 11; i++) {
      const x = rnd() * A, y = rnd() * A;
      for (let k = 0; k < 6; k++) {
        const px = x + (rnd() - 0.5) * 120, py = y + (rnd() - 0.5) * 90, r = 16 + rnd() * 42;
        blot(rg, px, py, r, "0,34,0");
        blot(ag, px, py, r, "40,44,52");
      }
    }
    M.ground = std({ map: this._tex(ac, true), roughnessMap: this._tex(rc), roughness: 1, metalness: 0, envMapIntensity: 1.1 });

    // concreto
    const [cc, cg] = canvas(512, 512);
    cg.fillStyle = "#a9abab";
    cg.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const v = 130 + rnd() * 70;
      cg.fillStyle = `rgba(${v},${v},${v},.35)`;
      cg.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    cg.fillStyle = "rgba(40,42,46,.55)";
    cg.fillRect(0, 0, 512, 3);
    cg.fillRect(0, 0, 3, 512);
    M.concrete = std({ map: this._tex(cc, true), roughness: 0.7, metalness: 0, envMapIntensity: 0.5 });

    M.metal = std({ roughness: 0.45, metalness: 0.5 });
    M.paint = std({ roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    M.wood = this._pbr("assets/textures/pbr/weathered_planks_diff_1k.jpg", 0.75, "assets/textures/pbr/weathered_planks_nor_gl_1k.jpg", 0.9);
    M.wood.color.setScalar(2.2); // a textura é escura demais para a luz da noite
    // luminosos em HDR: alimentam o brilho do pós-processamento
    const glow = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), fog: false });
    M.sodium = glow(SODIUM, 5);
    M.led = glow(LED, 5);
    M.window = glow(0xffc77a, 1.5);
    M.red = glow(0xff2010, 6);

    this.waterN = this._normal(256, (u, v) => {
      const T = 6.2832;
      return Math.sin((u * 3 + v) * T) * 0.5 + Math.sin((v * 4 - u * 2) * T) * 0.35 + Math.sin((u * 7 + v * 5) * T) * 0.15;
    }, 5);
    this.waterN.repeat.set(26, 14);
    M.water = new THREE.MeshStandardMaterial({ color: 0x0b1a26, roughness: 0.12, metalness: 0.2, envMap: env, envMapIntensity: 1.6, normalMap: this.waterN });
  }

  // ───────── peças ─────────
  // pilha de contêineres: centro, eixo, comprimento, cores (uma por andar), piso
  _stack(cx, cz, axis, len, colors, y0) {
    const hx = axis === "x" ? len / 2 : CW / 2, hz = axis === "z" ? len / 2 : CW / 2, base = y0 || 0;
    colors.forEach((col, i) => {
      const y = base + i * CH;
      this.box(cx - hx, y, cz - hz, cx + hx, y + CH, cz + hz, this.mats.box, CH, col, { solid: false, ao: i ? 0.9 : 0.6 });
      this._doors(cx, cz, axis, len, y, col, i % 2 ? 1 : -1);
    });
    this.world.addSolid(cx - hx, base, cz - hz, cx + hx, base + colors.length * CH, cz + hz);
  }
  // portas: moldura, junção central e quatro varões
  _doors(cx, cz, axis, len, y, col, side) {
    const e = side * (len / 2), M = this.mats, bar = (o, w, y0, y1, d, tint) => {
      const a = e + side * d, lo = Math.min(e, a), hi = Math.max(e, a);
      if (axis === "x") this._deco(cx + lo, y + y0, cz + o - w, cx + hi, y + y1, cz + o + w, M.metal, tint);
      else this._deco(cx + o - w, y + y0, cz + lo, cx + o + w, y + y1, cz + hi, M.metal, tint);
    };
    for (const o of [-0.85, -0.35, 0.35, 0.85]) bar(o, 0.025, 0.15, CH - 0.15, 0.06, 0xb8bcc0);
    bar(0, 0.02, 0.1, CH - 0.1, 0.02, 0x101214);
    for (const o of [-0.6, 0.6]) bar(o, 0.14, 1.05, 1.13, 0.08, 0x8a8e92);
  }
  // refletor: poste, cabeça luminosa, facho e luz
  _tower(x, z, dx, dz, hex, h) {
    const M = this.mats, H = h || 9;
    this.box(x - 0.45, 0, z - 0.45, x + 0.45, 0.8, z + 0.45, M.concrete, 2, 0xffffff);
    this.world.addSolid(x - 0.15, 0, z - 0.15, x + 0.15, H, z + 0.15);
    this._deco(x - 0.12, 0.8, z - 0.12, x + 0.12, H, z + 0.12, M.metal, 0x6a7078, true);
    const hx = x + dx * 0.9, hz = z + dz * 0.9;
    this._deco(Math.min(x, hx) - 0.06, H - 0.1, Math.min(z, hz) - 0.06, Math.max(x, hx) + 0.06, H, Math.max(z, hz) + 0.06, M.metal, 0x6a7078);
    this._deco(hx - 0.45, H - 0.28, hz - 0.45, hx + 0.45, H - 0.1, hz + 0.45, M.metal, 0x30343a);
    this._deco(hx - 0.38, H - 0.33, hz - 0.38, hx + 0.38, H - 0.28, hz + 0.38, hex === LED ? M.led : M.sodium);
    this._halo(hx, H - 0.35, hz, hex, 3.2);
    this._cone(hx, H - 0.3, hz, hex, H - 0.3, 4.6);
    this._light(hx, H - 0.7, hz, hex, 5, 28);
  }
  // caminhão com carreta ao longo de x; dir = lado da cabine
  _truck(x, z, dir, col, cargo) {
    const M = this.mats, X = (a, b) => [Math.min(x + a * dir, x + b * dir), Math.max(x + a * dir, x + b * dir)];
    let [a, b] = X(-6.2, 6.1);
    this._deco(a, 0.95, z - 1.1, b, 1.2, z + 1.1, M.metal, 0x23262a, true);
    this._stackVisual(x, z, 12.2, 1.2, cargo);
    [a, b] = X(6.4, 8.6);
    this._deco(a, 0.6, z - 1.2, b, 2.0, z + 1.2, M.metal, col, true);
    this._deco(a, 2.0, z - 1.15, (a + b) / 2 + 0.7, 3.3, z + 1.15, M.metal, col, true);
    [a, b] = X(8.6, 8.64);
    for (const s of [-0.85, 0.85]) this._deco(a, 0.95, z + s - 0.2, b, 1.15, z + s + 0.2, M.led);
    [a, b] = X(7.75, 7.95);
    this._deco(a, 2.1, z - 1.05, b, 3.0, z + 1.05, M.metal, 0x0c1118);
    const w = new THREE.CylinderGeometry(0.5, 0.5, 0.35, 14);
    w.rotateX(Math.PI / 2);
    for (const o of [-5, -3.8, 5.2, 7.7])
      for (const s of [-0.95, 0.95]) {
        const m = new THREE.Mesh(w, this._tire || (this._tire = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.9 })));
        m.position.set(x + o * dir, 0.5, z + s);
        this._add(m);
      }
    [a, b] = X(-6.2, 8.6);
    this.world.addSolid(a, 0, z - CW / 2, b, 1.2 + CH, z + CW / 2);
  }
  _stackVisual(x, z, len, y, col) {
    this.box(x - len / 2, y, z - CW / 2, x + len / 2, y + CH, z + CW / 2, this.mats.box, CH, col, { solid: false });
  }
  // ───────── traçado ─────────
  build() {
    const M = this.mats, W = this.world;
    this.playerSpawn = { x: 0, z: 41, yaw: 0 };

    // chão, com o cais terminando em z = -46
    const gg = new THREE.PlaneGeometry(130, 106);
    gg.rotateX(-Math.PI / 2);
    gg.translate(0, 0, 7);
    const gp = gg.attributes.position, gc = new Float32Array(gp.count * 3).fill(1);
    for (let i = 0; i < gp.count; i++) gg.attributes.uv.setXY(i, gp.getX(i) / 21, gp.getZ(i) / 21);
    gg.setAttribute("color", new THREE.BufferAttribute(gc, 3));
    const ground = new THREE.Mesh(gg, M.ground);
    ground.receiveShadow = true;
    this._add(ground);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(520, 280).rotateX(-Math.PI / 2), M.water);
    water.position.set(0, -1.4, -186);
    this._add(water);
    this._deco(-65, -1.6, -46.4, 65, 0.02, -46, M.concrete, 0x8a8c8e);

    // muros do terminal; no cais, barreira invisível que não bloqueia tiros
    for (const w of [[-51, 47, 51, 48], [-51, -46, -49.5, 47], [49.5, -46, 51, 47]]) {
      this.box(w[0], 0, w[1], w[2], 4.2, w[3], M.concrete, 3, 0x9ea4aa);
      this._deco(w[0], 4.2, w[1], w[2], 4.35, w[3], M.metal, 0x3a3f46, true);
    }
    W.addSolid(-51, 0, -47.5, 51, 12, -45.2, { noRay: true });
    this._deco(-49.5, 0, -46, 49.5, 0.22, -45.5, M.metal, YELLOW);
    for (let x = -45; x <= 45; x += 9) {
      this._deco(x - 0.22, 0, -45.3, x + 0.22, 0.55, -44.86, M.metal, 0x24272c, true);
      this._deco(x - 0.32, 0.55, -45.4, x + 0.32, 0.7, -44.76, M.metal, 0x24272c, true);
    }

    this._warehouse();
    this._dock();
    this._office();
    this._crane();
    this._ship();

    // passarela central: 2 fileiras de contêineres com escada em cada ponta
    for (const x of [-1.27, 1.27]) for (const [z, col] of [[-3.9, x < 0 ? TEAL : GREY], [8.3, x < 0 ? ORANGE : TEAL]]) {
      this.box(x - 1.27, 0, z - 6.1, x + 1.27, CH, z + 6.1, M.box, CH, col, { walk: true, ao: 0.6 });
    }
    this.stairs(-1.3, 14.4, 1.3, 21.4, "-z", CH, 13, M.metal, 0x7a828c);
    this.stairs(-1.3, -17, 1.3, -10, "+z", CH, 13, M.metal, 0x7a828c);
    // proteções lá em cima; o sólido desce para dentro do contêiner para a navegação enxergar
    for (const [x, z, sx, sz] of [[-1.7, 10.5, 1.4, 1.4], [1.7, 4, 1.4, 1.8], [-1.7, -2.5, 1.4, 1.6], [1.7, -7.5, 1.4, 1.4]]) {
      this.box(x - sx / 2, CH, z - sz / 2, x + sx / 2, CH + 1.15, z + sz / 2, M.wood, 1.6, 0xe0c498, { solid: false });
      W.addSolid(x - sx / 2, 1.5, z - sz / 2, x + sx / 2, CH + 1.15, z + sz / 2);
    }

    // pilhas do pátio [x, z, eixo, comprimento, cores de baixo para cima]
    const L = 12.2, C = 6.1;
    const stacks = [
      [-16, 17, "z", L, [BLUE, RED]], [-16, 0, "z", C, [GREEN, GREY, ORANGE]], [-16, -15, "z", L, [RED, BLUE]],
      [-8.6, 21, "z", C, [YELLOW]], [-8.6, 6, "z", L, [GREY, BLUE, RED]], [-8.6, -9, "z", C, [ORANGE, GREEN]], [-8.6, -21.5, "z", L, [BLUE]],
      [9, 19, "z", L, [RED, GREEN]], [9, 3, "z", L, [BLUE]], [9, -14, "z", L, [GREY, ORANGE]],
      [17, 25, "z", C, [TEAL, BLUE]], [17, 10, "z", L, [GREEN, RED, GREY]], [17, -7, "z", L, [ORANGE, TEAL]], [17, -22, "z", C, [RED]],
      [-30, 22, "x", L, [GREEN, BLUE]], [-44, 21, "x", C, [ORANGE]], [-23, 37, "z", C, [GREY, RED]], [-42.5, 42, "x", L, [BLUE]],
      [24, 37, "x", L, [RED, YELLOW]], [42, 40, "x", L, [GREEN]],
      [-24, -36, "x", L, [ORANGE, BLUE]], [-40, -28, "x", L, [GREY]], [-6, -35, "x", L, [GREEN]], [15, -37, "x", C, [BLUE, RED]], [35, -31, "x", L, [TEAL, GREY]], [45.5, -24.5, "z", C, [RED]],
    ];
    for (const s of stacks) this._stack(...s);
    this._truck(-36, 31, 1, 0x2a5a94, GREY);
    this._truck(25, 4, -1, 0xa83a28, GREEN);

    for (const b of [[0, 33, "x"], [-10, 34, "x"], [9, 32, "x"], [-3, 26, "z"], [4.6, 27, "x"], [-20, 27, "z"], [21, 20, "x"], [-3, -23, "x"], [4, -28, "x"], [-14, -29, "x"], [24, -24, "x"], [-32, -38, "z"], [28, -39, "x"], [-24, -22, "x"], [40, 14, "x"], [6, 42, "z"]]) this._barrier(...b);
    [[-12, 11, 1.4, 1.3], [-12.6, -3, 1.2, 1.1], [5.2, 9.5, 1.3, 1.2], [5.6, -7, 1.4, 1.3], [13, 1.5, 1.3, 1.2], [13, -17, 1.4, 1.3], [-20, 8, 1.4, 1.2], [-20.5, -10, 1.3, 1.2], [20.5, -14, 1.4, 1.3], [-5, 40, 1.4, 1.2], [14, 41, 1.6, 1.3], [-31, 40, 1.5, 1.3], [33, 41, 1.4, 1.2], [-46, -40, 1.6, 1.4], [6, -41, 1.5, 1.2], [44, -40, 1.6, 1.4], [-17, -41, 1.4, 1.2], [27, 14, 1.3, 1.2]]
      .forEach((c, i) => this._crate(c[0], c[1], c[2], c[3], 0, i));
    this._placeProps([
      ["prop_generator", -22, -3, 0, 1.4, 0], ["prop_generator", 45, 35, 1.57, 1.4, 0], ["prop_generator", -47, -20, 1.57, 1.4, 0],
      ["prop_pipes", 26, 27.5, 0, 2.2, 0, null, false],
    ]);

    // refletores
    this._tower(-4.8, 30, 0.7, -0.7, SODIUM);
    this._tower(-21.5, 13, 1, 0, SODIUM);
    this._tower(21.5, 29.5, -1, 0, LED);
    this._tower(-12.3, -26.5, 0, 1, LED);
    this._tower(13, -26.5, 0, -1, SODIUM);
    this._tower(-36, -40.5, 0, 1, SODIUM);
    this._tower(46.5, -38, -0.7, 0.7, SODIUM);

    // faixas pintadas
    for (const x of [-12.3, -5, 5.2, 13]) for (let z = -24; z < 25; z += 4) this._deco(x - 0.07, 0.004, z, x + 0.07, 0.012, z + 2.2, M.paint, 0xc8a23a);
    for (const z of [-30.6, -42.4]) this._deco(-49, 0.004, z - 0.07, 49, 0.03, z + 0.07, M.metal, 0x777d84);
    for (let x = -46; x < 47; x += 1.6) this._deco(x, 0.004, -44.6, x + 0.8, 0.012, -44.2, M.paint, 0xd8b03a);

    const red = [[-4.4, 17, 0], [5, -2, 0], [-12.5, 21, 0], [-20.4, -18, 0], [12.9, 12, 0], [13, -8, 0], [21, -3, 0], [-5, -13, 0], [-26, 27, 0], [-38, 18, 0], [28, 33, 0], [38, 35, 0], [-10, -39, 0], [-9.1, -39.5, 0], [22, -33, 0], [30, -36, 0], [-34, -33, 0], [-47, -33, 0], [-31, 9, 0], [-31, -10, 0], [-43, -11, 0], [34, -12.5, 1.2], [47, 4, 1.2], [35, 6, 1.2]];
    for (const b of red) this._barrel(b[0], b[1], b[2], true);
    for (const b of [[-14, 30, 0], [13, 33.5, 0], [-20.5, 3, 0], [2.6, -38, 0], [40, -36, 0], [-43, 36, 0]]) this._barrel(b[0], b[1], b[2], false);

    this._merge();
    this._skyline();
    this._sky();
    this._rain();

    W.buildNav();
    this._points(
      [[0, 8], [0, -6], [0, 25], [-12.4, 5], [-12.4, -20], [-5, 0], [-5, -26], [5.4, 14], [5.4, -12], [13, 6], [13, -20], [21, 10], [21, -18], [-22, 18], [-29, 0], [-42, 0], [-37, -20], [-30, -30], [-10, -31], [10, -32], [30, -26], [34, -4], [44, -10], [44, 8], [27, 24], [-34, 36], [36, 36], [-15, 38], [12, 37]],
      [[-37, -33], [-46, -36], [-28, -41], [-12, -42], [-2, -40], [9, -40], [20, -41], [30, -43], [44, -34], [30, -22], [-40, -18], [-28, -19], [44, -12], [-44, 0], [-30, 4], [4.5, -33]],
    );
  }

  _warehouse() {
    const M = this.mats, H = 7, D = 4.2, wall = (x0, z0, x1, z1, y0, y1) => this.box(x0, y0, z0, x1, y1, z1, M.box, CH * 1.6, 0x8fa0ac, { ao: y0 ? 1 : 0.6 });
    for (const z of [-14.5, 14]) {
      wall(-49.5, z, -40, z + 0.5, 0, H);
      wall(-34, z, -25, z + 0.5, 0, H);
      wall(-40, z, -34, z + 0.5, D, H);
    }
    wall(-49.5, -14, -49, 14, 0, H);
    for (const [a, b] of [[-14, -9], [-4, 3], [8, 14]]) wall(-25.5, a, -25, b, 0, H);
    for (const [a, b] of [[-9, -4], [3, 8]]) wall(-25.5, a, -25, b, D, H);
    this.box(-49.5, H, -14.8, -24.7, H + 0.3, 14.8, M.concrete, 3, 0x59616a, { ao: 1 });
    this.roof = [-49.5, -14.8, -24.7, 14.8, H + 0.3];
    // batentes amarelos, letreiro e janelas altas
    for (const [a, b] of [[-9, -4], [3, 8]]) for (const z of [a, b - 0.2]) this._deco(-25.6, 0, z, -24.9, D, z + 0.2, M.metal, YELLOW);
    for (const z of [-11.5, -0.5, 11]) this._deco(-25.02, 5, z - 1.6, -24.96, 6, z + 1.6, M.window);
    // estantes com carga
    const rack = (x0, z0, x1, z1) => {
      this.world.addSolid(x0, 0, z0, x1, 3.6, z1);
      for (const y of [0.1, 1.25, 2.4]) {
        this._deco(x0, y, z0, x1, y + 0.1, z1, M.metal, 0xc4681c, true);
        for (let z = z0 + 0.7, i = 0; z < z1 - 0.3; z += 1.35, i++) this._deco(x0 + 0.12, y + 0.1, z - 0.55, x1 - 0.12, y + 0.72 + ((i * 7 + y * 10) % 4) * 0.09, z + 0.55, M.wood, i % 2 ? 0xcfae7e : 0xf0d8b0, true);
      }
      for (const z of [z0, (z0 + z1) / 2, z1 - 0.1]) for (const x of [x0, x1 - 0.1]) this._deco(x, 0, z, x + 0.1, 3.6, z + 0.1, M.metal, 0x2c5f9e, true);
    };
    rack(-47.4, -9, -46, 9);
    rack(-39, -9, -37.6, -2.5);
    rack(-39, 2.5, -37.6, 9);
    [[-32, 0, 1.6, 1.4], [-42.5, 5, 1.5, 1.3], [-42.5, -6, 1.4, 1.2], [-29, 11.5, 1.6, 1.4], [-30, -5.5, 1.3, 1.2]].forEach((c, i) => this._crate(c[0], c[1], c[2], c[3], 0, i));
    for (const [x, z] of [[-32, -1], [-43, 0]]) {
      this._deco(x - 0.9, 5.75, z - 0.12, x + 0.9, 5.83, z + 0.12, M.led);
      this._deco(x - 1, 5.83, z - 0.2, x + 1, 5.95, z + 0.2, M.metal, 0x30343a);
      this._light(x, 4.6, z, 0xffe2b8, 3, 21);
    }
  }

  _dock() {
    const M = this.mats, y = 1.2;
    this.box(30, 0, -16, 49.5, y, 10, M.concrete, 3, 0xb4b8bc, { walk: true, ao: 0.7 });
    this._deco(29.98, y - 0.2, -16.02, 49.5, y + 0.01, -15.7, M.metal, YELLOW);
    this._deco(29.98, y - 0.2, -15.7, 30.3, y + 0.01, 10, M.metal, YELLOW);
    this.stairs(26.8, -10, 30, -5, "+x", y, 5, M.concrete, 0xc4c8cc);
    this.stairs(37, 10, 43, 13.2, "-z", y, 5, M.concrete, 0xc4c8cc);
    this.stairs(33, -19.2, 39, -16, "+z", y, 5, M.concrete, 0xc4c8cc);
    // cobertura sobre colunas
    for (const x of [36, 48]) for (const z of [-14, -3, 8]) this.box(x - 0.2, y, z - 0.2, x + 0.2, 6, z + 0.2, M.metal, 2, 0x5a626c);
    this.box(34.5, 6, -15.5, 49.5, 6.25, 9.5, M.concrete, 3, 0x59616a, { ao: 1 });
    this.roof2 = [34.5, -15.5, 49.5, 9.5, 6.25];
    for (const z of [-9, 3]) this._deco(41.2, 5.75, z - 0.1, 43, 5.83, z + 0.1, M.led);
    this._light(42, 4.6, -3, LED, 3, 24);
    this._stack(45, -8, "z", 6.1, [BLUE], y);
    [[33, -2, 1.5, 1.3], [39, -10, 1.5, 1.3], [40, 1, 1.7, 1.4], [44, 5.5, 1.4, 1.2], [33, 8, 1.4, 1.2]].forEach((c, i) => this._crate(c[0], c[1], c[2], c[3], y, i));
  }

  _office() {
    const M = this.mats;
    this.box(31, 0, 18, 47, 6.4, 31, M.concrete, 3.2, 0x8894a0);
    this._deco(30.8, 6.4, 17.8, 47.2, 6.7, 31.2, M.metal, 0x3a4048, true);
    for (const y of [1.1, 4.2]) {
      for (let x = 33; x < 46; x += 2.6) for (const z of [17.97, 31]) this._deco(x, y, z, x + 1.6, y + 1.2, z + 0.03, (x * 3 + y * 10) % 4 < 2.4 ? M.window : M.metal, 0x141c28);
      for (let z = 19.5; z < 30; z += 2.6) this._deco(30.97, y, z, 31, y + 1.2, z + 1.6, (z * 2 + y * 7) % 5 < 2.6 ? M.window : M.metal, 0x141c28);
    }
    // antena com luz de obstáculo
    this._deco(38.9, 6.7, 24.4, 39.1, 14, 24.6, M.metal, 0xb8bcc0);
    this.beacons = [this._halo(39, 14.1, 24.5, 0xff3018, 2.4)];
  }

  // guindaste de cais: pórtico sobre trilhos com lança até o navio
  _crane() {
    const M = this.mats, Y = 0xb8501c, H = 19;
    for (const x of [3, 25]) for (const z of [-42.4, -30.6]) {
      this.box(x - 0.55, 0, z - 0.55, x + 0.55, H, z + 0.55, M.metal, 3, Y);
      this.box(x - 1.3, 0, z - 0.75, x + 1.3, 0.9, z + 0.75, M.metal, 3, 0x33383e);
    }
    for (const x of [3, 25]) for (const y of [7, H]) this._deco(x - 0.4, y - 0.8, -42.4, x + 0.4, y, -30.6, M.metal, Y, true);
    for (const z of [-42.4, -30.6]) this._deco(3, H - 0.9, z - 0.4, 25, H, z + 0.4, M.metal, Y, true);
    for (const x of [12.4, 15.6]) this._deco(x - 0.3, H, -78, x + 0.3, H + 1.2, -24, M.metal, Y, true);
    for (let z = -77; z < -24; z += 4) this._deco(12.4, H + 0.2, z, 15.6, H + 0.4, z + 0.25, M.metal, Y);
    this._deco(12, H + 1.2, -32, 16, H + 4, -26, M.metal, 0x8a9098, true);
    this._deco(12.6, H - 2.4, -40, 15.4, H - 0.2, -37.6, M.metal, 0x8a9098, true);
    this._deco(12.7, H - 2, -40.04, 15.3, H - 1, -40, M.window);
    // contêiner suspenso
    for (const x of [12, 16]) this._deco(x - 0.03, 11.6, -36.03, x + 0.03, H, -35.97, M.metal, 0x101214);
    this.box(8, 9, -37.2, 20, 11.6, -34.8, M.box, CH, YELLOW);
    for (const [x, z] of [[3, -30], [25, -30]]) this._deco(x - 0.4, H - 1.3, z, x + 0.4, H - 0.9, z + 0.3, M.led);
    this.beacons.push(this._halo(14, H + 4.4, -29, 0xff3018, 3), this._halo(14, H + 1.6, -77.5, 0xff3018, 3));
  }

  // navio atracado, fora da área jogável
  _ship() {
    const M = this.mats, rnd = rng(23), cols = [RED, BLUE, GREEN, ORANGE, GREY, TEAL, YELLOW];
    this.box(-58, -1.5, -68, 44, 1.2, -49, M.metal, 4, 0x6a1c16, { ao: 1 });
    this.box(-60, 1.2, -68.4, 46, 5.4, -48.6, M.metal, 4, 0x1a2028, { ao: 1 });
    this._deco(-60, 4.9, -48.6, 46, 5.1, -48.55, M.metal, 0xd8dce0);
    for (let x = -36; x < 40; x += 6.6)
      for (let z = -66; z < -50; z += 2.7) {
        const n = 1 + Math.floor(rnd() * 4);
        for (let i = 0; i < n; i++) this.box(x, 5.4 + i * CH, z, x + 6.2, 5.4 + (i + 1) * CH, z + CW, M.box, CH, cols[Math.floor(rnd() * 7)], { solid: false, cast: false, ao: 0.8 });
      }
    this._deco(-56, 5.4, -66, -44, 19, -51, M.metal, 0xb8bec4);
    this._deco(-58, 19, -68, -42, 21.4, -49, M.metal, 0xc8ced4);
    this._deco(-57.5, 19.7, -48.98, -42.5, 20.7, -48.9, M.window);
    this._deco(-41.98, 19.7, -67, -41.9, 20.7, -50, M.window);
    for (let y = 7; y < 18; y += 2.6) for (let x = -55; x < -45; x += 2) if (rnd() > 0.35) this._deco(x, y, -50.98, x + 0.9, y + 0.9, -50.9, M.window);
    this._deco(-51, 21.4, -60, -49, 27, -57, M.metal, RED);
    this.beacons.push(this._halo(-50, 27.5, -58, 0xff3018, 3));
  }

  // cidade ao redor: prédios escuros com janelas acesas
  _skyline() {
    const rnd = rng(31), [c, g] = canvas(128, 256);
    g.fillStyle = "#0a0f18";
    g.fillRect(0, 0, 128, 256);
    for (let y = 6; y < 250; y += 10) for (let x = 5; x < 122; x += 10) {
      if (rnd() > 0.34) continue;
      g.fillStyle = ["#ffcf86", "#ffb45c", "#cfe0ff"][Math.floor(rnd() * 3)];
      g.globalAlpha = 0.35 + rnd() * 0.65;
      g.fillRect(x, y, 5, 5);
    }
    const mat = new THREE.MeshBasicMaterial({ map: this._tex(c, true), fog: false, color: 0xb0b8c8 });
    for (let i = 0; i < 58; i++) {
      const a = (i / 58) * Math.PI * 2 + rnd() * 0.08, far = Math.sin(a) < -0.25, r = far ? 235 + rnd() * 40 : 88 + rnd() * 60;
      const w = 9 + rnd() * 13, h = (far ? 14 : 10) + rnd() * rnd() * 58, geo = new THREE.BoxGeometry(w, h, w), uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * w) / 22 + (i % 5) * 0.2, (uv.getY(k) * h) / 44);
      for (let k = 8; k < 16; k++) uv.setXY(k, 0.005, 0.005); // topo e base sem janelas
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(a) * r, h / 2 - 1.5, Math.sin(a) * r);
      m.rotation.y = rnd() * 1.5;
      this._add(m);
    }
  }

  _sky() {
    const [c, g] = canvas(1024, 512), rnd = rng(5), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, "#050914");
    gr.addColorStop(0.3, "#0d1830");
    gr.addColorStop(0.46, "#25304a");
    gr.addColorStop(0.5, "#5a4640");
    gr.addColorStop(1, "#1a1c24");
    g.fillStyle = gr;
    g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 420; i++) {
      g.fillStyle = `rgba(210,225,255,${rnd() * 0.7})`;
      g.fillRect(rnd() * 1024, rnd() * 190, 1, 1);
    }
    for (let i = 0; i < 90; i++) {
      const x = rnd() * 1024, y = 60 + rnd() * 170, r = 40 + rnd() * 90;
      g.save();
      g.translate(x, y);
      g.scale(1, 0.28);
      const b = g.createRadialGradient(0, 0, 0, 0, 0, r), v = 26 + rnd() * 26;
      b.addColorStop(0, `rgba(${v},${v + 8},${v + 24},.5)`);
      b.addColorStop(1, `rgba(${v},${v + 8},${v + 24},0)`);
      g.fillStyle = b;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
    }
    const sky = new THREE.Mesh(new THREE.SphereGeometry(330, 32, 20), new THREE.MeshBasicMaterial({ map: this._tex(c, true), side: THREE.BackSide, depthWrite: false, fog: false }));
    this._add(sky);
    const o = window.LEVELS.porto.env.sun[2], p = new THREE.Vector3(o[0], o[1], o[2]).normalize().multiplyScalar(300);
    this._halo(p.x, p.y, p.z, 0x9db8ff, 120).material.opacity = 0.35;
    const moon = new THREE.Mesh(new THREE.CircleGeometry(8, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfe8ff).multiplyScalar(2.6), fog: false }));
    moon.position.copy(p);
    moon.lookAt(0, 0, 0);
    this._add(moon);
  }

  // chuva: riscos animados no shader em volta da câmera; não aparecem sob as coberturas
  _rain() {
    const N = 2600, pos = new Float32Array(N * 6), end = new Float32Array(N * 2), rnd = rng(77);
    for (let i = 0; i < N; i++) {
      const p = [rnd() * 44, rnd() * 20, rnd() * 44];
      pos.set([...p, ...p], i * 6);
      end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("tip", new THREE.BufferAttribute(end, 1));
    this.rainU = { t: { value: 0 }, cam: { value: new THREE.Vector3() }, roofs: { value: [this.roof, this.roof2].map((r) => new THREE.Vector4(r[0], r[1], r[2], r[3])) }, tops: { value: [this.roof[4], this.roof2[4]] } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.rainU,
      vertexShader: `
        uniform float t; uniform vec3 cam; attribute float tip; varying vec3 w; varying float a;
        void main(){
          vec3 b = vec3(44.0, 20.0, 44.0), p = position + vec3(t * 1.6, -t * 21.0, t * 0.7);
          p = mod(p - cam, b) - b * vec3(0.5, 0.4, 0.5) + cam;
          p += tip * vec3(-0.045, 0.6, -0.02);
          w = p; a = (1.0 - tip) * smoothstep(22.0, 8.0, distance(p.xz, cam.xz));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec4 roofs[2]; uniform float tops[2]; varying vec3 w; varying float a;
        void main(){
          if (w.y < 0.0) discard;
          for (int i = 0; i < 2; i++)
            if (w.y < tops[i] && w.x > roofs[i].x && w.z > roofs[i].y && w.x < roofs[i].z && w.z < roofs[i].w) discard;
          gl_FragColor = vec4(0.62, 0.72, 0.9, a * 0.34);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
      transparent: true, depthWrite: false,
    });
    const o = new THREE.LineSegments(g, m);
    o.frustumCulled = false;
    this._add(o);
  }

  _covered(x, z) {
    return [this.roof, this.roof2].some((r) => x > r[0] && z > r[1] && x < r[2] && z < r[3]);
  }

  update(dt) {
    super.update(dt);
    const FX = window.FX, cam = FX.camera.position;
    this.time = (this.time || 0) + dt;
    this.rainU.t.value = this.time % 440; // período comum às três direções: o risco não salta
    this.rainU.cam.value.copy(cam);
    this.waterN.offset.set(this.time * 0.012, this.time * 0.02);
    const on = this.time % 2 < 1 ? 0.85 : 0.08;
    for (const b of this.beacons) b.material.opacity = on;
    // respingos no chão
    for (let i = Math.random() < dt * 45 ? 2 : 0; i > 0; i--) {
      const a = Math.random() * 6.283, r = 1.5 + Math.random() * 9, x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r;
      if (this._covered(x, z)) continue;
      const y = this.world.groundAt(x, z, 50);
      FX.parts.emit({ x, y: y + 0.03, z }, 0, 0.7, 0, 0.16, { s0: 0.03, s1: 0.13, color: 0x9fb4d0, opacity: 0.4, grav: -6 });
    }
  }
}

window.LEVELS.porto = {
  name: "PORTO NOTURNO", sub: "Terminal de contêineres sob chuva: corredores, armazém e passarela", Arena: Harbor,
  special: "shield", boss: "ram", power: { title: "Ligue os guindastes" },
  env: {
    bg: 0x0d1524, fog: 0x18223a, density: 0.0105, exposure: 1.25,
    hemi: [0x7f9ad0, 0x343a48, 0.42], ambient: [0xa8b8e0, 0.12], sun: [0x9db8ff, 0.6, [30, 50, 24]],
    fx: { impact: 0x5c626c, blast: 0x50545c, motes: 0x7f90b0 }, sound: "porto",
  },
};
})();
