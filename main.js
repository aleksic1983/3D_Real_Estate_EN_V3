import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { demoApartments, statusNames } from './apartments.js';

// Digital Nest 3D Real Estate — V8.3. Preserved exterior interaction + dedicated apartment pages.
const $ = (id) => document.getElementById(id);
const viewer = $('viewer');
const loadLayer = $('loading');
const progressBar = $('progress-bar');
const status = $('model-status');
const loadingTitle = $('loading-title');
const loadingDesc = $('loading-desc');
const retry = $('retry-button');
const autoBtn = $('auto-rotate');
const viewButtons = [...document.querySelectorAll('[data-view]')];

// Use the original four controls on both layouts: on narrow screens, relocate them
// right beneath the 3D viewport, where changes remain visually connected to it.
const quickViewsSection = document.querySelector('.views-section');
const quickViewsOriginalPlace = document.createComment('Original quick views location');
quickViewsSection.parentNode.insertBefore(quickViewsOriginalPlace, quickViewsSection);
const quickViewsStacked = window.matchMedia('(max-width: 850px)');
function positionQuickViews() {
  if (quickViewsStacked.matches) {
    // Keep both angle selection and auto-rotation directly under the 3D viewer.
    // Move the existing controls, never duplicate them or their event listeners.
    document.querySelector('.viewer-area').insertAdjacentElement('afterend', quickViewsSection);
    quickViewsSection.insertAdjacentElement('afterend', autoBtn);
    quickViewsSection.classList.add('views-section--mobile');
    autoBtn.classList.add('auto-row--mobile');
  } else {
    // Restore the original right-sidebar layout on desktop.
    quickViewsOriginalPlace.parentNode.insertBefore(quickViewsSection, quickViewsOriginalPlace.nextSibling);
    quickViewsSection.insertAdjacentElement('afterend', autoBtn);
    quickViewsSection.classList.remove('views-section--mobile');
    autoBtn.classList.remove('auto-row--mobile');
  }
}
positionQuickViews();
quickViewsStacked.addEventListener('change', positionQuickViews);

// Show the help card only on a browser's first visit, not after returning from
// apartment details or after reopening the browser. Storage may be unavailable.
const helpPill = $('help-pill');
const HELP_SEEN_KEY = 'dn-3d-real-estate-help-shown-v1';
let firstVisitHelp = true;
try {
  firstVisitHelp = localStorage.getItem(HELP_SEEN_KEY) !== '1';
  if (firstVisitHelp) localStorage.setItem(HELP_SEEN_KEY, '1');
} catch { /* Fall back to a normal first-visit hint when storage is blocked. */ }
if (!firstVisitHelp) helpPill.classList.add('hidden');

// V9.1 integration: only exterior GLB and intro are new; apartment pages remain untouched.
// Copy the exported 11 MB Blender GLB to this exact filename in assets/.
const EXTERIOR_MODEL_URL = './assets/DN_Building_Web.glb';
const intro = $('construction-intro');
const introVideo = $('construction-video');
const introSkip = $('intro-skip');
const introPlay = $('intro-play');
const introReplay = $('intro-replay');
const introMobileView = window.matchMedia('(max-width: 610px)');
const INTRO_SESSION_KEY = 'dn-3d-v91-construction-intro-v3-shown';
let introFinished = false;
let introStarted = false;
let modelReadyForIntro = false;
const INTRO_FADE_MS = 140;
let introCloseTimer = null;
function introAlreadyShown() {
  try { return sessionStorage.getItem(INTRO_SESSION_KEY) === '1'; }
  catch { return false; }
}
function rememberIntro() {
  try { sessionStorage.setItem(INTRO_SESSION_KEY, '1'); } catch { /* private mode */ }
}
// Keep the fully constructed final video frame visible. A very short dissolve
// close to video end avoids ghosted double buildings from mismatched perspectives.
function finishIntro() {
  if (introFinished) return;
  introFinished = true;
  intro.classList.add('is-closing');
  introReplay.hidden = false;
  rememberIntro();
  if (introCloseTimer !== null) window.clearTimeout(introCloseTimer);
  introCloseTimer = window.setTimeout(() => {
    introVideo.pause();
    intro.hidden = true;
    introCloseTimer = null;
    releaseIntroCameraMatch();
  }, INTRO_FADE_MS + 100);
}
async function playIntro({ replay = false } = {}) {
  if (replay) {
    if (introCloseTimer !== null) {
      window.clearTimeout(introCloseTimer);
      introCloseTimer = null;
    }
    introVideo.pause();
    introFinished = false;
    intro.hidden = false;
    intro.classList.remove('is-closing');
    intro.classList.remove('is-near-end');
    introReplay.hidden = true;
    matchIntroCamera();
  }
  if (introFinished) return;
  if (!introVideo.getAttribute('src')) {
    const compact = window.matchMedia('(max-width: 767px)').matches;
    introVideo.src = compact
      ? './assets/DN_Construction_V3_720p.mp4'
      : './assets/DN_Construction_V3_1080p.mp4';
  }
  try {
    if (replay) introVideo.currentTime = 0;
    introStarted = true;
    introPlay.hidden = true;
    await introVideo.play();
  } catch (error) {
    // Some browsers block autoplay even if muted: give the visitor a button.
    console.info('Video autoplay not available:', error);
    introPlay.hidden = false;
  }
}
introSkip.addEventListener('click', finishIntro);
introPlay.addEventListener('click', () => playIntro());
introReplay.addEventListener('click', () => playIntro({ replay: true }));
introVideo.addEventListener('timeupdate', () => {
  if (introFinished || !modelReadyForIntro) return;
  const remaining = introVideo.duration - introVideo.currentTime;
  // Fade out the mobile tagline before the final handoff; desktop is unchanged.
  if (introMobileView.matches && Number.isFinite(remaining)) {
    intro.classList.toggle('is-near-end', remaining <= 1.25);
  }
  if (Number.isFinite(remaining) && remaining >= 0 && remaining <= 0.08) finishIntro();
});
introVideo.addEventListener('ended', finishIntro);
introVideo.addEventListener('error', () => {
  console.warn('Intro video is unavailable; the 3D viewer is still available.');
  finishIntro();
});
if (introAlreadyShown() || window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) {
  intro.hidden = true;
  introFinished = true;
  introReplay.hidden = false;
} else {
  playIntro();
}


const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1500);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.32;
viewer.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.rotateSpeed = 0.65;
controls.zoomSpeed = 0.75;
controls.panSpeed = 0.55;
controls.enablePan = false;
controls.minPolarAngle = 0.05;
controls.maxPolarAngle = Math.PI / 2.02;
controls.autoRotateSpeed = 0.65;

scene.add(new THREE.HemisphereLight(0xe9f3ff, 0x536174, 2.45));
scene.add(new THREE.AmbientLight(0xffffff, 0.75));
const key = new THREE.DirectionalLight(0xffe9cd, 3.25);
key.position.set(-35, 80, 70);
scene.add(key);
const fill = new THREE.DirectionalLight(0xb3d6ff, 2.1);
fill.position.set(60, 40, -50);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xf3ca86, 1.45);
rim.position.set(-40, 25, -60);
scene.add(rim);

let loadedModel = null;
let modelCenter = new THREE.Vector3(0, 11, 0); // Geometric center: keep for apartment badges.
let homeTarget = modelCenter.clone();       // Separate composition target for home/quick views.
let homeDistance = 85;
let activeView = 0;
let animationTarget = null;
let introCameraMatched = false;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Moves both the orbit camera and its look-at target. This is important: moving
// the position alone would keep the camera aimed at the middle of the building.
function animateCamera(destination, focusTarget, duration = 1050) {
  setAutoRotate(false);
  const startPosition = camera.position.clone();
  const startTarget = controls.target.clone();
  if (reducedMotion.matches) {
    animationTarget = null;
    camera.position.copy(destination);
    controls.target.copy(focusTarget);
    controls.update();
    return;
  }

  const from = startPosition.clone().sub(startTarget);
  const to = destination.clone().sub(focusTarget);
  const fromLength = from.length();
  const toLength = to.length();
  const fromYaw = Math.atan2(from.x, from.z);
  const toYaw = Math.atan2(to.x, to.z);
  // Shortest horizontal orbit: never sweep the camera through the building.
  const yawDelta = Math.atan2(Math.sin(toYaw - fromYaw), Math.cos(toYaw - fromYaw));
  animationTarget = {
    startTarget, focusTarget: focusTarget.clone(),
    fromYaw, yawDelta,
    fromElevation: Math.asin(THREE.MathUtils.clamp(from.y / fromLength, -1, 1)),
    toElevation: Math.asin(THREE.MathUtils.clamp(to.y / toLength, -1, 1)),
    fromLength, toLength, startTime: performance.now(), duration
  };
}
const homeDirections = [
  new THREE.Vector3(1.3, 0.8, 1.6).normalize(),
  new THREE.Vector3(-1.5, 0.68, 1.2).normalize(),
  new THREE.Vector3(-1.2, 0.76, -1.6).normalize(),
  new THREE.Vector3(1.6, 0.65, -1.2).normalize(),
];

function updateSize() {
  const w = Math.max(1, viewer.clientWidth);
  const h = Math.max(1, viewer.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
updateSize();
const observer = new ResizeObserver(updateSize);
observer.observe(viewer);

function setSelectedView(index) {
  activeView = index;
  viewButtons.forEach((el, i) => {
    const isSelected = i === index;
    el.classList.toggle('selected', isSelected);
    el.setAttribute('aria-pressed', String(isSelected));
  });
}
function setAutoRotate(on) {
  controls.autoRotate = on;
  autoBtn.setAttribute('aria-pressed', String(on));
}
function moveToView(index, animate = true) {
  if (!loadedModel) return;
  setSelectedView(index);
  setAutoRotate(false);
  const destination = homeTarget.clone().addScaledVector(homeDirections[index], homeDistance);
  if (animate) animateCamera(destination, homeTarget, 900);
  else {
    animationTarget = null;
    camera.position.copy(destination);
    controls.target.copy(homeTarget);
    controls.update();
  }
}
// Match the apparent size of the tower in the AI video's final frame.
// The visitor sees the interactive model at this closer view under the dissolve;
// after the video disappears, ease back to the existing comfortable home view.
// No changes are made to the saved/default home camera or apartment views.
function matchIntroCamera() {
  if (!loadedModel || introFinished) return;
  animationTarget = null;
  setSelectedView(0);
  setAutoRotate(false);
  const matchTarget = homeTarget.clone();
  // Slightly lower framing matches the video before returning to the normal view.
  matchTarget.y += homeDistance * 0.020;
  camera.position.copy(matchTarget).addScaledVector(homeDirections[0], homeDistance * 0.80);
  controls.target.copy(matchTarget);
  controls.update();
  introCameraMatched = true;
}
function releaseIntroCameraMatch() {
  if (!introCameraMatched || !loadedModel) return;
  introCameraMatched = false;
  const normalPosition = homeTarget.clone().addScaledVector(homeDirections[0], homeDistance);
  animateCamera(normalPosition, homeTarget, 1150);
}
function fitCameraToModel(object) {
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) throw new Error('The model contains no displayable geometry.');
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const size = box.getSize(new THREE.Vector3());
  modelCenter = box.getCenter(new THREE.Vector3());
  // Fit the entire model, including its base, at a comfortable diagonal angle.
  const verticalFov = THREE.MathUtils.degToRad(camera.fov);
  const compact = window.matchMedia('(max-width: 850px)').matches;
  // Frame the BUILDING by its height, not the diagonal of the wide land plot.
  // The old sphere-based formula framed the whole plot and made the tower tiny.
  // Intermediate composition requested after checking both close-up and wide screenshots.
  // Keep extra breathing room on narrow/mobile screens.
  const buildingHeight = Math.max(size.y, 1);
  const heightFraction = compact ? 0.40 : 0.47;
  homeDistance = buildingHeight / (2 * Math.tan(verticalFov / 2) * heightFraction);
  // Keep a separate view target; apartment-marker coordinates use true modelCenter.
  // Lowering the target moves the rendered tower UP in the available viewport.
  homeTarget.copy(modelCenter);
  homeTarget.y -= buildingHeight * (compact ? 0.08 : 0.17);
  controls.target.copy(homeTarget);
  controls.minDistance = Math.max(sphere.radius * 0.72, 8);
  controls.maxDistance = homeDistance * 3.5;
  camera.near = Math.max(0.05, sphere.radius / 400);
  camera.far = Math.max(1200, homeDistance * 8);
  camera.updateProjectionMatrix();
  moveToView(activeView, false);
  // A subtle surrounding presentation grid, not part of the source model.
  const grid = new THREE.GridHelper(Math.max(size.x, size.z) * 2.3, 28, 0x9c8060, 0x5a7491);
  grid.position.y = box.min.y - 0.08;
  grid.material.transparent = true;
  grid.material.opacity = 0.16;
  scene.add(grid);
}

const loader = new GLTFLoader();
function loadModel() {
  modelReadyForIntro = false;
  retry.hidden = true;
  loadingTitle.textContent = 'Loading 3D Model';
  loadingDesc.textContent = 'Preparing your interactive experience…';
  status.textContent = 'Loading model…';
  progressBar.style.width = '5%';
  loadLayer.classList.remove('dismissed');
  loader.load(EXTERIOR_MODEL_URL, (gltf) => {
    try {
      if (loadedModel) scene.remove(loadedModel);
      loadedModel = gltf.scene;
      loadedModel.traverse((child) => {
        if (child.isMesh) {
          child.frustumCulled = true;
          if (child.material && 'side' in child.material) child.material.side = THREE.DoubleSide;
        }
      });
      scene.add(loadedModel);
      updateSize();
      fitCameraToModel(loadedModel);
      createApartmentMarkers();
      if (selectedApartment) focusOnApartment(selectedApartment);
      if (!introFinished) matchIntroCamera();
      modelReadyForIntro = true;
      progressBar.style.width = '100%';
      status.textContent = 'Model ready to explore';
      loadLayer.classList.add('dismissed');
      helpPill.classList.toggle('hidden', !firstVisitHelp || Boolean(selectedApartment));
    } catch (err) { showError(err); }
  }, (event) => {
    if (event.total > 0) progressBar.style.width = `${Math.min(96, event.loaded / event.total * 100)}%`;
  }, showError);
}
function showError(err) {
  console.error('Could not load model:', err);
  status.textContent = 'Model failed to load';
  loadingTitle.textContent = 'Unable to load the model';
  loadingDesc.textContent = 'Check that assets/DN_Building_Web.glb is present and open the site using a local server such as Live Server.';
  progressBar.style.width = '0%';
  retry.hidden = false;
  loadLayer.classList.remove('dismissed');
}
retry.addEventListener('click', loadModel);

viewButtons.forEach((el, i) => el.addEventListener('click', () => moveToView(i)));
$('reset-camera').addEventListener('click', () => moveToView(0));
function zoom(factor) {
  if (!loadedModel) return;
  setAutoRotate(false);
  animationTarget = null;
  const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
  const distance = Math.max(controls.minDistance, Math.min(controls.maxDistance, offset.length()));
  camera.position.copy(controls.target).add(offset.normalize().multiplyScalar(distance));
  controls.update();
}
$('zoom-in').addEventListener('click', () => zoom(0.76));
$('zoom-out').addEventListener('click', () => zoom(1.3));
autoBtn.addEventListener('click', () => {
  if (!loadedModel) return;
  animationTarget = null;
  setAutoRotate(!controls.autoRotate);
});
controls.addEventListener('start', () => {
  animationTarget = null;
  setAutoRotate(false);
  $('help-pill').classList.add('hidden');
  viewButtons.forEach((el) => {
    el.classList.remove('selected');
    el.setAttribute('aria-pressed', 'false');
  });
});
$('fullscreen').addEventListener('click', async () => {
  if (!document.fullscreenElement) {
    if (viewer.parentElement.requestFullscreen) await viewer.parentElement.requestFullscreen();
  } else if (document.exitFullscreen) await document.exitFullscreen();
});
$('about-open').addEventListener('click', () => $('about-dialog').showModal());
$('about-close').addEventListener('click', () => $('about-dialog').close());
$('about-confirm').addEventListener('click', () => $('about-dialog').close());
$('about-dialog').addEventListener('click', (event) => {
  if (event.target === $('about-dialog')) $('about-dialog').close();
});

const clock = new THREE.Clock();
function render() {
  requestAnimationFrame(render);
  if (!introFinished) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  if (animationTarget) {
    const a = animationTarget;
    const t = Math.min(1, (performance.now() - a.startTime) / a.duration);
    const ease = t * t * (3 - 2 * t);
    controls.target.lerpVectors(a.startTarget, a.focusTarget, ease);
    const yaw = a.fromYaw + a.yawDelta * ease;
    const elev = THREE.MathUtils.lerp(a.fromElevation, a.toElevation, ease);
    // Delay the close zoom slightly until the orbit is nearly aligned with the facade.
    const distance = THREE.MathUtils.lerp(a.fromLength, a.toLength, ease * ease);
    camera.position.set(
      controls.target.x + distance * Math.cos(elev) * Math.sin(yaw),
      controls.target.y + distance * Math.sin(elev),
      controls.target.z + distance * Math.cos(elev) * Math.cos(yaw)
    );
    if (t >= 1) animationTarget = null;
  }
  controls.update(dt);
  updateMarkerVisibility();
  renderer.render(scene, camera);
}
render();
loadModel();


// FAZA 2: ilustrativni klikabilni stanovi. Originalni GLB nema zasebne mesh-ove po stanovima.
// Brojevi, površine, raspored i statusi su isključivo DEMO podaci.
const selectionRay = new THREE.Raycaster();
const markerGroup = new THREE.Group();
scene.add(markerGroup);
const markers = new Map();
const facadeNormal = homeDirections[0].clone().setY(0).normalize();
// Small facade locator badges only; the GLB has NO apartment-level geometry.
let selectedApartment = null;
let hoveredApartment = null;
let startPointer = null;
const markerTooltip = document.createElement('div');
markerTooltip.className = 'apartment-tooltip';
markerTooltip.setAttribute('aria-hidden', 'true');
viewer.parentElement.appendChild(markerTooltip);

function makeMarkerTexture(apartment, highlighted = false) {
  // Compact locator badge. No solid gold panel and no claim of apartment boundaries.
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  const x = 24, y = 29, w = 272, h = 86, radius = 26;
  const shape = () => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
  };
  if (highlighted) {
    ctx.shadowColor = 'rgba(222,170,88,.36)';
    ctx.shadowBlur = 12;
  } else {
    ctx.shadowColor = 'rgba(0,0,0,.28)';
    ctx.shadowBlur = 7;
  }
  shape();
  ctx.fillStyle = highlighted ? 'rgba(17,29,43,.98)' : 'rgba(14,26,39,.93)';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = highlighted ? 4 : 3;
  ctx.strokeStyle = highlighted ? '#f0c986' : '#b9a17b';
  ctx.stroke();
  // A restrained gold locator dot is enough to distinguish the selected unit.
  ctx.beginPath();
  ctx.arc(63, 72, highlighted ? 9 : 7, 0, Math.PI * 2);
  ctx.fillStyle = highlighted ? '#f2d59e' : '#c39f68';
  ctx.fill();
  ctx.fillStyle = highlighted ? '#fff0d3' : '#f3e6d2';
  ctx.font = `700 45px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(apartment.id, 189, 75);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

function createApartmentMarkers() {
  markerGroup.children.slice().forEach((child) => {
    markerGroup.remove(child);
    child.material.map?.dispose();
    child.material.dispose();
  });
  markers.clear();
  if (!loadedModel) return;

  // Oznake su mapirane na vidljivu fasadu, NE na stvarne, arhitektonski podeljene stanove.
  const normal = facadeNormal;
  const horizontal = new THREE.Vector3(normal.z, 0, -normal.x);
  const anchor = modelCenter.clone();
  demoApartments.forEach((apartment) => {
    const facePoint = anchor.clone()
      .addScaledVector(horizontal, apartment.x);
    facePoint.y = apartment.y;
    const origin = facePoint.clone().addScaledVector(normal, 85);
    selectionRay.set(origin, normal.clone().negate());
    // Intersections are computed once, not on each animation frame.
    const hits = selectionRay.intersectObject(loadedModel, true);
    const position = hits.length ? hits[0].point.clone().addScaledVector(normal, 0.70)
      : facePoint.addScaledVector(normal, 12);
    // Locator badges stay legible over balconies and columns, without covering large facade areas.
    const mat = new THREE.SpriteMaterial({ map: makeMarkerTexture(apartment), transparent: true, depthWrite: false, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.userData.apartmentId = apartment.id;
    sprite.position.copy(position);
    sprite.scale.set(2.18, 0.98, 1);
    markerGroup.add(sprite);
    markers.set(apartment.id, sprite);
  });
  updateMarkerAppearance();
}

function focusOnApartment(id) {
  const sprite = markers.get(id);
  if (!loadedModel || !sprite) return;
  // Gentle zoom: retain context around the floor instead of filling the screen with windows.
  const focus = sprite.position.clone().addScaledVector(facadeNormal, -0.6);
  const responsiveFactor = THREE.MathUtils.clamp(1.08 / camera.aspect, 1, 1.32);
  const focusDistance = THREE.MathUtils.clamp(homeDistance * 0.52, 38, 58) * responsiveFactor;
  const destination = focus.clone()
    .addScaledVector(facadeNormal, focusDistance)
    .add(new THREE.Vector3(0, focusDistance * 0.17, 0));
  animateCamera(destination, focus, 1250);
  // A selected focus should not compete with automatic rotation or quick-view UI.
  viewButtons.forEach((button) => {
    button.classList.remove('selected');
    button.setAttribute('aria-pressed', 'false');
  });
  $('focus-indicator').hidden = false;
  $('focus-unit').textContent = `APARTMENT ${id}`;
  $('help-pill').classList.add('hidden');
}

function updateMarkerAppearance() {
  demoApartments.forEach((apartment) => {
    const sprite = markers.get(apartment.id);
    if (!sprite) return;
    const highlighted = apartment.id === selectedApartment || apartment.id === hoveredApartment;
    const oldTexture = sprite.material.map;
    sprite.material.map = makeMarkerTexture(apartment, highlighted);
    sprite.material.needsUpdate = true;
    oldTexture?.dispose();
    const scale = highlighted ? 1.08 : 1;
    sprite.scale.set(2.18 * scale, 0.98 * scale, 1);
  });
}

function chooseApartment(id) {
  const apartment = demoApartments.find((unit) => unit.id === id);
  if (!apartment) return;
  selectedApartment = apartment.id;
  setAutoRotate(false);
  $('apartment-details').hidden = false;
  $('detail-name').textContent = `Apartment ${apartment.id}`;
  $('detail-floor').textContent = `${apartment.floor === 1 ? 'First' : apartment.floor === 2 ? 'Second' : apartment.floor === 3 ? 'Third' : apartment.floor} floor`;
  $('detail-area').textContent = `${apartment.area} m²`;
  $('detail-rooms').textContent = apartment.rooms;
  $('detail-status').textContent = statusNames[apartment.status];
  $('detail-status').className = 'availability-pill ' + (apartment.status === 'free' ? '' : apartment.status);
  $('detail-status-text').textContent = statusNames[apartment.status];
  // Dedicated apartment page contains no 3D building. The building remains here only.
  $('open-details').href = `./stan.html?stan=${encodeURIComponent(apartment.id)}`;
  const alternative = apartment.id === '202' ? '301' : '202';
  $('compare-selected').href = `./uporedi.html?a=${encodeURIComponent(apartment.id)}&b=${alternative}`;
  $('compare-apartments').href = $('compare-selected').href;
  document.querySelectorAll('[data-apartment]').forEach((button) => {
    const on = button.dataset.apartment === apartment.id;
    button.classList.toggle('selected', on);
    button.setAttribute('aria-pressed', String(on));
  });
  updateMarkerAppearance();
  focusOnApartment(apartment.id);
}

function clearApartment() {
  selectedApartment = null;
  $('focus-indicator').hidden = true;
  $('apartment-details').hidden = true;
  document.querySelectorAll('[data-apartment]').forEach((button) => {
    button.classList.remove('selected');
    button.setAttribute('aria-pressed', 'false');
  });
  updateMarkerAppearance();
}
$('clear-apartment').addEventListener('click', clearApartment);
$('apartment-list').innerHTML = demoApartments.map((unit) => `
  <button type="button" class="apartment-option" data-apartment="${unit.id}" aria-pressed="false" aria-label="Apartment ${unit.id}, ${unit.floor === 1 ? 'First' : unit.floor === 2 ? 'Second' : unit.floor === 3 ? 'Third' : unit.floor} floor, ${unit.area} square metres, ${statusNames[unit.status]}">
    <span class="apartment-id">Apartment ${unit.id}</span>
    <span class="apartment-metrics">${unit.area} m² · ${unit.floor === 1 ? 'First' : unit.floor === 2 ? 'Second' : unit.floor === 3 ? 'Third' : unit.floor} floor</span>
    <span class="availability-dot ${unit.status === 'free' ? '' : unit.status}" title="${statusNames[unit.status]}"></span>
  </button>
`).join('');
document.querySelectorAll('[data-apartment]').forEach((button) => button.addEventListener('click', () => chooseApartment(button.dataset.apartment)));

function markerUnderPointer(event) {
  if (!loadedModel || !markers.size || !markerGroup.visible) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  const normalized = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  );
  selectionRay.setFromCamera(normalized, camera);
  const hits = selectionRay.intersectObjects(markerGroup.children, false);
  if (!hits.length) return null;
  // Do not pick markers hidden behind the geometry of the building.
  const modelHits = selectionRay.intersectObject(loadedModel, true);
  if (modelHits.length && modelHits[0].distance < hits[0].distance - 0.08) return null;
  return hits[0].object.userData.apartmentId || null;
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  startPointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
});
renderer.domElement.addEventListener('pointerup', (event) => {
  if (!startPointer || startPointer.id !== event.pointerId) return;
  const moved = Math.hypot(event.clientX - startPointer.x, event.clientY - startPointer.y);
  startPointer = null;
  if (moved > 7) return; // Rotating the model should never open an apartment.
  const id = markerUnderPointer(event);
  if (id) chooseApartment(id);
});
renderer.domElement.addEventListener('pointercancel', () => { startPointer = null; });
renderer.domElement.addEventListener('pointerleave', () => {
  startPointer = null;
  if (hoveredApartment) {
    hoveredApartment = null;
    updateMarkerAppearance();
  }
  markerTooltip.classList.remove('visible');
});
renderer.domElement.addEventListener('pointermove', (event) => {
  if (event.buttons) return;
  const id = markerUnderPointer(event);
  if (id !== hoveredApartment) {
    hoveredApartment = id;
    updateMarkerAppearance();
  }
  renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
  if (id) {
    markerTooltip.textContent = `Apartment ${id} · select for details`;
    const rect = viewer.parentElement.getBoundingClientRect();
    markerTooltip.style.left = `${event.clientX - rect.left}px`;
    markerTooltip.style.top = `${event.clientY - rect.top}px`;
    markerTooltip.classList.add('visible');
  } else markerTooltip.classList.remove('visible');
});

function updateMarkerVisibility() {
  if (!loadedModel) return;
  // Markers appear only on the demonstration façade; the other side is for free rotation.
  const front = homeDirections[0].clone().setY(0).normalize();
  const toCamera = camera.position.clone().sub(modelCenter).setY(0).normalize();
  const visible = front.dot(toCamera) > 0.36;
  markerGroup.visible = visible;
  if (!visible) markerTooltip.classList.remove('visible');
}


// Restore focused position when returning from full-page details or 3D walk.
const requestedApartmentId = new URLSearchParams(window.location.search).get('stan');
if (demoApartments.some((apartment) => apartment.id === requestedApartmentId)) {
  chooseApartment(requestedApartmentId);
}
