import * as THREE from 'three';

export const INK_COLOR = 0x1a1a1a;
export const SOFT_INK_COLOR = 0x4b443b;

let cachedToonGradient = null;

/**
 * 3-step nearest-filter DataTexture for crisp Japanese editorial cel shading.
 */
export function getToonGradient() {
  if (cachedToonGradient) return cachedToonGradient;
  const steps = new Uint8Array([132, 204, 255]);
  const tex = new THREE.DataTexture(steps, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

export const INK_LINE_MAT = new THREE.LineBasicMaterial({
  color: INK_COLOR,
  transparent: false,
});

export const SOFT_INK_LINE_MAT = new THREE.LineBasicMaterial({
  color: SOFT_INK_COLOR,
  transparent: true,
  opacity: 0.55,
});

export const SILHOUETTE_HULL_MAT = new THREE.MeshBasicMaterial({
  color: INK_COLOR,
  side: THREE.BackSide,
});

/**
 * Safe color parser preventing NaN or invalid hex crashes.
 */
export function safeColor(hex, fallback = '#e8dfd0') {
  try {
    if (typeof hex === 'number' && Number.isFinite(hex)) {
      return new THREE.Color(hex);
    }
    if (typeof hex === 'string' && hex.trim().length > 0) {
      return new THREE.Color(hex.trim());
    }
  } catch {
    // fall through
  }
  return new THREE.Color(fallback);
}

/**
 * Create a cel-shaded MeshToonMaterial with polygonOffset so ink edges never z-fight.
 */
export function createToonMaterial(color, opts = {}) {
  const mat = new THREE.MeshToonMaterial({
    color: safeColor(color),
    gradientMap: getToonGradient(),
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    ...opts,
  });
  return mat;
}

/**
 * Attach crisp ink EdgesGeometry outline to any mesh without intercepting raycasts.
 */
export function addInkEdges(mesh, thresholdAngle = 22, lineMaterial = INK_LINE_MAT) {
  if (!mesh || !mesh.geometry) return null;
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lines = new THREE.LineSegments(edges, lineMaterial);
  lines.raycast = () => {};
  lines.userData._isInkEdge = true;
  mesh.add(lines);
  return lines;
}

/**
 * Attach an inverted-hull black silhouette outline (ideal for spheres, trees, pedestrians).
 */
export function addSilhouetteHull(mesh, scale = 1.075) {
  if (!mesh || !mesh.geometry) return null;
  const hull = new THREE.Mesh(mesh.geometry, SILHOUETTE_HULL_MAT);
  hull.scale.setScalar(scale);
  hull.raycast = () => {};
  hull.userData._isInkEdge = true;
  mesh.add(hull);
  return hull;
}

/**
 * Create a toon-shaded box with crisp black ink outlines.
 */
export function createInkBox(w, h, d, color, opts = {}) {
  const {
    edges = true,
    threshold = 20,
    lineMat = INK_LINE_MAT,
    castShadow = true,
    receiveShadow = true,
    matOpts = {},
  } = opts;
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = createToonMaterial(color, matOpts);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  if (edges) addInkEdges(mesh, threshold, lineMat);
  return mesh;
}

/**
 * Create a toon-shaded cylinder with ink edges or silhouette hull.
 */
export function createInkCylinder(rt, rb, h, radialSegments, color, opts = {}) {
  const {
    edges = true,
    silhouette = false,
    silhouetteScale = 1.08,
    threshold = 28,
    lineMat = INK_LINE_MAT,
    castShadow = true,
    receiveShadow = true,
    matOpts = {},
  } = opts;
  const geo = new THREE.CylinderGeometry(rt, rb, h, radialSegments);
  const mat = createToonMaterial(color, matOpts);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  if (silhouette) {
    addSilhouetteHull(mesh, silhouetteScale);
  } else if (edges) {
    addInkEdges(mesh, threshold, lineMat);
  }
  return mesh;
}

/**
 * Create a toon-shaded sphere with an editorial inverted-hull black silhouette outline.
 */
export function createInkSphere(radius, widthSegs, heightSegs, color, opts = {}) {
  const {
    silhouette = true,
    silhouetteScale = 1.075,
    castShadow = true,
    receiveShadow = true,
    matOpts = {},
  } = opts;
  const geo = new THREE.SphereGeometry(radius, widthSegs, heightSegs);
  const mat = createToonMaterial(color, matOpts);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  if (silhouette) addSilhouetteHull(mesh, silhouetteScale);
  return mesh;
}

/**
 * Create a crisp high-DPI Traditional Chinese signboard CanvasTexture.
 * Safely returns null in headless Node environments lacking `document`.
 */
export function createSignTexture({
  text = '',
  subtext = '',
  bgColor = '#faf6ec',
  textColor = '#1a1a1a',
  borderColor = '#1a1a1a',
  accentColor = '',
  badgeText = '',
  badgeBg = '#008659',
  badgeColor = '#ffffff',
  width = 512,
  height = 144,
  align = 'center',
} = {}) {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background fill
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  // Optional top accent bar
  if (accentColor) {
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, width, Math.round(height * 0.14));
  }

  // Crisp inner ink border
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = Math.max(4, Math.round(height * 0.045));
    ctx.strokeRect(
      ctx.lineWidth / 2,
      ctx.lineWidth / 2,
      width - ctx.lineWidth,
      height - ctx.lineWidth
    );
  }

  const fontStack = '"Noto Sans TC", "PingFang TC", "Hiragino Sans CNS", "Microsoft JhengHei", sans-serif';
  const monoStack = '"DM Mono", ui-monospace, monospace';

  let textStartX = width / 2;
  let availWidth = width - 36;

  // Optional left station/campus badge (like MRT [捷運] badge on reference screenshot!)
  if (badgeText) {
    const padX = 22;
    const badgeH = Math.round(height * 0.56);
    const badgeW = Math.max(badgeH * 1.15, badgeText.length * Math.round(height * 0.25) + 28);
    const bx = padX;
    const by = Math.round((height - badgeH) / 2 + (accentColor ? height * 0.05 : 0));

    ctx.fillStyle = badgeBg;
    ctx.beginPath();
    const r = 10;
    ctx.roundRect ? ctx.roundRect(bx, by, badgeW, badgeH, r) : ctx.rect(bx, by, badgeW, badgeH);
    ctx.fill();

    ctx.fillStyle = badgeColor;
    ctx.font = `700 ${Math.round(badgeH * 0.5)}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, bx + badgeW / 2, by + badgeH / 2 + 2);

    const rightAreaStart = bx + badgeW + 20;
    availWidth = width - rightAreaStart - 22;
    textStartX = align === 'left' ? rightAreaStart : rightAreaStart + availWidth / 2;
  } else if (align === 'left') {
    textStartX = 28;
    availWidth = width - 56;
  }

  // Main title text (auto-fit font size)
  const mainText = String(text || '').trim();
  const hasSub = Boolean(subtext && String(subtext).trim());
  const sideMargin = Math.round(height * 0.32);
  if (!badgeText && align !== 'left') {
    availWidth = Math.max(40, width - sideMargin * 2);
  }
  let fontSize = Math.round(height * (hasSub ? 0.38 : 0.56));
  ctx.font = `700 ${fontSize}px ${fontStack}`;
  while (ctx.measureText(mainText).width > availWidth && fontSize > 18) {
    fontSize -= 3;
    ctx.font = `700 ${fontSize}px ${fontStack}`;
  }

  ctx.fillStyle = textColor;
  ctx.textAlign = align === 'left' ? 'left' : 'center';
  ctx.textBaseline = 'middle';
  const mainY = hasSub ? height * 0.44 : height * 0.54;
  ctx.fillText(mainText, textStartX, mainY);

  if (hasSub) {
    const subSize = Math.round(height * 0.17);
    ctx.font = `500 ${subSize}px ${monoStack}`;
    ctx.fillStyle = textColor;
    ctx.globalAlpha = 0.72;
    ctx.fillText(String(subtext).trim(), textStartX, height * 0.76);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Create a radial glowing light-pool texture for nighttime streetlamps on the road/sidewalk.
 */
export function createGlowPoolTexture(innerColor = 'rgba(255, 224, 150, 0.85)', midColor = 'rgba(255, 198, 105, 0.32)') {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.45, midColor);
  grad.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Recursively dispose geometries, materials, and non-shared textures inside an Object3D.
 */
export function disposeObject3D(root) {
  if (!root) return;
  const sharedMats = new Set([INK_LINE_MAT, SOFT_INK_LINE_MAT, SILHOUETTE_HULL_MAT]);
  const disposedGeos = new Set();
  const disposedMats = new Set();
  const disposedTexs = new Set();

  const disposeTex = (tex) => {
    if (!tex || tex === cachedToonGradient || tex.userData?.shared === true) return;
    if (disposedTexs.has(tex)) return;
    disposedTexs.add(tex);
    if (typeof tex.dispose === 'function') tex.dispose();
  };

  root.traverse((obj) => {
    if (obj.geometry && !disposedGeos.has(obj.geometry) && typeof obj.geometry.dispose === 'function') {
      disposedGeos.add(obj.geometry);
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat || sharedMats.has(mat) || mat.userData?.shared === true) continue;
      if (disposedMats.has(mat)) continue;
      disposedMats.add(mat);
      disposeTex(mat.map);
      disposeTex(mat.emissiveMap);
      if (typeof mat.dispose === 'function') mat.dispose();
    }
  });
}
