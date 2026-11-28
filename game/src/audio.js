// A handful of synthesised sounds: no files, no network, an oscillator and a
// gain node for the moments that need a noise (a chip, a chime, a tide).

export class Audio {
  constructor() {
    this.context = null;
    this.enabled = true;
  }

  ensure() {
    if (this.context || !this.enabled) return this.context;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) {
      this.enabled = false;
      return null;
    }
    this.context = new Ctor();
    return this.context;
  }

  tone(frequency, duration, type = 'sine', gain = 0.07, delay = 0, slide = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, frequency + slide), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  mine() {
    this.tone(210, 0.1, 'square', 0.05, 0, -90);
  }

  place() {
    this.tone(340, 0.08, 'triangle', 0.05, 0, 120);
  }

  turn() {
    this.tone(520, 0.05, 'square', 0.03);
  }

  relic() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, 'sine', 0.06, i * 0.09));
  }

  tide() {
    this.tone(96, 0.9, 'sawtooth', 0.05, 0, -30);
    this.tone(58, 1.2, 'sine', 0.06);
  }

  win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.06, i * 0.12));
  }

  lose() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.6, 'sine', 0.06, i * 0.16));
  }
}
