// ═══════════════════════════════════════════════════════════
// MÚSICA — trilha gerada por código (sem arquivos): camadas entram conforme a intensidade do combate
// Modo frígio dominante em Ré; intensidade 0 (calmo) a 1 (auge)
// ═══════════════════════════════════════════════════════════
(function () {
  "use strict";
  const SCALE = [0, 1, 4, 5, 7, 8, 10, 12, 13, 16];
  const ROOTS = [0, 0, 1, -2]; // um acorde por compasso
  const BASS = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
  const hz = (n) => 73.42 * Math.pow(2, n / 12);

  class Music {
    constructor(ctx, dest) {
      this.ctx = ctx;
      this.level = 0;
      this.target = 0;
      this.boss = false;
      this.step = 0;
      this.next = 0;
      this.out = ctx.createGain();
      this.lp = ctx.createBiquadFilter();
      this.lp.type = "lowpass";
      this.lp.frequency.value = 18000;
      this.out.connect(this.lp);
      this.lp.connect(dest);
      const n = Math.floor(ctx.sampleRate * 0.5), b = (this.noise = ctx.createBuffer(1, n, ctx.sampleRate)), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.phrase = this._newPhrase();
    }
    _newPhrase() {
      const p = [];
      let i = 4;
      for (let s = 0; s < 32; s++) {
        i = Math.max(0, Math.min(SCALE.length - 1, i + Math.floor(Math.random() * 5) - 2));
        p.push(Math.random() < (s % 4 === 0 ? 0.75 : s % 2 ? 0.22 : 0.45) ? SCALE[i] : null);
      }
      return p;
    }
    set(intensity, boss) {
      this.target = intensity;
      this.boss = !!boss;
    }
    muffle(on) {
      this.lp.frequency.setTargetAtTime(on ? 420 : 18000, this.ctx.currentTime, 0.15);
    }
    // agenda as notas dos próximos instantes; chamar com frequência
    tick(ahead) {
      const t = this.ctx.currentTime, end = t + (ahead || 0.25);
      if (this.next < t) this.next = t + 0.05; // aba ficou em segundo plano: retoma sem atropelar
      while (this.next < end) {
        this.level += (this.target - this.level) * (this.target > this.level ? 0.12 : 0.035);
        this._play(this.step, this.next, this.level);
        this.next += 60 / (this.boss ? 126 : 104) / 4;
        this.step = (this.step + 1) % 128;
      }
    }

    _env(t, a, peak, dur) {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(this.out);
      return g;
    }
    _filter(type, f, q, to) {
      const n = this.ctx.createBiquadFilter();
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      n.connect(to);
      return n;
    }
    _osc(type, f, t, dur, to, detune) {
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (detune) o.detune.value = detune;
      o.connect(to);
      o.start(t);
      o.stop(t + dur + 0.05);
      return o;
    }
    _hit(t, dur, peak, type, f, q) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.noise;
      s.connect(this._filter(type, f, q, this._env(t, 0.002, peak, dur)));
      s.start(t, Math.random() * 0.2, dur + 0.05);
    }
    _drum(t, f0, f1, dur, peak) {
      this._osc("sine", f0, t, dur, this._env(t, 0.003, peak, dur)).frequency.exponentialRampToValueAtTime(f1, t + dur * 0.5);
    }

    _play(step, t, I) {
      const s = step % 16, bar = Math.floor(step / 16) % 4, root = ROOTS[bar], beat = 60 / (this.boss ? 126 : 104);
      if (step === 0) this.phrase = this._newPhrase();
      if (s === 0) {
        // base sustentada
        const len = beat * 4.2, g = this._env(t, 0.5, 0.05 + 0.03 * I, len), f = this._filter("lowpass", 260 + 1100 * I, 0.8, g);
        for (const [n, d] of [[0, -7], [0, 6], [7, 3], [12, -4]]) this._osc("sawtooth", hz(root + n), t, len, f, d);
        if (this.boss) {
          const b = this._env(t, 0.02, 0.13, beat * 1.6), bf = this._filter("lowpass", 900, 2, b);
          for (const n of [0, 1, 12]) this._osc("sawtooth", hz(root - 12 + n), t, beat * 1.6, bf, n * 3);
        }
      }
      if (I > 0.22 && BASS[s]) {
        const g = this._env(t, 0.008, 0.1 + 0.12 * I, beat * 0.42), f = this._filter("lowpass", 180 + 700 * I, 4, g);
        const n = root - 12 + (I > 0.6 && s % 8 === 3 ? 12 : 0);
        this._osc("sawtooth", hz(n), t, beat * 0.42, f);
        this._osc("square", hz(n), t, beat * 0.42, f, 8);
      }
      // percussão de mão, presente já nos momentos calmos
      if (I > 0.12 && [3, 6, 10, 12, 14].includes(s)) this._hit(t, 0.07, 0.05 + 0.05 * I, "bandpass", s === 6 || s === 14 ? 2600 : 1700, 5);
      if (I > 0.12 && (s === 0 || s === 8)) this._drum(t, 170, 85, 0.22, 0.1 + 0.05 * I);
      if (I > 0.32 && (s % 8 === 0 || (I > 0.62 && s % 4 === 0) || (I > 0.5 && s === 10))) this._drum(t, 150, 42, 0.26, 0.34);
      if (I > 0.5 && (s === 4 || s === 12)) {
        this._hit(t, 0.17, 0.17, "highpass", 1400, 0.7);
        this._drum(t, 240, 150, 0.1, 0.12);
      }
      if (I > 0.45 && (I > 0.75 || s % 4 === 2)) this._hit(t, 0.045, s % 4 === 2 ? 0.075 : 0.035, "highpass", 7500, 0.7);
      // melodia dedilhada
      const n = this.phrase[step % 32];
      if (n !== null && (I > 0.4 || s % 4 === 0)) {
        const g = this._env(t, 0.006, 0.055 + 0.03 * I, 0.5), f = this._filter("lowpass", 900 + 2600 * I, 3, g);
        this._osc("triangle", hz(12 + n), t, 0.5, f);
        this._osc("sawtooth", hz(12 + n), t, 0.3, f, 5);
      }
    }
  }
  window.Music = Music;
})();
