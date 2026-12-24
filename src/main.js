import { Motion, RUN } from './motion.js';
import { bakeShadows, sunPosition } from './light.js';
import * as THREE from 'three';
import { createWorld } from './world.js';
import { Character } from './character.js';
import { createSecrets, updateSecrets } from './secrets.js';
import { QualityManager, QUALITY_PRESETS } from './quality.js';
import { createAudio } from './audio.js';
import { createDust } from './dust.js';
import './style.css';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'little-summer.discoveries.v1';
const HINT_KEY = 'little-summer.hint.v1';
const nextPaint = () => new Promise(resolve => requestAnimationFrame(resolve));
const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const INTRO_DURATION = 0.85;

export function boot() {
  const canvas = $('#world');
  const loading = $('#loading');
  const loadingBar = $('#loading-bar');
  const loadingLabel = $('#loading-label');
  const interactButton = $('#interact');
  const toast = $('#toast');
  if (!canvas || !loading || !loadingBar || !loadingLabel) return () => {};

  function loadingProgress(percent, label) {
    loadingBar.style.width = `${percent}%`;
    loadingLabel.textContent = label;
  }

  let disposed = false;
  const ac = new AbortController();
  const signal = ac.signal;
  const pending = new Set();
  const state = { raf: 0, renderer: null, audio: null, dust: null };
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      pending.delete(id);
      if (!disposed) fn();
    }, ms);
    pending.add(id);
    return id;
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    ac.abort();
    cancelAnimationFrame(state.raf);
    for (const id of pending) clearTimeout(id);
    pending.clear();
    state.audio?.dispose();
    state.dust?.dispose();
    try { state.renderer?.dispose(); } catch { /* context may already be gone */ }
    try { state.renderer?.forceContextLoss?.(); } catch { /* ignore */ }
    state.renderer = null;
    if (window.__controlsTest) delete window.__controlsTest;
    window.__summerReady = false;
  };

  start().catch(error => {
    if (disposed) return;
    console.error(error);
    const loadingLabel = document.querySelector('#loading-label');
    const loadingBar = document.querySelector('#loading-bar');
    if (loadingLabel) loadingLabel.textContent = 'This little world needs a WebGL-enabled browser. Please try a current version of Chrome, Edge, Firefox, or Safari.';
    if (loadingBar) {
      loadingBar.style.width = '100%';
      loadingBar.style.background = '#b96955';
    }
  });
  return dispose;

  async function start() {
  const quality = new QualityManager();
  let settings = quality.settings;
  let frameInterval = 1000 / settings.maxFps;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, settings.pixelRatio);

  loadingProgress(8, 'Gathering the sunshine…');
  await nextPaint();
  if (disposed) return;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.antialias, powerPreference: 'high-performance' });
  state.renderer = renderer;
  if (disposed) {
    try { renderer.dispose(); renderer.forceContextLoss?.(); } catch { /* ignore */ }
    state.renderer = null;
    return;
  }
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  document.body.classList.toggle('quality-low', !settings.cssEffects);
  canvas.dataset.tier = settings.tier;
  canvas.dataset.shadows = String(settings.shadows);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xaed8e5, 16, 103);

  const initialAspect = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(initialAspect < 0.8 ? 64 : 52, initialAspect, 0.1, 260);
  const hemisphere = new THREE.HemisphereLight(0xc1dfff, 0xdaa6a3, 1.88);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffe3ad, 2.55);
  sun.position.copy(sunPosition);
  scene.add(sun, sun.target);

  loadingProgress(28, 'Planting trees along the road…');
  await nextPaint();
  if (disposed) return;
  const world = createWorld(scene);
  const audio = createAudio();
  state.audio = audio;
  const dust = createDust(scene);
  state.dust = dust;
  canvas.dataset.originalMeshes = String(world.stats.originalCount);
  canvas.dataset.mergedMeshes = String(world.stats.mergedCount);

  loadingProgress(67, 'Opening the windows…');
  await nextPaint();
  if (disposed) return;
  const character = new Character(scene);
  character.reducedMotion = reduceMotion;
  const secrets = createSecrets(scene);

  let saved = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(parsed)) saved = parsed;
  } catch { /* Local storage can be unavailable on some file previews. */ }
  for (const secret of secrets) {
    if (saved.includes(secret.id)) {
      secret.found = true;
      secret.group.visible = false;
    }
  }

  const keys = new Set();
  const joystick = { x: 0, y: 0 };
  let mobileRunning = false;
  let loaded = false;
  let nearestSecret = null;
  let yaw = 0;
  let pitch = 0.155;
  let cameraDistance = 6.65;
  let targetCameraDistance = 6.65;
  let dragging = false;
  let dragPointer = null;
  let lastPointerX = 0;
  let lastPointerY = 0;
  const pointers = new Map();
  let pinchDistance = 0;
  const motion = new Motion();
  let toastTimer = null;
  let completionTimer = null;
  let completionPending = false;
  let resetArmed = false;
  let resetTimer = null;
  let lastFocus = null;
  let activeModal = null;
  let photoMode = false;
  let nextFrameAt = 0;
  let lastRenderedAt = 0;
  let hintTimer = null;
  let elapsed = 0;
  let introTime = 0;
  let introActive = !reduceMotion;
  let manualLookAt = -10;
  let cameraSway = 0;
  let padJumpHeld = false;
  const gamepad = { x: 0, y: 0, run: false };
  const adaptive = {
    dpr: pixelRatio,
    minDpr: Math.min(settings.tier === 'high' ? 0.75 : 0.65, Math.min(window.devicePixelRatio || 1, settings.maxPixelRatio)),
    maxDpr: Math.min(window.devicePixelRatio || 1, settings.maxPixelRatio),
    frames: 0,
    slow: 0,
    fast: 0,
    cooldown: 0,
    upgrades: 0,
    upgradeLocked: false,
    fpsReduced: false,
  };
  const cameraTarget = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const desiredCamera = new THREE.Vector3();
  let baseFov = camera.fov;
  let landDip = 0;
  const clock = new THREE.Clock();

  function applyPixelRatio(value) {
    const next = THREE.MathUtils.clamp(value, adaptive.minDpr, adaptive.maxDpr);
    if (Math.abs(next - adaptive.dpr) < 0.001 && Math.abs(renderer.getPixelRatio() - next) < 0.001) return;
    adaptive.dpr = next;
    renderer.setPixelRatio(next);
    canvas.dataset.pixelRatio = next.toFixed(2);
  }

  function applyQuality(nextSettings) {
    settings = nextSettings;
    frameInterval = 1000 / settings.maxFps;
    document.body.classList.toggle('quality-low', !settings.cssEffects);
    canvas.dataset.tier = settings.tier;
    canvas.dataset.shadows = String(settings.shadows);
    adaptive.maxDpr = Math.min(window.devicePixelRatio || 1, settings.maxPixelRatio);
    adaptive.minDpr = Math.min(settings.tier === 'high' ? 0.75 : 0.65, adaptive.maxDpr);
    adaptive.frames = adaptive.slow = adaptive.fast = 0;
    adaptive.cooldown = 1;
    adaptive.upgrades = 0;
    adaptive.upgradeLocked = false;
    adaptive.fpsReduced = false;
    applyPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));

    bakeShadows(renderer, world, settings.shadowMapSize);
    lastRenderedAt = 0;
  }

  function updateCounter() {
    const count = secrets.filter(secret => secret.found).length;
    $('#secret-count').textContent = count;
    $('#journal-open').setAttribute('aria-label', `Open secret journal, ${count} of ${secrets.length} discovered`);
    return count;
  }

  function renderJournal() {
    const list = $('#secret-list');
    list.replaceChildren();
    for (const secret of secrets) {
      const item = document.createElement('li');
      if (secret.found) item.className = 'is-found';
      const number = document.createElement('span');
      number.className = 'secret-list__number';
      number.textContent = String(secret.index + 1).padStart(2, '0');
      const icon = document.createElement('span');
      icon.className = 'secret-list__icon';
      icon.textContent = secret.found ? '✦' : '?';
      const copy = document.createElement('div');
      copy.className = 'secret-list__copy';
      const title = document.createElement('strong');
      title.textContent = secret.found ? secret.title : 'UNDISCOVERED';
      const hint = document.createElement('small');
      hint.textContent = secret.found ? secret.copy : secret.hint;
      copy.append(title, hint);
      item.append(number, icon, copy);
      list.append(item);
    }
  }

  function anyModalOpen() {
    return activeModal !== null;
  }

  function openModal(id) {
    if (!loaded) return;
    if (!activeModal) lastFocus = document.activeElement;
    closePhotoMode();
    hideWelcomeHint();
    keys.clear();
    motion.reset();
    joystick.x = joystick.y = 0;
    if (activeModal && activeModal !== id) $(`#${activeModal}`).hidden = true;
    if (id === 'journal-modal') renderJournal();
    if (id === 'complete-modal') completionPending = false;
    activeModal = id;
    $(`#${id}`).hidden = false;
    interactButton.hidden = true;
    const close = $(`#${id} .modal__close`) || $(`#${id} .primary-button`);
    close?.focus();
  }

  function closeModal(id) {
    const modal = $(`#${id}`);
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (activeModal === id) activeModal = null;
    clock.getDelta();
    lastRenderedAt = 0;
    if (lastFocus instanceof HTMLElement) lastFocus.focus({ preventScroll: true });
    if (completionPending && id !== 'complete-modal') {
      clearTimeout(completionTimer);
      completionTimer = setTimeout(showCompletion, 250);
    }
  }

  function showCompletion() {
    if (completionPending && !activeModal) openModal('complete-modal');
  }

  function enterPhotoMode() {
    if (!loaded || anyModalOpen() || photoMode) return;
    keys.clear();
    hideWelcomeHint();
    motion.reset();
    photoMode = true;
    document.body.classList.add('photo-mode');
    $('#photo-exit').hidden = false;
    $('.photo-tools').hidden = false;
    $('#photo-status').textContent = '';
  }

  function closePhotoMode() {
    if (!photoMode) return;
    photoMode = false;
    document.body.classList.remove('photo-mode');
    $('#photo-exit').hidden = true;
    $('.photo-tools').hidden = true;
  }

  function togglePhotoMode() {
    if (photoMode) closePhotoMode();
    else enterPhotoMode();
  }

  function capturePostcard() {
    if (!photoMode) return;
    const button = $('#photo-capture');
    button.disabled = true;
    try {
      // Render and read synchronously so the browser cannot clear the WebGL buffer first.
      renderer.render(scene, camera);
      const postcard = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = postcard;
      link.download = `little-summer-${new Date().toISOString().slice(0, 10)}.png`;
      document.body.append(link);
      link.click();
      link.remove();
      const flash = $('.photo-flash');
      flash.classList.remove('is-flashing');
      void flash.offsetWidth;
      flash.classList.add('is-flashing');
      $('#photo-status').textContent = 'Postcard saved to your downloads';
    } catch (error) {
      console.error(error);
      $('#photo-status').textContent = 'The postcard could not be saved. Please try again.';
    } finally {
      button.disabled = false;
    }
  }

  function collectNearest() {
    if (!loaded || anyModalOpen() || !nearestSecret || nearestSecret.found) return;
    const secret = nearestSecret;
    secret.found = true;
    secret.group.visible = false;
    nearestSecret = null;
    interactButton.hidden = true;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(secrets.filter(item => item.found).map(item => item.id)));
    } catch { /* The game still works without persistence. */ }

    const count = updateCounter();
    audio.chime();
    $('#toast-number').textContent = String(secret.index + 1).padStart(2, '0');
    $('#toast-title').textContent = secret.title;
    $('#toast-copy').textContent = secret.copy;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 5200);
    if (count === secrets.length) {
      completionPending = true;
      completionTimer = setTimeout(showCompletion, 1500);
    }
  }

  function hideWelcomeHint(persist = true) {
    const hint = $('#welcome-hint');
    if (!hint || hint.hidden) return;
    clearTimeout(hintTimer);
    hint.classList.remove('is-visible');
    hintTimer = setTimeout(() => { hint.hidden = true; }, 320);
    if (persist) {
      try { localStorage.setItem(HINT_KEY, '1'); } catch { /* Ignore storage errors. */ }
    }
  }

  function maybeShowWelcomeHint() {
    let seen = false;
    try { seen = localStorage.getItem(HINT_KEY) === '1'; } catch { /* Show the hint when storage is unavailable. */ }
    if (seen || activeModal || photoMode || character.phase > 0) return;
    const hint = $('#welcome-hint');
    if (!hint) return;
    hint.hidden = false;
    requestAnimationFrame(() => hint.classList.add('is-visible'));
    hintTimer = setTimeout(() => hideWelcomeHint(), 11000);
  }

  const qualityButtons = [...document.querySelectorAll('button[data-quality]')];
  function syncQualityUI() {
    for (const button of qualityButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.quality === quality.preference));
    }
    const resolved = $('#quality-resolved');
    if (resolved) {
      resolved.textContent = quality.isAuto
        ? `Auto — detected ${QUALITY_PRESETS[quality.autoTier].label}`
        : `Manual — ${settings.label}`;
    }
  }
  syncQualityUI();
  for (const button of qualityButtons) {
    button.addEventListener('click', () => {
      if (!quality.setPreference(button.dataset.quality)) return;
      applyQuality(quality.settings);
      syncQualityUI();
    });
  }
  $('#welcome-dismiss')?.addEventListener('click', () => hideWelcomeHint());

  $('#photo-toggle').addEventListener('click', togglePhotoMode);
  const soundButton = $('#sound-toggle');
  const syncSound = () => {
    if (!soundButton) return;
    const muted = audio.muted;
    soundButton.classList.toggle('is-muted', muted);
    soundButton.setAttribute('aria-pressed', String(!muted));
    soundButton.setAttribute('aria-label', muted ? 'Unmute afternoon sounds' : 'Mute afternoon sounds');
  };
  syncSound();
  soundButton?.addEventListener('click', () => {
    audio.unlock();
    const muted = audio.toggle();
    syncSound();
    if (!muted) audio.ui();
  }, { signal });
  $('#photo-exit').addEventListener('click', closePhotoMode);
  $('#photo-capture').addEventListener('click', capturePostcard);
  $('#info-open').addEventListener('click', () => openModal('info-modal'));
  $('#journal-open').addEventListener('click', () => openModal('journal-modal'));
  interactButton.addEventListener('click', collectNearest);
  document.querySelectorAll('[data-close]').forEach(element => {
    element.addEventListener('click', () => closeModal(element.dataset.close));
  });
  $('#reset-progress').addEventListener('click', () => {
    const button = $('#reset-progress');
    if (!resetArmed) {
      resetArmed = true;
      button.textContent = 'Tap again to confirm reset';
      button.classList.add('is-confirming');
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        resetArmed = false;
        button.textContent = 'Reset discoveries';
        button.classList.remove('is-confirming');
      }, 3500);
      return;
    }
    clearTimeout(resetTimer);
    resetArmed = false;
    button.textContent = 'Reset discoveries';
    button.classList.remove('is-confirming');
    for (const secret of secrets) {
      secret.found = false;
      secret.group.visible = true;
    }
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* Ignore storage errors. */ }
    toast.hidden = true;
    clearTimeout(toastTimer);
    clearTimeout(completionTimer);
    completionPending = false;
    updateCounter();
    renderJournal();
  });

  window.addEventListener('keydown', event => {
    audio.unlock();
    if (event.code === 'Tab') {
      const modal = activeModal ? $(`#${activeModal}`) : null;
      if (!modal) return;
      const focusable = [...modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter(element => !element.disabled && element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.code === 'Escape') {
      if (activeModal) closeModal(activeModal);
      else closePhotoMode();
      return;
    }
    if (event.code === 'KeyH' && !event.repeat) { togglePhotoMode(); return; }
    if (event.code === 'KeyP' && !event.repeat) { capturePostcard(); return; }
    if (anyModalOpen()) return;
    if (event.code === 'KeyE' && !event.repeat) collectNearest();
    if (event.code === 'Space' && !event.repeat && !photoMode) motion.pressJump();
    keys.add(event.code);
  }, { signal });
  window.addEventListener('keyup', event => {
    if (event.code === 'Space') motion.releaseJump();
    keys.delete(event.code);
  }, { signal });
  window.addEventListener('blur', () => {
    keys.clear();
    endMobileRun();
    resetJoystick({pointerId:joystickPointer});
    motion.reset();
    pointers.clear();
    dragging = false;
  }, { signal });

  canvas.addEventListener('pointerdown', event => {
    audio.unlock();
    if (!loaded || anyModalOpen() || (event.pointerType === 'mouse' && event.button !== 0)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const points = [...pointers.values()];
      pinchDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      dragging = false;
      dragPointer = null;
      return;
    }
    dragging = true;
    dragPointer = event.pointerId;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    manualLookAt = elapsed;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const points = [...pointers.values()];
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      targetCameraDistance = THREE.MathUtils.clamp(targetCameraDistance - (distance - pinchDistance) * 0.025, 4.2, 13);
      pinchDistance = distance;
      return;
    }
    if (!dragging || event.pointerId !== dragPointer) return;
    const dx = event.clientX - lastPointerX;
    const dy = event.clientY - lastPointerY;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    yaw -= dx * 0.005;
    pitch = THREE.MathUtils.clamp(pitch + dy * 0.0035, 0.08, 0.85);
    manualLookAt = elapsed;
  });
  function endDrag(event) {
    pointers.delete(event.pointerId);
    if (event.pointerId === dragPointer) {
      dragging = false;
      dragPointer = null;
    }
    if (pointers.size < 2) pinchDistance = 0;
    if (pointers.size === 1 && !dragging) {
      const [id, point] = [...pointers.entries()][0];
      dragPointer = id;
      dragging = true;
      lastPointerX = point.x;
      lastPointerY = point.y;
    }
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    targetCameraDistance = THREE.MathUtils.clamp(targetCameraDistance + event.deltaY * 0.008, 4.2, 13);
    manualLookAt = elapsed;
  }, { passive: false });

  const joystickElement = $('#joystick');
  const joystickKnob = $('#joystick-knob');
  let joystickPointer = null;
  function updateJoystick(event) {
    const bounds = joystickElement.getBoundingClientRect();
    let x = event.clientX - (bounds.left + bounds.width / 2);
    let y = event.clientY - (bounds.top + bounds.height / 2);
    const max = 35;
    const length = Math.hypot(x, y);
    if (length > max) { x = x / length * max; y = y / length * max; }
    joystick.x = x / max;
    joystick.y = -y / max;
    joystickKnob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
  }
  joystickElement.addEventListener('pointerdown', event => {
    audio.unlock();
    event.preventDefault();
    event.stopPropagation();
    joystickPointer = event.pointerId;
    joystickElement.setPointerCapture(event.pointerId);
    updateJoystick(event);
  });
  joystickElement.addEventListener('pointermove', event => {
    if (event.pointerId === joystickPointer) updateJoystick(event);
  });
  function resetJoystick(event) {
    if (event.pointerId !== joystickPointer) return;
    joystickPointer = null;
    joystick.x = joystick.y = 0;
    joystickKnob.style.transform = 'translate(-50%, -50%)';
  }
  joystickElement.addEventListener('pointerup', resetJoystick);
  joystickElement.addEventListener('pointercancel', resetJoystick);

  const runButton = $('#mobile-run');
  runButton.addEventListener('pointerdown', event => {
    event.preventDefault();
    runButton.setPointerCapture(event.pointerId);
    mobileRunning = true;
    runButton.classList.add('is-active');
  });
  function endMobileRun() {
    mobileRunning = false;
    runButton.classList.remove('is-active');
  }
  runButton.addEventListener('pointerup', endMobileRun);
  runButton.addEventListener('pointercancel', endMobileRun);

  const jumpButton = $('#mobile-jump');
  jumpButton?.addEventListener('pointerdown', event => {
    event.preventDefault();
    jumpButton.setPointerCapture(event.pointerId);
    if (!photoMode && !anyModalOpen()) motion.pressJump();
    jumpButton.classList.add('is-active');
  });
  const endMobileJump = () => {
    motion.releaseJump();
    jumpButton?.classList.remove('is-active');
  };
  jumpButton?.addEventListener('pointerup', endMobileJump);
  jumpButton?.addEventListener('pointercancel', endMobileJump);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    baseFov = camera.aspect < 0.8 ? 64 : 52;
    camera.fov = baseFov + (reduceMotion ? 0 : character.sprint * 3.5);
    camera.updateProjectionMatrix();
    adaptive.maxDpr = Math.min(window.devicePixelRatio || 1, settings.maxPixelRatio);
    adaptive.minDpr = Math.min(settings.tier === 'high' ? 0.75 : 0.65, adaptive.maxDpr);
    adaptive.dpr = Math.min(adaptive.dpr, adaptive.maxDpr);
    if (renderer.getPixelRatio() !== adaptive.dpr) renderer.setPixelRatio(adaptive.dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }, { signal });

  function pollGamepad(dt) {
    let pad = null;
    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      pad = pads && pads[0];
    }
    if (!pad || activeModal || photoMode || !loaded) {
      gamepad.x = gamepad.y = 0;
      gamepad.run = false;
      if (padJumpHeld) {
        padJumpHeld = false;
        motion.releaseJump();
      }
      return;
    }
    const dead = value => Math.abs(value) < 0.18 ? 0 : (value - Math.sign(value) * 0.18) / 0.82;
    gamepad.x = dead(pad.axes[0] || 0);
    gamepad.y = -dead(pad.axes[1] || 0);
    const pressed = index => !!(pad.buttons[index] && pad.buttons[index].pressed);
    const jump = pressed(0);
    if (jump && !padJumpHeld) motion.pressJump();
    if (!jump && padJumpHeld) motion.releaseJump();
    padJumpHeld = jump;
    gamepad.run = pressed(7) || pressed(5);
    const lookX = dead(pad.axes[2] || 0), lookY = dead(pad.axes[3] || 0);
    if (lookX || lookY) {
      yaw -= lookX * dt * 2.4;
      pitch = THREE.MathUtils.clamp(pitch + lookY * dt * 1.6, 0.08, 0.85);
      manualLookAt = elapsed;
    }
  }

  function updatePlayer(dt) {
    const x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) + joystick.x + gamepad.x;
    const y = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')) + joystick.y + gamepad.y;
    const running = keys.has('ShiftLeft') || keys.has('ShiftRight') || mobileRunning || gamepad.run;
    if (!photoMode && !character.phase && Math.hypot(x,y) > .08) {
      hideWelcomeHint();
      document.body.classList.add('exploring');
    }
    const stepped = motion.advance(character, world, dt, photoMode ? 0 : x, photoMode ? 0 : y, yaw, running);
    const feetY = character.group.position.y - motion.yOff;
    if (motion.tookOff) {
      audio.jump();
      if (!reduceMotion) {
        landDip = -0.11;
        dust.burst(character.group.position.x, feetY, character.group.position.z, 0.75);
      }
    } else if (motion.landingImpact > 0.6) {
      audio.land(motion.landingImpact);
      if (!reduceMotion) {
        landDip = Math.min(.24, motion.landingImpact * .042);
        dust.burst(character.group.position.x, feetY, character.group.position.z, Math.min(1.4, motion.landingImpact / 5));
      }
    } else if (stepped && motion.grounded && motion.velocity.length() > 1.1) {
      audio.step(motion.velocity.length());
    }
  }

  let boom = 0;
  function updateCamera(dt, snap = false) {
    cameraDistance = THREE.MathUtils.lerp(cameraDistance, targetCameraDistance, snap ? 1 : 1 - Math.exp(-dt * 12));
    const p = character.group.position;
    // The camera eases back behind the character after a quiet spell of manual
    // orbiting, catching up fastest when the run points back toward the viewer.
    if (loaded && !photoMode && !reduceMotion && !dragging && pointers.size === 0
      && elapsed - manualLookAt > 1.6 && dt > 0) {
      const speedFactor = THREE.MathUtils.clamp(motion.velocity.length() / RUN, 0, 1);
      if (speedFactor > .05) {
        const facingX = Math.sin(character.heading), facingZ = Math.cos(character.heading);
        const camX = Math.sin(yaw), camZ = Math.cos(yaw);
        const toward = THREE.MathUtils.clamp(-(facingX * camX + facingZ * camZ), 0, 1);
        if (toward > .001) {
          const blend = 1 - Math.exp(-dt * 1.8 * toward * speedFactor);
          yaw += angleDelta(yaw, character.heading + Math.PI) * blend;
        }
      }
    }
    // Look slightly ahead of the run and dip a touch on landing.
    const lead = reduceMotion ? 0 : .12;
    landDip = THREE.MathUtils.damp(landDip, 0, 9, dt);
    const groundY = p.y - motion.yOff;
    const lookY = groundY + 1.66 + motion.yOff * 0.22 - landDip;
    desiredTarget.set(p.x + motion.velocity.x * lead, lookY, p.z + motion.velocity.z * lead);
    cameraTarget.lerp(desiredTarget,snap ? 1 : 1-Math.exp(-dt*38));
    // Slow organic sway so the frame breathes like a hand-held camera.
    let swayYaw = 0, swayPitch = 0;
    if (!reduceMotion && loaded && !photoMode && dt > 0) {
      cameraSway += dt;
      const amp = 1 + character.sprint * .9;
      swayYaw = (Math.sin(cameraSway * .55 + 1.2) * .003 + Math.sin(cameraSway * 1.31 + 4.1) * .0014) * amp;
      swayPitch = (Math.sin(cameraSway * .47 + .3) * .002 + Math.sin(cameraSway * .9 + 2.2) * .0008) * amp;
    }
    // Opening reveal: the view settles in from a little higher and further back.
    const introT = introActive ? THREE.MathUtils.clamp(introTime / INTRO_DURATION, 0, 1) : 1;
    const introEase = introActive ? easeOutCubic(introT) : 1;
    const introZoom = (1 - introEase) * 3.2;
    const introLift = (1 - introEase) * .06;
    const camYaw = yaw + swayYaw;
    const camPitch = THREE.MathUtils.clamp(pitch + swayPitch + introLift, 0.06, 0.92);
    desiredCamera.set(Math.sin(camYaw)*Math.cos(camPitch),Math.sin(camPitch),Math.cos(camYaw)*Math.cos(camPitch));
    const distance = cameraDistance + (reduceMotion ? 0 : character.sprint*.58) + introZoom;
    const limit = world.cameraLimit(cameraTarget,desiredCamera,distance);
    boom = snap || boom > limit ? limit : THREE.MathUtils.damp(boom,limit,14,dt);
    character.group.visible = boom > 1.05;
    camera.position.copy(cameraTarget).addScaledVector(desiredCamera,boom);
    camera.lookAt(cameraTarget);
    world.sky.position.copy(camera.position);
    const targetFov = baseFov + (reduceMotion ? 0 : character.sprint * 3.5) + (1 - introEase) * 5;
    if (Math.abs(camera.fov - targetFov) > .01) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 8, dt);
      camera.updateProjectionMatrix();
    }
    if (introActive && introT >= 1) introActive = false;
  }

  function updateNearestSecret() {
    nearestSecret = null;
    let nearestDistance = 3;
    for (const secret of secrets) {
      if (secret.found) continue;
      const dx = secret.group.position.x - character.group.position.x;
      const dz = secret.group.position.z - character.group.position.z;
      const distance = Math.hypot(dx, dz);
      secret.group.visible = distance < 38;
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestSecret = secret;
      }
    }
    interactButton.hidden = !nearestSecret || activeModal !== null || photoMode;
  }

  updateCounter();
  syncQualityUI();
  updateCamera(0, true);
  updateNearestSecret();
  if (disposed) return;

  loadingProgress(100, 'Your afternoon is ready.');
  renderer.render(scene, camera);
  canvas.dataset.drawCalls = String(renderer.info.render.calls);
  canvas.dataset.triangles = String(renderer.info.render.triangles);
  canvas.dataset.tier = settings.tier;
  canvas.dataset.pixelRatio = adaptive.dpr.toFixed(2);

  window.__controlsTest = {
    getYaw: () => character.heading,
    getCameraYaw: () => yaw,
    getSpeed: () => motion.velocity.length(),
    getPos: () => {
      const p = character.group.position;
      return { x: p.x, y: p.y, z: p.z, air: motion.yOff };
    },
    setKeys(codes) {
      keys.clear();
      for (const code of codes || []) keys.add(code);
    },
    jump() { motion.pressJump(); },
    releaseJump() { motion.releaseJump(); },
  };
  window.__summerReady = true;

  // Adaptive resolution: step the pixel ratio down when frames run long, and creep
  // back up only after a long stretch of steady frames. Any downgrade after an
  // upgrade locks upgrades for the current tier so quality cannot oscillate.
  function trackPerformance(now) {
    if (!lastRenderedAt) {
      lastRenderedAt = now;
      return;
    }
    const delta = now - lastRenderedAt;
    lastRenderedAt = now;
    adaptive.frames++;
    if (delta > Math.max(frameInterval,1000/60) * 1.6) adaptive.slow++;
    else if (delta < Math.max(frameInterval,1000/60) * 1.35) adaptive.fast++;
    if (adaptive.frames < 60) return;
    const total = adaptive.frames;
    const slow = adaptive.slow;
    const fast = adaptive.fast;
    adaptive.frames = adaptive.slow = adaptive.fast = 0;
    if (adaptive.cooldown > 0) {
      adaptive.cooldown--;
      return;
    }
    if (slow / total > 0.25) {
      if (adaptive.dpr > adaptive.minDpr + 0.01) {
        if (adaptive.upgrades > 0) adaptive.upgradeLocked = true;
        applyPixelRatio(Math.max(adaptive.minDpr, adaptive.dpr - 0.15));
        adaptive.upgrades = 0;
      } else if (!adaptive.fpsReduced) {
        adaptive.fpsReduced = true;
        frameInterval = 1000 / 30;
      }
      adaptive.cooldown = 1;
      return;
    }
    if (adaptive.fpsReduced && slow === 0 && delta < 36) {
      adaptive.fpsReduced = false;
      frameInterval = 1000 / settings.maxFps;
      adaptive.cooldown = 2;
      return;
    }
    if (slow === 0 && fast / total > 0.85 && adaptive.dpr < adaptive.maxDpr - 0.01
      && !adaptive.fpsReduced && !adaptive.upgradeLocked && adaptive.upgrades < 3) {
      applyPixelRatio(Math.min(adaptive.maxDpr, adaptive.dpr + 0.1));
      adaptive.upgrades++;
      adaptive.cooldown = 2;
    }
  }

  function animate(now) {
    if (disposed) return;
    state.raf = requestAnimationFrame(animate);
    if (document.hidden) return;
    if (now < nextFrameAt - 0.5) return;
    nextFrameAt = Math.max(nextFrameAt + frameInterval, now + frameInterval * .5);
    if (activeModal) {
      clock.getDelta();
      return;
    }
    const dt = Math.min(clock.getDelta(), 0.1);
    elapsed += dt;
    if (loaded && introActive) introTime += dt;
    if (loaded) {
      pollGamepad(dt);
      updatePlayer(dt);
      updateCamera(dt);
      updateNearestSecret();
    }
    if (!reduceMotion) {
      const p = character.group.position;
      world.update(dt, elapsed, { x: p.x, z: p.z, speed: motion.velocity.length() });
      updateSecrets(secrets, elapsed);
      dust.update(dt);
    }

    renderer.render(scene, camera);
    trackPerformance(now);
  }
  state.raf = requestAnimationFrame(animate);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear();
      endMobileRun();
      clock.getDelta();
    } else {
      if (audio) audio.unlock();
      clock.getDelta();
      nextFrameAt = 0;
      lastRenderedAt = 0;
      adaptive.frames = adaptive.slow = adaptive.fast = 0;
    }
  }, { signal });
  canvas.addEventListener('webglcontextlost', event => {
    if (disposed) return;
    event.preventDefault();
    loaded = false;
    loading.hidden = false;
    loading.classList.remove('is-done');
    loadingLabel.textContent = 'The view went away for a moment. Restoring your afternoon…';
  }, { signal });
  canvas.addEventListener('webglcontextrestored', () => {
    if (!disposed) window.location.reload();
  }, { signal });

  loaded = true;
  introTime = 0;
  introActive = !reduceMotion;
  if (introActive) {
    document.body.classList.add('is-intro');
    later(() => document.body.classList.remove('is-intro'), 520);
  }
  loading.classList.add('is-done');
  later(() => { loading.hidden = true; }, 260);
  later(maybeShowWelcomeHint, 900);
  later(() => {
    if (disposed) return;
    bakeShadows(renderer, world, settings.shadowMapSize);
    renderer.compileAsync(scene, camera).catch(() => {});
  }, 40);
}
}

boot();
