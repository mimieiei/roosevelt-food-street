import * as THREE from 'three';
import {
  INK_LINE_MAT,
  SOFT_INK_LINE_MAT,
  createToonMaterial,
  createInkBox,
  createInkCylinder,
  createInkSphere,
  addInkEdges,
  createSignTexture,
} from '../core/toon.js?v=2026.12.11-1';
import { createPottedPlant } from './parts.js?v=2026.12.11-1';

function hashString(str) {
  let h = 2166136261;
  const s = String(str || 'stall');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Build an editorial Taiwanese street food stall / night-market kiosk (`archetype: 'stall'`).
 * Open-air striped canopy, glowing paper lantern, stainless prep cart, steaming baskets,
 * vitrine food display, and folding stools — with dynamic open/closed tarp & night glow.
 */
export function createStall(store, index = 0) {
  const g = new THREE.Group();
  const seed = hashString(store?.id || store?.slug || String(index));

  const rawScale = Number(store?.widthScale);
  const widthScale = Number.isFinite(rawScale) ? Math.max(0.86, Math.min(1.2, rawScale)) : 0.96;

  const W = Number((3.15 * widthScale).toFixed(3));
  const D = 2.95;
  const H = 2.25;

  const awningHex = store?.awningColor || store?.accentColor || '#c95c3c';
  const accentHex = store?.accentColor || awningHex;
  const signLabel = store?.signShort || store?.name || '特色小攤';

  g.userData = {
    kind: 'store',
    storeId: store?.id || `stall-${index}`,
    store,
  };

  // === 1. TILED STALL PAD & REAR BACKSPLASH WALL ===
  const floorMat = createToonMaterial('#e5dac6', {
    emissive: new THREE.Color('#ffd084'),
    emissiveIntensity: 0,
  });
  const basePad = new THREE.Mesh(new THREE.BoxGeometry(W, 0.14, D), floorMat);
  basePad.position.y = 0.07;
  basePad.receiveShadow = true;
  addInkEdges(basePad, 22, INK_LINE_MAT);
  g.add(basePad);

  // Cozy cream tiled rear wall (keeps sides open so the food cart pops visually!)
  const rearWallMat = createToonMaterial('#f3ecdd', {
    emissive: new THREE.Color('#ffd691'),
    emissiveIntensity: 0,
  });
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(W, 1.88, 0.16), rearWallMat);
  rearWall.position.set(0, 1.0, -D / 2 + 0.08);
  rearWall.castShadow = true;
  rearWall.receiveShadow = true;
  addInkEdges(rearWall, 20, INK_LINE_MAT);
  g.add(rearWall);

  // Warm terracotta lower wainscot along rear wall
  const wainscot = createInkBox(W - 0.08, 0.72, 0.04, '#d8c8ad', { edges: false });
  wainscot.position.set(0, 0.44, -D / 2 + 0.18);
  g.add(wainscot);

  // Hanging wooden menu plaques along back wall (classic Taipei snack stall vibe!)
  const plaqueColors = ['#f5ebd6', '#f2e4c7', '#f5ebd6', '#ebd8b7'];
  const plaqueCount = 4;
  for (let i = 0; i < plaqueCount; i++) {
    const px = -W * 0.34 + i * (W * 0.225);
    const plaque = createInkBox(0.24, 0.44, 0.04, plaqueColors[i % plaqueColors.length]);
    plaque.position.set(px, 1.44, -D / 2 + 0.19);
    g.add(plaque);
  }

  // === 2. SLIM IRON CANOPY POSTS & STRIPED PITCHED CANOPY ===
  const postPositions = [
    [-W / 2 + 0.12, -D / 2 + 0.14],
    [W / 2 - 0.12, -D / 2 + 0.14],
    [-W / 2 + 0.12, D / 2 - 0.14],
    [W / 2 - 0.12, D / 2 - 0.14],
  ];
  for (const [px, pz] of postPositions) {
    const post = createInkBox(0.09, H, 0.09, '#393d42');
    post.position.set(px, H / 2, pz);
    g.add(post);
  }

  // Sloped striped canopy roof (leaves the front & right nicely visible in isometric cutaway!)
  const canopyW = W + 0.28;
  const canopyD = D * 0.72;
  const stripeCount = 5;
  const stripeW = canopyW / stripeCount;

  const canopyGroup = new THREE.Group();
  canopyGroup.position.set(0, H + 0.08, -0.18);
  canopyGroup.rotation.x = 0.18;

  for (let i = 0; i < stripeCount; i++) {
    const col = i % 2 === 0 ? awningHex : '#f8f2e4';
    const strip = createInkBox(stripeW, 0.1, canopyD, col, { threshold: 25 });
    strip.position.x = -canopyW / 2 + stripeW / 2 + i * stripeW;
    canopyGroup.add(strip);
  }
  g.add(canopyGroup);

  // Front valance border under canopy
  const valance = createInkBox(canopyW, 0.16, 0.06, awningHex);
  valance.position.set(0, H - 0.12, D / 2 - 0.12);
  g.add(valance);

  // === 3. HIGH-DPI 1:1 ASPECT HANGING SIGNBOARD ===
  const signW = Math.max(1.7, W - 0.34);
  const signH = 0.46;
  const signTexH = 160;
  const signTexW = Math.round(signTexH * (signW / signH));
  const signTex = createSignTexture({
    text: signLabel,
    bgColor: '#fff9eb',
    textColor: '#1a1a1a',
    borderColor: '#1a1a1a',
    accentColor: accentHex,
    width: signTexW,
    height: signTexH,
  });

  const signMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: signTex || null,
    gradientMap: floorMat.gradientMap,
    emissive: new THREE.Color('#ffe8ad'),
    emissiveMap: signTex || null,
    emissiveIntensity: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const signFrameMat = createToonMaterial('#fff9eb');
  const signBox = new THREE.Mesh(
    new THREE.BoxGeometry(signW, signH, 0.09),
    [signFrameMat, signFrameMat, signFrameMat, signFrameMat, signMat, signFrameMat]
  );
  signBox.position.set(0, H + 0.24, D / 2 - 0.08);
  addInkEdges(signBox, 20, INK_LINE_MAT);
  g.add(signBox);

  // === 4. TAIWANESE FOOD CART / PREP COUNTER ===
  const cartW = W - 0.56;
  const cart = createInkBox(cartW, 0.78, 0.88, '#c7955e');
  cart.position.set(0, 0.52, 0.34);
  g.add(cart);

  // Stainless steel counter surface
  const steelTop = createInkBox(cartW + 0.06, 0.06, 0.94, '#d9dfe3');
  steelTop.position.set(0, 0.94, 0.34);
  g.add(steelTop);

  // Glass food vitrine case with colorful ingredients inside
  const vitrineW = cartW * 0.48;
  const vitrine = createInkBox(vitrineW, 0.36, 0.42, '#dcecf2', {
    matOpts: { transparent: true, opacity: 0.62 },
  });
  vitrine.position.set(-cartW * 0.22, 1.15, 0.42);
  g.add(vitrine);

  // Tiny bowls / toppings inside vitrine
  const trayColors = ['#d46c43', '#7ca355', '#e3b548'];
  for (let i = 0; i < 3; i++) {
    const tray = createInkBox(vitrineW * 0.26, 0.09, 0.26, trayColors[i], { edges: false });
    tray.position.set(-cartW * 0.22 + (i - 1) * (vitrineW * 0.3), 1.02, 0.42);
    g.add(tray);
  }

  // Steamer stack / griddle pot on right side of cart
  const steamer = createInkCylinder(0.2, 0.21, 0.24, 10, '#d8b67b');
  steamer.position.set(cartW * 0.25, 1.09, 0.36);
  g.add(steamer);

  const steamerLid = createInkCylinder(0.21, 0.21, 0.07, 10, '#c9a365');
  steamerLid.position.set(cartW * 0.25, 1.24, 0.36);
  g.add(steamerLid);

  // Mini vendor behind cart
  const vendorHead = createInkSphere(0.11, 8, 8, '#f5dec2', { silhouette: true, silhouetteScale: 1.15 });
  vendorHead.position.set(0.1, 1.24, -0.36);
  g.add(vendorHead);

  const vendorBody = createInkCylinder(0.12, 0.14, 0.4, 8, awningHex, {
    silhouette: true,
    silhouetteScale: 1.14,
  });
  vendorBody.position.set(0.1, 0.96, -0.36);
  g.add(vendorBody);

  // Tiny red/plastic street stools in front of stall
  const stoolColors = ['#c95443', '#497396', '#c95443'];
  for (let s = 0; s < 3; s++) {
    const stool = createInkCylinder(0.14, 0.16, 0.34, 8, stoolColors[s % stoolColors.length]);
    stool.position.set(-0.62 + s * 0.62, 0.24, D / 2 - 0.18);
    g.add(stool);
  }

  // === 5. HANGING PAPER LANTERN & UNDER-CANOPY WORK LIGHT ===
  const lanternMat = createToonMaterial('#e8613c', {
    emissive: new THREE.Color('#ff8844'),
    emissiveIntensity: 0.12,
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), lanternMat);
  lantern.scale.set(0.85, 1.25, 0.85);
  lantern.position.set(W / 2 - 0.12, H - 0.46, D / 2 - 0.08);
  addInkEdges(lantern, 35, INK_LINE_MAT);
  g.add(lantern);

  const workBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe49c });
  const workBulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), workBulbMat);
  workBulb.position.set(0, H - 0.28, 0.28);
  g.add(workBulb);

  // === 6. CLOSED TARP COVER (Appears neatly when stall is closed) ===
  const closedTarp = createInkBox(cartW + 0.14, 0.86, 1.02, '#7d8a96');
  closedTarp.position.set(0, 0.62, 0.34);
  closedTarp.visible = false;
  g.add(closedTarp);

  // Potted herb plant beside stall
  const plant = createPottedPlant(seed + 1);
  plant.position.set(-W / 2 + 0.22, 0, D / 2 + 0.22);
  g.add(plant);

  // Selection highlight base ring
  const selectMat = new THREE.MeshBasicMaterial({
    color: 0xc9a227,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const selectRing = new THREE.Mesh(new THREE.BoxGeometry(W + 0.22, 0.08, D + 0.22), selectMat);
  selectRing.position.y = 0.04;
  selectRing.raycast = () => {};
  g.add(selectRing);

  g.traverse((obj) => {
    if (obj.isMesh && !obj.userData._isInkEdge) {
      obj.userData.kind = 'store';
      obj.userData.storeId = g.userData.storeId;
      obj.userData.store = store;
    }
  });

  function setState({ isOpen = true, nightFactor = 0, selected = false } = {}) {
    const nf = Math.max(0, Math.min(1, Number.isFinite(nightFactor) ? nightFactor : 0));

    const warmGlow = isOpen ? 0.05 + nf * 0.82 : 0.0;
    floorMat.emissiveIntensity = warmGlow * 0.65;
    rearWallMat.emissiveIntensity = warmGlow * 0.6;

    lanternMat.emissiveIntensity = isOpen ? 0.18 + nf * 1.15 : 0.0;
    lanternMat.color.setHex(isOpen ? 0xeb643f : 0x8f6b63);
    workBulbMat.color.setHex(isOpen ? (nf > 0.2 ? 0xffe9a6 : 0xfbf2d6) : 0x73706a);

    signMat.emissiveIntensity = isOpen ? 0.06 + nf * 0.65 : 0.0;
    signMat.color.setHex(isOpen ? 0xffffff : 0xc5bfb3);

    closedTarp.visible = !isOpen;
    vendorHead.visible = isOpen;
    vendorBody.visible = isOpen;

    selectMat.opacity = selected ? 0.88 : 0;
  }

  const anchorLocal = new THREE.Vector3(0, H + 0.42, -0.15);

  return {
    group: g,
    width: W,
    depth: D,
    anchorLocal,
    setState,
  };
}
