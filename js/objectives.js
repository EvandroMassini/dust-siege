// ═══════════════════════════════════════════════════════════
// OBJETIVOS — tarefa opcional em cada onda comum: defender um ponto, religar painéis,
// caçar um alvo ou buscar suprimentos. Rende dinheiro e experiência.
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const HOLD_R = 4.5, HOLD_T = 18, PANEL_T = 1.6;
  const COLOR = { hold: 0x4ac8ff, power: 0xffc040, hunt: 0xff5040, supply: 0x60ff90 };
  const $ = (id) => document.getElementById(id);

  let beamTex = null;
  function beamTexture() {
    if (beamTex) return beamTex;
    const [c, g] = window.ArenaKit.canvas(4, 128), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, "#000");
    gr.addColorStop(1, "#fff");
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 128);
    return (beamTex = new THREE.CanvasTexture(c));
  }

  class Objectives {
    // c: { scene, camera, world, arena, player, weapons, enemies, power, onDone(kind), onFail(text) }
    constructor(c) {
      this.c = c;
      this.cur = null;
      this.last = "";
      this.marks = [];
      this.text = $("objective");
      this.way = $("waypoint");
      this._hud();
    }

    // sorteia um objetivo diferente do anterior
    start(kind) {
      this.stop();
      const kinds = ["hold", "power", "hunt", "supply"].filter((k) => k !== this.last);
      const k = kind || kinds[Math.floor(Math.random() * kinds.length)];
      this.last = k;
      const o = { kind: k, t: 0, i: 0, noiseT: 0 };
      if (k === "hunt") {
        const list = this.c.enemies.enemies.filter((e) => !e.dead && e.type !== "boss");
        if (!list.length) return;
        o.enemy = list[Math.floor(Math.random() * list.length)];
        o.enemy.hp = o.enemy.maxHp = Math.round(o.enemy.maxHp * 1.8);
        o.time = 50;
        o.title = "Alvo prioritário";
        this._mark(o.enemy.mesh.position, k, 0.7);
      } else {
        const pts = this._places(k === "power" ? 3 : 1);
        if (!pts.length) return;
        o.points = pts;
        if (k === "supply") o.time = 40;
        o.title = k === "hold" ? "Defenda o ponto" : k === "supply" ? "Busque os suprimentos" : this.c.power.title;
        for (const p of pts) this._mark(p, k, k === "hold" ? HOLD_R : 1.2);
      }
      this.cur = o;
      return o;
    }
    // pontos de patrulha alcançáveis, nem perto nem longe demais, espalhados entre si
    _places(n) {
      const P = this.c.player.position, W = this.c.world, out = [];
      const pool = this.c.arena.patrolNodes
        .map((p) => ({ x: p.x, z: p.z, y: W.surfaceAt(p.x, p.z), d: Math.hypot(p.x - P.x, p.z - P.z), r: Math.random() }))
        .filter((p) => p.d > 12 && p.d < 46)
        .sort((a, b) => a.r - b.r);
      for (const p of pool) {
        if (out.length >= n) break;
        if (out.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > 10)) out.push(p);
      }
      return out.length === n ? out : [];
    }
    _mark(p, kind, r) {
      const g = new THREE.Group(), col = new THREE.Color(COLOR[kind]);
      const mat = (o) => new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, ...o });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 9, 12, 1, true), mat({ map: beamTexture(), opacity: 0.55 }));
      beam.position.y = 4.5;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.94, r, 48).rotateX(-Math.PI / 2), mat({ opacity: 0.85 }));
      ring.position.y = 0.06;
      g.add(beam, ring);
      if (kind === "power" || kind === "supply") {
        const box = new THREE.Mesh(new THREE.BoxGeometry(kind === "power" ? 0.5 : 0.9, kind === "power" ? 1.3 : 0.6, kind === "power" ? 0.35 : 0.7), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.6 }));
        box.position.y = kind === "power" ? 0.65 : 0.3;
        box.castShadow = true;
        g.add(box);
      }
      g.position.set(p.x, p.y, p.z);
      this.c.scene.add(g);
      this.marks.push(g);
    }
    _drop(i) {
      const g = this.marks[i];
      this.c.scene.remove(g);
      g.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        o.material.dispose();
      });
      this.marks.splice(i, 1);
    }

    // ao limpar a onda, objetivos de lugar ainda podem ser concluídos com calma
    get lingering() {
      return !!this.cur && this.cur.kind !== "hunt";
    }
    stop() {
      while (this.marks.length) this._drop(0);
      this.cur = null;
      this._hud();
    }
    _finish() {
      const k = this.cur.kind;
      this.stop();
      this.c.onDone(k);
    }
    _fail(text) {
      this.stop();
      this.c.onFail(text);
    }

    update(dt) {
      const o = this.cur;
      if (!o) return;
      const P = this.c.player.position, near = (p, r) => Math.hypot(p.x - P.x, p.z - P.z) < r && Math.abs(p.y - P.y) < 1.6;
      o.t += dt;
      o.hint = "";
      if (o.time && o.t > o.time) return this._fail(o.kind === "hunt" ? "O alvo escapou" : "Os suprimentos foram perdidos");
      if (o.kind === "hunt") {
        if (o.enemy.dead) return this._finish();
        this.marks[0].position.copy(o.enemy.mesh.position);
      } else if (o.kind === "supply") {
        if (near(o.points[0], 1.5)) return this._finish();
      } else if (o.kind === "hold") {
        o.inside = near(o.points[0], HOLD_R);
        if (o.inside) {
          o.i += dt;
          o.noiseT -= dt;
          if (o.noiseT <= 0) {
            o.noiseT = 4; // a ocupação chama os inimigos para o ponto
            this.c.enemies.noise(o.points[0], 70);
          }
          if (o.i >= HOLD_T) return this._finish();
        }
      } else {
        const i = o.points.findIndex((p) => near(p, 1.7));
        if (i >= 0) {
          o.hint = "Segure F";
          if (this.c.player.keys.KeyF) o.i += dt;
          else o.i = 0;
          if (o.i >= PANEL_T) {
            o.i = 0;
            o.points.splice(i, 1);
            this._drop(i);
            window.GameAudio.buy();
            if (!o.points.length) return this._finish();
          }
        } else o.i = 0;
      }
      const pulse = 0.55 + Math.sin(o.t * 4) * 0.25;
      for (const g of this.marks) {
        g.children[1].material.opacity = pulse;
        g.children[0].visible = Math.hypot(g.position.x - P.x, g.position.z - P.z) > 1.5; // de dentro, o feixe cobriria a tela
      }
      this._hud();
    }

    _hud() {
      const o = this.cur;
      this.text.style.display = o ? "block" : "none";
      this.way.style.display = o ? "block" : "none";
      if (!o) return;
      const left = o.time ? `${Math.max(0, Math.ceil(o.time - o.t))} s` : "";
      const st = o.kind === "hold" ? `${o.inside ? "Defendendo" : "Entre no círculo"}  ${Math.floor((o.i / HOLD_T) * 100)}%`
        : o.kind === "power" ? `Faltam ${o.points.length}${o.hint ? "  •  " + o.hint : ""}` : left;
      this.text.children[0].textContent = o.title;
      this.text.children[1].textContent = st;
      const k = o.kind === "hold" ? o.i / HOLD_T : o.kind === "power" ? o.i / PANEL_T : 1 - o.t / o.time;
      this.text.children[2].firstChild.style.width = Math.max(0, Math.min(1, k)) * 100 + "%";
      // seta de direção: marcador mais próximo projetado na tela e preso às bordas
      const P = this.c.player.position;
      let m = null, md = 1e9;
      for (const g of this.marks) {
        const d = Math.hypot(g.position.x - P.x, g.position.z - P.z);
        if (d < md) {
          md = d;
          m = g;
        }
      }
      if (!m) return;
      const v = m.position.clone();
      v.y += 2.4;
      v.project(this.c.camera);
      let x = v.x, y = v.y;
      if (v.z > 1) {
        x = -x;
        y = -0.8;
        x = (x < 0 ? -1 : 1) * Math.max(Math.abs(x), 0.9);
      }
      x = Math.max(-0.92, Math.min(0.92, x));
      y = Math.max(-0.7, Math.min(0.74, y));
      this.way.style.left = (x * 0.5 + 0.5) * 100 + "%";
      this.way.style.top = (-y * 0.5 + 0.5) * 100 + "%";
      this.way.style.color = "#" + COLOR[o.kind].toString(16).padStart(6, "0");
      this.way.lastChild.textContent = Math.round(md) + " m";
    }
    dispose() {
      this.stop();
    }
  }
  window.Objectives = Objectives;
})();
