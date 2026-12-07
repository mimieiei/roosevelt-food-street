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
} from '../core/toon.js';
import { createStreetTree, createRoyalPalm, createYouBikeRack } from './parts.js?v=2026.12.07-5';

const MRT_GREEN = '#008659';
const MRT_ORANGE = '#f0a61a';

/**
 * Helper to tag all non-edge meshes in a landmark with zone metadata for click raycasting.
 */
function tagLandmarkMeshes(group, zone) {
  group.userData = {
    kind: 'zone',
    zoneId: zone.id,
    zone,
  };
  group.traverse((obj) => {
    if (obj.isMesh && !obj.userData._isInkEdge) {
      obj.userData.kind = 'zone';
      obj.userData.zoneId = zone.id;
      obj.userData.zone = zone;
    }
  });
}

/**
 * Create a Phase 1 Taipei MRT Green Line elevated station modeled closely on
 * nh-food.goquite.online's architectural MRT station (西湖站), adapted with
 * Taipei MRT Green Line (#008659) identity and distinct architectural touches per station.
 */
function buildMrtStation(zone, variant) {
  const g = new THREE.Group();
  const W = 10.6;
  const winMats = [];
  const signMats = [];
  const lampMats = [];

  // Station plaza concrete deck pad
  const plaza = createInkBox(W + 0.4, 0.14, 7.6, '#e7dfd0', { castShadow: false });
  plaza.position.set(0, 0.07, -3.5);
  g.add(plaza);

  // Support piers holding elevated concourse & viaduct
  const pierXs = [-3.9, -1.2, 1.5, 4.1];
  for (const px of pierXs) {
    for (const pz of [-5.8, -3.4]) {
      const pier = createInkBox(0.54, 2.55, 0.54, '#cdc5b6');
      pier.position.set(px, 1.32, pz);
      g.add(pier);
    }
  }

  // Concourse deck platform (elevated at y = 2.6)
  const deck = createInkBox(W - 0.4, 0.42, 4.4, '#ede6d8');
  deck.position.set(0, 2.72, -4.6);
  g.add(deck);

  // Subtle turquoise-tinted underside soffit accent strip matching reference screenshot
  const soffit = createInkBox(W - 0.6, 0.16, 4.1, '#c3d3cf', { edges: false });
  soffit.position.set(0, 2.45, -4.5);
  g.add(soffit);

  // Main upper station hall volume
  const hallH = variant === 'gongguan' ? 2.1 : 1.9;
  const hall = createInkBox(W - 0.9, hallH, 3.6, '#f4efe3');
  hall.position.set(0, 2.93 + hallH / 2, -4.65);
  g.add(hall);

  // Glazed concourse windows (glow warmly at night!)
  const winMat = createToonMaterial('#6c7f8c', {
    emissive: new THREE.Color('#ffda8f'),
    emissiveIntensity: 0.05,
  });
  winMats.push(winMat);

  const winCount = 5;
  for (let i = 0; i < winCount; i++) {
    const wx = -3.4 + i * 1.15;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.12), winMat);
    win.position.set(wx, 3.92, -2.84);
    addInkEdges(win, 25, INK_LINE_MAT);
    g.add(win);
  }

  // Back side windows (visible slightly from elevated angle)
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 2.4), winMat);
  sideWin.position.set((W - 0.9) / 2 + 0.01, 3.92, -4.65);
  addInkEdges(sideWin, 25, INK_LINE_MAT);
  g.add(sideWin);

  // Taipei MRT Green Line (#008659) signature horizontal fascia band!
  const greenBand = createInkBox(W - 0.8, 0.24, 3.7, MRT_GREEN, { edges: true, threshold: 30 });
  greenBand.position.set(0, 2.93 + hallH - 0.26, -4.65);
  g.add(greenBand);

  // Distinct station architectural flavor!
  if (variant === 'guting') {
    // 古亭站 (G09 / O05 Interchange): secondary Orange Line thin accent stripe!
    const orangeBand = createInkBox(W - 0.8, 0.1, 3.72, MRT_ORANGE, { edges: false });
    orangeBand.position.set(0, 2.93 + hallH - 0.44, -4.65);
    g.add(orangeBand);
  } else if (variant === 'taipower') {
    // 台電大樓站 (G08): modernist warm terracotta brick accent plinths!
    for (const px of [-3.9, 4.1]) {
      const brickWrap = createInkBox(0.68, 1.1, 0.68, '#b96548');
      brickWrap.position.set(px, 0.62, -3.4);
      g.add(brickWrap);
    }
  } else if (variant === 'gongguan') {
    // 公館站 (G07): welcoming vaulted green entrance arch trim on plaza level!
    const archBar = createInkBox(3.4, 0.22, 0.32, MRT_GREEN);
    archBar.position.set(0.6, 2.28, -2.55);
    g.add(archBar);
    for (const ax of [-1.0, 2.2]) {
      const col = createInkBox(0.24, 2.25, 0.26, '#e7dfd0');
      col.position.set(ax, 1.15, -2.55);
      g.add(col);
    }
  }

  // Iconic cantilevered corrugated station roof (cream decking + crisp parallel rib lines!)
  const roofW = W + 1.1;
  const roofD = 5.4;
  const roofY = 2.93 + hallH + 0.34;

  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, roofY, -4.65);

  if (variant === 'gongguan') {
    // Slightly pitched double-slope civic canopy
    const leftSlope = createInkBox(roofW, 0.18, roofD * 0.54, '#f3ecdc');
    leftSlope.position.set(0, 0.12, -roofD * 0.24);
    leftSlope.rotation.x = -0.14;
    roofGroup.add(leftSlope);

    const rightSlope = createInkBox(roofW, 0.18, roofD * 0.54, '#f3ecdc');
    rightSlope.position.set(0, 0.12, roofD * 0.24);
    rightSlope.rotation.x = 0.14;
    roofGroup.add(rightSlope);

    const ridgeCap = createInkBox(roofW + 0.08, 0.14, 0.28, MRT_GREEN);
    ridgeCap.position.set(0, 0.34, 0);
    roofGroup.add(ridgeCap);
  } else {
    // Signature gently sloped monolithic cantilevered roof matching reference 西湖站!
    const mainRoof = createInkBox(roofW, 0.22, roofD, '#f2ebdc');
    mainRoof.rotation.x = 0.09;
    roofGroup.add(mainRoof);

    // Parallel roof panel rib lines (iconic architectural drawing detail!)
    const ribVerts = [];
    const ribStep = 0.72;
    for (let rx = -roofW / 2 + ribStep; rx < roofW / 2 - 0.1; rx += ribStep) {
      ribVerts.push(rx, 0.125, -roofD / 2 + 0.08, rx, 0.125, roofD / 2 - 0.08);
    }
    const ribGeo = new THREE.BufferGeometry();
    ribGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribVerts, 3));
    const ribs = new THREE.LineSegments(ribGeo, SOFT_INK_LINE_MAT);
    ribs.rotation.x = 0.09;
    ribs.raycast = () => {};
    roofGroup.add(ribs);

    if (variant === 'taipower') {
      // Stepped skylight clerestory monitor on Taipower Bldg station roof
      const skylight = createInkBox(roofW * 0.52, 0.38, 1.5, '#eae2d0');
      skylight.position.set(0, 0.28, -0.2);
      roofGroup.add(skylight);
    }
  }
  g.add(roofGroup);

  // High-DPI 1:1 aspect Station Signboard on front concourse facade (matches [捷運 西湖站] in reference!)
  const stationCode = zone.code || 'G08';
  const mrtSignW = 3.85;
  const mrtSignH = 1.05;
  const mrtTexH = 192;
  const signTex = createSignTexture({
    text: zone.name || '捷運站',
    subtext: `${(zone.enName || 'MRT STATION').toUpperCase()} · ${stationCode}`,
    badgeText: '捷運',
    badgeBg: MRT_GREEN,
    badgeColor: '#ffffff',
    bgColor: '#fbf8f1',
    textColor: '#1a1a1a',
    borderColor: '#1a1a1a',
    accentColor: MRT_GREEN,
    width: Math.round(mrtTexH * (mrtSignW / mrtSignH)),
    height: mrtTexH,
    align: 'left',
  });
  const signMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: signTex || null,
    gradientMap: winMat.gradientMap,
    emissive: new THREE.Color('#fff1cc'),
    emissiveMap: signTex || null,
    emissiveIntensity: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  signMats.push(signMat);

  const stationFrameMat = createToonMaterial('#fbf8f1');
  const stationSign = new THREE.Mesh(
    new THREE.BoxGeometry(mrtSignW, mrtSignH, 0.12),
    [stationFrameMat, stationFrameMat, stationFrameMat, stationFrameMat, signMat, stationFrameMat]
  );
  stationSign.position.set(2.2, 3.82, -2.76);
  addInkEdges(stationSign, 20, INK_LINE_MAT);
  g.add(stationSign);

  // Grounded covered escalator / stair access bridge descending cleanly from concourse deck (y=2.66) to plaza (y=0.14)
  const stairZ = -2.18;
  const stairXBot = -5.02;
  const stairYBot = 0.24;
  const stairXTop = -1.68;
  const stairYTop = 2.66;
  const stairDx = stairXTop - stairXBot;
  const stairDy = stairYTop - stairYBot;
  const stairLen = Math.hypot(stairDx, stairDy);
  const stairAngle = Math.atan2(stairDy, stairDx);

  // Concrete bottom entry landing pad resting firmly on plaza (y=0.14)
  const bottomLanding = createInkBox(0.82, 0.2, 1.38, '#d9d2c4');
  bottomLanding.position.set(stairXBot - 0.18, 0.22, stairZ);
  g.add(bottomLanding);

  // Upper landing deck connector joining stairs seamlessly to elevated concourse
  const upperLanding = createInkBox(0.86, 0.36, 1.44, '#e6dfd1');
  upperLanding.position.set(stairXTop + 0.15, 2.68, stairZ - 0.16);
  g.add(upperLanding);

  // Mid-span structural concrete support column grounded on plaza
  const midStairPier = createInkBox(0.38, 1.24, 0.88, '#cdc5b6');
  midStairPier.position.set(-3.12, 0.72, stairZ);
  g.add(midStairPier);

  const stairGroup = new THREE.Group();
  stairGroup.position.set((stairXBot + stairXTop) / 2, (stairYBot + stairYTop) / 2, stairZ);
  stairGroup.rotation.z = stairAngle;

  const stairBody = createInkBox(stairLen, 0.32, 1.22, '#d9d2c4');
  stairGroup.add(stairBody);

  const stairRailF = createInkBox(stairLen, 0.42, 0.1, '#a9b5ba');
  stairRailF.position.set(0, 0.34, 0.56);
  stairGroup.add(stairRailF);

  const stairRailB = createInkBox(stairLen, 0.42, 0.1, '#a9b5ba');
  stairRailB.position.set(0, 0.34, -0.56);
  stairGroup.add(stairRailB);

  // Slim structural steel canopy posts connecting both rails cleanly up into stairCanopy
  const postXs = [-stairLen * 0.43, -stairLen * 0.14, stairLen * 0.14, stairLen * 0.43];
  for (const px of postXs) {
    for (const pz of [-0.56, 0.56]) {
      const post = createInkBox(0.065, 0.68, 0.065, '#3b4248');
      post.position.set(px, 0.72, pz);
      stairGroup.add(post);
    }
  }

  const stairCanopy = createInkBox(stairLen - 0.08, 0.08, 1.4, '#5a6e6a');
  stairCanopy.position.set(0, 1.06, 0);
  stairGroup.add(stairCanopy);
  g.add(stairGroup);

  // Ground-level station ticket/exit booth glass glow under concourse
  const boothWin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.15, 0.95), winMat);
  boothWin.position.set(2.4, 0.68, -4.6);
  addInkEdges(boothWin, 22, INK_LINE_MAT);
  g.add(boothWin);

  // Plaza glowing light strips under concourse ceiling for atmospheric night glow
  for (const lx of [-2.4, 0.4, 3.0]) {
    const lm = new THREE.MeshBasicMaterial({ color: 0xf7f0db });
    lampMats.push(lm);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.18), lm);
    bulb.position.set(lx, 2.36, -3.5);
    g.add(bulb);
  }

  // Iconic Taipei YouBike 2.0 rack neatly parked on the station front plaza!
  const bikes = createYouBikeRack(6);
  bikes.position.set(0.85, 0.14, -1.05);
  g.add(bikes);

  // Flanking plaza tree
  const tree = createStreetTree(variant === 'guting' ? 2 : 0);
  tree.position.set(4.55, 0.14, -1.1);
  g.add(tree);

  // Subtle selection highlight pad
  const selMat = new THREE.MeshBasicMaterial({
    color: 0x008659,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const selPad = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.08, 7.8), selMat);
  selPad.position.set(0, 0.05, -3.5);
  selPad.raycast = () => {};
  g.add(selPad);

  // Campus YouBike 2.0 rack outside NTNU plaza
  const bikes = createYouBikeRack(5);
  bikes.position.set(-3.4, 0.14, -0.85);
  g.add(bikes);

  tagLandmarkMeshes(g, zone);

  function setNight(factor) {
    const f = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 0));
    for (const m of winMats) {
      m.emissiveIntensity = 0.05 + f * 0.88;
      m.color.setHex(f > 0.45 ? 0xf0d69c : 0x6c7f8c);
    }
    for (const m of signMats) {
      m.emissiveIntensity = 0.08 + f * 0.72;
    }
    for (const m of lampMats) {
      m.color.setHex(f > 0.25 ? 0xffe49c : 0xf5efe0);
    }
  }

  function setSelected(active) {
    selMat.opacity = active ? 0.45 : 0;
  }

  function setYouBikeCount(available) {
    bikes.userData?.setBikeCount?.(available);
  }

  return {
    group: g,
    width: W,
    anchorLocal: new THREE.Vector3(-0.6, 4.15, -3.1),
    setNight,
    setSelected,
    setYouBikeCount,
  };
}

/**
 * Phase 2 Landmark: 國立臺灣師範大學 (NTNU) — Historic Red-Brick Arched Campus Gate & Heritage Hall!
 */
function buildNtnuCampus(zone) {
  const g = new THREE.Group();
  const W = 11.4;
  const winMats = [];
  const signMats = [];
  const globeMats = [];

  const BRICK_RED = '#a8463b';
  const BRICK_DARK = '#8e382f';
  const STONE_CREAM = '#efe7d6';
  const SLATE_ROOF = '#4f5a65';

  // Campus courtyard stone terrace & green lawn pockets
  const terrace = createInkBox(W + 0.4, 0.14, 8.2, '#e4dccb', { castShadow: false });
  terrace.position.set(0, 0.07, -3.8);
  g.add(terrace);

  for (const lx of [-3.6, 3.6]) {
    const lawn = createInkBox(3.4, 0.06, 3.8, '#87ab66', { edges: false, castShadow: false });
    lawn.position.set(lx, 0.15, -4.4);
    g.add(lawn);
  }

  // Central stone walkway leading from gate to historic administration building
  const walk = createInkBox(2.6, 0.07, 5.2, '#d5c9b4', { castShadow: false });
  walk.position.set(0, 0.15, -3.6);
  g.add(walk);

  // === HISTORIC RED-BRICK ADMINISTRATION FACADE (NTNU Heritage Building) ===
  const hallW = 8.4;
  const hallH = 3.2;
  const hallD = 2.6;
  const hallZ = -6.2;

  const mainHall = createInkBox(hallW, hallH, hallD, BRICK_RED);
  mainHall.position.set(0, 0.14 + hallH / 2, hallZ);
  g.add(mainHall);

  // Limestone base plinth & cornice belt courses
  const hallPlinth = createInkBox(hallW + 0.16, 0.42, hallD + 0.14, STONE_CREAM);
  hallPlinth.position.set(0, 0.35, hallZ);
  g.add(hallPlinth);

  const beltCourse = createInkBox(hallW + 0.18, 0.18, hallD + 0.16, STONE_CREAM);
  beltCourse.position.set(0, 0.14 + hallH * 0.54, hallZ);
  g.add(beltCourse);

  const cornice = createInkBox(hallW + 0.24, 0.22, hallD + 0.24, STONE_CREAM);
  cornice.position.set(0, 0.14 + hallH, hallZ);
  g.add(cornice);

  // Projecting central gothic-revival entrance portico with triple cream arches!
  const portico = createInkBox(3.1, hallH + 0.55, 0.72, BRICK_RED);
  portico.position.set(0, 0.14 + (hallH + 0.55) / 2, hallZ + hallD / 2 + 0.25);
  g.add(portico);

  // Pitched slate roof on main hall (two clean slopes)
  const roofH = 1.15;
  const slopeF = createInkBox(hallW + 0.45, 0.16, 1.85, SLATE_ROOF);
  slopeF.position.set(0, 0.14 + hallH + 0.56, hallZ + 0.74);
  slopeF.rotation.x = 0.52;
  g.add(slopeF);

  const slopeB = createInkBox(hallW + 0.45, 0.16, 1.85, SLATE_ROOF);
  slopeB.position.set(0, 0.14 + hallH + 0.56, hallZ - 0.74);
  slopeB.rotation.x = -0.52;
  g.add(slopeB);

  const ridge = createInkBox(hallW + 0.5, 0.16, 0.22, STONE_CREAM);
  ridge.position.set(0, 0.14 + hallH + roofH - 0.08, hallZ);
  g.add(ridge);

  // Central heritage triangular gable & round clockface!
  const gableTop = createInkBox(2.2, 0.95, 0.85, BRICK_DARK);
  gableTop.position.set(0, 0.14 + hallH + 0.68, hallZ + hallD / 2 + 0.18);
  g.add(gableTop);

  const gableTrim = createInkBox(2.5, 0.16, 0.96, STONE_CREAM);
  gableTrim.position.set(0, 0.14 + hallH + 1.18, hallZ + hallD / 2 + 0.18);
  g.add(gableTrim);

  const clockFace = createInkCylinder(0.32, 0.32, 0.1, 14, '#faf6ec');
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(0, 0.14 + hallH + 0.68, hallZ + hallD / 2 + 0.63);
  g.add(clockFace);

  // Warm illuminated arched/tall windows across 2 stories
  const winMat = createToonMaterial('#556878', {
    emissive: new THREE.Color('#ffd582'),
    emissiveIntensity: 0.06,
  });
  winMats.push(winMat);

  const winXs = [-3.2, -2.15, 2.15, 3.2];
  for (const wx of winXs) {
    for (const wy of [1.15, 2.42]) {
      const frame = createInkBox(0.68, 0.88, 0.12, STONE_CREAM);
      frame.position.set(wx, wy, hallZ + hallD / 2 + 0.02);
      g.add(frame);

      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.15), winMat);
      pane.position.set(wx, wy, hallZ + hallD / 2 + 0.04);
      addInkEdges(pane, 25, SOFT_INK_LINE_MAT);
      g.add(pane);
    }
  }

  // Triple portico entrance arches (center tall + twin side arches)
  for (const ax of [-0.92, 0, 0.92]) {
    const isCenter = ax === 0;
    const archW = isCenter ? 0.84 : 0.56;
    const archH = isCenter ? 1.55 : 1.2;
    const portal = new THREE.Mesh(new THREE.BoxGeometry(archW, archH, 0.16), winMat);
    portal.position.set(ax, 0.14 + archH / 2 + 0.06, hallZ + hallD / 2 + 0.6);
    addInkEdges(portal, 25, INK_LINE_MAT);
    g.add(portal);

    const archKey = createInkBox(archW + 0.16, 0.14, 0.18, STONE_CREAM);
    archKey.position.set(ax, 0.14 + archH + 0.12, hallZ + hallD / 2 + 0.61);
    g.add(archKey);
  }

  // === FRONT CAMPUS GATE & RED-BRICK PERIMETER WALL ===
  const gateZ = -1.75;
  // Twin grand red-brick & stone gate piers
  for (const gx of [-1.7, 1.7]) {
    const pier = createInkBox(0.68, 2.25, 0.68, BRICK_RED);
    pier.position.set(gx, 0.14 + 1.12, gateZ);
    g.add(pier);

    const cap = createInkBox(0.84, 0.22, 0.84, STONE_CREAM);
    cap.position.set(gx, 0.14 + 2.34, gateZ);
    g.add(cap);

    // Glowing heritage campus globe lamp atop each gate pillar!
    const gMat = new THREE.MeshBasicMaterial({ color: 0xfff3d1 });
    globeMats.push(gMat);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), gMat);
    globe.position.set(gx, 0.14 + 2.62, gateZ);
    g.add(globe);
  }

  // Low red-brick flanking campus walls + dark wrought-iron railings
  for (const side of [-1, 1]) {
    const lowWall = createInkBox(3.4, 0.72, 0.34, BRICK_RED);
    lowWall.position.set(side * 3.72, 0.14 + 0.36, gateZ);
    g.add(lowWall);

    const wallCap = createInkBox(3.48, 0.1, 0.42, STONE_CREAM);
    wallCap.position.set(side * 3.72, 0.14 + 0.77, gateZ);
    g.add(wallCap);

    // Top iron rail + vertical fence pickets
    const topRail = createInkBox(3.32, 0.06, 0.06, '#2b3036');
    topRail.position.set(side * 3.72, 0.14 + 1.38, gateZ);
    g.add(topRail);

    for (let f = -1.35; f <= 1.35; f += 0.45) {
      const bar = createInkBox(0.05, 0.6, 0.05, '#2b3036', { edges: false });
      bar.position.set(side * 3.72 + f, 0.14 + 1.08, gateZ);
      g.add(bar);
    }
  }

  // High-DPI 1:1 aspect NTNU Campus Plaque on right brick wall / gate!
  const ntnuSignW = 3.2;
  const ntnuSignH = 0.86;
  const ntnuTexH = 192;
  const plaqueTex = createSignTexture({
    text: '國立臺灣師範大學',
    subtext: 'NTNU · 師大校本部',
    badgeText: '師大',
    badgeBg: '#a83232',
    badgeColor: '#ffffff',
    bgColor: '#faf5e8',
    textColor: '#1a1a1a',
    borderColor: '#1a1a1a',
    accentColor: '#a83232',
    width: Math.round(ntnuTexH * (ntnuSignW / ntnuSignH)),
    height: ntnuTexH,
    align: 'left',
  });
  const signMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: plaqueTex || null,
    gradientMap: winMat.gradientMap,
    emissive: new THREE.Color('#ffefc7'),
    emissiveMap: plaqueTex || null,
    emissiveIntensity: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  signMats.push(signMat);

  const ntnuFrameMat = createToonMaterial('#faf5e8');
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.86, 0.14),
    [ntnuFrameMat, ntnuFrameMat, ntnuFrameMat, ntnuFrameMat, signMat, ntnuFrameMat]
  );
  plaque.position.set(3.7, 0.96, gateZ + 0.24);
  addInkEdges(plaque, 20, INK_LINE_MAT);
  g.add(plaque);

  // Lush leafy campus trees inside the courtyard!
  const treeCoords = [
    [-4.3, -3.5, 2],
    [-2.5, -3.9, 1],
    [2.7, -3.8, 2],
    [4.4, -3.3, 0],
  ];
  for (const [tx, tz, v] of treeCoords) {
    const t = createStreetTree(v);
    t.position.set(tx, 0.14, tz);
    g.add(t);
  }

  const selMat = new THREE.MeshBasicMaterial({
    color: 0xa83232,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const selPad = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.08, 8.4), selMat);
  selPad.position.set(0, 0.05, -3.8);
  selPad.raycast = () => {};
  g.add(selPad);

  // Campus YouBike 2.0 rack outside NTNU plaza
  const bikes = createYouBikeRack(5);
  bikes.position.set(-3.4, 0.14, -0.85);
  g.add(bikes);

  tagLandmarkMeshes(g, zone);

  function setNight(factor) {
    const f = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 0));
    for (const m of winMats) {
      m.emissiveIntensity = 0.06 + f * 0.92;
      m.color.setHex(f > 0.45 ? 0xf2d79a : 0x556878);
    }
    for (const m of signMats) {
      m.emissiveIntensity = 0.08 + f * 0.72;
    }
    for (const m of globeMats) {
      m.color.setHex(f > 0.2 ? 0xffe494 : 0xf9f3e2);
    }
  }

  function setSelected(active) {
    selMat.opacity = active ? 0.45 : 0;
  }

  function setYouBikeCount(available) {
    bikes.userData?.setBikeCount?.(available);
  }

  return {
    group: g,
    width: W,
    anchorLocal: new THREE.Vector3(0, 3.85, -3.8),
    setNight,
    setSelected,
    setYouBikeCount,
  };
}

/**
 * Phase 2 Landmark: 國立臺灣大學 (NTU) — Iconic 1931 Main Gate Archway,
 * Miniature Royal Palm Boulevard (椰林大道), and Fu Bell Pavilion (傅鐘)!
 */
function buildNtuCampus(zone) {
  const g = new THREE.Group();
  const W = 12.2;
  const winMats = [];
  const signMats = [];
  const lampMats = [];

  const OCHRE_BRICK = '#c89f6d';
  const OCHRE_DARK = '#b08655';
  const STONE_LIGHT = '#efe7d6';
  const NTU_BLUE = '#2b5b84';

  // Campus ground plaza & lush grass lawns
  const plaza = createInkBox(W + 0.4, 0.14, 8.6, '#e7dfd0', { castShadow: false });
  plaza.position.set(0, 0.07, -4.0);
  g.add(plaza);

  // Green lawns flanking Royal Palm Boulevard
  const leftLawn = createInkBox(3.7, 0.06, 5.2, '#7ea65d', { edges: false, castShadow: false });
  leftLawn.position.set(-4.1, 0.15, -5.5);
  g.add(leftLawn);

  const rightLawn = createInkBox(3.7, 0.06, 5.2, '#7ea65d', { edges: false, castShadow: false });
  rightLawn.position.set(4.1, 0.15, -5.5);
  g.add(rightLawn);

  // Brick Royal Palm Boulevard (椰林大道) stretching from gate into campus
  const boulevard = createInkBox(3.9, 0.08, 7.6, '#c7a48a', { castShadow: false });
  boulevard.position.set(0, 0.15, -4.2);
  g.add(boulevard);

  // === 1. ICONIC 1931 NTU MAIN GATE (臺大校門口) ===
  const gateZ = -2.25;

  // Symmetrical flanking square guardhouse pavilions (left & right)
  const winMat = createToonMaterial('#53687a', {
    emissive: new THREE.Color('#ffda8c'),
    emissiveIntensity: 0.06,
  });
  winMats.push(winMat);

  for (const side of [-1, 1]) {
    const gx = side * 3.15;
    const guard = createInkBox(1.85, 2.55, 1.8, OCHRE_BRICK);
    guard.position.set(gx, 0.14 + 1.275, gateZ);
    g.add(guard);

    // Cream stone base + stepped heritage parapet roof trim
    const gPlinth = createInkBox(1.96, 0.36, 1.9, STONE_LIGHT);
    gPlinth.position.set(gx, 0.32, gateZ);
    g.add(gPlinth);

    const gCornice = createInkBox(2.04, 0.22, 1.98, STONE_LIGHT);
    gCornice.position.set(gx, 0.14 + 2.58, gateZ);
    g.add(gCornice);

    const gParapet = createInkBox(1.62, 0.28, 1.56, OCHRE_DARK);
    gParapet.position.set(gx, 0.14 + 2.82, gateZ);
    g.add(gParapet);

    // Glowing guardhouse arched window
    const gw = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.85, 0.12), winMat);
    gw.position.set(gx, 1.48, gateZ + 0.9);
    addInkEdges(gw, 25, INK_LINE_MAT);
    g.add(gw);

    // Pedestrian side-arch connecting guardhouse to central main piers
    const sideArchLintel = createInkBox(1.05, 0.65, 0.72, OCHRE_BRICK);
    sideArchLintel.position.set(side * 1.82, 0.14 + 1.95, gateZ);
    g.add(sideArchLintel);

    const sideArchTrim = createInkBox(1.12, 0.16, 0.8, STONE_LIGHT);
    sideArchTrim.position.set(side * 1.82, 0.14 + 2.34, gateZ);
    g.add(sideArchTrim);
  }

  // Twin central main archway piers
  for (const side of [-1, 1]) {
    const pier = createInkBox(0.74, 2.75, 0.94, OCHRE_BRICK);
    pier.position.set(side * 1.15, 0.14 + 1.375, gateZ);
    g.add(pier);

    const pierBase = createInkBox(0.86, 0.38, 1.06, STONE_LIGHT);
    pierBase.position.set(side * 1.15, 0.33, gateZ);
    g.add(pierBase);

    const pierCap = createInkBox(0.88, 0.2, 1.08, STONE_LIGHT);
    pierCap.position.set(side * 1.15, 0.14 + 2.82, gateZ);
    g.add(pierCap);
  }

  // Grand central overhead arch header beam connecting central piers
  const archHeader = createInkBox(2.96, 0.82, 0.92, OCHRE_BRICK);
  archHeader.position.set(0, 0.14 + 2.65, gateZ);
  g.add(archHeader);

  const archCrown = createInkBox(3.16, 0.22, 1.08, STONE_LIGHT);
  archCrown.position.set(0, 0.14 + 3.16, gateZ);
  g.add(archCrown);

  // Subtle curved arch accent trim underneath central opening
  const archSoffit = createInkBox(1.62, 0.16, 0.94, STONE_LIGHT);
  archSoffit.position.set(0, 0.14 + 2.26, gateZ);
  g.add(archSoffit);

  // High-DPI 1:1 aspect "國立臺灣大學" iconic gate plaque!
  const ntuSignW = 2.75;
  const ntuSignH = 0.72;
  const ntuTexH = 192;
  const gateTex = createSignTexture({
    text: '國立臺灣大學',
    subtext: 'NATIONAL TAIWAN UNIVERSITY',
    badgeText: '台大',
    badgeBg: NTU_BLUE,
    badgeColor: '#ffffff',
    bgColor: '#fbf7ed',
    textColor: '#1a1a1a',
    borderColor: '#1a1a1a',
    accentColor: NTU_BLUE,
    width: Math.round(ntuTexH * (ntuSignW / ntuSignH)),
    height: ntuTexH,
    align: 'left',
  });
  const signMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: gateTex || null,
    gradientMap: winMat.gradientMap,
    emissive: new THREE.Color('#fff0c4'),
    emissiveMap: gateTex || null,
    emissiveIntensity: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  signMats.push(signMat);

  const ntuFrameMat = createToonMaterial('#fbf7ed');
  const gatePlaque = new THREE.Mesh(
    new THREE.BoxGeometry(2.75, 0.72, 0.12),
    [ntuFrameMat, ntuFrameMat, ntuFrameMat, ntuFrameMat, signMat, ntuFrameMat]
  );
  gatePlaque.position.set(0, 0.14 + 2.68, gateZ + 0.5);
  addInkEdges(gatePlaque, 20, INK_LINE_MAT);
  g.add(gatePlaque);

  // Gate heritage pillar lamps
  for (const lx of [-3.15, 3.15]) {
    const lm = new THREE.MeshBasicMaterial({ color: 0xfff2cc });
    lampMats.push(lm);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lm);
    globe.position.set(lx, 0.14 + 3.14, gateZ + 0.55);
    g.add(globe);
  }

  // === 2. MINIATURE ROYAL PALM BOULEVARD (椰林大道) ===
  const palmCoords = [
    [-2.25, -4.5, 3.65],
    [2.25, -4.5, 3.75],
    [-2.25, -6.95, 3.85],
    [2.25, -6.95, 3.7],
  ];
  for (const [px, pz, ph] of palmCoords) {
    const palm = createRoyalPalm(ph);
    palm.position.set(px, 0.14, pz);
    g.add(palm);
  }

  // === 3. ICONIC FU BELL PAVILION (傅鐘) on right lawn! ===
  const fuGroup = new THREE.Group();
  fuGroup.position.set(4.35, 0.14, -5.65);

  // Stepped circular/octagonal terrace base
  const fuStep1 = createInkCylinder(1.25, 1.35, 0.16, 12, '#dfd7c5');
  fuStep1.position.y = 0.08;
  fuGroup.add(fuStep1);

  const fuStep2 = createInkCylinder(0.95, 1.02, 0.16, 12, '#ede6d6');
  fuStep2.position.y = 0.24;
  fuGroup.add(fuStep2);

  // Twin slender modernist tapered concrete columns
  for (const fx of [-0.66, 0.66]) {
    const col = createInkBox(0.18, 2.05, 0.26, '#e8e2d4');
    col.position.set(fx, 0.32 + 1.02, 0);
    fuGroup.add(col);
  }

  // Iconic gently curved modernist cantilevered concrete canopy
  const canopyCenter = createInkBox(1.9, 0.14, 0.82, '#efe9db');
  canopyCenter.position.set(0, 2.42, 0);
  fuGroup.add(canopyCenter);

  for (const side of [-1, 1]) {
    const wing = createInkBox(0.66, 0.12, 0.8, '#efe9db');
    wing.position.set(side * 1.18, 2.52, 0);
    wing.rotation.z = side * 0.28;
    fuGroup.add(wing);
  }

  // Hanging Bronze Fu Bell (傅鐘本體)!
  const bellCrown = createInkCylinder(0.06, 0.08, 0.32, 8, '#4a4337');
  bellCrown.position.y = 2.2;
  fuGroup.add(bellCrown);

  const bellBody = createInkCylinder(0.22, 0.38, 0.62, 14, '#7d6b48');
  bellBody.position.y = 1.76;
  fuGroup.add(bellBody);

  const bellRim = createInkCylinder(0.39, 0.42, 0.1, 14, '#6b5a3c');
  bellRim.position.y = 1.44;
  fuGroup.add(bellRim);

  // Subtle warm uplight under Fu Bell canopy
  const fuLightMat = new THREE.MeshBasicMaterial({ color: 0xf7eed8 });
  lampMats.push(fuLightMat);
  const fuBulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), fuLightMat);
  fuBulb.position.set(0, 2.3, 0);
  fuGroup.add(fuBulb);

  g.add(fuGroup);

  // Cozy leafy trees on left campus lawn balancing Fu Bell
  const leftTree1 = createStreetTree(2);
  leftTree1.position.set(-4.35, 0.14, -5.2);
  g.add(leftTree1);

  const leftTree2 = createStreetTree(0);
  leftTree2.position.set(-4.65, 0.14, -6.95);
  g.add(leftTree2);

  // Campus YouBike rack outside the left perimeter!
  const bikes = createYouBikeRack(5);
  bikes.position.set(-4.6, 0.14, -0.75);
  g.add(bikes);

  const selMat = new THREE.MeshBasicMaterial({
    color: 0x2b5b84,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const selPad = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.08, 8.8), selMat);
  selPad.position.set(0, 0.05, -4.0);
  selPad.raycast = () => {};
  g.add(selPad);

  // Campus YouBike 2.0 rack outside NTNU plaza
  const bikes = createYouBikeRack(5);
  bikes.position.set(-3.4, 0.14, -0.85);
  g.add(bikes);

  tagLandmarkMeshes(g, zone);

  function setNight(factor) {
    const f = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 0));
    for (const m of winMats) {
      m.emissiveIntensity = 0.06 + f * 0.92;
      m.color.setHex(f > 0.45 ? 0xf2d79c : 0x53687a);
    }
    for (const m of signMats) {
      m.emissiveIntensity = 0.08 + f * 0.72;
    }
    for (const m of lampMats) {
      m.color.setHex(f > 0.2 ? 0xffe494 : 0xf7eed8);
    }
  }

  function setSelected(active) {
    selMat.opacity = active ? 0.45 : 0;
  }

  function setYouBikeCount(available) {
    bikes.userData?.setBikeCount?.(available);
  }

  return {
    group: g,
    width: W,
    anchorLocal: new THREE.Vector3(0, 3.65, gateZ - 0.1),
    setNight,
    setSelected,
    setYouBikeCount,
  };
}

/**
 * Landmark factory for all 5 Taipei zones (Phase 1 MRT + Phase 2 Campuses).
 */
export function createLandmark(zone) {
  const type = zone?.landmarkType || '';
  switch (type) {
    case 'mrt-guting':
      return buildMrtStation(zone, 'guting');
    case 'mrt-taipower':
      return buildMrtStation(zone, 'taipower');
    case 'mrt-gongguan':
      return buildMrtStation(zone, 'gongguan');
    case 'campus-ntnu':
      return buildNtnuCampus(zone);
    case 'campus-ntu':
      return buildNtuCampus(zone);
    default:
      if (zone?.kind === 'campus') return buildNtnuCampus(zone);
      return buildMrtStation(zone, 'taipower');
  }
}
