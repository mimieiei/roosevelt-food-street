/**
 * Live Intersection CCTV Client for Roosevelt Food Street
 * Connects to the user's free Cloudflare Worker (worker/src/index.js) backed by TDX API.
 * Gracefully falls back to public Taiwan live traffic camera links when no Worker URL is set yet.
 */

// Once deployed via `cd worker && npx wrangler deploy`, paste your workers.dev URL here:
const DEFAULT_CCTV_WORKER_URL = '';
const STORAGE_KEY = 'roosevelt_cctv_worker_url';

export const ZONE_CCTV_META = {
  guting: {
    zoneId: 'guting',
    name: '古亭站',
    intersection: '羅斯福路二段 × 和平東路一段',
    fallbackUrl: 'https://twipcam.com/?lat=25.0268&lng=121.5229&zoom=17',
  },
  taipower: {
    zoneId: 'taipower',
    name: '台電大樓站',
    intersection: '羅斯福路三段 × 師大路',
    fallbackUrl: 'https://twipcam.com/?lat=25.0206&lng=121.5282&zoom=17',
  },
  gongguan: {
    zoneId: 'gongguan',
    name: '公館站',
    intersection: '羅斯福路四段 × 基隆路（公館圓環）',
    fallbackUrl: 'https://twipcam.com/?lat=25.0149&lng=121.5342&zoom=17',
  },
  ntnu: {
    zoneId: 'ntnu',
    name: '師範大學',
    intersection: '和平東路一段 × 師大路',
    fallbackUrl: 'https://twipcam.com/?lat=25.0261&lng=121.5276&zoom=17',
  },
  ntu: {
    zoneId: 'ntu',
    name: '台灣大學',
    intersection: '羅斯福路四段 × 新生南路三段',
    fallbackUrl: 'https://twipcam.com/?lat=25.0173&lng=121.5338&zoom=17',
  },
};

export function getCctvWorkerUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = (params.get('cctvWorker') || '').trim();
    if (fromQuery) return fromQuery.replace(/\/+$/, '');
    const fromStorage = (localStorage.getItem(STORAGE_KEY) || '').trim();
    if (fromStorage) return fromStorage.replace(/\/+$/, '');
  } catch {
    // ignore storage errors
  }
  return DEFAULT_CCTV_WORKER_URL.replace(/\/+$/, '');
}

export function setCctvWorkerUrl(url) {
  const cleaned = String(url || '').trim().replace(/\/+$/, '');
  try {
    if (cleaned) {
      localStorage.setItem(STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

export async function fetchZoneCctv(zoneId) {
  const meta = ZONE_CCTV_META[zoneId] || ZONE_CCTV_META.guting;
  const workerUrl = getCctvWorkerUrl();

  if (!workerUrl) {
    return { configured: false, meta, workerUrl: '' };
  }

  try {
    const res = await fetch(`${workerUrl}/api/cctv?zone=${encodeURIComponent(meta.zoneId)}`, {
      cache: 'no-store',
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        configured: true,
        error: data?.error || `Worker 回傳錯誤 (${res.status})`,
        meta,
        workerUrl,
      };
    }
    return {
      configured: true,
      meta,
      workerUrl,
      camera: data?.camera || null,
      snapshotUrl: data?.snapshotUrl || `${workerUrl}/api/snapshot?zone=${encodeURIComponent(meta.zoneId)}`,
      updatedAt: data?.updatedAt || new Date().toISOString(),
    };
  } catch (err) {
    return {
      configured: true,
      error: `無法連線至 Worker（${err?.message || '請檢查網址'}）`,
      meta,
      workerUrl,
    };
  }
}
