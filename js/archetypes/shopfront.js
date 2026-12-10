import * as THREE from 'three';
import {
  INK_LINE_MAT,
  SOFT_INK_LINE_MAT,
  safeColor,
  createToonMaterial,
  createInkBox,
  createInkCylinder,
  createInkSphere,
  addInkEdges,
  createSignTexture,
} from '../core/toon.js?v=2026.12.11-1';
import { createPottedPlant } from './parts.js?v=2026.12.11-1';

const WALL_PALETTE = ['#f4efe2', '#efe7d6', '#f6efe4', '#ebe2d0', '#f1e6d5'];

function hashString(str) {
  let h = 2166136261;
  const s = String(str || 'store');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Build a cutaway open-top Japanese editorial shopfront (shopfront | cafe | bistro).
 * Closely matches 飯BAR & 合點壽司 from the nh-food.goquite.online reference screenshot:
 * - Warm cream cutaway shell with crisp black ink outlines
 * - High-DPI Traditional Chinese signboard + colored fabric awning with rib lines
 * - Open-top interior with wooden tables, counter, framed wall art, steaming pots / espresso bar, pendant lamps
 * - Dynamic open/closed rolling shutter & warm night interior illumination
 */
export function createShopfront(store, index = 0) {
  const g = new THREE.Group();
  const seed = hashString(store?.id || store?.slug || String(index));

  const rawScale = Number(store?.widthScale);
  const widthScale = Number.isFinite(rawScale) ? Math.max(0.88, Math.min(1.25, rawScale)) : 1.0;

  const W = Number((3.45 * widthScale).toFixed(3));
  const D = 3.3; // Depth: back at -D/2 (-1.65), front at +D/2 (+1.65)
  const H = 2.28; // Cutaway wall height
  const wallT = 0.16;

  const archetype = store?.archetype || 'shopfront';
  const roofStyle = store?.roofStyle || 'cutaway';
  const wallColor = WALL_PALETTE[seed % WALL_PALETTE.length];
  const awningHex = store?.awningColor || store?.accentColor || '#c99330';
  const accentHex = store?.accentColor || awningHex;
  const signLabel = store?.signShort || store?.name || '美食店';

  // Tag group for raycasting
  g.userData = {
    kind: 'store',
    storeId: store?.id || `store-${index}`,
    store,
  };

  // === 1. INTERIOR FLOOR ===
  const floorColor =
    archetype === 'cafe' ? '#dec49c' : archetype === 'bistro' ? '#c8a882' : '#e4d8c2';
  const floorMat = createToonMaterial(floorColor, {
    emissive: new THREE.Color('#ffca7a'),
    emissiveIntensity: 0,
  });
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 0.14, D - 0.06), floorMat);
  floorMesh.position.y = 0.07;
  floorMesh.receiveShadow = true;
  addInkEdges(floorMesh, 25, INK_LINE_MAT);
  g.add(floorMesh);

  // Subtle floor tile grid lines inside
  const tileLines = [];
  for (let tx = -W / 2 + 0.6; tx < W / 2 - 0.3; tx += 0.65) {
    tileLines.push(tx, 0.145, -D / 2 + 0.2, tx, 0.145, D / 2 - 0.2);
  }
  if (tileLines.length > 0) {
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(tileLines, 3));
    const lines = new THREE.LineSegments(lineGeo, SOFT_INK_LINE_MAT);
    lines.raycast = () => {};
    g.add(lines);
  }

  // === 2. CUTAWAY SHELL WALLS ===
  const interiorWallMat = createToonMaterial(wallColor, {
    emissive: new THREE.Color('#ffcf86'),
    emissiveIntensity: 0,
  });

  // Back wall (-Z, interior faces +Z toward camera!)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, wallT), interiorWallMat);
  backWall.position.set(0, H / 2, -D / 2 + wallT / 2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  addInkEdges(backWall, 20, INK_LINE_MAT);
  g.add(backWall);

  // Left wall (-X, interior faces +X toward camera!)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, H, D), interiorWallMat);
  leftWall.position.set(-W / 2 + wallT / 2, H / 2, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  addInkEdges(leftWall, 20, INK_LINE_MAT);
  g.add(leftWall);

  // Right wall (+X, exterior visible from camera)
  const rightWall = createInkBox(wallT, H, D, wallColor);
  rightWall.position.set(W / 2 - wallT / 2, H / 2, 0);
  g.add(rightWall);

  // Front facade header beam & pillars (+Z facing road)
  const headerH = 0.72;
  const frontHeader = createInkBox(W, headerH, wallT + 0.04, wallColor);
  frontHeader.position.set(0, H - headerH / 2, D / 2 - wallT / 2);
  g.add(frontHeader);

  // Side front pilasters
  const pilasterW = 0.28;
  const pilasterH = H - headerH;
  for (const sx of [-1, 1]) {
    const pil = createInkBox(pilasterW, pilasterH, wallT + 0.02, wallColor);
    pil.position.set(sx * (W / 2 - pilasterW / 2), pilasterH / 2, D / 2 - wallT / 2);
    g.add(pil);
  }

  // Crisp top architectural coping lip around cutaway perimeter (signature nh-food detail!)
  const copingColor = '#ebe3d3';
  const backCoping = createInkBox(W + 0.08, 0.09, wallT + 0.1, copingColor);
  backCoping.position.set(0, H + 0.045, -D / 2 + wallT / 2);
  g.add(backCoping);

  const leftCoping = createInkBox(wallT + 0.1, 0.09, D + 0.08, copingColor);
  leftCoping.position.set(-W / 2 + wallT / 2, H + 0.045, 0);
  g.add(leftCoping);

  const rightCoping = createInkBox(wallT + 0.1, 0.09, D + 0.08, copingColor);
  rightCoping.position.set(W / 2 - wallT / 2, H + 0.045, 0);
  g.add(rightCoping);

  // Front fascia dark trim bar (matching dark trim bar above signboard in reference screenshot)
  const fasciaBar = createInkBox(W + 0.12, 0.14, 0.26, '#3b3c3f');
  fasciaBar.position.set(0, H + 0.06, D / 2 - 0.04);
  g.add(fasciaBar);

  // Optional partial roof accent if gable style (leaves cutaway interior 80% open!)
  if (roofStyle === 'gable') {
    const gableRidge = createInkBox(W + 0.14, 0.12, 0.56, accentHex);
    gableRidge.position.set(0, H + 0.18, D / 2 - 0.26);
    gableRidge.rotation.x = 0.26;
    g.add(gableRidge);
  }

  // === 3. SIGNBOARD (High-DPI 1:1 aspect Traditional Chinese CanvasTexture) ===
  const signW = Math.max(1.8, W - 0.36);
  const signH = 0.46;
  const signBg = archetype === 'bistro' ? '#2c2f36' : '#faf6ec';
  const signFg = archetype === 'bistro' ? '#f7f1e3' : '#1a1a1a';
  const signTexH = 160;
  const signTexW = Math.round(signTexH * (signW / signH));

  const signTex = createSignTexture({
    text: signLabel,
    bgColor: signBg,
    textColor: signFg,
    borderColor: '#1a1a1a',
    accentColor: archetype === 'cafe' ? accentHex : '',
    width: signTexW,
    height: signTexH,
  });

  const signMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: signTex || null,
    gradientMap: floorMat.gradientMap,
    emissive: new THREE.Color('#ffedc2'),
    emissiveMap: signTex || null,
    emissiveIntensity: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const signFrameMat = createToonMaterial(signBg);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(signW, signH, 0.08),
    [signFrameMat, signFrameMat, signFrameMat, signFrameMat, signMat, signFrameMat]
  );
  signBoard.position.set(0, H - 0.32, D / 2 + 0.06);
  addInkEdges(signBoard, 22, INK_LINE_MAT);
  g.add(signBoard);

  // === 4. SLOPED AWNING WITH FABRIC RIB LINES ===
  const awningW = W - 0.12;
  const awningD = 0.92;
  const awningGroup = new THREE.Group();
  awningGroup.position.set(0, H - 0.62, D / 2 + 0.42);

  const awningSlab = createInkBox(awningW, 0.1, awningD, awningHex);
  awningSlab.rotation.x = 0.34;
  awningGroup.add(awningSlab);

  // Front valance flap
  const valance = createInkBox(awningW, 0.14, 0.05, awningHex);
  valance.position.set(0, -0.22, awningD / 2 - 0.04);
  awningGroup.add(valance);

  // Subtle dark ink fabric rib seams on top of awning
  const ribPositions = [];
  const ribCount = Math.max(4, Math.round(awningW / 0.45));
  for (let i = 1; i < ribCount; i++) {
    const rx = -awningW / 2 + (i / ribCount) * awningW;
    ribPositions.push(rx, 0.06, -awningD / 2 + 0.03, rx, 0.06, awningD / 2 - 0.03);
  }
  if (ribPositions.length > 0) {
    const ribGeo = new THREE.BufferGeometry();
    ribGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribPositions, 3));
    const ribs = new THREE.LineSegments(ribGeo, SOFT_INK_LINE_MAT);
    ribs.rotation.x = 0.34;
    ribs.raycast = () => {};
    awningGroup.add(ribs);
  }
  g.add(awningGroup);

  // === 5. STOREFRONT GLASS + DOORWAY + ROLLING SHUTTER (CLOSED STATE) ===
  const openingW = W - pilasterW * 2 - 0.06;
  const openingH = pilasterH - 0.08;

  const glassMat = new THREE.MeshToonMaterial({
    color: 0xd9e8ee,
    gradientMap: floorMat.gradientMap,
    transparent: true,
    opacity: 0.42,
    emissive: new THREE.Color('#ffd891'),
    emissiveIntensity: 0.08,
  });
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(openingW, openingH, 0.05), glassMat);
  frontGlass.position.set(0, openingH / 2 + 0.06, D / 2 - wallT / 2);
  addInkEdges(frontGlass, 25, INK_LINE_MAT);
  g.add(frontGlass);

  // Doorway frame on right side of front facade
  const doorFrame = createInkBox(0.76, openingH - 0.04, 0.09, '#7a583b');
  doorFrame.position.set(openingW / 2 - 0.44, openingH / 2 + 0.04, D / 2 - wallT / 2 + 0.02);
  g.add(doorFrame);

  const doorGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, openingH - 0.34, 0.11),
    glassMat
  );
  doorGlass.position.set(openingW / 2 - 0.44, openingH / 2 + 0.12, D / 2 - wallT / 2 + 0.02);
  g.add(doorGlass);

  // Corrugated security shutter (lowers cleanly when store is CLOSED!)
  const shutterGroup = new THREE.Group();
  shutterGroup.position.set(0, openingH + 0.04, D / 2 - 0.02);

  const shutterPanel = createInkBox(openingW + 0.04, openingH, 0.07, '#9c988e');
  shutterPanel.position.y = -openingH / 2;
  shutterGroup.add(shutterPanel);

  // Horizontal slat lines on shutter
  const slatVerts = [];
  for (let sy = -openingH + 0.18; sy < -0.1; sy += 0.2) {
    slatVerts.push(-openingW / 2 + 0.04, sy, 0.04, openingW / 2 - 0.04, sy, 0.04);
  }
  const slatGeo = new THREE.BufferGeometry();
  slatGeo.setAttribute('position', new THREE.Float32BufferAttribute(slatVerts, 3));
  const slatLines = new THREE.LineSegments(slatGeo, SOFT_INK_LINE_MAT);
  slatLines.raycast = () => {};
  shutterGroup.add(slatLines);

  shutterGroup.scale.y = 0.06; // tucked up when open
  shutterGroup.visible = false;
  g.add(shutterGroup);

  // === 6. CUTAWAY INTERIOR DETAILS (Visible looking down into the room!) ===
  // Back wall framed art / menu board (exactly like the yellow artwork in 飯BAR!)
  const artW = Math.min(1.05, W * 0.32);
  const artFrame = createInkBox(artW, 0.52, 0.06, '#3a342e');
  artFrame.position.set(-W * 0.12, 1.38, -D / 2 + wallT + 0.03);
  g.add(artFrame);

  const artCanvas = createInkBox(artW - 0.1, 0.42, 0.07, accentHex, { edges: false });
  artCanvas.position.set(-W * 0.12, 1.38, -D / 2 + wallT + 0.04);
  g.add(artCanvas);

  // Second small wall menu plaque on back wall
  const menuBoard = createInkBox(0.56, 0.44, 0.05, '#2f353b');
  menuBoard.position.set(W * 0.22, 1.36, -D / 2 + wallT + 0.03);
  g.add(menuBoard);

  // Service counter along back-left interior
  const counterW = Math.max(1.3, W * 0.48);
  const counterColor = archetype === 'cafe' ? '#c99c6d' : archetype === 'bistro' ? '#6e4e37' : '#b88a5a';
  const counter = createInkBox(counterW, 0.62, 0.56, counterColor);
  counter.position.set(-W / 2 + wallT + counterW / 2 + 0.12, 0.44, -D / 2 + wallT + 0.56);
  g.add(counter);

  const counterTop = createInkBox(counterW + 0.06, 0.06, 0.62, '#f5efe2');
  counterTop.position.set(-W / 2 + wallT + counterW / 2 + 0.12, 0.78, -D / 2 + wallT + 0.56);
  g.add(counterTop);

  // Archetype-specific counter appliance
  if (archetype === 'cafe') {
    // Shiny retro espresso machine + pastry dome
    const espresso = createInkBox(0.36, 0.28, 0.26, '#c45b47');
    espresso.position.set(-W / 2 + wallT + 0.42, 0.94, -D / 2 + wallT + 0.52);
    g.add(espresso);

    const pastryCase = createInkBox(0.46, 0.24, 0.28, '#e3eef2', {
      matOpts: { transparent: true, opacity: 0.75 },
    });
    pastryCase.position.set(-W / 2 + wallT + 0.96, 0.92, -D / 2 + wallT + 0.56);
    g.add(pastryCase);
  } else if (archetype === 'bistro') {
    // Bar shelf + tiny glowing wine bottles
    const bottleColors = ['#3b6b4c', '#8c3b3b', '#d49a2a'];
    for (let b = 0; b < 3; b++) {
      const bottle = createInkCylinder(0.035, 0.04, 0.22, 6, bottleColors[b], { edges: false });
      bottle.position.set(-W / 2 + wallT + 0.35 + b * 0.18, 0.92, -D / 2 + wallT + 0.48);
      g.add(bottle);
    }
  } else {
    // Taiwanese noodle steamer / bamboo dumpling baskets!
    const steamerBase = createInkCylinder(0.18, 0.19, 0.16, 10, '#cfd4d8');
    steamerBase.position.set(-W / 2 + wallT + 0.42, 0.89, -D / 2 + wallT + 0.54);
    g.add(steamerBase);

    const bambooBasket = createInkCylinder(0.16, 0.16, 0.12, 10, '#d9b578');
    bambooBasket.position.set(-W / 2 + wallT + 0.42, 1.03, -D / 2 + wallT + 0.54);
    g.add(bambooBasket);

    const pot2 = createInkCylinder(0.14, 0.15, 0.16, 10, '#c0c7cc');
    pot2.position.set(-W / 2 + wallT + 0.86, 0.89, -D / 2 + wallT + 0.54);
    g.add(pot2);
  }

  // Interior dining tables + tiny stools (1 or 2 tables depending on shop width)
  const tableCount = W > 3.6 ? 2 : 1;
  for (let t = 0; t < tableCount; t++) {
    const tx = tableCount === 2 ? -0.58 + t * 1.38 : 0.36;
    const tz = 0.36;
    const table = createInkBox(0.72, 0.06, 0.56, '#c79663');
    table.position.set(tx, 0.52, tz);
    g.add(table);

    const leg = createInkBox(0.12, 0.4, 0.12, '#5a4331');
    leg.position.set(tx, 0.32, tz);
    g.add(leg);

    // Mini stools flanking table
    for (const sz of [-0.42, 0.42]) {
      const stool = createInkCylinder(0.12, 0.12, 0.32, 8, '#8a6142');
      stool.position.set(tx, 0.28, tz + sz);
      g.add(stool);
    }

    // Little ceramic bowl/cup on the table!
    const dish = createInkCylinder(0.09, 0.07, 0.07, 8, '#faf6ec', { edges: false });
    dish.position.set(tx - 0.12, 0.58, tz);
    g.add(dish);
  }

  // Cozy chef/patron silhouette inside (just like 合點壽司 in reference screenshot!)
  if (seed % 2 === 0) {
    const patronHead = createInkSphere(0.11, 8, 8, '#f5dec2', { silhouette: true, silhouetteScale: 1.15 });
    patronHead.position.set(-W / 2 + wallT + 0.65, 1.05, -D / 2 + wallT + 0.22);
    g.add(patronHead);

    const patronBody = createInkCylinder(0.11, 0.13, 0.34, 8, '#faf6ec', {
      silhouette: true,
      silhouetteScale: 1.14,
    });
    patronBody.position.set(-W / 2 + wallT + 0.65, 0.8, -D / 2 + wallT + 0.22);
    g.add(patronBody);
  }

  // Warm interior glowing pendant lamps hanging along back wall
  const lampBulbMats = [];
  const pendantPositions = [-W * 0.22, W * 0.18];
  for (const px of pendantPositions) {
    const shade = createInkCylinder(0.05, 0.14, 0.12, 8, '#3b3c3f');
    shade.position.set(px, 1.88, -0.35);
    g.add(shade);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    lampBulbMats.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), bulbMat);
    bulb.position.set(px, 1.8, -0.35);
    g.add(bulb);
  }

  // === 7. SIDEWALK POTTED PLANT & SELECTION PLINTH ===
  const plant = createPottedPlant(seed);
  plant.position.set(-W / 2 + 0.24, 0, D / 2 + 0.28);
  g.add(plant);

  // Subtle selection highlight rim around shop footprint (shown when selected)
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

  // Tag all child meshes for clean click raycasting
  g.traverse((obj) => {
    if (obj.isMesh && !obj.userData._isInkEdge) {
      obj.userData.kind = 'store';
      obj.userData.storeId = g.userData.storeId;
      obj.userData.store = store;
    }
  });

  // Dynamic visual state updater (called when clock/open status/selection changes)
  function setState({ isOpen = true, nightFactor = 0, selected = false } = {}) {
    const nf = Math.max(0, Math.min(1, Number.isFinite(nightFactor) ? nightFactor : 0));

    // Interior warm lighting glow
    const warmGlow = isOpen ? 0.04 + nf * 0.78 : 0.0;
    floorMat.emissiveIntensity = warmGlow * 0.72;
    interiorWallMat.emissiveIntensity = warmGlow * 0.56;
    glassMat.emissiveIntensity = isOpen ? 0.08 + nf * 0.85 : 0.0;
    glassMat.opacity = isOpen ? (nf > 0.4 ? 0.58 : 0.42) : 0.25;

    // Signboard subtle evening backlight
    signMat.emissiveIntensity = isOpen ? 0.05 + nf * 0.62 : 0.0;
    signMat.color.setHex(isOpen ? 0xffffff : 0xc6c1b7);

    // Pendant lamps
    for (const lm of lampBulbMats) {
      lm.color.setHex(isOpen ? (nf > 0.2 ? 0xffe8a3 : 0xfaf0d2) : 0x77736c);
    }

    // Rolling security shutter
    shutterGroup.visible = !isOpen;
    shutterGroup.scale.y = isOpen ? 0.06 : 1.0;

    // Selection highlight
    selectMat.opacity = selected ? 0.88 : 0;
  }

  // Anchor point for SVG leader line (top-center of cutaway room, cleanly visible!)
  const anchorLocal = new THREE.Vector3(0, H + 0.12, -0.35);

  return {
    group: g,
    width: W,
    depth: D,
    anchorLocal,
    setState,
  };
}
