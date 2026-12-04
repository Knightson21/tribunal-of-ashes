// ============================================================================
// Procedural Offline Web Audio SFX Engine (Zero External Audio Files)
// Synthesizes warm, tactile dark-fantasy RPG sounds using Web Audio API.
// ============================================================================

export class SfxEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, endFreq, duration, type = 'triangle', gainVal = 0.12, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise(duration, filterFreq = 1200, filterQ = 1.2, gainVal = 0.12, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(filterQ, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  select() {
    this.playTone(460, 580, 0.065, 'triangle', 0.075);
  }

  move() {
    this.playNoise(0.06, 420, 1.8, 0.07, 0);
    this.playNoise(0.055, 500, 1.8, 0.06, 0.075);
  }

  slash(isCrit = false) {
    this.playNoise(0.14, isCrit ? 2200 : 1550, 1.4, isCrit ? 0.18 : 0.12, 0);
    this.playTone(isCrit ? 620 : 320, isCrit ? 190 : 130, 0.16, 'sawtooth', isCrit ? 0.1 : 0.06, 0.01);
    if (isCrit) {
      // Resonant bronze crit ring
      this.playTone(880, 860, 0.36, 'sine', 0.13, 0.02);
      this.playTone(1320, 1290, 0.28, 'triangle', 0.08, 0.03);
    }
  }

  bow() {
    this.playTone(540, 210, 0.11, 'triangle', 0.09, 0);
    this.playNoise(0.09, 2600, 2.2, 0.08, 0.03);
  }

  magic(isSkill = false) {
    this.playNoise(isSkill ? 0.28 : 0.18, 820, 1.1, isSkill ? 0.16 : 0.11, 0);
    this.playTone(260, isSkill ? 680 : 480, isSkill ? 0.26 : 0.16, 'sine', 0.11, 0);
    if (isSkill) {
      this.playTone(140, 68, 0.3, 'triangle', 0.14, 0.06);
    }
  }

  heal() {
    // Warm archipelago chime triad
    this.playTone(523.25, 523.25, 0.24, 'sine', 0.09, 0);
    this.playTone(659.25, 659.25, 0.26, 'sine', 0.09, 0.07);
    this.playTone(783.99, 783.99, 0.34, 'triangle', 0.08, 0.14);
  }

  rally() {
    this.playTone(293.66, 293.66, 0.24, 'sawtooth', 0.065, 0);
    this.playTone(440.0, 440.0, 0.32, 'triangle', 0.09, 0.06);
  }

  knockback() {
    this.playTone(135, 52, 0.19, 'triangle', 0.16, 0);
    this.playNoise(0.12, 340, 1.4, 0.13, 0);
  }

  defeat() {
    this.playTone(210, 95, 0.28, 'triangle', 0.11, 0);
  }

  overtime() {
    this.playTone(110, 82, 0.65, 'sawtooth', 0.11, 0);
    this.playTone(220, 196, 0.55, 'sine', 0.1, 0.04);
  }

  victory() {
    this.playTone(392, 392, 0.25, 'triangle', 0.1, 0);
    this.playTone(493.88, 493.88, 0.25, 'triangle', 0.1, 0.1);
    this.playTone(587.33, 587.33, 0.45, 'sine', 0.12, 0.2);
  }
}

export const sfxEngine = new SfxEngine();
