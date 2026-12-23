// Fully procedural sound design: every layer is synthesized with WebAudio, so
// the game downloads no audio files. Ambience = wind through leaves + cicadas,
// plus scheduled birdsong. Footsteps follow the Summer Afternoon model: a soft
// stride bed plus alternating footfalls whose level rises with the square of
// speed and drops to silence while airborne. One-shot layers cover jumps,
// landings and UI.
export class AudioManager {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = false;
    this.nextBird = 0;
    this.noise = null;
    this.pink = null;
    this.pond = null;
    this.pondLevel = 0;
    this.duckLevel = 1;
    this.stride = null;
    this.strideLevel = 0;
  }

  ensure() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      this.context = new AudioContext();
      // A gentle compressor glues the layers and stops footsteps clipping.
      this.master = this.context.createGain();
      this.master.gain.value = 0;
      // A separate bus lets menus and photo mode duck the ambience without
      // touching the user's chosen master level.
      this.duckGain = this.context.createGain();
      this.duckGain.gain.value = this.duckLevel;
      const glue = this.context.createDynamicsCompressor();
      glue.threshold.value = -18;
      glue.ratio.value = 4;
      glue.attack.value = 0.01;
      glue.release.value = 0.24;
      this.master.connect(this.duckGain).connect(glue).connect(this.context.destination);
      this.noise = this.makeNoise(false);
      this.pink = this.makeNoise(true);
      this.createAmbience();
    }
    if (this.context.state === 'suspended') this.context.resume();
    return true;
  }

  makeNoise(pinkish) {
    const length = this.context.sampleRate * 3;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (pinkish) {
        // Paul Kellet's pink-noise approximation: warm, leafy, no hiss edge.
        b0 = 0.997*b0 + white*0.029591;
        b1 = 0.985*b1 + white*0.032534;
        b2 = 0.95*b2 + white*0.048056;
        last = (b0 + b1 + b2 + white*0.05) * 0.35;
      } else {
        last = white;
      }
      data[i] = last;
    }
    return buffer;
  }

  loop(buffer, type, frequency, q, gainValue, destination = this.master) {
    const ctx = this.context;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(filter).connect(gain).connect(destination);
    source.start();
    return { filter, gain };
  }

  lfo(frequency, depth, target, base) {
    const ctx = this.context;
    const osc = ctx.createOscillator();
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = depth;
    osc.connect(gain).connect(target);
    osc.start();
    if (base !== undefined) target.value = base;
  }

  createAmbience() {
    // Wind in the leaves: pink noise swelling slowly, filter breathing with it.
    const wind = this.loop(this.pink, 'bandpass', 720, 0.55, 0.115);
    this.lfo(0.07, 0.05, wind.gain.gain);
    this.lfo(0.05, 200, wind.filter.frequency);
    this.lfo(0.13, 0.018, wind.gain.gain);
    // Cicadas: two bright bands with a fast tremolo so they shimmer, not buzz.
    const cicada = this.loop(this.noise, 'bandpass', 4800, 1.4, 0.045);
    this.lfo(12, 0.028, cicada.gain.gain);
    this.lfo(0.11, 0.016, cicada.gain.gain);
    const cicada2 = this.loop(this.noise, 'bandpass', 6300, 2.2, 0.018);
    this.lfo(0.09, 0.009, cicada2.gain.gain);
    this.lfo(9.5, 0.008, cicada2.gain.gain);
    // Soft stride bed: follows walking speed and fades out in the air.
    const stride = this.loop(this.pink, 'bandpass', 860, 0.5, 0, this.master);
    this.stride = stride.gain;
    // Pond-side lapping, mixed in by proximity (see setEnvironment). Kept in
    // the upper mids so it reads as small ripples, never as a low rumble.
    const pond = this.context.createGain();
    pond.gain.value = this.pondLevel;
    pond.connect(this.master);
    this.pond = pond;
    const lap = this.loop(this.pink, 'bandpass', 560, 0.6, 0.075, pond);
    this.lfo(0.23, 0.035, lap.gain.gain);
    const lap2 = this.loop(this.pink, 'bandpass', 980, 0.9, 0.035, pond);
    this.lfo(0.31, 0.018, lap2.gain.gain);
    const glints = this.loop(this.noise, 'bandpass', 2600, 2.2, 0.008, pond);
    this.lfo(0.47, 0.003, glints.gain.gain);
  }

  // Drive the soft stride bed from normalised walking speed (0..1). Grounded
  // false silences it; level follows power2.in like Summer Afternoon's steps.
  setFootsteps(speedFactor, grounded) {
    const power = Math.min(1, Math.max(0, speedFactor || 0));
    const level = grounded ? power * power * 0.045 : 0;
    if (Math.abs(level - this.strideLevel) < 0.0015) return;
    this.strideLevel = level;
    if (this.stride && this.context) {
      this.stride.gain.setTargetAtTime(level, this.context.currentTime, 0.06);
    }
  }

  // Blend the pond lapping layer by distance from the water at (34, -28).
  // Works before the audio context exists; the first toggle picks up the level.
  setEnvironment(x, z) {
    const distance = Math.hypot(x - 34, z + 28);
    const t = Math.min(1, Math.max(0, (distance - 9) / 22));
    const level = 1 - t * t * (3 - 2 * t);
    if (Math.abs(level - this.pondLevel) < 0.008) return;
    this.pondLevel = level;
    if (this.pond && this.context) {
      this.pond.gain.setTargetAtTime(level, this.context.currentTime, 0.6);
    }
  }

  // Menus and photo mode duck the ambience; pass true to duck, false to restore.
  duck(on = false) {
    this.duckLevel = on ? 0.34 : 1;
    if (this.duckGain && this.context) {
      this.duckGain.gain.setTargetAtTime(this.duckLevel, this.context.currentTime, 0.18);
    }
  }

  toggle() {
    if (!this.ensure()) return false;
    this.enabled = !this.enabled;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.setValueAtTime(this.master.gain.value, this.context.currentTime);
    this.master.gain.linearRampToValueAtTime(this.enabled ? 0.5 : 0, this.context.currentTime + 0.4);
    if (this.enabled) this.bird();
    return this.enabled;
  }

  suspend() {
    if (this.context?.state === 'running') this.context.suspend().catch(() => {});
  }

  resume() {
    if (this.enabled) this.ensure();
  }

  out(pan = 0) {
    if (pan && this.context.createStereoPanner) {
      const node = this.context.createStereoPanner();
      node.pan.value = pan;
      node.connect(this.master);
      return node;
    }
    return this.master;
  }

  tone(frequency, duration, volume, type = 'sine', delay = 0, pan = 0, glideTo = null) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (glideTo) oscillator.frequency.exponentialRampToValueAtTime(glideTo, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(this.out(pan));
    oscillator.start(now);
    oscillator.stop(now + duration + 0.03);
  }

  // Filtered noise burst: the workhorse for feet, cloth, water and landings.
  burst({ duration = 0.09, volume = 0.08, type = 'bandpass', frequency = 800, q = 1, delay = 0, rate = 1, sweepTo = null, pan = 0 } = {}) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime + delay;
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.playbackRate.value = rate;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, now);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, now + duration);
    filter.Q.value = q;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + Math.min(0.025, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(gain).connect(this.out(pan));
    source.start(now, Math.random() * 2);
    source.stop(now + duration + 0.03);
  }

  // Short pitched tap: the soft weight behind a footstep.
  thud(frequency, endFrequency, duration, volume, pan = 0, delay = 0) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime + delay;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, now);
    osc.frequency.exponentialRampToValueAtTime(endFrequency, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(this.out(pan));
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  chime() {
    [523.25, 659.25, 783.99, 1046.5].forEach((note, i) => {
      this.tone(note, 0.85, 0.07, 'triangle', i * 0.11);
      this.tone(note * 2, 0.5, 0.02, 'sine', i * 0.11);
    });
  }

  // Soft, trainer-like footfall. speedFactor is normalised speed (0..1) and
  // level follows speed squared (power2.in), alternating left/right pan.
  step(surface = 'grass', speedFactor = .5, foot = 0) {
    if (!this.enabled || !this.context) return;
    const power = Math.min(1, Math.max(0, speedFactor));
    const level = power * power;
    if (level < 0.004) return;
    const pan = (foot ? 1 : -1) * 0.12;
    const rate = 0.92 + Math.random() * 0.18;
    if (surface === 'water') {
      this.burst({ duration: 0.17, volume: 0.13 * level, type: 'lowpass', frequency: 1100, rate, pan });
      this.burst({ duration: 0.1, volume: 0.055 * level, frequency: 2500, q: 1.4, delay: 0.03, rate: rate * 1.2, pan });
      this.thud(210, 130, 0.07, 0.025 * level, pan);
      return;
    }
    if (surface === 'path') {
      // Light trainers on asphalt: a dry pat, a tiny tap, a hint of weight.
      this.thud(118, 64, 0.075, 0.032 * level, pan);
      this.burst({ duration: 0.075, volume: 0.062 * level, frequency: 980 + Math.random() * 260, q: 0.9, rate, pan });
      this.burst({ duration: 0.028, volume: 0.022 * level, frequency: 2500 + Math.random() * 500, q: 1.3, delay: 0.008, rate: rate * 1.2, pan });
      return;
    }
    // Grass: muffled heel-toe brush with a soft leafy rustle on top.
    this.thud(92, 58, 0.08, 0.026 * level, pan);
    this.burst({ duration: 0.11, volume: 0.05 * level, frequency: 520 + Math.random() * 160, q: 0.65, rate, pan });
    this.burst({ duration: 0.065, volume: 0.018 * level, frequency: 1400 + Math.random() * 400, q: 0.8, delay: 0.012, rate: rate * 1.15, pan });
  }

  jump() {
    this.burst({ duration: 0.2, volume: 0.055, frequency: 320, sweepTo: 1250, q: 1.1 });
  }

  land(impact = 3) {
    const weight = Math.min(1, Math.max(0.25, impact / 5));
    this.tone(130, 0.14, 0.11 * weight, 'sine', 0, 0, 52);
    this.burst({ duration: 0.09, volume: 0.08 * weight, type: 'lowpass', frequency: 520 });
  }

  click() {
    this.tone(740, 0.05, 0.025, 'triangle');
    this.burst({ duration: 0.03, volume: 0.018, frequency: 2600, q: 1 });
  }

  bird() {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const pan = Math.random() * 1.2 - 0.6;
    let frequency = 1900 + Math.random() * 1300;
    const syllables = 2 + Math.floor(Math.random() * 3);
    let at = 0;
    for (let i = 0; i < syllables; i++) {
      const duration = 0.07 + Math.random() * 0.08;
      const peak = frequency * (1.1 + Math.random() * 0.25);
      // Chirp: quick up-gliss then settle, like a real phrase contour.
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, now + at);
      osc.frequency.exponentialRampToValueAtTime(peak, now + at + duration * 0.4);
      osc.frequency.exponentialRampToValueAtTime(frequency * 0.92, now + at + duration);
      const volume = 0.016 + Math.random() * 0.012;
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.exponentialRampToValueAtTime(volume, now + at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + duration);
      osc.connect(gain).connect(this.out(pan));
      osc.start(now + at);
      osc.stop(now + at + duration + 0.02);
      frequency *= 0.94 + Math.random() * 0.16;
      at += duration + 0.07 + Math.random() * 0.1;
    }
    if (Math.random() > 0.72) {
      // A second singer answering a moment later from the other side.
      setTimeout(() => { if (this.enabled) this.bird(); }, 500 + Math.random() * 900);
    }
  }

  update(time) {
    if (!this.enabled || time < this.nextBird) return;
    this.bird();
    this.nextBird = time + 4 + Math.random() * 9;
  }
}
