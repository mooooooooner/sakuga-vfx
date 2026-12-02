// Lightweight procedural Web Audio synthesizer for crisp anime fishing sound effects.
// Zero external audio files needed; auto-unlocks cleanly on first user interaction.

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  setMuted(m) {
    this.muted = !!m;
  }

  _ensure() {
    if (this.muted) return null;
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      try {
        this.ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone({ type = 'triangle', f0 = 440, f1 = 440, dur = 0.12, gain = 0.12, delay = 0 } = {}) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.14, gain = 0.08, cutoff = 1400, delay = 0 } = {}) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  cast() {
    this._tone({ type: 'sine', f0: 280, f1: 760, dur: 0.14, gain: 0.08 });
    this._noise({ dur: 0.1, gain: 0.04, cutoff: 2200 });
  }

  plop() {
    this._tone({ type: 'sine', f0: 420, f1: 180, dur: 0.09, gain: 0.09 });
    this._tone({ type: 'sine', f0: 240, f1: 580, dur: 0.11, gain: 0.07, delay: 0.05 });
  }

  bite() {
    this._tone({ type: 'triangle', f0: 660, f1: 880, dur: 0.08, gain: 0.11 });
    this._tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.11, gain: 0.11, delay: 0.07 });
  }

  catch(tier = 1) {
    if (tier <= 1) {
      this._tone({ type: 'triangle', f0: 523, f1: 659, dur: 0.09, gain: 0.1 });
      this._tone({ type: 'triangle', f0: 784, f1: 1046, dur: 0.14, gain: 0.1, delay: 0.07 });
    } else if (tier === 2) {
      [523, 659, 784, 1046].forEach((f, i) =>
        this._tone({ type: 'triangle', f0: f, f1: f * 1.03, dur: 0.13, gain: 0.11, delay: i * 0.055 }));
    } else if (tier === 3) {
      this._noise({ dur: 0.18, gain: 0.09, cutoff: 900 });
      [440, 554, 659, 880, 1108].forEach((f, i) =>
        this._tone({ type: 'sawtooth', f0: f, f1: f, dur: 0.16, gain: 0.07, delay: i * 0.05 }));
    } else {
      // Mythic / Eldritch impact boom + celestial arpeggio
      this._tone({ type: 'sawtooth', f0: 140, f1: 48, dur: 0.34, gain: 0.15 });
      this._noise({ dur: 0.24, gain: 0.11, cutoff: 650 });
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) =>
        this._tone({ type: 'triangle', f0: f, f1: f * 1.04, dur: 0.22, gain: 0.1, delay: 0.06 + i * 0.055 }));
    }
  }

  chestDrop() {
    [587, 740, 880, 1175].forEach((f, i) =>
      this._tone({ type: 'sine', f0: f, f1: f, dur: 0.16, gain: 0.1, delay: i * 0.06 }));
  }

  chestOpen(isHigh = false) {
    this._tone({ type: 'triangle', f0: 220, f1: 660, dur: 0.16, gain: 0.12 });
    this._noise({ dur: 0.15, gain: 0.08, cutoff: 1800, delay: 0.06 });
    const chord = isHigh ? [523, 659, 784, 1046, 1318] : [440, 554, 659, 880];
    chord.forEach((f, i) =>
      this._tone({ type: 'triangle', f0: f, f1: f, dur: 0.24, gain: 0.1, delay: 0.08 + i * 0.045 }));
  }

  pat(combo = 1) {
    const base = 480 + Math.min(combo, 6) * 65;
    this._tone({ type: 'sine', f0: base, f1: base * 1.28, dur: 0.09, gain: 0.1 });
  }

  fever() {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      this._tone({ type: 'square', f0: f, f1: f * 1.02, dur: 0.14, gain: 0.06, delay: i * 0.045 }));
  }

  slash() {
    this._noise({ dur: 0.12, gain: 0.1, cutoff: 3400 });
    this._tone({ type: 'sawtooth', f0: 1200, f1: 260, dur: 0.11, gain: 0.08 });
  }

  cannon() {
    this._tone({ type: 'sawtooth', f0: 160, f1: 42, dur: 0.28, gain: 0.16 });
    this._noise({ dur: 0.22, gain: 0.12, cutoff: 500 });
  }

  zap() {
    this._tone({ type: 'sawtooth', f0: 980, f1: 320, dur: 0.07, gain: 0.08 });
    this._tone({ type: 'square', f0: 1420, f1: 480, dur: 0.08, gain: 0.06, delay: 0.04 });
  }

  upgrade() {
    this._tone({ type: 'triangle', f0: 520, f1: 780, dur: 0.09, gain: 0.1 });
    this._tone({ type: 'triangle', f0: 780, f1: 1170, dur: 0.15, gain: 0.1, delay: 0.07 });
  }

  uiClick() {
    this._tone({ type: 'sine', f0: 620, f1: 740, dur: 0.045, gain: 0.06 });
  }
}

export const sfxAudio = new SoundEngine();
