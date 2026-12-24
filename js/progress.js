// ═══════════════════════════════════════════════════════════
// PROGRESSO — perfil salvo no navegador: experiência, nível, equipamento inicial, visual das armas,
// conquistas e desafio do dia. O modo Deus não rende progresso.
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const KEY = "fps_profile";
  const XP_K = { easy: 0.7, normal: 1, hard: 1.4, god: 0, daily: 1.3 };

  const LOADOUTS = [
    { id: "none", lv: 1, name: "Padrão", desc: "Só a pistola", apply() {} },
    { id: "cash", lv: 2, name: "Bolso cheio", desc: "Começa com $ 400", apply: (c) => { c.shop.money += 400; } },
    { id: "smg", lv: 4, name: "SMG", desc: "Começa com a SMG", apply: (c) => c.weapons.unlock(1) },
    { id: "vest", lv: 6, name: "Colete", desc: "Começa com 100 de colete", apply: (c) => { c.player.armor = c.player.maxArmor; } },
    { id: "nades", lv: 8, name: "Granadeiro", desc: "4 granadas e +25% de força", apply: (c) => { c.weapons.grenades = c.weapons.maxGrenades; c.player.mods.nade += 0.25; } },
    { id: "shotgun", lv: 10, name: "Escopeta", desc: "Começa com a escopeta", apply: (c) => c.weapons.unlock(3) },
    { id: "rifle", lv: 13, name: "Fuzil", desc: "Começa com o fuzil", apply: (c) => c.weapons.unlock(2) },
    { id: "tank", lv: 16, name: "Veterano", desc: "+50 de vida máxima e colete", apply: (c) => { c.player.maxHealth += 50; c.player.health += 50; c.player.armor = c.player.maxArmor; } },
  ];
  // color: tom aplicado às peças da arma; metal/rough: acabamento
  const SKINS = [
    { id: "std", lv: 1, name: "Original", css: "#4a4c50" },
    { id: "sand", lv: 3, name: "Areia", css: "#c2a06a", metal: 0.1, rough: 0.8 },
    { id: "jungle", lv: 5, name: "Selva", css: "#4c6b34", metal: 0.1, rough: 0.8 },
    { id: "crimson", lv: 7, name: "Carmesim", css: "#a8201c", metal: 0.4, rough: 0.4 },
    { id: "ice", lv: 9, name: "Ártico", css: "#b8d8ea", metal: 0.3, rough: 0.35 },
    { id: "neon", lv: 12, name: "Neon", css: "#18c8b0", metal: 0.3, rough: 0.35, glow: 0.35 },
    { id: "gold", lv: 15, name: "Ouro", css: "#e0a020", metal: 0.5, rough: 0.25, glow: 0.12 },
  ];

  // test(d, r): d = totais do perfil, r = partida atual
  const ACHIEVEMENTS = [
    { id: "first", name: "Primeiro Sangue", desc: "Elimine 1 inimigo", xp: 50, test: (d) => d.kills >= 1 },
    { id: "k100", name: "Centurião", desc: "100 abates no total", xp: 200, test: (d) => d.kills >= 100 },
    { id: "k1000", name: "Lenda", desc: "1.000 abates no total", xp: 1000, test: (d) => d.kills >= 1000 },
    { id: "h50", name: "Cirurgião", desc: "50 tiros na cabeça no total", xp: 250, test: (d) => d.heads >= 50 },
    { id: "s5", name: "Embalado", desc: "Sequência de 5 abates", xp: 100, test: (d, r) => r.best >= 5 },
    { id: "s12", name: "Imparável", desc: "Sequência de 12 abates", xp: 400, test: (d, r) => r.best >= 12 },
    { id: "w5", name: "Sobrevivente", desc: "Vença a onda 5", xp: 150, test: (d, r) => r.wave >= 5 },
    { id: "w10", name: "Casca Dura", desc: "Vença a onda 10", xp: 500, test: (d, r) => r.wave >= 10 },
    { id: "clean", name: "Intocável", desc: "Vença uma onda, a partir da 3, sem levar dano", xp: 250, test: (d, r) => r.clean },
    { id: "blast", name: "Efeito Dominó", desc: "10 abates com barris no total", xp: 200, test: (d) => d.barrels >= 10 },
    { id: "nade", name: "Bom de Braço", desc: "3 abates com a mesma explosão", xp: 200, test: (d, r) => r.multi >= 3 },
    { id: "obj10", name: "Missão Dada", desc: "Conclua 10 objetivos", xp: 300, test: (d) => d.objectives >= 10 },
    { id: "boss", name: "Caça-Gigante", desc: "Derrote um chefe", xp: 200, test: (d) => Object.keys(d.bosses).length >= 1 },
    { id: "bosses", name: "Troféus na Parede", desc: "Derrote os 5 chefes", xp: 1500, test: (d) => Object.keys(d.bosses).length >= 5 },
    { id: "tour", name: "Volta ao Mundo", desc: "Vença a onda 3 em todas as fases", xp: 600, test: (d) => Object.keys(window.LEVELS).every((l) => d.levels[l] >= 3) },
    { id: "daily", name: "Pontual", desc: "Jogue 3 desafios do dia", xp: 300, test: (d) => d.dailies >= 3 },
  ];

  // regras do desafio do dia; c = { player, weapons, shop, enemies, diff }
  const RULES = [
    { id: "glass", name: "Vidro", desc: "metade da vida, 50% mais dano", apply: (c) => { c.player.maxHealth = c.player.health = 50; c.player.mods.dmg += 0.5; } },
    { id: "fast", name: "Acelerado", desc: "todos 25% mais rápidos", apply: (c) => { c.diff.spd *= 1.25; c.player.mods.speed += 0.25; } },
    { id: "horde", name: "Horda", desc: "ondas 50% maiores, inimigos mais frágeis", apply: (c) => { c.enemies.countK = 1.5; c.diff.hp *= 0.65; } },
    { id: "boom", name: "Pavio Curto", desc: "inimigos explodem ao cair", apply: (c) => { c.enemies.deathBoom = true; } },
    { id: "head", name: "Olho Clínico", desc: "corpo vale 60% do dano, cabeça vale muito mais", apply: (c) => { c.player.mods.body = 0.6; c.player.mods.head += 1.5; } },
    { id: "pistol", name: "Só Pistola", desc: "sem outras armas, pistola 80% mais forte", apply: (c) => { c.shop.noGuns = true; c.player.mods.dmg += 0.8; } },
    { id: "rich", name: "Inflação", desc: "dinheiro em dobro, preços 60% maiores", apply: (c) => { c.player.mods.money += 1; c.shop.priceK = 1.6; } },
    { id: "moon", name: "Gravidade Baixa", desc: "pulos altos e lentos", apply: (c) => { c.player.gravity = -10; } },
  ];

  const EMPTY = { xp: 0, kills: 0, heads: 0, barrels: 0, objectives: 0, games: 0, dailies: 0, bestStreak: 0, bosses: {}, levels: {}, done: [], skin: "std", loadout: "none", daily: null };
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || "null");
      return { ...structuredClone(EMPTY), ...(d && typeof d === "object" ? d : {}) };
    } catch (e) {
      return structuredClone(EMPTY);
    }
  }
  const need = (lv) => 300 + 150 * (lv - 1); // experiência para passar do nível lv
  function levelOf(xp) {
    let lv = 1;
    while (xp >= need(lv)) xp -= need(lv++);
    return { lv, have: xp, need: need(lv) };
  }

  const Progress = {
    data: load(),
    run: null,
    onAchievement: null,
    LOADOUTS,
    SKINS,
    ACHIEVEMENTS,

    save() {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (e) {}
    },
    get level() {
      return levelOf(this.data.xp);
    },
    // item escolhido, se o nível atual ainda o libera
    pick(list, id) {
      const it = list.find((x) => x.id === id);
      return it && it.lv <= this.level.lv ? it : list[0];
    },
    get skin() {
      return this.pick(SKINS, this.data.skin);
    },
    get loadout() {
      return this.pick(LOADOUTS, this.data.loadout);
    },

    begin(level, diff) {
      this.run = { level, k: XP_K[diff], xp: 0, pending: 0, startLv: this.level.lv, won: [], best: 0, multi: 0, wave: 0, clean: false, hurt: false };
      if (!this.run.k) return;
      this.data.games++;
      if (diff === "daily") {
        const t = this.today().date;
        if (!this.data.daily || this.data.daily.date !== t) {
          this.data.daily = { date: t, score: 0, wave: 0 };
          this.data.dailies++;
        }
      }
      this.save();
    },
    gain(xp) {
      this.run.pending += xp * this.run.k;
    },
    kill(e, info, streak) {
      const r = this.run, d = this.data;
      if (!r.k) return;
      d.kills++;
      if (info && info.head) d.heads++;
      if (info && info.owner === "barrel") d.barrels++;
      if (info && info.blast) {
        // abates com a mesma explosão compartilham o mesmo identificador
        r.multiN = r.blast === info.blast ? r.multiN + 1 : 1;
        r.blast = info.blast;
        r.multi = Math.max(r.multi, r.multiN);
      }
      if (e.type === "boss") d.bosses[e.kind] = (d.bosses[e.kind] || 0) + 1;
      r.best = Math.max(r.best, streak);
      d.bestStreak = Math.max(d.bestStreak, streak);
      this.gain(e.type === "boss" ? 120 : 5 + (info && info.head ? 3 : 0));
      this.check();
    },
    objective() {
      if (!this.run.k) return;
      this.data.objectives++;
      this.gain(60);
      this.check();
    },
    waveCleared(n) {
      const r = this.run, d = this.data;
      if (!r.k) return;
      r.wave = n;
      r.clean = n >= 3 && !r.hurt;
      r.hurt = false;
      d.levels[r.level] = Math.max(d.levels[r.level] || 0, n);
      this.gain(40 + 15 * n);
      this.check();
      this.commit();
    },
    check() {
      const d = this.data;
      for (const a of ACHIEVEMENTS) {
        if (d.done.includes(a.id) || !a.test(d, this.run)) continue;
        d.done.push(a.id);
        this.run.won.push(a);
        this.run.pending += a.xp;
        if (this.onAchievement) this.onAchievement(a);
      }
    },
    // grava a experiência pendente; a cada onda, para não perder nada se a aba for fechada
    commit() {
      const r = this.run, v = Math.round(r.pending);
      r.pending = 0;
      r.xp += v;
      this.data.xp += v;
      this.save();
    },
    finish(score, wave, daily) {
      const r = this.run;
      if (daily) {
        const t = this.data.daily;
        r.record = score > t.score;
        if (r.record) Object.assign(t, { score, wave });
      }
      this.commit();
      return { xp: r.xp, from: r.startLv, to: this.level.lv, won: r.won };
    },

    // mesmo desafio para todos no mesmo dia (data local como semente)
    today() {
      const n = new Date(), p = (v) => String(v).padStart(2, "0"), date = `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`;
      let s = 7;
      for (const c of date) s = (s * 31 + c.charCodeAt(0)) % 2147483647;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      rnd();
      const ids = Object.keys(window.LEVELS), level = ids[Math.floor(rnd() * ids.length)];
      const a = Math.floor(rnd() * RULES.length), b = (a + 1 + Math.floor(rnd() * (RULES.length - 1))) % RULES.length;
      return { date, level, rules: [RULES[a], RULES[b]] };
    },
  };

  // ───────── painel do perfil ─────────
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  Progress.openPanel = function (onClose) {
    const root = document.getElementById("profile"), d = this.data, L = this.level;
    const draw = () => {
      const old = root.firstChild, top = old ? old.scrollTop : 0;
      const box = el("div", "shop-box");
      box.append(el("h2", "", `NÍVEL ${L.lv}`), el("div", "shop-sub", `${L.have} de ${L.need} de experiência para o nível ${L.lv + 1}`));
      const choices = (title, list, key) => {
        box.append(el("h3", "", title));
        const g = el("div", "shop-grid four");
        const cur = this.pick(list, d[key]).id;
        for (const it of list) {
          const open = it.lv <= L.lv, b = el("button", "card" + (it.id === cur ? " on" : ""));
          const n = el("b", "", it.name);
          if (it.css) {
            const dot = el("i", "swatch");
            dot.style.background = it.css;
            n.prepend(dot);
          }
          b.append(n);
          if (it.desc) b.append(el("span", "", it.desc));
          b.append(el("em", "", it.id === cur ? "Em uso" : open ? "Usar" : `Nível ${it.lv}`));
          b.disabled = !open;
          b.addEventListener("click", () => {
            d[key] = it.id;
            this.save();
            draw();
          });
          g.append(b);
        }
        box.append(g);
      };
      choices("Equipamento inicial", LOADOUTS, "loadout");
      choices("Visual das armas", SKINS, "skin");
      box.append(el("h3", "", `Conquistas  ${d.done.length} de ${ACHIEVEMENTS.length}`));
      const g = el("div", "shop-grid four");
      for (const a of ACHIEVEMENTS) {
        const c = el("div", "card ach" + (d.done.includes(a.id) ? " on" : ""));
        c.append(el("b", "", a.name), el("span", "", a.desc), el("em", "", d.done.includes(a.id) ? "Conquistada" : `+${a.xp} XP`));
        g.append(c);
      }
      box.append(g);
      box.append(el("div", "shop-sub", `${d.games} partidas  •  ${d.kills} abates  •  ${d.heads} na cabeça  •  maior sequência: ${d.bestStreak}  •  ${d.objectives} objetivos`));
      const x = el("button", "btn-start", "VOLTAR");
      x.addEventListener("click", () => {
        root.style.display = "none";
        root.replaceChildren();
        onClose();
      });
      box.append(x);
      root.replaceChildren(box);
      box.scrollTop = top;
    };
    root.style.display = "flex";
    draw();
  };
  window.Progress = Progress;
})();
