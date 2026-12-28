// Every sound is synthesized. The audio context starts on the first click or key press.
(function (QS) {
  'use strict';
  class Sound {
    constructor(set) { this.set = set; this.ac = null; this.want = 0.15; }
    start() {
      if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume().catch(() => {}); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try {
        const a = this.ac = new AC();
        this.out = a.createDynamicsCompressor(); this.out.connect(a.destination);
        this.fx = a.createGain(); this.fx.connect(this.out); this.mus = a.createGain(); this.mus.connect(this.out);
        const n = a.sampleRate * 2, b = this.noise = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        // Crowd: two filtered noise beds, a low murmur and a brighter roar that follows the excitement.
        const bed = (f, q) => { const s = a.createBufferSource(); s.buffer = b; s.loop = true; const fl = a.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; const g = a.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.fx); s.start(0, Math.random()); return g; };
        this.low = bed(420, 0.7); this.roar = bed(1100, 0.6);
        this.volumes();
      } catch (e) { this.ac = null; }
    }
    volumes() { if (!this.ac) return; this.fx.gain.value = this.set.sfx; this.mus.gain.value = this.set.music * 0.5; }
    crowd(level) {
      if (!this.ac) return; const t = this.ac.currentTime;
      this.low.gain.setTargetAtTime(0.03 + level * 0.09, t, 0.25); this.roar.gain.setTargetAtTime(Math.max(0, level - 0.2) * 0.2, t, 0.18);
    }
    quiet(q) { if (this.ac) { if (q) this.ac.suspend().catch(() => {}); else this.ac.resume().catch(() => {}); } }
    tone(f, f2, len, type, vol, when, bus) {
      const a = this.ac; if (!a) return; const t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g); g.connect(bus || this.fx); o.start(t); o.stop(t + len + 0.02);
    }
    hiss(f, f2, len, vol, q, when, bus) {
      const a = this.ac; if (!a) return; const t = a.currentTime + (when || 0), s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
      s.buffer = this.noise; fl.type = 'bandpass'; fl.Q.value = q || 1; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f2, t + len);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(fl); fl.connect(g); g.connect(bus || this.fx); s.start(t, Math.random()); s.stop(t + len + 0.02);
    }
    play(n, v) {
      if (!this.ac) return; v = v == null ? 1 : v;
      switch (n) {
        case 'click': this.tone(520, 380, 0.05, 'square', 0.05); break;
        case 'pass': this.tone(210, 95, 0.07, 'sine', 0.36 * v); this.hiss(1500, 500, 0.04, 0.16 * v, 1); break;
        case 'lob': this.tone(170, 70, 0.1, 'sine', 0.45); this.hiss(500, 1800, 0.22, 0.1, 1.4); break;
        case 'shot': this.tone(185, 42, 0.17, 'sine', 0.75 * v); this.hiss(2200, 260, 0.09, 0.45 * v, 0.7); break;
        case 'iron': this.tone(120, 30, 0.5, 'sine', 0.7); this.tone(740, 700, 0.5, 'triangle', 0.14); this.tone(1110, 1040, 0.42, 'triangle', 0.09); this.hiss(400, 4200, 0.4, 0.3, 1.1); break;
        case 'touch': this.tone(260, 150, 0.04, 'sine', 0.12 * v); break;
        case 'bounce': this.tone(150, 80, 0.06, 'sine', 0.18 * v); break;
        case 'tackle': this.hiss(1100, 200, 0.12, 0.4, 0.7); this.tone(120, 50, 0.1, 'sine', 0.35); break;
        case 'slide': this.hiss(900, 350, 0.34, 0.2, 0.8); break;
        case 'skill': this.hiss(700, 3000, 0.2, 0.15, 2.4); break;
        case 'step': this.hiss(300, 160, 0.03, 0.03 * v, 1); break;
        case 'save': this.hiss(900, 240, 0.12, 0.6, 0.6); this.tone(160, 60, 0.13, 'sine', 0.4); break;
        case 'post': this.tone(880, 860, 0.7, 'triangle', 0.3); this.tone(1430, 1400, 0.5, 'sine', 0.16); this.tone(2210, 2180, 0.3, 'sine', 0.08); break;
        case 'net': this.hiss(2600, 700, 0.3, 0.34, 0.6); break;
        case 'ooh': this.hiss(520, 330, 0.9, 0.4, 1.6); break;
        case 'whistle': this.pip(0, v > 1 ? 0.5 : 0.22); break;
        case 'full': this.pip(0, 0.16); this.pip(0.24, 0.16); this.pip(0.5, 0.7); break;
        case 'goal': [[523, 0], [523, 0.12], [659, 0.24], [784, 0.4], [659, 0.62], [784, 0.76], [1047, 0.95]].forEach(([f, t]) => { this.tone(f, f, 0.26, 'square', 0.07, t); this.tone(f / 2, f / 2, 0.26, 'triangle', 0.14, t); }); this.hiss(700, 1200, 2.4, 0.5, 0.4); break;
        case 'bad': [330, 277, 220].forEach((f, i) => this.tone(f, f * 0.97, 0.22, 'triangle', 0.14, i * 0.15)); break;
        case 'good': [392, 523, 659].forEach((f, i) => this.tone(f, f, 0.14, 'square', 0.06, i * 0.08)); break;
        case 'boom': this.tone(90, 30, 0.5, 'sine', 0.35); this.hiss(2600, 300, 0.7, 0.13, 0.5); break;
        case 'award': [659, 784, 988, 1319].forEach((f, i) => this.tone(f, f, 0.18, 'triangle', 0.13, i * 0.07)); break;
        case 'heart': this.tone(62, 40, 0.14, 'sine', 0.6); this.tone(56, 38, 0.14, 'sine', 0.45, 0.2); break;
      }
    }
    pip(w, len) { this.tone(2350, 2310, len, 'square', 0.035, w); this.tone(2480, 2440, len, 'sine', 0.05, w); }
    // Terrace claps and drum: clap, clap, clap-clap-clap, while the home side presses.
    chant(on) {
      if (!this.ac || !on) { this.cb = null; return; } const t = this.ac.currentTime; if (this.cb == null || this.cn < t - 1) { this.cb = 0; this.cn = t + 0.1; }
      while (this.cn < t + 0.2) { const i = this.cb % 32, w = this.cn - t; if ([0, 4, 8, 10, 12, 16, 18, 20, 22, 26, 28].includes(i)) { this.hiss(1500, 900, 0.07, 0.17, 0.9, w); this.hiss(1900, 1100, 0.05, 0.09, 1.2, w + 0.012); } if (i % 8 === 0) this.tone(105, 60, 0.16, 'sine', 0.25, w); this.cb++; this.cn += 0.125; }
    }
    // Menu tune: a small terrace-anthem loop, scheduled a beat ahead.
    music(on) {
      if (!on || !this.ac || this.set.music <= 0) { this.beat = null; return; }
      const a = this.ac, len = 0.142;
      if (this.beat == null) { this.beat = 0; this.next = a.currentTime + 0.05; }
      if (this.next < a.currentTime - 0.5) this.next = a.currentTime + 0.05;
      const bass = [110, 110, 87, 87, 131, 131, 98, 98], lead = [440, 0, 523, 0, 659, 0, 523, 659, 698, 0, 659, 523, 440, 0, 0, 0, 523, 0, 659, 0, 784, 0, 659, 784, 740, 0, 587, 0, 494, 0, 587, 0];
      while (this.next < a.currentTime + 0.2) {
        const i = this.beat % 64, w = this.next - a.currentTime, r = bass[(i >> 3) % 8];
        if (i % 4 === 0) this.tone(r, r, 0.2, 'triangle', 0.3, w, this.mus); if (i % 4 === 2) this.tone(r * 1.5, r * 1.5, 0.14, 'triangle', 0.2, w, this.mus);
        const l = lead[i % 32]; if (l && (i < 32 || i % 2 === 0)) this.tone(l, l, 0.15, 'square', 0.055, w, this.mus);
        if (i % 4 === 2 || i % 16 > 12) this.hiss(3200, 1800, 0.06, 0.16, 0.7, w, this.mus); if (i % 8 === 0) this.tone(120, 45, 0.12, 'sine', 0.4, w, this.mus);
        this.beat++; this.next += len;
      }
    }
  }
  QS.Sound = Sound;
})(globalThis.QS);
