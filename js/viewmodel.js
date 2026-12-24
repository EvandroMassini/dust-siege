// ═══════════════════════════════════════════════════════════
// VIEWMODEL — arma em primeira pessoa: separa as peças móveis da malha, monta mãos/braços e mira
// red dot, e anima ferrolho, bomba e recarga.
// Coordenadas das tabelas: espaço do GLB (x = boca do cano, y = cima, z = lado direito), em metros.
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  // part(material, centro) → nome da peça móvel; "drop" descarta (alça original, trocada pelo red dot)
  const RIG = {
    pistol: {
      len: 0.29, hip: [0.17, -0.13, -0.42], adsDist: 0.4,
      part: (m, c) => m === "p_mag" ? "mag" : m === "p_acc" ? "slide" : m === "p_slide" && c.y > 0.01 ? (c.y > 0.05 ? "drop" : "slide") : null,
      grip: [-0.072, -0.046], fore: [-0.066, -0.056], support: true, mag: [-0.082, -0.09], slideBack: 0.03,
      sight: [-0.045, 0.05], muzzle: [0.14, 0.031], port: [0, 0.045],
    },
    smg: {
      len: 0.5, hip: [0.16, -0.135, -0.38], adsDist: 0.27,
      part: (m, c) => m === "s_acc" ? "drop" : m === "s_blk" && c.y < -0.02 && c.x > -0.08 ? "mag" : null,
      grip: [-0.114, -0.047], fore: [0.066, -0.012], mag: [-0.03, -0.1],
      sight: [-0.03, 0.045], muzzle: [0.27, 0.018], port: [-0.02, 0.028],
    },
    rifle: {
      len: 0.64, hip: [0.16, -0.135, -0.38], adsDist: 0.27,
      part: (m, c) => m !== "r_blk" ? null : c.y > 0.05 && c.x < 0 ? "drop" : c.y < -0.03 && c.x > -0.08 ? "mag" : null,
      grip: [-0.13, -0.045], fore: [0.1, -0.009], mag: [-0.02, -0.09],
      sight: [-0.04, 0.046], muzzle: [0.39, 0.016], port: [-0.02, 0.028],
    },
    shotgun: {
      len: 0.62, hip: [0.16, -0.125, -0.38], adsDist: 0.3,
      part: (m, c) => m === "h_wood" && c.x > 0 ? "pump" : m === "h_blk" && c.y > 0.04 ? "drop" : null,
      grip: [-0.135, -0.03], fore: [0.095, -0.022], shells: true, load: [-0.01, -0.03],
      sight: [-0.03, 0.036], muzzle: [0.35, 0.025], port: [-0.03, 0.028], ejectAt: 0.3, casing: 0xb03020,
    },
    sniper: {
      len: 0.76, hip: [0.16, -0.15, -0.38], adsDist: 0.3,
      part: (m, c) => m !== "n_blk" && m !== "n_steel" ? null : c.z < -0.01 && c.x < 0 ? "bolt" : c.y < -0.03 && c.x > -0.12 && c.x < 0 ? "mag" : null,
      grip: [-0.162, -0.043], fore: [0.05, -0.014], mag: [-0.075, -0.06],
      muzzle: [0.52, 0.013], port: [-0.1, 0.03], ejectAt: 0.45,
    },
    launcher: {
      len: 0.62, hip: [0.18, -0.14, -0.4], adsDist: 0.42,
      part: (m, c) => m === "l_acc" || (m === "l_blk" && c.x > 0.17) ? "warhead" : m === "l_blk" && c.y > 0.045 ? "drop" : null,
      grip: [-0.077, -0.05], fore: [0.05, -0.022], load: [0.2, -0.02],
      sight: [0.03, 0.045], muzzle: [0.31, 0.015],
    },
  };

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ramp = (t, a, b) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };
  const bump = (t, a, m, b) => ramp(t, a, m) - ramp(t, m, b);
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  let M = null;
  function mats() {
    if (M) return M;
    const s = (hex, r) => new THREE.MeshStandardMaterial({ color: lin(hex), roughness: r, metalness: 0 });
    M = {
      glove: s(0x3a3732, 0.8), pad: s(0x57524a, 0.6), sleeve: s(0x7a6e4c, 0.95), cuff: s(0x4b452f, 0.9),
      frame: s(0x1b1c20, 0.5), shell: s(0xb03020, 0.6), brass: s(0xc99a3a, 0.35),
      glass: new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }),
      dot: new THREE.MeshBasicMaterial({ color: 0xff2a1a, depthTest: false, transparent: true, fog: false }),
    };
    return M;
  }

  const put = (parent, geo, mat, x, y, z, rx, ry, rz) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.frustumCulled = false;
    parent.add(m);
    return m;
  };
  const geoCache = {};
  const cached = (k, f) => geoCache[k] || (geoCache[k] = f());
  const box = (x, y, z) => cached(`b${x},${y},${z}`, () => new THREE.BoxGeometry(x, y, z));
  const caps = (r, l) => cached(`c${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 3, 7));
  // elipsoide: volume arredondado para palma e dorso da mão
  const ball = (g, mat, rx, ry, rz, x, y, z) =>
    put(g, cached("ball", () => new THREE.SphereGeometry(1, 14, 10)), mat, x, y, z).scale.set(rx, ry, rz);
  function limb(parent, a, b, r0, r1, mat) {
    const d = b.clone().sub(a), L = d.length();
    const m = put(parent, cached(`l${r0},${r1}`, () => new THREE.CylinderGeometry(r1, r0, 1, 10)), mat, 0, 0, 0);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.y = L;
    m.quaternion.setFromUnitVectors(V(0, 1, 0), d.multiplyScalar(1 / L));
  }
  function forearm(g, wrist, elbow) {
    const m = mats(), at = (k) => wrist.clone().lerp(elbow, k);
    limb(g, wrist, at(0.16), 0.027, 0.031, m.glove);
    limb(g, at(0.13), at(0.24), 0.037, 0.038, m.cuff);
    limb(g, at(0.22), elbow, 0.036, 0.052, m.sleeve);
  }
  // mão fechada em um punho vertical. side: +1 direita, -1 esquerda (apoio da pistola)
  function gripHand(side) {
    const g = new THREE.Group(), m = mats(), X = Math.PI / 2;
    ball(g, m.glove, 0.019, 0.045, 0.036, side * 0.023, 0, 0.012);
    ball(g, m.pad, 0.012, 0.028, 0.024, side * 0.034, 0.006, 0.012);
    ball(g, m.glove, 0.025, 0.03, 0.02, side * 0.006, 0.012, 0.03);
    for (let i = side > 0 ? 1 : 0; i < 4; i++) {
      const y = 0.03 - i * 0.02;
      put(g, caps(0.0098, 0.032), m.glove, side * 0.022, y, -0.014, X);
      put(g, caps(0.0098, 0.03), m.glove, 0, y, -0.031, 0, 0, X);
      put(g, caps(0.0092, 0.012), m.pad, -side * 0.019, y, -0.02, X);
    }
    if (side > 0) put(g, caps(0.0092, 0.05), m.glove, 0.02, 0.036, -0.03, X); // indicador no guarda-mato
    put(g, caps(0.0105, 0.032), m.glove, -side * 0.019, 0.034, 0.004, X * 0.9);
    forearm(g, V(side * 0.02, -0.012, 0.045), side > 0 ? V(0.1, -0.2, 0.42) : V(-0.2, -0.2, 0.36));
    return g;
  }
  // mão esquerda aberta por baixo do guarda-mão
  function foreHand() {
    const g = new THREE.Group(), m = mats();
    ball(g, m.glove, 0.032, 0.018, 0.046, 0, -0.022, 0.004);
    for (let i = 0; i < 4; i++) {
      put(g, caps(0.0098, 0.028), m.glove, 0.029, -0.006, -0.03 + i * 0.02, 0, 0, -0.12);
      put(g, caps(0.0092, 0.01), m.pad, 0.024, 0.014, -0.03 + i * 0.02, 0, 0, 0.7);
    }
    put(g, caps(0.0108, 0.036), m.glove, -0.028, -0.004, -0.006, -0.5, 0, 0.12);
    forearm(g, V(-0.012, -0.036, 0.04), V(-0.2, -0.27, 0.32));
    return g;
  }
  function redDot() {
    const g = new THREE.Group(), m = mats();
    put(g, box(0.026, 0.008, 0.04), m.frame, 0, 0.003, 0.004);
    put(g, box(0.003, 0.032, 0.012), m.frame, -0.019, 0.022, 0);
    put(g, box(0.003, 0.032, 0.012), m.frame, 0.019, 0.022, 0);
    put(g, box(0.041, 0.003, 0.012), m.frame, 0, 0.0385, 0);
    put(g, box(0.041, 0.003, 0.012), m.frame, 0, 0.0065, 0);
    put(g, cached("glass", () => new THREE.PlaneGeometry(0.036, 0.03)), m.glass, 0, 0.0225, 0);
    const dot = put(g, cached("dot", () => new THREE.CircleGeometry(0.0011, 14)), m.dot, 0, 0.0225, 0.001);
    dot.renderOrder = 10;
    return { g, dot };
  }

  // divide cada malha em componentes conexos e agrupa por peça (resultado em cache por arma)
  const splitCache = {};
  function split(key, scene) {
    if (splitCache[key]) return splitCache[key];
    const out = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const P = o.geometry.attributes.position, idx = o.geometry.index;
      const ids = {}, par = [], id = new Int32Array(P.count);
      const find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
      for (let i = 0; i < P.count; i++) {
        const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`;
        if (!(k in ids)) { ids[k] = par.length; par.push(par.length); }
        id[i] = ids[k];
      }
      for (let i = 0; i < idx.count; i += 3) {
        const a = find(id[idx.getX(i)]);
        par[find(id[idx.getX(i + 1)])] = a;
        par[find(id[idx.getX(i + 2)])] = a;
      }
      const boxes = {}, p = V(0, 0, 0);
      for (let i = 0; i < P.count; i++) {
        const r = find(id[i]);
        (boxes[r] || (boxes[r] = new THREE.Box3())).expandByPoint(p.fromBufferAttribute(P, i));
      }
      const names = {}, groups = {};
      for (const r in boxes) names[r] = RIG[key].part(o.material.name, boxes[r].getCenter(V(0, 0, 0))) || "body";
      for (let i = 0; i < idx.count; i++) {
        const n = names[find(id[idx.getX(i)])];
        (groups[n] || (groups[n] = [])).push(idx.getX(i));
      }
      for (const n in groups) {
        if (n === "drop") continue;
        const g = new THREE.BufferGeometry();
        for (const a in o.geometry.attributes) g.setAttribute(a, o.geometry.attributes[a]);
        g.setIndex(groups[n]);
        out.push({ part: n, geo: g, mat: o.material });
      }
    });
    return (splitCache[key] = out);
  }

  class ViewModel {
    constructor(key, scene) {
      const R = (this.rig = RIG[key]);
      this.key = key;
      this.pivot = new THREE.Group();
      const model = (this.model = new THREE.Group());
      const b = new THREE.Box3().setFromObject(scene), c = b.getCenter(V(0, 0, 0));
      const s = (this.scale = R.len / Math.max(0.001, b.max.x - b.min.x));
      model.rotation.y = Math.PI / 2; // boca (+x) aponta para a frente da câmera
      model.scale.setScalar(s);
      this.pivot.add(model);
      this.at = (p, z) => V((z || 0) * s, (p[1] - c.y) * s, -(p[0] - c.x) * s);
      model.position.copy(this.at([0, 0]));
      this.parts = {};
      const mm = new Map();
      for (const it of split(key, scene)) {
        if (!mm.has(it.mat)) {
          const m = it.mat.clone();
          m.color.multiplyScalar(1.05);
          m.roughness = 0.55;
          m.metalness = 0.35;
          mm.set(it.mat, m);
        }
        const g = this.parts[it.part] || (this.parts[it.part] = new THREE.Group());
        if (!g.parent) model.add(g);
        put(g, it.geo, mm.get(it.mat), 0, 0, 0);
      }
      this.materials = [...mm.values()];
      this.armR = gripHand(1);
      this.armR.position.copy(this.at(R.grip));
      this.armL = R.support ? gripHand(-1) : foreHand();
      this.homeL = this.at(R.fore);
      this.pivot.add(this.armR, this.armL);
      if (R.shells) this.shell = put(this.armL, cached("shell", () => new THREE.CylinderGeometry(0.01, 0.01, 0.05, 10)), mats().shell, 0, 0.0, -0.03, Math.PI / 2);
      this.muzzle = this.at(R.muzzle);
      this.port = R.port ? this.at(R.port, 0.02) : null;
      this.sight = V(0, 0, 0);
      if (R.sight) {
        const rd = redDot();
        rd.g.position.copy(this.at(R.sight));
        this.sight.copy(rd.g.position).add(V(0, 0.0225, 0));
        this.dot = rd.dot;
        this.pivot.add(rd.g);
      }
      this.pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
    }

    // t: progresso da recarga 0..1 (-1 = sem recarga); shot: segundos desde o último tiro
    animate(t, shot, ammo) {
      const R = this.rig, P = this.parts, s = this.scale, o = this.pose;
      const L = this.armL.position.copy(this.homeL);
      const on = t >= 0, lift = on ? ramp(t, 0, 0.12) - ramp(t, 0.88, 1) : 0;
      o.x = -0.05 * lift; o.y = 0.035 * lift; o.z = 0.02 * lift;
      o.rx = 0.2 * lift; o.ry = 0.12 * lift; o.rz = -0.32 * lift;
      const rack = on ? bump(t, 0.83, 0.89, 0.95) : 0;
      const reach = on ? ramp(t, 0.02, 0.12) - ramp(t, 0.7, 0.82) : 0;

      if (P.mag) {
        const away = on ? ramp(t, 0.14, 0.32) - ramp(t, 0.46, 0.66) : 0;
        P.mag.position.set(0, -0.3 * away, 0);
        L.lerp(this.at(R.mag), reach);
        L.y -= 0.3 * s * away;
      }
      if (P.slide) P.slide.position.x = -R.slideBack * Math.max(rack, ammo === 0 && !on ? 1 : 0, shot < 0.1 ? Math.sin((shot / 0.1) * Math.PI) : 0);
      if (P.bolt) P.bolt.position.x = -0.055 * Math.max(rack, bump(shot, 0.25, 0.45, 0.75));
      if (P.pump) {
        const back = 0.05 * Math.max(rack, bump(shot, 0.16, 0.32, 0.52));
        P.pump.position.x = -back;
        if (!reach) L.z += back * s;
      }
      if (R.shells) {
        // cartuchos um a um: a mão vai e volta entre o bolso e a janela de carga
        const n = 4, f = on ? clamp01((t - 0.12) / 0.58) * n : 0, inside = f > 0 && f < n, c = inside ? f % 1 : 0;
        L.lerp(this.at(R.load), reach);
        if (inside) L.y -= 0.16 * (1 - bump(c, 0.05, 0.6, 1));
        this.shell.visible = inside && c < 0.62;
      }
      if (P.warhead) {
        const gone = on ? 1 - ramp(t, 0.4, 0.68) : 0;
        P.warhead.position.x = 0.22 * gone;
        P.warhead.visible = on ? t > 0.36 : ammo > 0;
        L.lerp(this.at(R.load), reach);
        L.z -= 0.22 * s * gone * reach;
        L.y -= 0.2 * (on ? ramp(t, 0.1, 0.22) - ramp(t, 0.3, 0.42) : 0);
      }
      return o;
    }
    // visual desbloqueado no perfil: tinge as peças mantendo claros e escuros da arma
    paint(skin) {
      if (skin.metal === undefined) return;
      const c = new THREE.Color(skin.css).convertSRGBToLinear();
      for (const m of this.materials) {
        const lum = Math.min(1, (m.color.r + m.color.g + m.color.b) / 3);
        m.color.copy(c).multiplyScalar(0.3 + 1.5 * lum);
        m.metalness = skin.metal;
        m.roughness = skin.rough;
        if (skin.glow) m.emissive.copy(c).multiplyScalar(skin.glow * (0.3 + lum));
      }
    }
    dispose() {
      this.materials.forEach((m) => m.dispose());
    }
  }
  window.ViewModel = ViewModel;
})();
