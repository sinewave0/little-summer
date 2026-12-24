// Procedural summer-afternoon bed: cicadas, wind, birds, a quiet kalimba,
// plus tight footsteps / jump / land. No audio files, so the world stays light.
const MUTE_KEY = 'little-summer.muted.v1';

export function createAudio() {
  let ctx = null;
  let master = null;
  let sfxBus = null;
  let musicBus = null;
  let noise = null;
  let muted = false;
  let disposed = false;
  const timers = [];
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* private mode */ }

  function later(fn, ms) {
    const id = setTimeout(() => { if (!disposed) fn(); }, ms);
    timers.push(id);
    return id;
  }

  function ensure() {
    if (disposed) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createGain();
      sfxBus = ctx.createGain();
      musicBus = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 10;
      comp.ratio.value = 2;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      sfxBus.gain.value = 1;
      musicBus.gain.value = 0.62;
      sfxBus.connect(comp);
      musicBus.connect(comp);
      comp.connect(master);
      master.connect(ctx.destination);
      master.gain.value = muted ? 0 : 0.8;

      const delay = ctx.createDelay(0.6);
      delay.delayTime.value = 0.26;
      const fb = ctx.createGain();
      fb.gain.value = 0.2;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 1600;
      musicBus.connect(delay);
      delay.connect(damp);
      damp.connect(fb);
      fb.connect(delay);
      const delayGain = ctx.createGain();
      delayGain.gain.value = 0.45;
      delay.connect(delayGain);
      delayGain.connect(comp);

      noise = makeNoise(2);
      startAmbience();
      scheduleBirds();
      scheduleKalimba();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function makeNoise(seconds) {
    const rate = ctx.sampleRate;
    const buf = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = buf.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      brown = brown * 0.98 + white * 0.02;
      data[i] = white * 0.45 + brown * 1.4;
    }
    return buf;
  }

  function startAmbience() {
    const cicadaSrc = ctx.createBufferSource();
    cicadaSrc.buffer = noise;
    cicadaSrc.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 4800;
    bp.Q.value = 6.5;
    const cg = ctx.createGain();
    cg.gain.value = 0.028;
    cicadaSrc.connect(bp);
    bp.connect(cg);
    cg.connect(musicBus);
    cicadaSrc.start();

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 6.2;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 900;
    lfo.connect(lfoAmt);
    lfoAmt.connect(bp.frequency);
    lfo.start();

    const trem = ctx.createOscillator();
    trem.frequency.value = 12.4;
    const tremAmt = ctx.createGain();
    tremAmt.gain.value = 0.012;
    trem.connect(tremAmt);
    tremAmt.connect(cg.gain);
    trem.start();

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const wg = ctx.createGain();
    wg.gain.value = 0.055;
    windSrc.connect(lp);
    lp.connect(wg);
    wg.connect(musicBus);
    windSrc.start();

    const swell = ctx.createOscillator();
    swell.frequency.value = 0.06;
    const swellAmt = ctx.createGain();
    swellAmt.gain.value = 0.02;
    swell.connect(swellAmt);
    swellAmt.connect(wg.gain);
    swell.start();
  }

  function env(bus, peak, attack, decay) {
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(bus);
    return { g, t, dur: attack + decay };
  }

  function tone({ type = 'sine', f0, f1, peak, attack = 0.008, decay = 0.16, bus }) {
    const o = ctx.createOscillator();
    o.type = type;
    const { g, t, dur } = env(bus || sfxBus, peak, attack, decay);
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur * 0.85);
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.03);
    o.onended = () => { try { o.disconnect(); g.disconnect(); } catch { /* already gone */ } };
  }

  function noiseBurst(peak, decay, hpFreq) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = hpFreq;
    const { g, t, dur } = env(sfxBus, peak, 0.004, decay);
    src.connect(hp);
    hp.connect(g);
    src.start(t);
    src.stop(t + dur + 0.02);
    src.onended = () => { try { src.disconnect(); hp.disconnect(); g.disconnect(); } catch { /* already gone */ } };
  }

  function playStep(speed) {
    if (!ensure() || muted) return;
    const fast = Math.min(1, (speed || 0) / 11);
    const pitch = 0.88 + Math.random() * 0.18 + fast * 0.28;
    tone({ type: 'sine', f0: 128 * pitch, f1: 62 * pitch, peak: 0.05 + fast * 0.02, attack: 0.003, decay: 0.06 });
    noiseBurst(0.028 + fast * 0.012, 0.04, 700 + Math.random() * 500);
  }

  function playJump() {
    if (!ensure() || muted) return;
    tone({ type: 'triangle', f0: 280, f1: 760, peak: 0.085, attack: 0.012, decay: 0.15 });
    tone({ type: 'sine', f0: 540, f1: 920, peak: 0.035, attack: 0.006, decay: 0.09 });
    noiseBurst(0.018, 0.035, 1600);
  }

  function playLand(impact) {
    if (!ensure() || muted) return;
    const k = Math.min(1, (impact || 1) / 8);
    tone({ type: 'sine', f0: 150 - k * 20, f1: 48, peak: 0.07 + k * 0.06, attack: 0.003, decay: 0.12 + k * 0.06 });
    noiseBurst(0.04 + k * 0.035, 0.07, 320);
  }

  function playChime() {
    if (!ensure() || muted) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      const t = ctx.currentTime + i * 0.085;
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
      o.connect(g);
      g.connect(musicBus);
      o.start(t);
      o.stop(t + 0.66);
      o.onended = () => { try { o.disconnect(); g.disconnect(); } catch { /* already gone */ } };
    });
  }

  function playUi() {
    if (!ensure() || muted) return;
    tone({ type: 'sine', f0: 740, f1: 520, peak: 0.03, attack: 0.004, decay: 0.07, bus: musicBus });
  }

  function scheduleBirds() {
    const chirp = () => {
      if (disposed || !ctx) return;
      if (!muted) {
        const base = 1500 + Math.random() * 1100;
        const o = ctx.createOscillator();
        o.type = 'sine';
        const t = ctx.currentTime;
        o.frequency.setValueAtTime(base, t);
        o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.35), t + 0.07);
        o.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.16);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = base;
        bp.Q.value = 5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.028, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(bp);
        bp.connect(g);
        g.connect(musicBus);
        o.start(t);
        o.stop(t + 0.24);
        if (Math.random() < 0.55) {
          const o2 = ctx.createOscillator();
          o2.type = 'sine';
          const t2 = t + 0.14;
          o2.frequency.value = base * 1.22;
          const g2 = ctx.createGain();
          g2.gain.setValueAtTime(0.0001, t2);
          g2.gain.exponentialRampToValueAtTime(0.018, t2 + 0.012);
          g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.11);
          o2.connect(g2);
          g2.connect(musicBus);
          o2.start(t2);
          o2.stop(t2 + 0.13);
        }
      }
      later(chirp, 2800 + Math.random() * 4600);
    };
    later(chirp, 1600);
  }

  function scheduleKalimba() {
    const scale = [220, 261.63, 329.63, 392, 440, 523.25];
    const tick = () => {
      if (disposed || !ctx) return;
      if (!muted && Math.random() < 0.7) {
        const f = scale[(Math.random() * scale.length) | 0];
        tone({ type: 'triangle', f0: f, f1: f * 0.985, peak: 0.04, attack: 0.01, decay: 0.9, bus: musicBus });
      }
      later(tick, 1700 + Math.random() * 2100);
    };
    later(tick, 900);
  }

  return {
    unlock: ensure,
    step: playStep,
    jump: playJump,
    land: playLand,
    chime: playChime,
    ui: playUi,
    get muted() { return muted; },
    toggle() {
      ensure();
      muted = !muted;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.03);
      return muted;
    },
    dispose() {
      disposed = true;
      for (const id of timers) clearTimeout(id);
      try { ctx?.close(); } catch { /* ignore */ }
      ctx = null;
    },
  };
}
