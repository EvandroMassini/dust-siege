// ═══════════════════════════════════════════════════════════
// APARÊNCIA DOS INIMIGOS
//  • gear.glb (gerado por tools/build_enemies.py): roupas e armaduras presas ao esqueleto do soldado
//  • fardas: a camuflagem original é recolorida uma vez por tipo e compartilhada
//  • empunhadura: arma alinhada na mão direita e mão esquerda levada ao guarda-mão
//  • robôs (drone e cão): peças soltas articuladas por código
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // tops/bottoms: rampa [escuro, claro] da farda; cut: [|x|, altura] em metros coberto pela roupa nova
  const OUTFIT = {
    grunt: {},
    rusher: { tops: [0x1b191b, 0x3b3638], bottoms: [0x1d1819, 0x4a3c3a], cut: [0.39, 1.08] },
    marksman: { tops: [0x2b321b, 0x6c7044], bottoms: [0x2e3420, 0x6a6a48] },
    heavy: { tops: [0x23291f, 0x525c48], bottoms: [0x20251d, 0x4c5544], cut: [0.62, 1.01] },
    sapper: { tops: [0x3f3622, 0x8e7c4e], bottoms: [0x3a3220, 0x7c6c46] },
    shield: { tops: [0x101826, 0x2e4058], bottoms: [0x0f1622, 0x2a394e] },
    detonator: { tops: [0x5c430e, 0xb98a26], bottoms: [0x5a420f, 0xb48826], cut: [9, 0.97] },
    ghost: { tops: [0x8b9aa4, 0xe6edf1], bottoms: [0x8896a0, 0xdfe7ec] },
    pyro: { tops: [0x2a2624, 0x4a4440], bottoms: [0x4c2611, 0x9c4c1d], cut: [0.65, 0.95] },
    juggernaut: { tops: [0x121316, 0x34363e], bottoms: [0x121316, 0x34363e], cut: [0.62, 1.01] },
    ram: { tops: [0x0f1a26, 0x2a3e54], bottoms: [0x0f1a26, 0x2a3e54], cut: [0.62, 1.01] },
    stoker: { tops: [0x1c1512, 0x453830], bottoms: [0x1c1512, 0x453830], cut: [0.62, 1.01] },
    blizzard: { tops: [0x2b3c4c, 0x7c93a6], bottoms: [0x2b3c4c, 0x7c93a6], cut: [0.62, 1.01] },
    burner: { tops: [0x141414, 0x3a3836], bottoms: [0x141414, 0x3a3836], cut: [0.62, 1.01] },
  };
  const CORE = { juggernaut: 0xff2010, ram: 0x40c8ff, stoker: 0xff8010, blizzard: 0x60d0ff, burner: 0xffb020 };
  // na arma: x = cano, y = cima, z = direita. at: posição na mão; fore: onde a mão esquerda segura
  const GUN = {
    rifle: { at: [0.06, 0.05, 0], fore: [0.115, -0.01, 0] },
    smg: { at: [0.05, 0.05, 0], fore: [0.1, -0.01, 0] },
    sniper: { at: [0.06, 0.03, 0], fore: [0.13, -0.02, 0] },
    shotgun: { at: [0.1, 0.03, 0], fore: [0.13, -0.01, 0] },
    pistol: { at: [0.05, 0.05, 0], fore: [-0.02, -0.07, -0.01] },
    launcher: { at: [0.03, 0.05, 0], fore: [0.13, -0.05, 0] },
  };
  const MESH = { Object_9: "skin", Object_11: "gloves", Object_13: "shoes", Object_14: "bottoms", Object_15: "hats", Object_16: "masks", Object_17: "tops" };

  // esfera que contém o corpo em qualquer pose, até caído (cm): permite não desenhar quem está fora da tela
  const REACH = new THREE.Sphere(V(0, 90, 0), 190);
  let parts = {}; // nome -> [{geo, mat}]
  let boneIx = null; // osso (sem prefixo) -> índice no esqueleto do soldado
  let weave = null, glintTex = null, haloTex = null, haloGeo = null;
  const cloths = {}, cuts = {};

  function radial(stops, cross) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    for (const [t, col] of stops) r.addColorStop(t, col);
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    if (cross) {
      g.fillStyle = "rgba(255,255,255,0.8)";
      g.fillRect(2, 31, 60, 2);
      g.fillRect(31, 2, 2, 60);
    }
    return new THREE.CanvasTexture(c);
  }
  // relevo de trama grossa para tecido e lona
  function weaveMap() {
    if (weave) return weave;
    const n = 64, c = document.createElement("canvas");
    c.width = c.height = n;
    const g = c.getContext("2d"), im = g.createImageData(n, n);
    const h = (x, y) => {
      const u = ((x + n) % n) / 8, v = ((y + n) % n) / 8, over = (Math.floor(u) + Math.floor(v)) % 2;
      return over ? Math.sin((u % 1) * Math.PI) : Math.sin((v % 1) * Math.PI);
    };
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        im.data[i] = 128 + (h(x - 1, y) - h(x + 1, y)) * 110;
        im.data[i + 1] = 128 + (h(x, y + 1) - h(x, y - 1)) * 110;
        im.data[i + 2] = 225;
        im.data[i + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    weave = new THREE.CanvasTexture(c);
    weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
    weave.anisotropy = 4;
    return weave;
  }

  const short = (n) => n.replace("mixamorig", "").replace(/_\d+$/, "");
  function figureOf(root) {
    const out = { mesh: {}, bone: {}, all: [] };
    root.traverse((o) => {
      if (o.isSkinnedMesh) {
        out.all.push(o);
        if (MESH[o.name]) out.mesh[MESH[o.name]] = o;
      } else if (o.isBone && !out.bone[short(o.name)]) out.bone[short(o.name)] = o;
    });
    return out;
  }

  // prepara gear.glb: metros -> unidade do esqueleto e índices de osso do soldado
  function load(gltf, figure) {
    parts = {};
    boneIx = {};
    const f = figureOf(figure.scene);
    for (const o of f.all) o.geometry.boundingSphere = REACH;
    f.all[0].skeleton.bones.forEach((b, i) => { if (boneIx[short(b.name)] === undefined) boneIx[short(b.name)] = i; });
    const names = new Set(gltf.parser.json.meshes.map((m) => m.name));
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      let name = "";
      for (let p = o; p && !name; p = p.parent)
        name = names.has(p.name) ? p.name : names.has(p.name.replace(/_\d+$/, "")) ? p.name.replace(/_\d+$/, "") : "";
      const src = o.geometry, geo = new THREE.BufferGeometry(), P = src.attributes.position, N = src.attributes.normal, n = P.count;
      const skinned = !!o.isSkinnedMesh, k = skinned ? 100 : 1, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.abs(N.getX(i)), b = Math.abs(N.getY(i)), c = Math.abs(N.getZ(i));
        pos.set([x * k, y * k, z * k], i * 3);
        uv.set(a > b && a > c ? [z * 60, y * 60] : b > c ? [x * 60, z * 60] : [x * 60, y * 60], i * 2);
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      geo.setAttribute("normal", N);
      geo.setAttribute("color", src.attributes.color);
      if (skinned) {
        const J = src.attributes.skinIndex, ix = new Uint8Array(n * 4), map = o.skeleton.bones.map((b) => boneIx[b.name.replace(/_\d+$/, "")] || 0);
        for (let i = 0; i < n * 4; i++) ix[i] = map[J.array[i]];
        geo.setAttribute("skinIndex", new THREE.BufferAttribute(ix, 4));
        geo.setAttribute("skinWeight", src.attributes.skinWeight);
      }
      geo.setIndex(src.index);
      if (skinned) geo.boundingSphere = REACH;
      (parts[name] || (parts[name] = [])).push({ geo, mat: o.material.name.replace(/\.\d+$/, "") });
    });
  }

  function material(kind) {
    if (kind === "glow") return new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.4, 3.4), vertexColors: true }); // HDR: brilha no pós
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
    if (kind === "cloth") {
      m.normalMap = weaveMap();
      m.normalScale.set(0.4, 0.4);
    } else if (kind === "hard") m.roughness = 0.52;
    else if (kind === "metal") {
      m.roughness = 0.4;
      m.metalness = 0.45;
    } else if (kind === "visor") {
      m.roughness = 0.12;
      m.metalness = 0.35;
    }
    return m;
  }
  function solid(name, mats) {
    const g = new THREE.Group();
    for (const p of parts[name] || []) {
      const o = new THREE.Mesh(p.geo, mats[p.mat] || (mats[p.mat] = material(p.mat)));
      o.castShadow = o.receiveShadow = true;
      g.add(o);
    }
    return g;
  }

  // recolore a farda pela luminosidade, mantendo o desenho da camuflagem (metade da resolução)
  function uniform(tex, ramp) {
    const key = tex.uuid + ramp;
    if (cloths[key]) return cloths[key];
    const im = tex.image, c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(im, 0, 0, 512, 512);
    const d = g.getImageData(0, 0, 512, 512), a = d.data, lo = ramp[0], hi = ramp[1];
    const ch = [16, 8, 0].map((s) => [(lo >> s) & 255, (hi >> s) & 255]);
    for (let i = 0; i < a.length; i += 4) {
      const t = Math.max(0, Math.min(1.15, ((a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255 - 0.16) / 0.36));
      for (let j = 0; j < 3; j++) a[i + j] = ch[j][0] + (ch[j][1] - ch[j][0]) * t;
    }
    g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.encoding = tex.encoding;
    t.flipY = tex.flipY;
    t.wrapS = tex.wrapS;
    t.wrapT = tex.wrapT;
    t.anisotropy = tex.anisotropy;
    return (cloths[key] = t);
  }

  // blusa sem as fivelas soltas da malha original e sem o trecho coberto pela roupa nova
  function trimTop(geo, cut) {
    const key = geo.uuid + (cut || "");
    if (cuts[key]) return cuts[key];
    const P = geo.attributes.position, ix = geo.index.array, id = new Map(), rep = [], par = [];
    const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let i = 0; i < P.count; i++) {
      const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 20)).join();
      if (!id.has(k)) { id.set(k, par.length); par.push(par.length); }
      rep.push(id.get(k));
    }
    for (let i = 0; i < ix.length; i += 3) {
      const a = find(rep[ix[i]]);
      par[find(rep[ix[i + 1]])] = a;
      par[find(rep[ix[i + 2]])] = a;
    }
    const size = {};
    for (let i = 0; i < ix.length; i++) { const r = find(rep[ix[i]]); size[r] = (size[r] || 0) + 1; }
    const main = +Object.keys(size).reduce((a, b) => (size[a] > size[b] ? a : b));
    const under = (i) => cut && Math.abs(P.getX(i)) < cut[0] * 100 && P.getY(i) > cut[1] * 100;
    const keep = [];
    for (let i = 0; i < ix.length; i += 3) {
      const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]];
      if (find(rep[a]) === main && !(under(a) && under(b) && under(c))) keep.push(a, b, c);
    }
    const g = new THREE.BufferGeometry();
    for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]);
    g.setIndex(keep);
    g.boundingSphere = REACH;
    return (cuts[key] = g);
  }

  // veste o corpo; devolve { glint, core, shield, head, arm } conforme o tipo
  function apply(type, kind, group, size) {
    const look = kind || type, fit = OUTFIT[look] || {}, out = {}, f = figureOf(group);
    if (!f.mesh.tops || !parts[kind ? "boss_" + kind : type]) return out;
    const sk = f.mesh.tops.skeleton, mats = {}, host = f.mesh.tops.parent;
    const wear = (name) => {
      for (const p of parts[name] || []) {
        const o = new THREE.SkinnedMesh(p.geo, mats[p.mat] || (mats[p.mat] = material(p.mat)));
        o.castShadow = p.mat === "cloth" || p.mat === "metal" || p.mat === "hard";
        o.receiveShadow = true;
        host.add(o);
        o.bind(sk, new THREE.Matrix4());
      }
    };
    wear(kind ? "boss_" + kind : type);
    let hat = false;
    if (type === "grunt") {
      const v = "abc"[Math.floor(Math.random() * 3)];
      hat = v === "a";
      wear("grunt_" + v);
      const tone = 0.62 + Math.random() * 0.42; // tom de pele
      f.mesh.skin.material.color.setRGB(tone, tone * 0.98, tone * 0.95);
      const fade = 0.86 + Math.random() * 0.24; // farda mais ou menos gasta
      f.mesh.tops.material.color.setScalar(fade);
      f.mesh.bottoms.material.color.setScalar(fade);
    } else {
      f.mesh.masks.material.color.setScalar(0.35);
      f.mesh.gloves.material.color.setScalar(0.55);
    }
    f.mesh.hats.visible = hat;
    for (const o of f.all) o.castShadow = o === f.mesh.tops || o === f.mesh.bottoms || o === f.mesh.shoes || o === f.mesh.hats;
    f.mesh.tops.geometry = trimTop(f.mesh.tops.geometry, fit.cut);
    for (const k of ["tops", "bottoms"]) if (fit[k]) f.mesh[k].material.map = uniform(f.mesh[k].material.map, fit[k]);

    out.head = f.bone.Head;
    out.arm = [f.bone.LeftArm, f.bone.LeftForeArm, f.bone.LeftHand];
    curl(f.bone, "Left", type === "detonator" ? 0.3 : 0.85);
    curl(f.bone, "Right", 0.75);

    if (type === "marksman") {
      glintTex = glintTex || radial([[0, "rgba(255,255,255,1)"], [0.2, "rgba(210,235,255,0.7)"], [1, "rgba(160,200,255,0)"]], true);
      out.glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, color: new THREE.Color(3, 3.4, 4), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
      out.glint.visible = false;
    }
    if (kind) {
      // halo sobre o núcleo do peito: cresce antes do ataque
      haloTex = haloTex || radial([[0, "rgba(255,255,255,1)"], [0.35, "rgba(255,255,255,0.45)"], [1, "rgba(255,255,255,0)"]]);
      haloGeo = haloGeo || new THREE.PlaneGeometry(26, 26);
      const h = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ map: haloTex, color: new THREE.Color(CORE[kind]).multiplyScalar(1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const i = boneIx.Spine2;
      h.position.set(0, 130, 31.5).applyMatrix4(sk.boneInverses[i]);
      h.quaternion.setFromRotationMatrix(sk.boneInverses[i]);
      sk.bones[i].add(h);
      out.core = h;
    }
    if (type === "shield") {
      out.shield = solid("shield_prop", {});
      out.shield.position.set(0.17, 1.06, 0.56);
      out.shield.rotation.set(0.03, 0.12, 0);
      group.add(out.shield);
    }
    return out;
  }
  function curl(bone, side, a) {
    const q = new THREE.Quaternion(), x = V(1, 0, 0);
    for (const f of ["Index", "Middle"])
      for (let i = 1; i < 4; i++) {
        const b = bone[`${side}Hand${f}${i}`];
        if (b) b.quaternion.multiply(q.setFromAxisAngle(x, a * (i === 1 ? 0.8 : 1.15)));
      }
    const t = bone[`${side}HandThumb2`];
    if (t) t.quaternion.multiply(q.setFromAxisAngle(x, a * 0.5));
  }

  // alinha a arma: cano para a frente e para cima na pose de mira (o encaixe original a deixa deitada)
  function hold(gun, key, k) {
    const g = GUN[key];
    gun.quaternion.copy(AIM);
    gun.position.add(V(g.at[0], g.at[1], g.at[2]).multiplyScalar(k).applyQuaternion(AIM));
    return V(g.fore[0], g.fore[1], g.fore[2]);
  }
  // rotação do encaixe na pose de mira (medida em aim_rifle/fire_rifle), invertida
  const AIM = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0.25, -0.07, 0.965).normalize(), V(-0.885, 0.39, 0.245), V(-0.395, -0.915, 0.04)))
    .normalize().invert()
    .multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0.05, 0, 0.9987), V(0, 1, 0), V(-0.9987, 0, 0.05))));

  // ── cinemática inversa da mão esquerda ──
  const a = V(), b = V(), c = V(), T = V(), d = V(), pole = V(), el = V(), t1 = V(), t2 = V();
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion(), M = new THREE.Matrix4();
  // direção dos dedos e da palma, no espaço da peça segurada
  const FINGERS = V(0.5, 0.12, 0.86).normalize(), PALM = V(-0.06, 0.99, -0.1).normalize();
  const FINGERS_S = V(-0.93, 0.05, -0.3).normalize(), PALM_S = V(-0.3, 0, 0.95).normalize();
  function reach(e, w) {
    const [A, B, C] = e.gear.arm, onShield = !!e.gear.shield, item = onShield ? e.gear.shield : e.grip.gun;
    e.mesh.updateMatrixWorld(true);
    item.getWorldQuaternion(qp);
    const s = e.size;
    d.copy(onShield ? FINGERS_S : FINGERS).applyQuaternion(qp);
    t1.copy(onShield ? PALM_S : PALM).applyQuaternion(qp);
    t1.addScaledVector(d, -t1.dot(d)).normalize();
    T.copy(onShield ? t2.set(0.03, 0, -0.02) : e.grip.fore).applyMatrix4(item.matrixWorld).addScaledVector(d, -0.09 * s).addScaledVector(t1, -0.03 * s);
    M.makeBasis(t2.crossVectors(d, t1), d, t1);
    const hand = q2.setFromRotationMatrix(M).clone();
    A.getWorldPosition(a);
    B.getWorldPosition(b);
    C.getWorldPosition(c);
    const la = a.distanceTo(b), lb = b.distanceTo(c);
    d.subVectors(T, a);
    const L = Math.min(d.length(), (la + lb) * 0.995);
    d.normalize();
    const x = (la * la - lb * lb + L * L) / (2 * L), h = Math.sqrt(Math.max(0, la * la - x * x));
    pole.set(Math.cos(e.yaw) * 0.55, -1, -Math.sin(e.yaw) * 0.55);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    el.copy(a).addScaledVector(d, x).addScaledVector(pole, h);
    T.copy(a).addScaledVector(d, L);
    // ombro
    A.getWorldQuaternion(qa);
    B.getWorldQuaternion(qb);
    q1.setFromUnitVectors(t1.subVectors(b, a).normalize(), t2.subVectors(el, a).normalize());
    qa.premultiply(q1);
    qb.premultiply(q1);
    c.sub(b).applyQuaternion(q1).normalize();
    A.parent.getWorldQuaternion(qp);
    A.quaternion.slerp(q2.copy(qp).invert().multiply(qa), w);
    // cotovelo
    q1.setFromUnitVectors(c, t2.subVectors(T, el).normalize());
    qb.premultiply(q1);
    B.quaternion.slerp(q2.copy(qa).invert().multiply(qb), w);
    C.quaternion.slerp(q2.copy(qb).invert().multiply(hand), w);
  }

  // ── robôs ──
  function robot(type) {
    const group = new THREE.Group(), body = new THREE.Group(), mats = {}, rig = { body, rotors: [], legs: [], ph: Math.random() * 6 };
    group.add(body);
    const add = (name, to, x, y, z) => {
      const o = solid(name, mats);
      o.position.set(x, y, z);
      to.add(o);
      return o;
    };
    if (type === "drone") {
      body.scale.setScalar(1.25);
      add("drone_body", body, 0, 0, 0);
      for (const x of [-0.34, 0.34]) for (const z of [-0.27, 0.27]) rig.rotors.push(add("drone_rotor", body, x, 0.035, z));
      rig.muzzle = new THREE.Object3D();
      rig.muzzle.position.set(0, -0.095, 0); // _shoot soma a distância até a boca do cano
      body.add(rig.muzzle);
    } else {
      body.scale.setScalar(1.22);
      add("dog_body", body, 0, 0, 0);
      for (const z of [0.24, -0.26]) for (const x of [-0.2, 0.2]) {
        const thigh = add("dog_thigh", body, x, -0.01, z);
        if (x < 0) thigh.scale.x = -1;
        rig.legs.push({ thigh, shin: add("dog_shin", thigh, 0, -0.26, 0), off: (x > 0) === (z > 0) ? 0 : Math.PI });
      }
    }
    return { group, rig };
  }
  function animateRobot(e, dt) {
    const r = e.gear.rig, B = r.body, sp = Math.hypot(e.vx, e.vz);
    if (e.type === "drone") {
      for (const o of r.rotors) o.rotation.y += dt * (e.dead ? 9 : 46);
      if (e.dead) {
        r.fall = (r.fall || 0) + dt * 11;
        const y = Math.max(0.16, B.position.y - r.fall * dt);
        if (y > 0.16) {
          B.rotation.x += dt * 2.6;
          B.rotation.y += dt * 9;
        } else if (!r.down) {
          r.down = true;
          B.rotation.set(0.35, B.rotation.y, 0.28);
        }
        B.position.y = y;
        return;
      }
      r.ph += dt;
      e.fly += ((e.flyGoal || 2.4) - e.fly) * Math.min(1, dt * 2.5);
      B.position.y = e.fly + Math.sin(r.ph * 2.1) * 0.07;
      // inclina para onde voa
      const f = e.vx * Math.sin(e.yaw) + e.vz * Math.cos(e.yaw), s = e.vx * Math.cos(e.yaw) - e.vz * Math.sin(e.yaw), k = Math.min(1, dt * 6);
      B.rotation.x += (f * 0.055 + 0.08 - (e.flinchT > 0 ? 0.35 : 0) - B.rotation.x) * k;
      B.rotation.z += (-s * 0.06 + Math.sin(r.ph * 1.7) * 0.03 - B.rotation.z) * k;
      return;
    }
    const H = 0.585; // altura do quadril com as pernas flexionadas
    if (e.dead) {
      const k = Math.min(1, dt * 7);
      B.rotation.z += (1.45 - B.rotation.z) * k;
      B.position.y += (0.24 - B.position.y) * k;
      for (const l of r.legs) {
        l.thigh.rotation.x += (1.15 - l.thigh.rotation.x) * k;
        l.shin.rotation.x += (-1.9 - l.shin.rotation.x) * k;
      }
      return;
    }
    r.ph += dt * (sp > 0.3 ? 3 + sp * 2.1 : 0);
    const run = Math.min(1, sp / 6), air = e.forced ? 1 : 0;
    for (const l of r.legs) {
      const p = r.ph + l.off, amp = sp > 0.3 ? 0.25 + run * 0.5 : 0, k = Math.min(1, dt * 22);
      const th = air ? -0.5 : 0.55 + Math.sin(p) * amp, sh = air ? -0.35 : -1 - Math.max(0, Math.cos(p)) * amp * 1.5;
      l.thigh.rotation.x += (th - l.thigh.rotation.x) * k;
      l.shin.rotation.x += (sh - l.shin.rotation.x) * k;
    }
    e.lunge = Math.max(0, (e.lunge || 0) - dt * 3.2);
    const bite = Math.sin(e.lunge * Math.PI);
    B.position.set(0, H + Math.abs(Math.sin(r.ph)) * 0.05 * run + air * 0.28 + bite * 0.12, bite * 0.22);
    B.rotation.x = Math.sin(r.ph * 2) * 0.05 * run - air * 0.25 - bite * 0.3;
  }

  // chamado a cada quadro depois da animação
  function update(e, dt) {
    if (e.gear.rig) return animateRobot(e, dt);
    const sh = e.gear.shield;
    if (e.dead) {
      if (sh) {
        const k = Math.min(1, dt * 5);
        sh.rotation.x += (-1.52 - sh.rotation.x) * k;
        sh.position.y += (0.07 - sh.position.y) * k;
        sh.position.z += (0.95 - sh.position.z) * k;
      }
      return;
    }
    if (!e.gear.arm || (!sh && !e.grip)) return;
    if (sh) sh.position.y = 1.06 + Math.sin(e.walkPh = (e.walkPh || 0) + dt * Math.hypot(e.vx, e.vz) * 3) * 0.018;
    const w = e.flinchT > 0.12 && !sh ? 0 : 1;
    e.ik = (e.ik === undefined ? 1 : e.ik) + (w - (e.ik === undefined ? 1 : e.ik)) * Math.min(1, dt * 14);
    if (e.ik > 0.02) reach(e, e.ik > 0.98 ? 1 : e.ik);
  }

  window.EnemyGear = { load, apply, hold, robot, update, ready: () => !!boneIx };
})();
