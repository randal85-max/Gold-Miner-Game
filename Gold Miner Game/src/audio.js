/* ===== audio.js : every sound is synthesised with WebAudio, so there are no asset files. ===== */
GM.Audio = {
  ctx: null, master: null, musicGain: null, sfxGain: null, settings: { music: true, sfx: true, volume: 0.7 },
  timer: null, step: 0, next: 0, noiseBuf: null, log: [],

  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain(); this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.connect(this.master);
      const n = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, n, n);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.apply(this.settings);
      this.next = this.ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.schedule(), 80);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
  apply(s) {
    this.settings = s;
    if (!this.ctx) return;
    this.master.gain.value = s.volume;
    this.musicGain.gain.value = s.music ? 0.22 : 0;
    this.sfxGain.gain.value = s.sfx ? 0.55 : 0;
  },
  tone(freq, dur, type, vol, when, slide, bus) {
    if (!this.ctx) return;
    const t = when || this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, vol, freq, when, bus) {
    if (!this.ctx) return;
    const t = when || this.ctx.currentTime;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus || this.sfxGain);
    s.start(t); s.stop(t + dur);
  },
  play(name) {
    this.log.push(name); if (this.log.length > 60) this.log.shift();
    if (!this.ctx || !this.settings.sfx) return;
    const t = this.ctx.currentTime;
    const seq = (notes, gap, type, vol, len) => notes.forEach((n, i) => this.tone(n, len || 0.14, type, vol, t + i * gap));
    switch (name) {
      case 'release': this.tone(520, 0.22, 'sawtooth', 0.18, t, 150); break;
      case 'rope': this.noise(0.045, 0.18, 2200); this.tone(120, 0.04, 'square', 0.07); break;
      case 'grab': this.tone(190, 0.1, 'square', 0.25, t, 90); break;
      case 'gold': seq([784, 988, 1319], 0.07, 'square', 0.2); break;
      case 'diamond': seq([1319, 1661, 1976, 2637], 0.06, 'triangle', 0.35, 0.25); break;
      case 'junk': this.tone(180, 0.18, 'triangle', 0.3, t, 110); break;
      case 'explosion': this.noise(0.7, 0.9, 900); this.tone(95, 0.5, 'sine', 0.6, t, 30); break;
      case 'win': seq([523, 659, 784, 1047, 784, 1047], 0.12, 'square', 0.22, 0.2); break;
      case 'lose': seq([392, 330, 262, 196], 0.24, 'sawtooth', 0.18, 0.32); break;
      case 'click': this.tone(660, 0.06, 'square', 0.16, t, 880); break;
      case 'buy': seq([880, 1175], 0.08, 'square', 0.2); break;
      case 'deny': this.tone(140, 0.16, 'square', 0.2); break;
      case 'potion': seq([330, 415, 523, 659], 0.05, 'triangle', 0.3); break;
      case 'tick': this.tone(1000, 0.05, 'square', 0.14); break;
      case 'badge': seq([659, 880, 1109], 0.1, 'triangle', 0.3, 0.3); break;
    }
  },
  /* A 16-step western shuffle, scheduled slightly ahead of the clock. */
  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    const beat = 0.155;
    const roots = [110, 110, 146.8, 110, 164.8, 146.8, 110, 164.8];
    const lead = [0, 4, 7, 9, 7, 4, 0, -5, 0, 4, 7, 12, 9, 7, 4, 2];
    while (this.next < c.currentTime + 0.25) {
      const s = this.step % 16, bar = Math.floor(this.step / 16) % 8, root = roots[bar];
      if (this.settings.music) {
        if (s % 4 === 0) this.tone(root, beat * 1.8, 'triangle', 0.55, this.next, null, this.musicGain);
        if (s % 4 === 2) this.tone(root * 1.5, beat * 1.4, 'triangle', 0.4, this.next, null, this.musicGain);
        if (s % 2 === 0 && (bar % 4 !== 3 || s < 12)) this.tone(root * 4 * Math.pow(2, lead[(s + bar * 2) % 16] / 12), beat * 1.1, 'square', 0.09, this.next, null, this.musicGain);
        if (s % 2 === 1) this.noise(0.04, 0.12, 7000, this.next, this.musicGain);
      }
      this.next += beat; this.step++;
    }
  }
};
