// ═══════════════════════════════════════════════════════════
// FASES — Arena: ferramentas comuns a todos os cenários (caixas, rampas, objetos, barris, navegação).
// Cada fase estende Arena e se registra em window.LEVELS { id: { name, sub, desc, env, Arena } }.
// ═══════════════════════════════════════════════════════════
// DESERTO — "Dust Siege": traçado inspirado em mapas de bombsite de deserto
// (T spawn ao sul +Z, CT ao norte -Z, Long/A a oeste -X, túneis/B a leste +X)
// Elevações: rampa da Long até o A (1.6 m), escadas, catwalk, plataforma B (1.0 m), janela e portas com vergas.
// ═══════════════════════════════════════════════════════════
(function () {
'use strict';

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}
function rng(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
window.ArenaKit = { canvas, rng };

class Arena {
  constructor(scene, world, texLoader, props, renderer) {
    this.scene = scene; this.world = world; this.props = props || {};
    this.meshes = []; this.lights = [];
    this.renderer = renderer; this.texLoader = texLoader;
    this.aniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
    this.mats = {};
    this.barrels = []; this.fires = []; this.buildings = [];
    this.patrolNodes = [];
    this.enemySpawns = [];
    this.playerSpawn = { x: 0, z: 40, yaw: 0 };
    this.materials();
    this.build();
  }

  // material PBR a partir de arquivos (cor + relevo)
  _pbr(path, rough, nrm, nScale) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: 0.0, vertexColors: true });
    const prep = (tex, srgb) => { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = this.aniso; if (srgb) tex.encoding = THREE.sRGBEncoding; return tex; };
    this.texLoader.load(path, (tex) => { m.map = prep(tex, true); m.needsUpdate = true; });
    if (nrm) this.texLoader.load(nrm, (t) => { m.normalMap = prep(t, false); const k = nScale || 1; m.normalScale = new THREE.Vector2(k, k); m.needsUpdate = true; });
    return m;
  }

  _add(mesh) { mesh.userData.isArena = true; this.meshes.push(mesh); this.scene.add(mesh); return mesh; }

  // Caixa com UV em coordenadas de mundo (sem esticar) e sombreamento de base (AO falso)
  box(x0, y0, z0, x1, y1, z1, mat, tile, tint, opts) {
    opts = opts || {};
    const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color(tint || 0xffffff);
    const ao = opts.ao !== undefined ? opts.ao : 0.62;
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let u, v;
      if (nx > 0.5) { u = z; v = y; } else if (nz > 0.5) { u = x; v = y; } else { u = x; v = z; }
      uv.setXY(i, u / tile, v / tile);
      let sh = ny > 0.5 ? 1.0 : ao + (1 - ao) * Math.min(1, Math.max(0, (y - y0) / 2.2));
      if (nx > 0.5) sh *= 0.92;
      col[i * 3] = c.r * sh; col[i * 3 + 1] = c.g * sh; col[i * 3 + 2] = c.b * sh;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = opts.cast !== false; m.receiveShadow = true;
    m.userData.isBox = true;
    this._add(m);
    if (opts.solid !== false) this.world.addSolid(x0, y0, z0, x1, y1, z1, { walk: !!opts.walk, noRay: !!opts.noRay });
    return m;
  }

  rampMesh(x0, z0, x1, z1, axis, hA, hB, mat, tint) {
    // 8 cantos
    const lo = (a, b) => axis === 'z' ? [a, b] : [a, b];
    const ha = hA, hb = hB;
    const X0 = Math.min(x0, x1), X1 = Math.max(x0, x1), Z0 = Math.min(z0, z1), Z1 = Math.max(z0, z1);
    let v;
    if (axis === 'z') v = [[X0, 0, Z0], [X1, 0, Z0], [X1, 0, Z1], [X0, 0, Z1], [X0, ha, Z0], [X1, ha, Z0], [X1, hb, Z1], [X0, hb, Z1]];
    else v = [[X0, 0, Z0], [X1, 0, Z0], [X1, 0, Z1], [X0, 0, Z1], [X0, ha, Z0], [X1, hb, Z0], [X1, hb, Z1], [X0, ha, Z1]];
    const f = [[4, 5, 6], [4, 6, 7], [0, 2, 1], [0, 3, 2], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
    const pos = [], uvs = [], cols = [];
    const c = new THREE.Color(tint || 0xffffff);
    for (const tri of f) for (const k of [tri[0], tri[2], tri[1]]) { // winding invertido: faces voltadas para fora
      const q = v[k]; pos.push(q[0], q[1], q[2]); uvs.push(q[0] / 4, (axis === 'z' ? q[2] : q[0] * 0 + q[2]) / 4 + q[1] / 4);
      const sh = 0.7 + 0.3 * Math.min(1, q[1] / 1.5); cols.push(c.r * sh, c.g * sh, c.b * sh);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
    this._add(m);
    this.world.addRamp(x0, z0, x1, z1, axis, hA, hB);
  }

  // base: altura do piso de onde a escada parte
  stairs(x0, z0, x1, z1, dir, h, n, mat, tint, base = 0) {
    const horiz = dir[1] === 'x';
    const run = (horiz ? (x1 - x0) : (z1 - z0)) / n;
    for (let j = 1; j <= n; j++) {
      const top = base + (h - base) * j / n;
      let a, b, c, d;
      if (dir === '+x') { a = x0 + (j - 1) * run; b = x1; c = z0; d = z1; }
      else if (dir === '-x') { a = x0; b = x1 - (j - 1) * run; c = z0; d = z1; }
      else if (dir === '+z') { a = x0; b = x1; c = z0 + (j - 1) * run; d = z1; }
      else { a = x0; b = x1; c = z0; d = z1 - (j - 1) * run; }
      this.box(a, 0, c, b, top, d, mat, 2.5, tint, { walk: true, ao: 0.8 });
    }
  }

  // objetos do kit: [nome, x, z, giro, altura, piso, colisão]; devolve o topo dos postes
  _placeProps(P, sandbag) {
    const W = this.world, lampPts = [];
    for (const p of P) {
      const g = this.props[p[0]];
      if (!g || !g.scene) continue;
      const o = g.scene.clone(true);
      const bb = new THREE.Box3().setFromObject(o);
      const sz = bb.getSize(new THREE.Vector3());
      const s = p[4] / Math.max(sz.y, 0.01);
      o.scale.setScalar(s);
      o.rotation.y = p[3];
      o.position.set(p[1], p[5], p[2]);
      o.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(o);
      o.position.y += p[5] - b2.min.y;
      o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.userData.isArena = true; if (p[0] === 'prop_sandbags') { m.material = m.material.clone(); m.material.color.setHex(sandbag).convertSRGBToLinear(); } } });
      o.userData.isArena = true;
      this.meshes.push(o); this.scene.add(o);
      const bx = new THREE.Box3().setFromObject(o);
      const wantCollide = p[6] === undefined ? true : p[6] !== null && p[6] !== false;
      if (p[0] !== 'prop_lamp' && p[0] !== 'prop_pipes' && p[0] !== 'prop_sign' && wantCollide) {
        const shrink = p[0] === 'prop_rock' ? 0.7 : 0.9;
        const cx = (bx.min.x + bx.max.x) / 2, cz = (bx.min.z + bx.max.z) / 2;
        const hx = (bx.max.x - bx.min.x) / 2 * shrink, hz = (bx.max.z - bx.min.z) / 2 * shrink;
        W.addSolid(cx - hx, bx.min.y, cz - hz, cx + hx, bx.max.y, cz + hz);
      } else if (p[0] === 'prop_lamp') {
        W.addSolid(p[1] - 0.2, 0, p[2] - 0.2, p[1] + 0.2, 3.4, p[2] + 0.2);
        lampPts.push([p[1], bx.max.y, p[2]]);
      }
    }
    return lampPts;
  }
  _tex(c, srgb) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = this.aniso;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  // mapa de relevo a partir de uma função de altura periódica
  _normal(S, height, k) {
    const [c, g] = canvas(S, S), im = g.createImageData(S, S), h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = height(x / S, y / S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = (h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]) * k;
        const dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * k;
        const L = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
        im.data[i] = (-dx / L) * 127 + 128;
        im.data[i + 1] = (dy / L) * 127 + 128;
        im.data[i + 2] = (1 / L) * 127 + 128;
        im.data[i + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    return this._tex(c);
  }
  // reflexo borrado do ambiente (cor do fundo e das lâmpadas), para superfícies molhadas ou polidas
  _environment(sky, lamps) {
    const s = new THREE.Scene(), add = (geo, hex, k, x, y, z) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      s.add(m);
    };
    add(new THREE.SphereGeometry(50, 16, 12), sky, 0.9, 0, 0, 0);
    const lamp = new THREE.BoxGeometry(4, 2.5, 4);
    for (let i = 0; i < 7; i++) add(lamp, lamps[i % lamps.length], 7, Math.cos(i * 0.9) * 26, 11 + (i % 2) * 5, Math.sin(i * 0.9) * 26);
    const p = new THREE.PMREMGenerator(this.renderer);
    this._envRT = p.fromScene(s, 0.03);
    p.dispose();
    s.children.forEach((m) => {
      m.geometry.dispose();
      m.material.dispose();
    });
    return this._envRT.texture;
  }

  _deco(x0, y0, z0, x1, y1, z1, mat, tint, cast) {
    return this.box(x0, y0, z0, x1, y1, z1, mat, 2.6, tint, { solid: false, cast: !!cast, ao: 1 });
  }
  // cilindro centrado em (x,y,z) ao longo de axis; entra na junção de malhas de _merge()
  _cyl(x, y, z, r, len, axis, mat, tint, o) {
    o = o || {};
    const g = new THREE.CylinderGeometry(o.r2 === undefined ? r : o.r2, r, len, o.seg || 18, 1, !!o.open), n = g.attributes.uv.count, t = o.tile || 2.6;
    for (let i = 0; i < n; i++) g.attributes.uv.setXY(i, (g.attributes.uv.getX(i) * 6.283 * r) / t, (g.attributes.uv.getY(i) * len) / t);
    if (axis === "x") g.rotateZ(-Math.PI / 2);
    else if (axis === "z") g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    const c = new THREE.Color(tint === undefined ? 0xffffff : tint), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = o.cast !== false;
    m.receiveShadow = true;
    m.userData.isBox = true;
    return this._add(m);
  }
  // colisão de um cilindro vertical: três caixas cruzadas
  _roundSolid(x, z, r, y0, y1, o) {
    for (const [a, b] of [[0.95, 0.38], [0.72, 0.72], [0.38, 0.95]]) this.world.addSolid(x - r * a, y0, z - r * b, x + r * a, y1, z + r * b, o);
  }
  _halo(x, y, z, hex, size) {
    if (!this._haloTex) {
      const [c, g] = canvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.2, "rgba(255,255,255,.35)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      this._haloTex = new THREE.CanvasTexture(c);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._haloTex, color: hex, transparent: true, opacity: 0.6, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    return this._add(s);
  }
  // facho de luz na chuva: cone aditivo que some até o chão e nas bordas
  _cone(x, y, z, hex, h, r) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, r, h, 28, 1, true), new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(hex) } },
      vertexShader: `
        varying vec3 n; varying vec3 v; varying float k;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          n = normalMatrix * normal; v = -mv.xyz; k = uv.y;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 c; varying vec3 n; varying vec3 v; varying float k;
        void main(){
          float e = abs(dot(normalize(n), normalize(v)));
          gl_FragColor = vec4(c * k * k * e * e * smoothstep(1.0, 7.0, length(v)) * 0.11, 1.0);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }));
    m.position.set(x, y - h / 2, z);
    this._add(m);
  }
  _crate(x, z, s, h, y, i) {
    this.box(x - s / 2, y, z - s / 2, x + s / 2, y + h, z + s / 2, this.mats.wood, 1.6, i % 2 ? 0xd8b98c : 0xf0d8b0, { ao: 0.75 });
  }
  // mureta de concreto com faixa refletiva
  _barrier(x, z, axis) {
    const hx = axis === "x" ? 1.3 : 0.28, hz = axis === "z" ? 1.3 : 0.28;
    this.box(x - hx, 0, z - hz, x + hx, 1.0, z + hz, this.mats.concrete, 2, 0xf0f0f0);
    this._deco(x - hx - 0.01, 0.62, z - hz - 0.01, x + hx + 0.01, 0.78, z + hz + 0.01, this.mats.metal, 0xd86a18);
  }
  // junta todas as caixas de mesmo material em uma malha: centenas de peças viram poucas chamadas de desenho
  _merge() {
    const groups = new Map();
    for (const m of this.meshes) {
      if (!m.userData.isBox) continue;
      const k = m.material.uuid + m.castShadow;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(m);
    }
    this.meshes = this.meshes.filter((m) => !m.userData.isBox);
    for (const list of groups.values()) {
      const out = { position: [], normal: [], uv: [], color: [] }, index = [];
      let base = 0;
      for (const m of list) {
        const g = m.geometry;
        for (const k in out) for (const v of g.attributes[k].array) out[k].push(v);
        for (const i of g.index.array) index.push(base + i);
        base += g.attributes.position.count;
        this.scene.remove(m);
        g.dispose();
      }
      const g = new THREE.BufferGeometry();
      for (const k in out) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], k === "uv" ? 2 : 3));
      g.setIndex(index);
      const m = new THREE.Mesh(g, list[0].material);
      m.castShadow = list[0].castShadow;
      m.receiveShadow = true;
      this._add(m);
    }
  }

  _light(x, y, z, color, intensity, dist) {
    const l = new THREE.PointLight(color, intensity, dist, 2);
    l.position.set(x, y, z);
    return this._add(l);
  }
  // pontos de patrulha e de entrada dos inimigos, ajustados à célula livre mais próxima
  _points(nodes, spawns) {
    const near = (n) => this.world.nearestWalkable(n[0], n[1]);
    this.patrolNodes = nodes.map(near).filter(Boolean);
    this.enemySpawns = spawns.map(near).filter(Boolean);
  }

  _barrel(x, z, y, explosive) {
    const g = this.props.prop_barrel;
    if (!g || !g.scene) return;
    const o = g.scene.clone(true);
    if (!this._barrelMats) {
      const m = (hex, metal) => new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).convertSRGBToLinear(), roughness: 0.5, metalness: metal });
      this._barrelMats = { red: m(0xc4281a, 0.2), band: m(0xe8b020, 0.2), rust: m(0x4a3a30, 0.4), dark: m(0x241d19, 0.4) };
    }
    const M = this._barrelMats;
    const bb = new THREE.Box3().setFromObject(o);
    o.scale.setScalar(1.15 / Math.max(0.01, bb.max.y - bb.min.y));
    o.rotation.y = x * 7 + z;
    o.position.set(x, 0, z);
    o.updateMatrixWorld(true);
    bb.setFromObject(o);
    o.position.y = y - bb.min.y;
    o.traverse(m => {
      if (!m.isMesh) return;
      const body = m.name.startsWith('staves');
      m.material = explosive ? (body ? M.red : M.band) : (body ? M.rust : M.dark);
      m.castShadow = m.receiveShadow = true;
    });
    this._add(o);
    const r = 0.36, solid = this.world.addSolid(x - r, y, z - r, x + r, y + 1.15, z + r);
    if (explosive) {
      const b = { mesh: o, solid, x, y, z, hp: 45, fuse: -1, alive: true, fire: null };
      solid.barrel = b;
      this.barrels.push(b);
    } else this.fires.push({ x, y: y + 1.1, z });
  }

  // ── Barris: o primeiro tiro incendeia; estoura ao zerar a vida ──
  hitBarrel(b, dmg) {
    if (!b.alive) return;
    b.hp -= dmg;
    if (!b.fire) b.fire = window.FX.addFire({ x: b.x, y: b.y + 1.0, z: b.z }, 0.55, 30);
    if (b.hp <= 0 && b.fuse < 0) b.fuse = 0.05;
  }
  blastBarrels(pt, radius) {
    for (const b of this.barrels) {
      if (!b.alive || b.fuse >= 0) continue;
      const d = Math.hypot(b.x - pt.x, b.y + 0.6 - pt.y, b.z - pt.z);
      if (d < radius) b.fuse = 0.1 + d * 0.05; // reação em cadeia com pequeno atraso
    }
  }
  update(dt) {
    for (const b of this.barrels) {
      if (!b.alive) continue;
      if (b.fuse >= 0) {
        b.fuse -= dt;
        if (b.fuse < 0) this._blow(b);
      } else if (b.fire) {
        b.hp -= 14 * dt;
        if (b.hp <= 0) b.fuse = 0;
      }
    }
  }
  _blow(b) {
    b.alive = false;
    b.mesh.visible = false;
    if (b.fire) b.fire.life = 0;
    this.world.removeSolid(b.solid);
    this.world.refreshNav(b.x, b.z, 2);
    window.FX.explosion(new THREE.Vector3(b.x, b.y + 0.6, b.z), 5.5, 'barrel', 150);
    window.FX.addFire({ x: b.x, y: b.y, z: b.z }, 1.3, 6, 16);
  }
  // repõe os barris a cada onda, exceto onde alguém está parado
  resetBarrels(people) {
    for (const b of this.barrels) {
      if (!b.alive) {
        if (people.some(p => Math.hypot(p.x - b.x, p.z - b.z) < 1.6)) continue;
        this.world.solids.push(b.solid);
        this.world.refreshNav(b.x, b.z, 2);
      }
      if (b.fire) b.fire.life = Math.min(b.fire.life, 0.5);
      b.alive = b.mesh.visible = true;
      b.hp = 45; b.fuse = -1; b.fire = null;
    }
  }

  dispose() {
    for (const o of this.meshes) {
      o.parent && o.parent.remove(o);
      o.traverse && o.traverse(c => {
        if (c.geometry) c.geometry.dispose();
        // libera as texturas da GPU; as compartilhadas são reenviadas sozinhas na próxima partida
        for (const m of [].concat(c.material || [])) for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose();
      });
    }
    this.meshes = [];
    if (this._envRT) this._envRT.dispose();
  }
}

class Desert extends Arena {
  materials() {
    const P = 'assets/textures/pbr/', mk = (...a) => this._pbr(...a);
    // Texturas PBR CC0 do Poly Haven (diffuse + normal)
    this.mats.sand = mk(P + 'sand_01_diff_1k.jpg', 1.0, P + 'sand_01_nor_gl_1k.jpg', 0.8);
    this.mats.stone = mk(P + 'sandstone_blocks_04_diff_1k.jpg', 0.95, P + 'sandstone_blocks_04_nor_gl_1k.jpg', 1.0);
    this.mats.stone2 = mk(P + 'cobblestone_floor_01_diff_1k.jpg', 0.95, P + 'cobblestone_floor_01_nor_gl_1k.jpg', 1.0);
    this.mats.brick = mk(P + 'brick_wall_02_diff_1k.jpg', 0.9, P + 'brick_wall_02_nor_gl_1k.jpg', 1.0);
    this.mats.wood = mk(P + 'weathered_planks_diff_1k.jpg', 0.8, P + 'weathered_planks_nor_gl_1k.jpg', 0.9);
    this.mats.wood2 = mk(P + 'brown_planks_03_diff_1k.jpg', 0.8, P + 'brown_planks_03_nor_gl_1k.jpg', 0.9);
  }

  build() {
    const M = this.mats, W = this.world;
    const ST = [0xf3dcbc, 0xe8c9a0, 0xdcbb8e, 0xd1ad82];

    // ── Chão ──
    const gg = new THREE.PlaneGeometry(130, 118);
    gg.rotateX(-Math.PI / 2);
    const gu = gg.attributes.uv, gp = gg.attributes.position;
    const gcol = new Float32Array(gp.count * 3);
    for (let i = 0; i < gp.count; i++) {
      gu.setXY(i, gp.getX(i) / 7, gp.getZ(i) / 7);
      const n = 0.88 + 0.12 * Math.sin(gp.getX(i) * 0.21) * Math.cos(gp.getZ(i) * 0.17);
      gcol[i * 3] = n; gcol[i * 3 + 1] = n * 0.97; gcol[i * 3 + 2] = n * 0.92;
    }
    gg.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
    const ground = new THREE.Mesh(gg, M.sand); ground.receiveShadow = true; this._add(ground);

    // ── Muralha externa ──
    const RH = 8;
    this.box(-53, 0, -49, 53, RH, -47, M.brick, 3.5, 0xd8b090, { noRay: false });
    this.box(-53, 0, 47, 53, RH, 49, M.brick, 3.5, 0xd8b090);
    this.box(-53, 0, -47, -51, RH, 47, M.brick, 3.5, 0xd8b090);
    this.box(51, 0, -47, 53, RH, 47, M.brick, 3.5, 0xd8b090);

    // ── Prédios ──
    const bld = [
      [-48, -10, -38, 28, 5.6, ST[1], 'stone'],   // casas oeste da Long
      [-48, -20, -38, -10, 5.6, ST[2], 'stone'],  // fecha o "pit"
      [-24, 4, -5, 24, 5.0, ST[0], 'stone'],      // bloco da Long Doors / lado oeste do mid
      [5, 4, 20, 22, 5.2, ST[2], 'stone'],        // prédio a leste do mid
      [31, -12, 51, 24, 6.2, ST[1], 'stone'],     // apartamentos da B
      [14, 34, 26, 42, 4.0, ST[3], 'stone'],      // barraco do T
      [-34, 35, -24, 43, 3.4, ST[0], 'stone'],    // depósito do T
    ];
    for (const b of bld) {
      this.box(b[0], 0, b[1], b[2], b[4], b[3], M[b[6]], 4, b[5]);
      // cornija (ledge) no topo
      this.box(b[0] - 0.25, b[4] - 0.05, b[1] - 0.25, b[2] + 0.25, b[4] + 0.35, b[3] + 0.25, M.stone2, 3, 0xb8946c, { solid: false });
      this.buildings.push({ x0: b[0], z0: b[1], x1: b[2], z1: b[3], h: b[4] });
    }
    // Muros (tijolo)
    this.box(-24.5, 0, -20, -23.5, 5.0, -4, M.brick, 3, 0xe3b28c);         // lado leste da Long
    this.box(16, 0, -12, 21, 5.0, 4, M.brick, 3, 0xe3b28c);                // bloco entre mid e túnel B
    this.box(20, 0, 22, 21, 5.0, 28, M.brick, 3, 0xe3b28c);                // parede oeste da boca do túnel
    this.box(-48, 0, -39, -16, 6.2, -37, M.stone, 4, ST[3]);              // fundo do A

    // ── A: plataforma, rampa da Long e escadas ──
    this.box(-48, 0, -37, -16, 1.6, -20, M.stone2, 3, 0xe8d4b4, { walk: true, ao: 0.85 });
    this.rampMesh(-38, -20, -24.5, -12, 'z', 1.6, 0, M.stone2, 0xe8d4b4);
    this.stairs(-16, -32, -11.2, -26, '-x', 1.6, 6, M.stone2, 0xe8d4b4);
    // ── Catwalk (short) ──
    this.box(-23, 0, -9, -8, 1.5, -4, M.stone2, 3, 0xdcc4a0, { walk: true, ao: 0.85 });
    this.stairs(-16, -4, -12, -0.8, '-z', 1.5, 5, M.stone2, 0xdcc4a0);
    // ── B: plataforma, rampa do túnel, porta e janela ──
    this.box(18, 0, -47, 51, 1.0, -12, M.stone2, 3, 0xe8d4b4, { walk: true, ao: 0.85 });
    this.rampMesh(21, -12, 31, -4, 'z', 1.0, 0, M.stone2, 0xe8d4b4);
    this.rampMesh(13, -36, 18, -30, 'x', 0, 1.0, M.stone2, 0xe8d4b4);
    // parede entre yard e B (com porta CT→B z[-36,-30] e janela z[-22,-17.5])
    this.box(16, 0, -47, 18, 5.2, -36, M.brick, 3, 0xe3b28c);
    this.box(16, 0, -30, 18, 5.2, -22, M.brick, 3, 0xe3b28c);
    this.box(16, 0, -17.5, 18, 5.2, -12, M.brick, 3, 0xe3b28c);
    this.box(16, 3.4, -36, 18, 5.2, -30, M.brick, 3, 0xcda37c, { ao: 1 });        // verga da porta
    this.box(16, 0, -22, 18, 1.3, -17.5, M.wood2, 2, 0xc9a77c);                    // peitoril da janela
    this.box(16, 3.2, -22, 18, 5.2, -17.5, M.brick, 3, 0xcda37c, { ao: 1 });      // verga da janela
    // Long doors (vão em x=-24.5, z[-4,4]) — verga
    this.box(-24.5, 3.6, -4, -23.5, 5.0, 4, M.brick, 3, 0xcda37c, { ao: 1 });
    // Mid doors — verga sobre o corredor e sobre o túnel B
    this.box(-5, 3.7, 24, 5, 4.7, 25.4, M.wood2, 2, 0xb99468, { ao: 1 });
    this.box(21, 3.8, 6, 31, 4.6, 16, M.stone, 3, ST[3], { ao: 1 });
    this.box(-38, 4.0, 10, -24.5, 4.7, 11.4, M.wood2, 2, 0xb99468, { ao: 1 });     // cobertura de madeira na Long

    // ── Caixas de madeira [cx, cz, sx, sy, sz, baseY] ──
    const crates = [
      [-2.5, 14, 1.4, 1.4, 1.4, 0], [2.6, 11, 1.2, 1.0, 1.2, 0], [3, 18, 1.3, 1.3, 1.3, 0], [-1, 7, 2.2, 1.1, 1.2, 0],
      [-14, 1.5, 1.5, 1.2, 1.5, 0], [-9, -1.5, 1.2, 1.2, 1.2, 0], [-20, 0, 1.6, 1.0, 1.6, 0],
      [-4, -18, 2.2, 1.4, 2.2, 0], [6, -24, 1.6, 1.2, 1.6, 0], [-10, -26, 1.4, 1.4, 1.4, 0], [0, -14, 1.2, 1.0, 1.2, 0], [0.1, -14, 0.9, 0.9, 0.9, 1.0],
      [-6, -40, 1.5, 1.5, 1.5, 0], [6, -42, 2, 1.2, 2, 0], [11, -34, 1.4, 1.1, 1.4, 0],
      [-32, -30, 3, 2.4, 3, 1.6], [-26, -26, 1.6, 1.2, 1.6, 1.6], [-41, -30, 2, 1.5, 1.5, 1.6], [-21, -35, 1.6, 1.4, 1.6, 1.6], [-44, -24, 1.4, 1.2, 1.4, 1.6],
      [-31, 10, 1.8, 1.4, 1.8, 0], [-34, -2, 1.4, 1.2, 1.4, 0], [-28, 18, 1.6, 1.2, 1.6, 0], [-33, 22, 2, 1, 1.5, 0], [-30, -8, 1.3, 1.1, 1.3, 0],
      [38, -32, 3, 2.2, 3, 1.0], [28, -26, 1.6, 1.2, 1.6, 1.0], [45, -40, 2, 1.6, 2, 1.0], [34, -17, 1.5, 1.3, 1.5, 1.0], [24, -41, 1.6, 1.2, 1.6, 1.0], [44, -22, 1.4, 1.2, 1.4, 1.0],
      [26, 20, 1.4, 1.2, 1.4, 0], [23, 11, 1.3, 1.3, 1.3, 0], [29, 6, 1.5, 1.0, 1.5, 0],
      [-14, 38, 1.6, 1.4, 1.6, 0], [10, 30, 1.5, 1.2, 1.5, 0], [-4, 45, 2, 1.4, 2, 0], [30, 36, 1.8, 1.4, 1.8, 0], [-42, 34, 1.5, 1.2, 1.5, 0],
    ];
    crates.forEach((c, i) => this.box(c[0] - c[2] / 2, c[5], c[1] - c[4] / 2, c[0] + c[2] / 2, c[5] + c[3], c[1] + c[4] / 2, i % 3 ? M.wood : M.wood2, 1.6, i % 2 ? 0xe9d2b0 : 0xffffff, { ao: 0.75 }));

    // ── Sacos de areia / barris / geradores / pedras (GLB do kit) ──
    const lampPts = this._placeProps([
      ['prop_sandbags', -4.4, 2.8, 0.2, 0.9, 0, [2.2, 0.8, 1]], ['prop_sandbags', -36, -16, 1.57, 0.9, 0, [2.2, 0.8, 1]],
      ['prop_sandbags', -22, -28, 1.57, 0.9, 1.6, [2.2, 0.8, 1]], ['prop_sandbags', 21.5, -26, 1.57, 0.9, 1.0, [2.2, 0.8, 1]], ['prop_sandbags', 0, 29, 0, 0.9, 0, [2.2, 0.8, 1]],
      ['prop_generator', 33, -42, 0, 1.4, 1.0], ['prop_generator', -44, 20, 1.57, 1.4, 0], ['prop_generator', 18, 44, 3.14, 1.4, 0],
      ['prop_rock', -45, 2, 0, 1.2, 0], ['prop_rock', 8, -44, 0.7, 1.0, 0], ['prop_rock', 47, 30, 0.4, 1.3, 0], ['prop_rock', -45, 40, 1.1, 1.1, 0], ['prop_rock', 12, 8, 2.1, 0.9, 0],
      ['prop_lamp', -24, 0, 0, 3.6, 0, null, true], ['prop_lamp', 26, 22, 0, 3.6, 0, null, true], ['prop_lamp', 0, -30, 0, 3.6, 0, null, true], ['prop_lamp', -12, 30, 0, 3.6, 0, null, true],
      ['prop_pipes', -5.6, 16, 1.57, 2.2, 0, null, false], ['prop_pipes', 31.6, 0, -1.57, 2.2, 0, null, false],
      ['prop_fence', -20, 36, 0, 1.6, 0, [2, 1.5, 0.3]], ['prop_fence', -17.5, 36, 0, 1.6, 0, [2, 1.5, 0.3]], ['prop_fence', 36, 30, 1.57, 1.6, 0, [0.3, 1.5, 2]],
      ['prop_sign', -4, 28.5, 0.2, 2.2, 0, null, false], ['prop_sign', -26, 30, 1.0, 2.2, 0, null, false],
    ], 0x8f7a52);
    // Barris explosivos [x, z, piso] e tambores com fogo
    const red = [
      [-36.5, -4.5, 0], [-35.5, -5.3, 0], [-37, -6, 0], [22.5, 24, 0], [23.4, 24.6, 0], [29.5, 2, 0], [40, -15, 1], [41, -15.6, 1], [-18, -22, 1.6], [12, -44, 0],
      [3.9, 20, 0], [-3.8, 10.5, 0], [10, -10, 0], [-6, -30, 0], [3, -34, 0], [-36.8, 16, 0], [-26, 6, 0], [-40, -24, 1.6], [-24, -33, 1.6], [30, -20, 1], [42, -34, 1], [48, -16, 1], [29.6, 14, 0], [12, 28, 0],
    ];
    for (const b of red) this._barrel(b[0], b[1], b[2], true);
    for (const b of [[-12, 33, 0], [8, -18, 0], [-28, -35, 1.6], [46, -28, 1], [34, 41, 0], [-45, 30, 0]]) this._barrel(b[0], b[1], b[2], false);
    // Luzes pontuais (poucas, sem sombra): lâmpadas + túnel
    for (const lp of lampPts.slice(0, 3)) this._light(lp[0], lp[1] - 0.2, lp[2], 0xffc880, 1.6, 16);
    this._light(26, 3.2, 12, 0xffa860, 2.0, 14);

    // ── Janelas e portas (instanciadas) nas fachadas ──
    this._dressBuildings();
    // ── Manchas de sujeira no chão ──
    this._dirt();
    // ── Horizonte distante ──
    this._skyline();
    this._sky();

    // ── Navegação ──
    W.buildNav();

    // Nós de patrulha/posições-chave
    const nodes = [
      [-31, 20], [-31, 4], [-31, -8], [-30, -27], [-42, -32], [-20, -28], [-15, -6.5], [-14, 1], [-4, -20], [8, -22], [-12, -14],
      [-2, -40], [8, -38], [0, 12], [0, 22], [0, 0], [30, -26], [42, -20], [24, -40], [38, -14], [26, 14], [26, 0], [-10, 38], [18, 30], [0, 28], [10, 8], [-40, 5], [44, -44],
    ];
    const sp = [[-30, -28], [-42, -34], [34, -28], [44, -40], [0, -42], [-8, -40], [8, -36], [-4, -20], [24, -42], [-20, -26], [40, -20], [-31, -6]];
    this._points(nodes, sp);
  }

  _dressBuildings() {
    const geo = new THREE.PlaneGeometry(1.2, 1.7);
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.25, metalness: 0.5, emissive: 0x0a1220, emissiveIntensity: 0.6, side: THREE.DoubleSide });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.9, side: THREE.DoubleSide });
    const frameGeo = new THREE.PlaneGeometry(1.45, 1.95);
    const inst = [];
    for (const b of this.buildings) {
      const sides = [
        { n: [0, 1], a: b.x0, b: b.x1, fix: b.z1, axis: 'x' }, { n: [0, -1], a: b.x0, b: b.x1, fix: b.z0, axis: 'x' },
        { n: [1, 0], a: b.z0, b: b.z1, fix: b.x1, axis: 'z' }, { n: [-1, 0], a: b.z0, b: b.z1, fix: b.x0, axis: 'z' },
      ];
      for (const s of sides) {
        const len = s.b - s.a;
        if (len < 5) continue;
        const cnt = Math.floor((len - 2) / 4.2);
        for (let i = 0; i < cnt; i++) {
          const t = s.a + 1.6 + (len - 3.2) * (cnt === 1 ? 0.5 : i / (cnt - 1));
          const x = s.axis === 'x' ? t : s.fix + s.n[0] * 0.03;
          const z = s.axis === 'z' ? t : s.fix + s.n[1] * 0.03;
          inst.push([x, b.h > 5.4 ? 3.0 : 2.5, z, Math.atan2(s.n[0], s.n[1])]);
        }
      }
    }
    const im = new THREE.InstancedMesh(geo, mat, inst.length), fm = new THREE.InstancedMesh(frameGeo, frameMat, inst.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    inst.forEach((w, i) => {
      e.set(0, w[3], 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(w[0], w[1], w[2]), q, one); im.setMatrixAt(i, m4);
      const off = new THREE.Vector3(Math.sin(w[3]) * -0.015, 0, Math.cos(w[3]) * -0.015);
      m4.compose(new THREE.Vector3(w[0] + off.x, w[1], w[2] + off.z), q, one); fm.setMatrixAt(i, m4);
    });
    im.userData.isArena = true; fm.userData.isArena = true;
    this.meshes.push(im, fm); this.scene.add(fm); this.scene.add(im);
  }

  _dirt() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.6, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const N = 90;
    const g2 = new THREE.PlaneGeometry(1, 1); g2.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(g2, mat, N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) {
      const x = -50 + rnd() * 100, z = -46 + rnd() * 92, s = 2 + rnd() * 6;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
      m4.compose(new THREE.Vector3(x, 0.02 + (i % 7) * 0.001, z), q, new THREE.Vector3(s, 1, s * (0.5 + rnd() * 0.6)));
      im.setMatrixAt(i, m4);
      col.setRGB(0.2 + rnd() * 0.3, 0.15 + rnd() * 0.2, 0.1 + rnd() * 0.15); im.setColorAt(i, col);
    }
    im.userData.isArena = true; this.meshes.push(im); this.scene.add(im);
  }

  _skyline() {
    const mat = new THREE.MeshLambertMaterial({ color: 0x9a8461 });
    const mat2 = new THREE.MeshLambertMaterial({ color: 0x8a7656 });
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rnd() * 0.1, r = 95 + rnd() * 40;
      const w = 6 + rnd() * 14, h = 8 + rnd() * 26, d = 6 + rnd() * 14;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), i % 3 ? mat : mat2);
      m.position.set(Math.cos(a) * r * 1.15, h / 2 - 1, Math.sin(a) * r);
      m.rotation.y = rnd() * 3; this._add(m);
      if (i % 4 === 0) { const t = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.2, w * 0.28, h * 0.55, 10), mat2); t.position.set(m.position.x + w * 0.3, h + h * 0.2, m.position.z); this._add(t); }
    }
  }

  _sky() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, '#2a62a0'); grd.addColorStop(0.4, '#7db9e6'); grd.addColorStop(0.7, '#dbe8f4'); grd.addColorStop(1, '#ecd2a8');
    g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    const cloud = (x, y, s) => { g.beginPath(); g.ellipse(x, y, 52 * s, 15 * s, 0, 0, 6.3); g.ellipse(x + 34 * s, y + 4, 34 * s, 12 * s, 0, 0, 6.3); g.ellipse(x - 30 * s, y + 5, 30 * s, 11 * s, 0, 0, 6.3); g.fill(); };
    cloud(160, 110, 1.6); cloud(560, 90, 1.1); cloud(850, 140, 1.4); cloud(420, 170, 0.8); cloud(980, 80, 1.0);
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 20), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false }));
    sky.position.y = 10; this._add(sky);
    // sol em HDR, na direção da luz: alimenta o brilho
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const s2 = sc.getContext('2d'), sr = s2.createRadialGradient(64, 64, 0, 64, 64, 64);
    sr.addColorStop(0, 'rgba(255,255,255,1)'); sr.addColorStop(0.16, 'rgba(255,250,235,1)'); sr.addColorStop(0.22, 'rgba(255,240,210,0.25)'); sr.addColorStop(1, 'rgba(255,240,210,0)');
    s2.fillStyle = sr; s2.fillRect(0, 0, 128, 128);
    const sunM = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, fog: false });
    sunM.color.setRGB(9, 7.6, 5.4);
    const disc = new THREE.Sprite(sunM);
    disc.position.set(-34, 52, 26).normalize().multiplyScalar(300); disc.scale.setScalar(80);
    this._add(disc);
  }

}
window.Arena = Arena;
window.LEVELS = window.LEVELS || {};
window.LEVELS.deserto = {
  name: 'CERCO NO DESERTO', sub: 'Vila sob o sol: ruas, telhados e pátios abertos', Arena: Desert,
  special: 'sapper', boss: 'juggernaut', power: { title: 'Desarme as cargas' },
  env: {
    bg: 0xcfd8e0, fog: 0xd9d2c3, density: 0.0062, exposure: 1.05,
    hemi: [0xbcd8f5, 0xc9a77a, 0.75], ambient: [0xfff0dc, 0.12], sun: [0xfff0d2, 2.1, [-34, 52, 26]],
    fx: { impact: 0x9a8360, blast: 0xa08a66, motes: 0xffe8c0 }, sound: 'vento',
  },
};
})();
