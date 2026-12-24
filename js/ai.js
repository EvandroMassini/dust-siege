// ═══════════════════════════════════════════════════════════
// IA DOS INIMIGOS
//  • percepção: cone de visão + linha de visão (raycast em paredes) + audição de tiros/passos/explosões
//  • navegação: A* em grade (sem atravessar paredes), suavização de caminho, separação entre inimigos
//  • estados: PATROL → INVESTIGATE → COMBAT ⇄ COVER; reposicionamento (peek/flanco), strafe, recuo
//  • tiro com precisão dependente de distância/movimento, rajadas, recarga, traçantes e som posicional
//  • 4 tipos: grunt (fuzil), rusher (SMG), marksman (sniper), heavy (lançador de foguetes); especiais e robôs em foes.js
//  • chefe a cada 5 ondas: metralha, salva de foguetes e fúria com reforços abaixo de 50% de vida
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const S = { PATROL: 0, INVESTIGATE: 1, COMBAT: 2, COVER: 3, DEAD: 4 };

  const TYPES = {
    grunt: {
      key: "rifle",
      wIdx: 2,
      grip: "rifle",
      hp: 100,
      speed: 3.4,
      run: 5.4,
      acc: 0.45,
      range: 40,
      prefMin: 8,
      prefMax: 22,
      rate: 5.5,
      burst: [2, 4],
      pause: [0.8, 1.8],
      dmg: 7,
      react: 0.55,
      mag: 30,
      flank: 0.6,
    },
    rusher: {
      key: "smg",
      wIdx: 1,
      grip: "rifle",
      hp: 75,
      speed: 4.4,
      run: 6.8,
      acc: 0.36,
      range: 22,
      prefMin: 3,
      prefMax: 11,
      rate: 9,
      burst: [3, 6],
      pause: [0.6, 1.4],
      dmg: 5,
      react: 0.4,
      mag: 40,
      flank: 0.8,
    },
    marksman: {
      key: "sniper",
      wIdx: 4,
      grip: "rifle",
      hp: 70,
      speed: 2.8,
      run: 4.4,
      acc: 0.7,
      range: 80,
      prefMin: 26,
      prefMax: 60,
      rate: 1,
      burst: [1, 1],
      pause: [2.0, 3.2],
      dmg: 30,
      react: 0.9,
      mag: 5,
      gunScale: 1.35,
      flank: 0.1,
    },
    heavy: {
      key: "launcher",
      wIdx: 5,
      grip: "heavy",
      hp: 260,
      speed: 2.4,
      run: 3.4,
      acc: 0.8,
      range: 50,
      prefMin: 14,
      prefMax: 36,
      rate: 1,
      burst: [1, 1],
      pause: [2.4, 3.4],
      dmg: 0,
      react: 0.8,
      mag: 99,
      flank: 0.1,
      size: 1.16,
      gunScale: 1.8,
      poise: true, // não é interrompido ao levar tiro
      rocket: true,
    },
    boss: {
      key: "rifle",
      wIdx: 2,
      grip: "rifle",
      hp: 1400,
      speed: 2.6,
      run: 4.2,
      acc: 0.42,
      range: 55,
      prefMin: 6,
      prefMax: 20,
      rate: 10,
      burst: [14, 22],
      pause: [1.4, 2.4],
      dmg: 5,
      react: 0.7,
      mag: 999,
      flank: 0.2,
      size: 1.5,
      gunScale: 2,
      poise: true,
    },
  };
  Object.assign(TYPES, window.Foes.types(TYPES));
  const GRIP = {
    rifle: {
      idle: ["idle_rifle", "idle"],
      walk: ["walk_rifle", "walk"],
      run: ["run_rifle", "run"],
      fire: ["fire_rifle", "fire"],
      aim: ["aim_rifle", "aim"],
    },
    heavy: {
      idle: ["idle_heavy", "idle"],
      walk: ["walk_heavy", "walk"],
      run: ["walk_heavy", "run"],
      fire: ["fire_heavy", "fire"],
      aim: ["fire_heavy", "aim"],
    },
  };

  const MAX_ALIVE = 16; // teto absoluto em cena
  const NEXT_SQUAD = 2.5; // folga entre derrubar um esquadrão e chegar o próximo
  const BOSS_EVERY = 5;

  class EnemyManager {
    constructor(
      scene,
      template,
      gunTemplates,
      world,
      arena,
      onDamagePlayer,
    ) {
      this.scene = scene;
      this.template = template;
      this.guns = gunTemplates || {};
      this.world = world;
      this.arena = arena;
      this.onDamagePlayer = onDamagePlayer;
      this.enemies = [];
      this.waveNumber = 0;
      this.respawnTimer = 0;
      this.respawnDelay = 4;
      this.queue = []; // tipos que ainda vão entrar nesta onda
      this.reinfT = 0;
      this.squadId = 0;
      this._hot = new Set(); // esquadrões que já estão atrás do jogador
      this.waveActive = false;
      this.mines = []; // minas dos sapadores
      this.timers = []; // efeitos com atraso (explosões de quem caiu)
      this.special = null; // inimigo próprio da fase
      this.bossKind = "juggernaut";
      this.hold = false; // true enquanto a loja está aberta
      this.waveK = { acc: 1, dmg: 1, react: 1, shooters: 2 };
      this.onWaveClear = null;
      this.onDamage = null;
      this.boss = null;
      this.onBoss = null;
      this.diff = { hp: 1, spd: 1, dmg: 1, acc: 1, react: 1, shooters: 3 };
      this.player = null;
      this.t = 0;
      this.countK = 1; // regras do desafio do dia
      this.deathBoom = false;
      this.onWave = null;
      this.onKill = null;
      this.onDrop = null;
      this._tmpA = new THREE.Vector3();
    }
    setDifficulty(d) {
      this.diff = d;
    }

    // ── clonagem do soldado (reamarra skeleton; r147 não tem SkeletonUtils.clone) ──
    _clone(tpl) {
      tpl = tpl || this.template;
      const root = tpl.scene.clone(true);
      const origSMs = [];
      tpl.scene.traverse((o) => {
        if (o.isSkinnedMesh) origSMs.push(o);
      });
      if (!origSMs.length) return root;
      const os = origSMs[0].skeleton,
        byName = {};
      root.traverse((o) => {
        if (o.isBone) byName[o.name] = o;
      });
      const bones = os.bones.map((b) => byName[b.name]);
      const sk = new THREE.Skeleton(bones);
      for (
        let j = 0;
        j < sk.boneInverses.length && j < os.boneInverses.length;
        j++
      )
        sk.boneInverses[j].copy(os.boneInverses[j]);
      const cl = [];
      root.traverse((o) => {
        if (o.isSkinnedMesh) cl.push(o);
      });
      for (let i = 0; i < cl.length && i < origSMs.length; i++) {
        cl[i].skeleton = sk;
        cl[i].bind(
          sk,
          origSMs[i].bindMatrix
            ? origSMs[i].bindMatrix.clone()
            : new THREE.Matrix4(),
        );
      }
      root.traverse((o) => {
        if (o.isMesh && o.material)
          o.material = Array.isArray(o.material)
            ? o.material.map((m) => m.clone())
            : o.material.clone();
      });
      return root;
    }
    _clip(names, tpl) {
      const a = (tpl || this.template).animations || [];
      for (const n of names) {
        const c = a.find((x) => x.name === n);
        if (c) return c;
      }
      return null;
    }

    // chama fn depois de t segundos de jogo (respeita a pausa)
    later(t, fn) {
      this.timers.push({ t, fn });
    }

    _spawnOne(x, z, typeName) {
      const kind = typeName === "boss" ? this.bossKind : null,
        look = kind && window.Foes.BOSSES[kind],
        cfg = look ? { ...TYPES.boss, ...look.cfg } : TYPES[typeName];
      let group,
        mixer = null,
        socket = null,
        gear = {};
      const size = cfg.size || 1;
      const tpl = this.template;
      let grip = null;
      if (cfg.robot && window.EnemyGear.ready()) {
        const bot = window.EnemyGear.robot(typeName);
        group = bot.group;
        gear = { rig: bot.rig };
        socket = bot.rig.muzzle || null;
      } else if (tpl && tpl.scene) {
        group = this._clone(tpl);
        if (!this._fit) {
          const bb = new THREE.Box3().setFromObject(group), h = bb.max.y - bb.min.y;
          this._fit = h > 0 ? 1.95 / h : 1;
        }
        group.scale.multiplyScalar(this._fit * size);
        group.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = true;
          o.receiveShadow = true;
        });
        const gt = this.guns[cfg.key];
        socket = group.getObjectByName("Socket_Hand_R");
        if (gt && gt.scene && socket) {
          const gc = gt.scene.clone(true);
          // o rig do soldado está em cm (escala efetiva ~0.01): compensa para a arma ter tamanho real (metros)
          group.updateMatrixWorld(true);
          const ws = new THREE.Vector3();
          socket.getWorldScale(ws);
          const gs = (cfg.gunScale || 1.27) / ws.x;
          gc.scale.setScalar(gs);
          grip = { gun: gc, fore: window.EnemyGear.hold(gc, cfg.key, gs) };
          gc.traverse((o) => {
            if (!o.isMesh) return;
            o.material = Array.isArray(o.material)
              ? o.material.map((m) => m.clone())
              : o.material.clone();
            o.castShadow = true;
          });
          socket.add(gc);
        }
        gear = window.EnemyGear.apply(typeName, kind, group, size);
        if (gear.glint) this.scene.add(gear.glint);
        if (tpl.animations && tpl.animations.length)
          mixer = new THREE.AnimationMixer(group);
      } else {
        group = new THREE.Group();
        const m = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.35, 1.0, 8, 12),
          new THREE.MeshStandardMaterial({ color: 0xcc2222 }),
        );
        m.position.y = 0.9;
        group.add(m);
      }
      const y = this.world.surfaceAt(x, z);
      group.position.set(x, y, z);
      this.scene.add(group);
      const d = this.diff,
        wn = Math.max(0, this.waveNumber - 1),
        wv = 1 + 0.07 * Math.min(wn, 9) + 0.04 * Math.max(0, wn - 9);
      const e = {
        type: typeName,
        kind,
        name: look ? look.name : "",
        atk: null,
        forced: null,
        cfg,
        size,
        gear,
        grip,
        fly: cfg.robot && typeName === "drone" ? 2.4 : 0, // altura do voo
        runK: 1,
        salvoT: 6,
        salvoN: 0,
        burnAcc: 0,
        tpl,
        mesh: group,
        mixer,
        actions: {},
        anim: null,
        socket,
        hp: Math.round(cfg.hp * d.hp * wv),
        maxHp: 0,
        state: S.PATROL,
        yaw: Math.random() * 6.28,
        vx: 0,
        vz: 0,
        dest: null,
        path: [],
        pathIdx: 0,
        pathT: 0,
        needPath: false,
        arrived: true,
        run: false,
        steer: null,
        lastKnown: null,
        seenT: 99,
        canSee: false,
        perceiveT: Math.random() * 0.2,
        hadContact: false,
        react: 0,
        burstLeft: 0,
        burstCd: 0.5 + Math.random(),
        shotCd: 0,
        mag: cfg.mag,
        reloadT: 0,
        strafeDir: Math.random() < 0.5 ? -1 : 1,
        strafeT: 0,
        repoT: 4 + Math.random() * 5,
        repoActive: 0,
        coverT: 0,
        coverCd: 0,
        lookT: 0,
        patrolWait: Math.random() * 2,
        huntT: 1.5 + Math.random() * 3,
        stuckT: 0,
        lastX: x,
        lastZ: z,
        flinchT: 0,
        squad: this.squadId,
        dead: false,
        deathT: 0,
        spd: cfg.speed * d.spd,
      };
      e.takeDamage = (amt, info) => this.damage(e, amt, info);
      if (typeName === "boss") {
        // cada chefe seguinte é mais resistente que o anterior
        e.hp = Math.round(
          e.hp * (1 + 0.5 * Math.max(0, this.waveNumber / BOSS_EVERY - 1)),
        );
        this.boss = e;
        window.GameAudio.talk("boss", group.position, true);
      }
      e.maxHp = e.hp;
      this.enemies.push(e);
      this._play(e, "idle");
      return e;
    }

    // ── Ondas ──
    spawnWave() {
      this.waveNumber++;
      const n = this.waveNumber;
      const bossWave = n % BOSS_EVERY === 0;
      const d = this.diff;
      const full = Math.min(1 + n * 2, 36) * (d.count || 1);
      const total = Math.max(2, Math.round(this.countK * full * (bossWave ? 0.6 : 1))); // escolta menor
      const marks = n >= 3 && !bossWave ? Math.min(4, Math.floor(n / 3)) : 0;
      const heavies = n >= 6 && !bossWave ? Math.min(5, Math.floor(n / 4)) : 0;
      // a onda aperta em precisão, dano, reação e atacantes, não só em vida
      const k = (n - 1) * (this.diff.ramp || 1);
      this.waveK = {
        acc: 1 + Math.min(0.35, 0.03 * k),
        dmg: 1 + Math.min(0.6, 0.035 * k),
        react: Math.max(0.55, 1 - 0.04 * k),
        shooters: this.diff.shooters + Math.min(4, Math.floor(k / 3)),
      };
      const rushers = n >= 2 ? Math.floor(total * 0.3) : 0;
      const list = [];
      for (let i = 0; i < heavies; i++) list.push("heavy");
      for (let i = 0; i < marks; i++) list.push("marksman");
      for (let i = 0; i < rushers; i++) list.push("rusher");
      // o inimigo próprio da fase entra na onda 3 e fica mais comum
      const own = this.special && n >= 3 ? Math.min(6, Math.floor((n - 1) / 2)) : 0;
      for (let i = 0; i < own && list.length < total; i++) list.push(this.special);
      // robôs: drones na onda 4, cães na 6, depois alternando
      const bot = n > 4 && n % 2 === 0 ? "dog" : "drone";
      const bots = n >= 4 && !bossWave ? Math.min(5, Math.floor((n - 1) / 2)) : 0;
      for (let i = 0; i < bots && list.length < total; i++) list.push(bot);
      while (list.length < total) list.push("grunt");
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      if (bossWave) list.unshift("boss");
      // a onda chega em esquadrões, não de uma vez
      this.queue = list;
      this.waveActive = true;
      this._sendSquad(bossWave ? 1 : 0);
      if (this.onWave) this.onWave(n, list.length, {
          marks,
          heavies,
          rushers,
          boss: bossWave,
          own,
          fresh: n === 3 && own ? this.special : n === 4 || n === 6 ? bot : null,
        });
    }
    // quantos cabem em cena: poucos no começo, mais a cada onda
    _cap() {
      return Math.min(MAX_ALIVE, (this.diff.cap || 5) + Math.floor((this.waveNumber - 1) * 0.7));
    }
    _squadSize() {
      return Math.min(5, (this.waveNumber < 4 ? 3 : 4) + (this.diff.cap > 6 ? 1 : 0));
    }
    _sendSquad(extra) {
      this.reinfT = this.diff.gap || 24;
      this._spawnGroup(this.queue.splice(0, this._squadSize() + (extra || 0)));
    }
    // quantos esquadrões podem perseguir o jogador ao mesmo tempo
    _engageMax() {
      return 1 + Math.floor(this.waveNumber / 8) + (this.diff.cap > 6 ? 1 : 0);
    }
    _free2hunt(e) {
      return this._hot.has(e.squad) || this._hot.size < this._engageMax();
    }
    _spawnGroup(list) {
      this.squadId++;
      const pp = this.player ? this.player.position : { x: 0, z: 40 };
      const eye = this.player ? this.player.getPosition() : null;
      let pts = this.arena.enemySpawns.filter(
        (p) => Math.hypot(p.x - pp.x, p.z - pp.z) > 32,
      );
      const noLos = pts.filter(
        (p) =>
          !eye ||
          !this.world.los(
            p.x,
            this.world.surfaceAt(p.x, p.z) + 1.6,
            p.z,
            eye.x,
            eye.y,
            eye.z,
          ),
      );
      if (noLos.length >= 3) pts = noLos;
      if (!pts.length) pts = this.arena.enemySpawns;
      // nem tão longe que a onda esfrie: prefere a metade mais próxima
      const far = (p) => Math.hypot(p.x - pp.x, p.z - pp.z);
      pts = pts.slice().sort((a, b) => far(a) - far(b)).slice(0, Math.max(3, Math.ceil(pts.length / 2)));
      const b = pts[Math.floor(Math.random() * pts.length)];
      list.forEach((t) => {
        const q =
          this.world.nearestWalkable(
            b.x + (Math.random() - 0.5) * 6,
            b.z + (Math.random() - 0.5) * 6,
          ) || b;
        this._spawnOne(q.x, q.z, t);
      });
    }

    // ── Animação ──
    _action(e, names) {
      for (const n of names) {
        if (e.actions[n]) return e.actions[n];
        const c = this._clip([n], e.tpl);
        if (c) {
          e.actions[n] = e.mixer.clipAction(c);
          return e.actions[n];
        }
      }
      return null;
    }
    _play(e, what, ts) {
      if (!e.mixer) return;
      const g = GRIP[e.cfg.grip];
      const names =
        what === "die" ? ["die"] : what === "hit" ? ["hit"] : g[what];
      const next = this._action(e, names || ["idle"]);
      if (!next) return;
      if (e.anim === next) {
        if (ts) next.timeScale = ts;
        return;
      }
      next.reset();
      next.setEffectiveWeight(1);
      next.timeScale = ts || 1;
      if (what === "die" || what === "hit") {
        next.setLoop(THREE.LoopOnce, 1);
        next.clampWhenFinished = true;
      } else next.setLoop(THREE.LoopRepeat, Infinity);
      next.fadeIn(what === "die" ? 0.08 : 0.18).play();
      if (e.anim) e.anim.fadeOut(0.18);
      e.anim = next;
    }

    // ── Colisão de tiros do jogador (cilindro do corpo + esfera da cabeça) ──
    hitscan(o, d, maxT) {
      let best = window.Foes.mineHit(this, o, d, maxT);
      for (const e of this.enemies) {
        if (e.dead) continue;
        const p = e.mesh.position;
        // cabeça: acompanha o osso (ou a frente do robô)
        const h = this._headAt(e, this._tmpA),
          hx = h.x - o.x,
          hy = h.y - o.y,
          hz = h.z - o.z,
          R = e.cfg.robot ? e.cfg.hit.head : 0.18 * e.size;
        const tc = hx * d.x + hy * d.y + hz * d.z;
        if (tc > 0 && tc < maxT) {
          const dd = hx * hx + hy * hy + hz * hz - tc * tc;
          if (dd < R * R) {
            const t = tc - Math.sqrt(R * R - dd);
            if (t > 0) {
              // o cilindro do corpo envolve a cabeça: sem este desvio ele sempre ganharia
              if (!best || t < best.t) best = { enemy: e, t, head: true };
              continue;
            }
          }
        }
        // corpo (cilindro vertical)
        const br = e.cfg.robot ? e.cfg.hit.r : 0.4 * e.size;
        const ox = o.x - p.x,
          oz = o.z - p.z,
          a = d.x * d.x + d.z * d.z;
        if (a < 1e-8) continue;
        const bq = 2 * (ox * d.x + oz * d.z),
          c = ox * ox + oz * oz - br * br,
          disc = bq * bq - 4 * a * c;
        if (disc < 0) continue;
        const t = (-bq - Math.sqrt(disc)) / (2 * a);
        if (t < 0 || t > maxT) continue;
        const y = o.y + d.y * t;
        if (y < p.y + this._low(e) || y > p.y + this._top(e)) continue;
        if (!best || t < best.t) best = { enemy: e, t, head: false };
      }
      return best;
    }
    // faixa de altura ocupada pelo corpo
    _low(e) {
      return e.fly ? e.fly - 0.24 : 0;
    }
    _top(e) {
      return e.fly ? e.fly + 0.24 : e.cfg.robot ? e.cfg.hit.top : 1.9 * e.size;
    }
    _headAt(e, out) {
      const p = e.mesh.position, h = e.cfg.hit;
      if (e.cfg.robot)
        return out.set(p.x + Math.sin(e.yaw) * h.front, p.y + (e.fly || h.y), p.z + Math.cos(e.yaw) * h.front);
      if (!e.gear.head) return out.set(p.x, p.y + 1.78 * e.size, p.z);
      out.setFromMatrixPosition(e.gear.head.matrixWorld);
      out.y += 0.12 * e.size;
      return out;
    }
    rocketHit(pos) {
      for (const e of this.enemies) {
        if (e.dead) continue;
        const p = e.mesh.position;
        if (
          Math.hypot(p.x - pos.x, p.z - pos.z) < 0.85 * e.size &&
          pos.y > p.y + this._low(e) - 0.2 &&
          pos.y < p.y + this._top(e) + 0.2 * e.size
        )
          return true;
      }
      return false;
    }
    // blast identifica a explosão, para contar abates múltiplos
    explosionDamage(pt, radius, dmg, owner, blast) {
      window.Foes.blastMines(this, pt, radius);
      for (const e of this.enemies) {
        if (e.dead) continue;
        const p = e.mesh.position,
          d = Math.hypot(p.x - pt.x, p.y + (e.fly || (e.cfg.robot ? 0.5 : 1)) - pt.y, p.z - pt.z);
        if (d < radius)
          e.takeDamage(dmg * (1 - d / radius) + 15, {
            from: pt,
            explosion: true,
            owner,
            blast,
          });
      }
    }

    damage(e, amt, info) {
      if (e.dead) return;
      amt = window.Foes.filter(e, amt, info);
      e.hp -= amt;
      if (this.onDamage) this.onDamage(e, amt, info);
      if (!e.cfg.poise) e.flinchT = 0.28;
      if (info && info.from && !e.canSee) {
        e.lastKnown = info.from.clone();
        e.lastKnown.y = 0;
        e.hadContact = true;
        if (e.state !== S.COMBAT && e.state !== S.COVER) {
          e.state = S.INVESTIGATE;
          e.react = 0.3;
          e.needPath = true;
        }
      }
      e.mesh.traverse((o) => {
        if (o.isMesh && o.material && o.material.emissive) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(
            (m) => {
              m.emissive.setHex(0x992200);
            },
          );
        }
      });
      e.hitFlash = 0.1;
      if (e.cfg.robot) {
        if (e.hp > 0) window.GameAudio.clang(e.mesh.position);
      } else if (
        e.hp > 0 &&
        Math.random() < 0.45 &&
        window.GameAudio &&
        window.GameAudio.enemyPain
      )
        window.GameAudio.enemyPain(e.mesh.position);
      if (e.hp <= 0) this._kill(e, info);
    }
    _kill(e, info) {
      e.dead = true;
      e.state = S.DEAD;
      e.deathT = 7;
      e.burstLeft = 0;
      const p = e.mesh.position;
      const mate = this.enemies.find(
        (o) => !o.dead && !o.cfg.robot && o.mesh.position.distanceTo(p) < 22,
      );
      if (mate) this._talk("down", mate);
      this._play(e, "die");
      if (e.cfg.robot) window.GameAudio.shatter(e.mesh.position);
      else window.GameAudio.enemyDie(e.mesh.position);
      const head = info && info.head;
      const pts =
        100 +
        this.waveNumber * 15 +
        (head ? 50 : 0) +
        (e.type === "boss"
          ? 1500
          : e.type === "heavy"
            ? 200
            : e.type === "marksman"
              ? 80
              : window.Foes.NAMES[e.type]
                ? 60
                : 0);
      if (e.gear.glint) this.scene.remove(e.gear.glint);
      if (e === this.boss) {
        this.boss = null;
        window.FX.spawnPickup("health", e.mesh.position);
        window.FX.spawnPickup(
          "ammo",
          e.mesh.position.clone().add(new THREE.Vector3(1.2, 0, 0)),
        );
      }
      window.Foes.onDeath(this, e, info);
      if (info && info.self) return; // detonou sozinho: não conta para o jogador
      if (this.onKill) this.onKill(e, pts, info || {});
      const r = Math.random();
      if (r < 0.3 && window.FX)
        window.FX.spawnPickup("health", e.mesh.position);
      else if (r < 0.62 && window.FX)
        window.FX.spawnPickup("ammo", e.mesh.position);
    }

    _talk(kind, e) {
      if (e.cfg.robot) return;
      window.GameAudio.talk(kind, e.mesh.position, e.type === "boss");
    }
    // granada do jogador caiu perto: quem estiver ao alcance avisa os outros
    grenadeNear(pos) {
      const e = this.enemies.find(
        (o) => !o.dead && !o.cfg.robot && o.mesh.position.distanceTo(pos) < 8,
      );
      if (e) this._talk("grenade", e);
    }

    // ── Eventos sonoros ──
    noise(pos, radius) {
      // só o esquadrão mais próximo responde; quem está colado ouve de qualquer jeito
      let near = null, nd = 1e9;
      if (this._hot.size < this._engageMax())
        for (const e of this.enemies) {
          const d = e.mesh.position.distanceTo(pos);
          if (!e.dead && !this._hot.has(e.squad) && d < nd) {
            nd = d;
            near = e.squad;
          }
        }
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (e.squad !== near && !this._hot.has(e.squad) && e.mesh.position.distanceTo(pos) > 18) continue;
        const d = Math.hypot(
          e.mesh.position.x - pos.x,
          e.mesh.position.z - pos.z,
        );
        if (d > radius) continue;
        if (e.state === S.COMBAT && e.canSee) continue;
        const err = d * 0.07;
        e.lastKnown = new THREE.Vector3(
          pos.x + (Math.random() - 0.5) * err,
          0,
          pos.z + (Math.random() - 0.5) * err,
        );
        if (e.state === S.PATROL || e.state === S.INVESTIGATE) {
          e.state = S.INVESTIGATE;
          e.hadContact = true;
          e.react = Math.max(e.react, 0.25);
          e.needPath = true;
          e.lookT = 0;
        }
      }
    }
    _shout(e, pos) {
      for (const o of this.enemies) {
        if (o === e || o.dead || o.squad !== e.squad) continue;
        if (
          o.mesh.position.distanceTo(e.mesh.position) < 30 &&
          !(o.state === S.COMBAT && o.canSee)
        ) {
          o.lastKnown = pos.clone();
          o.lastKnown.y = 0;
          if (o.state === S.PATROL || o.state === S.INVESTIGATE) {
            o.state = S.INVESTIGATE;
            o.needPath = true;
            o.hadContact = true;
          }
        }
      }
    }

    // ── Navegação ──
    _setDest(e, x, z, run, force) {
      if (!force && e.dest && Math.hypot(e.dest.x - x, e.dest.z - z) < 2.5) {
        e.run = run;
        return;
      }
      e.dest = { x, z };
      e.run = run;
      e.needPath = true;
      e.arrived = false;
      e.steer = null;
    }
    _clearDest(e) {
      e.dest = null;
      e.path = [];
      e.arrived = true;
    }

    _repath(e) {
      const p = e.mesh.position;
      const path = this.world.findPath(p.x, p.z, e.dest.x, e.dest.z, p.y);
      e.path = path || [];
      e.pathIdx = 0;
      e.needPath = false;
      e.pathT = e.state === S.COMBAT ? 0.9 : 2.5;
      if (!path) {
        e.arrived = true;
        e.dest = null;
      }
    }

    // ── Loop principal ──
    update(dt, player) {
      this.player = player;
      this.t += dt;
      const pEye = player.getPosition(),
        pFeet = player.position;
      this._budget = 3;
      let shooters = 0;
      for (const e of this.enemies) if (!e.dead && e.burstLeft > 0) shooters++;
      this._shooters = shooters;
      this._hot.clear();
      for (const e of this.enemies)
        if (!e.dead && (e.state === S.COMBAT || e.state === S.COVER || e.state === S.INVESTIGATE)) this._hot.add(e.squad);
      window.Foes.updateMines(this, dt, pFeet);
      for (let i = this.timers.length - 1; i >= 0; i--) {
        const k = this.timers[i];
        k.t -= dt;
        if (k.t > 0) continue;
        this.timers.splice(i, 1);
        k.fn();
      }

      for (const e of this.enemies) {
        if (e.mixer) e.mixer.update(dt);
        if (e.hitFlash > 0) {
          e.hitFlash -= dt;
          if (e.hitFlash <= 0)
            e.mesh.traverse((o) => {
              if (o.isMesh && o.material && o.material.emissive)
                (Array.isArray(o.material) ? o.material : [o.material]).forEach(
                  (m) => m.emissive.setHex(0x000000),
                );
            });
        }
        if (e.dead) {
          window.EnemyGear.update(e, dt);
          e.deathT -= dt;
          if (e.deathT < 1.5)
            e.mesh.traverse((o) => {
              if (o.isMesh && o.material)
                (Array.isArray(o.material) ? o.material : [o.material]).forEach(
                  (m) => {
                    m.transparent = true;
                    m.opacity = Math.max(0, e.deathT / 1.5);
                  },
                );
            });
          continue;
        }
        this._think(e, dt, pEye, pFeet, player);
        this._special(e, dt, pFeet, player);
        if (e.dead) continue; // detonador
        const burn = e.cfg.fireproof ? 0 : window.FX.burnAt(e.mesh.position);
        if (burn) {
          e.burnAcc += burn * dt;
          if (e.burnAcc > 8) {
            e.takeDamage(e.burnAcc, { fire: true });
            e.burnAcc = 0;
            if (e.dead) continue;
          }
        }
        this._move(e, dt);
        this._animate(e);
        window.EnemyGear.update(e, dt);
      }
      // ── colisão jogador ↔ inimigos (círculos no plano XZ) ──
      {
        const PR = player.radius || 0.4,
          ER = 0.5;
        const pp = player.position;
        let touched = false;
        for (const e of this.enemies) {
          if (e.dead) continue;
          const p = e.mesh.position;
          if (e.fly || Math.abs(p.y - pp.y) > 1.5) continue; // voando ou em plano muito diferente
          const dx = p.x - pp.x,
            dz = p.z - pp.z,
            d2 = dx * dx + dz * dz,
            MIN = PR + ER * e.size;
          if (d2 >= MIN * MIN) continue;
          const d = Math.sqrt(d2);
          const inv = d > 1e-4 ? 1 / d : 0;
          const nx = d > 1e-4 ? dx * inv : 1,
            nz = d > 1e-4 ? dz * inv : 0;
          const push = (MIN - d) * 0.5;
          p.x += nx * push;
          p.z += nz * push;
          pp.x -= nx * push;
          pp.z -= nz * push;
          touched = true;
        }
        if (touched) this.world.resolve(pp, PR, pp.y); // não deixa o empurrão cravar o jogador na parede
      }
      // remove corpos
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.dead && e.deathT <= 0) {
          this._free(e);
          this.enemies.splice(i, 1);
        }
      }
      const alive = this.enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0);
      if (alive + this.queue.length <= 2)
        // últimos inimigos vêm até o jogador, sem caçada demorada
        for (const e of this.enemies) e.huntT = Math.min(e.huntT, 3);
      if (this.queue.length) {
        this.reinfT -= dt;
        // quase limpo: o próximo não demora; senão, chega no tempo se houver espaço
        if (alive <= (this.waveNumber < 6 ? 1 : 2)) this.reinfT = Math.min(this.reinfT, NEXT_SQUAD);
        if (this.reinfT <= 0 && alive + Math.min(this._squadSize(), this.queue.length) <= this._cap() + (this.boss ? 1 : 0))
          this._sendSquad();
      } else if (alive === 0 && this.waveActive) {
        this.waveActive = false;
        this.respawnTimer = 0;
        window.Foes.clearMines(this);
        if (this.onWaveClear) {
          this.hold = true;
          this.onWaveClear(this.waveNumber);
        }
      } else if (alive === 0 && !this.hold) {
        this.respawnTimer += dt;
        if (this.respawnTimer >= this.respawnDelay) {
          this.respawnTimer = 0;
          this.spawnWave();
        }
      } else this.respawnTimer = 0;
      this.alive = alive + this.queue.length;
    }

    _think(e, dt, pEye, pFeet, player) {
      const cfg = e.cfg,
        d = this.diff,
        p = e.mesh.position;
      e.coverCd -= dt;
      e.flinchT = Math.max(0, e.flinchT - dt);
      // ── percepção (a cada ~0.15 s) ──
      e.perceiveT -= dt;
      if (e.perceiveT <= 0) {
        e.perceiveT = 0.12 + Math.random() * 0.08;
        e.acqT = e.canSee ? (e.acqT || 0) + 0.15 : 0;
        const dx = pEye.x - p.x,
          dz = pEye.z - p.z,
          dist = Math.hypot(dx, dz);
        let see = false;
        if (dist < (e.hadContact || this._free2hunt(e) ? 85 : 38)) {
          const fx = Math.sin(e.yaw),
            fz = Math.cos(e.yaw);
          const cosA = (dx * fx + dz * fz) / (dist || 1);
          const alerted =
            e.hadContact || e.state === S.COMBAT || e.state === S.COVER;
          const inFov = dist < 5 || cosA > (alerted ? -0.3 : 0.45);
          if (inFov)
            see = this.world.los(
              p.x,
              p.y + (e.fly || 1.62),
              p.z,
              pEye.x,
              pEye.y - (player.crouching ? 0.1 : 0.25),
              pEye.z,
            );
        }
        if (see && !e.canSee && !e.hadContact) {
          e.react = cfg.react * d.react * this.waveK.react * (0.75 + Math.random() * 0.6);
        }
        if (see && !e.canSee && e.state !== S.COMBAT) {
          e.react = Math.max(e.react, 0.25 * d.react);
        }
        e.canSee = see;
        if (see) {
          e.seenT = 0;
          e.hadContact = true;
          e.lastKnown = new THREE.Vector3(pFeet.x, 0, pFeet.z);
          if (e.state !== S.COMBAT && e.state !== S.COVER) {
            e.state = S.COMBAT;
            this._shout(e, e.lastKnown);
            this._talk("contact", e);
            e.repoT = 3 + Math.random() * 3;
          }
        } else e.seenT += 0.15;
      }
      const dist = Math.hypot(pFeet.x - p.x, pFeet.z - p.z);
      e.huntT -= dt;

      switch (e.state) {
        case S.PATROL: {
          if (e.huntT <= 0 && !this._free2hunt(e)) {
            // outro esquadrão já está em combate: este cerca de longe
            e.huntT = 5 + Math.random() * 4;
            const ring = this.arena.patrolNodes.filter((n) => {
              const r = Math.hypot(n.x - pFeet.x, n.z - pFeet.z);
              return r > 22 && r < 40;
            });
            const n = ring[Math.floor(Math.random() * ring.length)];
            if (n) this._setDest(e, n.x, n.z, false, true);
            break;
          }
          if (e.huntT <= 0) {
            // "sente" o jogador: vai investigar a região
            e.huntT = 16 + Math.random() * 12;
            e.lastKnown = new THREE.Vector3(
              pFeet.x + (Math.random() - 0.5) * 14,
              0,
              pFeet.z + (Math.random() - 0.5) * 14,
            );
            e.state = S.INVESTIGATE;
            e.needPath = true;
            break;
          }
          if (e.arrived) {
            e.patrolWait -= dt;
            if (e.patrolWait <= 0) {
              const nodes = this.arena.patrolNodes;
              const n = nodes[Math.floor(Math.random() * nodes.length)];
              if (Math.hypot(n.x - p.x, n.z - p.z) > 8) {
                this._setDest(e, n.x, n.z, false, true);
                e.patrolWait = 1 + Math.random() * 3;
              }
            }
          }
          break;
        }
        case S.INVESTIGATE: {
          if (!e.lastKnown) {
            e.state = S.PATROL;
            break;
          }
          if (e.lookT > 0) {
            // chegou: olha em volta
            e.lookT -= dt;
            e.yaw += Math.sin(this.t * 2 + e.strafeDir) * dt * 1.8;
            this._clearDest(e);
            if (e.lookT <= 0) {
              e.lastKnown = null;
              e.hadContact = false;
              e.state = S.PATROL;
              e.patrolWait = 0.5;
            }
          } else {
            this._setDest(e, e.lastKnown.x, e.lastKnown.z, true);
            if (
              e.arrived ||
              dist < 2 ||
              Math.hypot(e.lastKnown.x - p.x, e.lastKnown.z - p.z) < 2
            )
              e.lookT = 2 + Math.random() * 2;
          }
          break;
        }
        case S.COMBAT: {
          if (!e.canSee && e.seenT > 1.2) {
            e.state = S.INVESTIGATE;
            e.needPath = true;
            e.lookT = 0;
            break;
          }
          // pouca vida → procura cobertura
          if (
            e.hp < e.maxHp * 0.3 &&
            e.coverCd <= 0 &&
            !cfg.poise &&
            !cfg.robot &&
            e.canSee
          ) {
            const nodes = this.arena.patrolNodes;
            let best = null,
              bd = 1e9;
            for (const n of nodes) {
              const dd = Math.hypot(n.x - p.x, n.z - p.z);
              if (dd < 4 || dd > 24 || dd >= bd) continue;
              const hy = this.world.surfaceAt(n.x, n.z);
              if (this.world.los(n.x, hy + 1.5, n.z, pEye.x, pEye.y, pEye.z))
                continue;
              best = n;
              bd = dd;
            }
            if (best) {
              e.state = S.COVER;
              this._talk("cover", e);
              e.coverT = 3 + Math.random() * 3;
              this._setDest(e, best.x, best.z, true, true);
              e.coverCd = 14;
              break;
            }
          }
          // posicionamento
          e.repoT -= dt;
          if (e.repoActive > 0) {
            e.repoActive -= dt;
            if (e.arrived || e.repoActive <= 0) {
              e.repoActive = 0;
              e.steer = null;
            }
          } else {
            if (e.repoT <= 0 && Math.random() < cfg.flank) {
              // peek / flanco: nó com visão do jogador
              e.repoT = 5 + Math.random() * 6;
              const nodes = this.arena.patrolNodes;
              const cand = [];
              for (const n of nodes) {
                const dd = Math.hypot(n.x - pFeet.x, n.z - pFeet.z);
                if (dd < cfg.prefMin || dd > cfg.prefMax * 1.3) continue;
                if (Math.hypot(n.x - p.x, n.z - p.z) < 6) continue;
                const hy = this.world.surfaceAt(n.x, n.z);
                if (this.world.los(n.x, hy + 1.6, n.z, pEye.x, pEye.y, pEye.z))
                  cand.push(n);
              }
              if (cand.length) {
                const n = cand[Math.floor(Math.random() * cand.length)];
                this._setDest(e, n.x, n.z, true, true);
                e.repoActive = 7;
                this._talk("flank", e);
                break;
              }
            } else if (e.repoT <= 0) e.repoT = 2 + Math.random() * 3;
            // avanço / recuo / strafe
            if (dist > cfg.prefMax) {
              this._setDest(e, pFeet.x, pFeet.z, true);
            } else {
              this._clearDest(e);
              let sx = 0,
                sz = 0,
                sp = 0;
              const nx = (p.x - pFeet.x) / (dist || 1),
                nz = (p.z - pFeet.z) / (dist || 1);
              if (dist < cfg.prefMin) {
                sx = nx;
                sz = nz;
                sp = e.spd * 1.1;
              } else {
                e.strafeT -= dt;
                if (e.strafeT <= 0) {
                  e.strafeT = 0.8 + Math.random() * 1.6;
                  e.strafeDir =
                    Math.random() < 0.25 ? 0 : Math.random() < 0.5 ? -1 : 1;
                }
                const slow =
                  cfg === TYPES.marksman || cfg.poise ? 0.25 : 0.7;
                sx = -nz * e.strafeDir;
                sz = nx * e.strafeDir;
                sp = e.spd * slow * (e.strafeDir ? 1 : 0);
              }
              if (sp > 0) {
                const L = Math.hypot(sx, sz) || 1;
                sx /= L;
                sz /= L;
                if (
                  this.world.lineClear(p.x, p.z, p.x + sx * 1.6, p.z + sz * 1.6)
                )
                  e.steer = { x: sx, z: sz, s: sp };
                else {
                  e.strafeDir = -e.strafeDir;
                  e.steer = null;
                }
              } else e.steer = null;
            }
          }
          this._combatFire(e, dt, pEye, pFeet, player, dist);
          break;
        }
        case S.COVER: {
          if (e.arrived) {
            e.coverT -= dt;
            if (e.coverT <= 0) {
              e.state = S.INVESTIGATE;
              e.needPath = true;
              e.lookT = 0;
              e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.15);
            }
          }
          if (e.canSee && e.arrived) e.state = S.COMBAT;
          break;
        }
      }
    }

    _combatFire(e, dt, pEye, pFeet, player, dist) {
      const cfg = e.cfg;
      if (e.reloadT > 0) {
        e.reloadT -= dt;
        if (e.reloadT <= 0) e.mag = cfg.mag;
        return;
      }
      if (!e.canSee || dist > cfg.range) {
        e.burstLeft = 0;
        return;
      }
      if (e.react > 0) {
        e.react -= dt;
        return;
      }
      if (e.burstLeft > 0) {
        e.shotCd -= dt;
        if (e.shotCd <= 0) {
          this._shoot(e, pEye, pFeet, player, dist);
          e.burstLeft--;
          e.mag--;
          e.shotCd = 1 / cfg.rate;
          if (e.mag <= 0) {
            e.reloadT = 2.2;
            this._talk("reload", e);
            e.burstLeft = 0;
          }
          if (e.burstLeft <= 0)
            e.burstCd =
              cfg.pause[0] + Math.random() * (cfg.pause[1] - cfg.pause[0]);
        }
      } else {
        e.burstCd -= dt;
        if (e.burstCd <= 0 && (this._shooters < this.waveK.shooters || e.type === "boss")) {
          e.burstLeft =
            cfg.burst[0] +
            Math.floor(Math.random() * (cfg.burst[1] - cfg.burst[0] + 1));
          e.shotCd = 0;
          this._shooters++;
        } else if (e.burstCd <= 0) e.burstCd = 0.4 + Math.random() * 0.4; // sem "ficha": espera
      }
    }

    // elementos próprios de cada tipo: brilho da luneta e ataques do chefe
    _special(e, dt, pFeet, player) {
      const gl = e.gear.glint;
      if (gl) {
        // a luneta reluz antes do disparo: aviso para o jogador se proteger
        const aim = e.state === S.COMBAT && e.canSee && e.burstCd < 1.1;
        gl.visible = aim;
        if (aim) {
          e.socket.getWorldPosition(gl.position);
          gl.position.x += Math.sin(e.yaw) * 0.35;
          gl.position.z += Math.cos(e.yaw) * 0.35;
          gl.position.y += 0.15;
          const d = gl.position.distanceTo(player.getPosition());
          gl.scale.setScalar(
            (0.25 + d * 0.022) *
              (1.2 - Math.max(0, e.burstCd) * 0.6) *
              (0.85 + Math.random() * 0.3),
          );
        }
      }
      if (e.type !== "boss") return window.Foes.update(this, e, dt, pFeet, player);
      if (!e.enraged && e.hp < e.maxHp * 0.5) {
        e.enraged = true;
        e.runK = 1.5;
        e.spd *= 1.5;
        e.salvoT = Math.min(e.salvoT, 1.5);
        this.queue.push("rusher", "rusher", "rusher");
        this._talk("rage", e);
        if (this.onBoss) this.onBoss("enrage", e);
      }
      if (e.kind !== "juggernaut") return window.Foes.update(this, e, dt, pFeet, player);
      // salva de foguetes: o núcleo cresce por 1,2 s antes
      if (e.canSee || e.salvoN > 0) e.salvoT -= dt;
      const warn = e.salvoN === 0 && e.salvoT < 1.2 ? 1.2 - e.salvoT : 0;
      if (e.gear.core) e.gear.core.scale.setScalar(1 + warn * 1.6);
      if (warn && !e.warned) {
        e.warned = true;
        window.GameAudio.bossWarn(e.mesh.position);
      }
      if (e.salvoT <= 0) {
        if (e.salvoN === 0) e.salvoN = e.enraged ? 5 : 3;
        const p = e.mesh.position;
        this._rocket(
          e,
          new THREE.Vector3(p.x, p.y + 2.5, p.z),
          pFeet,
          player,
          Math.hypot(pFeet.x - p.x, pFeet.z - p.z),
          32,
          2.2,
        );
        e.salvoN--;
        e.salvoT = e.salvoN > 0 ? 0.3 : e.enraged ? 5 : 8;
        if (!e.salvoN) e.warned = false;
      }
    }
    _rocket(e, muzzle, pFeet, player, dist, dmg, scatter) {
      const t = dist / 20, // lidera o alvo
        r = () => (Math.random() - 0.5) * 2 * scatter;
      const dir = new THREE.Vector3(
        pFeet.x + player.vel.x * t * 0.8 + r(),
        pFeet.y + (player.crouching ? 0.75 : 1.15) - scatter * 0.3,
        pFeet.z + player.vel.z * t * 0.8 + r(),
      )
        .sub(muzzle)
        .normalize();
      window.FX.rocket(
        muzzle,
        dir,
        "enemy",
        20,
        dmg * this.diff.dmg * this.waveK.dmg,
        4.5,
      );
      window.GameAudio.enemyShot(5, muzzle);
      window.FX.muzzle(muzzle, 0.9);
    }

    _shoot(e, pEye, pFeet, player, dist) {
      const cfg = e.cfg,
        d = this.diff,
        W = this.world;
      const mp = this._tmpA;
      if (e.socket) e.socket.getWorldPosition(mp);
      else
        mp.set(e.mesh.position.x, e.mesh.position.y + 1.3, e.mesh.position.z);
      const muzzle = mp.clone();
      muzzle.x += Math.sin(e.yaw) * 0.55;
      muzzle.z += Math.cos(e.yaw) * 0.55;
      muzzle.y += 0.05;
      const target = new THREE.Vector3(
        pFeet.x,
        pFeet.y + (player.crouching ? 0.75 : 1.15),
        pFeet.z,
      );
      if (cfg.rocket) {
        this._rocket(e, muzzle, pFeet, player, dist, 50, 0);
        return;
      }
      // chance de acerto
      const moveE = Math.hypot(e.vx, e.vz) > 0.8 ? 0.75 : 1,
        moveP = player.speed2D > 3 ? 0.8 : 1,
        crouch = player.crouching ? 0.85 : 1;
      let pHit =
        cfg.acc *
        d.acc *
        this.waveK.acc *
        (1 - Math.min(0.85, dist / (cfg.range * 1.5))) *
        moveE *
        moveP *
        crouch *
        (e.flinchT > 0 ? 0.5 : 1);
      pHit *= Math.min(1, 0.4 + (e.acqT || 0) * 0.3);
      pHit = Math.max(0.03, Math.min(0.9, pHit));
      const hit = Math.random() < pHit;
      const aim = target.clone();
      if (hit) {
        aim.x += (Math.random() - 0.5) * 0.3;
        aim.y += (Math.random() - 0.5) * 0.5;
        aim.z += (Math.random() - 0.5) * 0.3;
      } else {
        const a = Math.random() * 6.28,
          r = 0.5 + Math.random() * 1.4 + dist * 0.01;
        const side = new THREE.Vector3(
          -(target.z - muzzle.z),
          0,
          target.x - muzzle.x,
        ).normalize();
        aim.addScaledVector(side, Math.cos(a) * r);
        aim.y += Math.sin(a) * r * 0.6;
      }
      const dir = aim.clone().sub(muzzle);
      const len = dir.length();
      dir.multiplyScalar(1 / len);
      const wh = W.raycast(
        muzzle.x,
        muzzle.y,
        muzzle.z,
        dir.x,
        dir.y,
        dir.z,
        len + 20,
      );
      let end,
        blocked = false;
      const tPlayer = muzzle.distanceTo(target);
      if (wh && wh.t < (hit ? tPlayer : len + 20)) {
        blocked = true;
        end = muzzle.clone().addScaledVector(dir, wh.t);
        window.FX.impact(end, { x: wh.nx, y: wh.ny, z: wh.nz }, "world");
        if (wh.solid && wh.solid.barrel)
          this.arena.hitBarrel(wh.solid.barrel, 8);
      } else
        end = muzzle.clone().addScaledVector(dir, hit ? tPlayer : len + 20);
      window.FX.tracer(muzzle, end, 0xff9a55, 0.014, 0.08);
      window.FX.muzzle(muzzle, cfg === TYPES.marksman ? 0.7 : 0.45);
      window.GameAudio.enemyShot(cfg.wIdx, muzzle);
      if (hit && !blocked) {
        this.onDamagePlayer(
          Math.round(cfg.dmg * d.dmg * this.waveK.dmg * (0.85 + Math.random() * 0.3)),
          e.mesh.position,
        );
      } else if (!blocked) {
        // zunido da bala perto do jogador
        const closest = muzzle
          .clone()
          .addScaledVector(
            dir,
            Math.max(0, Math.min(len + 20, pEye.clone().sub(muzzle).dot(dir))),
          );
        if (closest.distanceTo(pEye) < 3.5) window.GameAudio.whiz(closest);
      }
    }

    // ── Movimento ──
    _move(e, dt) {
      const p = e.mesh.position,
        w = this.world,
        cfg = e.cfg;
      let tx = 0,
        tz = 0,
        sp = 0;
      const stunned = e.flinchT > 0 ? 0.35 : 1;
      if (e.forced) {
        // investida do chefe: ignora o caminho
        tx = e.forced.x;
        tz = e.forced.z;
        sp = e.forced.s;
      } else if (e.dest) {
        e.pathT -= dt;
        if ((e.needPath || e.pathT <= 0) && this._budget > 0) {
          this._budget--;
          this._repath(e);
        }
        if (e.dest) {
          while (
            e.pathIdx < e.path.length &&
            Math.hypot(e.path[e.pathIdx].x - p.x, e.path[e.pathIdx].z - p.z) <
              0.7
          )
            e.pathIdx++;
          if (e.pathIdx < e.path.length) {
            const n = e.path[e.pathIdx],
              dx = n.x - p.x,
              dz = n.z - p.z,
              L = Math.hypot(dx, dz) || 1;
            tx = dx / L;
            tz = dz / L;
            sp = e.run ? cfg.run * this.diff.spd * e.runK : e.spd * 0.55;
            e.arrived = false;
          } else if (!e.needPath && e.path.length) {
            e.arrived = true;
          }
          if (!e.needPath && e.path.length === 0) e.arrived = true;
          if (Math.hypot(e.dest.x - p.x, e.dest.z - p.z) < 1.2) {
            e.arrived = true;
            tx = tz = sp = 0;
          }
        }
      } else if (e.steer) {
        tx = e.steer.x;
        tz = e.steer.z;
        sp = e.steer.s;
      }
      // separação entre inimigos
      let sx = 0,
        sz = 0;
      for (const o of this.enemies) {
        if (o === e || o.dead) continue;
        const dx = p.x - o.mesh.position.x,
          dz = p.z - o.mesh.position.z,
          d2 = dx * dx + dz * dz;
        if (d2 < 1.4 && d2 > 1e-4) {
          const d = Math.sqrt(d2);
          sx += (dx / d) * (1.2 - d);
          sz += (dz / d) * (1.2 - d);
        }
      }
      const wantVx = (tx * sp + sx * 2.2) * stunned,
        wantVz = (tz * sp + sz * 2.2) * stunned;
      const k = Math.min(1, dt * 9);
      e.vx += (wantVx - e.vx) * k;
      e.vz += (wantVz - e.vz) * k;
      const ox = p.x,
        oz = p.z;
      p.x += e.vx * dt;
      p.z += e.vz * dt;
      w.resolve(p, 0.45, p.y);
      const g = w.groundAt(p.x, p.z, p.y);
      p.y += (g - p.y) * Math.min(1, dt * 14);
      // travado?
      const moved = Math.hypot(p.x - ox, p.z - oz);
      if (sp > 0.5 && moved < sp * dt * 0.2) {
        e.stuckT += dt;
        if (e.stuckT > 0.7) {
          e.stuckT = 0;
          if (e.dest) e.needPath = true;
          e.strafeDir = -e.strafeDir;
        }
      } else e.stuckT = 0;
      // orientação
      let want = e.yaw;
      if (
        (e.state === S.COMBAT || e.state === S.COVER) &&
        e.canSee &&
        this.player
      )
        want = Math.atan2(
          this.player.position.x - p.x,
          this.player.position.z - p.z,
        );
      else if (Math.hypot(e.vx, e.vz) > 0.4) want = Math.atan2(e.vx, e.vz);
      let dy = want - e.yaw;
      while (dy > Math.PI) dy -= 6.2832;
      while (dy < -Math.PI) dy += 6.2832;
      const turn = (e.state === S.COMBAT ? 9 : 5) * dt;
      e.yaw += Math.max(-turn, Math.min(turn, dy));
      e.mesh.rotation.y = e.yaw;
    }

    _animate(e) {
      if (!e.mixer) return;
      const sp = Math.hypot(e.vx, e.vz);
      if (e.flinchT > 0.12) {
        this._play(e, "hit");
        return;
      }
      if (sp > 0.45) {
        if (sp > e.cfg.speed * 1.15)
          this._play(e, "run", Math.max(0.8, Math.min(1.4, sp / 4.6)));
        else this._play(e, "walk", Math.max(0.7, Math.min(1.3, sp / 2.6)));
      } else if (
        e.burstLeft > 0 ||
        (e.state === S.COMBAT && e.canSee && e.react <= 0)
      )
        this._play(e, e.burstLeft > 0 ? "fire" : "aim");
      else if (e.state === S.COMBAT || e.state === S.COVER)
        this._play(e, "aim");
      else this._play(e, "idle");
    }

    // tira o corpo de cena e libera materiais e textura de ossos da GPU
    _free(e) {
      this.scene.remove(e.mesh);
      if (e.gear.glint) e.gear.glint.material.dispose();
      const bones = new Set();
      e.mesh.traverse((o) => {
        if (o.isSkinnedMesh) bones.add(o.skeleton);
        if (o.isMesh) [].concat(o.material).forEach((m) => m.dispose());
      });
      bones.forEach((s) => s.dispose());
    }
    clear() {
      this.boss = null;
      this.timers = [];
      window.Foes.clearMines(this);
      for (const e of this.enemies) {
        if (e.gear.glint) this.scene.remove(e.gear.glint);
        if (e.mixer) e.mixer.stopAllAction();
        this._free(e);
      }
      this.enemies = [];
      this.waveNumber = 0;
      this.respawnTimer = 0;
      this.queue = [];
      this.waveActive = this.hold = false;
    }
  }
  window.EnemyManager = EnemyManager;
})();
