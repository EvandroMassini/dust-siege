// ═══════════════════════════════════════════════════════════
// MAIN — renderer, iluminação, carregamento de assets, loop do jogo, HUD, ondas
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let renderer, scene, camera, clock, sun, hemi, ambient, post;
  let world, arena, player, weaponSys, enemies;
  let soldierTemplate = null,
    gearModel = null;
  const gunTemplates = {},
    propTemplates = {};
  let paused = false,
    running = false,
    score = 0,
    kills = 0,
    assetsLoaded = false,
    fxReady = false,
    shop = null,
    intermissionT = 0,
    skippable = false, // espera por objetivo pendente: Enter abre a loja
    burnAcc = 0,
    lowGfx = false,
    levelId = "deserto",
    daily = null, // desafio do dia em andamento
    objectives = null,
    streak = 0,
    streakT = 0,
    blastN = 0;
  let mouseSens = 1,
    diffName = "normal",
    texLoader;
  const ASSET_V = "6";
  const DIFF = {
    easy: { hp: 0.7, spd: 0.85, dmg: 0.55, acc: 0.6, react: 1.5, shooters: 1, ramp: 0.6, count: 0.8, cap: 4, gap: 32, heal: { delay: 4, rate: 6, cap: 0.6 } },
    normal: { hp: 1, spd: 1, dmg: 1, acc: 1, react: 1, shooters: 2, ramp: 1, count: 1, cap: 5, gap: 24, heal: { delay: 5, rate: 4, cap: 0.5 } },
    hard: { hp: 1.5, spd: 1.15, dmg: 1.3, acc: 1.2, react: 0.75, shooters: 3, ramp: 1.2, count: 1.35, cap: 8, gap: 14, heal: { delay: 8, rate: 3, cap: 0.35 } },
    god: {
      hp: 1,
      spd: 1.1,
      dmg: 1.2,
      acc: 1.1,
      react: 0.8,
      shooters: 3,
      invincible: true,
    },
  };

  const STREAK_T = 5; // segundos para emendar o próximo abate
  // fase e dificuldade valendo na partida: o desafio do dia ignora as escolhas do menu
  const runLevel = () => (daily ? daily.level : levelId);
  const runDiff = () => DIFF[daily ? "normal" : diffName];

  function init() {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    $("game-container").prepend(renderer.domElement);
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcfd8e0);
    scene.fog = new THREE.FogExp2(0xd9d2c3, 0.0062);
    camera = new THREE.PerspectiveCamera(
      60,
      innerWidth / innerHeight,
      0.05,
      700,
    );
    clock = new THREE.Clock();
    texLoader = new THREE.TextureLoader();

    hemi = new THREE.HemisphereLight(0xbcd8f5, 0xc9a77a, 0.75);
    scene.add(hemi);
    ambient = new THREE.AmbientLight(0xfff0dc, 0.12);
    scene.add(ambient);
    sun = new THREE.DirectionalLight(0xfff0d2, 2.1);
    sun.position.set(-34, 52, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -42;
    sc.right = 42;
    sc.top = 42;
    sc.bottom = -42;
    sc.near = 5;
    sc.far = 140;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    scene.add(sun);
    scene.add(sun.target);

    post = new window.Post(renderer);

    addEventListener("resize", () => {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
      post.resize();
    });
  }

  // luz, neblina, cores e som da fase escolhida
  function applyEnv(env) {
    renderer.toneMappingExposure = env.exposure;
    scene.background.setHex(env.bg);
    scene.fog.color.setHex(env.fog);
    scene.fog.density = env.density;
    hemi.color.setHex(env.hemi[0]);
    hemi.groundColor.setHex(env.hemi[1]);
    hemi.intensity = env.hemi[2];
    ambient.color.setHex(env.ambient[0]);
    ambient.intensity = env.ambient[1];
    sun.color.setHex(env.sun[0]);
    sun.intensity = env.sun[1];
    window.FX.tint = env.fx;
    window.GameAudio.setAmbience(env.sound);
  }

  // alta: brilho, sombra 2048 e resolução da tela; baixa: sem pós, sombra 1024 e resolução 1×
  function applyQuality() {
    renderer.setPixelRatio(lowGfx ? 1 : Math.min(devicePixelRatio, 2));
    const m = lowGfx ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== m) {
      sun.shadow.mapSize.set(m, m);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    post.setEnabled(!lowGfx);
  }

  // intensidade da trilha: sobe com inimigos à vista, dano recente e chefe
  function updateMusic() {
    const m = window.GameAudio.music;
    if (!m) return;
    let v = 0.2;
    if (enemies.waveActive) {
      const seen = enemies.enemies.filter((e) => !e.dead && e.canSee).length;
      v = 0.34 + (seen ? 0.2 : 0) + Math.min(0.28, seen * 0.06);
      if (player.hurtT < 4) v += 0.14;
      if (enemies.boss) v = Math.max(v, 0.92);
    }
    m.set(Math.min(1, v), !!enemies.boss);
  }

  // O GLB do soldado usa KHR_materials_pbrSpecularGlossiness (não suportado no r147): aplica a textura difusa manualmente
  async function fixSpecGloss(gltf) {
    const json = gltf.parser.json,
      mats = json.materials || [],
      maps = {};
    for (const md of mats) {
      const sg =
        md.extensions && md.extensions.KHR_materials_pbrSpecularGlossiness;
      if (sg && sg.diffuseTexture) {
        const tex = await gltf.parser.getDependency(
          "texture",
          sg.diffuseTexture.index,
        );
        tex.encoding = THREE.sRGBEncoding;
        maps[md.name] = tex;
      }
    }
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        const t = maps[m.name];
        if (t) {
          m.map = t;
          m.color.setHex(0xffffff);
          m.transparent = false;
          m.alphaTest = 0.4;
          m.depthWrite = true;
          m.roughness = 0.85;
          m.metalness = 0;
          m.needsUpdate = true;
        }
      });
    });
  }

  function loadAssets() {
    if (assetsLoaded) return Promise.resolve();
    return new Promise((resolve) => {
      const loader = new THREE.GLTFLoader();
      const jobs = [];
      jobs.push([
        "assets/soldiers/figure.glb",
        (g) => {
          soldierTemplate = g;
          return fixSpecGloss(g);
        },
      ]);
      jobs.push([
        "assets/soldiers/gear.glb",
        (g) => {
          gearModel = g;
        },
      ]);
      for (const w of window.WEAPONS) {
        const k = w.file.replace("weapon_", "").replace(".glb", "");
        jobs.push([
          `assets/guns/${w.file}`,
          (g) => {
            gunTemplates[k] = g;
          },
        ]);
      }
      for (const n of [
        "barrel",
        "sandbags",
        "generator",
        "rock",
        "lamp",
        "pipes",
        "fence",
        "sign",
      ])
        jobs.push([
          `assets/props/prop_${n}.glb`,
          (g) => {
            propTemplates["prop_" + n] = g;
          },
        ]);
      let done = 0;
      const fin = () => {
        done++;
        $("loading").textContent =
          `Carregando assets... ${done}/${jobs.length}`;
        if (done >= jobs.length) {
          assetsLoaded = true;
          if (gearModel && soldierTemplate) window.EnemyGear.load(gearModel, soldierTemplate);
          resolve();
        }
      };
      for (const [url, cb] of jobs)
        loader.load(
          `${url}?v=${ASSET_V}`,
          (g) => {
            Promise.resolve(cb(g))
              .catch((e) => console.warn(e))
              .then(fin);
          },
          undefined,
          () => {
            console.warn("falhou:", url);
            fin();
          },
        );
    });
  }

  // ───────── dano / efeitos no jogador ─────────
  function damagePlayer(dmg, from) {
    window.GameAudio.playHit();
    const fl = $("dmg-flash");
    if (fl) {
      fl.style.opacity = "1";
      setTimeout(() => {
        fl.style.opacity = "0";
      }, 180);
    }
    if (from) {
      const dx = from.x - player.position.x,
        dz = from.z - player.position.z,
        L = Math.hypot(dx, dz) || 1;
      const fx = -Math.sin(player.yaw),
        fz = -Math.cos(player.yaw),
        rx = Math.cos(player.yaw),
        rz = -Math.sin(player.yaw);
      const a = Math.atan2((dx * rx + dz * rz) / L, (dx * fx + dz * fz) / L);
      const el = $("dmg-dir");
      if (el) {
        el.style.transform = `translate(-50%,-50%) rotate(${a}rad)`;
        el.style.opacity = "1";
        clearTimeout(el._t);
        el._t = setTimeout(() => {
          el.style.opacity = "0";
        }, 700);
      }
    }
    player.kick += 0.02;
    if (runDiff().invincible) return;
    window.Progress.run.hurt = true;
    player.takeDamage(dmg);
  }

  function showBanner(text, ms) {
    const b = $("banner");
    if (!b) return;
    b.textContent = text;
    b.style.opacity = "1";
    clearTimeout(b._t);
    b._t = setTimeout(() => {
      b.style.opacity = "0";
    }, ms || 2800);
  }
  window.__addKillFeed = (msg) => {
    const d = document.createElement("div");
    d.textContent = msg;
    $("kill-feed").prepend(d);
    setTimeout(() => {
      d.style.opacity = "0";
    }, 3000);
    setTimeout(() => d.remove(), 3500);
  };

  // número de dano flutuante; soma os acertos quase simultâneos (escopeta)
  const _proj = new THREE.Vector3();
  function showDamage(e, amt, info) {
    const now = performance.now();
    let n = e._dmgNum;
    if (!n || now - n.t > 90 || !n.el.isConnected) {
      _proj.copy(e.mesh.position);
      _proj.y += 2.05 * e.size;
      _proj.project(camera);
      if (_proj.z > 1) return;
      const el = document.createElement("div");
      el.className = "dmg-num";
      el.style.left =
        (_proj.x * 0.5 + 0.5) * 100 + (Math.random() - 0.5) * 3 + "%";
      el.style.top = (-_proj.y * 0.5 + 0.5) * 100 + "%";
      $("hud").appendChild(el);
      setTimeout(() => el.remove(), 700);
      n = e._dmgNum = { el, sum: 0, t: now };
    }
    n.sum += amt;
    n.el.textContent = Math.round(n.sum);
    if (info && info.head) n.el.classList.add("head");
  }
  function showKillMarker() {
    const k = $("kill-marker");
    k.classList.remove("show");
    void k.offsetWidth; // reinicia a animação CSS
    k.classList.add("show");
  }

  // ───────── intervalo entre ondas ─────────
  function openIntermission() {
    weaponSys.releaseInput();
    window.__menuOpen = true;
    paused = true;
    if (document.pointerLockElement) document.exitPointerLock();
    shop.open(enemies.waveNumber);
  }
  function closeIntermission() {
    window.__menuOpen = false;
    weaponSys.addGrenades(1 + player.mods.nadePerWave);
    objectives.stop();
    enemies.hold = false;
    weaponSys.update(0); // posiciona a arma recém-comprada antes do próximo quadro
    updateHUD();
    // continua pausado até o navegador devolver a captura do mouse
    $("pause-ind").style.display = "block";
    const r = $("game-container").requestPointerLock();
    if (r && r.catch) r.catch(() => {}); // recusado: o aviso de pausa pede um clique
  }

  // ───────── sequência de abates ─────────
  const streakMult = () => Math.min(3, 1 + Math.max(0, streak - 1) * 0.25);
  function addStreak() {
    streak = streakT > 0 ? streak + 1 : 1;
    streakT = STREAK_T;
    const el = $("combo");
    if (streak < 2) return;
    el.firstChild.textContent = `×${streakMult().toFixed(2).replace(".", ",")}`;
    el.children[1].textContent = `${streak} abates seguidos`;
    el.classList.remove("pop");
    void el.offsetWidth; // reinicia a animação CSS
    el.classList.add("pop");
  }
  function updateStreak(dt) {
    streakT = Math.max(0, streakT - dt);
    const el = $("combo");
    el.style.display = streakT > 0 && streak > 1 ? "block" : "none";
    el.children[2].firstChild.style.width = (streakT / STREAK_T) * 100 + "%";
  }

  function startGame() {
    applyQuality();
    daily = daily && window.Progress.today();
    streak = streakT = 0;
    intermissionT = 0;
    window.__menuOpen = false;
    if (shop) shop.hide();
    score = 0;
    kills = 0;
    paused = false;
    {
      const pe = $("pause-ind");
      if (pe) pe.style.display = "none";
    }
    $("score").textContent = "Score: 0";
    $("kill-feed").innerHTML = "";
    $("wave-info").textContent = "";
    $("game-over").style.display = "none";
    $("start-screen").style.display = "none";
    const sb = $("start-bg");
    if (sb) sb.style.display = "none";

    if (player) player.dispose();
    if (weaponSys) weaponSys.dispose();
    if (enemies) enemies.clear();
    if (objectives) objectives.dispose();
    if (arena) arena.dispose();
    for (const c of [...camera.children]) camera.remove(c);

    world = new window.World();
    const level = window.LEVELS[runLevel()];
    applyEnv(level.env);
    arena = new level.Arena(scene, world, texLoader, propTemplates, renderer);
    player = new window.Player(camera, scene, world, () => mouseSens);
    const sp = arena.playerSpawn;
    player.setPosition(sp.x, world.surfaceAt(sp.x, sp.z), sp.z);
    player.yaw = sp.yaw;
    weaponSys = new window.WeaponSystem(
      camera,
      scene,
      gunTemplates,
      player,
      world,
    );
    shop = new window.Shop(player, weaponSys, closeIntermission);
    player.onSecondWind = () => showBanner("SEGUNDO FÔLEGO!", 1800);
    enemies = new window.EnemyManager(
      scene,
      soldierTemplate,
      gunTemplates,
      world,
      arena,
      (dmg, from) => damagePlayer(dmg, from),
    );
    const diff = { ...runDiff() };
    if (diff.heal) player.heal = diff.heal;
    enemies.setDifficulty(diff);
    enemies.special = level.special;
    enemies.bossKind = level.boss;
    window.Progress.begin(runLevel(), daily ? "daily" : diffName);
    const kit = { player, weapons: weaponSys, shop, enemies, diff };
    if (daily) daily.rules.forEach((r) => r.apply(kit));
    else window.Progress.loadout.apply(kit);
    objectives = new window.Objectives({
      scene, camera, world, arena, player, weapons: weaponSys, enemies,
      power: level.power,
      onDone: objectiveDone,
      onFail: (text) => showBanner(text, 1800),
    });
    weaponSys.enemies = enemies;
    weaponSys.arena = arena;
    weaponSys.onNoise = player.onNoise = (pos, r) => enemies.noise(pos, r);

    const FX = window.FX;
    if (!fxReady) {
      FX.init(scene, camera, world);
      fxReady = true;
    } else {
      FX.world = world;
      FX.clear();
    }
    arena.fires.forEach((f) => FX.addFire(f, f.size || 0.62, Infinity, 12));
    window.GameAudio.setFires(arena.fires);
    FX.onGrenade = (pos) => enemies.grenadeNear(pos);
    burnAcc = 0;
    FX.rocketCheck = (pos, owner) => {
      if (owner === "player") return enemies.rocketHit(pos);
      const p = player.position;
      return (
        Math.hypot(p.x - pos.x, p.z - pos.z) < 0.6 &&
        pos.y > p.y - 0.2 &&
        pos.y < p.y + 2.0
      );
    };
    FX.onExplosion = (pt, radius, owner, dmg) => {
      if (owner !== "enemy") enemies.explosionDamage(pt, radius, dmg, owner, ++blastN);
      arena.blastBarrels(pt, radius);
      const d = Math.hypot(
        player.position.x - pt.x,
        player.position.y + 1 - pt.y,
        player.position.z - pt.z,
      );
      if (d < radius)
        damagePlayer(
          Math.round(
            (dmg || 60) *
              (1 - d / radius) *
              (owner === "player" ? 0.35 : owner === "barrel" || owner === "foe" ? 0.5 : 1) *
              (DIFF[diffName].dmg > 1 ? 1.0 : 0.8),
          ),
          pt,
        );
      enemies.noise(pt, 85);
    };
    FX.onPickup = (type) => {
      if (type === "health") {
        if (player.health >= player.maxHealth) return false;
        player.health = Math.min(player.maxHealth, player.health + 35);
        window.GameAudio.pickup();
        window.__addKillFeed("+35 vida");
        return true;
      }
      if (weaponSys.addAmmo(0.3) || weaponSys.addGrenades(1)) {
        window.GameAudio.pickup();
        window.__addKillFeed("+ munição");
        return true;
      }
      return false;
    };
    enemies.onKill = (e, pts, info) => {
      const head = info.head;
      addStreak();
      const mult = streakMult();
      pts = Math.round(pts * mult);
      score += pts;
      kills++;
      window.Progress.kill(e, info, streak);
      const cash = shop.reward(e.type, head, Math.min(2, mult));
      if (player.mods.lifesteal > 0 && player.health > 0)
        player.health = Math.min(
          player.maxHealth,
          player.health + player.mods.lifesteal,
        );
      showKillMarker();
      window.GameAudio.kill(head);
      $("score").textContent = `Score: ${score}`;
      window.__addKillFeed(
        `${head ? "HEADSHOT! " : ""}Inimigo eliminado +${pts} | +$${cash}`,
      );
    };
    enemies.onDamage = showDamage;
    enemies.onBoss = () => showBanner(`${enemies.boss.name} EM FÚRIA!`, 2200);
    enemies.onWaveClear = (n) => {
      const bonus = shop.waveBonus(n);
      window.Progress.waveCleared(n);
      objectives.update(0); // o alvo marcado pode ter sido o último da onda
      if (!objectives.lingering) objectives.stop();
      const more = objectives.lingering;
      showBanner(`ONDA ${n} LIMPA  +$${bonus}` + (more ? " — conclua o objetivo" : ""), more ? 3500 : 2200);
      skippable = more;
      intermissionT = more ? 14 : 2.5; // tempo para recolher os itens ou terminar o objetivo
    };
    enemies.onWave = (n, count, info) => {
      arena.resetBarrels([
        player.position,
        ...enemies.enemies.map((e) => e.mesh.position),
      ]);
      showBanner(
        info.boss
          ? `ONDA ${n} — CHEFE: ${enemies.boss.name}`
          : `ONDA ${n} — ${count} inimigos${info.fresh ? ` • novo: ${window.Foes.NAMES[info.fresh]}` : ""}`,
        3200,
      );
      if (n > 1 && player.health > 0)
        player.health = Math.min(player.maxHealth, player.health + 25);
      if (n > 1 && !info.boss) objectives.start();
    };
    // Onda 1 não é spawnada aqui: o timer de respawn do EnemyManager
    // (respawnDelay = 4 s) dispara a primeira onda, dando grace ao jogador.
    running = true;
    window.__gameRunning = true;
    clock.start();
    if (!window.__loopOn) {
      window.__loopOn = true;
      animate();
    }
  }

  function objectiveDone(kind) {
    const cash = shop.objective(enemies.waveNumber);
    window.Progress.objective();
    score += 250;
    if (kind === "supply") {
      weaponSys.addAmmo(1);
      weaponSys.addGrenades(1);
      player.health = Math.min(player.maxHealth, player.health + 50);
    }
    window.GameAudio.pickup();
    showBanner(`OBJETIVO CONCLUÍDO  +$${cash}`, 2400);
    if (!enemies.waveActive) intermissionT = Math.min(intermissionT, 2.5);
  }
  window.Progress.onAchievement = (a) => {
    const el = $("achievement");
    el.children[1].textContent = a.name;
    el.children[2].textContent = `${a.desc}  •  +${a.xp} XP`;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 4500);
  };

  function updateHUD() {
    const hp = Math.max(0, player.health);
    $("health-bar").style.width = (hp / player.maxHealth) * 100 + "%";
    $("health-text").textContent = `HP: ${Math.ceil(hp)}`;
    const s = weaponSys.slot;
    $("ammo").textContent = s.reloading
      ? "RECARREGANDO..."
      : `${s.ammo} / ${s.reserve === Infinity ? "∞" : s.reserve}`;
    $("armor-bar").style.width = (player.armor / player.maxArmor) * 100 + "%";
    $("money").textContent = `$ ${shop.money}`;
    $("grenades").textContent = `Granadas [G]: ${weaponSys.grenades}`;
    const boss = enemies.boss;
    $("boss").style.display = boss ? "block" : "none";
    if (boss) $("boss-name").textContent = boss.name;
    if (boss) $("boss-bar").style.width = (boss.hp / boss.maxHp) * 100 + "%";
    const n = enemies.waveNumber;
    $("wave-info").textContent = !n
      ? ""
      : enemies.waveActive
        ? `ONDA ${n} • restam ${enemies.alive}`
        : skippable && intermissionT > 0
          ? `Loja em ${Math.ceil(intermissionT)} s • Enter abre agora`
          : `ONDA ${n}`;
    $("score").textContent = `Score: ${score}`;
  }

  function animate() {
    requestAnimationFrame(animate);
    if (!running) return;
    if (paused) {
      clock.getDelta();
      if (window.__menuOpen) updateHUD();
      post.render(scene, camera, 0);
      return;
    }
    const dt = Math.min(clock.getDelta(), 0.05);
    player.update(dt);
    weaponSys.update(dt);
    enemies.update(dt, player);
    arena.update(dt);
    objectives.update(dt);
    updateStreak(dt);
    $("vignette").classList.toggle("frozen", player.slowT > 0);
    burnAcc += window.FX.burnAt(player.position) * dt;
    if (burnAcc > 6) {
      damagePlayer(Math.round(burnAcc), null);
      burnAcc = 0;
    }
    updateMusic();
    window.FX.update(dt, {
      x: player.position.x,
      y: player.position.y,
      z: player.position.z,
    });
    window.GameAudio.setListener(camera);
    // sombra segue o jogador (mantém resolução alta perto)
    sun.target.position.set(player.position.x, 0, player.position.z);
    sun.target.updateMatrixWorld();
    const so = window.LEVELS[runLevel()].env.sun[2];
    sun.position.set(player.position.x + so[0], so[1], player.position.z + so[2]);
    updateHUD();
    if (intermissionT > 0 && player.health > 0) {
      intermissionT -= dt;
      if (intermissionT <= 0) openIntermission();
    }
    if (player.health <= 0 && !runDiff().invincible) {
      running = false;
      window.__gameRunning = false;
      const end = window.Progress.finish(score, enemies.waveNumber, daily);
      const rec = daily ? window.Progress.run.record : saveBest();
      showGains(end);
      $("final-score").textContent =
        `Score final: ${score} — Onda ${enemies.waveNumber} — ${kills} abates` +
        (rec ? " — NOVO RECORDE!" : "");
      $("game-over").style.display = "block";
      document.exitPointerLock && document.exitPointerLock();
      const sa = $("scope");
      if (sa) sa.style.display = "none";
      window.GameAudio.hush();
      if (window.GameAudio.music) window.GameAudio.music.set(0.08, false);
    }
    const hp = player.health / player.maxHealth;
    post.render(scene, camera, Math.max(0, Math.min(1, (0.35 - hp) / 0.35)));
  }

  function showGains(end) {
    const L = window.Progress.level;
    $("xp-gain").textContent = `+${end.xp} XP  •  Nível ${end.to}` + (end.to > end.from ? "  —  SUBIU DE NÍVEL!" : "");
    $("xp-over").style.width = (L.have / L.need) * 100 + "%";
    const news = [...window.Progress.LOADOUTS, ...window.Progress.SKINS].filter((u) => u.lv > end.from && u.lv <= end.to).map((u) => `Liberado: ${u.name}`);
    $("xp-news").textContent = [...end.won.map((a) => `Conquista: ${a.name}`), ...news].join("   •   ");
  }

  // pausa automática quando o mouse é liberado (Esc / Alt+Tab)
  document.addEventListener("pointerlockchange", () => {
    const locked = !!document.pointerLockElement,
      pe = $("pause-ind"),
      mu = window.GameAudio.music;
    if (mu && running) mu.muffle(!locked);
    if (!locked) window.GameAudio.hush();
    if (locked) {
      paused = false;
      if (pe) pe.style.display = "none";
    } else if (running && player && player.health > 0) {
      paused = true;
      if (pe && !window.__menuOpen) pe.style.display = "block";
    }
  });

  // ───────── recorde / descrição de dificuldade ─────────
  const DESC = {
    easy: "Esquadrões pequenos, fracos e imprecisos; a vida se recupera até 60%.",
    normal:
      "Experiência padrão: um esquadrão por vez, apertando a cada onda; a vida se recupera até 50%.",
    hard: "Inimigos resistentes, rápidos e precisos; esquadrões maiores que atacam juntos e pouca recuperação de vida.",
    god: "Você não morre. Ideal para explorar o mapa e testar as armas.",
  };
  function bestKey() {
    // o deserto mantém a chave antiga para não perder os recordes já salvos
    return "fps_best_" + (levelId === "deserto" ? "" : levelId + "_") + diffName;
  }
  function readBest() {
    try {
      return JSON.parse(localStorage.getItem(bestKey()) || "null");
    } catch (e) {
      return null;
    }
  }
  function saveBest() {
    if (DIFF[diffName].invincible) return false;
    const b = readBest();
    if (b && b.score >= score) return false;
    try {
      localStorage.setItem(
        bestKey(),
        JSON.stringify({ score, wave: enemies.waveNumber, kills }),
      );
    } catch (e) {}
    return true;
  }
  function refreshStartInfo() {
    const d = $("diff-desc");
    if (d) d.textContent = DESC[diffName] || "";
    const el = $("best");
    if (!el) return;
    const b = readBest();
    el.textContent = DIFF[diffName].invincible
      ? ""
      : b
        ? `Recorde (${diffName.toUpperCase()}): ${b.score} pts — Onda ${b.wave} — ${b.kills} abates`
        : "Sem recorde ainda nesta fase e dificuldade";
    const lv = window.LEVELS[levelId];
    $("level-desc").textContent = `${lv.sub}  •  Especial: ${window.Foes.NAMES[lv.special]}  •  Chefe: ${window.Foes.BOSSES[lv.boss].name}`;
    const L = window.Progress.level, T = window.Progress.today(), D = window.Progress.data.daily;
    $("lvl").textContent = `Nível ${L.lv}`;
    $("xp-bar").style.width = (L.have / L.need) * 100 + "%";
    $("daily-btn").children[1].textContent = `${window.LEVELS[T.level].name}  •  ${T.rules.map((r) => `${r.name} (${r.desc})`).join("  +  ")}`;
    $("daily-btn").children[2].textContent = D && D.date === T.date ? `Seu melhor hoje: ${D.score} pts, onda ${D.wave}` : "Ainda não jogado hoje";
  }

  // ───────── UI de início ─────────
  const LS_D = "fps_diff",
    LS_S = "fps_sens";
  const ls = {
    get(k, d) {
      try {
        return localStorage.getItem(k) || d;
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch (e) {}
    },
  };
  const LS_F = "fps_level";
  levelId = ls.get(LS_F, "deserto");
  if (!Object.hasOwn(window.LEVELS, levelId)) levelId = "deserto";
  const cards = $("levels");
  for (const [id, lv] of Object.entries(window.LEVELS)) {
    const b = document.createElement("button");
    b.className = "level-btn lv-" + id;
    b.dataset.level = id;
    b.textContent = lv.name;
    b.classList.toggle("active", id === levelId);
    b.addEventListener("click", () => {
      daily = null;
      levelId = id;
      ls.set(LS_F, id);
      cards.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      refreshStartInfo();
    });
    cards.appendChild(b);
  }
  diffName = ls.get(LS_D, "normal");
  if (!DIFF[diffName]) diffName = "normal";
  document.querySelectorAll(".diff-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.diff === diffName);
    b.addEventListener("click", () => {
      document
        .querySelectorAll(".diff-btn")
        .forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      diffName = b.dataset.diff;
      ls.set(LS_D, diffName);
      refreshStartInfo();
    });
  });
  refreshStartInfo();
  const slider = $("sens-slider"),
    sval = $("sens-val");
  if (slider) {
    const v = parseInt(ls.get(LS_S, "100"), 10);
    slider.value = v >= 20 && v <= 300 ? v : 100;
    sval.textContent = slider.value + "%";
    slider.addEventListener("input", () => {
      sval.textContent = slider.value + "%";
      ls.set(LS_S, slider.value);
    });
  }
  // ───────── gráficos, música e vozes ─────────
  const LS_G = "fps_gfx",
    LS_M = "fps_music",
    LS_V = "fps_voices";
  const mus = $("music-slider"),
    gfx = $("gfx-btn"),
    voc = $("voice-btn");
  function refreshOptions() {
    gfx.textContent = lowGfx ? "Gráficos: BAIXO" : "Gráficos: ALTO";
    voc.textContent = window.GameAudio.voices ? "Vozes: SIM" : "Vozes: NÃO";
  }
  lowGfx = ls.get(LS_G, "high") === "low";
  window.GameAudio.voices = ls.get(LS_V, "1") === "1";
  mus.value = Math.max(0, Math.min(100, parseInt(ls.get(LS_M, "50"), 10) || 0));
  window.GameAudio.setMusicVolume(mus.value / 100);
  mus.addEventListener("input", () => {
    window.GameAudio.setMusicVolume(mus.value / 100);
    ls.set(LS_M, mus.value);
  });
  gfx.addEventListener("click", () => {
    lowGfx = !lowGfx;
    ls.set(LS_G, lowGfx ? "low" : "high");
    refreshOptions();
  });
  voc.addEventListener("click", () => {
    window.GameAudio.voices = !window.GameAudio.voices;
    ls.set(LS_V, window.GameAudio.voices ? "1" : "0");
    refreshOptions();
  });
  refreshOptions();
  document.addEventListener("keydown", (e) => {
    if (e.code !== "Enter" || e.repeat || !running || paused || !skippable || intermissionT <= 0) return;
    intermissionT = Math.min(intermissionT, 0.01);
  });
  let musicMuted = false;
  document.addEventListener("keydown", (e) => {
    if (e.code !== "KeyM" || e.repeat || !running) return;
    musicMuted = !musicMuted;
    window.GameAudio.setMusicVolume(musicMuted ? 0 : mus.value / 100);
    window.__addKillFeed(musicMuted ? "Música desligada" : "Música ligada");
  });

  function begin() {
    mouseSens = slider ? parseInt(slider.value, 10) / 100 : 1;
    const ad = document.querySelector(".diff-btn.active");
    if (ad) diffName = ad.dataset.diff;
    window.GameAudio.unlock();
    $("loading").style.display = "block";
    loadAssets().then(() => {
      $("loading").style.display = "none";
      startGame();
      $("game-container").requestPointerLock();
    });
  }
  $("start-btn").addEventListener("click", () => {
    daily = null;
    begin();
  });
  $("daily-btn").addEventListener("click", () => {
    daily = window.Progress.today();
    begin();
  });
  $("profile-btn").addEventListener("click", () => window.Progress.openPanel(refreshStartInfo));
  for (const b of document.querySelectorAll("[data-help]"))
    b.addEventListener("click", () => {
      $("help").style.display = b.dataset.help === "open" ? "flex" : "none";
    });
  // volta à tela inicial para trocar de fase, dificuldade ou opções
  $("menu-btn").addEventListener("click", () => {
    $("game-over").style.display = "none";
    $("start-screen").style.display = "block";
    $("start-bg").style.display = "block";
    refreshStartInfo();
  });
  $("restart-btn").addEventListener("click", () => {
    window.GameAudio.unlock();
    startGame();
    $("game-container").requestPointerLock();
  });

  init();
  // a placa de vídeo pode descartar o contexto (driver, falta de memória): avisa em vez de congelar
  renderer.domElement.addEventListener("webglcontextlost", (ev) => {
    ev.preventDefault();
    showBanner("A placa de vídeo reiniciou — recarregue a página (F5)", 60000);
  });
  window.__game = {
    get objectives() {
      return objectives;
    },
    startDaily: () => {
      daily = window.Progress.today();
      return loadAssets().then(startGame);
    },
    get shop() {
      return shop;
    },
    get world() {
      return world;
    },
    get player() {
      return player;
    },
    get enemies() {
      return enemies;
    },
    get arena() {
      return arena;
    },
    get weapons() {
      return weaponSys;
    },
    scene: () => scene,
    camera: () => camera,
    renderer: () => renderer,
    begin,
    loadAssets,
    start: () => {
      mouseSens = 1;
      return loadAssets().then(startGame);
    },
  };
})();
