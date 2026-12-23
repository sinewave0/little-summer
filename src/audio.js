export class AudioManager {
  enabled = false;
  context = null;
  active = new Set();

  toggle() {
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      this.context = new Context();
      this.steps = {};
      for (const surface of ['path', 'grass', 'water']) {
        this.steps[surface] = Array.from({ length: 4 }, () => this.makeStep(surface));
      }
    }
    this.enabled = !this.enabled;
    if (this.enabled) this.resume();
    else this.stop();
    return this.enabled;
  }

  // A short heel impact followed by a softer sole brush. No looping sources.
  makeStep(surface) {
    const rate = this.context.sampleRate;
    const path = surface === 'path';
    const duration = path ? .105 : .135;
    const buffer = this.context.createBuffer(1, Math.ceil(rate * duration), rate);
    const samples = buffer.getChannelData(0);
    const pitch = (path ? 158 : 120) + Math.random() * 14;
    const cutoff = path ? 1800 : surface === 'water' ? 2200 : 850;
    const blend = 1 - Math.exp(-2 * Math.PI * cutoff / rate);
    let brush = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      brush += blend * (Math.random() * 2 - 1 - brush);
      const heel = Math.sin(2 * Math.PI * pitch * t / (1 + 7 * t));
      const envelope = Math.min(1, t / .003) * (1 - t / duration) ** 2;
      const toe = Math.exp(-(((t - .038) / .014) ** 2));
      samples[i] = envelope * (.31 * heel * Math.exp(-46 * t)
        + brush * (.55 * Math.exp(-34 * t) + .29 * toe));
    }
    return buffer;
  }

  step(surface, speed, foot) {
    if (!this.enabled || !(speed > 0) || this.context.state !== 'running') return;
    const source = this.context.createBufferSource();
    source.buffer = this.steps[surface][foot + (Math.random() < .5 ? 0 : 2)];
    source.playbackRate.value = .96 + Math.random() * .08;
    const gain = this.context.createGain();
    gain.gain.value = .34 + .56 * Math.min(1, speed);
    source.connect(gain).connect(this.context.destination);
    this.active.add(source);
    source.onended = () => this.active.delete(source);
    source.start();
  }

  stop() {
    for (const source of this.active) source.stop();
    this.active.clear();
  }

  suspend() {
    this.stop();
    this.context?.suspend().catch(() => {});
  }

  resume() {
    if (this.enabled) this.context.resume().catch(() => {});
  }
}
