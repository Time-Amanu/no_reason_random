// Procedural Web Audio API synthesizer with time-dilation low-pass filtering

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.muted = false;
    this.initialized = false;
    this.bgmTimer = 0;
    this.bgmStep = 0;
    this.noiseBuffer = null;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 18000;
    this.filter.Q.value = 1.2;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.32;

    this.filter.connect(this.master);
    this.master.connect(this.ctx.destination);

    // Pre-generate 1s white noise buffer for explosions
    const sampleRate = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sampleRate, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < sampleRate; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.initialized = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.32, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  setTimeScale(scale) {
    if (!this.initialized || !this.filter) return;
    // Smoothly muffle audio when time slows down
    const targetFreq = scale < 0.5 ? 480 : 18000;
    this.filter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.06);
  }

  updateMusic(dt, playing) {
    if (!this.initialized || !playing || this.muted) return;
    if (this.ctx.state === 'suspended') return;

    this.bgmTimer += dt;
    const stepInterval = 0.165;
    if (this.bgmTimer < stepInterval) return;
    this.bgmTimer -= stepInterval;

    // Subtle darksynth bassline (A minor pentatonic / phrygian)
    const bassNotes = [55, 55, 65.41, 55, 73.42, 55, 61.74, 49];
    const arpNotes = [220, 261.63, 329.63, 440, 329.63, 261.63, 246.94, 196];
    const step = this.bgmStep % 8;

    if (step % 2 === 0) {
      this._playTone(bassNotes[step], 'sawtooth', 0.14, 0.09, 0.005);
    }
    if (this.bgmStep % 2 === 1) {
      this._playTone(arpNotes[step], 'triangle', 0.09, 0.035, 0.004);
    }
    this.bgmStep++;
  }

  _playTone(freq, type, duration, gainVal, attack = 0.005, slideTo = null) {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.filter);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  shoot() {
    this._playTone(680 + Math.random() * 90, 'triangle', 0.075, 0.11, 0.002, 190);
  }

  dash() {
    this._playTone(180, 'sawtooth', 0.18, 0.16, 0.005, 560);
    this._playNoise(0.14, 0.12, 1600, 320);
  }

  reflect() {
    this._playTone(987.77, 'sine', 0.16, 0.18, 0.002, 1480);
    this._playTone(1480, 'triangle', 0.12, 0.1, 0.004);
  }

  hit() {
    this._playTone(260 + Math.random() * 60, 'square', 0.045, 0.06, 0.002, 110);
  }

  explode(scale = 1) {
    const dur = Math.min(0.45, 0.18 * scale);
    this._playNoise(dur, Math.min(0.28, 0.15 * scale), 900, 90);
    this._playTone(110, 'sine', dur, Math.min(0.26, 0.16 * scale), 0.004, 34);
  }

  nova() {
    this._playTone(110, 'sawtooth', 0.55, 0.25, 0.01, 40);
    this._playTone(440, 'triangle', 0.45, 0.18, 0.01, 880);
    this._playNoise(0.45, 0.22, 2200, 140);
  }

  powerup() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => {
      setTimeout(() => this._playTone(n, 'triangle', 0.14, 0.12, 0.005), i * 55);
    });
  }

  damage() {
    this._playTone(150, 'sawtooth', 0.24, 0.22, 0.003, 52);
    this._playNoise(0.18, 0.18, 700, 150);
  }

  _playNoise(duration, gainVal, startFreq, endFreq) {
    if (!this.initialized || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.filter);

    src.start(now);
    src.stop(now + duration + 0.02);
  }
}

export const sound = new SoundEngine();
