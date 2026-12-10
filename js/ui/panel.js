/**
 * Store Detail Slide Drawer / Mobile Bottom Sheet (#panel)
 * - Editorial Neo-brutalist card with inline SVG dish illustrations (zero broken images)
 * - Live open/closed status & 7-day hours table synced to the simulated clock
 * - LocalStorage bookmarks & personal tasting memo
 */

import { DAYS, DAY_LABELS, formatTime, formatHoursIntervals } from '../core/clock.js';

// 店家異動回報目標連結（預設為 GitHub Issue 預填；未來可隨時替換為 Google Form 預填 URL）
const REPORT_FORM_URL = 'https://github.com/mimieiei/roosevelt-food-street/issues/new';

function buildReportStoreUrl(store, zoneName) {
  const title = `[回報異動] ${store?.name || '未命名店家'} (${store?.id || 'unknown'})`;
  const body = [
    '### 店家資訊',
    `- **店名**：${store?.name || ''}`,
    `- **店家 ID**：\`${store?.id || ''}\``,
    `- **所在區域**：${zoneName || store?.zoneId || ''}`,
    `- **目前地址**：${store?.address || ''}`,
    '',
    '### 異動類型（請勾選）',
    '- [ ] 已永久歇業',
    '- [ ] 營業時間／公休日異動',
    '- [ ] 地址搬遷',
    '- [ ] 其他補充說明',
    '',
    '### 補充說明（選填，可貼上最新營業時間或 Google Maps 連結）',
    '',
  ].join('\n');
  const params = new URLSearchParams({ title, body });
  return `${REPORT_FORM_URL}?${params.toString()}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getDishIllustrationSvg(category, index, accentColor) {
  const fill = accentColor || '#c9a227';
  const variant = (index % 3);
  const cat = String(category || '');

  if (cat.includes('甜品') || cat.includes('點心') || cat.includes('甜點')) {
    if (variant === 1) {
      // Pastry / cake slice
      return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path d="M5 17L15 8l8 9H5Z" fill="${escapeHtml(fill)}" fill-opacity="0.35" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
        <rect x="5" y="17" width="18" height="6" rx="1.5" fill="var(--surface-card)" stroke="currentColor" stroke-width="1.6"/>
        <circle cx="15" cy="7.5" r="2" fill="#d94343" stroke="currentColor" stroke-width="1.4"/>
      </svg>`;
    }
    // Taiwanese sweet soup / shaved ice dessert bowl
    return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M5 14.5h18a8 8 0 0 1-8 8h-2a8 8 0 0 1-8-8Z" fill="${escapeHtml(fill)}" fill-opacity="0.32" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
      <circle cx="10.5" cy="12" r="2" fill="${escapeHtml(fill)}" fill-opacity="0.55" stroke="currentColor" stroke-width="1.3"/>
      <circle cx="14.5" cy="11" r="2.2" fill="var(--surface-card)" stroke="currentColor" stroke-width="1.3"/>
      <path d="M18 12.5l4-5.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`;
  }

  if (cat.includes('麵') || cat.includes('飯')) {
    // Noodle / Rice bowl with chopsticks
    return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M4.5 14h19a8.5 8.5 0 0 1-8.5 8.5h-2A8.5 8.5 0 0 1 4.5 14Z" fill="${escapeHtml(fill)}" fill-opacity="0.32" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M9.5 22.5h9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M12 11l9-5M15 11.5l8-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`;
  }

  if (cat.includes('宵夜') || cat.includes('滷味') || cat.includes('小吃')) {
    if (variant === 1) {
      // Skewer / snack
      return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path d="M6 22L22 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="11.5" cy="16.5" r="3" fill="${escapeHtml(fill)}" fill-opacity="0.45" stroke="currentColor" stroke-width="1.5"/>
        <rect x="14.2" y="9.2" width="5" height="5" rx="1.2" transform="rotate(-45 14.2 9.2)" fill="var(--surface-card)" stroke="currentColor" stroke-width="1.5"/>
      </svg>`;
    }
    // Dumpling / Bao steamer
    return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M6 19c0-5 3.4-9 8-9s8 4 8 9H6Z" fill="${escapeHtml(fill)}" fill-opacity="0.32" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M11 10.5c1 1.5 5 1.5 6 0M5 22h18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`;
  }

  // Bistro / Brunch / International plate
  return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <circle cx="14" cy="14.5" r="8.5" fill="${escapeHtml(fill)}" fill-opacity="0.28" stroke="currentColor" stroke-width="1.6"/>
    <circle cx="14" cy="14.5" r="4.8" fill="var(--surface-card)" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.5 2"/>
    <path d="M12.5 14.5h3M14 13v3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`;
}

export function createPanelController({
  el,
  onClose,
  onToggleBookmark,
  onToggleVisited,
  onSaveNote,
  onTagClick,
  onCopyLink,
  onRerollRandom,
}) {
  let currentStore = null;
  let currentZone = null;
  let isOpen = false;
  let saveTimer = null;
  let pendingSave = null;

  const displayDayOrder = [1, 2, 3, 4, 5, 6, 0];

  function flushPendingNoteSave() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (pendingSave) {
      const { storeId, value } = pendingSave;
      pendingSave = null;
      onSaveNote?.(storeId, value);
    }
  }

  function open({
    store,
    zone,
    status,
    dayIndex,
    minutes,
    isBookmarked,
    isVisited = false,
    note,
    randomMeta = null,
  }) {
    if (!store) return;
    flushPendingNoteSave();
    currentStore = store;
    currentZone = zone || null;
    isOpen = true;

    const accent = store.accentColor || zone?.accentColor || '#c9a227';
    const zoneColor = zone?.accentColor || (store.phase === 1 ? '#008659' : '#2b5b84');
    const zoneName = zone?.name || store.zoneId || '羅斯福路';
    const ratingStr = Number.isFinite(Number(store.rating)) ? Number(store.rating).toFixed(1) : '4.4';
    const reviewStr = store.reviewCount ? `(${store.reviewCount})` : '';
    const dishes = Array.isArray(store.signatureDishes) && store.signatureDishes.length > 0
      ? store.signatureDishes
      : ['招牌人氣料理'];
    const tags = Array.isArray(store.tags) ? store.tags.filter(Boolean) : [];
    const mapsQuery = encodeURIComponent(
      store.googleMapsQuery || `${store.name || ''} ${store.address || '台北市羅斯福路'}`.trim()
    );
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;
    const photosUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${store.name || ''} 台北 美食`)}`;
    const reportUrl = buildReportStoreUrl(store, zoneName);
    const cleanPhone = String(store.phone || '').trim();
    const telHref = cleanPhone ? `tel:${cleanPhone.replace(/[^+\d]/g, '')}` : '';

    const statusKind = status?.isOpen ? (status.closesSoon ? 'soon' : 'open') : 'closed';
    const statusLabel = status?.isOpen ? (status.closesSoon ? '即將打烊' : '營業中') : '休息中';
    const nextText = status?.nextText || (status?.isOpen ? '營業中' : '今日公休');
    const simClockText = `${DAY_LABELS[dayIndex] || '週一'} ${formatTime(minutes)}`;

    el.innerHTML = `
      <div class="drawer-handle" aria-hidden="true"></div>
      <div class="drawer-accent-strip" style="background:${escapeHtml(accent)}"></div>

      <div class="drawer-header">
        <div class="drawer-header-top">
          <div class="drawer-badges">
            <span class="mini-badge">
              <span class="mini-badge-dot" style="background:${escapeHtml(zoneColor)}"></span>
              <span>${escapeHtml(zoneName)}</span>
            </span>
            <span class="mini-badge">${escapeHtml(store.category || '在地美食')}</span>
            <span class="mini-badge mono">${escapeHtml(store.priceTier || '$')}</span>
          </div>

          <div class="drawer-header-actions">
            <button
              type="button"
              class="icon-btn ${isVisited ? 'is-visited' : ''}"
              data-panel-visited
              aria-pressed="${isVisited ? 'true' : 'false'}"
              title="${isVisited ? '已吃過打卡（點擊取消）' : '標記已吃過'}"
              aria-label="${isVisited ? '取消已吃過打卡' : '標記已吃過'}"
            >✓</button>
            <button
              type="button"
              class="icon-btn ${isBookmarked ? 'is-fav' : ''}"
              data-panel-fav
              aria-pressed="${isBookmarked ? 'true' : 'false'}"
              title="${isBookmarked ? '取消收藏' : '加入收藏'}"
              aria-label="${isBookmarked ? '取消收藏' : '加入收藏'}"
            >${isBookmarked ? '♥' : '♡'}</button>
            <button type="button" class="icon-btn" data-panel-close aria-label="關閉店家資訊">✕</button>
          </div>
        </div>

        <h2 class="store-title-main">${escapeHtml(store.name || '未命名店家')}</h2>
        ${store.enName ? `<p class="store-title-en mono">${escapeHtml(store.enName)}</p>` : ''}

        <div class="store-meta-row">
          <span class="rating-chip mono">
            <span class="rating-star" aria-hidden="true">★</span>
            <span>${escapeHtml(ratingStr)}</span>
            ${reviewStr ? `<span style="color:var(--ink-muted);font-weight:400">${escapeHtml(reviewStr)}</span>` : ''}
          </span>
          ${store.cuisine ? `<span>· ${escapeHtml(store.cuisine)}</span>` : ''}
          ${store.priceRange ? `<span class="mono">· ${escapeHtml(store.priceRange)}</span>` : ''}
        </div>

        <div class="status-banner ${statusKind}" data-panel-status-banner>
          <div class="status-banner-left">
            <span class="status-dot ${statusKind}" data-panel-status-dot></span>
            <span data-panel-status-label>${escapeHtml(statusLabel)}</span>
            <span style="font-weight:400;font-size:11.5px;color:var(--ink-muted)" class="mono" data-panel-sim-clock>(${escapeHtml(simClockText)})</span>
          </div>
          <span class="status-banner-next mono" data-panel-next-text>${escapeHtml(nextText)}</span>
        </div>
        ${
          store.queueTip
            ? `
          <div class="queue-tip-bar is-${escapeHtml(store.queueTip.level || 'high')}">
            <span class="queue-tip-badge">${store.queueTip.level === 'fast' ? '⚡' : '🔥'} ${escapeHtml(store.queueTip.label || '排隊提示')}</span>
            <span class="queue-tip-text">${escapeHtml(store.queueTip.tip || '')}</span>
          </div>
        `
            : ''
        }
      </div>

      <div class="drawer-body">
        ${
          randomMeta
            ? `
          <section class="random-pick-banner" aria-label="隨機推薦控制">
            <div class="random-pick-info">
              <div class="random-pick-title">
                <span aria-hidden="true">🎲</span>
                <span>${escapeHtml(randomMeta.mealLabel || '這餐')}隨機推薦</span>
              </div>
              <div class="random-pick-sub mono">
                ${
                  randomMeta.zoneOnly
                    ? `僅抽「${escapeHtml(randomMeta.zoneName)}」· ${randomMeta.openCount} 家營業中`
                    : `${escapeHtml(randomMeta.scopeLabel)} · ${randomMeta.openCount} 家營業中`
                }
              </div>
            </div>
            <div class="random-pick-actions">
              <button
                type="button"
                class="random-scope-btn ${randomMeta.zoneOnly ? 'active' : ''}"
                data-panel-random-scope
                title="${randomMeta.zoneOnly ? '切換為全範圍隨機抽' : `只從${escapeHtml(randomMeta.zoneName)}營業中店家抽`}"
              >${randomMeta.zoneOnly ? '改抽全區' : `只抽${escapeHtml(randomMeta.zoneName)}`}</button>
              <button type="button" class="random-reroll-btn" data-panel-random-reroll>
                <span aria-hidden="true">🎲</span>
                <span>再抽一家</span>
              </button>
            </div>
            <div class="random-pick-filters" aria-label="隨機抽籤條件">
              <div class="random-filter-group">
                ${[
                  ['all', '價位不限'],
                  ['$', '$'],
                  ['$$', '$$'],
                  ['$$$', '$$$'],
                ]
                  .map(
                    ([val, label]) =>
                      `<button type="button" class="random-chip ${(randomMeta.priceTier || 'all') === val ? 'active' : ''}" data-random-price="${escapeHtml(val)}">${escapeHtml(label)}</button>`
                  )
                  .join('')}
              </div>
              <span class="random-filter-sep" aria-hidden="true"></span>
              <div class="random-filter-group">
                ${[
                  ['all', '全部類型'],
                  ['麵飯', '麵飯'],
                  ['異國料理', '異國'],
                  ['小吃', '小吃'],
                ]
                  .map(
                    ([val, label]) =>
                      `<button type="button" class="random-chip ${(randomMeta.category || 'all') === val ? 'active' : ''}" data-random-cat="${escapeHtml(val)}">${escapeHtml(label)}</button>`
                  )
                  .join('')}
              </div>
            </div>
          </section>
        `
            : ''
        }
        ${
          store.selectionReason
            ? `
          <section class="editorial-reason" style="border-left-color:${escapeHtml(accent)}">
            <div class="editorial-reason-label">
              <span style="color:var(--accent-brand)" aria-hidden="true">★</span>
              <span>入選理由</span>
            </div>
            <p class="editorial-reason-text">${escapeHtml(store.selectionReason)}</p>
          </section>
        `
            : ''
        }

        <section>
          <h3 class="panel-section-title">
            <span>招牌必點</span>
            ${store.priceRange ? `<span class="mono" style="font-weight:500">${escapeHtml(store.priceRange)}</span>` : ''}
          </h3>
          <div class="dish-grid">
            ${dishes
              .map(
                (dish, idx) => `
              <div class="dish-card">
                <div class="dish-card-top">
                  <span class="dish-index mono">0${idx + 1}</span>
                  <span class="dish-art">${getDishIllustrationSvg(store.category, idx, accent)}</span>
                </div>
                <div class="dish-name">${escapeHtml(dish)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </section>

        <section class="action-row">
          <a
            class="action-link primary"
            href="${escapeHtml(mapsUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            title="開啟 Google Maps 查看路線與「熱門時段」即時排隊人潮"
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M10 2.5a5.5 5.5 0 0 0-5.5 5.5c0 4 5.5 9.5 5.5 9.5s5.5-5.5 5.5-9.5A5.5 5.5 0 0 0 10 2.5Z" stroke="currentColor" stroke-width="1.7"/>
              <circle cx="10" cy="8" r="2" fill="currentColor"/>
            </svg>
            <span>Google Maps・看即時人潮</span>
          </a>
          ${
            telHref
              ? `
            <a class="action-link" href="${escapeHtml(telHref)}">
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M5.5 3.5h2.6l1.2 3.2-1.7 1.2a9.2 9.2 0 0 0 4.5 4.5l1.2-1.7 3.2 1.2v2.6a1.5 1.5 0 0 1-1.5 1.5C8.5 16 4 11.5 4 5a1.5 1.5 0 0 1 1.5-1.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
              </svg>
              <span class="mono">${escapeHtml(cleanPhone)}</span>
            </a>
          `
              : ''
          }
          <a class="action-link" href="${escapeHtml(photosUrl)}" target="_blank" rel="noopener noreferrer" style="flex:0 1 auto">
            <span aria-hidden="true">📷</span>
            <span>看實拍</span>
          </a>
          <button type="button" class="action-link" data-panel-copy-link style="flex:0 1 auto">
            <span>複製連結</span>
          </button>
        </section>

        ${
          store.description
            ? `
          <section>
            <h3 class="panel-section-title"><span>店家簡介</span></h3>
            <p class="store-description">${escapeHtml(store.description)}</p>
            ${
              tags.length > 0
                ? `<div class="tag-list">
                    ${tags
                      .map(
                        (tag) =>
                          `<button type="button" class="tag-chip" data-panel-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </section>
        `
            : ''
        }

        <section>
          <h3 class="panel-section-title"><span>地點與交通</span></h3>
          <div class="info-box">
            <div class="info-row">
              <span class="info-icon" aria-hidden="true">📍</span>
              <span class="selectable-text">${escapeHtml(store.address || '台北市大安區／中正區羅斯福路周邊')}</span>
            </div>
            ${
              store.nearestExit
                ? `
              <div class="info-row">
                <span class="info-icon" aria-hidden="true">🚇</span>
                <span>${escapeHtml(store.nearestExit)}</span>
              </div>
            `
                : ''
            }
          </div>
        </section>

        <section>
          <h3 class="panel-section-title"><span>每週營業時間</span></h3>
          <table class="hours-table" data-panel-hours-table>
            <tbody>
              ${displayDayOrder
                .map((idx) => {
                  const key = DAYS[idx];
                  const intervals = store.hours?.[key] || [];
                  const formatted = formatHoursIntervals(intervals);
                  const isClosedDay = !Array.isArray(intervals) || intervals.length === 0;
                  const isToday = idx === dayIndex;
                  return `
                    <tr data-day-row="${idx}" class="${isToday ? 'is-today' : ''} ${isClosedDay ? 'is-closed-day' : ''}">
                      <td>${escapeHtml(DAY_LABELS[idx])}${isToday ? ' ·' : ''}</td>
                      <td class="mono">${escapeHtml(formatted)}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </section>

        <section>
          <h3 class="panel-section-title"><span>我的吃貨筆記（儲存在本機）</span></h3>
          <div class="memo-card">
            <div class="memo-top">
              <button
                type="button"
                class="memo-fav-btn ${isBookmarked ? 'is-fav' : ''}"
                data-panel-fav-inline
              >${isBookmarked ? '♥ 已收藏到口袋名單' : '♡ 加入收藏名單'}</button>
              <span class="memo-saved-hint mono" data-memo-saved></span>
            </div>
            <textarea
              class="memo-textarea"
              data-panel-memo
              placeholder="記錄必點口味、排隊小撇步或下次想試的餐點…"
            >${escapeHtml(note || '')}</textarea>
          </div>
        </section>

        <section class="store-report-row">
          <a
            class="store-report-link"
            href="${escapeHtml(reportUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            data-panel-report-issue
          >
            <span aria-hidden="true">🛠</span>
            <span>回報歇業／時段異動</span>
          </a>
        </section>
      </div>
    `;

    // Wire events inside panel
    el.querySelector('[data-panel-close]')?.addEventListener('click', () => {
      onClose?.();
    });

    const handleFavClick = () => {
      if (!currentStore) return;
      const nextFav = onToggleBookmark?.(currentStore.id);
      syncBookmarkUI(Boolean(nextFav));
    };

    el.querySelector('[data-panel-fav]')?.addEventListener('click', handleFavClick);
    el.querySelector('[data-panel-fav-inline]')?.addEventListener('click', handleFavClick);

    el.querySelector('[data-panel-visited]')?.addEventListener('click', () => {
      if (!currentStore) return;
      const nextVisited = onToggleVisited?.(currentStore.id);
      syncVisitedUI(Boolean(nextVisited));
    });

    el.querySelector('[data-panel-copy-link]')?.addEventListener('click', () => {
      if (currentStore) onCopyLink?.(currentStore);
    });

    el.querySelector('[data-panel-random-reroll]')?.addEventListener('click', () => {
      onRerollRandom?.({
        zoneOnly: Boolean(randomMeta?.zoneOnly),
        targetZoneId: randomMeta?.zoneId || currentStore?.zoneId || null,
        priceTier: randomMeta?.priceTier || 'all',
        category: randomMeta?.category || 'all',
        skipCurrent: true,
      });
    });

    el.querySelector('[data-panel-random-scope]')?.addEventListener('click', () => {
      const nextZoneOnly = !randomMeta?.zoneOnly;
      onRerollRandom?.({
        zoneOnly: nextZoneOnly,
        targetZoneId: randomMeta?.zoneId || currentStore?.zoneId || null,
        priceTier: randomMeta?.priceTier || 'all',
        category: randomMeta?.category || 'all',
        skipCurrent: false,
      });
    });

    for (const pBtn of el.querySelectorAll('[data-random-price]')) {
      pBtn.addEventListener('click', () => {
        onRerollRandom?.({
          zoneOnly: Boolean(randomMeta?.zoneOnly),
          targetZoneId: randomMeta?.zoneId || currentStore?.zoneId || null,
          priceTier: pBtn.dataset.randomPrice || 'all',
          category: randomMeta?.category || 'all',
          skipCurrent: false,
        });
      });
    }

    for (const cBtn of el.querySelectorAll('[data-random-cat]')) {
      cBtn.addEventListener('click', () => {
        onRerollRandom?.({
          zoneOnly: Boolean(randomMeta?.zoneOnly),
          targetZoneId: randomMeta?.zoneId || currentStore?.zoneId || null,
          priceTier: randomMeta?.priceTier || 'all',
          category: cBtn.dataset.randomCat || 'all',
          skipCurrent: false,
        });
      });
    }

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

    for (const tagBtn of el.querySelectorAll('[data-panel-tag]')) {
      tagBtn.addEventListener('click', () => {
        const tag = tagBtn.dataset.panelTag;
        if (tag) onTagClick?.(tag);
      });
    }

    const memoInput = el.querySelector('[data-panel-memo]');
    const savedHint = el.querySelector('[data-memo-saved]');
    if (memoInput) {
      const storeId = store.id;
      memoInput.addEventListener('input', () => {
        const val = memoInput.value;
        pendingSave = { storeId, value: val };
        if (saveTimer) clearTimeout(saveTimer);
        if (savedHint) savedHint.textContent = '儲存中…';
        saveTimer = setTimeout(() => {
          flushPendingNoteSave();
          if (currentStore?.id === storeId && savedHint) {
            savedHint.textContent = '已儲存在本機 ✓';
          }
        }, 220);
      });
    }

    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    const bodyEl = el.querySelector('.drawer-body');
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  function syncVisitedUI(isVis) {
    const btn = el.querySelector('[data-panel-visited]');
    if (btn) {
      btn.classList.toggle('is-visited', isVis);
      btn.setAttribute('aria-pressed', String(isVis));
      btn.title = isVis ? '已吃過打卡（點擊取消）' : '標記已吃過';
      btn.setAttribute('aria-label', isVis ? '取消已吃過打卡' : '標記已吃過');
    }
  }

  function syncBookmarkUI(isFav) {
    const topBtn = el.querySelector('[data-panel-fav]');
    if (topBtn) {
      topBtn.classList.toggle('is-fav', isFav);
      topBtn.setAttribute('aria-pressed', String(isFav));
      topBtn.textContent = isFav ? '♥' : '♡';
      topBtn.title = isFav ? '取消收藏' : '加入收藏';
    }
    const inlineBtn = el.querySelector('[data-panel-fav-inline]');
    if (inlineBtn) {
      inlineBtn.classList.toggle('is-fav', isFav);
      inlineBtn.textContent = isFav ? '♥ 已收藏到口袋名單' : '♡ 加入收藏名單';
    }
  }

  function refreshTime({ dayIndex, minutes, status }) {
    if (!isOpen || !currentStore) return;
    const statusKind = status?.isOpen ? (status.closesSoon ? 'soon' : 'open') : 'closed';
    const statusLabel = status?.isOpen ? (status.closesSoon ? '即將打烊' : '營業中') : '休息中';
    const nextText = status?.nextText || (status?.isOpen ? '營業中' : '今日公休');

    const banner = el.querySelector('[data-panel-status-banner]');
    const dot = el.querySelector('[data-panel-status-dot]');
    const labelEl = el.querySelector('[data-panel-status-label]');
    const nextEl = el.querySelector('[data-panel-next-text]');
    const simClock = el.querySelector('[data-panel-sim-clock]');

    if (banner) banner.className = `status-banner ${statusKind}`;
    if (dot) dot.className = `status-dot ${statusKind}`;
    if (labelEl) labelEl.textContent = statusLabel;
    if (nextEl) nextEl.textContent = nextText;
    if (simClock) simClock.textContent = `(${DAY_LABELS[dayIndex] || '週一'} ${formatTime(minutes)})`;

    const rows = el.querySelectorAll('[data-day-row]');
    for (const row of rows) {
      const idx = Number(row.dataset.dayRow);
      const isToday = idx === dayIndex;
      row.classList.toggle('is-today', isToday);
      const firstTd = row.querySelector('td');
      if (firstTd) {
        firstTd.textContent = `${DAY_LABELS[idx]}${isToday ? ' ·' : ''}`;
      }
    }
  }

  function syncUserState({ isBookmarked, isVisited, note } = {}) {
    if (!isOpen || !currentStore) return;
    if (typeof isBookmarked === 'boolean') syncBookmarkUI(isBookmarked);
    if (typeof isVisited === 'boolean') syncVisitedUI(isVisited);
    if (typeof note === 'string') {
      const memoInput = el.querySelector('[data-panel-memo]');
      if (memoInput && document.activeElement !== memoInput) {
        memoInput.value = note;
      }
    }
  }

  function close() {
    flushPendingNoteSave();
    isOpen = false;
    currentStore = null;
    currentZone = null;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  function getOpenStoreId() {
    return isOpen && currentStore ? currentStore.id : null;
  }

  return {
    open,
    close,
    refreshTime,
    syncBookmarkUI,
    syncUserState,
    getOpenStoreId,
    isOpen: () => isOpen,
  };
}
