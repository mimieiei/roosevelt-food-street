import * as THREE from 'three';
import {
  INK_LINE_MAT,
  SOFT_INK_LINE_MAT,
  createToonMaterial,
  createInkBox,
  createInkCylinder,
  createInkSphere,
  addInkEdges,
  addSilhouetteHull,
  createGlowPoolTexture,
  createSignTexture,
} from '../core/toon.js?v=2026.12.11-1';

let sharedGlowPoolTex = null;
function getGlowPoolTex() {
  if (!sharedGlowPoolTex) {
    sharedGlowPoolTex = createGlowPoolTexture();
    if (sharedGlowPoolTex) {
      sharedGlowPoolTex.userData = { ...(sharedGlowPoolTex.userData || {}), shared: true };
    }
  }
  return sharedGlowPoolTex;
}

/**
 * Editorial rounded street tree matching nh-food.goquite.online's spherical trees.
 */
export function createStreetTree(variant = 0) {
  const g = new THREE.Group();

  // Planter pit curb + soil
  const curb = createInkBox(0.92, 0.1, 0.92, '#dcd2c0', { castShadow: false });
  curb.position.y = 0.05;
  g.add(curb);

  const soil = createInkBox(0.76, 0.05, 0.76, '#876b50', { edges: false, castShadow: false });
  soil.position.y = 0.09;
  g.add(soil);

  // Trunk
  const trunkH = variant % 3 === 1 ? 0.92 : 0.78;
  const trunk = createInkCylinder(0.08, 0.11, trunkH, 8, '#7a593c', {
    silhouette: true,
    silhouetteScale: 1.15,
  });
  trunk.position.y = 0.08 + trunkH / 2;
  g.add(trunk);

  // Foliage palette (muted matcha/sage editorial greens)
  const greens = ['#77a658', '#6a984e', '#85b064'];
  const leafColor = greens[Math.abs(variant) % greens.length];
  const r = variant % 2 === 0 ? 0.56 : 0.62;

  const crown = createInkSphere(r, 14, 12, leafColor, { silhouette: true, silhouetteScale: 1.075 });
  crown.scale.set(1.0, 0.94, 1.0);
  crown.position.y = 0.08 + trunkH + r * 0.72;
  g.add(crown);

  if (variant % 3 === 2) {
    // Secondary cozy side puff for lush campus/plaza trees
    const puff = createInkSphere(r * 0.68, 12, 10, '#88b366', { silhouette: true, silhouetteScale: 1.08 });
    puff.position.set(r * 0.45, 0.08 + trunkH + r * 0.55, -r * 0.2);
    g.add(puff);
  }

  return g;
}

/**
 * Iconic NTU Royal Palm (大王椰子) for 椰林大道.
 */
export function createRoyalPalm(height = 3.8) {
  const g = new THREE.Group();
  const h = Number.isFinite(height) ? height : 3.8;

  // Soil ring
  const planter = createInkCylinder(0.42, 0.46, 0.14, 10, '#d8ceb8', { castShadow: false });
  planter.position.y = 0.07;
  g.add(planter);

  // Slightly bulbous iconic pale concrete-gray trunk
  const lowerH = h * 0.52;
  const upperH = h * 0.34;
  const lowerTrunk = createInkCylinder(0.16, 0.21, lowerH, 10, '#c8c2b6', {
    silhouette: true,
    silhouetteScale: 1.12,
  });
  lowerTrunk.position.y = 0.12 + lowerH / 2;
  g.add(lowerTrunk);

  const upperTrunk = createInkCylinder(0.11, 0.16, upperH, 10, '#d2ccc0', {
    silhouette: true,
    silhouetteScale: 1.12,
  });
  upperTrunk.position.y = 0.12 + lowerH + upperH / 2;
  g.add(upperTrunk);

  // Bright green crownshaft
  const shaftH = h * 0.16;
  const shaft = createInkCylinder(0.1, 0.12, shaftH, 8, '#5f9448', {
    silhouette: true,
    silhouetteScale: 1.14,
  });
  shaft.position.y = 0.12 + lowerH + upperH + shaftH / 2;
  g.add(shaft);

  // Crown of 8 arching tropical fronds
  const crownTopY = 0.12 + lowerH + upperH + shaftH;
  const frondGroup = new THREE.Group();
  frondGroup.position.y = crownTopY;

  const frondCount = 8;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + 0.2;
    const arm = new THREE.Group();
    arm.rotation.y = angle;

    const blade1 = createInkBox(0.28, 0.05, 0.92, i % 2 === 0 ? '#6ca14d' : '#7cb05c', {
      threshold: 25,
    });
    blade1.position.set(0, 0.14, 0.42);
    blade1.rotation.x = -0.32;
    arm.add(blade1);

    const blade2 = createInkBox(0.2, 0.04, 0.72, '#5c9142', { threshold: 25 });
    blade2.position.set(0, 0.04, 1.12);
    blade2.rotation.x = 0.42;
    arm.add(blade2);

    frondGroup.add(arm);
  }

  // Top tuft
  const topTuft = createInkSphere(0.18, 8, 8, '#6ca14d', { silhouette: true, silhouetteScale: 1.1 });
  topTuft.position.y = 0.14;
  frondGroup.add(topTuft);

  g.add(frondGroup);
  return g;
}

/**
 * Small potted shopfront plant (like the doorway bushes in final_step_21.png).
 */
export function createPottedPlant(variant = 0) {
  const g = new THREE.Group();
  const pot = createInkCylinder(0.18, 0.14, 0.24, 8, variant % 2 === 0 ? '#b86843' : '#9e7c5a', {
    edges: true,
    threshold: 30,
  });
  pot.position.y = 0.12;
  g.add(pot);

  const bush = createInkSphere(0.22, 10, 8, variant % 2 === 0 ? '#6fa152' : '#7ead5f', {
    silhouette: true,
    silhouetteScale: 1.1,
  });
  bush.position.y = 0.34;
  g.add(bush);
  return g;
}

/**
 * Row of Taipei YouBike 2.0 orange/yellow bicycles outside MRT stations.
 */
export function createYouBikeRack(count = 6) {
  const g = new THREE.Group();
  const n = Math.max(2, Math.min(8, Math.floor(count)));
  const spacing = 0.46;
  const totalW = (n - 1) * spacing + 0.5;

  // Concrete dock rail
  const baseRail = createInkBox(totalW, 0.07, 0.26, '#c7bfb0', { castShadow: false });
  baseRail.position.set(0, 0.035, -0.25);
  g.add(baseRail);

  const bikeBodies = [];

  for (let i = 0; i < n; i++) {
    const x = -((n - 1) * spacing) / 2 + i * spacing;
    const slot = new THREE.Group();
    slot.position.set(x, 0, 0);

    // Dock pillar (always visible — shows as an empty dock when no bike is parked)
    const pillar = createInkBox(0.08, 0.36, 0.08, '#f0f0ec');
    pillar.position.set(0, 0.18, -0.26);
    slot.add(pillar);

    // Bicycle body (toggled dynamically to match real-time available YouBike count!)
    const bikeBody = new THREE.Group();

    // Rear & front tiny dark wheels
    const wheelGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.05, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = createToonMaterial('#2b2d30');

    const rearW = new THREE.Mesh(wheelGeo, wheelMat);
    rearW.position.set(0, 0.14, 0.2);
    addSilhouetteHull(rearW, 1.14);
    bikeBody.add(rearW);

    const frontW = new THREE.Mesh(wheelGeo, wheelMat);
    frontW.position.set(0, 0.14, -0.14);
    addSilhouetteHull(frontW, 1.14);
    bikeBody.add(frontW);

    // Iconic YouBike 2.0 warm yellow-orange body frame & basket
    const frameColor = i % 2 === 0 ? '#f2a81d' : '#ea8c1e';
    const frame = createInkBox(0.08, 0.16, 0.34, frameColor);
    frame.position.set(0, 0.28, 0.03);
    bikeBody.add(frame);

    const seat = createInkBox(0.12, 0.06, 0.14, '#2f3033');
    seat.position.set(0, 0.4, 0.16);
    bikeBody.add(seat);

    const handle = createInkBox(0.22, 0.05, 0.06, '#33363a');
    handle.position.set(0, 0.42, -0.14);
    bikeBody.add(handle);

    const basket = createInkBox(0.16, 0.12, 0.14, '#f5d24c');
    basket.position.set(0, 0.36, -0.2);
    bikeBody.add(basket);

    slot.add(bikeBody);
    bikeBodies.push(bikeBody);
    g.add(slot);
  }

  g.userData.rackSlots = n;
  g.userData.setBikeCount = (available) => {
    const num = Number(available);
    if (!Number.isFinite(num)) return;
    const visibleCount = Math.max(0, Math.min(n, Math.round(num)));
    for (let i = 0; i < bikeBodies.length; i++) {
      bikeBodies[i].visible = i < visibleCount;
    }
  };

  return g;
}

/**
 * Editorial Taipei bus shelter matching the front-curb shelter in final_step_21.png.
 */
export function createBusShelter(label = '公車站') {
  const g = new THREE.Group();

  // Back frosted glass panel + dark frame
  const frame = createInkBox(1.8, 1.08, 0.08, '#465058');
  frame.position.set(0, 0.56, 0.25);
  g.add(frame);

  const glass = createInkBox(1.62, 0.84, 0.1, '#c8d6dc', {
    edges: false,
    matOpts: { transparent: true, opacity: 0.72 },
  });
  glass.position.set(0, 0.58, 0.25);
  g.add(glass);

  // Angled slate canopy roof
  const roof = createInkBox(2.05, 0.09, 0.92, '#5a6872');
  roof.position.set(0, 1.16, 0.0);
  roof.rotation.x = 0.14;
  g.add(roof);

  // Side support posts
  for (const sx of [-0.86, 0.86]) {
    const post = createInkBox(0.07, 1.12, 0.07, '#343a40');
    post.position.set(sx, 0.56, 0.24);
    g.add(post);
  }

  // Yellow Taipei bus stop totem sign
  const signPost = createInkBox(0.28, 0.76, 0.09, '#d8a62a');
  signPost.position.set(1.16, 0.38, 0.04);
  g.add(signPost);

  const signTex = createSignTexture({
    text: label,
    bgColor: '#f2c138',
    textColor: '#1a1a1a',
    borderColor: '#1a1a1a',
    width: 192,
    height: 96,
  });
  if (signTex) {
    const signCap = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.16),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signCap.position.set(1.16, 0.84, 0.1);
    g.add(signCap);
  }

  return g;
}

/**
 * Wooden sidewalk bench.
 */
export function createBench() {
  const g = new THREE.Group();
  const seat = createInkBox(1.15, 0.07, 0.38, '#b57b4a');
  seat.position.y = 0.3;
  g.add(seat);

  const back = createInkBox(1.15, 0.28, 0.06, '#a86e3e');
  back.position.set(0, 0.48, 0.16);
  back.rotation.x = -0.15;
  g.add(back);

  for (const sx of [-0.46, 0.46]) {
    const leg = createInkBox(0.08, 0.3, 0.34, '#36383b');
    leg.position.set(sx, 0.15, 0);
    g.add(leg);
  }
  return g;
}

/**
 * Editorial L-shaped streetlamp with warm circular ground pool for nighttime glow.
 */
export function createStreetLamp(facingSign = 1) {
  const g = new THREE.Group();

  // Base plinth
  const plinth = createInkCylinder(0.09, 0.12, 0.18, 8, '#3f4348');
  plinth.position.y = 0.09;
  g.add(plinth);

  // Pole
  const pole = createInkCylinder(0.045, 0.055, 1.95, 8, '#44484d');
  pole.position.y = 1.06;
  g.add(pole);

  // Horizontal arm extending toward road
  const armDir = facingSign >= 0 ? 1 : -1;
  const arm = createInkBox(0.08, 0.07, 0.62, '#44484d');
  arm.position.set(0, 2.0, armDir * 0.28);
  g.add(arm);

  // Lamp housing
  const head = createInkBox(0.18, 0.07, 0.26, '#34383d');
  head.position.set(0, 1.98, armDir * 0.56);
  g.add(head);

  // Emissive bulb
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xf7eed7 });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.18), bulbMat);
  bulb.position.set(0, 1.94, armDir * 0.56);
  g.add(bulb);

  // Soft warm circular light pool on road/sidewalk (visible at dusk/night)
  const poolTex = getGlowPoolTex();
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    color: 0xffd27d,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 3.5), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.02, armDir * 0.85);
  pool.raycast = () => {};
  g.add(pool);

  // Soft halo around bulb at night
  const haloMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    color: 0xffe09c,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), haloMat);
  halo.position.set(0, 1.9, armDir * 0.56);
  halo.rotation.set(-0.4, Math.PI / 4, 0);
  halo.raycast = () => {};
  g.add(halo);

  function setNight(factor) {
    const f = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 0));
    const glow = Math.pow(f, 0.85);
    poolMat.opacity = glow * 0.62;
    haloMat.opacity = glow * 0.55;
    bulbMat.color.setHex(f > 0.25 ? 0xffe39b : 0xf4eee0);
  }

  return { group: g, setNight };
}

/**
 * Cute cel-shaded capsule pedestrian with inverted-hull ink outline (matches reference screenshot!).
 */
const COAT_PALETTE = [
  '#d8a43b', // mustard coat
  '#5d8aa8', // denim blue
  '#599684', // sage teal
  '#c96b54', // warm terracotta
  '#7e6d9a', // muted plum
  '#d98b5f', // autumn peach
  '#4e6e58', // forest green
  '#b5535c', // berry red
];

const UMBRELLA_PALETTE = [
  '#c85442', // warm vermilion
  '#d9a638', // mustard ochre
  '#6d946e', // muted sage
  '#3d5573', // editorial navy
  '#ede5d2', // warm cream
  '#c27a82', // dusty rose
  '#527a82', // slate teal
  '#b36d4b', // terracotta
];

export function createPedestrian(seed = 0) {
  const g = new THREE.Group();
  const coatColor = COAT_PALETTE[Math.abs(seed) % COAT_PALETTE.length];
  const pantColor = seed % 2 === 0 ? '#3b4252' : '#4a4640';

  // Legs container for gentle walking bob
  const leftLeg = createInkBox(0.08, 0.22, 0.08, pantColor, { edges: false });
  leftLeg.position.set(-0.06, 0.11, 0);
  addSilhouetteHull(leftLeg, 1.2);
  g.add(leftLeg);

  const rightLeg = createInkBox(0.08, 0.22, 0.08, pantColor, { edges: false });
  rightLeg.position.set(0.06, 0.11, 0);
  addSilhouetteHull(rightLeg, 1.2);
  g.add(rightLeg);

  // Coat torso (tapered capsule-like cylinder)
  const torso = createInkCylinder(0.11, 0.15, 0.38, 10, coatColor, {
    silhouette: true,
    silhouetteScale: 1.14,
  });
  torso.position.y = 0.39;
  g.add(torso);

  // Head
  const head = createInkSphere(0.115, 10, 8, '#f5dec2', {
    silhouette: true,
    silhouetteScale: 1.16,
  });
  head.position.y = 0.67;
  g.add(head);

  // Hair cap
  const hairColors = ['#242220', '#3d2e24', '#1d1d22'];
  const hair = createInkSphere(0.12, 10, 6, hairColors[Math.abs(seed) % hairColors.length], {
    silhouette: false,
  });
  hair.scale.set(1.02, 0.72, 1.02);
  hair.position.set(0, 0.72, -0.01);
  g.add(hair);

  // Rainy-day editorial umbrella (initially hidden, shown automatically on rainy weather)
  const umbrella = new THREE.Group();
  umbrella.position.set(0.04, 0.56, 0.05);
  umbrella.rotation.x = 0.12;
  umbrella.visible = false;

  const handle = createInkCylinder(0.014, 0.014, 0.44, 6, '#2b2d30', { edges: false });
  handle.position.y = 0.22;
  umbrella.add(handle);

  const umbrellaColor = UMBRELLA_PALETTE[Math.abs(seed * 3 + 1) % UMBRELLA_PALETTE.length];
  const canopyGeo = new THREE.SphereGeometry(0.32, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.54);
  const canopyMat = createToonMaterial(umbrellaColor, { side: THREE.DoubleSide });
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.y = 0.28;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  addInkEdges(canopy, 22, INK_LINE_MAT);
  umbrella.add(canopy);

  const finial = createInkCylinder(0.011, 0.018, 0.06, 6, '#2b2d30', { edges: false });
  finial.position.y = 0.61;
  umbrella.add(finial);

  g.add(umbrella);

  return { group: g, leftLeg, rightLeg, umbrella };
}

/**
 * Stylized miniature Taipei vehicle (compact car / yellow taxi / scooter).
 */
export function createVehicle(kind = 'car', color = '#f2be22') {
  const g = new THREE.Group();
  const headMats = [];
  const tailMats = [];

  if (kind === 'scooter') {
    // Classic Taipei scooter (機車)
    const body = createInkBox(0.76, 0.26, 0.34, color);
    body.position.set(0, 0.24, 0);
    g.add(body);

    const frontShield = createInkBox(0.14, 0.42, 0.34, color);
    frontShield.position.set(0.32, 0.38, 0);
    g.add(frontShield);

    const seat = createInkBox(0.36, 0.1, 0.28, '#2d2f33');
    seat.position.set(-0.1, 0.4, 0);
    g.add(seat);

    // Rider with helmet
    const riderBody = createInkCylinder(0.1, 0.13, 0.34, 8, '#4a6b82', { silhouette: true, silhouetteScale: 1.14 });
    riderBody.position.set(-0.04, 0.6, 0);
    g.add(riderBody);

    const helmet = createInkSphere(0.12, 10, 8, '#f4efe2', { silhouette: true, silhouetteScale: 1.14 });
    helmet.position.set(-0.02, 0.84, 0);
    g.add(helmet);

    const hMat = new THREE.MeshBasicMaterial({ color: 0xfff2c2 });
    headMats.push(hMat);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.12), hMat);
    hl.position.set(0.4, 0.48, 0);
    g.add(hl);
  } else {
    // Compact car or Taipei Taxi (小黃)
    const chassis = createInkBox(1.65, 0.4, 0.88, color);
    chassis.position.set(0, 0.3, 0);
    g.add(chassis);

    const cabin = createInkBox(0.95, 0.34, 0.78, color);
    cabin.position.set(-0.06, 0.65, 0);
    g.add(cabin);

    // Tinted windows
    const glass = createInkBox(0.86, 0.24, 0.81, '#5d7385', { edges: false });
    glass.position.set(-0.06, 0.65, 0);
    g.add(glass);

    // Taxi roof lamp if yellow taxi
    if (kind === 'taxi') {
      const sign = createInkBox(0.24, 0.12, 0.34, '#fff8de');
      sign.position.set(-0.04, 0.88, 0);
      g.add(sign);
    }

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.12, 10);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = createToonMaterial('#2b2d30');
    for (const wx of [-0.5, 0.5]) {
      for (const wz of [-0.42, 0.42]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.15, wz);
        addSilhouetteHull(w, 1.12);
        g.add(w);
      }
    }

    // Headlights (+X front) & Taillights (-X back)
    const hMat = new THREE.MeshBasicMaterial({ color: 0xfff0b8 });
    const tMat = new THREE.MeshBasicMaterial({ color: 0xd9453a });
    headMats.push(hMat);
    tailMats.push(tMat);

    for (const lz of [-0.28, 0.28]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.14), hMat);
      hl.position.set(0.84, 0.32, lz);
      g.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.14), tMat);
      tl.position.set(-0.84, 0.32, lz);
      g.add(tl);
    }
  }

  function setNight(factor) {
    const f = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 0));
    for (const m of headMats) {
      m.color.setHex(f > 0.25 ? 0xfff5c0 : 0xe9e4d5);
    }
    for (const m of tailMats) {
      m.color.setHex(f > 0.25 ? 0xff4c3d : 0xb3473e);
    }
  }

  return { group: g, setNight };
}

/**
 * Stylized 3-car Taipei MRT Green Line (松山新店線 #008659) train running on elevated viaduct!
 */
export function createMrtTrain() {
  const g = new THREE.Group();
  const winMats = [];
  const headMats = [];

  const carLen = 3.2;
  const carGap = 0.22;
  const carCount = 3;

  for (let i = 0; i < carCount; i++) {
    const cx = (i - 1) * (carLen + carGap);
    const car = new THREE.Group();
    car.position.x = cx;

    // Main silver-white train shell
    const body = createInkBox(carLen, 1.02, 0.96, '#eef0ec');
    body.position.y = 0.56;
    car.add(body);

    // Iconic Taipei MRT Green Line (#008659) side & lower stripe
    const greenStripe = createInkBox(carLen + 0.02, 0.2, 0.99, '#008659', { edges: false });
    greenStripe.position.y = 0.36;
    car.add(greenStripe);

    // Roof HVAC unit
    const hvac = createInkBox(1.4, 0.14, 0.6, '#d4d8d2');
    hvac.position.y = 1.14;
    car.add(hvac);

    // Passenger windows (glow warm cream at night!)
    const winMat = createToonMaterial('#5c6f7e', {
      emissive: new THREE.Color('#ffda91'),
      emissiveIntensity: 0.05,
    });
    winMats.push(winMat);

    for (let w = -1; w <= 1; w++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.34, 1.0), winMat);
      win.position.set(w * 0.92, 0.72, 0);
      addInkEdges(win, 25, SOFT_INK_LINE_MAT);
      car.add(win);
    }

    // End cab windshield & headlights on first/last cars
    if (i === 0 || i === carCount - 1) {
      const dir = i === carCount - 1 ? 1 : -1;
      const cab = createInkBox(0.06, 0.42, 0.76, '#2b3945', { edges: false });
      cab.position.set(dir * (carLen / 2 + 0.01), 0.72, 0);
      car.add(cab);

      const hMat = new THREE.MeshBasicMaterial({ color: 0xfff0b8 });
      headMats.push(hMat);
      for (const lz of [-0.28, 0.28]) {
        const light = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.12), hMat);
        light.position.set(dir * (carLen / 2 + 0.02), 0.36, lz);
        car.add(light);
      }
    }

    // Flexible coupler between cars
    if (i < carCount - 1) {
      const coupler = createInkBox(carGap + 0.06, 0.82, 0.76, '#4c5156', { edges: false });
      coupler.position.set(carLen / 2 + carGap / 2, 0.54, 0);
      car.add(coupler);
    }

    g.add(car);
  }

  function setNight(factor) {
    const f = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 0));
    for (const mat of winMats) {
      mat.emissiveIntensity = 0.05 + f * 0.92;
      mat.color.setHex(f > 0.4 ? 0xf2d79c : 0x5c6f7e);
    }
    for (const mat of headMats) {
      mat.color.setHex(f > 0.25 ? 0xfff7c7 : 0xded9ca);
    }
  }

  return { group: g, setNight };
}
