import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/dm-sans/latin-700.css';
import '@fontsource/dm-serif-display/latin-400.css';
import './style.css';
import * as THREE from 'three';
import { createWorld } from './world.js';
import { Character } from './character.js';
import { createSecrets, updateSecrets } from './secrets.js';
import { AudioManager } from './audio.js';
import { QualityManager, QUALITY_PRESETS } from './quality.js';

const $ = selector => document.querySelector(selector);
const canvas = $('#world');
const loading = $('#loading');
const loadingBar = $('#loading-bar');
const loadingLabel = $('#loading-label');
const interactButton = $('#interact');
const toast = $('#toast');
const STORAGE_KEY = 'little-summer.discoveries.v1';
const HINT_KEY = 'little-summer.hint.v1';
const nextPaint = () => new Promise(resolve => requestAnimationFrame(resolve));

function loadingProgress(percent, label) {
  loadingBar.style.width = `${percent}%`;
  loadingLabel.textContent = label;
}

async function boot() {
  const quality = new QualityManager();
  let settings = quality.settings;
  let maxFps = settings.maxFps;
  let frameInterval = 1000 / maxFps;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, settings.pixelRatio);

  loadingProgress(8, 'Gathering the sunshine…');
  await nextPaint();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.antialias, powerPreference: 'high-performance' });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = settings.shadows;
  renderer.shadowMap.type = settings.shadowType === 'soft' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  document.body.classList.toggle('quality-low', !settings.cssEffects);
  canvas.dataset.tier = settings.tier;
  canvas.dataset.shadows = String(settings.shadows);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8ed3e6);
  scene.fog = new THREE.Fog(0x9dd7df, 65, 145);

  const initialAspect = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(initialAspect < 0.8 ? 64 : 52, initialAspect, 0.1, 180);
  const hemisphere = new THREE.HemisphereLight(0xfff1d2, 0x668568, 2.15);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffdfaa, 3.1);
  sun.position.set(-32, 52, 28);
  sun.castShadow = settings.shadows;
  sun.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
  sun.shadow.camera.left = -44;
  sun.shadow.camera.right = 44;
  sun.shadow.camera.top = 44;
  sun.shadow.camera.bottom = -44;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 145;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);

  loadingProgress(28, 'Planting trees along the road…');
  await nextPaint();
  const world = createWorld(scene);
  canvas.dataset.originalMeshes = String(world.stats.originalCount);
  canvas.dataset.mergedMeshes = String(world.stats.mergedCount);

  loadingProgress(67, 'Opening the windows…');
  await nextPaint();
  const character = new Character(scene);
  const secrets = createSecrets(scene);
  const audio = new AudioManager();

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
  let pitch = 0.34;
  let cameraDistance = 7.5;
  let targetCameraDistance = 7.5;
  let dragging = false;
  let dragPointer = null;
  let lastPointerX = 0;
  let lastPointerY = 0;
  const pointers = new Map();
  let pinchDistance = 0;
  let stepTimer = 0;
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
  let shadowFrame = 0;
  let hintTimer = null;
  let lastShadowHeading = character.heading;
  const lastShadowPosition = character.group.position.clone();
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
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const movement = new THREE.Vector3();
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
    maxFps = settings.maxFps;
    frameInterval = 1000 / maxFps;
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

    const nextType = settings.shadowType === 'soft' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    const nextSize = settings.shadowMapSize;
    const recompile = renderer.shadowMap.enabled !== settings.shadows
      || renderer.shadowMap.type !== nextType
      || sun.castShadow !== settings.shadows;
    renderer.shadowMap.enabled = settings.shadows;
    renderer.shadowMap.type = nextType;
    sun.castShadow = settings.shadows;
    if (sun.shadow.mapSize.x !== nextSize || sun.shadow.mapSize.y !== nextSize) {
      sun.shadow.mapSize.set(nextSize, nextSize);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    if (recompile) {
      scene.traverse(object => {
        if (!object.material) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.needsUpdate = true;
      });
    }
    renderer.shadowMap.needsUpdate = true;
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
    joystick.x = joystick.y = 0;
    if (activeModal && activeModal !== id) $(`#${activeModal}`).hidden = true;
    if (id === 'journal-modal') renderJournal();
    if (id === 'complete-modal') completionPending = false;
    activeModal = id;
    $(`#${id}`).hidden = false;
    interactButton.hidden = true;
    audio.click();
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
    audio.click();
    if (lastFocus instanceof HTMLElement) lastFocus.focus({ preventScroll: true });
    if (completionPending && id !== 'complete-modal') {
      clearTimeout(completionTimer);
      completionTimer = setTimeout(showCompletion, 250);
    }
  }

  function showCompletion() {
    if (completionPending && !activeModal) openModal('complete-modal');
  }

  function toggleSound() {
    const enabled = audio.toggle();
    const button = $('#sound-toggle');
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Turn sound off' : 'Turn sound on');
  }

  function enterPhotoMode() {
    if (!loaded || anyModalOpen() || photoMode) return;
    keys.clear();
    hideWelcomeHint();
    photoMode = true;
    document.body.classList.add('photo-mode');
    $('#photo-exit').hidden = false;
    $('.photo-tools').hidden = false;
    $('#photo-status').textContent = '';
    audio.click();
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
      audio.chime();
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
    audio.chime();

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(secrets.filter(item => item.found).map(item => item.id)));
    } catch { /* The game still works without persistence. */ }

    const count = updateCounter();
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
    if (seen) return;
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
      audio.click();
    });
  }
  $('#welcome-dismiss')?.addEventListener('click', () => hideWelcomeHint());

  $('#sound-toggle').addEventListener('click', toggleSound);
  $('#photo-toggle').addEventListener('click', togglePhotoMode);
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
      audio.click();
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
    audio.click();
  });

  window.addEventListener('keydown', event => {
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
    if (event.code === 'KeyM' && !event.repeat) { toggleSound(); return; }
    if (event.code === 'KeyH' && !event.repeat) { togglePhotoMode(); return; }
    if (event.code === 'KeyP' && !event.repeat) { capturePostcard(); return; }
    if (anyModalOpen()) return;
    if ((event.code === 'KeyE' || event.code === 'Space') && !event.repeat) collectNearest();
    keys.add(event.code);
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => { keys.clear(); mobileRunning = false; });

  canvas.addEventListener('pointerdown', event => {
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

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = camera.aspect < 0.8 ? 64 : 52;
    camera.updateProjectionMatrix();
    adaptive.maxDpr = Math.min(window.devicePixelRatio || 1, settings.maxPixelRatio);
    adaptive.minDpr = Math.min(settings.tier === 'high' ? 0.75 : 0.65, adaptive.maxDpr);
    adaptive.dpr = Math.min(adaptive.dpr, adaptive.maxDpr);
    if (renderer.getPixelRatio() !== adaptive.dpr) renderer.setPixelRatio(adaptive.dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  function updatePlayer(dt) {
    let inputX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joystick.x;
    let inputY = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + joystick.y;
    const inputLength = Math.hypot(inputX, inputY);
    if (inputLength > 1) { inputX /= inputLength; inputY /= inputLength; }
    const moving = Math.hypot(inputX, inputY) > 0.08 && !anyModalOpen();
    const running = moving && (keys.has('ShiftLeft') || keys.has('ShiftRight') || mobileRunning);

    if (moving) {
      forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      right.set(Math.cos(yaw), 0, -Math.sin(yaw));
      movement.copy(forward).multiplyScalar(inputY).addScaledVector(right, inputX).normalize();
      const speed = running ? 7 : 4.1;
      const dx = movement.x * speed * dt;
      const dz = movement.z * speed * dt;
      const px = character.group.position.x;
      const pz = character.group.position.z;
      if (world.canMove(px + dx, pz + dz)) {
        character.group.position.x += dx;
        character.group.position.z += dz;
      } else {
        if (world.canMove(px + dx, pz)) character.group.position.x += dx;
        if (world.canMove(character.group.position.x, pz + dz)) character.group.position.z += dz;
      }
      character.face(movement, dt);
      stepTimer -= dt;
      if (stepTimer <= 0) {
        audio.step(running);
        stepTimer = running ? 0.25 : 0.38;
      }
    } else {
      stepTimer = 0;
    }
    character.update(dt, moving, running);
  }

  function updateCamera(dt, snap = false) {
    cameraDistance = THREE.MathUtils.lerp(cameraDistance, targetCameraDistance, snap ? 1 : 1 - Math.exp(-dt * 10));
    const horizontal = Math.cos(pitch) * cameraDistance;
    desiredCamera.set(
      character.group.position.x + Math.sin(yaw) * horizontal,
      character.group.position.y + 1.2 + Math.sin(pitch) * cameraDistance,
      character.group.position.z + Math.cos(yaw) * horizontal,
    );
    const blend = snap ? 1 : 1 - Math.exp(-dt * 9);
    camera.position.lerp(desiredCamera, blend);
    desiredTarget.set(character.group.position.x, character.group.position.y + 1.25, character.group.position.z);
    cameraTarget.lerp(desiredTarget, blend);
    camera.lookAt(cameraTarget);
    sun.target.position.copy(character.group.position);
    sun.position.set(character.group.position.x - 32, 52, character.group.position.z + 28);
  }

  function updateNearestSecret() {
    nearestSecret = null;
    let nearestDistance = 3;
    for (const secret of secrets) {
      if (secret.found) continue;
      const dx = secret.group.position.x - character.group.position.x;
      const dz = secret.group.position.z - character.group.position.z;
      const distance = Math.hypot(dx, dz);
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
  sun.target.position.copy(character.group.position);
  loadingProgress(92, 'Warming up the afternoon light…');
  await nextPaint();
  try { await renderer.compileAsync(scene, camera); } catch { /* Compilation is an optimization; the first render also works. */ }
  loadingProgress(100, 'Your afternoon is ready.');
  renderer.render(scene, camera);
  canvas.dataset.drawCalls = String(renderer.info.render.calls);
  canvas.dataset.triangles = String(renderer.info.render.triangles);
  canvas.dataset.tier = settings.tier;
  canvas.dataset.pixelRatio = adaptive.dpr.toFixed(2);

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
    if (delta > frameInterval * 1.6) adaptive.slow++;
    else if (delta < frameInterval * 1.35) adaptive.fast++;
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
    if (slow === 0 && fast / total > 0.85 && adaptive.dpr < adaptive.maxDpr - 0.01
      && !adaptive.fpsReduced && !adaptive.upgradeLocked && adaptive.upgrades < 3) {
      applyPixelRatio(Math.min(adaptive.maxDpr, adaptive.dpr + 0.1));
      adaptive.upgrades++;
      adaptive.cooldown = 2;
    }
  }

  let elapsed = 0;
  function animate(now) {
    requestAnimationFrame(animate);
    if (document.hidden) return;
    if (now < nextFrameAt - 0.5) return;
    nextFrameAt = Math.max(nextFrameAt + frameInterval, now - 0.5);
    // Modals freeze the scene behind them: no wasted GPU work while reading.
    if (activeModal) {
      clock.getDelta();
      audio.update(elapsed);
      return;
    }
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    if (loaded) {
      updatePlayer(dt);
      updateCamera(dt);
      updateNearestSecret();
    }
    if (!reduceMotion) {
      world.update(dt, elapsed);
      updateSecrets(secrets, elapsed);
    }
    audio.update(elapsed);

    // Shadows only re-render when the player moves, or on a slow cadence so
    // character and secret animation still cast a live shadow.
    if (settings.shadows) {
      shadowFrame++;
      const moved = character.group.position.distanceToSquared(lastShadowPosition) > 0.0004
        || Math.abs(character.heading - lastShadowHeading) > 0.01;
      if (moved || shadowFrame % (settings.tier === 'high' ? 2 : 3) === 0) {
        renderer.shadowMap.needsUpdate = true;
        lastShadowPosition.copy(character.group.position);
        lastShadowHeading = character.heading;
      }
    }

    renderer.render(scene, camera);
    trackPerformance(now);
  }
  animate(performance.now());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear();
      endMobileRun();
      clock.getDelta();
      audio.suspend();
    } else {
      clock.getDelta();
      nextFrameAt = 0;
      lastRenderedAt = 0;
      adaptive.frames = adaptive.slow = adaptive.fast = 0;
      audio.resume();
    }
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    loaded = false;
    loading.hidden = false;
    loading.classList.remove('is-done');
    loadingLabel.textContent = 'The view went away for a moment. Restoring your afternoon…';
  });
  canvas.addEventListener('webglcontextrestored', () => window.location.reload());

  loaded = true;
  loading.classList.add('is-done');
  setTimeout(() => { loading.hidden = true; }, 700);
  setTimeout(maybeShowWelcomeHint, 1500);
}

boot().catch(error => {
  console.error(error);
  loadingLabel.textContent = 'This little world needs a WebGL-enabled browser. Please try a current version of Chrome, Edge, Firefox, or Safari.';
  loadingBar.style.width = '100%';
  loadingBar.style.background = '#b96955';
});
