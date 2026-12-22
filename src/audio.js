export class AudioManager {
  constructor() {
    this.context = null;
    this.master = null;
    this.ambient = null;
    this.enabled = false;
    this.nextBird = 0;
  }

  ensure() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.context.destination);
      this.createAmbience();
    }
    if (this.context.state === 'suspended') this.context.resume();
    return true;
  }

  createAmbience() {
    const length = this.context.sampleRate * 3;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = last * 0.985 + (Math.random() * 2 - 1) * 0.015;
      data[i] = last;
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    const gain = this.context.createGain();
    gain.gain.value = 0.18;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    this.ambient = source;
  }

  toggle() {
    if (!this.ensure()) return false;
    this.enabled = !this.enabled;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.linearRampToValueAtTime(this.enabled ? 0.42 : 0, this.context.currentTime + 0.35);
    if (this.enabled) this.bird();
    return this.enabled;
  }

  suspend() {
    if (this.context?.state === 'running') this.context.suspend().catch(() => {});
  }

  resume() {
    if (this.enabled) this.ensure();
  }

  tone(frequency, duration, volume, type = 'sine', delay = 0) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.03);
  }

  chime() {
    [523.25, 659.25, 783.99, 1046.5].forEach((note, i) => this.tone(note, 0.65, 0.12, 'sine', i * 0.11));
  }

  step(running = false) {
    this.tone(running ? 105 : 90, 0.07, 0.018, 'triangle');
  }

  click() {
    this.tone(420, 0.08, 0.035, 'sine');
  }

  bird() {
    const base = 1300 + Math.random() * 700;
    this.tone(base, 0.12, 0.018, 'sine');
    this.tone(base * 1.22, 0.14, 0.015, 'sine', 0.14);
    if (Math.random() > 0.5) this.tone(base * 1.08, 0.1, 0.012, 'sine', 0.31);
  }

  update(time) {
    if (!this.enabled || time < this.nextBird) return;
    this.bird();
    this.nextBird = time + 4 + Math.random() * 9;
  }
}
