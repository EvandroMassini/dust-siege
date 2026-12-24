// ═══════════════════════════════════════════════════════════
// FX — partículas em pool, traçantes, marcas de bala, clarões, explosões, foguetes e pickups
// (tudo pré-alocado: sem criar geometria/material a cada tiro)
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const V = () => new THREE.Vector3();
  const FX = {
    shake: 0,
    onExplosion: null, // (point, radius, owner, damage)
    rocketCheck: null, // (pos, owner) -> true se atingiu um personagem
    onPickup: null,
    tint: { impact: 0x9a8360, blast: 0xa08a66, motes: 0xffe8c0 }, // cores da poeira, por fase
    onGrenade: null, // (pos) no primeiro quique

    init(scene, camera, world) {
      this.scene = scene;
      this.camera = camera;
      this.world = world;
      this.t = 0;
      // textura macia
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d");
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.35, "rgba(255,255,255,0.55)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      this.softTex = new THREE.CanvasTexture(c);
      this.parts = new window.Particles(scene);
      // traçantes
      this.tracers = [];
      this.ti = 0;
      const tg = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true);
      tg.translate(0, 0.5, 0);
      for (let i = 0; i < 48; i++) {
        const m = new THREE.MeshBasicMaterial({
          color: 0xffe9a0,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(tg, m);
        mesh.visible = false;
        mesh.userData.isFx = true;
        mesh.frustumCulled = false;
        scene.add(mesh);
        this.tracers.push({ mesh, life: 0, max: 0.08 });
      }
      // marcas de bala
      const dc = document.createElement("canvas");
      dc.width = dc.height = 32;
      const dg = dc.getContext("2d");
      const dr = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
      dr.addColorStop(0, "rgba(10,8,6,0.95)");
      dr.addColorStop(0.5, "rgba(25,20,15,0.6)");
      dr.addColorStop(1, "rgba(30,25,20,0)");
      dg.fillStyle = dr;
      dg.fillRect(0, 0, 32, 32);
      const dtex = new THREE.CanvasTexture(dc);
      this.decals = [];
      this.di = 0;
      const dgeo = new THREE.PlaneGeometry(1, 1);
      for (let i = 0; i < 70; i++) {
        const m = new THREE.MeshBasicMaterial({
          map: dtex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        });
        const mesh = new THREE.Mesh(dgeo, m);
        mesh.visible = false;
        mesh.userData.isFx = true;
        scene.add(mesh);
        this.decals.push(mesh);
      }
      // luz de explosão / clarão
      this.flashLight = new THREE.PointLight(0xffa040, 0, 30, 2);
      this.flashLight.userData.isFx = true;
      scene.add(this.flashLight);
      this.flashT = 0;
      // cápsulas ejetadas
      this.casings = [];
      this.ci = 0;
      const cgeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.024, 6);
      for (let i = 0; i < 28; i++) {
        const mesh = new THREE.Mesh(
          cgeo,
          new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.5 }),
        );
        mesh.visible = false;
        mesh.userData.isFx = true;
        scene.add(mesh);
        this.casings.push({ mesh, v: V(), life: 0, spin: 0 });
      }
      // anéis de choque das explosões
      this.rings = [];
      this.ringI = 0;
      const rg = new THREE.RingGeometry(0.82, 1, 40);
      rg.rotateX(-Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const mesh = new THREE.Mesh(
          rg,
          new THREE.MeshBasicMaterial({
            color: 0xffd9a0,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        );
        mesh.visible = false;
        mesh.userData.isFx = true;
        scene.add(mesh);
        this.rings.push({ mesh, life: 0, max: 1, r: 1 });
      }
      // fogo: duas luzes fixas acompanham os focos mais próximos do jogador
      this.fires = [];
      this.fireLights = [0, 1].map(() => {
        const l = new THREE.PointLight(0xff7a28, 0, 11, 2);
        l.userData.isFx = true;
        scene.add(l);
        return l;
      });
      this.rockets = [];
      this.grenades = [];
      this.grenadeGeo = new THREE.SphereGeometry(0.09, 10, 8);
      this.grenadeMat = new THREE.MeshStandardMaterial({
        color: 0x2c3a1e,
        roughness: 0.6,
        metalness: 0.3,
      });
      this.pickups = [];
      this._pickupTex();
      this.pickupGeo = new THREE.BoxGeometry(0.5, 0.4, 0.5);
      this.pickupMat = {};
      for (const type in this.pickupTex)
        this.pickupMat[type] = new THREE.MeshStandardMaterial({
          map: this.pickupTex[type],
          emissive: type === "health" ? 0x331111 : 0x222211,
          roughness: 0.6,
        });
      this.rocketGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8);
      this.rocketMat = new THREE.MeshStandardMaterial({
        color: 0x556655,
        metalness: 0.4,
        roughness: 0.5,
      });
      this.rocketGlow = new THREE.SpriteMaterial({
        map: this.softTex,
        color: 0xffaa44,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
    },

    clear() {
      this.parts.clear();
      this.fires = [];
      for (const r of this.rings) {
        r.life = 0;
        r.mesh.visible = false;
      }
      for (const l of this.fireLights) l.intensity = 0;
      for (const t of this.tracers) {
        t.life = 0;
        t.mesh.visible = false;
      }
      for (const d of this.decals) d.visible = false;
      for (const c of this.casings) {
        c.life = 0;
        c.mesh.visible = false;
      }
      for (const r of this.rockets) this.scene.remove(r.mesh);
      this.rockets = [];
      for (const g of this.grenades) this.scene.remove(g.mesh);
      this.grenades = [];
      for (const p of this.pickups) this.scene.remove(p.mesh);
      this.pickups = [];
      this.shake = 0;
    },

    // direção aleatória com viés em (x,y,z)
    _burst(pos, n, spread, up, life, o) {
      for (let i = 0; i < n; i++)
        this.parts.emit(
          pos,
          (Math.random() - 0.5) * 2 * spread,
          Math.random() * up,
          (Math.random() - 0.5) * 2 * spread,
          life * (0.7 + Math.random() * 0.6),
          o,
        );
    },
    _decal(p, n, size, lift) {
      const d = this.decals[this.di];
      this.di = (this.di + 1) % this.decals.length;
      d.position.set(p.x + n.x * lift, p.y + n.y * lift, p.z + n.z * lift);
      d.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(n.x, n.y, n.z),
      );
      d.rotateZ(Math.random() * 6.28);
      d.scale.set(size, size, 1);
      d.visible = true;
    },

    tracer(from, to, color, r, life) {
      const t = this.tracers[this.ti];
      this.ti = (this.ti + 1) % this.tracers.length;
      const d = to.clone().sub(from),
        len = d.length();
      if (len < 0.05) return;
      d.multiplyScalar(1 / len);
      if (Math.abs(d.y) > 0.999) return; // direção degenerada (inimigo colado no jogador) não desenha coluna vertical
      t.mesh.position.copy(from);
      t.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      t.mesh.scale.set(r || 0.012, len, r || 0.012);
      t.mesh.material.color.setHex(color || 0xffe9a0).multiplyScalar(4); // HDR: brilha no pós
      t.mesh.material.opacity = 0.9;
      t.life = t.max = life || 0.07;
      t.mesh.visible = true;
    },

    muzzle(pos, size) {
      const z = size || 0.5;
      this.parts.emit(pos, 0, 0, 0, 0.055, {
        s0: z,
        s1: z * 1.35,
        color: 0xffb050,
        opacity: 1,
        additive: true,
        gain: 6,
        tex: "flash",
      });
      this.parts.emit(pos, 0, 0.5, 0, 0.5, {
        s0: z * 0.3,
        s1: z * 1.3,
        color: 0x9a958c,
        opacity: 0.13,
        tex: "smoke",
        drag: 1,
        spin: 1,
      });
    },

    impact(point, n, kind) {
      const flesh = kind === "flesh",
        E = this.parts;
      for (let i = 0; i < 6; i++) {
        const k = 1.5 + Math.random() * 3;
        E.emit(
          point,
          (n.x + (Math.random() - 0.5) * 1.3) * k,
          (n.y + 0.2 + Math.random() * 0.8) * k,
          (n.z + (Math.random() - 0.5) * 1.3) * k,
          0.3 + Math.random() * 0.3,
          {
            s0: flesh ? 0.09 : 0.05,
            s1: 0.02,
            color: flesh ? 0x7a0c08 : 0xffb860,
            opacity: 1,
            grav: -10,
            additive: !flesh,
            gain: flesh ? 1 : 5,
          },
        );
      }
      for (let i = 0; i < (flesh ? 1 : 2); i++)
        E.emit(
          point,
          n.x * (0.5 + i) + (Math.random() - 0.5) * 0.4,
          n.y * (0.5 + i) + 0.25,
          n.z * (0.5 + i) + (Math.random() - 0.5) * 0.4,
          flesh ? 0.35 : 0.8 + Math.random() * 0.4,
          {
            s0: 0.14,
            s1: flesh ? 0.5 : 0.95,
            color: flesh ? 0x6a0d08 : this.tint.impact,
            opacity: flesh ? 0.6 : 0.4,
            drag: 2.5,
            tex: "smoke",
            spin: (Math.random() - 0.5) * 2,
          },
        );
      if (!flesh) this._decal(point, n, 0.16 + Math.random() * 0.1, 0.02);
    },

    explosion(pos, radius, owner, damage) {
      const k = Math.max(0.8, radius / 5);
      // núcleo, bolas de fogo, fumaça que sobe, estilhaços, poeira rente ao chão
      this.parts.emit(pos, 0, 0, 0, 0.14, {
        s0: 3 * k,
        s1: 6.5 * k,
        color: 0xffa040,
        opacity: 0.9,
        additive: true,
        gain: 3,
      });
      this._burst(pos, 16, 3.6 * k, 5 * k, 0.5, {
        s0: 1.1 * k,
        s1: 3.1 * k,
        color: 0xff5210,
        opacity: 0.95,
        gain: 2,
        drag: 3,
        tex: "smoke",
        spin: 1.5,
      });
      this._burst(pos, 16, 2 * k, 3.4 * k, 2.3, {
        s0: 1.2 * k,
        s1: 5 * k,
        color: 0x2b2724,
        opacity: 0.72,
        grav: 0.5,
        drag: 1.1,
        tex: "smoke",
        spin: 0.5,
      });
      this._burst(pos, 26, 9 * k, 9 * k, 0.75, {
        s0: 0.13,
        s1: 0.03,
        color: 0xffa040,
        opacity: 1,
        grav: -14,
        additive: true,
        gain: 7,
      });
      this._burst(pos, 12, 6 * k, 8 * k, 1.1, {
        s0: 0.16,
        s1: 0.1,
        color: 0x1c1814,
        opacity: 1,
        grav: -16,
        spin: 8,
      });
      const gy = this.world.groundAt(pos.x, pos.z, pos.y);
      if (pos.y - gy < 1.8) {
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * 6.283,
            v = 7 * k * (0.8 + Math.random() * 0.4);
          this.parts.emit(
            { x: pos.x, y: gy + 0.3, z: pos.z },
            Math.cos(a) * v,
            0.4,
            Math.sin(a) * v,
            1.3,
            {
              s0: 0.8,
              s1: 2.8 * k,
              color: this.tint.blast,
              opacity: 0.4,
              drag: 3,
              tex: "smoke",
              spin: 0.6,
            },
          );
        }
        const up = { x: 0, y: 1, z: 0 },
          at = { x: pos.x, y: gy, z: pos.z };
        this._decal(at, up, 3.6 * k, 0.035);
        const r = this.rings[this.ringI];
        this.ringI = (this.ringI + 1) % this.rings.length;
        r.mesh.position.set(pos.x, gy + 0.08, pos.z);
        r.life = r.max = 0.32;
        r.r = radius * 1.15;
        r.mesh.visible = true;
      }
      this.flashLight.position.copy(pos);
      this.flashLight.position.y += 1;
      this.flashLight.intensity = 6;
      this.flashT = 0.35;
      const d = pos.distanceTo(this.camera.position);
      const near = Math.max(0, 1 - d / 18); // só explosões próximas abalam a câmera
      this.shake = Math.max(this.shake, Math.pow(near, 1.5));
      if (window.GameAudio) window.GameAudio.explosion(pos);
      if (this.onExplosion) this.onExplosion(pos, radius, owner, damage);
    },

    // foco de fogo. life em segundos (Infinity = permanente); burn = dano por segundo ao encostar
    addFire(pos, size, life, burn) {
      const f = {
        pos: new THREE.Vector3(pos.x, pos.y, pos.z),
        size,
        life,
        burn: burn || 0,
        acc: Math.random(),
        smoke: 0,
        flick: Math.random() * 9,
      };
      this.fires.push(f);
      return f;
    },
    _updateFires(dt) {
      const cam = this.camera.position;
      for (let i = this.fires.length - 1; i >= 0; i--) {
        const f = this.fires[i];
        f.life -= dt;
        if (f.life <= 0) {
          this.fires.splice(i, 1);
          continue;
        }
        f.d = f.pos.distanceTo(cam);
        const fade = Math.min(1, f.life / 1.5),
          z = f.size * (0.5 + 0.5 * fade);
        // focos distantes emitem menos
        const rate = f.d > 55 ? 0 : f.d > 28 ? 0.45 : 1;
        f.acc += dt * 26 * rate;
        while (f.acc > 1) {
          f.acc--;
          this.parts.emit(
            {
              x: f.pos.x + (Math.random() - 0.5) * z * 0.7,
              y: f.pos.y + z * 0.25,
              z: f.pos.z + (Math.random() - 0.5) * z * 0.7,
            },
            (Math.random() - 0.5) * 0.3,
            1.1 + Math.random() * 1.1 * z,
            (Math.random() - 0.5) * 0.3,
            0.4 + Math.random() * 0.35,
            {
              s0: z * 0.95,
              s1: z * 0.25,
              color: Math.random() < 0.3 ? 0xff8a1c : 0xff4408,
              opacity: 0.8 * fade,
              gain: 1.8, // sem mistura aditiva, senão a chama some contra a areia clara
              tex: "flame",
            },
          );
          if (Math.random() < 0.12)
            this.parts.emit(
              f.pos,
              (Math.random() - 0.5) * 1.2,
              2 + Math.random() * 2,
              (Math.random() - 0.5) * 1.2,
              1.1,
              {
                s0: 0.045,
                s1: 0.015,
                color: 0xff9a3c,
                opacity: 1,
                additive: true,
                gain: 7,
                drag: 0.5,
              },
            );
        }
        f.smoke += dt * 3.2 * Math.max(rate, f.d < 90 ? 0.35 : 0);
        while (f.smoke > 1) {
          f.smoke--;
          this.parts.emit(
            { x: f.pos.x, y: f.pos.y + z * 1.1, z: f.pos.z },
            0.35 + (Math.random() - 0.5) * 0.4,
            1.3 + Math.random() * 0.6,
            0.2 + (Math.random() - 0.5) * 0.4,
            3.4,
            {
              s0: z * 0.7,
              s1: z * 3.4,
              color: 0x2a2623,
              opacity: 0.34 * fade,
              drag: 0.15,
              tex: "smoke",
              spin: (Math.random() - 0.5) * 0.8,
            },
          );
        }
      }
      const near = this.fires
        .filter((f) => f.d < 35)
        .sort((a, b) => a.d - b.d);
      this.fireLights.forEach((l, i) => {
        const f = near[i];
        if (!f) {
          l.intensity = 0;
          return;
        }
        l.position.set(f.pos.x, f.pos.y + f.size * 0.8, f.pos.z);
        const t = this.t * 11 + f.flick;
        l.intensity =
          (1.7 + Math.sin(t) * 0.25 + Math.sin(t * 2.3) * 0.2) *
          f.size *
          Math.min(1, f.life / 1.5);
      });
    },
    // soma do dano por segundo dos focos que alcançam o ponto (pés do personagem)
    burnAt(p) {
      let s = 0;
      for (const f of this.fires)
        if (
          f.burn &&
          Math.abs(f.pos.y - p.y) < 1.5 &&
          Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < f.size * 0.9 + 0.3
        )
          s += f.burn;
      return s;
    },

    rocket(from, dir, owner, speed, damage, radius) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(this.rocketGeo, this.rocketMat);
      body.rotation.x = Math.PI / 2;
      g.add(body);
      const glow = new THREE.Sprite(this.rocketGlow);
      glow.scale.set(0.7, 0.7, 1);
      glow.position.z = 0.3;
      g.add(glow);
      g.position.copy(from);
      g.lookAt(from.clone().add(dir));
      g.userData.isFx = true;
      this.scene.add(g);
      this.rockets.push({
        mesh: g,
        pos: from.clone(),
        dir: dir.clone(),
        speed: speed || 26,
        life: 6,
        owner,
        damage: damage || 120,
        radius: radius || 5,
      });
    },

    casing(pos, vel, color, size) {
      const c = this.casings[this.ci];
      this.ci = (this.ci + 1) % this.casings.length;
      c.mesh.position.copy(pos);
      c.mesh.scale.setScalar(size);
      c.mesh.material.color.setHex(color);
      c.mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      c.v.copy(vel);
      c.spin = 14 + Math.random() * 14;
      c.life = 2.5;
      c.mesh.visible = true;
    },
    _updateCasings(dt) {
      for (const c of this.casings) {
        if (c.life <= 0) continue;
        c.life -= dt;
        if (c.life <= 0) {
          c.mesh.visible = false;
          continue;
        }
        if (!c.spin) continue; // parada no chão
        const p = c.mesh.position;
        c.v.y -= 11 * dt;
        p.addScaledVector(c.v, dt);
        c.mesh.rotation.x += c.spin * dt;
        const g = this.world.groundAt(p.x, p.z, p.y) + 0.012;
        if (p.y < g) {
          p.y = g;
          if (c.v.y < -1.2) {
            c.v.set(c.v.x * 0.5, -c.v.y * 0.35, c.v.z * 0.5);
          } else {
            c.spin = 0;
            c.mesh.rotation.set(Math.PI / 2, 0, c.mesh.rotation.z);
          }
        }
      }
    },

    grenade(from, vel, owner, damage, radius) {
      const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
      mesh.position.copy(from);
      mesh.castShadow = true;
      mesh.userData.isFx = true;
      this.scene.add(mesh);
      this.grenades.push({
        mesh,
        pos: from.clone(),
        v: vel.clone(),
        fuse: 1.8,
        rest: false,
        owner,
        damage,
        radius,
      });
    },
    // coquetel: quebra no primeiro contato e espalha fogo no chão
    molotov(from, vel) {
      this.grenade(from, vel, "enemy", 0, 0);
      this.grenades[this.grenades.length - 1].fire = true;
    },
    _breakMolotov(p) {
      const y = this.world.groundAt(p.x, p.z, p.y + 0.3);
      this.addFire({ x: p.x, y, z: p.z }, 1.15, 5.5, 13);
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * 6.283, r = 0.9 + Math.random() * 0.5, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        this.addFire({ x, y: this.world.groundAt(x, z, p.y + 0.3), z }, 0.6, 3 + Math.random() * 2, 0);
      }
      this._burst({ x: p.x, y: y + 0.2, z: p.z }, 14, 3.5, 3.5, 0.5, { s0: 0.7, s1: 1.8, color: 0xff6018, opacity: 0.9, gain: 2, drag: 3, tex: "flame" });
      if (window.GameAudio) window.GameAudio.shatter(p);
    },
    _updateGrenades(dt) {
      const R = 0.09;
      for (let i = this.grenades.length - 1; i >= 0; i--) {
        const g = this.grenades[i];
        g.fuse -= dt;
        if (g.fire) {
          this.parts.emit(g.pos, 0, 0.6, 0, 0.3, { s0: 0.35, s1: 0.1, color: 0xff7a20, opacity: 0.9, gain: 2, tex: "flame" });
          g.fuse = Math.max(g.fuse, 0.5);
        }
        if (g.fuse <= 0) {
          this.scene.remove(g.mesh);
          this.grenades.splice(i, 1);
          this.explosion(g.pos, g.radius, g.owner, g.damage);
          continue;
        }
        if (g.rest) continue;
        g.v.y -= 18 * dt;
        const sp = g.v.length(),
          step = sp * dt,
          d = g.v.clone().multiplyScalar(1 / (sp || 1));
        const h = this.world.raycast(
          g.pos.x,
          g.pos.y,
          g.pos.z,
          d.x,
          d.y,
          d.z,
          step + R,
        );
        if (g.fire && (h || g.pos.y < R * 2)) {
          this.scene.remove(g.mesh);
          this.grenades.splice(i, 1);
          this._breakMolotov(g.pos);
          continue;
        }
        if (h) {
          const n = new THREE.Vector3(h.nx, h.ny, h.nz);
          g.pos.addScaledVector(d, h.t).addScaledVector(n, R);
          g.v.addScaledVector(n, -1.45 * g.v.dot(n)).multiplyScalar(0.72);
          if (h.ny > 0.5 && g.v.length() < 1.2) g.rest = true;
          else if (window.GameAudio) window.GameAudio.grenadeBounce(g.pos);
          if (!g.seen && this.onGrenade) {
            g.seen = true;
            this.onGrenade(g.pos);
          }
        } else g.pos.addScaledVector(g.v, dt);
        if (g.pos.y < R) g.pos.y = R;
        g.mesh.position.copy(g.pos);
      }
    },

    _pickupTex() {
      const mk = (bg, draw) => {
        const c = document.createElement("canvas");
        c.width = c.height = 64;
        const g = c.getContext("2d");
        g.fillStyle = bg;
        g.fillRect(0, 0, 64, 64);
        draw(g);
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        return t;
      };
      this.pickupTex = {
        health: mk("#f4f4f4", (g) => {
          g.fillStyle = "#d62a2a";
          g.fillRect(24, 10, 16, 44);
          g.fillRect(10, 24, 44, 16);
        }),
        ammo: mk("#4a5a2a", (g) => {
          g.fillStyle = "#e6c24a";
          for (let i = 0; i < 4; i++) g.fillRect(10 + i * 12, 14, 8, 36);
        }),
      };
    },
    spawnPickup(type, pos) {
      const m = new THREE.Mesh(this.pickupGeo, this.pickupMat[type]);
      m.position.set(pos.x, pos.y + 0.5, pos.z);
      m.castShadow = true;
      m.userData.isFx = true;
      this.scene.add(m);
      this.pickups.push({ mesh: m, type, base: pos.y + 0.5, life: 40 });
    },

    update(dt, playerPos) {
      this.t += dt;
      this._updateFires(dt);
      // poeira suspensa em volta do jogador
      if (Math.random() < dt * 9) {
        const c = this.camera.position,
          a = Math.random() * 6.283,
          r = 2 + Math.random() * 11;
        this.parts.emit(
          {
            x: c.x + Math.cos(a) * r,
            y: c.y - 1 + Math.random() * 2.6,
            z: c.z + Math.sin(a) * r,
          },
          0.25,
          0.04,
          0.12,
          4,
          { s0: 0.022, s1: 0.03, color: this.tint.motes, opacity: 0.55 },
        );
      }
      for (const r of this.rings) {
        if (r.life <= 0) continue;
        r.life -= dt;
        r.mesh.visible = r.life > 0;
        const k = 1 - Math.max(0, r.life) / r.max;
        r.mesh.scale.setScalar(0.4 + r.r * Math.sqrt(k));
        r.mesh.material.opacity = 0.75 * (1 - k);
      }
      this.parts.update(dt, this.camera.position);
      for (const t of this.tracers) {
        if (t.life <= 0) continue;
        t.life -= dt;
        if (t.life <= 0) {
          t.mesh.visible = false;
          continue;
        }
        t.mesh.material.opacity = 0.9 * (t.life / t.max);
      }
      if (this.flashT > 0) {
        this.flashT -= dt;
        this.flashLight.intensity = Math.max(0, (9 * this.flashT) / 0.35);
      }
      this.shake = Math.max(0, this.shake - dt * 2.2);
      // foguetes
      for (let i = this.rockets.length - 1; i >= 0; i--) {
        const r = this.rockets[i];
        r.life -= dt;
        const step = r.speed * dt;
        const h = this.world.raycast(
          r.pos.x,
          r.pos.y,
          r.pos.z,
          r.dir.x,
          r.dir.y,
          r.dir.z,
          step + 0.1,
        );
        let boom = false,
          at = null;
        if (h) {
          boom = true;
          at = r.pos.clone().addScaledVector(r.dir, Math.max(0, h.t - 0.15));
        } else {
          r.pos.addScaledVector(r.dir, step);
          if (this.rocketCheck && this.rocketCheck(r.pos, r.owner)) {
            boom = true;
            at = r.pos.clone();
          }
        }
        if (r.life <= 0) {
          boom = true;
          at = r.pos.clone();
        }
        r.mesh.position.copy(r.pos);
        this.parts.emit(r.pos, 0, 0.2, 0, 1.1, {
          s0: 0.25,
          s1: 1.1,
          color: 0x77716a,
          opacity: 0.4,
          tex: "smoke",
          spin: 1,
        });
        this.parts.emit(r.pos, 0, 0, 0, 0.1, {
          s0: 0.45,
          s1: 0.12,
          color: 0xff9030,
          opacity: 1,
          additive: true,
          gain: 6,
        });
        if (boom) {
          this.scene.remove(r.mesh);
          this.rockets.splice(i, 1);
          this.explosion(at, r.radius, r.owner, r.damage);
        }
      }
      this._updateGrenades(dt);
      this._updateCasings(dt);
      // pickups
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const p = this.pickups[i];
        p.life -= dt;
        p.mesh.rotation.y += dt * 1.8;
        p.mesh.position.y = p.base + Math.sin(this.t * 3 + i) * 0.08;
        let take = false;
        if (playerPos) {
          const dx = playerPos.x - p.mesh.position.x,
            dz = playerPos.z - p.mesh.position.z;
          if (dx * dx + dz * dz < 1.4 && Math.abs(playerPos.y - p.base) < 2.2)
            take = true;
        }
        if (take && this.onPickup && this.onPickup(p.type)) {
          this.scene.remove(p.mesh);
          this.pickups.splice(i, 1);
        } else if (p.life <= 0) {
          this.scene.remove(p.mesh);
          this.pickups.splice(i, 1);
        }
      }
    },
  };
  window.FX = FX;
})();
