// ═══════════════════════════════════════════════════════════
// ÁUDIO — WebAudio: sons posicionais 3D (HRTF), camadas de tiro, reverb de ambiente,
// passos, recarga, explosões, vento. Mistura amostras reais + síntese procedural.
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  // Falas dos inimigos: voz do próprio sistema (speechSynthesis), sem arquivos nem rede
  const LINES = {
    contact: ["Contato!", "Inimigo à vista!", "Ali está ele!", "Atirem nele!"],
    reload: ["Recarregando!", "Me dá cobertura!", "Trocando o pente!"],
    cover: ["Fui atingido!", "Preciso de cobertura!", "Recuando!"],
    flank: ["Vou pelo flanco!", "Cerquem ele!", "Dando a volta!"],
    down: ["Homem caído!", "Perdemos um!", "Ele pegou mais um!"],
    grenade: ["Granada!", "Granada! Corre!"],
    boss: ["Agora é comigo.", "Você não sai daqui vivo."],
    rage: ["Chega! Acabem com ele!", "Agora eu fiquei com raiva!"],
  };
  // chance de falar e prioridade (interrompe o intervalo mínimo entre falas)
  const TALK = { contact: 0.7, reload: 0.45, cover: 0.7, flank: 0.4, down: 0.4, grenade: 1, boss: 2, rage: 2 };

  // a lista de vozes carrega sob demanda: a primeira chamada costuma vir vazia
  if (window.speechSynthesis) speechSynthesis.getVoices();

  const Audio = {
    music: null,
    musicVol: 0.5,
    voices: true,
    _talkAt: 0,
    fires: [],
    ctx: null,
    master: null,
    sfx: null,
    reverbSend: null,
    buffers: {},
    ready: false,
    wind: null,
    files: {
      ar: "assets/sounds/564280__keybal__medium-ar-2.wav",
      hvy1: "assets/sounds/257961__pgi__heavy-weapon-001-single-shot.ogg",
      hvy2: "assets/sounds/257962__pgi__heavy-weapon-002-single-shot.ogg",
      boom1: "assets/sounds/47252__deleted_user_364925__bad-explosion.wav",
      boom2: "assets/sounds/757038__harrisonlace__fx_explosion.wav",
      gs_pistol: "assets/sounds/gs_pistol.ogg",
      gs_magnum: "assets/sounds/gs_magnum.ogg",
      gs_bp: "assets/sounds/gs_bp.ogg",
      rl_ar: "assets/sounds/rl_ar.ogg",
      rl_gun: "assets/sounds/rl_gun.ogg",
      rl_pistol: "assets/sounds/rl_pistol.ogg",
      sg_cock: "assets/sounds/sg_cock.ogg",
      body: "assets/sounds/body.ogg",
      death1: "assets/sounds/death1.ogg",
      death2: "assets/sounds/death2.ogg",
      fs1: "assets/sounds/fs1.ogg",
      fs2: "assets/sounds/fs2.ogg",
      fs3: "assets/sounds/fs3.ogg",
      fs4: "assets/sounds/fs4.ogg",
      pain1: "assets/sounds/pain1.ogg",
      pain2: "assets/sounds/pain2.ogg",
      pain3: "assets/sounds/pain3.ogg",
    },

    // deve ser chamado dentro de um gesto do usuário (clique em INICIAR)
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume();
        return;
      }
      try {
        const C = window.AudioContext || window.webkitAudioContext;
        this.ctx = new C();
      } catch (e) {
        return;
      }
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.8;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.2;
      this.master.connect(comp);
      comp.connect(ctx.destination);
      this.sfx = ctx.createGain();
      this.sfx.connect(this.master);
      // reverb sintética (ruído com decaimento) — dá "ar livre / eco de rua"
      const conv = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 1.6),
        imp = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = imp.getChannelData(c);
        for (let i = 0; i < len; i++)
          d[i] =
            (Math.random() * 2 - 1) *
            Math.pow(1 - i / len, 2.6) *
            (i < 2000 ? i / 2000 : 1);
      }
      conv.buffer = imp;
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.35;
      this.reverbSend.connect(conv);
      const rg = ctx.createGain();
      rg.gain.value = 0.55;
      conv.connect(rg);
      rg.connect(this.master);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicVol;
      this.musicBus.connect(comp);
      this.music = new window.Music(ctx, this.musicBus);
      setInterval(() => {
        if (ctx.state === "running") this.music.tick();
      }, 60);
      this._makeProcedural();
      this._load();
      this._startWind();
      this.ready = true;
    },

    async _load() {
      for (const [k, url] of Object.entries(this.files)) {
        try {
          const r = await fetch(url);
          const ab = await r.arrayBuffer();
          this.buffers[k] = await new Promise((res, rej) =>
            this.ctx.decodeAudioData(ab, res, rej),
          );
        } catch (e) {
          /* mantém só os procedurais */
        }
      }
    },

    _noiseBuf(dur, decay, lp) {
      const ctx = this.ctx,
        n = Math.floor(ctx.sampleRate * dur),
        b = ctx.createBuffer(1, n, ctx.sampleRate),
        d = b.getChannelData(0);
      let y = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        y += (w - y) * lp;
        d[i] = y * Math.pow(1 - i / n, decay);
      }
      return b;
    },
    _thump(dur, f0, f1, decay) {
      const ctx = this.ctx,
        n = Math.floor(ctx.sampleRate * dur),
        b = ctx.createBuffer(1, n, ctx.sampleRate),
        d = b.getChannelData(0);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const f = f1 + (f0 - f1) * Math.pow(1 - t, 3);
        ph += (2 * Math.PI * f) / ctx.sampleRate;
        d[i] = Math.sin(ph) * Math.pow(1 - t, decay);
      }
      return b;
    },
    _mix(a, b, gb) {
      // soma b em a (novo buffer)
      const ctx = this.ctx,
        n = Math.max(a.length, b.length),
        o = ctx.createBuffer(1, n, ctx.sampleRate),
        d = o.getChannelData(0);
      const da = a.getChannelData(0),
        db = b.getChannelData(0);
      for (let i = 0; i < n; i++)
        d[i] = (i < a.length ? da[i] : 0) + (i < b.length ? db[i] * gb : 0);
      return o;
    },
    _makeProcedural() {
      const B = this.buffers;
      B.shot_pistol = this._mix(
        this._noiseBuf(0.18, 3.2, 0.7),
        this._thump(0.12, 220, 70, 3),
        0.9,
      );
      B.shot_smg = this._mix(
        this._noiseBuf(0.14, 3.0, 0.6),
        this._thump(0.1, 200, 80, 3),
        0.7,
      );
      B.shot_rifle = this._mix(
        this._noiseBuf(0.28, 2.6, 0.5),
        this._thump(0.18, 180, 55, 2.5),
        1.0,
      );
      B.shot_shotgun = this._mix(
        this._noiseBuf(0.5, 2.2, 0.35),
        this._thump(0.3, 140, 40, 2),
        1.4,
      );
      B.shot_sniper = this._mix(
        this._noiseBuf(0.9, 2.0, 0.3),
        this._thump(0.45, 120, 35, 2),
        1.6,
      );
      B.shot_launcher = this._mix(
        this._noiseBuf(0.7, 1.6, 0.12),
        this._thump(0.4, 90, 30, 2),
        1.2,
      );
      B.click = this._noiseBuf(0.03, 2, 0.9);
      B.metal = this._mix(
        this._noiseBuf(0.06, 2, 0.95),
        this._thump(0.05, 1800, 900, 4),
        0.25,
      );
      B.step1 = this._noiseBuf(0.12, 3, 0.12);
      B.step2 = this._noiseBuf(0.14, 3, 0.09);
      B.thud = this._thump(0.2, 120, 40, 3);
      B.whiz = this._noiseBuf(0.14, 1.5, 0.5);
      B.hit = this._mix(
        this._thump(0.12, 900, 300, 6),
        this._noiseBuf(0.05, 2, 0.8),
        0.5,
      );
      B.explo_syn = this._mix(
        this._noiseBuf(1.6, 1.8, 0.08),
        this._thump(0.9, 80, 25, 1.6),
        1.6,
      );
      B.pick = this._thump(0.18, 880, 1320, 3);
      B.radio = this._noiseBuf(0.09, 0.6, 0.9);
      // crepitar do fogo: sopro grave com estalos
      const n = this.ctx.sampleRate * 3,
        f = (B.fire = this.ctx.createBuffer(1, n, this.ctx.sampleRate)),
        d = f.getChannelData(0);
      let y = 0,
        pop = 0;
      for (let i = 0; i < n; i++) {
        y += (Math.random() * 2 - 1 - y) * 0.05;
        if (Math.random() < 0.0005) pop = 0.4 + Math.random() * 0.6;
        pop *= 0.993;
        const edge = Math.min(1, i / 2000, (n - i) / 2000); // emenda sem clique
        d[i] = (y * 1.3 + (Math.random() * 2 - 1) * pop * 0.6) * edge;
      }
    },

    // ── Reprodução ──
    _src(buf, rate, vol, dest, filt) {
      const ctx = this.ctx,
        s = ctx.createBufferSource();
      s.buffer = buf;
      s.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = vol;
      let node = s;
      node.connect(g);
      let out = g;
      if (filt) {
        const f = ctx.createBiquadFilter();
        f.type = filt.type;
        f.frequency.value = filt.freq;
        f.Q.value = filt.q || 0.7;
        g.connect(f);
        out = f;
      }
      out.connect(dest);
      return { s, g };
    },
    play(name, vol, rate, rv) {
      if (!this.ready) return;
      const b = this.buffers[name];
      if (!b) return;
      const { s, g } = this._src(
        b,
        (rate || 1) * (0.96 + Math.random() * 0.08),
        vol === undefined ? 1 : vol,
        this.sfx,
      );
      if (rv) {
        const sg = this.ctx.createGain();
        sg.gain.value = rv;
        g.connect(sg);
        sg.connect(this.reverbSend);
      }
      s.start();
    },
    // som posicional. pos = {x,y,z}
    play3D(name, pos, vol, rate, opts) {
      if (!this.ready) return;
      const b = this.buffers[name];
      if (!b) return;
      opts = opts || {};
      const ctx = this.ctx;
      const p = ctx.createPanner();
      p.panningModel = "HRTF";
      p.distanceModel = "inverse";
      p.refDistance = opts.ref || 6;
      p.rolloffFactor = opts.roll || 1.2;
      p.maxDistance = 200;
      if (p.positionX) {
        p.positionX.value = pos.x;
        p.positionY.value = pos.y;
        p.positionZ.value = pos.z;
      } else p.setPosition(pos.x, pos.y, pos.z);
      // distância: abafa agudos e aumenta reverb
      const L = this.listenerPos || { x: 0, y: 0, z: 0 };
      const d = Math.hypot(pos.x - L.x, pos.y - L.y, pos.z - L.z);
      const cut = Math.max(900, 14000 / (1 + d * 0.07));
      const { s, g } = this._src(
        b,
        (rate || 1) * (0.95 + Math.random() * 0.1),
        vol === undefined ? 1 : vol,
        p,
        { type: "lowpass", freq: cut },
      );
      p.connect(this.sfx);
      const rv = Math.min(0.9, 0.15 + d / 90);
      const sg = ctx.createGain();
      sg.gain.value = rv;
      g.connect(sg);
      sg.connect(this.reverbSend);
      s.start();
    },
    setListener(camera) {
      if (!this.ready) return;
      const L = this.ctx.listener,
        p = camera.position;
      this.listenerPos = p;
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion),
        u = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      if (L.positionX) {
        L.positionX.value = p.x;
        L.positionY.value = p.y;
        L.positionZ.value = p.z;
        L.forwardX.value = f.x;
        L.forwardY.value = f.y;
        L.forwardZ.value = f.z;
        L.upX.value = u.x;
        L.upY.value = u.y;
        L.upZ.value = u.z;
      } else {
        L.setPosition(p.x, p.y, p.z);
        L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
      }
    },

    setMusicVolume(v) {
      this.musicVol = v;
      if (this.musicBus)
        this.musicBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    },
    // ambiente da fase: 'vento' (padrão, sempre presente), 'porto' (chuva, mar e buzina) ou 'metro' (zumbido, goteiras e trem distante)
    setAmbience(kind) {
      if (!this.ready) return;
      const ctx = this.ctx;
      if (this.amb) {
        this.amb.stop();
        this.amb = null;
      }
      clearInterval(this._ambT);
      this.reverbSend.gain.value = kind === "metro" ? 0.75 : 0.35;
      this.wind.gain.value = kind === "metro" ? 0 : kind === "artico" ? 1.6 : 1;
      if (kind === "vento") return;
      const metro = kind === "metro",
        n = ctx.sampleRate * 4,
        b = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c);
        let lo = 0,
          drop = 0;
        for (let i = 0; i < n; i++) {
          const w = Math.random() * 2 - 1,
            swell = Math.sin((i / n) * Math.PI) ** 2;
          lo += (w - lo) * 0.012;
          if (metro) {
            // reatores das lâmpadas (60 Hz e harmônicos: ciclos inteiros em 4 s) e ar nos túneis
            const t = (i / ctx.sampleRate) * 6.28318;
            d[i] = lo * (0.7 + swell) + Math.sin(t * 60) * 0.05 + Math.sin(t * 120) * 0.035 + Math.sin(t * 360) * 0.008;
          } else if (kind === "artico") {
            // nevasca: assobio que sobe e desce sobre o sopro grave
            const t = (i / n) * 6.28318;
            drop += (w - drop) * (0.05 + 0.035 * Math.sin(t * 2 + c));
            d[i] = lo * 1.3 + (drop - lo) * 0.55 * (0.6 + 0.4 * Math.sin(t * 3 + c));
          } else if (kind === "refinaria") {
            // compressores graves, vapor e o rugido das tochas
            const t = (i / ctx.sampleRate) * 6.28318;
            d[i] = lo * 1.7 * (0.8 + 0.2 * Math.sin(t * 7)) + Math.sin(t * 48) * 0.06 + Math.sin(t * 95.5) * 0.03 + w * 0.018;
          } else {
            // mar grave em ondas, chuva e pingos
            if (Math.random() < 0.002) drop = 0.5 * Math.random();
            drop *= 0.985;
            d[i] = w * 0.1 + lo * 1.6 * swell + w * drop * 0.6;
          }
        }
      }
      const g = ctx.createGain();
      g.gain.value = metro ? 0.2 : 0.16;
      g.connect(this.master);
      const s = (this.amb = ctx.createBufferSource());
      s.buffer = b;
      s.loop = true;
      s.connect(g);
      s.start();
      let tick = 0;
      this._ambT = setInterval(
        () => {
          if (!window.__gameRunning || ctx.state !== "running") return;
          if (kind === "porto") this._horn();
          else if (kind === "artico") this._gust();
          else if (kind === "refinaria") this._steam();
          else if (++tick % 24 === 0) this._farTrain();
          else if (Math.random() < 0.6) this._drip();
        },
        { metro: 2200, porto: 70000, artico: 11000, refinaria: 9000 }[kind],
      );
    },
    _drip() {
      const ctx = this.ctx,
        t = ctx.currentTime,
        o = ctx.createOscillator(),
        g = ctx.createGain(),
        f = 900 + Math.random() * 900;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.7, t + 0.05);
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g);
      g.connect(this.reverbSend);
      o.start(t);
      o.stop(t + 0.1);
    },
    // ruído filtrado que cresce e some: rajada de vento ou escape de vapor
    _swell(type, f0, f1, dur, vol) {
      const ctx = this.ctx,
        t = ctx.currentTime,
        s = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain();
      s.buffer = this.buffers.fire;
      s.loop = true;
      f.type = type;
      f.Q.value = type === "bandpass" ? 3 : 0.7;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.5);
      f.frequency.exponentialRampToValueAtTime(f0, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f);
      f.connect(g);
      g.connect(this.master);
      s.start(t);
      s.stop(t + dur + 0.05);
    },
    _gust() {
      this._swell("bandpass", 260, 620 + Math.random() * 300, 5 + Math.random() * 3, 0.7);
    },
    _steam() {
      this._swell("highpass", 2600, 3600, 1.4 + Math.random() * 1.4, 0.16);
      if (Math.random() < 0.4) setTimeout(() => this.play("metal", 0.3, 0.35, 0.8), 900);
    },
    _farTrain() {
      const ctx = this.ctx,
        t = ctx.currentTime,
        s = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain();
      s.buffer = this.buffers.fire;
      s.loop = true;
      s.playbackRate.value = 0.35;
      f.type = "lowpass";
      f.frequency.value = 170;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.9, t + 3.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 9);
      s.connect(f);
      f.connect(g);
      g.connect(this.master);
      g.connect(this.reverbSend);
      s.start(t);
      s.stop(t + 9.1);
    },
    _horn() {
      const ctx = this.ctx,
        t = ctx.currentTime,
        g = ctx.createGain(),
        f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 420;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.14, t + 0.4);
      g.gain.setValueAtTime(0.14, t + 2.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
      f.connect(g);
      g.connect(this.master);
      g.connect(this.reverbSend);
      for (const hz of [73, 92.5, 110]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz;
        o.connect(f);
        o.start(t);
        o.stop(t + 3.7);
      }
    },
    // sons contínuos dos tambores com fogo do mapa
    setFires(list) {
      this.fires.forEach((s) => s.stop());
      this.fires = [];
      if (!this.ready) return;
      for (const pos of list) {
        const p = this.ctx.createPanner();
        p.distanceModel = "inverse";
        p.refDistance = 2;
        p.rolloffFactor = 2;
        p.setPosition(pos.x, pos.y, pos.z);
        p.connect(this.sfx);
        const { s } = this._src(this.buffers.fire, 0.9 + Math.random() * 0.2, 0.7, p);
        s.loop = true;
        s.start(0, Math.random() * 2);
        this.fires.push(s);
      }
    },
    _voice() {
      if (this._v !== undefined && this._v !== null) return this._v;
      const all = speechSynthesis
        .getVoices()
        .filter((v) => v.localService && /^pt/i.test(v.lang));
      return (this._v =
        all.find((v) => /daniel|ant[oô]nio|male/i.test(v.name) && !/female/i.test(v.name)) ||
        all[0] ||
        null);
    },
    talk(kind, pos, boss) {
      if (!this.ready || !this.voices) return;
      const now = performance.now(),
        k = TALK[kind];
      if (Math.random() > k || (k < 1 && now < this._talkAt)) return;
      const L = this.listenerPos || pos,
        d = Math.hypot(pos.x - L.x, pos.z - L.z);
      if (!boss && d > 45) return;
      this._talkAt = now + 4000 + Math.random() * 3000;
      this.play3D("radio", pos, 0.5, 1.2, { ref: 8 });
      const synth = window.speechSynthesis,
        v = synth && this._voice();
      if (!v) return; // sem voz em português instalada: fica só o chiado do rádio
      if (synth.speaking) {
        if (k < 2) return;
        synth.cancel();
      }
      const a = LINES[kind],
        u = new SpeechSynthesisUtterance(a[Math.floor(Math.random() * a.length)]);
      u.voice = v;
      u.lang = v.lang;
      u.pitch = boss ? 0 : 0.45 + Math.random() * 0.5;
      u.rate = boss ? 0.85 : 1.25 + Math.random() * 0.2;
      u.volume = boss ? 1 : Math.min(0.9, 9 / (d + 7));
      u.onend = () => this.play3D("radio", pos, 0.35, 1.5, { ref: 8 });
      synth.speak(u);
    },
    hush() {
      if (window.speechSynthesis) speechSynthesis.cancel();
    },

    // ── Sons do jogo ──
    weaponShot(idx, pos3D) {
      // 0 pistol, 1 smg, 2 rifle, 3 shotgun, 4 sniper, 5 launcher
      const names = [
        "shot_pistol",
        "shot_smg",
        "shot_rifle",
        "shot_shotgun",
        "shot_sniper",
        "shot_launcher",
      ];
      const layer = [
        ["gs_pistol", 1.0, 0.8],
        ["ar", 1.15, 0.5],
        ["ar", 0.92, 0.7],
        ["hvy1", 0.8, 0.9],
        ["gs_bp", 0.9, 0.9],
        ["hvy1", 0.55, 0.5],
      ][idx];
      const vols = [0.8, 0.7, 0.85, 1.0, 1.1, 0.9];
      const rate = [1.1, 1.05, 0.95, 0.85, 0.75, 0.9][idx];
      if (pos3D) {
        this.play3D(names[idx], pos3D, vols[idx] * 0.9, rate, { ref: 8 });
        if (this.buffers[layer[0]])
          this.play3D(layer[0], pos3D, layer[2] * 0.7, layer[1], { ref: 8 });
      } else {
        this.play(names[idx], vols[idx], rate, 0.35);
        if (this.buffers[layer[0]])
          this.play(layer[0], layer[2] * 0.7, layer[1], 0.3);
      }
    },
    enemyShot(type, pos) {
      this.weaponShot(type, pos);
    },
    dry() {
      this.play("click", 0.6, 0.8);
    },
    reload(idx, dur) {
      const rb =
        idx === 0
          ? "rl_pistol"
          : idx === 3
            ? "sg_cock"
            : idx === 4
              ? "rl_gun"
              : "rl_ar";
      if (this.buffers[rb]) {
        this.play(rb, 0.8, idx === 1 ? 1.1 : 1);
        return;
      }
      this.play("metal", 0.5, 0.8);
      setTimeout(() => this.play("click", 0.7, 0.7), dur * 380);
      setTimeout(() => this.play("metal", 0.7, 1.1), dur * 760);
    },
    // tom curto posicional; base dos avisos sonoros
    _tone(pos, type, f0, f1, dur, vol, ref) {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createPanner();
      p.refDistance = ref || 6;
      p.setPosition(pos.x, pos.y, pos.z);
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(p);
      p.connect(this.sfx);
      o.start(t);
      o.stop(t + dur + 0.02);
    },
    beep(pos) {
      this._tone(pos, "square", 1900, 1850, 0.06, 0.22, 5);
    },
    hum(pos) {
      const f = 150 + Math.random() * 14;
      this._tone(pos, "sawtooth", f, f * 1.04, 0.3, 0.05, 3);
    },
    growl(pos) {
      this._tone(pos, "sawtooth", 190, 70, 0.32, 0.4, 6);
      this._tone(pos, "square", 95, 48, 0.28, 0.22, 6);
    },
    clang(pos) {
      this.play3D("metal", pos, 0.9, 0.7, { ref: 6 });
      this._tone(pos, "triangle", 1400, 900, 0.12, 0.25, 6);
    },
    shatter(pos) {
      this.play3D("click", pos, 1, 1.9, { ref: 8 });
      this.play3D("explo_syn", pos, 0.45, 1.9, { ref: 8 });
    },
    throwAt(pos) {
      this.play3D("whiz", pos, 0.9, 0.6, { ref: 8 });
    },
    frost(pos) {
      this.play3D("explo_syn", pos, 0.9, 1.7, { ref: 16 });
      for (let i = 0; i < 5; i++) this._tone(pos, "sine", 2600 - i * 260, 1500 - i * 200, 0.5 + i * 0.1, 0.16, 14);
    },
    // jato de fogo contínuo
    flame(pos, dur) {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime, p = ctx.createPanner();
      p.refDistance = 9;
      p.setPosition(pos.x, pos.y, pos.z);
      p.connect(this.sfx);
      const { s, g } = this._src(this.buffers.fire, 0.6, 2.6, p);
      s.loop = true;
      g.gain.setValueAtTime(2.6, t + dur - 0.3);
      g.gain.linearRampToValueAtTime(0, t + dur);
      s.start();
      s.stop(t + dur);
    },
    bossWarn(pos) {
      this.play3D("shot_launcher", pos, 1.2, 0.45, { ref: 20 });
      this.play3D("thud", pos, 1.2, 0.5, { ref: 20 });
    },
    grenadeThrow() {
      this.play("whiz", 0.5, 0.7);
      this.play("click", 0.6, 1.3);
    },
    grenadeBounce(pos) {
      this.play3D("metal", pos, 0.45, 0.8, { ref: 5 });
    },
    buy() {
      this.play("pick", 0.5, 1.3);
      this.play("metal", 0.35, 1.4);
    },
    kill(head) {
      this.play("hit", 0.9, head ? 1.9 : 0.55);
    },
    switchWeapon() {
      this.play("metal", 0.4, 1.2);
    },
    step(vol) {
      const k = "fs" + (1 + Math.floor(Math.random() * 4));
      this.play(
        this.buffers[k] ? k : "step1",
        vol * (this.buffers[k] ? 1.6 : 1),
        0.92 + Math.random() * 0.2,
      );
    },
    land() {
      this.play("thud", 0.7, 1);
    },
    explosion(pos) {
      const b = Math.random() < 0.5 ? "boom1" : "boom2";
      if (pos) {
        this.play3D("explo_syn", pos, 1.2, 1, { ref: 14 });
        if (this.buffers[b]) this.play3D(b, pos, 0.9, 0.9, { ref: 14 });
      } else {
        this.play("explo_syn", 1.0);
        this.play(b, 0.8);
      }
    },
    enemyDie(pos) {
      this.play3D("thud", pos, 0.6, 0.7);
      const d = Math.random() < 0.5 ? "death1" : "death2";
      if (this.buffers[d]) {
        this.play3D(d, pos, 0.9, 0.95 + Math.random() * 0.1, { ref: 6 });
        setTimeout(
          () =>
            this.buffers.body && this.play3D("body", pos, 0.7, 1, { ref: 5 }),
          350,
        );
      }
    },
    enemyPain(pos) {
      const k = "pain" + (1 + Math.floor(Math.random() * 3));
      if (this.buffers[k])
        this.play3D(k, pos, 0.55, 0.95 + Math.random() * 0.1, { ref: 6 });
    },
    impact(pos) {
      this.play3D("click", pos, 0.5, 0.6 + Math.random() * 0.4, { ref: 4 });
    },
    whiz(pos) {
      this.play3D("whiz", pos, 0.35, 1.2 + Math.random() * 0.8, { ref: 2 });
    },
    hitMarker(head) {
      this.play("hit", head ? 0.9 : 0.5, head ? 1.4 : 1);
    },
    pickup() {
      this.play("pick", 0.6, 1);
    },
    // dano recebido — mantém o "thump" sintetizado do jogo original
    playHit() {
      if (!this.ready) return;
      const ctx = this.ctx,
        t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(1.0, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g);
      g.connect(this.sfx);
      o.start(t);
      o.stop(t + 0.24);
      this.play("hit", 0.7, 0.7);
    },
    _startWind() {
      const ctx = this.ctx,
        n = ctx.sampleRate * 4,
        b = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c);
        let y = 0;
        for (let i = 0; i < n; i++) {
          y += (Math.random() * 2 - 1 - y) * 0.02;
          d[i] = y * 3;
        }
      }
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 500;
      f.Q.value = 0.5;
      const g = ctx.createGain();
      g.gain.value = 0.12;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.12;
      const lg = ctx.createGain();
      lg.gain.value = 0.06;
      lfo.connect(lg);
      lg.connect(g.gain);
      lfo.start();
      s.connect(f);
      f.connect(g);
      s.start();
      // volume à parte: a oscilação acima atua direto no ganho de g
      this.wind = ctx.createGain();
      g.connect(this.wind);
      this.wind.connect(this.master);
    },
  };
  window.GameAudio = Audio;
})();
