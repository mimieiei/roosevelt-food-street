/**
 * SVG Leader Lines + Floating Editorial HTML Tags Controller
 * - Connects 3D shop roof anchors to crisp HTML tags with angled SVG callout lines
 * - Renders Neo-brutalist MRT & Campus landmark pills
 * - IMPROVEMENT #1: Smooth edge fade/clamping + anti-overlap collision avoidance
 */

import { ZONE_CCTV_META } from '../core/cctv.js?v=2026.12.09-2';

const SVG_NS = 'http://www.w3.org/2000/svg';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function rectsOverlap(a, b, pad = 6) {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

function getLandmarkVisuals(zone) {
  const isMrt = zone.kind === 'mrt';
  const color = zone.accentColor || (isMrt ? '#008659' : zone.id === 'ntnu' ? '#a83232' : '#2b5b84');
  let badge = 'G';
  if (!isMrt) {
    if (zone.id === 'ntnu' || (zone.code && zone.code.includes('師'))) badge = '師';
    else if (zone.id === 'ntu' || (zone.code && zone.code.includes('台'))) badge = '台';
    else badge = (zone.code || zone.name || '校').slice(0, 1);
  }
  const enShort = (zone.enName || zone.id || '')
    .replace(/\b(station|mrt|national|taiwan|normal|university)\b/gi, '')
    .trim()
    .toUpperCase();
  const enLabel =
    zone.id === 'cksm'
      ? 'CKS MEMORIAL'
      : zone.id === 'guting'
        ? 'GUTING'
        : zone.id === 'taipower'
          ? 'TAIPOWER'
          : zone.id === 'gongguan'
            ? 'GONGGUAN'
            : zone.id === 'wanlong'
              ? 'WANLONG'
              : zone.id === 'jingmei'
                ? 'JINGMEI'
                : zone.id === 'ntnu'
                  ? 'NTNU'
                  : zone.id === 'ntu'
                    ? 'NTU'
                    : enShort || (zone.code || '').toUpperCase();

  return {
    color,
    badge,
    enLabel,
    actionText: isMrt ? '進站 ↗' : '散策 ↗',
  };
}

export function createLabelsController({
  svgEl,
  labelsEl,
  onStoreClick,
  onZoneClick,
  onZoneBrowse,
  onZoneCctv,
  onStoreHover,
}) {
  const storeNodes = new Map(); // id -> { el, nameEl, statusEl, row2El, favEl, lineEl, dotEl, w, h, visible }
  const zoneNodes = new Map(); // id -> { el, w, h, visible }

  let selectedStoreId = null;
  let hoveredStoreId = null;
  let openOnlyMode = false;
  let lastYouBikeMap = null;

  function clearAll() {
    storeNodes.clear();
    zoneNodes.clear();
    if (svgEl) svgEl.innerHTML = '';
    if (labelsEl) labelsEl.innerHTML = '';
  }

  function setData({ zones = [], stores = [] }) {
    clearAll();
    const fragLabels = document.createDocumentFragment();
    const fragSvg = document.createDocumentFragment();

    // Create Landmark Floating Pills
    for (const zone of zones) {
      if (!zone || !zone.id) continue;
      const vis = getLandmarkVisuals(zone);
      const pill = document.createElement('div');
      pill.className = 'landmark-label';
      pill.dataset.zoneId = zone.id;
      pill.setAttribute('role', 'button');
      pill.setAttribute('tabindex', '0');
      pill.setAttribute('aria-label', `${zone.name || zone.id} ${vis.actionText}`);
      pill.style.opacity = '0';
      pill.style.pointerEvents = 'none';
      const hasCctv = Boolean(ZONE_CCTV_META[zone.id]);
      pill.innerHTML = `
        <span class="landmark-badge" style="background:${escapeHtml(vis.color)}">${escapeHtml(vis.badge)}</span>
        <span class="landmark-name">${escapeHtml(zone.name || zone.id)}</span>
        <span class="landmark-en mono">${escapeHtml(vis.enLabel)}</span>
        <span class="landmark-youbike mono" hidden></span>
        ${hasCctv ? `<span class="landmark-cctv" data-cctv-zone="${escapeHtml(zone.id)}" title="查看「${escapeHtml(zone.name || zone.id)}」路口即時影像">📹</span>` : ''}
        <span class="landmark-action" data-browse-zone="${escapeHtml(zone.id)}" style="background:${escapeHtml(vis.color)}">${escapeHtml(vis.actionText)}</span>
      `;

      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        const cctvTrigger = e.target.closest('[data-cctv-zone]');
        if (cctvTrigger && onZoneCctv) {
          onZoneCctv(zone.id);
          return;
        }
        const browseTrigger = e.target.closest('[data-browse-zone]');
        if (browseTrigger && onZoneBrowse) {
          onZoneBrowse(zone.id);
        } else if (onZoneClick) {
          onZoneClick(zone.id);
        }
      });

      pill.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onZoneClick) onZoneClick(zone.id);
        }
      });

      fragLabels.appendChild(pill);
      zoneNodes.set(zone.id, {
        el: pill,
        youbikeEl: pill.querySelector('.landmark-youbike'),
        w: 0,
        h: 0,
        visible: false,
      });
    }

    // Create Store Floating Editorial Tags + SVG Leader Elements
    for (const store of stores) {
      if (!store || !store.id) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'store-label';
      btn.dataset.storeId = store.id;
      btn.style.opacity = '0';
      btn.style.pointerEvents = 'none';
      btn.innerHTML = `
        <div class="store-label-row1">
          <span class="store-label-name">${escapeHtml(store.name || '未命名店家')}</span>
          <span class="store-label-sep" aria-hidden="true">·</span>
          <span class="store-label-status open">營業中</span>
          <span class="store-label-visited" aria-hidden="true"></span>
          <span class="store-label-fav" aria-hidden="true"></span>
        </div>
        <div class="store-label-row2 mono"></div>
      `;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onStoreClick) onStoreClick(store.id);
      });

      btn.addEventListener('pointerenter', () => {
        hoveredStoreId = store.id;
        if (onStoreHover) onStoreHover(store.id);
      });

      btn.addEventListener('pointerleave', () => {
        if (hoveredStoreId === store.id) {
          hoveredStoreId = null;
          if (onStoreHover) onStoreHover(null);
        }
      });

      const lineEl = document.createElementNS(SVG_NS, 'polyline');
      lineEl.setAttribute('class', 'leader-line');
      lineEl.style.opacity = '0';

      const dotEl = document.createElementNS(SVG_NS, 'circle');
      dotEl.setAttribute('class', 'leader-dot');
      dotEl.setAttribute('r', '2.7');
      dotEl.style.opacity = '0';

      fragSvg.appendChild(lineEl);
      fragSvg.appendChild(dotEl);
      fragLabels.appendChild(btn);

      storeNodes.set(store.id, {
        el: btn,
        nameEl: btn.querySelector('.store-label-name'),
        statusEl: btn.querySelector('.store-label-status'),
        row2El: btn.querySelector('.store-label-row2'),
        visitedEl: btn.querySelector('.store-label-visited'),
        favEl: btn.querySelector('.store-label-fav'),
        lineEl,
        dotEl,
        w: 0,
        h: 0,
        isOpen: true,
        visible: false,
      });
    }

    if (svgEl) svgEl.appendChild(fragSvg);
    if (labelsEl) labelsEl.appendChild(fragLabels);
    if (lastYouBikeMap) {
      updateYouBike(lastYouBikeMap);
    }
  }

  function updateYouBike(youbikeMap) {
    if (!youbikeMap) return;
    lastYouBikeMap = youbikeMap;
    for (const [zoneId, node] of zoneNodes.entries()) {
      const yb = youbikeMap.get(zoneId);
      if (!node.youbikeEl) continue;
      if (!yb) {
        node.youbikeEl.hidden = true;
        continue;
      }
      const levelClass = yb.bikes === 0 ? 'is-empty' : yb.bikes <= 3 ? 'is-low' : 'is-ok';
      node.youbikeEl.hidden = false;
      node.youbikeEl.className = `landmark-youbike mono ${levelClass}`;
      node.youbikeEl.textContent = `🚲 ${yb.bikes}`;
      node.youbikeEl.title = `YouBike 2.0 ${yb.stationName}｜可借 ${yb.bikes} 輛（電輔 ${yb.eyb}）・可還 ${yb.docks} 位${yb.updatedAt ? ` · 更新 ${yb.updatedAt}` : ''}`;
      node.w = 0;
    }
  }

  function invalidateSizes() {
    for (const node of storeNodes.values()) {
      node.w = 0;
      node.h = 0;
    }
    for (const node of zoneNodes.values()) {
      node.w = 0;
      node.h = 0;
    }
  }

  function measureNode(node) {
    if (node.w === 0 || node.h === 0) {
      node.w = node.el.offsetWidth || 120;
      node.h = node.el.offsetHeight || 38;
    }
    return node;
  }

  function updateStatuses(statusByStoreId, bookmarks = new Set(), visited = new Set()) {
    for (const [id, node] of storeNodes.entries()) {
      const st = statusByStoreId.get(id) || {
        isOpen: false,
        label: '休息中',
        nextText: '',
        closesSoon: false,
      };
      const isFav = bookmarks.has(id);
      const isVisited = visited.has(id);
      const statusText = st.isOpen ? (st.closesSoon ? '即將打烊' : '營業中') : '休息中';
      const statusClass = st.isOpen ? (st.closesSoon ? 'soon' : 'open') : 'closed';

      node.isOpen = Boolean(st.isOpen);

      if (node.statusEl.textContent !== statusText) {
        node.statusEl.textContent = statusText;
        node.w = 0;
      }
      node.statusEl.className = `store-label-status ${statusClass}`;

      const nextText = st.nextText || (st.isOpen ? '營業中' : '今日公休');
      if (node.row2El.textContent !== nextText) {
        node.row2El.textContent = nextText;
        node.w = 0;
      }

      const visitedText = isVisited ? '✓' : '';
      if (node.visitedEl && node.visitedEl.textContent !== visitedText) {
        node.visitedEl.textContent = visitedText;
        node.w = 0;
      }

      const favText = isFav ? '♥' : '';
      if (node.favEl.textContent !== favText) {
        node.favEl.textContent = favText;
        node.w = 0;
      }

      node.el.classList.toggle('is-closed', !st.isOpen);
      node.lineEl.classList.toggle('is-closed', !st.isOpen);
    }
  }

  function setOpenOnly(flag) {
    openOnlyMode = Boolean(flag);
  }

  function setSelected(storeId) {
    selectedStoreId = storeId || null;
    for (const [id, node] of storeNodes.entries()) {
      const active = id === selectedStoreId;
      node.el.classList.toggle('is-selected', active);
      node.lineEl.classList.toggle('is-selected', active);
      node.dotEl.classList.toggle('is-selected', active);
    }
  }

  function hideStoreNode(node) {
    if (node.visible) {
      node.el.style.opacity = '0';
      node.el.style.pointerEvents = 'none';
      node.lineEl.style.opacity = '0';
      node.dotEl.style.opacity = '0';
      node.visible = false;
    }
  }

  function hideZoneNode(node) {
    if (node.visible) {
      node.el.style.opacity = '0';
      node.el.style.pointerEvents = 'none';
      node.visible = false;
    }
  }

  function render(anchors, { drawerOpen = false } = {}) {
    if (!anchors) return { closestZoneId: null };

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw <= 768;
    const effectiveRight = !isMobile && drawerOpen ? Math.max(320, vw - 420) : vw;
    const effectiveCenterX = effectiveRight * 0.5;
    const edgePad = isMobile ? 10 : 14;
    const fadeBand = isMobile ? 28 : 44;
    const bottomSafe = isMobile ? 148 : 134;

    function topSafeAt(x, w) {
      if (isMobile) return 124;
      // Left brand + phase toggle occupies roughly x: 0..480, height ~108
      const hitsLeftHud = x < 490;
      // Right period/weather occupies right-most ~260px of effectiveRight, height ~92
      const hitsRightHud = x + w > effectiveRight - 270;
      if (hitsLeftHud) return 112;
      if (hitsRightHud) return 96;
      return 22;
    }

    const placedRects = [];
    let closestZoneId = null;
    let closestZoneDist = Infinity;

    // 1. Place Landmark Pills first (highest visual hierarchy)
    const seenZones = new Set();
    for (const item of anchors.zones || []) {
      const node = zoneNodes.get(item.id);
      if (!node) continue;
      seenZones.add(item.id);

      const ax = Number.isFinite(item.anchorX) ? item.anchorX : item.x;
      const ay = Number.isFinite(item.anchorY) ? item.anchorY : item.y;

      if (Number.isFinite(ax)) {
        const dist = Math.abs(ax - effectiveCenterX);
        if (dist < closestZoneDist) {
          closestZoneDist = dist;
          closestZoneId = item.id;
        }
      }

      if (
        !item.visible ||
        !Number.isFinite(ax) ||
        !Number.isFinite(ay) ||
        ax < -28 ||
        ax > effectiveRight + 28 ||
        ay < 24 ||
        ay > vh - 40
      ) {
        hideZoneNode(node);
        continue;
      }

      measureNode(node);
      const { w, h } = node;

      const rawX = (Number.isFinite(item.x) ? item.x : ax) - w * 0.5;
      const rawY =
        Number.isFinite(item.y) && Math.abs(item.y - ay) > 8 ? item.y - h : ay - 14 - h;

      const minX = edgePad;
      const maxX = Math.max(edgePad, effectiveRight - edgePad - w);
      const lx = clamp(rawX, minX, maxX);
      const ly = clamp(rawY, topSafeAt(lx, w), Math.max(topSafeAt(lx, w), vh - bottomSafe - h));

      // Smooth fade when landmark approaches left/right edge
      let alpha = 1;
      if (ax < edgePad + fadeBand) {
        alpha = Math.min(alpha, clamp((ax + 20) / (edgePad + fadeBand + 20), 0, 1));
      }
      if (ax > effectiveRight - edgePad - fadeBand) {
        alpha = Math.min(
          alpha,
          clamp((effectiveRight + 20 - ax) / (edgePad + fadeBand + 20), 0, 1)
        );
      }

      if (alpha < 0.08) {
        hideZoneNode(node);
        continue;
      }

      node.el.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
      node.el.style.opacity = alpha.toFixed(3);
      node.el.style.pointerEvents = alpha > 0.35 ? 'auto' : 'none';
      node.visible = true;

      placedRects.push({ x: lx, y: ly, w, h });
    }

    for (const [id, node] of zoneNodes.entries()) {
      if (!seenZones.has(id)) hideZoneNode(node);
    }

    // 2. Sort & place Store Floating Tags with anti-overlap and crisp SVG leader lines
    const candidates = [];
    const seenStores = new Set();

    for (const item of anchors.stores || []) {
      const node = storeNodes.get(item.id);
      if (!node) continue;
      seenStores.add(item.id);

      const ax = Number.isFinite(item.anchorX) ? item.anchorX : item.x;
      const ay = Number.isFinite(item.anchorY) ? item.anchorY : item.y;

      if (
        !item.visible ||
        !Number.isFinite(ax) ||
        !Number.isFinite(ay) ||
        ax < 4 ||
        ax > effectiveRight - 4 ||
        ay < 48 ||
        ay > vh - 56
      ) {
        hideStoreNode(node);
        continue;
      }

      const isSelected = item.id === selectedStoreId;
      if (openOnlyMode && !node.isOpen && !isSelected) {
        hideStoreNode(node);
        continue;
      }

      const isHovered = item.id === hoveredStoreId;
      const distPenalty = Math.abs(ax - effectiveCenterX) * 0.12;
      const priority =
        (isSelected ? 10000 : 0) +
        (isHovered ? 5000 : 0) +
        (item.isOpen ? 200 : 0) -
        distPenalty;

      candidates.push({ item, node, ax, ay, isSelected, priority });
    }

    candidates.sort((a, b) => b.priority - a.priority);

    for (const c of candidates) {
      const { item, node, ax, ay, isSelected } = c;
      measureNode(node);
      const { w, h } = node;

      // Smooth fade band near viewport edges so text NEVER clips mid-character
      let edgeAlpha = 1;
      if (ax < edgePad + fadeBand) {
        edgeAlpha = Math.min(edgeAlpha, clamp((ax - 6) / (edgePad + fadeBand - 6), 0, 1));
      }
      if (ax > effectiveRight - edgePad - fadeBand) {
        edgeAlpha = Math.min(
          edgeAlpha,
          clamp((effectiveRight - 6 - ax) / (edgePad + fadeBand - 6), 0, 1)
        );
      }
      if (!isSelected && edgeAlpha < 0.12) {
        hideStoreNode(node);
        continue;
      }

      const hasEngineOffset =
        Number.isFinite(item.x) &&
        Number.isFinite(item.y) &&
        Math.hypot(item.x - ax, item.y - ay) > 14;
      const baseDx = hasEngineOffset ? clamp(item.x - ax, -40, 44) : 20;
      const baseDy = hasEngineOffset ? clamp(item.y - ay, -100, -34) : -46;

      const options = [
        // Primary: angled up-right (faithful to nh-food.goquite.online)
        { lx: ax + Math.max(16, baseDx), ly: ay + baseDy - h, side: 'right' },
        // Secondary: slightly higher up-right (avoids neighboring shop)
        { lx: ax + 18, ly: ay + baseDy - h - 46, side: 'right' },
        // Tertiary: flipped up-left (ideal near right edge!)
        { lx: ax - 18 - w, ly: ay + baseDy - h, side: 'left' },
        // Quaternary: higher up-left
        { lx: ax - 18 - w, ly: ay + baseDy - h - 46, side: 'left' },
      ];

      let chosen = null;
      for (const opt of options) {
        const minTop = topSafeAt(opt.lx, w);
        const maxBottom = vh - bottomSafe;
        const inBounds =
          opt.lx >= edgePad &&
          opt.lx + w <= effectiveRight - edgePad &&
          opt.ly >= minTop &&
          opt.ly + h <= maxBottom;

        if (!inBounds) continue;

        const rect = { x: opt.lx, y: opt.ly, w, h };
        let collides = false;
        for (const placed of placedRects) {
          if (rectsOverlap(rect, placed, 6)) {
            collides = true;
            break;
          }
        }
        if (!collides) {
          chosen = { ...opt, rect };
          break;
        }
      }

      // Always keep the actively selected store visible (clamped inside safe bounds)
      if (!chosen && isSelected) {
        const clampedX = clamp(ax + 16, edgePad, Math.max(edgePad, effectiveRight - edgePad - w));
        const minTop = topSafeAt(clampedX, w);
        const clampedY = clamp(
          ay - 56 - h,
          minTop,
          Math.max(minTop, vh - bottomSafe - h)
        );
        const side = clampedX + w * 0.5 >= ax ? 'right' : 'left';
        chosen = {
          lx: clampedX,
          ly: clampedY,
          side,
          rect: { x: clampedX, y: clampedY, w, h },
        };
      }

      if (!chosen) {
        hideStoreNode(node);
        continue;
      }

      placedRects.push(chosen.rect);

      const finalAlpha = isSelected ? 1 : edgeAlpha;
      const { lx, ly, side } = chosen;

      node.el.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
      node.el.style.opacity = finalAlpha.toFixed(3);
      node.el.style.pointerEvents = finalAlpha > 0.25 ? 'auto' : 'none';

      // Draw crisp editorial architectural leader line from roof anchor to tag baseline
      const shelfY = ly + h;
      const shelfLen = Math.min(w - 8, 92);
      let points;
      if (side === 'right') {
        const elbowX = lx + 4;
        points = `${ax.toFixed(1)},${ay.toFixed(1)} ${elbowX.toFixed(1)},${shelfY.toFixed(1)} ${(elbowX + shelfLen).toFixed(1)},${shelfY.toFixed(1)}`;
      } else {
        const elbowX = lx + w - 4;
        points = `${ax.toFixed(1)},${ay.toFixed(1)} ${elbowX.toFixed(1)},${shelfY.toFixed(1)} ${(elbowX - shelfLen).toFixed(1)},${shelfY.toFixed(1)}`;
      }

      node.lineEl.setAttribute('points', points);
      node.lineEl.style.opacity = finalAlpha.toFixed(3);

      node.dotEl.setAttribute('cx', ax.toFixed(1));
      node.dotEl.setAttribute('cy', ay.toFixed(1));
      node.dotEl.style.opacity = finalAlpha.toFixed(3);
      node.visible = true;
    }

    for (const [id, node] of storeNodes.entries()) {
      if (!seenStores.has(id)) hideStoreNode(node);
    }

    return { closestZoneId };
  }

  return {
    setData,
    updateStatuses,
    updateYouBike,
    setSelected,
    setOpenOnly,
    invalidateSizes,
    render,
  };
}
