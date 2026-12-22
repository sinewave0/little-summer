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

const $ = selector => document.querySelector(selector);
const canvas = $('#world');
const loading = $('#loading');
const loadingBar = $('#loading-bar');
const loadingLabel = $('#loading-label');
const interactButton = $('#interact');
const toast = $('#toast');
const STORAGE_KEY = 'little-summer.discoveries.v1';
const nextPaint = () => new Promise(resolve => requestAnimationFrame(resolve));

function loadingProgress(percent, label) {
  loadingBar.style.width = `${percent}%`;
  loadingLabel.textContent = label;
}

async function boot() {
  loadingProgress(8, 'Gathering the sunshine…');
  await nextPaint();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const preferredPixelRatio = Math.min(window.devicePixelRatio || 1, window.matchMedia('(pointer: coarse)').matches ? 1.5 : 1.75);
  renderer.setPixelRatio(preferredPixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8ed3e6);
  scene.fog = new THREE.Fog(0x9dd7df, 65, 145);

  const initialAspect = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(initialAspect < 0.8 ? 64 : 52, initialAspect, 0.1, 240);
  const hemisphere = new THREE.HemisphereLight(0xfff1d2, 0x668568, 2.15);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffdfaa, 3.1);
  sun.position.set(-32, 52, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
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
  const cameraTarget = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const desiredCamera = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const movement = new THREE.Vector3();
  const clock = new THREE.Clock();

  function updateCounter() {
    const count = secrets.filter(secret => secret.found).length;
    $('#secret-count').textContent = count;
    $('#journal-open').setAttribute('aria-label', `Open secret journal, ${count} of 5 discovered`);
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
    return Boolean(document.querySelector('.modal:not([hidden])'));
  }

  function openModal(id) {
    if (!loaded) return;
    const alreadyOpen = anyModalOpen();
    if (!alreadyOpen) lastFocus = document.activeElement;
    closePhotoMode();
    keys.clear();
    joystick.x = joystick.y = 0;
    if (id === 'journal-modal') renderJournal();
    if (id === 'complete-modal') completionPending = false;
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
    audio.click();
    if (lastFocus instanceof HTMLElement) lastFocus.focus({ preventScroll: true });
    if (completionPending && id !== 'complete-modal') {
      clearTimeout(completionTimer);
      completionTimer = setTimeout(showCompletion, 250);
    }
  }

  function showCompletion() {
    if (completionPending && !anyModalOpen()) openModal('complete-modal');
  }

  function toggleSound() {
    const enabled = audio.toggle();
    const button = $('#sound-toggle');
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Turn sound off' : 'Turn sound on');
  }

  function enterPhotoMode() {
    if (!loaded || anyModalOpen()) return;
    keys.clear();
    document.body.classList.add('photo-mode');
    $('#photo-exit').hidden = false;
    $('.photo-tools').hidden = false;
    $('#photo-status').textContent = '';
    audio.click();
  }

  function closePhotoMode() {
    document.body.classList.remove('photo-mode');
    $('#photo-exit').hidden = true;
    $('.photo-tools').hidden = true;
  }

  function togglePhotoMode() {
    if (document.body.classList.contains('photo-mode')) closePhotoMode();
    else enterPhotoMode();
  }

  function capturePostcard() {
    if (!document.body.classList.contains('photo-mode')) return;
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
      const modal = document.querySelector('.modal:not([hidden])');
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
      const open = document.querySelector('.modal:not([hidden])');
      if (open) closeModal(open.id);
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
    renderer.setPixelRatio(preferredPixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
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
    const blend = snap ? 1 : 1 - Math.exp(-dt * 7);
    camera.position.lerp(desiredCamera, blend);
    desiredTarget.set(character.group.position.x, character.group.position.y + 1.25, character.group.position.z);
    cameraTarget.lerp(desiredTarget, blend);
    camera.lookAt(cameraTarget);
    sun.target.position.copy(character.group.position);
    sun.position.set(character.group.position.x - 32, 52, character.group.position.z + 28);
  }

  function updateNearestSecret() {
    nearestSecret = null;
    let nearestDistance = 2.75;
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
    interactButton.hidden = !nearestSecret || anyModalOpen() || document.body.classList.contains('photo-mode');
  }

  updateCounter();
  updateCamera(0, true);
  sun.target.position.copy(character.group.position);
  loadingProgress(92, 'Warming up the afternoon light…');
  await nextPaint();
  try { await renderer.compileAsync(scene, camera); } catch { /* Compilation is an optimization; the first render also works. */ }
  loadingProgress(100, 'Your afternoon is ready.');
  renderer.render(scene, camera);
  canvas.dataset.drawCalls = String(renderer.info.render.calls);
  canvas.dataset.triangles = String(renderer.info.render.triangles);

  let elapsed = 0;
  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden) return;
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
    renderer.render(scene, camera);
  }
  animate();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear();
      endMobileRun();
      clock.getDelta();
      audio.suspend();
    } else {
      clock.getDelta();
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
}

boot().catch(error => {
  console.error(error);
  loadingLabel.textContent = 'This little world needs a WebGL-enabled browser. Please try a current version of Chrome, Edge, Firefox, or Safari.';
  loadingBar.style.width = '100%';
  loadingBar.style.background = '#b96955';
});
