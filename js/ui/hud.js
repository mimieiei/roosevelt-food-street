/**
 * Top & Bottom Editorial HUD + Selection Criteria Modal Controller
 */

import { DAYS, DAY_LABELS, formatTime } from '../core/clock.js';
import {
  ZONE_CCTV_META,
  fetchZoneCctv,
  getCctvWorkerUrl,
  setCctvWorkerUrl,
} from '../core/cctv.js?v=2026.12.06-3';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getWeatherSvg(condition) {
  const stroke = 'currentColor';
  switch (condition) {
    case 'clear-night':
      return `
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M23.5 22.8A9.5 9.5 0 0 1 13.2 12.5a9.6 9.6 0 0 1 1.4-5 10.2 10.2 0 1 0 13.9 13.9 9.5 9.5 0 0 1-5 1.4Z"
            fill="#f4d06f" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M26 8.5v3M24.5 10h3" stroke="#f4d06f" stroke-width="1.6" stroke-linecap="round"/>
        </svg>`;
    case 'drizzle':
      return `
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M11 22h14.5a5 5 0 0 0 .8-9.9A7.2 7.2 0 0 0 12.4 10a5.6 5.6 0 0 0-1.4 12Z"
            fill="#cbd8e8" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M13 25.5l-1.5 4M18.5 25.5l-1.5 4M24 25.5l-1.5 4"
            stroke="#3b82c4" stroke-width="2" stroke-linecap="round"/>
        </svg>`;
    case 'cloudy':
      return `
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M10.5 24.5h15.5a5.2 5.2 0 0 0 .9-10.3A7.6 7.6 0 0 0 12.2 12a5.8 5.8 0 0 0-1.7 12.5Z"
            fill="#dfd9cc" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
        </svg>`;
    case 'partly':
      return `
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <circle cx="14.5" cy="14" r="5.2" fill="#f3c13a" stroke="${stroke}" stroke-width="1.7"/>
          <path d="M14.5 5.5v2M8.3 7.8l1.4 1.4M6 14h2M20.7 7.8l-1.4 1.4"
            stroke="${stroke}" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M13.5 25.5h13a4.6 4.6 0 0 0 .7-9.1A6.6 6.6 0 0 0 14.7 14.8a5 5 0 0 0-1.2 10.7Z"
            fill="#f4efe6" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
        </svg>`;
    case 'sunny':
    default:
      return `
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="6.2" fill="#f3bf32" stroke="${stroke}" stroke-width="1.8"/>
          <path d="M18 6v3M18 27v3M6 18h3M27 18h3M9.5 9.5l2.2 2.2M24.3 24.3l2.2 2.2M26.5 9.5l-2.2 2.2M11.7 24.3l-2.2 2.2"
            stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
        </svg>`;
  }
}

function getZonePillBadge(zone) {
  if (zone.kind === 'mrt') {
    return {
      text: 'G',
      bg: zone.accentColor || '#008659',
      label: `${zone.code ? `${zone.code} ` : ''}${zone.name}`,
    };
  }
  const badgeChar = zone.id === 'ntnu' ? '師' : zone.id === 'ntu' ? '台' : (zone.code || '校').slice(0, 1);
  return {
    text: badgeChar,
    bg: zone.accentColor || (zone.id === 'ntnu' ? '#a83232' : '#2b5b84'),
    label: zone.name,
  };
}

export function createHudController({
  onPhaseChange,
  onZoneJump,
  onDayChange,
  onMinutesChange,
  onResetNow,
  onRandomPick,
  onToggleOpenOnly,
  onToggleList,
}) {
  const titleEl = document.getElementById('site-title');
  const subtitleEl = document.getElementById('site-subtitle');
  const phaseBtns = Array.from(document.querySelectorAll('.phase-btn'));
  const openOnlyBtn = document.getElementById('btn-open-only');
  const visitedProgressEl = document.getElementById('visited-progress');
  const criteriaBtn = document.getElementById('btn-criteria');
  const criteriaModal = document.getElementById('criteria-modal');
  const cctvModal = document.getElementById('cctv-modal');

  const weatherIconEl = document.getElementById('weather-icon');
  const periodZhEl = document.getElementById('period-zh');
  const statusLineEl = document.getElementById('status-line');
  const weatherLineEl = document.getElementById('weather-line');

  const zonePillsEl = document.getElementById('zone-pills');
  const daySelectEl = document.getElementById('day-select');
  const timeSliderEl = document.getElementById('time-slider');
  const clockReadoutEl = document.getElementById('clock-readout');
  const btnNowEl = document.getElementById('btn-now');
  const btnRandomEl = document.getElementById('btn-random');
  const btnListEl = document.getElementById('btn-list');

  let currentMeta = null;
  let currentActiveZoneId = null;

  // Populate weekday selector (Mon..Sun for Taiwan familiarity, value = 0..6 matching DAYS)
  const displayDayOrder = [1, 2, 3, 4, 5, 6, 0];
  daySelectEl.innerHTML = displayDayOrder
    .map((idx) => `<option value="${idx}">${escapeHtml(DAY_LABELS[idx] || DAYS[idx])}</option>`)
    .join('');

  // Bind phase toggle buttons
  for (const btn of phaseBtns) {
    btn.addEventListener('click', () => {
      const nextPhase = Number(btn.dataset.phase);
      if (nextPhase === 1 || nextPhase === 2) {
        onPhaseChange?.(nextPhase);
      }
    });
  }

  // Bind weekday select & time slider
  daySelectEl.addEventListener('change', () => {
    const val = Number(daySelectEl.value);
    if (Number.isInteger(val) && val >= 0 && val <= 6) {
      onDayChange?.(val);
    }
  });

  timeSliderEl.addEventListener('input', () => {
    const mins = Number(timeSliderEl.value);
    updateSliderFill(mins);
    onMinutesChange?.(mins);
  });

  btnNowEl.addEventListener('click', () => {
    onResetNow?.();
  });

  btnRandomEl?.addEventListener('click', () => {
    const dice = btnRandomEl.querySelector('.dice-icon');
    if (dice) {
      dice.classList.remove('rolling');
      void dice.offsetWidth;
      dice.classList.add('rolling');
    }
    onRandomPick?.();
  });

  btnListEl.addEventListener('click', () => {
    onToggleList?.();
  });

  openOnlyBtn?.addEventListener('click', () => {
    onToggleOpenOnly?.();
  });

  criteriaBtn.addEventListener('click', () => {
    openCriteriaModal();
  });

  criteriaModal.addEventListener('click', (e) => {
    if (e.target === criteriaModal || e.target.closest('[data-close-modal]')) {
      closeCriteriaModal();
    }
  });

  function updateSliderFill(minutes) {
    const pct = Math.max(0, Math.min(100, (minutes / 1435) * 100));
    timeSliderEl.style.setProperty('--slider-pct', `${pct.toFixed(2)}%`);
  }

  function setMeta(meta) {
    currentMeta = meta || {};
    if (meta?.title) {
      titleEl.textContent = meta.title;
    }
  }

  function setPhase(phaseFilter, zones = []) {
    for (const btn of phaseBtns) {
      const active = Number(btn.dataset.phase) === phaseFilter;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }

    if (phaseFilter === 1) {
      subtitleEl.textContent = '古亭 · 台電大樓 · 公館（捷運綠線三站）';
    } else {
      subtitleEl.textContent = '古亭 · 台電大樓 · 公館 · 師大 · 台大';
    }

    // Rebuild zone quick-jump pills
    zonePillsEl.innerHTML = '';
    for (const zone of zones) {
      const info = getZonePillBadge(zone);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'zone-pill';
      btn.dataset.zoneId = zone.id;
      btn.innerHTML = `
        <span class="zone-pill-badge" style="background:${escapeHtml(info.bg)}">${escapeHtml(info.text)}</span>
        <span>${escapeHtml(info.label)}</span>
      `;
      btn.addEventListener('click', () => {
        setActiveZone(zone.id);
        onZoneJump?.(zone.id);
      });
      zonePillsEl.appendChild(btn);
    }

    if (currentActiveZoneId) {
      setActiveZone(currentActiveZoneId);
    }
  }

  function setActiveZone(zoneId) {
    currentActiveZoneId = zoneId;
    const pills = zonePillsEl.querySelectorAll('.zone-pill');
    for (const pill of pills) {
      const active = pill.dataset.zoneId === zoneId;
      pill.classList.toggle('active', active);
      pill.setAttribute('aria-current', active ? 'true' : 'false');
    }
  }

  function updateClockAndStatus({ dayIndex, minutes, period, weather, openCount, totalCount }) {
    if (String(daySelectEl.value) !== String(dayIndex)) {
      daySelectEl.value = String(dayIndex);
    }
    if (Number(timeSliderEl.value) !== minutes) {
      timeSliderEl.value = String(minutes);
    }
    updateSliderFill(minutes);

    const dayLabel = DAY_LABELS[dayIndex] || '週一';
    clockReadoutEl.textContent = `${dayLabel} ${formatTime(minutes)}`;

    periodZhEl.textContent = period?.zh || '下午';
    statusLineEl.textContent = `${period?.en || 'afternoon'} · ${openCount} / ${totalCount} 家營業中`;

    const wLabel = weather?.label || '晴';
    const wTemp = Number.isFinite(weather?.tempC) ? `${Math.round(weather.tempC)}°` : '26°';
    const wRain = Number.isFinite(weather?.rainProb) ? `${Math.round(weather.rainProb)}%` : '10%';
    if (weather?.isLive) {
      const tag = weather.isForecast ? '預報' : 'LIVE';
      weatherLineEl.innerHTML = `<span class="weather-live-tag ${weather.isForecast ? 'is-forecast' : ''}">${tag}</span> ${escapeHtml(wLabel)} · ${escapeHtml(wTemp)} · 降雨 ${escapeHtml(wRain)}`;
    } else {
      weatherLineEl.textContent = `${wLabel} · ${wTemp} · 降雨 ${wRain}`;
    }

    const cond = weather?.condition || (period?.isNight ? 'clear-night' : 'sunny');
    if (weatherIconEl.dataset.cond !== cond) {
      weatherIconEl.dataset.cond = cond;
      weatherIconEl.innerHTML = getWeatherSvg(cond);
    }
  }

  function setListOpen(isOpen) {
    btnListEl.setAttribute('aria-expanded', String(Boolean(isOpen)));
  }

  function openCriteriaModal() {
    const criteria =
      Array.isArray(currentMeta?.selectionCriteria) && currentMeta.selectionCriteria.length > 0
        ? currentMeta.selectionCriteria
        : [
            {
              title: '在地口碑與長期代表性',
              detail: '優先收錄高評價高評論數名店、米其林必比登推薦與深耕古亭至公館多年的老字號。',
            },
            {
              title: '全時段營業節奏',
              detail: '均衡涵蓋早餐、午間飯麵、午後咖啡甜點、晚餐聚餐與深夜滷味宵夜，滑動 24 小時皆有亮燈店家。',
            },
            {
              title: '真實營業狀態查核',
              detail: '逐筆核對最新地址、捷運出口步程與一週七天營業時間，排除已永久歇業店家。',
            },
          ];

    criteriaModal.innerHTML = `
      <div class="modal-card">
        <div class="modal-head">
          <h2 class="modal-title" id="criteria-modal-title">★ 美食店家評選標準</h2>
          <button type="button" class="icon-btn" data-close-modal aria-label="關閉視窗">✕</button>
        </div>
        <ul class="criteria-list">
          ${criteria
            .map(
              (c) => `
            <li class="criteria-item">
              <div class="criteria-item-title">${escapeHtml(c.title || '評選指標')}</div>
              <p class="criteria-item-detail">${escapeHtml(c.detail || '')}</p>
            </li>
          `
            )
            .join('')}
        </ul>
        <div class="modal-foot-note">
          <strong>涵蓋範圍：</strong>串聯松山新店線 <strong>古亭（G09）・台電大樓（G08）・公館（G07）</strong> 捷運站周邊，並延伸至 <strong>台灣師範大學（師大商圈）</strong> 與 <strong>台灣大學（溫州街・新生南路・118 巷）</strong> 校園生活圈。<br/>
          <strong>操作提示：</strong>拖曳畫面或按鍵盤 <code>←</code> / <code>→</code> 漫步街區、滾輪縮放、拖動下方時間軸觀察日夜光影與營業狀態變化。
          <div class="modal-attribution">
            個人學習與親友分享練習作品（非商業用途）· 視覺靈感致敬
            <a href="https://nh-food.goquite.online/" target="_blank" rel="noopener noreferrer">內湖美食街</a>
          </div>
        </div>
      </div>
    `;
    criteriaModal.hidden = false;
  }

  function closeCriteriaModal() {
    criteriaModal.hidden = true;
  }

  function isCriteriaModalOpen() {
    return !criteriaModal.hidden;
  }

  function setOpenOnly(active) {
    if (!openOnlyBtn) return;
    openOnlyBtn.classList.toggle('active', Boolean(active));
    openOnlyBtn.setAttribute('aria-pressed', String(Boolean(active)));
  }

  function updateVisitedProgress(visitedCount, totalCount) {
    if (!visitedProgressEl) return;
    if (visitedCount > 0) {
      visitedProgressEl.hidden = false;
      visitedProgressEl.textContent = `✓ 已攻略 ${visitedCount} / ${totalCount}`;
    } else {
      visitedProgressEl.hidden = true;
    }
  }

  let cctvRefreshTimer = null;

  function closeCctvModal() {
    if (cctvRefreshTimer) {
      clearInterval(cctvRefreshTimer);
      cctvRefreshTimer = null;
    }
    if (cctvModal) cctvModal.hidden = true;
  }

  function isCctvModalOpen() {
    return Boolean(cctvModal && !cctvModal.hidden);
  }

  cctvModal?.addEventListener('click', (e) => {
    if (e.target === cctvModal || e.target.closest('[data-cctv-close]')) {
      closeCctvModal();
    }
  });

  async function openCctvModal(zoneId) {
    if (!cctvModal) return;
    if (cctvRefreshTimer) {
      clearInterval(cctvRefreshTimer);
      cctvRefreshTimer = null;
    }

    const meta = ZONE_CCTV_META[zoneId] || ZONE_CCTV_META.guting;
    const savedWorker = getCctvWorkerUrl();

    cctvModal.innerHTML = `
      <div class="modal-card cctv-card">
        <div class="modal-header">
          <h2 id="cctv-modal-title" class="modal-title">📹 ${escapeHtml(meta.name)}・即時路口影像</h2>
          <button type="button" class="icon-btn" data-cctv-close aria-label="關閉即時影像視窗">✕</button>
        </div>
        <div class="cctv-meta-bar">
          <span>📍 ${escapeHtml(meta.intersection)}</span>
          <span class="mono" data-cctv-status>載入中…</span>
        </div>
        <div class="cctv-viewport" data-cctv-viewport>
          <div class="cctv-placeholder">
            <span class="cctv-placeholder-icon" aria-hidden="true">📡</span>
            <span>正在連線路口監視器…</span>
          </div>
        </div>
        <div class="cctv-actions">
          <button type="button" class="pill-btn pill-btn-sm" data-cctv-refresh ${savedWorker ? '' : 'hidden'}>🔄 重新整理畫面</button>
          <a class="pill-btn pill-btn-sm" href="${escapeHtml(meta.fallbackUrl)}" target="_blank" rel="noopener noreferrer">↗ 開啟台灣即時影像地圖</a>
        </div>
        <details class="cctv-config-box" ${savedWorker ? '' : 'open'}>
          <summary>⚙ 連結我的 Cloudflare Worker（TDX 免費代理）</summary>
          <div style="margin-top:6px;color:var(--ink-muted);line-height:1.5">
            部署專案內的 <code>worker/</code> 並填入免費 TDX 金鑰後，貼上 <code>workers.dev</code> 網址即可直接在這裡顯示即時路口快照（每 30 秒自動更新）：
          </div>
          <form class="cctv-config-form" data-cctv-form>
            <input
              type="url"
              class="cctv-config-input"
              data-cctv-input
              placeholder="https://roosevelt-cctv-proxy.你的帳號.workers.dev"
              value="${escapeHtml(savedWorker)}"
            />
            <button type="submit" class="pill-btn pill-btn-sm">儲存</button>
          </form>
        </details>
      </div>
    `;

    cctvModal.hidden = false;

    const viewportEl = cctvModal.querySelector('[data-cctv-viewport]');
    const statusEl = cctvModal.querySelector('[data-cctv-status]');
    const refreshBtn = cctvModal.querySelector('[data-cctv-refresh]');
    const formEl = cctvModal.querySelector('[data-cctv-form]');
    const inputEl = cctvModal.querySelector('[data-cctv-input]');

    const renderLive = async () => {
      const res = await fetchZoneCctv(meta.zoneId);
      if (cctvModal.hidden) return;

      if (!res.configured) {
        statusEl.textContent = '尚未連結 Worker';
        if (refreshBtn) refreshBtn.hidden = true;
        viewportEl.innerHTML = `
          <div class="cctv-placeholder">
            <span class="cctv-placeholder-icon" aria-hidden="true">📹</span>
            <div><strong>${escapeHtml(meta.intersection)}</strong></div>
            <div style="opacity:0.82;max-width:380px">
              尚未設定 Cloudflare Worker 代理網址。可先點下方「開啟台灣即時影像地圖」查看路況，或於下方貼上你的免費 Worker 網址啟用內嵌即時快照。
            </div>
          </div>
        `;
        return;
      }

      if (res.error || !res.snapshotUrl) {
        statusEl.textContent = '連線失敗';
        if (refreshBtn) refreshBtn.hidden = false;
        viewportEl.innerHTML = `
          <div class="cctv-placeholder">
            <span class="cctv-placeholder-icon" aria-hidden="true">⚠️</span>
            <div>${escapeHtml(res.error || '找不到鄰近路口監視器')}</div>
          </div>
        `;
        return;
      }

      if (refreshBtn) refreshBtn.hidden = false;
      const ts = Date.now();
      const timeStr = new Date(ts).toTimeString().slice(0, 8);
      const camLabel = res.camera?.location || meta.intersection;
      statusEl.textContent = `LIVE · 更新 ${timeStr}`;

      viewportEl.innerHTML = `
        <img
          src="${escapeHtml(`${res.snapshotUrl}&t=${ts}`)}"
          alt="${escapeHtml(camLabel)} 即時路口畫面"
        />
      `;
      const img = viewportEl.querySelector('img');
      img?.addEventListener('error', () => {
        statusEl.textContent = '影像載入失敗';
        viewportEl.innerHTML = `
          <div class="cctv-placeholder">
            <span class="cctv-placeholder-icon" aria-hidden="true">📡</span>
            <div>無法載入此路口快照，請點擊「開啟台灣即時影像地圖」或稍後重試。</div>
          </div>
        `;
      });
    };

    refreshBtn?.addEventListener('click', () => {
      statusEl.textContent = '更新中…';
      renderLive();
    });

    formEl?.addEventListener('submit', (e) => {
      e.preventDefault();
      const nextUrl = setCctvWorkerUrl(inputEl?.value || '');
      if (inputEl) inputEl.value = nextUrl;
      statusEl.textContent = nextUrl ? '連線中…' : '已清除';
      renderLive();
    });

    await renderLive();

    // Auto-refresh snapshot every 30s while modal stays open and configured
    cctvRefreshTimer = setInterval(() => {
      if (!cctvModal.hidden && getCctvWorkerUrl()) {
        renderLive();
      }
    }, 30 * 1000);
  }

  return {
    setMeta,
    setPhase,
    setActiveZone,
    setOpenOnly,
    updateVisitedProgress,
    updateClockAndStatus,
    setListOpen,
    openCriteriaModal,
    closeCriteriaModal,
    isCriteriaModalOpen,
    openCctvModal,
    closeCctvModal,
    isCctvModalOpen,
  };
}
