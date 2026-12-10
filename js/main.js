/**
 * 出站覓食 ExitBite — Main App Wiring & Single-Source-of-Truth State Orchestrator
 */

import {
  DAYS,
  DAY_LABELS,
  getStoreStatus,
  getDayPeriod,
  formatTime,
} from './core/clock.js';
import {
  loadUserState,
  saveUserState,
  exportBackupCode,
  importBackupCode,
  exportBackupJson,
  importBackupJson,
} from './core/storage.js?v=2026.12.11-1';
import { getWeatherForTime, fetchLiveTaipeiWeather } from './core/weather.js?v=2026.12.11-1';
import { fetchLiveYouBike } from './core/youbike.js?v=2026.12.11-1';
import { createStreetWorld } from './street/world.js?v=2026.12.11-1';
import { createHudController } from './ui/hud.js?v=2026.12.11-1';
import { createLabelsController } from './ui/labels.js?v=2026.12.11-1';
import { createPanelController } from './ui/panel.js?v=2026.12.11-1';
import { createListController } from './ui/list.js?v=2026.12.11-1';

let userState = loadUserState();

function persistLastZone(zoneId) {
  if (!zoneId) return;
  userState = saveUserState({ ...userState, lastZone: String(zoneId) });
}

function getNotesTextMap(notesObj) {
  const out = {};
  for (const [id, rec] of Object.entries(notesObj || {})) {
    if (rec && typeof rec.text === 'string' && rec.text) {
      out[id] = rec.text;
    }
  }
  return out;
}

function getCurrentClock() {
  const now = new Date();
  const dayIndex = now.getDay();
  const rawMinutes = now.getHours() * 60 + now.getMinutes();
  const minutes = Math.min(1435, Math.floor(rawMinutes / 5) * 5);
  return { dayIndex, minutes };
}

function normalizeZone(z, idx) {
  const phase = Number(z?.phase) === 2 ? 2 : 1;
  const kind = z?.kind === 'campus' ? 'campus' : 'mrt';
  return {
    id: String(z?.id || `zone-${idx}`),
    name: String(z?.name || z?.id || '未命名區域'),
    enName: String(z?.enName || ''),
    code: String(z?.code || ''),
    kind,
    phase,
    accentColor: String(z?.accentColor || (kind === 'mrt' ? '#008659' : '#2b5b84')),
    subtitle: String(z?.subtitle || ''),
    landmarkType: String(z?.landmarkType || ''),
  };
}

function normalizeStore(s, idx, zoneMap) {
  const zone = zoneMap.get(s?.zoneId);
  const phase = Number(s?.phase) === 2 || zone?.phase === 2 ? 2 : 1;
  const id = String(s?.id || `store-${idx}`);
  const slug = String(s?.slug || id);
  const fallbackColor = zone?.accentColor || '#c9a227';

  const normalizedHours = {};
  for (const dayKey of DAYS) {
    const arr = s?.hours?.[dayKey];
    normalizedHours[dayKey] = Array.isArray(arr) ? arr : [];
  }

  return {
    ...s,
    id,
    slug,
    name: String(s?.name || '未命名店家').trim() || '未命名店家',
    enName: String(s?.enName || '').trim(),
    phase,
    zoneId: String(s?.zoneId || zone?.id || 'guting'),
    category: String(s?.category || '在地美食').trim(),
    cuisine: String(s?.cuisine || '').trim(),
    priceTier: ['$', '$$', '$$$'].includes(s?.priceTier) ? s.priceTier : '$',
    priceRange: String(s?.priceRange || '').trim(),
    rating: Number.isFinite(Number(s?.rating)) ? Number(s.rating) : 4.4,
    reviewCount: String(s?.reviewCount || '').trim(),
    accentColor: String(s?.accentColor || fallbackColor).trim() || fallbackColor,
    awningColor: String(s?.awningColor || s?.accentColor || fallbackColor).trim() || fallbackColor,
    archetype: String(s?.archetype || 'shopfront'),
    roofStyle: String(s?.roofStyle || 'cutaway'),
    widthScale: Number.isFinite(Number(s?.widthScale)) ? Number(s.widthScale) : 1,
    signShort: String(s?.signShort || s?.name || '美食').slice(0, 6),
    signatureDishes: Array.isArray(s?.signatureDishes)
      ? s.signatureDishes.map((d) => String(d || '').trim()).filter(Boolean)
      : [],
    selectionReason: String(s?.selectionReason || '').trim(),
    description: String(s?.description || '').trim(),
    address: String(s?.address || '').trim(),
    nearestExit: String(s?.nearestExit || '').trim(),
    phone: String(s?.phone || '').trim(),
    hours: normalizedHours,
    tags: Array.isArray(s?.tags)
      ? s.tags.map((t) => String(t || '').trim()).filter(Boolean)
      : [],
    googleMapsQuery: String(s?.googleMapsQuery || '').trim(),
  };
}

function parseSlugFromHash() {
  const hash = window.location.hash || '';
  const match = hash.match(/^#\/s\/(.+)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function setStoreHash(slug) {
  const target = `#/s/${encodeURIComponent(slug)}`;
  if (window.location.hash !== target) {
    history.replaceState(null, '', target);
  }
}

function clearStoreHash() {
  if (window.location.hash) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

async function init() {
  const canvas = document.getElementById('street-canvas');
  const svgLeaders = document.getElementById('leaders');
  const labelsEl = document.getElementById('labels');
  const panelEl = document.getElementById('panel');
  const listDrawerEl = document.getElementById('list-drawer');
  const backdropEl = document.getElementById('drawer-backdrop');
  const loadingEl = document.getElementById('loading-overlay');
  const toastEl = document.getElementById('toast');

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 2100);
  }

  // Load curated JSON data
  let rawZones;
  let rawStores;
  try {
    const [zonesRes, storesRes] = await Promise.all([
      fetch('./data/zones.json?v=2026.12.09-5'),
      fetch('./data/stores.json?v=2026.12.09-3'),
    ]);
    if (!zonesRes.ok || !storesRes.ok) {
      throw new Error(`HTTP ${zonesRes.status} / ${storesRes.status}`);
    }
    [rawZones, rawStores] = await Promise.all([zonesRes.json(), storesRes.json()]);
  } catch (err) {
    console.error('[roosevelt-food-street] Failed to load data:', err);
    if (loadingEl) {
      loadingEl.innerHTML = `
        <div class="loading-card" style="flex-direction:column;border-radius:16px;padding:18px 22px;text-align:center;">
          <span class="loading-emoji">⚠️</span>
          <span>無法載入街區資料，請確認透過本機伺服器開啟（例如 python3 -m http.server）</span>
        </div>
      `;
    }
    return;
  }

  const allZones = (Array.isArray(rawZones?.zones) ? rawZones.zones : []).map(normalizeZone);
  const zoneMap = new Map(allZones.map((z) => [z.id, z]));
  const allStores = (Array.isArray(rawStores?.stores) ? rawStores.stores : []).map((s, idx) =>
    normalizeStore(s, idx, zoneMap)
  );
  const storeById = new Map(allStores.map((s) => [s.id, s]));
  const storeBySlug = new Map(allStores.map((s) => [s.slug, s]));
  const meta = rawStores?.meta || {};

  const initialClock = getCurrentClock();
  const savedZone = userState.lastZone || '';
  const initialZoneId = zoneMap.has(savedZone) ? savedZone : allZones[0]?.id || 'guting';
  const state = {
    phaseFilter: 2, // 1 = MRT 6 stations only; 2 = Full (MRT + NTNU + NTU)
    dayIndex: initialClock.dayIndex,
    minutes: initialClock.minutes,
    openOnly: false,
    selectedStoreId: null,
    activeZoneId: initialZoneId,
    bookmarks: new Set(Object.keys(userState.bookmarks || {})),
    visited: new Set(Object.keys(userState.visited || {})),
    notes: getNotesTextMap(userState.notes),
    statusByStoreId: new Map(),
  };

  function syncUiFromUserState(nextUserState) {
    userState = nextUserState;
    state.bookmarks = new Set(Object.keys(userState.bookmarks || {}));
    state.visited = new Set(Object.keys(userState.visited || {}));
    state.notes = getNotesTextMap(userState.notes);

    const activeStores = getActiveStores();
    const visitedInScope = activeStores.filter((s) => state.visited.has(s.id)).length;
    hud.updateVisitedProgress(visitedInScope, activeStores.length);
    labels.updateStatuses(state.statusByStoreId, state.bookmarks, state.visited);
    listDrawer.updateContext({
      statusByStoreId: state.statusByStoreId,
      bookmarks: state.bookmarks,
      visited: state.visited,
      selectedStoreId: state.selectedStoreId,
    });
    if (panel.isOpen() && state.selectedStoreId) {
      panel.syncUserState({
        isBookmarked: state.bookmarks.has(state.selectedStoreId),
        isVisited: state.visited.has(state.selectedStoreId),
        note: state.notes[state.selectedStoreId] || '',
      });
    }
    labelsDirty = true;
  }

  const randomSkippedIds = new Set();
  const randomPrefs = {
    zoneOnly: false,
    priceTier: 'all',
    category: 'all',
  };

  function getActiveZones() {
    return allZones.filter((z) => z.phase <= state.phaseFilter);
  }

  function getActiveStores() {
    return allStores.filter((s) => s.phase <= state.phaseFilter);
  }

  // Initialize 3D WebGL Street World
  const world = createStreetWorld(canvas, { initialPhase: state.phaseFilter });

  let labelsDirty = true;
  let lastAnchorHash = '';
  let worldActiveZoneId = null;
  let isBooted = false;

  function syncDrawerState() {
    const anyOpen = panel.isOpen() || listDrawer.isOpen();
    document.body.classList.toggle('drawer-open', anyOpen);
    hud.setListOpen(listDrawer.isOpen());

    if (backdropEl) {
      if (anyOpen) {
        backdropEl.hidden = false;
        requestAnimationFrame(() => backdropEl.classList.add('open'));
      } else {
        backdropEl.classList.remove('open');
        backdropEl.hidden = true;
      }
    }

    labelsDirty = true;
  }

  // Initialize UI Controllers
  const hud = createHudController({
    onPhaseChange: (nextPhase) => {
      if (nextPhase === state.phaseFilter) return;
      state.phaseFilter = nextPhase;
      rebuildPhase({ preserveZone: true });
      showToast(
        nextPhase === 1
          ? '已切換至：捷運綠線六站（中正紀念堂–景美）'
          : '已切換至全區：含師大・台大校園周邊'
      );
    },
    onZoneJump: (zoneId) => {
      state.activeZoneId = zoneId;
      persistLastZone(zoneId);
      world.focusZone(zoneId, { instant: false });
      labelsDirty = true;
    },
    onDayChange: (dayIndex) => {
      state.dayIndex = dayIndex;
      applyTimeUpdate();
    },
    onMinutesChange: (minutes) => {
      state.minutes = minutes;
      applyTimeUpdate();
    },
    onResetNow: () => {
      const now = getCurrentClock();
      state.dayIndex = now.dayIndex;
      state.minutes = now.minutes;
      applyTimeUpdate();
      showToast(`已回到現在時間：${DAY_LABELS[now.dayIndex]} ${formatTime(now.minutes)}`);
    },
    onRandomPick: () => {
      randomSkippedIds.clear();
      pickRandomOpenStore({
        zoneOnly: false,
        priceTier: randomPrefs.priceTier,
        category: randomPrefs.category,
        skipCurrent: false,
      });
    },
    onToggleOpenOnly: () => {
      state.openOnly = !state.openOnly;
      hud.setOpenOnly(state.openOnly);
      labels.setOpenOnly(state.openOnly);
      labelsDirty = true;
      showToast(state.openOnly ? '● 只顯示目前營業中店家標籤' : '已顯示全部店家標籤');
    },
    onVisitedClick: () => {
      const activeStores = getActiveStores();
      const visitedInScope = activeStores.filter((s) => state.visited.has(s.id)).length;
      if (panel.isOpen()) closeStorePanel({ keepHash: false });
      listDrawer.open({ status: 'visited', zoneId: 'all' });
      syncDrawerState();
      if (visitedInScope === 0) {
        showToast('點任一家餐廳右上角 ✓ 打卡，或直接貼上備份碼還原！');
      }
    },
    onToggleList: () => {
      if (listDrawer.isOpen()) {
        listDrawer.close();
        syncDrawerState();
      } else {
        if (panel.isOpen()) {
          closeStorePanel({ keepHash: false });
        }
        listDrawer.open();
        syncDrawerState();
      }
    },
  });

  const labels = createLabelsController({
    svgEl: svgLeaders,
    labelsEl,
    onStoreClick: (storeId) => {
      selectAndOpenStore(storeId, { focusCamera: true, updateHash: true });
    },
    onZoneClick: (zoneId) => {
      state.activeZoneId = zoneId;
      hud.setActiveZone(zoneId);
      world.focusZone(zoneId, { instant: false });
    },
    onZoneBrowse: (zoneId) => {
      state.activeZoneId = zoneId;
      hud.setActiveZone(zoneId);
      world.focusZone(zoneId, { instant: false });
      if (panel.isOpen()) closeStorePanel({ keepHash: false });
      listDrawer.open({ zoneId });
      syncDrawerState();
    },
    onZoneCctv: (zoneId) => {
      hud.openCctvModal(zoneId);
    },
    onStoreHover: () => {
      labelsDirty = true;
    },
  });

  const panel = createPanelController({
    el: panelEl,
    onClose: () => {
      closeStorePanel({ keepHash: false });
    },
    onToggleBookmark: (storeId) => {
      const nextFav = !state.bookmarks.has(storeId);
      const nextBookmarks = { ...(userState.bookmarks || {}) };
      if (nextFav) {
        state.bookmarks.add(storeId);
        nextBookmarks[storeId] = { ts: Date.now() };
        showToast('已加入我的收藏 ♥');
      } else {
        state.bookmarks.delete(storeId);
        delete nextBookmarks[storeId];
        showToast('已從收藏名單移除');
      }
      userState = saveUserState({ ...userState, bookmarks: nextBookmarks });
      labels.updateStatuses(state.statusByStoreId, state.bookmarks, state.visited);
      listDrawer.updateContext({
        statusByStoreId: state.statusByStoreId,
        bookmarks: state.bookmarks,
        visited: state.visited,
        selectedStoreId: state.selectedStoreId,
      });
      labelsDirty = true;
      return nextFav;
    },
    onToggleVisited: (storeId) => {
      let nextVisited = false;
      const nextVisitedMap = { ...(userState.visited || {}) };
      if (state.visited.has(storeId)) {
        state.visited.delete(storeId);
        delete nextVisitedMap[storeId];
        showToast('已取消吃過打卡');
      } else {
        state.visited.add(storeId);
        nextVisitedMap[storeId] = { ts: Date.now() };
        nextVisited = true;
      }
      userState = saveUserState({ ...userState, visited: nextVisitedMap });
      const activeStores = getActiveStores();
      const visitedInScope = activeStores.filter((s) => state.visited.has(s.id)).length;
      hud.updateVisitedProgress(visitedInScope, activeStores.length);
      if (nextVisited) {
        showToast(`✓ 已打卡吃過！目前攻略 ${visitedInScope} / ${activeStores.length} 家`);
      }
      labels.updateStatuses(state.statusByStoreId, state.bookmarks, state.visited);
      listDrawer.updateContext({
        statusByStoreId: state.statusByStoreId,
        bookmarks: state.bookmarks,
        visited: state.visited,
        selectedStoreId: state.selectedStoreId,
      });
      labelsDirty = true;
      return nextVisited;
    },
    onSaveNote: (storeId, noteText) => {
      const trimmed = String(noteText || '').trim();
      const nextNotes = { ...(userState.notes || {}) };
      if (trimmed) {
        state.notes[storeId] = trimmed;
        nextNotes[storeId] = { text: trimmed, ts: Date.now() };
      } else {
        delete state.notes[storeId];
        delete nextNotes[storeId];
      }
      userState = saveUserState({ ...userState, notes: nextNotes });
    },
    onTagClick: (tag) => {
      closeStorePanel({ keepHash: false });
      listDrawer.open({ query: tag });
      syncDrawerState();
    },
    onCopyLink: async (store) => {
      const shareUrl = `${window.location.origin}${window.location.pathname}#/s/${encodeURIComponent(store.slug)}`;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareUrl);
        }
        showToast('已複製店家專屬連結 ✓');
      } catch {
        setStoreHash(store.slug);
        showToast('已更新網址列連結 ✓');
      }
    },
    onRerollRandom: ({ zoneOnly, targetZoneId, priceTier, category, skipCurrent } = {}) => {
      pickRandomOpenStore({ zoneOnly, targetZoneId, priceTier, category, skipCurrent });
    },
  });

  const listDrawer = createListController({
    el: listDrawerEl,
    onClose: () => {
      listDrawer.close();
      syncDrawerState();
    },
    onSelectStore: (storeId) => {
      listDrawer.close();
      selectAndOpenStore(storeId, { focusCamera: true, updateHash: true });
    },
    onCopyBackupCode: async () => {
      const code = exportBackupCode(userState);
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(code);
          showToast('📋 已複製本機備份碼（EB2:…）');
          return;
        }
      } catch {
        // Fallback below
      }
      window.prompt('請複製以下本機備份碼：', code);
    },
    onImportBackupCode: (code) => {
      const res = importBackupCode(code, userState);
      if (!res.ok) {
        showToast(`⚠️ ${res.error || '備份碼還原失敗'}`);
        return false;
      }
      syncUiFromUserState(res.state);
      showToast(
        `✓ 已合併還原：已吃過 ${res.stats.visitedCount} 家・收藏 ${res.stats.bookmarkCount} 家・筆記 ${res.stats.noteCount} 筆`
      );
      return true;
    },
    onExportBackupJson: () => {
      const jsonStr = exportBackupJson(userState);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `exitbite-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('💾 已下載 JSON 備份檔');
    },
    onImportBackupJson: (jsonStr) => {
      const res = importBackupJson(jsonStr, userState);
      if (!res.ok) {
        showToast(`⚠️ ${res.error || 'JSON 匯入失敗'}`);
        return false;
      }
      syncUiFromUserState(res.state);
      showToast(
        `✓ 已匯入 JSON：已吃過 ${res.stats.visitedCount} 家・收藏 ${res.stats.bookmarkCount} 家・筆記 ${res.stats.noteCount} 筆`
      );
      return true;
    },
  });

  window.__EXITBITE_STORAGE__ = {
    loadUserState,
    exportBackupCode: () => exportBackupCode(userState),
    importBackupCode: (code) => {
      const res = importBackupCode(code, userState);
      if (res.ok) syncUiFromUserState(res.state);
      return res;
    },
    exportBackupJson: () => exportBackupJson(userState),
    importBackupJson: (jsonStr) => {
      const res = importBackupJson(jsonStr, userState);
      if (res.ok) syncUiFromUserState(res.state);
      return res;
    },
    reloadFromStorage: () => {
      syncUiFromUserState(loadUserState());
      return userState;
    },
  };

  if (backdropEl) {
    backdropEl.addEventListener('click', () => {
      if (panel.isOpen()) closeStorePanel({ keepHash: false });
      if (listDrawer.isOpen()) listDrawer.close();
      syncDrawerState();
    });
  }

  function closeStorePanel({ keepHash = false } = {}) {
    panel.close();
    state.selectedStoreId = null;
    world.setSelectedStore(null);
    labels.setSelected(null);
    listDrawer.updateContext({ selectedStoreId: null });
    if (!keepHash) clearStoreHash();
    syncDrawerState();
  }

  function getMealLabelForMinutes(minutes) {
    const m = ((Number(minutes) % 1440) + 1440) % 1440;
    if (m >= 600 && m < 900) return '午餐';
    if (m >= 900 && m < 1020) return '午後正餐';
    if (m >= 1020 && m < 1290) return '晚餐';
    return '宵夜';
  }

  function pickRandomOpenStore({
    zoneOnly = false,
    targetZoneId = null,
    priceTier = 'all',
    category = 'all',
    skipCurrent = false,
  } = {}) {
    randomPrefs.zoneOnly = Boolean(zoneOnly);
    randomPrefs.priceTier = priceTier || 'all';
    randomPrefs.category = category || 'all';

    if (skipCurrent && state.selectedStoreId) {
      randomSkippedIds.add(state.selectedStoreId);
    }

    const activeStores = getActiveStores();
    const isStoreOpenNow = (store) => {
      const st =
        state.statusByStoreId.get(store.id) ||
        getStoreStatus(store, state.dayIndex, state.minutes);
      return Boolean(st?.isOpen);
    };

    const allOpenStores = activeStores.filter(isStoreOpenNow);
    const effectiveZoneId = targetZoneId || state.activeZoneId || null;

    const matchesExtraFilters = (s) => {
      if (priceTier && priceTier !== 'all' && s.priceTier !== priceTier) return false;
      if (category && category !== 'all' && s.category !== category) return false;
      return true;
    };

    let pool = allOpenStores.filter(matchesExtraFilters);
    if (zoneOnly && effectiveZoneId) {
      pool = pool.filter((s) => s.zoneId === effectiveZoneId);
    }

    if (pool.length === 0) {
      if (allOpenStores.length === 0) {
        showToast('這個時段目前沒有營業中的店家，試試拖動時間軸！');
        return;
      }
      // Graceful fallback: relax filters if strict combination yields 0 open stores
      if (zoneOnly) {
        const zName = zoneMap.get(effectiveZoneId)?.name || '此區';
        showToast(`「${zName}」目前沒有符合條件的營業中店家，已放寬條件抽出！`);
        zoneOnly = false;
      } else {
        showToast('目前沒有符合該篩選條件的營業中店家，已改從全部營業中抽出！');
      }
      priceTier = 'all';
      category = 'all';
      randomPrefs.zoneOnly = false;
      randomPrefs.priceTier = 'all';
      randomPrefs.category = 'all';
      pool = allOpenStores;
    }

    // Avoid repeating already-skipped stores in this round; auto-reset when exhausted
    let freshCandidates = pool.filter(
      (s) => !randomSkippedIds.has(s.id) && (pool.length <= 1 || s.id !== state.selectedStoreId)
    );
    if (freshCandidates.length === 0) {
      randomSkippedIds.clear();
      freshCandidates =
        pool.length > 1 && state.selectedStoreId
          ? pool.filter((s) => s.id !== state.selectedStoreId)
          : pool;
    }

    const picked = freshCandidates[Math.floor(Math.random() * freshCandidates.length)];
    if (!picked) return;

    const pickedZone = zoneMap.get(picked.zoneId);
    const pickedZoneName = pickedZone?.name || picked.zoneId;
    const scopeLabel = state.phaseFilter === 1 ? '捷運六站' : '全區';
    const mealLabel = getMealLabelForMinutes(state.minutes);

    selectAndOpenStore(picked.id, {
      focusCamera: true,
      updateHash: true,
      randomMeta: {
        mealLabel,
        openCount: pool.length,
        scopeLabel,
        zoneOnly,
        zoneId: picked.zoneId,
        zoneName: pickedZoneName,
        priceTier,
        category,
      },
    });

    showToast(`🎲 ${mealLabel}抽中「${picked.name}」（${pickedZoneName} · 營業中）`);
  }

  function selectAndOpenStore(
    storeId,
    { focusCamera = true, updateHash = true, instant = false, randomMeta = null } = {}
  ) {
    const store = storeById.get(storeId);
    if (!store) return;

    // Auto-expand to Phase 2 if a Phase 2 store is opened via hash or shortcut
    if (store.phase > state.phaseFilter) {
      state.phaseFilter = 2;
      rebuildPhase({ preserveZone: false, skipFocus: true });
    }

    if (listDrawer.isOpen()) {
      listDrawer.close();
    }

    state.selectedStoreId = store.id;
    state.activeZoneId = store.zoneId;
    if (isBooted) persistLastZone(store.zoneId);
    hud.setActiveZone(store.zoneId);
    world.setSelectedStore(store.id);
    labels.setSelected(store.id);

    if (focusCamera) {
      world.focusStore(store.id, { instant });
    }

    const status =
      state.statusByStoreId.get(store.id) ||
      getStoreStatus(store, state.dayIndex, state.minutes);

    panel.open({
      store,
      zone: zoneMap.get(store.zoneId),
      status,
      dayIndex: state.dayIndex,
      minutes: state.minutes,
      isBookmarked: state.bookmarks.has(store.id),
      isVisited: state.visited.has(store.id),
      note: state.notes[store.id] || '',
      randomMeta,
    });

    listDrawer.updateContext({ selectedStoreId: store.id });
    if (updateHash) setStoreHash(store.slug);
    syncDrawerState();
  }

  function applyTimeUpdate() {
    const activeStores = getActiveStores();
    const period = getDayPeriod(state.minutes);
    const weather = getWeatherForTime(state.dayIndex, state.minutes);

    // Sync day/night editorial theme on <html>
    document.documentElement.dataset.theme = period.isNight ? 'night' : 'day';

    // Compute live status for all active-phase stores
    let openCount = 0;
    const nextMap = new Map();
    for (const store of activeStores) {
      const st = getStoreStatus(store, state.dayIndex, state.minutes);
      nextMap.set(store.id, st);
      if (st.isOpen) openCount += 1;
    }
    state.statusByStoreId = nextMap;

    // Drive 3D street lighting, shop interior glow, weather particles
    world.setTime(state.dayIndex, state.minutes, weather);

    // Update HUD readouts
    hud.updateClockAndStatus({
      dayIndex: state.dayIndex,
      minutes: state.minutes,
      period,
      weather,
      openCount,
      totalCount: activeStores.length,
    });

    // Update floating labels
    labels.updateStatuses(state.statusByStoreId, state.bookmarks, state.visited);
    const visitedInScope = activeStores.filter((s) => state.visited.has(s.id)).length;
    hud.updateVisitedProgress(visitedInScope, activeStores.length);

    // Refresh open drawers in place
    const openStoreId = panel.getOpenStoreId();
    if (openStoreId) {
      panel.refreshTime({
        dayIndex: state.dayIndex,
        minutes: state.minutes,
        status: state.statusByStoreId.get(openStoreId),
      });
    }

    listDrawer.updateContext({
      statusByStoreId: state.statusByStoreId,
      bookmarks: state.bookmarks,
      visited: state.visited,
      selectedStoreId: state.selectedStoreId,
    });

    labelsDirty = true;
  }

  function rebuildPhase({ preserveZone = true, skipFocus = false, instant = false } = {}) {
    const activeZones = getActiveZones();
    const activeStores = getActiveStores();
    const stillHasZone = preserveZone && activeZones.some((z) => z.id === state.activeZoneId);
    const desiredZoneId = stillHasZone ? state.activeZoneId : activeZones[0]?.id;
    worldActiveZoneId = null;

    // If selected store is filtered out by switching to Phase 1, close panel cleanly
    if (state.selectedStoreId) {
      const sel = storeById.get(state.selectedStoreId);
      if (!sel || sel.phase > state.phaseFilter) {
        closeStorePanel({ keepHash: false });
      }
    }

    hud.setPhase(state.phaseFilter, activeZones);
    labels.setData({ zones: activeZones, stores: activeStores });
    listDrawer.setData({ zones: activeZones, stores: activeStores });

    world.buildStreet({
      zones: activeZones,
      stores: activeStores,
      phaseFilter: state.phaseFilter,
    });

    applyTimeUpdate();

    if (state.selectedStoreId) {
      world.setSelectedStore(state.selectedStoreId);
      labels.setSelected(state.selectedStoreId);
    }

    if (!skipFocus && desiredZoneId) {
      state.activeZoneId = desiredZoneId;
      hud.setActiveZone(desiredZoneId);
      world.focusZone(desiredZoneId, { instant });
    }

    labelsDirty = true;
  }

  // Bind 3D World click & camera events
  world.onStoreClick((storeId) => {
    if (storeId) {
      selectAndOpenStore(storeId, { focusCamera: true, updateHash: true });
    }
  });

  world.onZoneClick((zoneId) => {
    if (zoneId) {
      state.activeZoneId = zoneId;
      persistLastZone(zoneId);
      hud.setActiveZone(zoneId);
      world.focusZone(zoneId, { instant: false });
    }
  });

  world.onCameraMove((payload) => {
    labelsDirty = true;
    if (payload?.activeZoneId) {
      worldActiveZoneId = payload.activeZoneId;
      if (isBooted && worldActiveZoneId !== state.activeZoneId) {
        state.activeZoneId = worldActiveZoneId;
        persistLastZone(worldActiveZoneId);
        hud.setActiveZone(worldActiveZoneId);
      }
    }
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      if (hud.isCctvModalOpen()) {
        hud.closeCctvModal();
      } else if (hud.isCriteriaModalOpen()) {
        hud.closeCriteriaModal();
      } else if (panel.isOpen()) {
        closeStorePanel({ keepHash: false });
      } else if (listDrawer.isOpen()) {
        listDrawer.close();
        syncDrawerState();
      }
      return;
    }

    if (!isTyping && e.key === '/') {
      e.preventDefault();
      if (panel.isOpen()) closeStorePanel({ keepHash: false });
      listDrawer.open();
      syncDrawerState();
      listDrawer.focusSearch();
    }
  });

  // Hash routing (#/s/<slug>)
  window.addEventListener('hashchange', () => {
    const slug = parseSlugFromHash();
    if (!slug) {
      if (panel.isOpen()) closeStorePanel({ keepHash: true });
      return;
    }
    const target = storeBySlug.get(slug) || storeById.get(slug);
    if (target && target.id !== state.selectedStoreId) {
      selectAndOpenStore(target.id, { focusCamera: true, updateHash: false });
    }
  });

  // Resize handler
  window.addEventListener('resize', () => {
    world.resize();
    labels.invalidateSizes();
    labelsDirty = true;
  });

  // Initial setup
  hud.setMeta(meta);

  const initialSlug = parseSlugFromHash();
  const deepLinkedStore = initialSlug
    ? storeBySlug.get(initialSlug) || storeById.get(initialSlug)
    : null;

  rebuildPhase({ preserveZone: true, skipFocus: Boolean(deepLinkedStore), instant: true });
  isBooted = true;

  // Non-blocking Live Neighborhood feeds: Open-Meteo real Taipei weather + YouBike 2.0
  const WEATHER_POLL_MS = 15 * 60 * 1000;
  const YOUBIKE_POLL_MS = 2 * 60 * 1000;
  let lastWeatherFetchAt = 0;
  let lastYouBikeFetchAt = 0;

  const refreshLiveWeather = ({ force = false } = {}) => {
    if (!force && document.hidden) return;
    lastWeatherFetchAt = Date.now();
    fetchLiveTaipeiWeather().then((ok) => {
      if (ok) applyTimeUpdate();
    });
  };
  const refreshLiveYouBike = ({ force = false } = {}) => {
    if (!force && document.hidden) return;
    lastYouBikeFetchAt = Date.now();
    fetchLiveYouBike().then((ybMap) => {
      if (ybMap) {
        labels.updateYouBike(ybMap);
        world.setYouBikeData(ybMap);
        labelsDirty = true;
      }
    });
  };
  refreshLiveWeather({ force: true });
  refreshLiveYouBike({ force: true });
  const weatherTimer = setInterval(() => refreshLiveWeather(), WEATHER_POLL_MS);
  const youbikeTimer = setInterval(() => refreshLiveYouBike(), YOUBIKE_POLL_MS);

  const onVisibilityChange = () => {
    if (document.hidden) return;
    const now = Date.now();
    if (now - lastYouBikeFetchAt >= YOUBIKE_POLL_MS) {
      refreshLiveYouBike();
    }
    if (now - lastWeatherFetchAt >= WEATHER_POLL_MS) {
      refreshLiveWeather();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  if (deepLinkedStore) {
    selectAndOpenStore(deepLinkedStore.id, { focusCamera: true, updateHash: false, instant: true });
  }

  // Smooth 60fps label & SVG leader line synchronization loop
  function computeAnchorFingerprint(anchors) {
    if (!anchors) return '';
    let out = '';
    for (const z of anchors.zones || []) {
      out += `${z.id}:${Math.round((z.anchorX ?? z.x ?? 0) * 2)},${Math.round((z.anchorY ?? z.y ?? 0) * 2)},${z.visible ? 1 : 0}|`;
    }
    for (const s of anchors.stores || []) {
      out += `${s.id}:${Math.round((s.anchorX ?? s.x ?? 0) * 2)},${Math.round((s.anchorY ?? s.y ?? 0) * 2)},${s.visible ? 1 : 0}|`;
    }
    return out;
  }

  function syncLabelsFrame() {
    const anchors = world.getProjectedAnchors();
    const fp = computeAnchorFingerprint(anchors);
    if (labelsDirty || fp !== lastAnchorHash) {
      labelsDirty = false;
      lastAnchorHash = fp;
      const drawerOpen = panel.isOpen() || listDrawer.isOpen();
      const { closestZoneId } = labels.render(anchors, { drawerOpen });
      const resolvedZone = worldActiveZoneId || closestZoneId;
      if (resolvedZone && resolvedZone !== state.activeZoneId) {
        state.activeZoneId = resolvedZone;
        hud.setActiveZone(resolvedZone);
      }
    }
    requestAnimationFrame(syncLabelsFrame);
  }
  requestAnimationFrame(syncLabelsFrame);

  // Reveal scene once first render pass settles
  window.__ROOSEVELT_WORLD__ = world;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (loadingEl) loadingEl.classList.add('is-hidden');
    });
  });

  // Cleanup on unload
  window.addEventListener('beforeunload', () => {
    clearInterval(weatherTimer);
    clearInterval(youbikeTimer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    world.dispose();
  });
}

init();
