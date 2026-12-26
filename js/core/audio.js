/**
 * Procedural audio (WebAudio). No audio files are shipped: every effect is
 * synthesised from oscillators and filtered noise, so there is nothing to
 * license. The context is created lazily on the first user gesture, which
 * is required by iOS Safari.
 */

/** Ambient soundscape per realm: two drone pitches, an LFO speed and a filtered-noise bed. */
export const AMBIENCE = {
  dawnspire: { f1: 55, f2: 82.6, lfo: 0.12, noise: { type: 'lowpass', freq: 500, gain: 0.012 } },
  moonveil: { f1: 49, f2: 73.4, lfo: 0.07, noise: { type: 'bandpass', freq: 900, gain: 0.02 } },
  verdant: { f1: 65.4, f2: 98, lfo: 0.15, noise: { type: 'bandpass', freq: 2600, gain: 0.014 } },
  cinderfall: { f1: 41.2, f2: 61.7, lfo: 0.2, noise: { type: 'lowpass', freq: 320, gain: 0.05 } },
  stormcrown: { f1: 58.3, f2: 87.3, lfo: 0.3, noise: { type: 'highpass', freq: 3200, gain: 0.02 } },
  stillwater: { f1: 46.2, f2: 69.3, lfo: 0.09, noise: { type: 'lowpass', freq: 700, gain: 0.03 } },
  ironhold: { f1: 36.7, f2: 55, lfo: 0.4, noise: { type: 'bandpass', freq: 240, gain: 0.04 } },
};

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfx = null;
    this.amb = null;
    this.muted = false;
    this.volume = 0.7;
    this.sfxVolume = 1;
    this.ambientVolume = 0.6;
    this.realm = 'dawnspire';
    this.last = {};
    this.ambient = null;
    this.noiseBuffer = null;
  }

  /** Must be called from a user-gesture handler. Safe to call repeatedly. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(this.ctx.destination);
        this.sfx = this.ctx.createGain();
        this.sfx.gain.value = this.sfxVolume;
        this.sfx.connect(this.master);
        this.amb = this.ctx.createGain();
        this.amb.gain.value = this.ambientVolume;
        this.amb.connect(this.master);
        const len = this.ctx.sampleRate * 0.5;
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      // iOS 17+ can also report 'interrupted' (phone call, app switch); anything but 'running' needs a resume.
      // resume() may reject; an uncaught rejection would count towards the global fatal-error screen.
      if (this.ctx.state !== 'running') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
    if (m) this.stopAmbient(); else if (this.wantAmbient) this.startAmbient();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master && !this.muted) this.master.gain.value = v;
  }

  setSfxVolume(v) {
    this.sfxVolume = v;
    if (this.sfx) this.sfx.gain.value = v;
  }

  setAmbientVolume(v) {
    this.ambientVolume = v;
    if (this.amb) this.amb.gain.value = v;
  }

  tone({ freq, to = freq, dur = 0.15, type = 'sine', gain = 0.25, delay = 0, attack = 0.005 }) {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.sfx);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.12, gain = 0.2, freq = 1800, to = freq, q = 1, delay = 0, type = 'bandpass' }) {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (to !== freq) f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  /** Plays a named effect. Unknown names are ignored. */
  play(name) {
    if (!this.ctx || this.muted) return;
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < 45) return;
    this.last[name] = now;
    const fx = SOUNDS[name];
    if (fx) fx(this);
  }

  startAmbient(realm = this.realm) {
    this.wantAmbient = true;
    this.realm = realm || 'dawnspire';
    if (!this.ctx || this.muted) return;
    if (this.ambient) this.stopAmbient(true);
    this.wantAmbient = true;
    const c = this.ctx;
    const cfg = AMBIENCE[this.realm] || AMBIENCE.dawnspire;
    const g = c.createGain();
    g.gain.value = 0.0001;
    g.gain.linearRampToValueAtTime(0.05, c.currentTime + 2);
    const o1 = c.createOscillator();
    const o2 = c.createOscillator();
    o1.type = 'sine'; o2.type = 'triangle';
    o1.frequency.value = cfg.f1; o2.frequency.value = cfg.f2;
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = cfg.lfo; lg.gain.value = 0.02;
    lfo.connect(lg).connect(g.gain);
    o1.connect(g); o2.connect(g); g.connect(this.amb);
    o1.start(); o2.start(); lfo.start();
    const nodes = [o1, o2, lfo];
    // filtered noise bed: wind, water, fire or forge hiss depending on the realm
    if (this.noiseBuffer) {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = cfg.noise.type; f.frequency.value = cfg.noise.freq; f.Q.value = 0.7;
      const ng = c.createGain();
      ng.gain.value = cfg.noise.gain;
      const sweep = c.createGain();
      sweep.gain.value = cfg.noise.freq * 0.25;
      lfo.connect(sweep).connect(f.frequency);
      src.connect(f).connect(ng).connect(this.amb);
      src.start();
      nodes.push(src);
    }
    this.ambient = { g, nodes };
  }

  stopAmbient(keepWanted = false) {
    if (!keepWanted) this.wantAmbient = false;
    if (!this.ambient) return;
    const { g, nodes } = this.ambient;
    try {
      g.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.4);
      nodes.forEach((n) => n.stop(this.ctx.currentTime + 0.5));
    } catch { /* already stopped */ }
    this.ambient = null;
  }
}

export const SOUNDS = {
  ui: (a) => a.tone({ freq: 660, to: 880, dur: 0.07, type: 'triangle', gain: 0.12 }),
  swing: (a) => a.noise({ dur: 0.1, gain: 0.12, freq: 3200, to: 900, q: 0.8 }),
  shoot: (a) => { a.tone({ freq: 520, to: 260, dur: 0.1, type: 'triangle', gain: 0.1 }); },
  hit: (a) => { a.noise({ dur: 0.08, gain: 0.16, freq: 1400, q: 1.2 }); a.tone({ freq: 160, to: 90, dur: 0.08, type: 'square', gain: 0.07 }); },
  cast: (a) => { a.tone({ freq: 330, to: 660, dur: 0.22, type: 'sawtooth', gain: 0.08 }); a.noise({ dur: 0.2, gain: 0.06, freq: 900, to: 3000 }); },
  ult: (a) => { a.tone({ freq: 110, to: 440, dur: 0.6, type: 'sawtooth', gain: 0.14 }); a.tone({ freq: 220, to: 880, dur: 0.6, type: 'triangle', gain: 0.1, delay: 0.05 }); a.noise({ dur: 0.5, gain: 0.1, freq: 400, to: 4000 }); },
  heal: (a) => { a.tone({ freq: 523, dur: 0.15, type: 'sine', gain: 0.12 }); a.tone({ freq: 784, dur: 0.25, type: 'sine', gain: 0.1, delay: 0.1 }); },
  shield: (a) => a.tone({ freq: 440, to: 880, dur: 0.25, type: 'triangle', gain: 0.1 }),
  blink: (a) => a.noise({ dur: 0.15, gain: 0.12, freq: 600, to: 5000, q: 2 }),
  death: (a) => { a.tone({ freq: 300, to: 60, dur: 0.5, type: 'sawtooth', gain: 0.14 }); a.noise({ dur: 0.35, gain: 0.1, freq: 700, to: 150 }); },
  respawn: (a) => { a.tone({ freq: 392, dur: 0.15, gain: 0.1 }); a.tone({ freq: 587, dur: 0.25, gain: 0.1, delay: 0.12 }); },
  countdown: (a) => a.tone({ freq: 440, dur: 0.18, type: 'square', gain: 0.1 }),
  go: (a) => { a.tone({ freq: 660, dur: 0.4, type: 'square', gain: 0.12 }); a.tone({ freq: 990, dur: 0.5, type: 'triangle', gain: 0.1, delay: 0.1 }); },
  alert: (a) => { a.tone({ freq: 220, dur: 0.18, type: 'square', gain: 0.1 }); a.tone({ freq: 196, dur: 0.25, type: 'square', gain: 0.1, delay: 0.16 }); },
  relic: (a) => a.tone({ freq: 880, to: 1320, dur: 0.3, type: 'sine', gain: 0.1 }),
  zap: (a) => { a.noise({ dur: 0.12, gain: 0.1, freq: 5200, to: 1800, q: 3 }); a.tone({ freq: 1400, to: 300, dur: 0.1, type: 'sawtooth', gain: 0.05 }); },
  boom: (a) => { a.tone({ freq: 90, to: 40, dur: 0.4, type: 'sine', gain: 0.2 }); a.noise({ dur: 0.3, gain: 0.12, freq: 500, to: 120, type: 'lowpass' }); },
  warn: (a) => a.tone({ freq: 740, dur: 0.07, type: 'square', gain: 0.045 }),
  thunder: (a) => { a.noise({ dur: 0.08, gain: 0.16, freq: 6000, to: 2500, q: 2 }); a.tone({ freq: 70, to: 35, dur: 0.55, type: 'sawtooth', gain: 0.16, delay: 0.04 }); a.noise({ dur: 0.5, gain: 0.1, freq: 400, to: 90, type: 'lowpass', delay: 0.04 }); },
  victory: (a) => [523, 659, 784, 1046].forEach((f, i) => a.tone({ freq: f, dur: 0.5, type: 'triangle', gain: 0.14, delay: i * 0.16 })),
  defeat: (a) => [392, 349, 311, 262].forEach((f, i) => a.tone({ freq: f, dur: 0.6, type: 'sawtooth', gain: 0.1, delay: i * 0.22 })),
};
