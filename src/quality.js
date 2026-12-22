const STORAGE_KEY = 'little-summer.quality.v1';
const PREFERENCES = ['auto', 'low', 'medium', 'high'];

export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    tier: 'low',
    label: 'Low',
    pixelRatio: 1,
    maxPixelRatio: 1,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    shadowType: 'pcf',
    maxFps: 60,
    cssEffects: false,
  }),
  medium: Object.freeze({
    tier: 'medium',
    label: 'Medium',
    pixelRatio: 1.15,
    maxPixelRatio: 1.35,
    antialias: false,
    shadows: true,
    shadowMapSize: 1024,
    shadowType: 'pcf',
    maxFps: 60,
    cssEffects: true,
  }),
  high: Object.freeze({
    tier: 'high',
    label: 'High',
    pixelRatio: 1.5,
    maxPixelRatio: 1.75,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    shadowType: 'soft',
    maxFps: 60,
    cssEffects: true,
  }),
});

export function detectTier() {
  if (typeof navigator === 'undefined') return 'medium';
  let score = 0;
  const memory = navigator.deviceMemory || 0;
  const cores = navigator.hardwareConcurrency || 0;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  if (memory) {
    if (memory <= 2) score += 3;
    else if (memory <= 4) score += 2;
    else if (memory <= 8) score += 1;
  }
  if (cores) {
    if (cores <= 2) score += 3;
    else if (cores <= 4) score += 2;
    else if (cores <= 8) score += 1;
  }
  if (coarse) score += 1;
  if ((window.devicePixelRatio || 1) > 2.5 && !coarse) score += 1;

  if (score >= 4) return 'low';
  if (score >= 2) return 'medium';
  return 'high';
}

function readPreference() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('quality');
    if (PREFERENCES.includes(fromUrl)) return { value: fromUrl, fromUrl: true };
    const stored = localStorage.getItem(STORAGE_KEY);
    if (PREFERENCES.includes(stored)) return { value: stored, fromUrl: false };
  } catch { /* Storage or URL parsing can fail in sandboxed previews. */ }
  return { value: 'auto', fromUrl: false };
}

export class QualityManager {
  constructor() {
    this.auto = detectTier();
    const initial = readPreference();
    this.preference = initial.value;
    this.preferenceFromUrl = initial.fromUrl;
    if (!initial.fromUrl) this.persist();
  }

  get tier() {
    return this.preference === 'auto' ? this.auto : this.preference;
  }

  get settings() {
    return QUALITY_PRESETS[this.tier];
  }

  get isAuto() {
    return this.preference === 'auto';
  }

  get autoTier() {
    return this.auto;
  }

  setPreference(value) {
    if (!PREFERENCES.includes(value)) return false;
    this.preference = value;
    this.preferenceFromUrl = false;
    this.persist();
    return true;
  }

  persist() {
    try {
      localStorage.setItem(STORAGE_KEY, this.preference);
    } catch { /* The game still works without persistence. */ }
  }
}
