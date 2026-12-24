// ═══════════════════════════════════════════════════════════
// ARMAS — hitscan com cone de dispersão, recuo na câmera, mira (botão direito / scope do sniper),
// munição de reserva, animações de view-model (sway, bob, recarga, troca), foguetes do lançador
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const WEAPONS = [
    {
      name: "PISTOL",
      price: 0,
      key: "1",
      file: "weapon_pistol.glb",
      mag: 12,
      reserve: Infinity, // arma reserva: garante que o jogador nunca fique sem munição
      rate: 5.5,
      spread: 0.01,
      dmg: 36,
      recoil: 0.014,
      auto: false,
      zoom: 0.85,
      reload: 1.3,
    },
    {
      name: "SMG",
      price: 400,
      key: "2",
      file: "weapon_smg.glb",
      mag: 30,
      reserve: 180,
      rate: 13,
      spread: 0.018,
      dmg: 19,
      recoil: 0.007,
      auto: true,
      zoom: 0.85,
      reload: 1.5,
    },
    {
      name: "RIFLE",
      price: 1200,
      key: "3",
      file: "weapon_rifle.glb",
      mag: 30,
      reserve: 120,
      rate: 9,
      spread: 0.007,
      dmg: 30,
      recoil: 0.011,
      auto: true,
      zoom: 0.78,
      reload: 1.9,
    },
    {
      name: "SHOTGUN",
      price: 700,
      key: "4",
      file: "weapon_shotgun.glb",
      mag: 6,
      reserve: 36,
      rate: 1.3,
      spread: 0.05,
      dmg: 15,
      recoil: 0.06,
      auto: false,
      zoom: 0.9,
      reload: 2.4,
      pellets: 9,
    },
    {
      name: "SNIPER",
      price: 1600,
      key: "5",
      file: "weapon_sniper.glb",
      mag: 5,
      reserve: 25,
      rate: 0.9,
      spread: 0.05,
      dmg: 130,
      recoil: 0.05,
      auto: false,
      zoom: 0.2,
      reload: 2.8,
      scope: true,
    },
    {
      name: "LAUNCHER",
      price: 2500,
      key: "6",
      file: "weapon_launcher.glb",
      mag: 2,
      reserve: 8,
      rate: 0.9,
      spread: 0.004,
      dmg: 150,
      recoil: 0.045,
      auto: false,
      zoom: 0.9,
      reload: 3.0,
      rocket: true,
    },
  ];
  const HEAD_MULT = 2.5;
  const UPGRADE_STEP = 0.2; // +20% de dano por nível
  const NADE = { dmg: 170, radius: 6.5, max: 4, start: 2, cd: 0.8 };

  class WeaponSystem {
    constructor(camera, scene, gunTemplates, player, world) {
      this.camera = camera;
      this.scene = scene;
      this.player = player;
      this.world = world;
      this.enemies = null;
      this.arena = null;
      this.templates = gunTemplates || {};
      this.cur = 0;
      this.last = 0;
      this.grenades = NADE.start;
      this.maxGrenades = NADE.max;
      this.nadeCd = 0;
      this.slots = WEAPONS.map((c) => ({
        cfg: c,
        owned: c.price === 0,
        level: 0,
        ammo: c.mag,
        reserve: c.reserve,
        reloading: false,
        rt: 0,
        cd: 0,
        heat: 0,
        view: null,
        vm: null, // ViewModel (peças, braços e animação)
        shotT: 99,
        ejectT: 0,
        muzzle: new THREE.Vector3(0, 0, -0.5),
      }));
      this.shooting = false;
      this.fireQueued = false;
      this.ads = false;
      this.switchT = 0;
      this.adsK = 0;
      this.kickZ = 0;
      this.rkick = 0;
      this.sway = { x: 0, y: 0 };
      this.lastYaw = 0;
      this.lastPitch = 0;
      this.muzzleLight = new THREE.PointLight(0xffaa44, 0, 7, 2);
      this.muzzleLight.position.set(0.3, -0.2, -0.9);
      camera.add(this.muzzleLight);
      scene.add(camera);
      for (let i = 0; i < WEAPONS.length; i++) this._build(i);

      this._md = (e) => {
        if (!document.pointerLockElement) return;
        if (e.button === 0) {
          this.shooting = true;
          this.fireQueued = true;
        } else if (e.button === 2) this._setAds(true);
      };
      this._mu = (e) => {
        if (e.button === 0) this.shooting = false;
        else if (e.button === 2) this._setAds(false);
      };
      this._cm = (e) => e.preventDefault();
      this._kd = (e) => {
        if (window.__menuOpen) return;
        if (e.code === "KeyG" && !e.repeat) this.throwGrenade();
        if (e.code === "KeyR") this.reload();
        const n = parseInt(e.key);
        if (n >= 1 && n <= 6) this.switchTo(n - 1);
        if (e.code === "KeyQ") this.switchTo(this.last);
      };
      this._wh = (e) => {
        if (!document.pointerLockElement) return;
        const n = this.slots.length,
          step = e.deltaY > 0 ? 1 : n - 1;
        let i = (this.cur + step) % n;
        while (!this.slots[i].owned) i = (i + step) % n;
        this.switchTo(i);
      };
      document.addEventListener("mousedown", this._md);
      document.addEventListener("mouseup", this._mu);
      document.addEventListener("contextmenu", this._cm);
      document.addEventListener("keydown", this._kd);
      document.addEventListener("wheel", this._wh, { passive: true });
      this._bar();
      this._show();
    }

    get slot() {
      return this.slots[this.cur];
    }
    get ammo() {
      return this.slot.ammo;
    }
    get reserve() {
      return this.slot.reserve;
    }

    _build(i) {
      const s = this.slots[i],
        key = WEAPONS[i].file.replace("weapon_", "").replace(".glb", ""),
        t = this.templates[key];
      if (t && t.scene) {
        s.vm = new window.ViewModel(key, t.scene);
        s.vm.paint(window.Progress.skin);
        s.view = s.vm.pivot;
        s.muzzle.copy(s.vm.muzzle);
      } else {
        s.view = new THREE.Group();
        s.view.add(
          new THREE.Mesh(
            new THREE.BoxGeometry(0.06, 0.1, 0.45),
            new THREE.MeshStandardMaterial({ color: 0x333344 }),
          ),
        );
      }
      s.view.userData.isViewModel = true;
      s.view.visible = false;
      this.camera.add(s.view);
    }
    _show() {
      this.slots.forEach((s, i) => {
        s.view.visible = i === this.cur;
      });
    }

    _bar() {
      const bar = document.getElementById("weapon-bar");
      if (!bar) return;
      bar.innerHTML = "";
      WEAPONS.forEach((w, i) => {
        const el = document.createElement("div");
        el.className =
          "wpn-slot" +
          (i === this.cur ? " active" : "") +
          (this.slots[i].owned ? "" : " locked");
        el.innerHTML = `<span class="key">${w.key}</span><span class="name">${w.name}</span>`;
        el.addEventListener("click", () => this.switchTo(i));
        bar.appendChild(el);
      });
      const wn = document.getElementById("weapon-name");
      if (wn) wn.textContent = WEAPONS[this.cur].name;
    }

    _setAds(on) {
      this.ads = on;
      this.player.zoomTarget = on ? this.slot.cfg.zoom : 1;
    }

    switchTo(i) {
      if (i === this.cur || !this.slots[i] || !this.slots[i].owned) return;
      this.last = this.cur;
      this.slot.reloading = false;
      this.slot.ejectT = 0;
      this.cur = i;
      this.switchT = 0.28;
      this._show();
      this._setAds(this.ads);
      document
        .querySelectorAll(".wpn-slot")
        .forEach((el, k) => el.classList.toggle("active", k === i));
      const wn = document.getElementById("weapon-name");
      if (wn) wn.textContent = WEAPONS[i].name;
      window.GameAudio && window.GameAudio.switchWeapon();
    }

    magOf(s) {
      return Math.round(s.cfg.mag * this.player.mods.mag);
    }
    damageOf(s) {
      return s.cfg.dmg * this.player.mods.dmg * (1 + UPGRADE_STEP * s.level);
    }
    unlock(i) {
      const s = this.slots[i];
      s.owned = true;
      s.ammo = this.magOf(s);
      this.switchTo(i);
      this._bar();
    }
    // solta gatilho e mira (ao abrir a loja)
    releaseInput() {
      this.shooting = this.fireQueued = false;
      this._setAds(false);
    }
    addGrenades(n) {
      const before = this.grenades;
      this.grenades = Math.min(this.maxGrenades, before + n);
      return this.grenades > before;
    }
    throwGrenade() {
      if (!document.pointerLockElement || this.grenades <= 0 || this.nadeCd > 0)
        return;
      this.grenades--;
      this.nadeCd = NADE.cd;
      const p = this.player,
        dir = new THREE.Vector3(0, 0, -1).applyQuaternion(
          this.camera.quaternion,
        ),
        from = this.camera.position.clone();
      const wall = this.world.raycast(
        from.x,
        from.y,
        from.z,
        dir.x,
        dir.y,
        dir.z,
        0.6,
      );
      if (!wall) from.addScaledVector(dir, 0.4);
      const v = dir.multiplyScalar(17);
      v.x += p.vel.x * 0.6;
      v.z += p.vel.z * 0.6;
      v.y += 3.2;
      window.FX.grenade(
        from,
        v,
        "player",
        NADE.dmg * p.mods.nade,
        NADE.radius * Math.sqrt(p.mods.nade),
      );
      this.switchT = Math.max(this.switchT, 0.28);
      window.GameAudio.grenadeThrow();
    }

    reload() {
      const s = this.slot;
      if (s.reloading || s.ammo >= this.magOf(s) || s.reserve <= 0) return;
      s.reloading = true;
      s.rt = s.cfg.reload * this.player.mods.reload;
      this._setAds(false);
      window.GameAudio && window.GameAudio.reload(this.cur, s.rt);
    }

    // frac: fração da reserva máxima reposta em cada arma liberada
    addAmmo(frac) {
      let any = false;
      this.slots.forEach((s) => {
        const max = s.cfg.reserve;
        if (s.owned && s.reserve < max) {
          s.reserve = Math.min(max, s.reserve + Math.ceil(max * frac));
          any = true;
        }
      });
      return any;
    }

    _viewPoint(p) {
      const v = this.slot.view;
      v.updateWorldMatrix(true, false);
      return v.localToWorld(p.clone());
    }
    _eject() {
      const s = this.slot;
      if (!s.vm || !s.vm.port) return;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(
        this.camera.quaternion,
      );
      const v = right.multiplyScalar(1.6 + Math.random() * 0.8);
      v.y += 1.6 + Math.random() * 0.7;
      v.x += this.player.vel.x;
      v.z += this.player.vel.z;
      window.FX.casing(
        this._viewPoint(s.vm.port),
        v,
        s.vm.rig.casing || 0xd0a040,
        s.cfg.pellets ? 1.7 : s.cfg.scope ? 1.5 : 1,
      );
    }

    fire() {
      const s = this.slot,
        c = s.cfg,
        p = this.player;
      const origin = this.camera.position.clone();
      const scoped = c.scope && this.ads && p.zoom < 0.4;
      let spread = c.spread;
      if (c.scope) spread = scoped ? 0.0015 : 0.06;
      if (this.ads && !c.scope) spread *= 0.55;
      spread *=
        1 + Math.min(1.6, p.speed2D / 5) + (p.onGround ? 0 : 2.5) + s.heat;
      if (p.crouching) spread *= 0.65;
      spread *= p.mods.spread;
      const dmg = this.damageOf(s);
      const mz = this._viewPoint(s.muzzle);
      const n = c.pellets || 1;
      const quat = this.camera.quaternion;
      let hitEnemy = false,
        hitHead = false;
      for (let i = 0; i < n; i++) {
        const r = spread * Math.sqrt(Math.random()),
          th = Math.random() * 6.2832;
        const dir = new THREE.Vector3(r * Math.cos(th), r * Math.sin(th), -1)
          .normalize()
          .applyQuaternion(quat);
        if (c.rocket) {
          window.FX.rocket(mz.clone(), dir, "player", 30, dmg, 6);
          continue;
        }
        const maxT = 160;
        const wh = this.world.raycast(
          origin.x,
          origin.y,
          origin.z,
          dir.x,
          dir.y,
          dir.z,
          maxT,
        );
        const eh = this.enemies
          ? this.enemies.hitscan(origin, dir, wh ? wh.t : maxT)
          : null;
        let end,
          normal = null,
          kind = "world";
        if (eh) {
          end = origin.clone().addScaledVector(dir, eh.t);
          kind = eh.enemy.cfg && eh.enemy.cfg.robot ? "metal" : "flesh";
          normal = { x: -dir.x, y: 0.3, z: -dir.z };
          eh.enemy.takeDamage(dmg * (eh.head ? HEAD_MULT + p.mods.head : p.mods.body), {
            head: eh.head,
            from: origin,
            point: end,
          });
          hitEnemy = true;
          hitHead = hitHead || eh.head;
          window.FX.impact(end, normal, kind);
        } else if (wh) {
          end = origin.clone().addScaledVector(dir, wh.t);
          normal = { x: wh.nx, y: wh.ny, z: wh.nz };
          window.FX.impact(end, normal, "world");
          if (wh.solid && wh.solid.barrel) this.arena.hitBarrel(wh.solid.barrel, dmg);
          if (i === 0) window.GameAudio.impact(end);
        } else end = origin.clone().addScaledVector(dir, 120);
        if (i < 3)
          window.FX.tracer(mz, end, 0xffe9a0, c.scope ? 0.02 : 0.012, 0.07);
      }
      // clarão no cano + luz
      this.muzzleLight.intensity = c.rocket ? 5 : 7;
      this._mfT = 0.05;
      window.FX.muzzle(mz, c.rocket ? 0.9 : c.pellets ? 0.8 : 0.5);
      // recuo
      p.addRecoil(
        c.recoil * (this.ads ? 0.7 : 1) * p.mods.spread,
        (Math.random() - 0.5) * c.recoil * 0.7 * p.mods.spread,
      );
      this.kickZ += c.rocket ? 0.14 : c.pellets ? 0.12 : 0.05 + c.recoil * 2;
      this.rkick += c.recoil * 3;
      s.heat = Math.min(1.8, s.heat + (c.auto ? 0.12 : 0.25));
      window.GameAudio.weaponShot(this.cur, null);
      if (this.onNoise) this.onNoise(origin, c.rocket ? 70 : 62);
      if (hitEnemy) {
        const hm = document.getElementById("hit-marker");
        if (hm) {
          hm.style.opacity = "1";
          hm.style.borderColor = hitHead ? "#ffd23a" : "";
          hm.classList.toggle("head", hitHead);
          clearTimeout(this._hmT);
          this._hmT = setTimeout(() => {
            hm.style.opacity = "0";
          }, 130);
        }
        window.GameAudio.hitMarker(hitHead);
      }
      s.ammo--;
      s.shotT = 0;
      s.ejectT = (s.vm && s.vm.rig.ejectAt) || 0;
      if (!s.ejectT && !c.rocket) this._eject();
      s.cd = 1 / (c.rate * p.mods.rate);
      if (c.scope || c.rocket) this._setAds(false);
      this.fireQueued = false;
    }

    update(dt) {
      const s = this.slot,
        c = s.cfg,
        p = this.player;
      s.heat = Math.max(0, s.heat - dt * 1.6);
      this.nadeCd = Math.max(0, this.nadeCd - dt);
      p.firing = this.shooting && !s.reloading;
      if (this._mfT > 0) {
        this._mfT -= dt;
        if (this._mfT <= 0) this.muzzleLight.intensity = 0;
      }
      if (s.reloading) {
        s.rt -= dt;
        if (s.rt <= 0) {
          const need = Math.max(0, this.magOf(s) - s.ammo),
            take = Math.min(need, s.reserve);
          s.ammo += take;
          s.reserve -= take;
          s.reloading = false;
        }
      } else {
        s.cd -= dt;
        const want = c.auto ? this.shooting : this.fireQueued;
        if (want && s.cd <= 0 && this.switchT <= 0) {
          if (s.ammo > 0) this.fire();
          else {
            this.fireQueued = false;
            s.cd = 0.25;
            window.GameAudio.dry();
            if (s.reserve > 0) this.reload();
          }
        }
        if (!c.auto && !this.shooting) this.fireQueued = false;
      }
      this.switchT = Math.max(0, this.switchT - dt);

      // ── view model ──
      const v = s.view;
      const scopedNow = c.scope && this.ads && p.zoom < 0.5;
      v.visible = !scopedNow;
      const so = document.getElementById("scope");
      if (so) so.style.display = scopedNow ? "block" : "none";
      this.adsK +=
        ((this.ads && !c.scope ? 1 : 0) - this.adsK) * Math.min(1, dt * 14);
      const k = this.adsK,
        free = 1 - k * 0.85; // quanto do balanço e do coice sobra ao mirar
      const ch = document.getElementById("crosshair");
      if (ch) ch.style.opacity = scopedNow ? 0 : Math.max(0, 1 - k * 1.6);
      // sway pelo movimento do mouse
      const dy = p.yaw - this.lastYaw,
        dp = p.pitch - this.lastPitch;
      this.lastYaw = p.yaw;
      this.lastPitch = p.pitch;
      this.sway.x +=
        (Math.max(-0.06, Math.min(0.06, -dy * 0.8)) - this.sway.x) *
        Math.min(1, dt * 8);
      this.sway.y +=
        (Math.max(-0.05, Math.min(0.05, -dp * 0.8)) - this.sway.y) *
        Math.min(1, dt * 8);
      const bob = p.onGround ? Math.sin(p.bobT * 2) * 0.008 * free : 0,
        bobx = p.onGround ? Math.cos(p.bobT) * 0.008 * free : 0;
      this.kickZ *= Math.pow(0.0005, dt);
      this.rkick *= Math.pow(0.001, dt);
      const sw = this.switchT / 0.28;
      s.shotT += dt;
      if (s.ejectT > 0) {
        s.ejectT -= dt;
        if (s.ejectT <= 0) this._eject();
      }
      if (!s.vm) return;
      const rt = s.reloading
        ? Math.min(1, 1 - s.rt / (c.reload * p.mods.reload))
        : -1;
      const o = s.vm.animate(rt, s.shotT, s.ammo),
        h = s.vm.rig.hip,
        st = s.vm.sight;
      if (s.vm.dot) s.vm.dot.visible = k > 0.6;
      const mix = (a, b) => a + (b - a) * k;
      v.position.set(
        mix(h[0], -st.x) + this.sway.x * free + bobx + o.x,
        mix(h[1], -st.y) +
          this.sway.y * free +
          bob -
          sw * 0.35 -
          p.sprintK * 0.05 +
          o.y,
        mix(h[2], -s.vm.rig.adsDist - st.z) + this.kickZ * (1 - k * 0.6) + o.z,
      );
      v.rotation.set(
        this.rkick * free + sw * 0.6 + o.rx,
        -this.sway.x * 1.5 * free + p.sprintK * 0.55 + o.ry,
        -this.sway.x * 0.8 * free + o.rz,
      );
    }

    dispose() {
      document.removeEventListener("mousedown", this._md);
      document.removeEventListener("mouseup", this._mu);
      document.removeEventListener("contextmenu", this._cm);
      document.removeEventListener("keydown", this._kd);
      document.removeEventListener("wheel", this._wh);
      for (const s of this.slots) if (s.vm) s.vm.dispose();
      for (const s of this.slots)
        if (s.view && s.view.parent) s.view.parent.remove(s.view);
      if (this.muzzleLight.parent)
        this.muzzleLight.parent.remove(this.muzzleLight);
    }
  }
  window.WeaponSystem = WeaponSystem;
  window.WEAPONS = WEAPONS;
})();
