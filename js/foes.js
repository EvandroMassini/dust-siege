// ═══════════════════════════════════════════════════════════
// INIMIGOS E CHEFES PRÓPRIOS DE CADA FASE
//  especiais: sapador (minas), escudeiro (bloqueia o corpo pela frente), detonador (corre e explode),
//             espectro (camuflado), incendiário (coquetéis e tanque explosivo)
//  robôs:     drone (voa e metralha), cão (corre, salta e morde)
//  chefes:    Juggernaut (foguetes, em ai.js), Aríete (investida), Foguista (chuva de fogo),
//             Nevasca (onda de gelo que retarda), Incinerador (lança-chamas)
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  // derivados dos tipos básicos de ai.js
  function types(T) {
    return {
      sapper: { ...T.grunt, hp: 95, acc: 0.4, prefMin: 10, prefMax: 24 },
      shield: { ...T.grunt, key: "pistol", wIdx: 0, hp: 130, speed: 2.7, run: 3.9, acc: 0.42, range: 26, prefMin: 3, prefMax: 9, rate: 2.6, burst: [2, 3], pause: [0.9, 1.7], dmg: 8, mag: 12, flank: 0, poise: true },
      detonator: { ...T.rusher, key: "", hp: 70, speed: 4.6, run: 7.4, range: 0, prefMin: 0, prefMax: 0.4, flank: 0 },
      ghost: { ...T.grunt, hp: 85, speed: 3.8, run: 6, acc: 0.5, range: 34, prefMin: 5, prefMax: 16, burst: [3, 5], pause: [1.6, 2.6], flank: 0.9 },
      pyro: { ...T.grunt, key: "smg", wIdx: 1, hp: 135, speed: 3, run: 4.6, acc: 0.34, range: 20, prefMin: 6, prefMax: 17, dmg: 5, fireproof: true },
      drone: { ...T.grunt, robot: true, key: "", wIdx: 1, hp: 55, speed: 3.6, run: 5.6, acc: 0.34, range: 32, prefMin: 7, prefMax: 17, rate: 8, burst: [3, 5], pause: [1.1, 2.1], dmg: 4, react: 0.6, mag: 60, flank: 0.7, hit: { r: 0.48, head: 0.17, front: 0.32 } },
      dog: { ...T.rusher, robot: true, key: "", hp: 65, speed: 4.6, run: 7.4, range: 0, prefMin: 0, prefMax: 0.4, flank: 0, hit: { r: 0.44, top: 0.95, head: 0.22, front: 0.62, y: 0.78 } },
    };
  }
  const NAMES = { sapper: "SAPADOR", shield: "ESCUDEIRO", detonator: "DETONADOR", ghost: "ESPECTRO", pyro: "INCENDIÁRIO", drone: "DRONE", dog: "CÃO-ROBÔ" };
  const BOSSES = {
    juggernaut: { name: "JUGGERNAUT", look: { plate: 0x24252b, edge: 0xc9962c, glow: 0xff2010 } },
    ram: { name: "ARÍETE", look: { plate: 0x1f3a52, edge: 0xe0b020, glow: 0x40c8ff }, cfg: { hp: 1550, prefMin: 3, prefMax: 12, burst: [6, 10], pause: [1.8, 2.8] } },
    stoker: { name: "FOGUISTA", look: { plate: 0x2a2420, edge: 0x7a3a20, glow: 0xff8010 }, cfg: { hp: 1350, prefMin: 10, prefMax: 24, burst: [8, 14], fireproof: true } },
    blizzard: { name: "NEVASCA", look: { plate: 0xb4c8d8, edge: 0x3a78b0, glow: 0x60d0ff }, cfg: { hp: 1450, prefMin: 5, prefMax: 15, burst: [10, 16] } },
    burner: { name: "INCINERADOR", look: { plate: 0x3a3a3c, edge: 0xd05010, glow: 0xffb020 }, cfg: { hp: 1700, prefMin: 2, prefMax: 8, burst: [4, 7], pause: [2.6, 3.6], fireproof: true } },
  };

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // dano escalado pela dificuldade e pela onda
  const power = (m, v) => v * m.diff.dmg * m.waveK.dmg;

  // arremesso em arco até o alvo (gravidade 18, igual à das granadas)
  function lob(from, to, scatter) {
    const r = () => (Math.random() - 0.5) * 2 * scatter;
    const d = V(to.x + r() - from.x, to.y - from.y, to.z + r() - from.z);
    const t = Math.max(0.55, Math.min(1.5, Math.hypot(d.x, d.z) / 13));
    window.FX.molotov(from, V(d.x / t, d.y / t + 9 * t, d.z / t));
  }
  const hand = (e) => V(e.mesh.position.x + Math.sin(e.yaw) * 0.4, e.mesh.position.y + 1.6 * e.size, e.mesh.position.z + Math.cos(e.yaw) * 0.4);

  // ───────── minas do sapador ─────────
  let mineGeo, mineMat, mineLed;
  function layMine(m, p) {
    if (!mineGeo) {
      mineGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.12, 14);
      mineMat = new THREE.MeshStandardMaterial({ color: 0x2e3222, roughness: 0.6, metalness: 0.4 });
      mineLed = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2010).multiplyScalar(5) });
    }
    const g = new THREE.Group(), led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mineLed);
    led.position.y = 0.09;
    g.add(new THREE.Mesh(mineGeo, mineMat), led);
    g.position.set(p.x, p.y + 0.06, p.z);
    m.scene.add(g);
    m.mines.push({ g, led, t: 0, fuse: -1 });
  }
  function blowMine(m, i) {
    const k = m.mines[i], p = k.g.position.clone();
    removeMine(m, i);
    p.y += 0.3;
    window.FX.explosion(p, 4, "enemy", power(m, 48));
  }
  function removeMine(m, i) {
    const k = m.mines[i];
    m.scene.remove(k.g);
    k.led.geometry.dispose();
    m.mines.splice(i, 1);
  }
  function clearMines(m) {
    while (m.mines.length) removeMine(m, 0);
  }
  function updateMines(m, dt, pFeet) {
    for (let i = m.mines.length - 1; i >= 0; i--) {
      const k = m.mines[i];
      k.t += dt;
      k.led.visible = k.fuse >= 0 || k.t % 1 < 0.45;
      if (k.fuse >= 0) {
        k.fuse -= dt;
        if (k.fuse < 0) blowMine(m, i);
      } else if (k.t > 1.2 && flat(k.g.position, pFeet) < 1.7 && Math.abs(k.g.position.y - pFeet.y) < 1.4) {
        k.fuse = 0.45;
        window.GameAudio.beep(k.g.position);
      }
    }
  }
  // tiro do jogador contra uma mina: devolve um alvo que explode ao ser atingido
  function mineHit(m, o, d, maxT) {
    let best = null;
    for (const k of m.mines) {
      const p = k.g.position, x = p.x - o.x, y = p.y - o.y, z = p.z - o.z, t = x * d.x + y * d.y + z * d.z;
      if (t <= 0 || t >= maxT || x * x + y * y + z * z - t * t > 0.08) continue;
      if (!best || t < best.t) best = { t, head: false, enemy: { takeDamage: () => { if (k.fuse < 0) k.fuse = 0; } } };
    }
    return best;
  }
  function blastMines(m, pt, radius) {
    for (const k of m.mines) if (k.fuse < 0 && k.g.position.distanceTo(pt) < radius) k.fuse = 0.12;
  }

  // ───────── aparência ─────────
  function setOpacity(e, v) {
    if (Math.abs((e.fade === undefined ? 1 : e.fade) - v) < 0.01) return;
    e.fade = v;
    e.mesh.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = v > 0.6;
      for (const m of [].concat(o.material)) {
        m.transparent = v < 0.99;
        m.opacity = v;
      }
    });
  }

  // ───────── comportamento dos especiais ─────────
  const special = {
    sapper(m, e, dt, P) {
      e.skillT = (e.skillT === undefined ? 2 + Math.random() * 3 : e.skillT) - dt;
      if (e.skillT > 0 || !e.hadContact || flat(e.mesh.position, P) > 30 || flat(e.mesh.position, P) < 4) return;
      e.skillT = 7 + Math.random() * 4;
      if (m.mines.length < 9) layMine(m, e.mesh.position);
    },
    shield() {},
    detonator(m, e, dt, P) {
      const p = e.mesh.position, d = flat(p, P);
      e.beepT = (e.beepT || 0) - dt;
      if (e.beepT <= 0 && d < 24) {
        e.beepT = e.fuse > 0 ? 0.09 : Math.max(0.16, d / 26);
        window.GameAudio.beep(p);
      }
      if (e.fuse > 0) {
        e.fuse -= dt;
        if (e.fuse <= 0) e.takeDamage(1e6, { self: true });
      } else if (d < 2.6 && Math.abs(p.y - P.y) < 1.6) e.fuse = 0.55;
    },
    ghost(m, e, dt) {
      // aparece ao atirar ou ser atingido; correndo na neve deixa rastro
      e.showT = Math.max(0, (e.showT || 0) - dt);
      if (e.burstLeft > 0 || e.hitFlash > 0 || e.flinchT > 0) e.showT = 1.1;
      const goal = e.showT > 0 ? 1 : 0.14, now = e.fade === undefined ? 1 : e.fade;
      setOpacity(e, now + (goal - now) * Math.min(1, dt * (goal > now ? 14 : 3)));
      if (Math.hypot(e.vx, e.vz) > 1 && Math.random() < dt * 7)
        window.FX.parts.emit({ x: e.mesh.position.x, y: e.mesh.position.y + 0.1, z: e.mesh.position.z }, 0, 0.5, 0, 0.8, { s0: 0.15, s1: 0.5, color: 0xe8f0f8, opacity: 0.35, tex: "smoke" });
    },
    pyro(m, e, dt, P) {
      e.skillT = (e.skillT === undefined ? 2 + Math.random() * 2 : e.skillT) - dt;
      const d = flat(e.mesh.position, P);
      if (e.skillT > 0 || !e.canSee || d < 5 || d > 24) return;
      e.skillT = 5.5 + Math.random() * 3;
      window.GameAudio.throwAt(e.mesh.position);
      lob(hand(e), P, 1.6);
    },
  };

  special.drone = (m, e, dt) => {
    // mantém distância do teto e zumbe
    e.skillT = (e.skillT || 0) - dt;
    if (e.skillT > 0) return;
    e.skillT = 0.22;
    const p = e.mesh.position, up = m.world.raycast(p.x, p.y + 1, p.z, 0, 1, 0, 3);
    e.flyGoal = Math.min(2.2 + Math.sin(m.t * 0.5 + e.strafeDir) * 0.35, up ? up.t + 0.55 : 9);
    window.GameAudio.hum(p);
  };
  special.dog = (m, e, dt, P) => {
    const p = e.mesh.position, d = flat(p, P), level = Math.abs(p.y - P.y) < 1.3;
    e.biteT = (e.biteT || 0) - dt;
    e.leapT = (e.leapT === undefined ? 1.5 : e.leapT) - dt;
    if (e.forced) {
      e.forced.t -= dt;
      if (e.forced.t <= 0 || d < 1.3) e.forced = null;
    } else if (e.leapT <= 0 && e.canSee && level && d > 3 && d < 6.5) {
      e.leapT = 3.5 + Math.random() * 2;
      e.forced = { x: (P.x - p.x) / d, z: (P.z - p.z) / d, s: 11.5, t: 0.42 };
      window.GameAudio.growl(p);
    }
    if (e.biteT > 0 || d > 1.7 || !level) return;
    e.biteT = 1.15;
    e.lunge = 1;
    window.GameAudio.growl(p);
    m.onDamagePlayer(Math.round(power(m, 12)), p);
  };

  // ───────── ataques dos chefes: aviso (núcleo cresce) → ataque ─────────
  function boss(m, e, dt, P, player) {
    const p = e.mesh.position, d = flat(p, P), FX = window.FX;
    if (e.atk) return attack[e.kind](m, e, dt, P, player, d);
    if (e.canSee) e.salvoT -= dt;
    const warn = e.salvoT < 1.2 ? 1.2 - Math.max(0, e.salvoT) : 0;
    if (e.gear.core) e.gear.core.scale.setScalar(1 + warn * 1.6);
    if (warn && !e.warned) {
      e.warned = true;
      window.GameAudio.bossWarn(p);
    }
    if (e.salvoT > 0) return;
    e.atk = { t: 0, n: 0, dx: (P.x - p.x) / (d || 1), dz: (P.z - p.z) / (d || 1) };
    FX.parts.emit({ x: p.x, y: p.y + 2, z: p.z }, 0, 0, 0, 0.25, { s0: 1, s1: 4, color: BOSSES[e.kind].look.glow, opacity: 0.8, additive: true, gain: 3 });
  }
  function endAttack(e, rest) {
    e.atk = e.forced = null;
    e.warned = false;
    e.salvoT = e.enraged ? rest * 0.6 : rest;
  }
  const attack = {
    // investida em linha reta; termina em pancada no chão
    ram(m, e, dt, P, player, d) {
      const a = e.atk, p = e.mesh.position;
      a.t += dt;
      e.forced = { x: a.dx, z: a.dz, s: 17 };
      e.yaw = Math.atan2(a.dx, a.dz);
      if (Math.random() < dt * 30) window.FX.parts.emit({ x: p.x, y: p.y + 0.2, z: p.z }, 0, 0.8, 0, 1, { s0: 0.6, s1: 2, color: window.FX.tint.blast, opacity: 0.4, tex: "smoke" });
      const stuck = a.t > 0.25 && Math.hypot(e.vx, e.vz) < 3;
      const moved = a.px === undefined ? 9 : Math.hypot(p.x - a.px, p.z - a.pz) / dt;
      a.px = p.x;
      a.pz = p.z;
      if (a.t < 1.25 && d > 2.2 && !stuck && (a.t < 0.3 || moved > 3)) return;
      window.FX.explosion(V(p.x + a.dx, p.y + 0.4, p.z + a.dz), 5.5, "enemy", power(m, 48));
      endAttack(e, 6.5);
    },
    // chuva de coquetéis em volta do jogador
    stoker(m, e, dt, P) {
      const a = e.atk;
      a.t -= dt;
      if (a.t > 0) return;
      a.t = 0.28;
      window.GameAudio.throwAt(e.mesh.position);
      lob(V(e.mesh.position.x, e.mesh.position.y + 2.6, e.mesh.position.z), P, 1 + a.n * 1.1);
      if (++a.n >= (e.enraged ? 6 : 4)) endAttack(e, 7.5);
    },
    // onda de gelo: alcança quem estiver à vista; cobertura protege
    blizzard(m, e, dt, P, player) {
      const p = e.mesh.position, FX = window.FX, R = 17;
      for (let i = 0; i < 70; i++) {
        const a = (i / 70) * 6.283, v = 13 + Math.random() * 6;
        FX.parts.emit({ x: p.x, y: p.y + 0.4 + Math.random() * 1.4, z: p.z }, Math.cos(a) * v, 0.6, Math.sin(a) * v, 1.1, { s0: 0.7, s1: 2.6, color: i % 3 ? 0xd8ecff : 0x80c8ff, opacity: 0.5, drag: 0.6, tex: "smoke", spin: 1 });
      }
      window.GameAudio.frost(p);
      const eye = player.getPosition();
      if (flat(p, P) < R && m.world.los(p.x, p.y + 2, p.z, eye.x, eye.y, eye.z)) {
        m.onDamagePlayer(Math.round(power(m, 16)), p);
        player.slowT = 3.5;
      }
      if (e.enraged) for (let i = 0; i < 3; i++) m._rocket(e, V(p.x, p.y + 2.5, p.z), P, player, flat(p, P), 24, 3);
      endAttack(e, 6);
    },
    // jato de fogo em cone por 2,6 s
    burner(m, e, dt, P, player, d) {
      const a = e.atk, h = hand(e), FX = window.FX, L = 11;
      a.t += dt;
      if (!a.snd) {
        a.snd = true;
        window.GameAudio.flame(h, 2.6);
      }
      for (let i = 0; i < 3; i++) {
        const y = e.yaw + (Math.random() - 0.5) * 0.42, v = 13 + Math.random() * 5;
        FX.parts.emit(h, Math.sin(y) * v, -0.6 + (Math.random() - 0.4) * 2, Math.cos(y) * v, 0.55 + Math.random() * 0.2, { s0: 0.35, s1: 2.1, color: Math.random() < 0.4 ? 0xff9a28 : 0xff4a0a, opacity: 0.8, gain: 1.9, drag: 0.8, tex: "flame" });
      }
      a.n -= dt;
      const ang = (P.x - e.mesh.position.x) * Math.sin(e.yaw) + (P.z - e.mesh.position.z) * Math.cos(e.yaw);
      if (a.n <= 0 && e.canSee && d < L && ang > d * 0.88) {
        a.n = 0.25;
        m.onDamagePlayer(Math.max(1, Math.round(power(m, 5))), e.mesh.position);
      }
      if (a.t < 2.6) return;
      const gx = e.mesh.position.x + Math.sin(e.yaw) * 5, gz = e.mesh.position.z + Math.cos(e.yaw) * 5;
      FX.addFire({ x: gx, y: m.world.groundAt(gx, gz, e.mesh.position.y), z: gz }, 1.3, 6, 13);
      endAttack(e, 4.5);
    },
  };

  window.Foes = {
    types, BOSSES, NAMES, updateMines, clearMines, mineHit, blastMines,
    update(m, e, dt, P, player) {
      if (e.type === "boss") boss(m, e, dt, P, player);
      else if (special[e.type]) special[e.type](m, e, dt, P);
    },
    // escudo: tiros no corpo vindos da frente quase não ferem; a cabeça, os flancos e explosões sim
    filter(e, amt, info) {
      if (e.type !== "shield" || !info || !info.from || info.head) return amt;
      const p = e.mesh.position, x = info.from.x - p.x, z = info.from.z - p.z, L = Math.hypot(x, z) || 1;
      if ((x * Math.sin(e.yaw) + z * Math.cos(e.yaw)) / L < 0.45) return amt;
      if (info.explosion) return amt * 0.6;
      window.GameAudio.clang(p);
      if (info.point) window.FX.impact(info.point, { x: x / L, y: 0.2, z: z / L }, "metal");
      return amt * 0.08;
    },
    onDeath(m, e, info) {
      const p = V(e.mesh.position.x, e.mesh.position.y + 0.9, e.mesh.position.z);
      if (e.type === "ghost") setOpacity(e, 1);
      if (e.type === "detonator") m.later(0.02, () => window.FX.explosion(p, 4.5, info && info.self ? "enemy" : "foe", power(m, info && info.self ? 58 : 80)));
      else if (e.type === "drone") m.later(0.45, () => window.FX.explosion(V(p.x, p.y - 0.5, p.z), 2.4, "foe", 30));
      else if (e.type === "pyro") m.later(0.35, () => { window.FX.explosion(p, 4.2, "foe", 95); window.FX.addFire({ x: p.x, y: p.y - 0.9, z: p.z }, 1.1, 5, 13); });
      else if (m.deathBoom) m.later(0.3, () => window.FX.explosion(p, 3.6, "foe", 70));
    },
  };
})();
