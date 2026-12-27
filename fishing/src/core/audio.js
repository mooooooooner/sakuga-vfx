// Lightweight procedural Web Audio synthesizer for crisp anime fishing sound effects.
// Zero external audio files needed; auto-unlocks cleanly on first user interaction.

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.comp = null;
    this.noiseBuf = null;
    this.muted = false;
    this.unlocked = false;
    this._activeVoices = 0;
    this._maxVoices = 24;
    this._lastPlayAt = new Map();

    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.unlocked = true;
        if (!this.muted) this._ensure();
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
      };
      window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
      window.addEventListener('keydown', unlock, { capture: true, passive: true });
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      try {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setValueAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime);
      } catch { /* ignore */ }
    }
  }

  _canPlay(key, minGapMs = 45) {
    if (this.muted || !this.unlocked || this._activeVoices >= this._maxVoices) return false;
    const now = performance.now();
    const prev = this._lastPlayAt.get(key) || 0;
    if (now - prev < minGapMs) return false;
    this._lastPlayAt.set(key, now);
    return true;
  }

  _ensure() {
    if (this.muted || !this.unlocked) return null;
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.78;
        this.comp = this.ctx.createDynamicsCompressor();
        this.comp.threshold.value = -14;
        this.comp.knee.value = 18;
        this.comp.ratio.value = 6;
        this.comp.attack.value = 0.004;
        this.comp.release.value = 0.14;
        this.master.connect(this.comp).connect(this.ctx.destination);

        // Pre-bake reusable 1s white noise buffer (zero per-SFX heap allocation!)
        const sr = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, sr, sr);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < sr; i++) data[i] = Math.random() * 2 - 1;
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
    if (!ctx || !this.master || this._activeVoices >= this._maxVoices) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    this._activeVoices++;
    osc.onended = () => { this._activeVoices = Math.max(0, this._activeVoices - 1); };
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.14, gain = 0.08, cutoff = 1400, delay = 0 } = {}) {
    const ctx = this._ensure();
    if (!ctx || !this.master || !this.noiseBuf || this._activeVoices >= this._maxVoices) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const maxOffset = Math.max(0, this.noiseBuf.duration - dur - 0.02);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    this._activeVoices++;
    src.onended = () => { this._activeVoices = Math.max(0, this._activeVoices - 1); };
    src.start(t0, Math.random() * maxOffset, dur + 0.01);
  }

  cast() {
    if (!this._canPlay('cast', 80)) return;
    this._tone({ type: 'sine', f0: 280, f1: 760, dur: 0.14, gain: 0.08 });
    this._noise({ dur: 0.1, gain: 0.04, cutoff: 2200 });
  }

  plop() {
    if (!this._canPlay('plop', 80)) return;
    this._tone({ type: 'sine', f0: 420, f1: 180, dur: 0.09, gain: 0.09 });
    this._tone({ type: 'sine', f0: 240, f1: 580, dur: 0.11, gain: 0.07, delay: 0.05 });
  }

  bite() {
    if (!this._canPlay('bite', 90)) return;
    this._tone({ type: 'triangle', f0: 660, f1: 880, dur: 0.08, gain: 0.11 });
    this._tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.11, gain: 0.11, delay: 0.07 });
  }

  catch(tier = 1) {
    if (!this._canPlay('catch', 65)) return;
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
    if (!this._canPlay('chestDrop', 120)) return;
    [587, 740, 880, 1175].forEach((f, i) =>
      this._tone({ type: 'sine', f0: f, f1: f, dur: 0.16, gain: 0.1, delay: i * 0.06 }));
  }

  chestOpen(isHigh = false) {
    if (!this._canPlay('chestOpen', 90)) return;
    this._tone({ type: 'triangle', f0: 220, f1: 660, dur: 0.16, gain: 0.12 });
    this._noise({ dur: 0.15, gain: 0.08, cutoff: 1800, delay: 0.06 });
    const chord = isHigh ? [523, 659, 784, 1046, 1318] : [440, 554, 659, 880];
    chord.forEach((f, i) =>
      this._tone({ type: 'triangle', f0: f, f1: f, dur: 0.24, gain: 0.1, delay: 0.08 + i * 0.045 }));
  }

  pat(combo = 1) {
    if (!this._canPlay('pat', 60)) return;
    const base = 480 + Math.min(combo, 6) * 65;
    this._tone({ type: 'sine', f0: base, f1: base * 1.28, dur: 0.09, gain: 0.1 });
  }

  fever() {
    if (!this._canPlay('fever', 250)) return;
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      this._tone({ type: 'square', f0: f, f1: f * 1.02, dur: 0.14, gain: 0.06, delay: i * 0.045 }));
  }

  slash() {
    if (!this._canPlay('slash', 85)) return;
    this._noise({ dur: 0.12, gain: 0.1, cutoff: 3400 });
    this._tone({ type: 'sawtooth', f0: 1200, f1: 260, dur: 0.11, gain: 0.08 });
  }

  cannon() {
    if (!this._canPlay('cannon', 120)) return;
    this._tone({ type: 'sawtooth', f0: 160, f1: 42, dur: 0.28, gain: 0.16 });
    this._noise({ dur: 0.22, gain: 0.12, cutoff: 500 });
  }

  zap() {
    if (!this._canPlay('zap', 80)) return;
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

  spotTransition(spotIndex = 1) {
    // Unique dimensional sweep chord per world!
    const roots = [392, 330, 196, 440, 294, 165];
    const r = roots[(Math.max(1, spotIndex) - 1) % roots.length];
    this._noise({ dur: 0.24, gain: 0.06, cutoff: spotIndex >= 4 ? 2600 : 1200 });
    this._tone({ type: 'sine', f0: r * 0.75, f1: r * 1.5, dur: 0.24, gain: 0.09 });
    this._tone({ type: 'triangle', f0: r, f1: r * 2, dur: 0.22, gain: 0.07, delay: 0.14 });
    this._tone({ type: 'triangle', f0: r * 1.5, f1: r * 2.5, dur: 0.28, gain: 0.06, delay: 0.24 });
  }

  baitEquip(baitId = 'bait_giant') {
    if (baitId === 'bait_turbo') {
      this._tone({ type: 'sawtooth', f0: 360, f1: 1180, dur: 0.16, gain: 0.06 });
      this._noise({ dur: 0.12, gain: 0.05, cutoff: 3200 });
    } else if (baitId === 'bait_mutant') {
      [520, 740, 990, 1280].forEach((f, i) =>
        this._tone({ type: 'sine', f0: f, f1: f * 1.15, dur: 0.1, gain: 0.06, delay: i * 0.035 }));
    } else if (baitId === 'bait_chest') {
      [784, 1046, 1318].forEach((f, i) =>
        this._tone({ type: 'triangle', f0: f, f1: f, dur: 0.13, gain: 0.08, delay: i * 0.04 }));
    } else {
      this._tone({ type: 'triangle', f0: 300, f1: 580, dur: 0.15, gain: 0.09 });
      this._tone({ type: 'sine', f0: 600, f1: 900, dur: 0.14, gain: 0.07, delay: 0.07 });
    }
  }

  transform(character = 'neko') {
    if (character === 'mecha') {
      this._tone({ type: 'square', f0: 220, f1: 880, dur: 0.12, gain: 0.05 });
      this._tone({ type: 'sawtooth', f0: 660, f1: 1320, dur: 0.16, gain: 0.05, delay: 0.08 });
    } else {
      [587, 880, 1175].forEach((f, i) =>
        this._tone({ type: 'sine', f0: f, f1: f * 1.06, dur: 0.12, gain: 0.08, delay: i * 0.04 }));
    }
  }

  setTierUp() {
    [523, 659, 784, 1046, 1568].forEach((f, i) =>
      this._tone({ type: 'triangle', f0: f, f1: f, dur: 0.18, gain: 0.09, delay: i * 0.045 }));
  }

  quantumLeap() {
    [440, 880, 660, 1320, 1760].forEach((f, i) =>
      this._tone({ type: 'sine', f0: f, f1: f * 1.08, dur: 0.12, gain: 0.07, delay: i * 0.035 }));
  }

  eldritchMutate() {
    this._tone({ type: 'sawtooth', f0: 190, f1: 92, dur: 0.36, gain: 0.1 });
    this._tone({ type: 'triangle', f0: 311, f1: 146, dur: 0.3, gain: 0.08, delay: 0.06 });
    this._noise({ dur: 0.22, gain: 0.07, cutoff: 480 });
  }

  riftOpen() {
    this._tone({ type: 'sawtooth', f0: 120, f1: 420, dur: 0.28, gain: 0.09 });
    this._noise({ dur: 0.22, gain: 0.08, cutoff: 1100, delay: 0.08 });
  }

  chainHook() {
    [600, 800, 1000, 1200].forEach((f, i) =>
      this._tone({ type: 'triangle', f0: f, f1: f * 1.05, dur: 0.08, gain: 0.08, delay: i * 0.03 }));
  }

  chestShake() {
    this._tone({ type: 'triangle', f0: 180, f1: 110, dur: 0.06, gain: 0.07 });
  }
}

export const sfxAudio = new SoundEngine();
