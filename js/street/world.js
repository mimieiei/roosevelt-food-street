import * as THREE from 'three';
import { getDayPeriod, getStoreStatus } from '../core/clock.js';
import { disposeObject3D } from '../core/toon.js?v=2026.12.11-1';
import { buildStreetLayout } from './layout.js?v=2026.12.11-1';
import { createWeatherFX } from './weatherfx.js';

// Mathematically tuned isometric offset matching nh-food.goquite.online's exact street slope (~22° along +X, ~32° along +Z)
const CAM_OFFSET = new THREE.Vector3(24, 22, 30);
const LOOK_Y = 0.95;
const LOOK_Z = -1.15;

const DAY_SUN_COLOR = new THREE.Color('#fff8e8');
const DUSK_SUN_COLOR = new THREE.Color('#ffad6b');
const NIGHT_SUN_COLOR = new THREE.Color('#6a8bc4');

const DAY_HEMI_SKY = new THREE.Color('#fffcf5');
const DUSK_HEMI_SKY = new THREE.Color('#f7c39c');
const NIGHT_HEMI_SKY = new THREE.Color('#2c4166');

const DAY_HEMI_GND = new THREE.Color('#d9c9af');
const NIGHT_HEMI_GND = new THREE.Color('#131d30');

const DAY_AMB_COLOR = new THREE.Color('#fff6e5');
const NIGHT_AMB_COLOR = new THREE.Color('#263959');

const tmpColor = new THREE.Color();
const tmpVec = new THREE.Vector3();

// Smooth 24-hour ambient street activity knots: [minutes, pedRatio, vehRatio, vehSpeedMult]
const TRAFFIC_KNOTS = [
  [0, 0.35, 0.35, 1.05],    // 00:00 late-night
  [45, 0.35, 0.35, 1.05],   // 00:45 late-night
  [75, 0.15, 0.20, 1.10],   // 01:15 deep night
  [315, 0.15, 0.20, 1.10],  // 05:15 deep night
  [345, 0.40, 0.40, 1.04],  // 05:45 early morning
  [450, 0.65, 0.65, 0.94],  // 07:30 morning ramp
  [480, 1.00, 1.00, 0.78],  // 08:00 morning rush peak
  [570, 1.00, 1.00, 0.78],  // 09:30 morning rush end
  [600, 0.58, 0.60, 1.00],  // 10:00 off-peak daytime
  [660, 0.58, 0.60, 1.00],  // 11:00 off-peak daytime
  [690, 1.00, 1.00, 0.78],  // 11:30 lunch peak
  [810, 1.00, 1.00, 0.78],  // 13:30 lunch peak end
  [840, 0.58, 0.60, 1.00],  // 14:00 afternoon off-peak
  [1020, 0.58, 0.60, 1.00], // 17:00 afternoon off-peak
  [1050, 1.00, 1.00, 0.78], // 17:30 evening rush / dinner peak
  [1230, 1.00, 1.00, 0.78], // 20:30 dinner peak end
  [1260, 0.58, 0.60, 1.00], // 21:00 evening off-peak
  [1320, 0.35, 0.35, 1.05], // 22:00 late-night
  [1440, 0.35, 0.35, 1.05], // 24:00 wrap
];

function getTrafficActivityProfile(minutes) {
  const m = ((Number.isFinite(minutes) ? minutes : 780) % 1440 + 1440) % 1440;
  for (let i = 0; i < TRAFFIC_KNOTS.length - 1; i++) {
    const a = TRAFFIC_KNOTS[i];
    const b = TRAFFIC_KNOTS[i + 1];
    if (m >= a[0] && m <= b[0]) {
      const span = Math.max(1, b[0] - a[0]);
      const t = (m - a[0]) / span;
      return {
        pedRatio: a[1] + (b[1] - a[1]) * t,
        vehRatio: a[2] + (b[2] - a[2]) * t,
        vehSpeedMult: a[3] + (b[3] - a[3]) * t,
      };
    }
  }
  return { pedRatio: 0.6, vehRatio: 0.6, vehSpeedMult: 1.0 };
}

// Golden-ratio low-discrepancy rank so visible actors stay evenly distributed across all 8 zones
function actorSpreadRank(index) {
  return (index * 0.6180339887498949) % 1;
}

function isRainCondition(condition) {
  const c = String(condition || '').toLowerCase();
  return c === 'rain' || c === 'drizzle' || c === 'showers' || c === 'storm' || c.includes('rain');
}

/**
 * Create the interactive 3D WebGL Roosevelt & Campus Food Street world.
 *
 * Exported Contract:
 *   createStreetWorld(canvas, options = {}) -> {
 *     buildStreet({ zones, stores, phaseFilter }),
 *     setTime(dayIndex, minutes, weather),
 *     focusZone(zoneId, { instant = false } = {}),
 *     focusStore(storeId, { instant = false } = {}),
 *     setSelectedStore(storeId),
 *     getProjectedAnchors(),
 *     onStoreClick(fn),
 *     onZoneClick(fn),
 *     onCameraMove(fn),
 *     resize(),
 *     dispose(),
 *   }
 */
export function createStreetWorld(canvas, options = {}) {
  if (!canvas) {
    throw new Error('createStreetWorld requires a canvas element');
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0); // Transparent canvas over CSS graph-paper backdrop
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();

  // OrthographicCamera for crisp architectural isometric projection
  const camera = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.5, 220);

  // === LIGHTING RIG (Day / Dusk / Night synchronized with single clock) ===
  const hemiLight = new THREE.HemisphereLight(0xfffcf5, 0xd9c9af, 0.92);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(0xfff6e5, 0.35);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfff8e8, 1.32);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 90;
  const shadowSpan = 22;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.0008;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Weather FX overlay (clouds, Taipei drizzle, night stars)
  const weatherFX = createWeatherFX();
  scene.add(weatherFX.group);

  // === INTERNAL STATE ===
  let layout = null;
  let lastYouBikeMap = null;
  let width = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
  let height = Math.max(1, canvas.clientHeight || window.innerHeight || 800);

  let currentX = 12;
  let targetX = 12;
  let minX = 4;
  let maxX = 120;

  let currentZoom = 1.0;
  let targetZoom = 1.0;
  const MIN_ZOOM = 0.72;
  const MAX_ZOOM = 1.62;

  let currentDayIndex = 4; // Thursday default
  let currentMinutes = 820; // 13:40 default
  let currentWeather = { condition: 'sunny', label: '晴', tempC: 27, rainProb: 10 };
  let currentNightFactor = 0;
  let currentIsRaining = false;
  let currentTrafficProfile = getTrafficActivityProfile(currentMinutes);
  let selectedStoreId = null;
  let activeZoneId = null;

  const storeClickListeners = new Set();
  const zoneClickListeners = new Set();
  const cameraMoveListeners = new Set();

  let rafId = null;
  let lastFrameTime = performance.now();
  let disposed = false;
  let needsCameraNotify = true;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function getBaseFrustumSize() {
    const aspect = width / Math.max(1, height);
    if (aspect < 0.8) {
      // Mobile portrait: slightly taller frustum so station + 2 shops frame cleanly like reference!
      return 21.5;
    }
    if (aspect < 1.2) {
      return 18.0;
    }
    return 15.2;
  }

  function updateCameraMatrices() {
    const aspect = width / Math.max(1, height);
    const frustum = getBaseFrustumSize();
    camera.left = (-frustum * aspect) / 2;
    camera.right = (frustum * aspect) / 2;
    camera.top = frustum / 2;
    camera.bottom = -frustum / 2;
    camera.zoom = currentZoom;
    camera.position.set(
      currentX + CAM_OFFSET.x,
      LOOK_Y + CAM_OFFSET.y,
      LOOK_Z + CAM_OFFSET.z
    );
    camera.lookAt(currentX, LOOK_Y, LOOK_Z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // Keep directional sun shadow frustum centered on currently viewed street section
    sunLight.position.set(currentX + 18, 28, 16);
    sunLight.target.position.set(currentX, 0, -2);
    sunLight.target.updateMatrixWorld();
  }

  function computeActiveZoneId() {
    if (!layout || layout.zoneEntries.length === 0) return null;
    for (const z of layout.zoneEntries) {
      if (currentX >= z.spanStart && currentX <= z.spanEnd) {
        return z.id;
      }
    }
    let best = layout.zoneEntries[0];
    let bestDist = Infinity;
    for (const z of layout.zoneEntries) {
      const dist = Math.min(Math.abs(currentX - z.spanStart), Math.abs(currentX - z.spanEnd));
      if (dist < bestDist) {
        bestDist = dist;
        best = z;
      }
    }
    return best ? best.id : null;
  }

  function notifyCameraMove() {
    activeZoneId = computeActiveZoneId();
    const payload = {
      targetX: currentX,
      zoom: currentZoom,
      activeZoneId,
    };
    for (const fn of cameraMoveListeners) {
      try {
        fn(payload);
      } catch (err) {
        console.error('[world] onCameraMove listener error:', err);
      }
    }
  }

  function applyLightingAndStates() {
    const period = getDayPeriod(currentMinutes);
    const nf = period.nightFactor;
    const df = period.duskFactor;
    currentNightFactor = nf;

    // 1. Directional sun/moon light color & intensity
    tmpColor.copy(DAY_SUN_COLOR);
    if (df > 0) tmpColor.lerp(DUSK_SUN_COLOR, df * 0.78);
    if (nf > 0) tmpColor.lerp(NIGHT_SUN_COLOR, nf);
    sunLight.color.copy(tmpColor);
    sunLight.intensity = 1.32 * (1 - nf * 0.62) - df * 0.1;

    // 2. Hemisphere & ambient fill
    tmpColor.copy(DAY_HEMI_SKY);
    if (df > 0) tmpColor.lerp(DUSK_HEMI_SKY, df * 0.55);
    if (nf > 0) tmpColor.lerp(NIGHT_HEMI_SKY, nf);
    hemiLight.color.copy(tmpColor);

    tmpColor.copy(DAY_HEMI_GND).lerp(NIGHT_HEMI_GND, nf);
    hemiLight.groundColor.copy(tmpColor);
    hemiLight.intensity = 0.94 * (1 - nf * 0.42);

    ambientLight.color.copy(DAY_AMB_COLOR).lerp(NIGHT_AMB_COLOR, nf);
    ambientLight.intensity = 0.34 + nf * 0.08;

    // 3. Weather FX
    const rawWeatherCond = currentWeather?.condition || (period.isNight ? 'clear-night' : 'sunny');
    currentIsRaining = isRainCondition(rawWeatherCond);
    weatherFX.setWeather(currentIsRaining ? 'drizzle' : rawWeatherCond, nf);

    if (!layout) return;

    // 4. Streetlamps, Landmarks, Vehicles, MRT Trains & ambient time-of-day traffic density
    for (const lamp of layout.lamps) lamp.setNight(nf);
    for (const zEntry of layout.zoneEntries) {
      zEntry.landmarkObj.setNight(nf);
      zEntry.landmarkObj.setSelected(false);
    }
    currentTrafficProfile = getTrafficActivityProfile(currentMinutes);
    const { pedRatio, vehRatio } = currentTrafficProfile;

    for (let i = 0; i < layout.pedestrians.length; i++) {
      const p = layout.pedestrians[i];
      p.obj.group.visible = pedRatio >= 0.999 || actorSpreadRank(i) < pedRatio;
      if (p.obj.umbrella) {
        p.obj.umbrella.visible = currentIsRaining;
      }
    }
    for (let i = 0; i < layout.vehicles.length; i++) {
      const v = layout.vehicles[i];
      v.obj.setNight(nf);
      v.obj.group.visible = vehRatio >= 0.999 || actorSpreadRank(i) < vehRatio;
    }
    for (const tr of layout.trains) tr.obj.setNight(nf);

    // 5. Store open/closed & selection states
    for (const sEntry of layout.storeEntries) {
      const status = getStoreStatus(sEntry.store, currentDayIndex, currentMinutes);
      sEntry.isOpen = status.isOpen;
      sEntry.shopObj.setState({
        isOpen: status.isOpen,
        nightFactor: nf,
        selected: selectedStoreId === sEntry.id,
      });
    }
  }

  // === POINTER DRAG, WHEEL PAN/ZOOM, CLICK RAYCASTING, KEYBOARD ===
  let isDragging = false;
  let pointerId = null;
  let startClientX = 0;
  let startClientY = 0;
  let lastClientX = 0;
  let lastClientY = 0;
  let dragDistance = 0;
  let lastHoverRaycastMs = 0;

  function clampTargetX(x) {
    if (!Number.isFinite(x)) return minX;
    return Math.max(minX, Math.min(maxX, x));
  }

  function screenDeltaToWorldX(dx, dy) {
    // Camera right aligns mostly with (+X, -Z) and +X goes right & slightly down on screen.
    // Combining dx and dy along the street slope makes dragging along the angled boulevard feel 1:1!
    const frustum = getBaseFrustumSize();
    const unitsPerPx = frustum / Math.max(1, height * currentZoom);
    // Screen projection of +X unit vector is roughly (+0.78, +0.31) in screen pixels (x right, y down)
    const alongStreetPx = dx * 0.92 + dy * 0.36;
    return -alongStreetPx * unitsPerPx * 1.25;
  }

  function findClickableMeta(clientX, clientY) {
    if (!layout) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, camera);
    const allPickables = Array.isArray(layout.pickables) ? layout.pickables : null;
    let targets;
    if (allPickables && allPickables.length > 0) {
      const range = Math.max(36, 36 / Math.max(0.5, currentZoom));
      const nearby = [];
      for (let i = 0; i < allPickables.length; i++) {
        const entry = allPickables[i];
        if (Math.abs(entry.x - currentX) <= range) {
          nearby.push(entry.group);
        }
      }
      targets = nearby.length > 0 ? nearby : allPickables.map((e) => e.group);
    } else {
      targets = layout.root.children;
    }

    const hits = raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      let obj = hit.object;
      while (obj && obj !== layout.root) {
        if (obj.userData && (obj.userData.kind === 'store' || obj.userData.kind === 'zone')) {
          return obj.userData;
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    isDragging = true;
    pointerId = e.pointerId;
    startClientX = e.clientX;
    startClientY = e.clientY;
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    dragDistance = 0;
    canvas.style.cursor = 'grabbing';
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
  }

  function onPointerMove(e) {
    if (isDragging && e.pointerId === pointerId) {
      const dx = e.clientX - lastClientX;
      const dy = e.clientY - lastClientY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      dragDistance += Math.hypot(dx, dy);

      targetX = clampTargetX(targetX + screenDeltaToWorldX(dx, dy));
      return;
    }

    // Hover cursor feedback on mouse move (throttled to 50ms)
    if (e.pointerType === 'mouse' && !isDragging) {
      const now = performance.now();
      if (now - lastHoverRaycastMs >= 50) {
        lastHoverRaycastMs = now;
        const hit = findClickableMeta(e.clientX, e.clientY);
        canvas.style.cursor = hit ? 'pointer' : 'grab';
      }
    }
  }

  function onPointerUp(e) {
    if (!isDragging || e.pointerId !== pointerId) return;
    isDragging = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const totalDist = Math.hypot(e.clientX - startClientX, e.clientY - startClientY);
    if (dragDistance < 7 && totalDist < 7) {
      const hit = findClickableMeta(e.clientX, e.clientY);
      if (hit?.kind === 'store' && hit.storeId) {
        for (const fn of storeClickListeners) {
          try {
            fn(hit.storeId, hit.store);
          } catch (err) {
            console.error('[world] onStoreClick error:', err);
          }
        }
      } else if (hit?.kind === 'zone' && hit.zoneId) {
        for (const fn of zoneClickListeners) {
          try {
            fn(hit.zoneId, hit.zone);
          } catch (err) {
            console.error('[world] onZoneClick error:', err);
          }
        }
      }
    }

    canvas.style.cursor = 'grab';
    pointerId = null;
  }

  function onWheel(e) {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      // Pinch-to-zoom or Ctrl+wheel zoom
      const zoomFactor = Math.exp(-e.deltaY * 0.0028);
      targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom * zoomFactor));
    } else {
      // Smooth street panning via vertical or horizontal scroll
      const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY * 0.85;
      const frustum = getBaseFrustumSize();
      const panStep = (dominant * frustum) / Math.max(400, width * currentZoom) * 1.15;
      targetX = clampTargetX(targetX + panStep);
    }
  }

  function onKeyDown(e) {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      targetX = clampTargetX(targetX - 5.5);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      targetX = clampTargetX(targetX + 5.5);
    } else if (e.key === '+' || e.key === '=') {
      targetZoom = Math.min(MAX_ZOOM, targetZoom * 1.12);
    } else if (e.key === '-' || e.key === '_') {
      targetZoom = Math.max(MIN_ZOOM, targetZoom / 1.12);
    }
  }

  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);

  // === ANIMATION LOOP ===
  function animate(now) {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);

    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    // Smooth critically-damped camera glide
    const lerpAlpha = 1 - Math.exp(-9.5 * dt);
    const prevX = currentX;
    const prevZoom = currentZoom;

    currentX += (targetX - currentX) * lerpAlpha;
    currentZoom += (targetZoom - currentZoom) * lerpAlpha;

    if (Math.abs(targetX - currentX) < 0.004) currentX = targetX;
    if (Math.abs(targetZoom - currentZoom) < 0.0005) currentZoom = targetZoom;

    const moved =
      needsCameraNotify ||
      Math.abs(currentX - prevX) > 0.001 ||
      Math.abs(currentZoom - prevZoom) > 0.0003;

    if (moved) {
      updateCameraMatrices();
      needsCameraNotify = false;
      notifyCameraMove();
    }

    // Animate lively street actors
    if (layout) {
      const tSec = now * 0.001;

      // Pedestrians strolling with gentle bob & leg swing
      for (const p of layout.pedestrians) {
        if (!p.obj.group.visible) continue;
        p.x += p.dir * p.speed * dt;
        if (p.x > p.maxX) {
          p.x = p.maxX;
          p.dir = -1;
          p.obj.group.rotation.y = -Math.PI / 2;
        } else if (p.x < p.minX) {
          p.x = p.minX;
          p.dir = 1;
          p.obj.group.rotation.y = Math.PI / 2;
        }
        const stride = tSec * 7.5 + p.phase;
        p.obj.group.position.set(p.x, Math.abs(Math.sin(stride)) * 0.045, p.z);
        p.obj.leftLeg.rotation.x = Math.sin(stride) * 0.32;
        p.obj.rightLeg.rotation.x = -Math.sin(stride) * 0.32;
        if (p.obj.umbrella && p.obj.umbrella.visible) {
          p.obj.umbrella.rotation.z = Math.sin(stride * 0.5) * 0.075;
          p.obj.umbrella.rotation.x = 0.12 + Math.cos(stride) * 0.035;
        }
      }

      // Vehicles cruising along both lanes of Roosevelt Road (speed subtly modulated by time-of-day traffic)
      const vehSpeedMult = currentTrafficProfile.vehSpeedMult;
      for (const v of layout.vehicles) {
        if (!v.obj.group.visible) continue;
        v.x += v.dir * v.speed * vehSpeedMult * dt;
        if (v.dir > 0 && v.x > v.maxX) v.x = v.minX;
        if (v.dir < 0 && v.x < v.minX) v.x = v.maxX;
        v.obj.group.position.x = v.x;
      }

      // Taipei MRT Green Line trains gliding along elevated viaduct with smooth station deceleration & 2s dwell
      const stopXs = layout.mrtStopXs || [];
      const BRAKE_DIST = 4.6;
      const STOP_TOL = 0.16;
      const DWELL_DURATION = 2.0;
      const CLEAR_DIST = 2.2;

      for (const tr of layout.trains) {
        if (tr.dwellTimer > 0) {
          tr.dwellTimer = Math.max(0, tr.dwellTimer - dt);
          tr.currentSpeed = 0;
          continue;
        }

        if (tr.lastStopX !== null && Math.abs(tr.x - tr.lastStopX) > CLEAR_DIST) {
          tr.lastStopX = null;
        }

        let nextStop = null;
        let nextDist = Infinity;
        for (let s = 0; s < stopXs.length; s++) {
          const sx = stopXs[s];
          if (tr.lastStopX !== null && Math.abs(sx - tr.lastStopX) < 0.5) continue;
          const dist = (sx - tr.x) * tr.dir;
          if (dist >= -0.05 && dist < nextDist) {
            nextDist = Math.max(0, dist);
            nextStop = sx;
          }
        }

        let targetSpeed = tr.speed;
        if (nextStop !== null && nextDist <= BRAKE_DIST) {
          const frac = Math.max(0, Math.min(1, nextDist / BRAKE_DIST));
          targetSpeed = Math.max(0.55, tr.speed * Math.sqrt(frac));
        }

        const accelRate = targetSpeed < tr.currentSpeed ? 5.5 : 3.2;
        const speedAlpha = 1 - Math.exp(-accelRate * dt);
        tr.currentSpeed += (targetSpeed - tr.currentSpeed) * speedAlpha;

        const step = tr.currentSpeed * dt;
        if (nextStop !== null && nextDist <= Math.max(STOP_TOL, step)) {
          tr.x = nextStop;
          tr.dwellTimer = DWELL_DURATION;
          tr.lastStopX = nextStop;
          tr.currentSpeed = 0;
        } else {
          tr.x += tr.dir * step;
          if (tr.x >= tr.maxX) {
            tr.x = tr.maxX;
            tr.dir = -1;
            tr.lastStopX = null;
          } else if (tr.x <= tr.minX) {
            tr.x = tr.minX;
            tr.dir = 1;
            tr.lastStopX = null;
          }
        }

        tr.obj.group.position.x = tr.x;
      }
    }

    weatherFX.update(dt, currentX);
    renderer.render(scene, camera);
  }

  // === PUBLIC API ===
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width || window.innerWidth || 1280));
    const nextH = Math.max(1, Math.round(rect.height || window.innerHeight || 800));
    width = nextW;
    height = nextH;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    updateCameraMatrices();
    needsCameraNotify = true;
  }

  function buildStreet({ zones = [], stores = [], phaseFilter = 2 } = {}) {
    if (layout) {
      scene.remove(layout.root);
      disposeObject3D(layout.root);
      layout = null;
    }

    layout = buildStreetLayout({ zones, stores, phaseFilter });
    scene.add(layout.root);
    layout.root.updateMatrixWorld(true);

    minX = layout.bounds.minX;
    maxX = layout.bounds.maxX;

    // Frame first zone nicely on initial build or clamp current position if still valid
    const firstZone = layout.zoneEntries[0];
    const defaultX = firstZone ? firstZone.centerX + 3.2 : minX + 4;
    if (currentX < minX || currentX > maxX) {
      currentX = clampTargetX(defaultX);
      targetX = currentX;
    } else if (options.autoFocusFirst !== false && !activeZoneId) {
      currentX = clampTargetX(defaultX);
      targetX = currentX;
    }

    if (lastYouBikeMap) {
      applyYouBikeToLayout(lastYouBikeMap);
    }
    applyLightingAndStates();
    updateCameraMatrices();
    needsCameraNotify = true;
    notifyCameraMove();
  }

  function applyYouBikeToLayout(youbikeMap) {
    if (!layout || !youbikeMap) return;
    for (const z of layout.zoneEntries) {
      const yb = youbikeMap.get(z.id);
      if (yb && z.landmarkObj?.setYouBikeCount) {
        z.landmarkObj.setYouBikeCount(yb.bikes);
      }
    }
  }

  function setYouBikeData(youbikeMap) {
    lastYouBikeMap = youbikeMap || null;
    if (lastYouBikeMap) {
      applyYouBikeToLayout(lastYouBikeMap);
    }
  }

  function setTime(dayIndex, minutes, weather) {
    if (Number.isFinite(dayIndex)) currentDayIndex = dayIndex;
    if (Number.isFinite(minutes)) currentMinutes = minutes;
    if (weather && typeof weather === 'object') currentWeather = weather;
    applyLightingAndStates();
  }

  function setWeather(weatherOrCondition) {
    if (typeof weatherOrCondition === 'string') {
      currentWeather = { ...(currentWeather || {}), condition: weatherOrCondition };
    } else if (weatherOrCondition && typeof weatherOrCondition === 'object') {
      currentWeather = { ...(currentWeather || {}), ...weatherOrCondition };
    }
    applyLightingAndStates();
  }

  function focusZone(zoneId, { instant = false } = {}) {
    if (!layout) return;
    const entry = layout.zoneEntries.find((z) => z.id === zoneId);
    if (!entry) return;
    // Slight +2.8 offset frames the landmark on upper-left and its first 2 shops beside it (like reference screenshot!)
    const dest = clampTargetX(entry.centerX + 2.8);
    targetX = dest;
    if (instant) {
      currentX = dest;
      updateCameraMatrices();
      notifyCameraMove();
    }
  }

  function focusStore(storeId, { instant = false } = {}) {
    if (!layout) return;
    const entry = layout.storeEntries.find((s) => s.id === storeId);
    if (!entry) return;
    const dest = clampTargetX(entry.x);
    targetX = dest;
    if (instant) {
      currentX = dest;
      updateCameraMatrices();
      notifyCameraMove();
    }
  }

  function setSelectedStore(storeId) {
    selectedStoreId = storeId || null;
    if (!layout) return;
    for (const sEntry of layout.storeEntries) {
      sEntry.shopObj.setState({
        isOpen: sEntry.isOpen !== undefined ? sEntry.isOpen : true,
        nightFactor: currentNightFactor,
        selected: selectedStoreId === sEntry.id,
      });
    }
  }

  function getProjectedAnchors() {
    if (!layout) return { zones: [], stores: [] };
    camera.updateMatrixWorld();

    const margin = 120;
    const projectPoint = (worldVec) => {
      tmpVec.copy(worldVec).project(camera);
      const sx = (tmpVec.x * 0.5 + 0.5) * width;
      const sy = (-tmpVec.y * 0.5 + 0.5) * height;
      const visible =
        Number.isFinite(sx) &&
        Number.isFinite(sy) &&
        tmpVec.z >= -1 &&
        tmpVec.z <= 1 &&
        sx >= -margin &&
        sx <= width + margin &&
        sy >= -margin &&
        sy <= height + margin;
      return { sx, sy, visible };
    };

    const zones = layout.zoneEntries.map((z) => {
      const { sx, sy, visible } = projectPoint(z.anchorWorld);
      return {
        id: z.id,
        zone: z.zone,
        x: sx,
        y: sy,
        anchorX: sx,
        anchorY: sy,
        visible,
      };
    });

    const stores = layout.storeEntries.map((s) => {
      const { sx, sy, visible } = projectPoint(s.anchorWorld);
      return {
        id: s.id,
        store: s.store,
        x: sx,
        y: sy,
        anchorX: sx,
        anchorY: sy,
        visible,
        isOpen: Boolean(s.isOpen),
      };
    });

    return { zones, stores };
  }

  function onStoreClick(fn) {
    if (typeof fn === 'function') storeClickListeners.add(fn);
    return () => storeClickListeners.delete(fn);
  }

  function onZoneClick(fn) {
    if (typeof fn === 'function') zoneClickListeners.add(fn);
    return () => zoneClickListeners.delete(fn);
  }

  function onCameraMove(fn) {
    if (typeof fn === 'function') cameraMoveListeners.add(fn);
    return () => cameraMoveListeners.delete(fn);
  }

  function dispose() {
    disposed = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('wheel', onWheel);
    window.removeEventListener('keydown', onKeyDown);
    if (layout) {
      scene.remove(layout.root);
      disposeObject3D(layout.root);
      layout = null;
    }
    weatherFX.dispose();
    sunLight.dispose();
    renderer.dispose();
    storeClickListeners.clear();
    zoneClickListeners.clear();
    cameraMoveListeners.clear();
  }

  function getTrafficStats() {
    const totalPeds = layout ? layout.pedestrians.length : 0;
    const visiblePeds = layout
      ? layout.pedestrians.reduce((acc, p) => acc + (p.obj.group.visible ? 1 : 0), 0)
      : 0;
    const totalVehicles = layout ? layout.vehicles.length : 0;
    const visibleVehicles = layout
      ? layout.vehicles.reduce((acc, v) => acc + (v.obj.group.visible ? 1 : 0), 0)
      : 0;
    return {
      minutes: currentMinutes,
      pedRatio: currentTrafficProfile.pedRatio,
      vehRatio: currentTrafficProfile.vehRatio,
      vehSpeedMult: currentTrafficProfile.vehSpeedMult,
      visiblePeds,
      totalPeds,
      visibleVehicles,
      totalVehicles,
    };
  }

  function getAmbianceStats() {
    const totalPeds = layout ? layout.pedestrians.length : 0;
    let umbrellaVisibleCount = 0;
    if (layout) {
      for (const p of layout.pedestrians) {
        if (p.obj.group.visible && p.obj.umbrella?.visible) {
          umbrellaVisibleCount++;
        }
      }
    }
    const mrtStopCount = layout && Array.isArray(layout.mrtStopXs) ? layout.mrtStopXs.length : 0;
    let dwellingTrains = 0;
    if (layout) {
      for (const tr of layout.trains) {
        if (tr.dwellTimer > 0) dwellingTrains++;
      }
    }
    return {
      isRaining: currentIsRaining,
      umbrellaVisibleCount,
      totalPeds,
      mrtStopCount,
      dwellingTrains,
    };
  }

  // Initial sizing & start loop
  resize();
  rafId = requestAnimationFrame(animate);

  return {
    buildStreet,
    setTime,
    setWeather,
    setYouBikeData,
    focusZone,
    focusStore,
    setSelectedStore,
    getProjectedAnchors,
    getTrafficStats,
    getAmbianceStats,
    onStoreClick,
    onZoneClick,
    onCameraMove,
    resize,
    dispose,
  };
}
