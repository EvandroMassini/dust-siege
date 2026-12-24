// ═══════════════════════════════════════════════════════════
// LOJA — dinheiro da partida, vantagens (1 entre 3 por onda) e compras entre ondas
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const REWARD = { grunt: 60, rusher: 70, marksman: 100, heavy: 250, boss: 800, sapper: 110, shield: 130, detonator: 80, ghost: 120, pyro: 130 };
  const HEAD_BONUS = 25;
  const MAX_LEVEL = 4;

  // max: quantas vezes a vantagem pode ser escolhida na mesma partida
  const PERKS = [
    { id: "hp", name: "Casca Grossa", desc: "+25 de vida máxima e cura 25", max: 4, apply: (p) => { p.maxHealth += 25; p.health += 25; } },
    { id: "speed", name: "Pernas Leves", desc: "+10% de velocidade", max: 3, apply: (p) => { p.mods.speed += 0.1; } },
    { id: "reload", name: "Mãos Rápidas", desc: "Recarga 20% mais rápida", max: 3, apply: (p) => { p.mods.reload *= 0.8; } },
    { id: "dmg", name: "Munição Perfurante", desc: "+12% de dano em todas as armas", max: 5, apply: (p) => { p.mods.dmg += 0.12; } },
    { id: "head", name: "Olho de Águia", desc: "Tiro na cabeça causa ainda mais dano (+0,6×)", max: 3, apply: (p) => { p.mods.head += 0.6; } },
    { id: "vamp", name: "Vampiro", desc: "Cada abate cura 4 de vida", max: 3, apply: (p) => { p.mods.lifesteal += 4; } },
    { id: "money", name: "Mercenário", desc: "+20% de dinheiro", max: 3, apply: (p) => { p.mods.money += 0.2; } },
    { id: "nade", name: "Granadeiro", desc: "+1 granada por onda e granadas 25% mais fortes", max: 3, apply: (p) => { p.mods.nadePerWave++; p.mods.nade += 0.25; } },
    { id: "steady", name: "Mão Firme", desc: "20% menos dispersão e recuo", max: 3, apply: (p) => { p.mods.spread *= 0.8; } },
    { id: "mag", name: "Pente Estendido", desc: "+25% de balas por pente", max: 3, apply: (p) => { p.mods.mag += 0.25; } },
    { id: "rate", name: "Gatilho Nervoso", desc: "+10% de cadência de tiro", max: 3, apply: (p) => { p.mods.rate += 0.1; } },
    { id: "regen", name: "Recuperação", desc: "Recupera +3 de vida/s após 5 s sem dano, até 60%", max: 2, apply: (p) => { p.mods.regen += 3; } },
    { id: "wind", name: "Segundo Fôlego", desc: "Uma vez: em vez de morrer, volta com metade da vida", max: 1, apply: (p) => { p.mods.secondWind = 1; } },
  ];

  class Shop {
    constructor(player, weapons, onClose) {
      this.player = player;
      this.weapons = weapons;
      this.onClose = onClose;
      this.money = 0;
      this.levels = {};
      this.priceK = 1; // regras do desafio do dia
      this.noGuns = false;
      this.root = document.getElementById("shop");
      this._keys = null;
    }

    _earn(v) {
      v = Math.round(v * this.player.mods.money);
      this.money += v;
      return v;
    }
    reward(type, head, mult) {
      return this._earn(((REWARD[type] || 60) + (head ? HEAD_BONUS : 0)) * (mult || 1));
    }
    objective(n) {
      return this._earn(150 + 40 * n);
    }
    waveBonus(n) {
      return this._earn(150 + 50 * n);
    }

    open(wave) {
      this.wave = wave;
      this.root.style.display = "flex";
      const picks = PERKS.filter((p) => (this.levels[p.id] || 0) < p.max);
      for (let i = picks.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [picks[i], picks[j]] = [picks[j], picks[i]];
      }
      if (picks.length) this._showPerks(picks.slice(0, 3));
      else this._showShop();
    }
    hide() {
      this.root.style.display = "none";
      this.root.replaceChildren();
      this._bind(null);
    }
    _close() {
      this.hide();
      this.onClose();
    }
    _bind(fn) {
      if (this._keys) document.removeEventListener("keydown", this._keys);
      this._keys = fn;
      if (fn) document.addEventListener("keydown", fn);
    }

    _el(tag, cls, text) {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    }
    _card(it) {
      const b = this._el("button", "card" + (it.cls ? " " + it.cls : ""));
      b.append(this._el("b", "", it.name), this._el("span", "", it.desc));
      if (it.tag) b.append(this._el("em", "", it.tag));
      b.disabled = !!it.disabled;
      b.addEventListener("click", it.click);
      return b;
    }
    _box(title, sub) {
      const box = this._el("div", "shop-box");
      box.append(this._el("h2", "", title), this._el("div", "shop-sub", sub));
      this.root.replaceChildren(box);
      return box;
    }
    _grid(box, items, cls) {
      const g = this._el("div", "shop-grid" + (cls ? " " + cls : ""));
      items.forEach((it) => g.append(this._card(it)));
      box.append(g);
    }

    _showPerks(picks) {
      const choose = (p) => {
        this.levels[p.id] = (this.levels[p.id] || 0) + 1;
        p.apply(this.player);
        window.GameAudio.buy();
        this._showShop();
      };
      const box = this._box(
        `ONDA ${this.wave} VENCIDA`,
        "Escolha uma vantagem (clique ou teclas 1, 2 e 3)",
      );
      this._grid(
        box,
        picks.map((p) => ({
          name: p.name,
          desc: p.desc,
          cls: "perk",
          tag: p.max > 1 ? `Nível ${this.levels[p.id] || 0} de ${p.max}` : "Única",
          click: () => choose(p),
        })),
      );
      this._bind((e) => {
        const p = picks[parseInt(e.key, 10) - 1];
        if (p && !e.repeat) choose(p);
      });
    }

    _weaponItems() {
      const W = this.weapons;
      return W.slots.map((s, i) => {
        const c = s.cfg;
        if (!s.owned)
          return {
            name: c.name,
            desc: `Comprar • dano ${c.dmg}${c.pellets ? " × " + c.pellets : ""} • pente ${W.magOf(s)}`,
            price: c.price,
            blocked: this.noGuns && "Proibida hoje",
            buy: () => W.unlock(i),
          };
        const full = s.level >= MAX_LEVEL;
        return {
          name: `${c.name}  nv. ${s.level}/${MAX_LEVEL}`,
          desc: full ? "Dano no máximo" : "Melhorar: +20% de dano",
          price: Math.round(Math.max(400, c.price) * 0.5) * (s.level + 1),
          blocked: full && "Máximo",
          buy: () => s.level++,
        };
      });
    }
    _supplyItems() {
      const W = this.weapons,
        P = this.player;
      return [
        {
          name: "Munição",
          desc: "Enche a reserva de todas as armas",
          price: 150,
          blocked:
            !W.slots.some((s) => s.owned && s.reserve < s.cfg.reserve) && "Cheia",
          buy: () => W.addAmmo(1),
        },
        {
          name: "Kit médico",
          desc: "Recupera toda a vida",
          price: 200,
          blocked: P.health >= P.maxHealth && "Vida cheia",
          buy: () => { P.health = P.maxHealth; },
        },
        {
          name: "Colete",
          desc: "Absorve 60% do dano até gastar 100 pontos",
          price: 300,
          blocked: P.armor >= P.maxArmor && "Cheio",
          buy: () => { P.armor = P.maxArmor; },
        },
        {
          name: "Granada",
          desc: `Você tem ${W.grenades} de ${W.maxGrenades}`,
          price: 120,
          blocked: W.grenades >= W.maxGrenades && "Máximo",
          buy: () => W.addGrenades(1),
        },
      ];
    }
    _showShop() {
      const old = this.root.querySelector(".shop-box"),
        scroll = old ? old.scrollTop : 0;
      const box = this._box("LOJA", "Seu dinheiro: ");
      box
        .querySelector(".shop-sub")
        .append(this._el("span", "shop-cash", `$ ${this.money}`));
      const items = (list) => list.map((it) => card({ ...it, price: Math.round((it.price * this.priceK) / 10) * 10 }));
      const card = (it) => ({
        name: it.name,
        desc: it.desc,
        tag: it.blocked || `$ ${it.price}`,
        disabled: !!it.blocked || this.money < it.price,
        click: () => {
          this.money -= it.price;
          it.buy();
          window.GameAudio.buy();
          this._showShop();
        },
      });
      box.append(this._el("h3", "", "Armas"));
      this._grid(box, items(this._weaponItems()));
      box.append(this._el("h3", "", "Suprimentos"));
      this._grid(box, items(this._supplyItems()), "four");
      const go = this._el("button", "btn-start", `ONDA ${this.wave + 1}  (Enter)`);
      go.addEventListener("click", () => this._close());
      box.append(go);
      box.scrollTop = scroll;
      this._bind((e) => {
        if (e.key !== "Enter" || e.repeat) return;
        e.preventDefault(); // evita acionar também o botão em foco
        this._close();
      });
    }
  }
  window.Shop = Shop;
})();
