import * as THREE from 'three';

/**
 * Lightweight editorial weather FX layer:
 * - Soft drifting cloud puffs on cloudy/partly/drizzle weather
 * - Crisp slanted Taipei rain streaks on drizzle weather
 * - Subtle high stars on clear nights
 * All geometries initialize with strictly finite coordinates (zero NaN bounding sphere warnings).
 */
export function createWeatherFX() {
  const group = new THREE.Group();

  // === 1. RAIN STREAKS (LineSegments) ===
  const dropCount = 150;
  const rainPositions = new Float32Array(dropCount * 6);
  const rainSeeds = new Float32Array(dropCount * 4); // ox, oy, oz, speed

  for (let i = 0; i < dropCount; i++) {
    const ox = (Math.random() - 0.5) * 40;
    const oy = Math.random() * 16 + 0.5;
    const oz = (Math.random() - 0.5) * 22;
    const spd = 11 + Math.random() * 6;

    rainSeeds[i * 4 + 0] = ox;
    rainSeeds[i * 4 + 1] = oy;
    rainSeeds[i * 4 + 2] = oz;
    rainSeeds[i * 4 + 3] = spd;

    rainPositions[i * 6 + 0] = ox;
    rainPositions[i * 6 + 1] = oy;
    rainPositions[i * 6 + 2] = oz;
    rainPositions[i * 6 + 3] = ox - 0.18;
    rainPositions[i * 6 + 4] = oy - 0.72;
    rainPositions[i * 6 + 5] = oz;
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  rainGeo.computeBoundingSphere();

  const rainMat = new THREE.LineBasicMaterial({
    color: 0x7290ad,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  rainLines.frustumCulled = false;
  rainLines.raycast = () => {};
  group.add(rainLines);

  // === 2. SOFT EDITORIAL CLOUDS ===
  const cloudGroup = new THREE.Group();
  const cloudMats = [];
  const clouds = [];

  for (let c = 0; c < 6; c++) {
    const cg = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    cloudMats.push(mat);

    const puffs = [
      [0, 0, 0, 1.35, 0.58, 0.9],
      [-0.95, -0.08, 0.1, 0.9, 0.44, 0.72],
      [0.98, -0.06, -0.08, 0.95, 0.46, 0.75],
    ];
    for (const [px, py, pz, sx, sy, sz] of puffs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mat);
      m.scale.set(sx, sy, sz);
      m.position.set(px, py, pz);
      m.raycast = () => {};
      cg.add(m);
    }

    const ox = -18 + c * 7.4;
    const oy = 11.2 + (c % 2) * 1.4;
    const oz = -8.5 + (c % 3) * 2.2;
    cg.position.set(ox, oy, oz);
    cloudGroup.add(cg);
    clouds.push({ mesh: cg, ox, speed: 0.45 + (c % 3) * 0.18 });
  }
  cloudGroup.visible = false;
  group.add(cloudGroup);

  // === 3. NIGHT STARS ===
  const starCount = 48;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPositions[i * 3 + 0] = (Math.random() - 0.5) * 44;
    starPositions[i * 3 + 1] = 10.5 + Math.random() * 6.5;
    starPositions[i * 3 + 2] = -14 - Math.random() * 6;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.computeBoundingSphere();

  const starMat = new THREE.PointsMaterial({
    color: 0xfff3c8,
    size: 3.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.visible = false;
  stars.frustumCulled = false;
  stars.raycast = () => {};
  group.add(stars);

  let currentCondition = 'sunny';
  let currentNightFactor = 0;

  function setWeather(condition = 'sunny', nightFactor = 0) {
    currentCondition = condition || 'sunny';
    currentNightFactor = Math.max(0, Math.min(1, Number.isFinite(nightFactor) ? nightFactor : 0));

    const isDrizzle = currentCondition === 'drizzle';
    const isCloudy = currentCondition === 'cloudy' || isDrizzle;
    const isPartly = currentCondition === 'partly';

    rainLines.visible = isDrizzle;
    rainMat.color.setHex(currentNightFactor > 0.45 ? 0x9bb7d4 : 0x5c7a99);
    rainMat.opacity = isDrizzle ? (currentNightFactor > 0.45 ? 0.36 : 0.48) : 0;

    const targetCloudOpacity = isDrizzle
      ? 0.42
      : isCloudy
      ? 0.36
      : isPartly
      ? 0.22
      : 0;
    cloudGroup.visible = targetCloudOpacity > 0.01;
    const cloudTint = currentNightFactor > 0.5 ? 0x3b4d6e : isDrizzle ? 0xcad2d9 : 0xfbf8f0;
    for (const m of cloudMats) {
      m.opacity = targetCloudOpacity;
      m.color.setHex(cloudTint);
    }

    const starOpacity = currentCondition === 'clear-night' ? Math.max(0, (currentNightFactor - 0.5) * 1.4) : 0;
    stars.visible = starOpacity > 0.02;
    starMat.opacity = starOpacity;
  }

  function update(dt, anchorX = 0) {
    const safeDt = Math.min(0.05, Math.max(0.001, Number.isFinite(dt) ? dt : 0.016));
    const safeAnchorX = Number.isFinite(anchorX) ? anchorX : 0;

    group.position.x = safeAnchorX;

    if (rainLines.visible) {
      const pos = rainGeo.attributes.position.array;
      for (let i = 0; i < dropCount; i++) {
        let oy = rainSeeds[i * 4 + 1] - rainSeeds[i * 4 + 3] * safeDt;
        let ox = rainSeeds[i * 4 + 0] - 2.6 * safeDt;
        if (oy < 0) {
          oy += 16.5;
          ox = (Math.random() - 0.5) * 40;
        }
        rainSeeds[i * 4 + 0] = ox;
        rainSeeds[i * 4 + 1] = oy;
        const oz = rainSeeds[i * 4 + 2];

        pos[i * 6 + 0] = ox;
        pos[i * 6 + 1] = oy;
        pos[i * 6 + 2] = oz;
        pos[i * 6 + 3] = ox - 0.18;
        pos[i * 6 + 4] = oy - 0.72;
        pos[i * 6 + 5] = oz;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    if (cloudGroup.visible) {
      for (const c of clouds) {
        c.ox += c.speed * safeDt;
        if (c.ox > 24) c.ox = -24;
        c.mesh.position.x = c.ox;
      }
    }
  }

  function dispose() {
    rainGeo.dispose();
    rainMat.dispose();
    starGeo.dispose();
    starMat.dispose();
    cloudGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    for (const m of cloudMats) m.dispose();
  }

  return { group, setWeather, update, dispose };
}
