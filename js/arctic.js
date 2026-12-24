// ═══════════════════════════════════════════════════════════
// BASE NO ÁRTICO — estação de pesquisa num crepúsculo polar, sob nevasca e aurora
// Jogador ao sul (+Z); estação sobre plataforma no centro (1,2 m); hangar a oeste (-X);
// platô do radar a leste (+X, 2,4 m); pouso e helicóptero caído ao norte (-Z).
// ═══════════════════════════════════════════════════════════
(function () {
"use strict";
const { canvas, rng } = window.ArenaKit;
const ORANGE = 0xd8641c, WHITE = 0xe4eaee, NAVY = 0x2a4a6c, STEEL = 0x8a98a4;
const WARM = 0xffb45c, COLD = 0xbfe0ff;
const ST = 1.2, HILL = 2.4;

class Arctic extends window.Arena {
  materials() {
    const env = this._environment(0x5a7090, [COLD, WARM, COLD]), M = this.mats, rnd = rng(29);
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, envMap: env, ...o });
    const S = 512, T = 6.2832;

    // neve: ondulação do vento no relevo, brilho de cristais na cor
    const [sc, sg] = canvas(S, S);
    sg.fillStyle = "#dfe8f0";
    sg.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const v = 205 + rnd() * 50;
      sg.fillStyle = `rgba(${v - 10},${v},${Math.min(255, v + 10)},.4)`;
      sg.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 3, 1 + rnd() * 1.5);
    }
    const drift = (u, v) => Math.sin((v * 5 + Math.sin(u * T) * 0.35) * T) * 0.5 + Math.sin((v * 11 + u * 3 + Math.sin(u * 2 * T) * 0.3) * T) * 0.25 + Math.sin((u * 7 - v * 2) * T) * 0.15;
    M.snow = std({ map: this._tex(sc, true), normalMap: this._normal(256, drift, 1.6), roughness: 0.82, envMapIntensity: 0.35 });

    // gelo: fundo azul com rachaduras claras
    const [ic, ig] = canvas(S, S);
    ig.fillStyle = "#7fb0cc";
    ig.fillRect(0, 0, S, S);
    for (let i = 0; i < 46; i++) {
      let x = rnd() * S, y = rnd() * S, a = rnd() * T;
      ig.strokeStyle = `rgba(235,248,255,${0.25 + rnd() * 0.5})`;
      ig.lineWidth = 0.6 + rnd() * 1.8;
      ig.beginPath();
      ig.moveTo(x, y);
      for (let k = 0; k < 9; k++) {
        a += (rnd() - 0.5) * 1.1;
        x += Math.cos(a) * 22;
        y += Math.sin(a) * 22;
        ig.lineTo(x, y);
      }
      ig.stroke();
    }
    M.ice = std({ map: this._tex(ic, true), roughness: 0.13, envMapIntensity: 1.1 });

    // painel metálico das paredes: nervuras verticais e neve acumulada na base
    const [pc, pg] = canvas(S, S);
    for (let x = 0; x < S; x++) {
      const k = Math.sin((x / S) * 16 * T) > 0.72 ? 176 : 226;
      pg.fillStyle = `rgb(${k},${k},${k})`;
      pg.fillRect(x, 0, 1, S);
    }
    for (let i = 0; i < 70; i++) {
      pg.fillStyle = `rgba(70,60,50,${rnd() * 0.12})`;
      pg.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 6, 30 + rnd() * 120);
    }
    M.panel = std({ map: this._tex(pc, true), normalMap: this._normal(256, (u) => (Math.sin(u * 16 * T) > 0.72 ? 0 : 1), 0.8), roughness: 0.5, metalness: 0.15, envMapIntensity: 0.5 });
    M.metal = std({ roughness: 0.45, metalness: 0.4, envMapIntensity: 0.7 });
    M.floor = std({ roughness: 0.6, metalness: 0.2, envMapIntensity: 0.4 });
    M.concrete = M.metal; // barreiras comuns usam este nome
    M.wood = this._pbr("assets/textures/pbr/weathered_planks_diff_1k.jpg", 0.85, "assets/textures/pbr/weathered_planks_nor_gl_1k.jpg", 0.9);
    M.wood.color.setScalar(1.7);
    const glow = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), fog: false });
    M.warm = glow(WARM, 2.6);
    M.cold = glow(COLD, 3.4);
    M.red = glow(0xff2412, 5);
    M.screen = glow(0x38c8a0, 1.6);
  }

  // parede com neve em cima
  _wall(x0, z0, x1, z1, y0, y1, tint, mat) {
    this.box(x0, y0, z0, x1, y1, z1, mat || this.mats.panel, 3.2, tint || WHITE, { ao: y0 > 2 ? 1 : 0.7 });
  }
  _snowCap(x0, z0, x1, z1, y, h) {
    this._deco(x0 - 0.12, y, z0 - 0.12, x1 + 0.12, y + (h || 0.22), z1 + 0.12, this.mats.snow, 0xffffff, true);
  }
  // refletor em poste
  _lamp(x, z, hex, y0) {
    const M = this.mats, y = y0 || 0;
    this._deco(x - 0.09, y, z - 0.09, x + 0.09, y + 5.2, z + 0.09, M.metal, 0x4a545e, true);
    this.world.addSolid(x - 0.16, y, z - 0.16, x + 0.16, y + 5.2, z + 0.16);
    this._deco(x - 0.4, y + 5.2, z - 0.4, x + 0.4, y + 5.36, z + 0.4, M.metal, 0x2a3038);
    this._deco(x - 0.32, y + 5.14, z - 0.32, x + 0.32, y + 5.2, z + 0.32, hex === WARM ? M.warm : M.cold);
    this._halo(x, y + 5.1, z, hex, 2.6);
    this._cone(x, y + 5.1, z, hex, 5.1, 3.2);
    this._light(x, y + 4.7, z, hex, 3.4, 20);
  }
  _crateAt(x, z, s, h, y) {
    this._crate(x, z, s, h, y, Math.round(x + z) & 1);
    this._snowCap(x - s / 2 + 0.12, z - s / 2 + 0.12, x + s / 2 - 0.12, z + s / 2 - 0.12, y + h, 0.09);
  }
  // blocos de gelo como cobertura natural
  _iceRock(x, z, r, h, seed) {
    const rnd = rng(seed + 3), g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    const key = {};
    for (let i = 0; i < p.count; i++) {
      const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join();
      const f = key[k] || (key[k] = 0.78 + rnd() * 0.42);
      p.setXYZ(i, p.getX(i) * r * 1.12 * f, p.getY(i) * h * f, p.getZ(i) * r * 1.12 * f);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, this._iceMat || (this._iceMat = new THREE.MeshStandardMaterial({ color: 0x9cc8e0, roughness: 0.22, envMap: this.mats.ice.envMap, envMapIntensity: 0.9, flatShading: true })));
    m.position.set(x, 0, z);
    m.castShadow = m.receiveShadow = true;
    this._add(m);
    this.world.addSolid(x - r * 0.8, 0, z - r * 0.8, x + r * 0.8, h * 0.9, z + r * 0.8);
  }

  build() {
    const M = this.mats, W = this.world;
    this.playerSpawn = { x: 0, z: 42, yaw: 0 };
    this.roofs = [];
    this.beacons = [];

    const gg = new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), gp = gg.attributes.position;
    for (let i = 0; i < gp.count; i++) gg.attributes.uv.setXY(i, gp.getX(i) / 9, gp.getZ(i) / 9);
    gg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(gp.count * 3).fill(1), 3));
    const ground = new THREE.Mesh(gg, M.snow);
    ground.receiveShadow = true;
    this._add(ground);
    // lago congelado a sudeste
    const lake = new THREE.CircleGeometry(9.5, 40).rotateX(-Math.PI / 2), lp = lake.attributes.position;
    for (let i = 1; i < lp.count; i++) {
      const a = Math.atan2(lp.getZ(i), lp.getX(i)), k = 1 + Math.sin(a * 3) * 0.12 + Math.sin(a * 5 + 1) * 0.07;
      lp.setXYZ(i, lp.getX(i) * k * 1.25, 0, lp.getZ(i) * k);
    }
    for (let i = 0; i < lp.count; i++) lake.attributes.uv.setXY(i, lp.getX(i) / 7, lp.getZ(i) / 7);
    lake.setAttribute("color", new THREE.BufferAttribute(new Float32Array(lp.count * 3).fill(1), 3));
    const lm = new THREE.Mesh(lake, M.ice);
    lm.position.set(28, 0.025, 27);
    lm.receiveShadow = true;
    this._add(lm);

    this._cliffs();
    this._station();
    this._hangar();
    this._hill();
    this._pad();
    this._camp();

    this._merge();
    this._sky();
    this._snowfall();

    W.buildNav();
    this._points(
      [[0, 30], [-14, 32], [16, 34], [28, 27], [40, 30], [-30, 30], [-42, 24], [-20, 12], [-8, -1], [0, -9], [8, -1], [6, 9], [-6, 10], [-37, 6], [-37, -6], [-24, -16], [-42, -26], [-20, -32], [0, -34], [12, -26], [24, -34], [34, -8], [42, 2], [34, 6], [22, 6], [21, -14], [42, -28], [-10, -20], [0, 18], [44, 16]],
      [[-44, -40], [-34, -42], [-22, -42], [-8, -42], [6, -42], [18, -42], [32, -42], [44, -40], [-46, -22], [46, -26], [-44, -10], [-44, 12], [45, -14], [38, -2], [-46, 34], [46, 38]],
    );
  }

  // muralhas de gelo em volta: malha irregular, colisão reta
  _cliffs() {
    const W = this.world, rnd = rng(13);
    for (const s of [[-52, 46, 52, 49], [-52, -49, 52, -46], [-52, -46, -49, 46], [49, -46, 52, 46]]) W.addSolid(s[0], 0, s[1], s[2], 14, s[3]);
    const N = 150, R = 5, pos = [], idx = [], per = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832, c = Math.cos(a), s = Math.sin(a);
      // retângulo arredondado por fora da área jogável
      const k = 1 / Math.pow(Math.pow(Math.abs(c) / 50, 10) + Math.pow(Math.abs(s) / 47, 10), 0.1);
      per.push([c * k, s * k, 7 + rnd() * 7 + Math.sin(a * 5) * 2]);
    }
    for (let j = 0; j <= R; j++)
      for (let i = 0; i < N; i++) {
        const [x, z, h] = per[i], f = j / R, out = 1 + f * 0.09 + (j ? rnd() * 0.035 : 0);
        pos.push(x * out, j === 0 ? -0.5 : h * Math.pow(f, 0.8) + (rnd() - 0.5) * 1.1, z * out);
      }
    for (let i = 0; i < N; i++) {
      const [x, z, h] = per[i];
      pos.push(x * 1.6, h * 0.7 + rnd() * 3, z * 1.6);
    }
    for (let j = 0; j <= R; j++) for (let i = 0; i < N; i++) {
      const a = j * N + i, b = j * N + ((i + 1) % N), c = a + N, d = b + N;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const f = g.toNonIndexed(), fp = f.attributes.position, n = fp.count, col = new Float32Array(n * 3);
    f.computeVertexNormals();
    // topo e faces inclinadas com neve; paredes com gelo azul
    for (let i = 0; i < n; i++) {
      const up = Math.abs(f.attributes.normal.getY(i)), k = Math.min(1, up * 1.5), v = 0.9 + rnd() * 0.1;
      col.set([(0.36 + 0.6 * k) * v, (0.6 + 0.36 * k) * v, (0.8 + 0.18 * k) * v], i * 3);
    }
    f.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.dispose();
    const m = new THREE.Mesh(f, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, flatShading: true, envMap: this.mats.ice.envMap, envMapIntensity: 0.4 }));
    m.receiveShadow = true;
    this._add(m);
    // montanhas distantes
    const mt = new THREE.MeshStandardMaterial({ color: 0xc4d4e4, roughness: 0.9, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283 + rnd() * 0.15, r = 150 + rnd() * 70, c = new THREE.Mesh(new THREE.ConeGeometry(26 + rnd() * 26, 26 + rnd() * 44, 6, 3), mt);
      const p = c.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (0.9 + Math.sin(k * 7 + i) * 0.16), p.getY(k), p.getZ(k) * (0.9 + Math.cos(k * 5 + i) * 0.16));
      c.position.set(Math.cos(a) * r, 8, Math.sin(a) * r);
      this._add(c);
    }
  }

  // estação: plataforma com dois módulos e pátio
  _station() {
    const M = this.mats, y = ST, H = y + 3.2;
    this.box(-14, 0, -14, 14, y, 6, M.floor, 3, 0x7a868e, { walk: true, ao: 0.7 });
    for (const [a, b, c, d] of [[-14, 5.86, 14, 6.02], [-14, -14.02, 14, -13.86], [-14.02, -14, -13.86, 6], [13.86, -14, 14.02, 6]]) this._deco(a, y - 0.22, b, c, y + 0.012, d, M.metal, 0xe0a020);
    this.stairs(-3, 6, 3, 9, "-z", y, 5, M.metal, 0x9aa6b0);
    this.stairs(-3, -17, 3, -14, "+z", y, 5, M.metal, 0x9aa6b0);
    this.stairs(-17, -3, -14, 2, "+x", y, 5, M.metal, 0x9aa6b0);
    this.stairs(14, -3, 17, 2, "-x", y, 5, M.metal, 0x9aa6b0);

    // módulo habitável (laranja), atravessável de lado a lado
    const mod = (x0, z0, x1, z1, tint, doors) => {
      const t = 0.3, seg = (a, b, f) => f(a, b, y, H);
      for (const [axis, at, lo, hi, side] of [["x", z0, x0, x1, "n"], ["x", z1 - t, x0, x1, "s"], ["z", x0, z0, z1, "w"], ["z", x1 - t, z0, z1, "e"]]) {
        let a = lo;
        for (const d of [...(doors[side] || []), hi + 1.4]) {
          const b = Math.min(hi, d - 1.4);
          if (b > a) seg(a, b, (p, q, l, h) => (axis === "x" ? this._wall(p, at, q, at + t, l, h, tint) : this._wall(at, p, at + t, q, l, h, tint)));
          if (d < hi) {
            const l = y + 2.5;
            if (axis === "x") this._wall(d - 1.4, at, d + 1.4, at + t, l, H, tint);
            else this._wall(at, d - 1.4, at + t, d + 1.4, l, H, tint);
            const e = 0.05;
            if (axis === "x") this._deco(d - 1.4, l - 0.1, at - e, d + 1.4, l, at + t + e, M.metal, 0xe0a020);
            else this._deco(at - e, l - 0.1, d - 1.4, at + t + e, l, d + 1.4, M.metal, 0xe0a020);
          }
          a = d + 1.4;
        }
      }
      this.box(x0 - 0.2, H, z0 - 0.2, x1 + 0.2, H + 0.25, z1 + 0.2, M.metal, 3, 0x59646e, { ao: 1 });
      this._snowCap(x0, z0, x1, z1, H + 0.25, 0.3);
      this.roofs.push([x0, z0, x1, z1, H]);
    };
    mod(-13, -13, 4, -5, ORANGE, { s: [-9, 0], n: [0], w: [-9] });
    mod(6, -12, 13, 4, WHITE, { w: [-8, 0], s: [9.5], e: [-0.5] });
    // janelas acesas
    for (const x of [-5.6, -3.4]) this._deco(x, y + 1.2, -5.0, x + 1.4, y + 2.1, -4.96, M.warm);
    for (const x of [-11, -8, -5]) this._deco(x, y + 1.2, -13.04, x + 1.6, y + 2.1, -13, M.warm);
    for (const z of [-10.6, -5.5]) this._deco(13, y + 1.2, z, 13.04, y + 2.1, z + 2.4, M.warm);
    // interior: beliches, mesas, bancadas de laboratório e telas
    this.box(-12.6, y, -7.4, -10.6, y + 1.05, -5.4, M.wood, 1.6, 0xe8d0a8);
    this.box(-6.8, y, -12.6, -3, y + 0.95, -11.4, M.metal, 2, 0x9aa8b2);
    for (const x of [-6.4, -5.2, -4]) this._deco(x, y + 1.05, -12.5, x + 0.8, y + 1.6, -12.42, M.screen);
    this.box(-5.6, y, -8.6, -3.8, y + 0.95, -7.2, M.wood, 1.6, 0xd8c09a);
    this.box(11.4, y, -11.6, 12.6, y + 0.95, -5, M.metal, 2, 0xb8c4cc);
    for (const z of [-11, -9.4, -7.8]) this._deco(12.55, y + 1.05, z, 12.62, y + 1.7, z + 1, M.screen);
    this.box(8.6, y, -5, 10, y + 1.4, -3.4, M.metal, 2, 0x4a6a84);
    for (const [x, z] of [[-8.5, -9], [-1, -9], [9.5, -7], [9.5, 1]]) this._deco(x - 0.8, H - 0.12, z - 0.12, x + 0.8, H - 0.04, z + 0.12, M.warm);
    this._light(-5, H - 0.7, -9, WARM, 2.8, 15);
    this._light(9.5, H - 0.7, -3.5, WARM, 2.6, 15);
    // pátio da estação
    for (const [x, z] of [[-11, 3.6], [-6.6, -2], [4.4, 4.4]]) this._crateAt(x, z, 1.4, 1.2, y);
    this._placeProps([["prop_generator", -11.6, -2.4, 1.57, 1.4, y]]);
    this._sign(-4.5, H - 0.55, -4.94);
    // antenas no telhado
    for (const [x, z, h] of [[-11, -11, 7], [2, -11, 5], [11, 2, 6]]) {
      this._deco(x - 0.05, H, z - 0.05, x + 0.05, H + h, z + 0.05, M.metal, 0xb8c2ca, true);
      for (let k = 1; k < 4; k++) this._deco(x - 0.7 + k * 0.12, H + h - k * 0.7, z - 0.03, x + 0.7 - k * 0.12, H + h - k * 0.7 + 0.05, z + 0.03, M.metal, 0xb8c2ca);
      this.beacons.push(this._halo(x, H + h + 0.1, z, 0xff3018, 1.6));
    }
  }
  _sign(x, y, z) {
    const [c, g] = canvas(1024, 128);
    g.fillStyle = "#12283c";
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = "#e8f4ff";
    g.font = "700 74px Arial, sans-serif";
    g.textAlign = "center";
    g.fillText("ESTAÇÃO POLAR SETE", 512, 90);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.8), new THREE.MeshBasicMaterial({ map: this._tex(c, true) }));
    m.position.set(x, y, z);
    this._add(m);
  }

  _hangar() {
    const M = this.mats, H = 7, D = 4.4, t = 0.4;
    for (const [a, b] of [[-14, -8], [-2, 3], [9, 14]]) this._wall(-26, a, -26 + t, b, 0, H, NAVY);
    for (const [a, b] of [[-8, -2], [3, 9]]) {
      this._wall(-26, a, -26 + t, b, D, H, NAVY);
      for (const z of [a, b - 0.25]) this._deco(-26.1, 0, z, -25.5, D, z + 0.25, M.metal, 0xe0a020);
    }
    for (const z of [-14, 14 - t]) {
      this._wall(-49, z, -40, z + t, 0, H, NAVY);
      this._wall(-36, z, -26, z + t, 0, H, NAVY);
      this._wall(-40, z, -36, z + t, 3.2, H, NAVY);
    }
    this.box(-49, H, -14.3, -25.5, H + 0.3, 14.3, M.metal, 3, 0x4a545e, { ao: 1 });
    this._snowCap(-49, -14, -25.8, 14, H + 0.3, 0.45);
    this.roofs.push([-49, -14.3, -25.5, 14.3, H]);
    this._deco(-49, 0.004, -13.6, -25.9, 0.015, 13.6, M.floor, 0x5a646c);
    for (let x = -46; x < -27; x += 6) this._deco(x, H - 0.5, -13.6, x + 0.3, H, 13.6, M.metal, 0x6a7680);
    for (const [x, z] of [[-43, -7], [-43, 7], [-32, 0]]) {
      this._deco(x - 1, H - 0.72, z - 0.15, x + 1, H - 0.62, z + 0.15, M.cold);
      this._light(x, H - 1.6, z, COLD, 2.8, 20);
    }
    this._snowcat(-37, 0.5, ORANGE);
    // bancadas, prateleiras e barris de combustível
    this.box(-48.6, 0, -11, -47.2, 2.4, -3, M.metal, 2, 0x8a5a30);
    this.box(-48.6, 0, 4, -47.2, 1, 12, M.metal, 2, 0x5c7284);
    for (const [x, z] of [[-30, -11], [-31.6, 11], [-44, -11.6], [-43.4, 11.4], [-30, 5.6], [-29.4, -4.6]]) this._crate(x, z, 1.6, 1.35, 0, Math.round(x) & 1);
    this._placeProps([["prop_generator", -45.6, 0.4, 1.57, 1.5, 0]]);
  }
  // veículo de esteiras
  _snowcat(x, z, col) {
    const M = this.mats;
    for (const s of [-1, 1]) {
      this._deco(x - 3, 0.12, z + s * 1.45 - 0.45, x + 3, 0.95, z + s * 1.45 + 0.45, M.metal, 0x1c2024, true);
      for (let k = -2.4; k < 2.6; k += 0.95) this._cyl(x + k, 0.52, z + s * 1.93, 0.33, 0.08, "z", M.metal, 0x5a646c);
    }
    this._deco(x - 2.9, 0.95, z - 1.5, x + 2.9, 1.5, z + 1.5, M.metal, col, true);
    this._deco(x - 0.6, 1.5, z - 1.35, x + 2.3, 2.9, z + 1.35, M.metal, col, true);
    this._deco(x + 2.28, 1.8, z - 1.15, x + 2.34, 2.65, z + 1.15, M.metal, 0x0e1a26);
    for (const s of [-1, 1]) this._deco(x - 0.2, 1.85, z + s * 1.36 - 0.02, x + 1.9, 2.6, z + s * 1.36 + 0.02, M.metal, 0x0e1a26);
    for (const s of [-0.9, 0.9]) this._deco(x + 2.9, 1.1, z + s - 0.18, x + 2.95, 1.35, z + s + 0.18, M.cold);
    this._deco(x + 3.1, 0.2, z - 2, x + 3.35, 1.3, z + 2, M.metal, 0xe0a020, true);
    this._deco(x - 2.8, 1.5, z - 1.2, x - 0.8, 2.1, z + 1.2, M.wood, 0xd8c09a, true);
    this.world.addSolid(x - 3, 0, z - 1.95, x + 3.35, 2.9, z + 1.95);
  }

  // platô de gelo com o radar
  _hill() {
    const M = this.mats, y = HILL;
    this.box(26, 0, -20, 49, y, 10, M.ice, 6, 0xd4e8f4, { walk: true, ao: 0.55 });
    this._deco(26.2, y, -19.8, 49, y + 0.03, 9.8, M.snow, 0xffffff);
    this.stairs(19, -7, 26, -2, "+x", y, 10, M.snow, 0xf0f6fa);
    this.stairs(34, 10, 39, 17, "-z", y, 10, M.snow, 0xf0f6fa);
    this.stairs(34, -27, 39, -20, "+z", y, 10, M.snow, 0xf0f6fa);
    // domo do radar sobre base circular
    this._cyl(41, y + 0.75, -11, 4.2, 1.5, "y", M.panel, WHITE, { seg: 28 });
    this._roundSolid(41, -11, 4.2, y, y + 7);
    const g = new THREE.IcosahedronGeometry(4.6, 2), dome = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xeef3f6, roughness: 0.4, flatShading: true, envMap: M.ice.envMap, envMapIntensity: 0.5 }));
    dome.position.set(41, y + 4, -11);
    dome.castShadow = true;
    this._add(dome);
    // torre treliçada
    for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) this._deco(45.5 + a - 0.07, y, 5 + b - 0.07, 45.5 + a + 0.07, y + 15, 5 + b + 0.07, M.metal, 0xc83a20, true);
    for (let k = 1; k < 15; k += 1.6) this._deco(44.6, y + k, 4.1, 46.4, y + k + 0.09, 5.9, M.metal, k % 3.2 < 1.7 ? WHITE : 0xc83a20);
    this.world.addSolid(44.6, y, 4.1, 46.4, y + 15, 5.9);
    this.beacons.push(this._halo(45.5, y + 15.2, 5, 0xff3018, 3));
    // abrigo de rocha e gelo, sacos e caixas
    for (const [x, z] of [[29, -15], [30.5, 1.5], [38, 4.5], [31, -8.5], [47, -3]]) this._crateAt(x, z, 1.5, 1.25, y);
    this._placeProps([["prop_sandbags", 28, -4.5, 1.57, 1, y], ["prop_sandbags", 36.5, 8.2, 0, 1, y], ["prop_sandbags", 36.5, -17.6, 0, 1, y], ["prop_generator", 46.4, -17, 0, 1.5, y]], 0xcdd8e0);
    this._lamp(28.5, 8, COLD, y);
    this._lamp(33, -18, WARM, y);
  }

  // pouso com helicóptero caído
  _pad() {
    const M = this.mats;
    this._deco(-9, 0.004, -41, 9, 0.02, -25, M.floor, 0x4a545c);
    for (const [a, b, c, d] of [[-3, -37, -2.2, -29], [2.2, -37, 3, -29], [-2.2, -33.4, 2.2, -32.6]]) this._deco(a, 0.02, b, c, 0.03, d, M.floor, 0xe8eef2);
    for (const x of [-9, 0, 9]) for (const z of [-41, -25]) this._deco(x - 0.15, 0.02, z - 0.15, x + 0.15, 0.2, z + 0.15, M.red);
    // fuselagem tombada, cauda e rotor
    const g = new THREE.Group(), mk = (geo, col, x, y, z, rx, ry, rz) => {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(col).convertSRGBToLinear(), roughness: 0.5, metalness: 0.3 }));
      m.position.set(x, y, z);
      m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
    mk(new THREE.CapsuleGeometry(1.25, 2.6, 6, 16), 0xb04018, 0, 1.3, 0, 0, 0, Math.PI / 2);
    mk(new THREE.SphereGeometry(1.15, 18, 12), 0x14222e, 1.75, 1.4, 0);
    mk(new THREE.CylinderGeometry(0.18, 0.5, 5.4, 12), 0xb04018, -4.4, 1.8, 0, 0, 0, 1.42);
    mk(new THREE.BoxGeometry(0.9, 1.7, 0.12), WHITE, -7, 2.7, 0, 0, 0, -0.3);
    mk(new THREE.BoxGeometry(9.4, 0.07, 0.36), 0x20262c, 0.3, 2.9, 0, 0.12, 0.7, 0.16);
    mk(new THREE.BoxGeometry(4.4, 0.07, 0.36), 0x20262c, -1.6, 2.5, 1.9, 0.5, -0.9, 0.3);
    for (const s of [-1, 1]) mk(new THREE.BoxGeometry(3.6, 0.1, 0.1), 0x30383e, 0, 0.12, s * 1.1);
    g.position.set(18, 0, -30);
    g.rotation.set(0.16, 0.5, 0);
    this._add(g);
    this.world.addSolid(15.8, 0, -31.8, 21.2, 2.5, -28.2);
    this.world.addSolid(12.2, 0, -29, 15.8, 2.1, -26.2);
    this.fires.push({ x: 20.4, y: 1.6, z: -31.4, size: 1.1 });
    for (const [x, z, r, h, s] of [[-14, -27, 1.9, 2.2, 1], [-29, -24, 2.2, 2.6, 2], [-38, -34, 2.4, 2.8, 3], [-24, -37, 1.7, 1.9, 4], [28, -38, 2, 2.4, 5], [44, -33, 2.3, 2.7, 6], [-46, -28, 1.8, 2.3, 7], [10, -20, 1.8, 2, 8], [-20, -20, 1.6, 1.8, 9]]) this._iceRock(x, z, r, h, s);
    this._stackBox(-33, -27, "x", NAVY);
    this._stackBox(2, -44, "x", ORANGE);
    this._stackBox(25, -25, "z", WHITE);
    this._lamp(-11, -23, WARM);
    this._lamp(11, -39, COLD);
    this._lamp(-28, -40, COLD);
  }
  // contêiner de carga
  _stackBox(x, z, axis, col) {
    const hx = axis === "x" ? 3 : 1.22, hz = axis === "z" ? 3 : 1.22;
    this.box(x - hx, 0, z - hz, x + hx, 2.6, z + hz, this.mats.panel, 2.6, col, { ao: 0.6 });
    this._snowCap(x - hx, z - hz, x + hx, z + hz, 2.6, 0.25);
  }

  // acampamento e depósito de combustível ao sul
  _camp() {
    const M = this.mats;
    for (const [x, z, a, c] of [[-10, 36, "x", NAVY], [11, 37, "z", ORANGE], [-22, 24, "z", WHITE], [-34, 38, "x", ORANGE], [17, 19, "x", NAVY], [43, 40, "x", WHITE], [-44, 30, "z", NAVY]]) this._stackBox(x, z, a, c);
    // tanques deitados sobre berços
    for (const z of [20.5, 25.5]) {
      this._cyl(-35, 1.75, z, 1.35, 7, "x", M.panel, WHITE, { seg: 24 });
      for (const s of [-1, 1]) this._cyl(-35 + s * 3.65, 1.75, z, 1.35, 0.3, "x", M.metal, ORANGE, { seg: 24, r2: s > 0 ? 1 : 1.35 });
      for (const s of [-2.2, 2.2]) this._deco(-35 + s - 0.25, 0, z - 1.1, -35 + s + 0.25, 0.9, z + 1.1, M.metal, STEEL, true);
      this._snowCap(-38, z - 0.5, -32, z + 0.5, 3.02, 0.14);
      this.world.addSolid(-38.6, 0, z - 1.3, -31.4, 3.1, z + 1.3);
    }
    this.world.addSolid(-38.6, 0, 21.8, -31.4, 1.6, 24.2); // vão entre os tanques
    this._crateAt(-32.6, 23, 1.7, 1.5, 0);
    this._crateAt(-37.4, 23, 1.7, 1.5, 0);
    for (const [x, z, r, h, s] of [[21, 28, 1.8, 2, 11], [35, 34, 2, 2.3, 12], [38, 22, 1.7, 1.9, 13], [24, 38, 2, 2.4, 14], [-24, 34, 1.8, 2.1, 15], [-8, 24, 1.7, 1.7, 16], [44, 27, 2, 2.6, 17], [-17, 41, 1.8, 2.2, 18], [-46, 41, 2, 2.6, 19]]) this._iceRock(x, z, r, h, s);
    for (const [x, z] of [[-3.5, 32], [6, 26], [2, 16], [-14, 18], [13, 12], [22, 12], [-19, 3], [-20, -8], [18, -20], [30, 43], [-28, 16.4]]) this._crateAt(x, z, 1.4, 1.2, 0);
    this._placeProps([["prop_sandbags", 0, 35.4, 0, 1, 0], ["prop_sandbags", -6, 13, 0, 1, 0], ["prop_sandbags", 9, 21.4, 0, 1, 0], ["prop_sandbags", -22, -27, 0.4, 1, 0], ["prop_sandbags", -2, -22, 0, 1, 0], ["prop_sandbags", 21, 1.4, 1.57, 1, 0], ["prop_sandbags", 42, 33.5, 0, 1, 0]], 0xcdd8e0);
    this._snowcat(-14, 27, NAVY);
    this._lamp(-4.5, 28, WARM);
    this._lamp(15, 28, COLD);
    this._lamp(-24, 17.5, WARM);
    this._lamp(-40, 34, COLD);
    const red = [[-6, 34.5, 0], [8, 31, 0], [-20.5, 27.5, 0], [-30, 23, 0], [-40, 23, 0], [20, 21.4, 0], [40, 38, 0], [28, 32, 0], [-12.6, 5, ST], [5, -3, ST], [12, 5.2, ST], [-28, -10, 0], [-28, 0, 0], [-46, 2.6, 0], [-34, -12, 0], [27.4, -10, HILL], [35, 0, HILL], [47, 8, HILL], [43, -18, HILL], [21.6, -22, 0], [9.6, -33, 0], [-5.6, -42.6, 0], [-30, -30, 0], [-12, -35, 0], [44, -38, 0]];
    for (const b of red) this._barrel(b[0], b[1], b[2], true);
    for (const b of [[3.6, 39, 0], [-18, 34, 0], [-22, 8, 0], [22, -36, 0], [-16, -40, 0], [38, 43, 0]]) this._barrel(b[0], b[1], b[2], false);
  }

  // céu de crepúsculo com aurora animada no shader
  _sky() {
    const [c, g] = canvas(1024, 512), rnd = rng(8), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, "#0c1a38");
    gr.addColorStop(0.28, "#1f3c68");
    gr.addColorStop(0.42, "#5478a0");
    gr.addColorStop(0.485, "#d89a86");
    gr.addColorStop(0.505, "#e8bca0");
    gr.addColorStop(1, "#b8c8d8");
    g.fillStyle = gr;
    g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(230,240,255,${rnd() * 0.8})`;
      g.fillRect(rnd() * 1024, rnd() * 150, 1, 1);
    }
    this._add(new THREE.Mesh(new THREE.SphereGeometry(340, 32, 20), new THREE.MeshBasicMaterial({ map: this._tex(c, true), side: THREE.BackSide, depthWrite: false, fog: false })));
    this.auroraU = { t: { value: 0 } };
    const a = new THREE.Mesh(new THREE.CylinderGeometry(290, 270, 130, 90, 1, true, 1.9, 3.4), new THREE.ShaderMaterial({
      uniforms: this.auroraU,
      vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform float t; varying vec2 u;
        void main(){
          float x = u.x * 14.0, w = sin(x + t * 0.21) * 0.5 + sin(x * 2.3 - t * 0.16) * 0.3 + sin(x * 5.1 + t * 0.35) * 0.12;
          float base = 0.24 + w * 0.12, d = u.y - base;
          float ray = 0.55 + 0.45 * sin(x * 21.0 + sin(x * 3.0 + t * 0.4) * 4.0);
          float i = smoothstep(0.0, 0.05, d) * exp(-d * 4.2) * ray * smoothstep(0.0, 0.2, u.x) * smoothstep(1.0, 0.8, u.x);
          vec3 c = mix(vec3(0.1, 1.0, 0.5), vec3(0.5, 0.25, 0.95), smoothstep(0.05, 0.5, d));
          gl_FragColor = vec4(c * i * 0.85, 1.0);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }));
    a.position.y = 110;
    a.renderOrder = -1;
    this._add(a);
  }

  // flocos animados no shader em volta da câmera; não aparecem sob telhados
  _snowfall() {
    const N = 3600, pos = new Float32Array(N * 3), rnd = rng(71), R = this.roofs.length;
    for (let i = 0; i < N; i++) pos.set([rnd() * 40, rnd() * 18, rnd() * 40], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.snowU = { t: { value: 0 }, cam: { value: new THREE.Vector3() }, px: { value: 1 }, roofs: { value: this.roofs.map((r) => new THREE.Vector4(r[0], r[1], r[2], r[3])) }, tops: { value: this.roofs.map((r) => r[4]) } };
    const o = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.snowU,
      vertexShader: `
        uniform float t, px; uniform vec3 cam; varying vec3 w; varying float a;
        void main(){
          vec3 b = vec3(40.0, 18.0, 40.0), p = position + vec3(t * 5.0, -t * 2.6, t * 1.5);
          p = mod(p - cam, b) - b * vec3(0.5, 0.42, 0.5) + cam;
          p.x += sin(t * 1.9 + position.z * 3.0) * 0.35; p.z += cos(t * 1.6 + position.x * 3.0) * 0.3;
          w = p; a = smoothstep(20.0, 9.0, distance(p.xz, cam.xz));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(px * (0.03 + fract(position.x * 7.3) * 0.035) / max(0.6, -mv.z), 1.0, 14.0);
        }`,
      fragmentShader: `
        uniform vec4 roofs[${R}]; uniform float tops[${R}]; varying vec3 w; varying float a;
        void main(){
          if (w.y < 0.0) discard;
          for (int i = 0; i < ${R}; i++)
            if (w.y < tops[i] && w.x > roofs[i].x && w.z > roofs[i].y && w.x < roofs[i].z && w.z < roofs[i].w) discard;
          float r = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(0.92, 0.96, 1.0, a * 0.85 * smoothstep(0.5, 0.2, r));
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
      transparent: true, depthWrite: false,
    }));
    o.frustumCulled = false;
    this._add(o);
  }

  update(dt) {
    super.update(dt);
    const FX = window.FX, cam = FX.camera.position;
    this.time = (this.time || 0) + dt;
    this.snowU.t.value = this.time % 720; // múltiplo comum dos períodos: o floco não salta
    this.snowU.cam.value.copy(cam);
    this.snowU.px.value = this.renderer.domElement.height;
    this.auroraU.t.value = this.time;
    const on = this.time % 2.4 < 1.2 ? 0.85 : 0.06;
    for (const b of this.beacons) b.material.opacity = on;
    // rajadas rentes ao chão
    if (Math.random() < dt * 7) {
      const a = Math.random() * 6.283, r = 4 + Math.random() * 16, x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r;
      if (this.roofs.some((q) => x > q[0] && z > q[1] && x < q[2] && z < q[3])) return;
      FX.parts.emit({ x, y: this.world.groundAt(x, z, 50) + 0.25, z }, 5.5, 0.15, 1.6, 1.8, { s0: 0.6, s1: 2.6, color: 0xe4eef6, opacity: 0.17, tex: "smoke", spin: 0.4 });
    }
  }
}

window.LEVELS.artico = {
  name: "BASE NO ÁRTICO", sub: "Estação polar sob nevasca: módulos, hangar e platô do radar", Arena: Arctic,
  special: "ghost", boss: "blizzard", power: { title: "Aqueça os geradores" },
  env: {
    bg: 0x8ca4c0, fog: 0x8aa2bc, density: 0.0125, exposure: 0.74,
    hemi: [0x86b0ea, 0x7c8ca4, 0.5], ambient: [0xb8d0f0, 0.1], sun: [0xffb488, 1.05, [-40, 30, 26]],
    fx: { impact: 0xdce8f2, blast: 0xc4d2de, motes: 0xf0f6ff }, sound: "artico",
  },
};
})();
