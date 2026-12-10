/**
 * Searchable & Multi-Facet Filterable Store Directory Drawer (#list-drawer)
 * - Instant search by name, cuisine, signature dish, or tag
 * - Filter pills: 狀態 (全部 / 營業中 / 我的收藏), 區域 (active phase zones), 類型, 價位 ($/$$/$$$)
 * - Defensive rendering: zero blank rows or missing accent colors
 */

const PREFERRED_CATEGORY_ORDER = [
  '早午餐',
  '小吃',
  '麵飯',
  '異國料理',
  '宵夜滷味',
  '甜品點心',
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseWalkMinutes(store) {
  const m = String(store?.nearestExit || '').match(/(\d+)\s*分/);
  return m ? Number(m[1]) : 99;
}

export function createListController({
  el,
  onClose,
  onSelectStore,
  onCopyBackupCode,
  onImportBackupCode,
  onExportBackupJson,
  onImportBackupJson,
}) {
  let isOpen = false;
  let zones = [];
  let stores = [];
  let zoneMap = new Map();
  let statusByStoreId = new Map();
  let bookmarks = new Set();
  let visited = new Set();
  let selectedStoreId = null;
  let pasteRestoreOpen = false;

  const filters = {
    query: '',
    status: 'all', // 'all' | 'open' | 'fav' | 'visited'
    zoneId: 'all',
    category: 'all',
    priceTier: 'all',
    sortByWalk: false,
  };

  let shellBuilt = false;
  let countEl = null;
  let searchInputEl = null;
  let searchClearEl = null;
  let filtersHostEl = null;
  let itemsHostEl = null;

  function ensureShell() {
    if (shellBuilt) return;
    shellBuilt = true;

    el.innerHTML = `
      <div class="drawer-handle" aria-hidden="true"></div>
      <div class="drawer-header">
        <div class="list-header-title-row">
          <div>
            <span class="list-title">店家總覽</span>
            <span class="list-count mono" data-list-count></span>
          </div>
          <button type="button" class="icon-btn" data-list-close aria-label="關閉店家列表">✕</button>
        </div>

        <div class="search-box">
          <span class="search-icon" aria-hidden="true">⌕</span>
          <input
            type="search"
            class="search-input"
            data-list-search
            placeholder="搜尋店名、料理、招牌菜或標籤…"
            autocomplete="off"
          />
          <button type="button" class="search-clear" data-list-search-clear hidden aria-label="清除搜尋">×</button>
        </div>

        <div class="filter-groups" data-list-filters></div>
      </div>

      <div class="drawer-body">
        <div data-list-backup-host></div>
        <div class="store-list-items" data-list-items></div>
      </div>
    `;

    countEl = el.querySelector('[data-list-count]');
    searchInputEl = el.querySelector('[data-list-search]');
    searchClearEl = el.querySelector('[data-list-search-clear]');
    filtersHostEl = el.querySelector('[data-list-filters]');
    itemsHostEl = el.querySelector('[data-list-items]');
    const backupHostEl = el.querySelector('[data-list-backup-host]');

    backupHostEl?.addEventListener('click', (e) => {
      if (e.target.closest('[data-backup-copy]')) {
        onCopyBackupCode?.();
        return;
      }
      if (e.target.closest('[data-backup-toggle-paste]')) {
        pasteRestoreOpen = !pasteRestoreOpen;
        renderBackupCard();
        if (pasteRestoreOpen) {
          backupHostEl.querySelector('[data-backup-paste-input]')?.focus();
        }
        return;
      }
      if (e.target.closest('[data-backup-apply-paste]')) {
        const input = backupHostEl.querySelector('[data-backup-paste-input]');
        const code = input?.value || '';
        const ok = onImportBackupCode?.(code);
        if (ok) {
          pasteRestoreOpen = false;
          renderBackupCard();
        }
        return;
      }
      if (e.target.closest('[data-backup-export-json]')) {
        onExportBackupJson?.();
        return;
      }
      if (e.target.closest('[data-backup-import-json-trigger]')) {
        const fileInput = backupHostEl.querySelector('[data-backup-import-file]');
        if (fileInput) {
          fileInput.value = '';
          fileInput.click();
        }
      }
    });

    backupHostEl?.addEventListener('change', (e) => {
      const fileInput = e.target.closest('[data-backup-import-file]');
      const file = fileInput?.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        onImportBackupJson?.(String(reader.result || ''));
      };
      reader.readAsText(file, 'utf-8');
    });

    el.querySelector('[data-list-close]')?.addEventListener('click', () => {
      onClose?.();
    });

    searchInputEl.addEventListener('input', () => {
      filters.query = searchInputEl.value.trim();
      searchClearEl.hidden = !filters.query;
      renderFilters();
      renderItems();
    });

    searchClearEl.addEventListener('click', () => {
      filters.query = '';
      searchInputEl.value = '';
      searchClearEl.hidden = true;
      searchInputEl.focus();
      renderFilters();
      renderItems();
    });

    filtersHostEl.addEventListener('click', (e) => {
      const resetBtn = e.target.closest('[data-filter-reset]');
      if (resetBtn) {
        resetFilters();
        return;
      }
      const sortBtn = e.target.closest('[data-filter-sort="walk"]');
      if (sortBtn) {
        filters.sortByWalk = !filters.sortByWalk;
        renderFilters();
        renderItems();
        return;
      }
      const chip = e.target.closest('[data-filter-key]');
      if (!chip) return;
      const key = chip.dataset.filterKey;
      const val = chip.dataset.filterVal;
      if (key && val !== undefined) {
        filters[key] = filters[key] === val && val !== 'all' ? 'all' : val;
        renderFilters();
        renderItems();
      }
    });

    itemsHostEl.addEventListener('click', (e) => {
      const resetEmpty = e.target.closest('[data-empty-reset]');
      if (resetEmpty) {
        resetFilters();
        return;
      }
      const card = e.target.closest('[data-store-row]');
      if (!card) return;
      const id = card.dataset.storeRow;
      if (id) onSelectStore?.(id);
    });

    // Mobile swipe-down-to-close on header/handle
    const headerEl = el.querySelector('.drawer-header');
    const handleEl = el.querySelector('.drawer-handle');
    let touchStartY = null;
    const onTouchStart = (e) => {
      if (window.innerWidth > 768) return;
      touchStartY = e.touches?.[0]?.clientY ?? null;
    };
    const onTouchEnd = (e) => {
      if (touchStartY === null || window.innerWidth > 768) return;
      const endY = e.changedTouches?.[0]?.clientY ?? touchStartY;
      if (endY - touchStartY > 56) {
        onClose?.();
      }
      touchStartY = null;
    };
    headerEl?.addEventListener('touchstart', onTouchStart, { passive: true });
    headerEl?.addEventListener('touchend', onTouchEnd, { passive: true });
    handleEl?.addEventListener('touchstart', onTouchStart, { passive: true });
    handleEl?.addEventListener('touchend', onTouchEnd, { passive: true });
  }

  function resetFilters() {
    filters.query = '';
    filters.status = 'all';
    filters.zoneId = 'all';
    filters.category = 'all';
    filters.priceTier = 'all';
    filters.sortByWalk = false;
    if (searchInputEl) searchInputEl.value = '';
    if (searchClearEl) searchClearEl.hidden = true;
    renderFilters();
    renderItems();
  }

  function hasActiveFilter() {
    return (
      filters.query !== '' ||
      filters.status !== 'all' ||
      filters.zoneId !== 'all' ||
      filters.category !== 'all' ||
      filters.priceTier !== 'all' ||
      filters.sortByWalk
    );
  }

  function setData({ zones: nextZones = [], stores: nextStores = [] }) {
    ensureShell();
    zones = nextZones;
    stores = nextStores;
    zoneMap = new Map(zones.map((z) => [z.id, z]));

    // Reset zone filter if active zone is no longer in current phase
    if (filters.zoneId !== 'all' && !zoneMap.has(filters.zoneId)) {
      filters.zoneId = 'all';
    }
    const validCategories = new Set(stores.map((s) => s.category).filter(Boolean));
    if (filters.category !== 'all' && !validCategories.has(filters.category)) {
      filters.category = 'all';
    }

    renderFilters();
    renderItems();
  }

  function updateContext({
    statusByStoreId: nextStatus,
    bookmarks: nextBookmarks,
    visited: nextVisited,
    selectedStoreId: nextSelected,
  }) {
    if (nextStatus) statusByStoreId = nextStatus;
    if (nextBookmarks) bookmarks = nextBookmarks;
    if (nextVisited) visited = nextVisited;
    if (nextSelected !== undefined) selectedStoreId = nextSelected;
    if (shellBuilt) {
      renderFilters();
      renderItems();
    }
  }

  function getFilteredStores() {
    const q = filters.query.toLowerCase();

    return stores.filter((store) => {
      if (!store || !store.id) return false;

      if (filters.status === 'open') {
        const st = statusByStoreId.get(store.id);
        if (!st?.isOpen) return false;
      } else if (filters.status === 'fav') {
        if (!bookmarks.has(store.id)) return false;
      } else if (filters.status === 'visited') {
        if (!visited.has(store.id)) return false;
      }

      if (filters.zoneId !== 'all' && store.zoneId !== filters.zoneId) {
        return false;
      }

      if (filters.category !== 'all' && store.category !== filters.category) {
        return false;
      }

      if (filters.priceTier !== 'all' && store.priceTier !== filters.priceTier) {
        return false;
      }

      if (q) {
        const haystack = [
          store.name,
          store.enName,
          store.cuisine,
          store.category,
          store.address,
          store.nearestExit,
          zoneMap.get(store.zoneId)?.name,
          ...(Array.isArray(store.signatureDishes) ? store.signatureDishes : []),
          ...(Array.isArray(store.tags) ? store.tags : []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }

  function renderFilters() {
    if (!filtersHostEl) return;

    const presentCategories = new Set(stores.map((s) => s.category).filter(Boolean));
    const categories = [
      ...PREFERRED_CATEGORY_ORDER.filter((cat) => presentCategories.has(cat)),
      ...Array.from(presentCategories).filter((cat) => !PREFERRED_CATEGORY_ORDER.includes(cat)),
    ];
    const priceTiers = ['$', '$$', '$$$'].filter((tier) =>
      stores.some((s) => s.priceTier === tier)
    );
    const favCount = stores.filter((s) => bookmarks.has(s.id)).length;
    const visitedCount = stores.filter((s) => visited.has(s.id)).length;

    const chipHtml = (key, val, label) => {
      const active = filters[key] === val;
      return `<button type="button" class="filter-chip ${active ? 'active' : ''}" data-filter-key="${key}" data-filter-val="${escapeHtml(val)}">${escapeHtml(label)}</button>`;
    };

    const activeZoneName =
      filters.zoneId !== 'all' ? zoneMap.get(filters.zoneId)?.name || filters.zoneId : '';

    filtersHostEl.innerHTML = `
      <div class="filter-row">
        <span class="filter-label">狀態</span>
        ${chipHtml('status', 'all', '全部')}
        ${chipHtml('status', 'open', '營業中')}
        ${chipHtml('status', 'fav', `我的收藏${favCount > 0 ? ` (${favCount})` : ''}`)}
        ${chipHtml('status', 'visited', `已吃過${visitedCount > 0 ? ` (${visitedCount})` : ''}`)}
        ${hasActiveFilter() ? `<button type="button" class="filter-reset-btn" data-filter-reset>重設</button>` : ''}
      </div>
      <div class="filter-row">
        <span class="filter-label">區域</span>
        ${chipHtml('zoneId', 'all', '全部')}
        ${zones.map((z) => chipHtml('zoneId', z.id, z.name || z.id)).join('')}
      </div>
      <div class="filter-row">
        <span class="filter-label">類型</span>
        ${chipHtml('category', 'all', '全部')}
        ${categories.map((cat) => chipHtml('category', cat, cat)).join('')}
      </div>
      <div class="filter-row">
        <span class="filter-label">價位</span>
        ${priceTiers.length > 0 ? `${chipHtml('priceTier', 'all', '全部')}${priceTiers.map((tier) => chipHtml('priceTier', tier, tier)).join('')}` : ''}
        <button
          type="button"
          class="filter-chip filter-chip-walk ${filters.sortByWalk ? 'active' : ''}"
          data-filter-sort="walk"
          aria-pressed="${filters.sortByWalk ? 'true' : 'false'}"
          title="依離該站／該校步行分鐘數由近到遠排序"
        >🚶 離站最近</button>
      </div>
      ${
        filters.sortByWalk
          ? `<div class="list-sort-hint">${
              activeZoneName
                ? `依離「${escapeHtml(activeZoneName)}」步行距離由近到遠排序`
                : '依離站／校園步行距離由近到遠排序'
            }</div>`
          : ''
      }
    `;
  }

  function renderBackupCard() {
    const backupHostEl = el.querySelector('[data-list-backup-host]');
    if (!backupHostEl) return;

    const showBackup = filters.status === 'visited' || filters.status === 'fav';
    if (!showBackup) {
      backupHostEl.innerHTML = '';
      backupHostEl.hidden = true;
      return;
    }

    backupHostEl.hidden = false;
    backupHostEl.innerHTML = `
      <section class="tier1-backup-card" aria-label="本機資料備份與還原">
        <div class="tier1-backup-head">
          <span class="tier1-backup-title">本機資料備份與還原</span>
          <span class="tier1-backup-badge mono">v2</span>
        </div>
        <div class="tier1-backup-actions">
          <button type="button" class="backup-btn" data-backup-copy>📋 複製備份碼</button>
          <button type="button" class="backup-btn ${pasteRestoreOpen ? 'active' : ''}" data-backup-toggle-paste aria-expanded="${pasteRestoreOpen ? 'true' : 'false'}">📥 貼上還原</button>
          <button type="button" class="backup-btn" data-backup-export-json>💾 匯出 JSON</button>
          <button type="button" class="backup-btn" data-backup-import-json-trigger>📂 匯入 JSON</button>
          <input type="file" accept=".json,application/json" data-backup-import-file hidden />
        </div>
        ${
          pasteRestoreOpen
            ? `
          <div class="tier1-paste-row">
            <input
              type="text"
              class="tier1-paste-input mono"
              data-backup-paste-input
              placeholder="貼上 EB2:... 備份碼"
              autocomplete="off"
              spellcheck="false"
            />
            <button type="button" class="backup-btn backup-btn-primary" data-backup-apply-paste>還原</button>
          </div>
        `
            : ''
        }
        <p class="tier1-backup-note">🔒 資料存於本機瀏覽器（零帳號、不追蹤），換手機前可複製備份碼或下載 JSON。</p>
      </section>
    `;
  }

  function renderItems() {
    if (!itemsHostEl || !countEl) return;
    renderBackupCard();

    const filtered = getFilteredStores();
    const sorted = [...filtered].sort((a, b) => {
      if (filters.sortByWalk) {
        const wa = parseWalkMinutes(a);
        const wb = parseWalkMinutes(b);
        if (wa !== wb) return wa - wb;
      }
      const aOpen = statusByStoreId.get(a.id)?.isOpen ? 1 : 0;
      const bOpen = statusByStoreId.get(b.id)?.isOpen ? 1 : 0;
      if (aOpen !== bOpen) return bOpen - aOpen;
      return 0;
    });

    countEl.textContent = `${sorted.length} / ${stores.length} 家`;

    if (sorted.length === 0) {
      itemsHostEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-emoji" aria-hidden="true">🍜</div>
          <div>沒有符合目前篩選條件的店家</div>
          <button type="button" class="pill-btn pill-btn-sm" data-empty-reset>清除全部篩選</button>
        </div>
      `;
      return;
    }

    itemsHostEl.innerHTML = sorted
      .map((store) => {
        const zone = zoneMap.get(store.zoneId);
        const accent = store.accentColor || zone?.accentColor || '#c9a227';
        const name = store.name || '未命名店家';
        const st = statusByStoreId.get(store.id) || {
          isOpen: false,
          label: '休息中',
          nextText: '今日公休',
          closesSoon: false,
        };
        const stKind = st.isOpen ? (st.closesSoon ? 'soon' : 'open') : 'closed';
        const stLabel = st.isOpen ? (st.closesSoon ? '即將打烊' : '營業中') : '休息中';
        const isFav = bookmarks.has(store.id);
        const isVisited = visited.has(store.id);
        const isSel = store.id === selectedStoreId;
        const qt = store.queueTip || null;
        const qtBadge = qt
          ? `<span class="list-card-queue is-${escapeHtml(qt.level || 'high')}">${qt.level === 'fast' ? '⚡ 翻桌快' : '🔥 易排隊'}</span>`
          : '';
        const rating = Number.isFinite(Number(store.rating)) ? Number(store.rating).toFixed(1) : '4.4';
        const walkMins = parseWalkMinutes(store);
        const walkChip =
          walkMins < 99
            ? `<span class="store-row-walk mono" title="${escapeHtml(store.nearestExit || '')}">🚶 ${walkMins} 分</span>`
            : '';
        const dishes = Array.isArray(store.signatureDishes) ? store.signatureDishes.slice(0, 2) : [];

        return `
          <button type="button" class="store-row-card ${isSel ? 'is-selected' : ''}" data-store-row="${escapeHtml(store.id)}" data-walk-minutes="${walkMins}">
            <span class="store-row-accent" style="background:${escapeHtml(accent)}"></span>
            <span class="store-row-content">
              <span class="store-row-top">
                <span class="store-row-name">${isFav ? '<span style="color:var(--bookmark-red)">♥ </span>' : ''}${escapeHtml(name)} ${qtBadge} ${isVisited ? '<span class="list-card-visited">✓ 已吃過</span>' : ''}</span>
                <span class="store-row-rating mono"><span style="color:var(--accent-brand)">★</span> ${escapeHtml(rating)}</span>
              </span>
              <span class="store-row-meta">
                <span class="store-row-status ${stKind}">
                  <span class="status-dot ${stKind}"></span>
                  <span>${escapeHtml(stLabel)}</span>
                </span>
                ${st.nextText ? `<span class="mono">· ${escapeHtml(st.nextText)}</span>` : ''}
                <span>· ${escapeHtml(zone?.name || store.zoneId || '羅斯福路')}</span>
                <span>· ${escapeHtml(store.category || '美食')}</span>
                <span class="mono">· ${escapeHtml(store.priceTier || '$')}</span>
                ${walkChip}
              </span>
              ${
                dishes.length > 0
                  ? `<span class="store-row-dishes">
                      ${dishes
                        .map((d) => `<span class="store-row-dish-chip">${escapeHtml(d)}</span>`)
                        .join('')}
                    </span>`
                  : ''
              }
            </span>
          </button>
        `;
      })
      .join('');
  }

  function open(preset = null) {
    ensureShell();
    if (preset) {
      if (preset.status !== undefined) {
        filters.status = ['all', 'open', 'fav', 'visited'].includes(preset.status)
          ? preset.status
          : 'all';
      }
      if (preset.zoneId !== undefined) {
        filters.zoneId = zoneMap.has(preset.zoneId) ? preset.zoneId : 'all';
      }
      if (preset.query !== undefined) {
        filters.query = String(preset.query || '').trim();
        if (searchInputEl) searchInputEl.value = filters.query;
        if (searchClearEl) searchClearEl.hidden = !filters.query;
      }
    }
    isOpen = true;
    renderFilters();
    renderItems();
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
  }

  function close() {
    isOpen = false;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  function focusSearch() {
    if (searchInputEl) searchInputEl.focus();
  }

  return {
    setData,
    updateContext,
    open,
    close,
    focusSearch,
    isOpen: () => isOpen,
  };
}
