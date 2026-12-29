// Synthesised sound effects. The game ships no audio files, so every noise is
// built from nodes at the moment it plays: a short band-passed burst for an
// airsoft gearbox, a pair of tones for a hit marker, a low thump for damage.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  /// Create or wake the audio context. Must be called from a user gesture the
  /// first time, or a mobile browser keeps it suspended.
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    try {
      this.ctx = new AudioContextClass();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);

      const length = Math.floor(this.ctx.sampleRate * 1.0);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  _noise(duration, gain, filterType, frequency, q = 1, delay = 0, sweepTo = null) {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime + delay;

    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, t);
    filter.Q.value = q;
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t + duration);

    const envelope = this.ctx.createGain();
    envelope.gain.setValueAtTime(Math.max(0.0002, gain), t);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    source.start(t);
    source.stop(t + duration + 0.03);
  }

  _tone(type, from, to, duration, gain, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;

    const oscillator = this.ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, from), t);
    if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + duration);

    const envelope = this.ctx.createGain();
    envelope.gain.setValueAtTime(Math.max(0.0002, gain), t);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(t);
    oscillator.stop(t + duration + 0.03);
  }

  /// An airsoft gun firing. The AEG carbine is a sharp mechanical pop with a
  /// breath of air; the gas pistol is a snappier crack with more top end.
  fire(style = 'carbine') {
    if (style === 'pistol') {
      this._noise(0.05, 0.36, 'bandpass', 2100, 1.0, 0, 650);
      this._tone('square', 250, 100, 0.05, 0.08);
      this._noise(0.06, 0.08, 'highpass', 3600, 0.8, 0.01);
    } else {
      this._noise(0.055, 0.4, 'bandpass', 1500, 0.9, 0, 480);
      this._tone('square', 190, 85, 0.045, 0.09);
      this._noise(0.085, 0.09, 'highpass', 3200, 0.7, 0.01);
    }
  }

  /// Another player's rifle, quieter with distance.
  enemyFire(volume = 1) {
    this._noise(0.055, 0.15 * volume, 'bandpass', 1050, 0.8, 0, 400);
    this._tone('square', 145, 78, 0.04, 0.035 * volume);
  }

  hit() {
    this._tone('triangle', 1250, 1350, 0.035, 0.2);
    this._tone('triangle', 1750, 1850, 0.045, 0.16, 0.045);
  }

  tag() {
    this._tone('triangle', 880, 1500, 0.1, 0.22);
    this._tone('triangle', 1480, 1900, 0.12, 0.15, 0.07);
    this._noise(0.1, 0.08, 'highpass', 2600, 0.6);
  }

  empty() {
    this._noise(0.025, 0.2, 'highpass', 2300, 1.4);
  }

  reload(style = 'carbine') {
    if (style === 'pistol') {
      this._noise(0.04, 0.2, 'bandpass', 950, 1.4, 0);
      this._noise(0.035, 0.22, 'bandpass', 1500, 1.6, 0.28);
      this._noise(0.05, 0.27, 'bandpass', 1120, 1.5, 1.15);
    } else {
      this._noise(0.05, 0.2, 'bandpass', 760, 1.2, 0);
      this._noise(0.06, 0.24, 'bandpass', 520, 1.2, 0.55);
      this._noise(0.05, 0.28, 'bandpass', 940, 1.5, 1.35);
    }
  }

  /// Holstering one airsoft gun and bringing up the other.
  swap() {
    this._noise(0.045, 0.15, 'bandpass', 880, 1.2, 0);
    this._noise(0.04, 0.18, 'bandpass', 1350, 1.5, 0.11);
    this._tone('triangle', 520, 760, 0.05, 0.06, 0.11);
  }

  hurt() {
    this._tone('sine', 130, 55, 0.18, 0.38);
    this._noise(0.13, 0.18, 'lowpass', 520, 0.8);
  }

  wave() {
    this._tone('sine', 660, 660, 0.09, 0.15);
    this._tone('sine', 880, 880, 0.13, 0.15, 0.1);
  }

  victory() {
    [523, 659, 784, 1047].forEach((f, i) => this._tone('triangle', f, f, 0.3, 0.16, i * 0.13));
  }

  defeat() {
    [392, 330, 262, 196].forEach((f, i) => this._tone('sawtooth', f, f * 0.98, 0.36, 0.09, i * 0.16));
  }

  dispose() {
    try { this.ctx?.close(); } catch { /* already closed */ }
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
  }
}
