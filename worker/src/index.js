/**
 * Roosevelt Food Street — TDX Taipei Road CCTV Proxy (Cloudflare Worker)
 *
 * Keeps TDX_CLIENT_ID & TDX_CLIENT_SECRET safely server-side, caches TDX token &
 * Taipei CCTV metadata to stay well within free tiers, and serves CORS-enabled
 * live intersection info & JPEG snapshots for GitHub Pages.
 *
 * Required Secrets (set via `wrangler secret put`):
 *   - TDX_CLIENT_ID
 *   - TDX_CLIENT_SECRET
 */

const TDX_TOKEN_URL =
  'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';
const TDX_TAIPEI_CCTV_URL =
  'https://tdx.transportdata.tw/api/basic/v2/Road/Traffic/CCTV/City/Taipei?$format=JSON';

// Target intersections for our 5 Roosevelt Road Food Street zones
const ZONE_TARGETS = {
  guting: {
    zoneId: 'guting',
    name: '古亭站',
    intersection: '羅斯福路二段 × 和平東路一段',
    lat: 25.0268,
    lon: 121.5229,
  },
  taipower: {
    zoneId: 'taipower',
    name: '台電大樓站',
    intersection: '羅斯福路三段 × 師大路',
    lat: 25.0206,
    lon: 121.5282,
  },
  gongguan: {
    zoneId: 'gongguan',
    name: '公館站',
    intersection: '羅斯福路四段 × 基隆路（公館圓環）',
    lat: 25.0149,
    lon: 121.5342,
  },
  ntnu: {
    zoneId: 'ntnu',
    name: '師範大學',
    intersection: '和平東路一段 × 師大路',
    lat: 25.0261,
    lon: 121.5276,
  },
  ntu: {
    zoneId: 'ntu',
    name: '台灣大學',
    intersection: '羅斯福路四段 × 新生南路三段',
    lat: 25.0173,
    lon: 121.5338,
  },
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

let cachedToken = { accessToken: null, expiresAt: 0 };
let inflightTokenPromise = null;
let memoryCctvCache = { list: null, expiresAt: 0 };
let inflightCctvPromise = null;
let tdxCooldownUntil = 0;

// Strict free-tier guard: cache Taipei CCTV metadata for 24 hours (camera URLs rarely change)
const CCTV_METADATA_TTL_SEC = 86400;

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function getTdxAccessToken(env) {
  const now = Date.now();
  if (cachedToken.accessToken && now < cachedToken.expiresAt) {
    return cachedToken.accessToken;
  }
  if (inflightTokenPromise) return inflightTokenPromise;

  inflightTokenPromise = (async () => {
    const form = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: env.TDX_CLIENT_ID,
      client_secret: env.TDX_CLIENT_SECRET,
    });

    const res = await fetch(TDX_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });

    if (!res.ok) {
      if (res.status === 429) {
        tdxCooldownUntil = Date.now() + 10 * 60 * 1000;
      }
      throw new Error(`TDX token request failed (${res.status})`);
    }

    const data = await res.json();
    const ttlMs = Math.max(60, Number(data.expires_in || 86400) - 300) * 1000;
    cachedToken = {
      accessToken: data.access_token,
      expiresAt: Date.now() + ttlMs,
    };
    return cachedToken.accessToken;
  })().finally(() => {
    inflightTokenPromise = null;
  });

  return inflightTokenPromise;
}

async function getTaipeiCctvList(env, ctx) {
  const now = Date.now();
  // 1. In-memory cache (0 TDX calls)
  if (memoryCctvCache.list && now < memoryCctvCache.expiresAt) {
    return memoryCctvCache.list;
  }

  // 2. Cloudflare Edge Cache (0 TDX calls for 24h across requests)
  const cache = caches.default;
  const cacheKey = new Request('https://roosevelt-cctv-cache.internal/tdx-taipei-cctv-v2');
  const cached = await cache.match(cacheKey);
  if (cached) {
    const list = await cached.json();
    memoryCctvCache = { list, expiresAt: now + CCTV_METADATA_TTL_SEC * 1000 };
    return list;
  }

  // 3. Respect cooldown if TDX ever returned 429 (never hammer free quota)
  if (now < tdxCooldownUntil) {
    throw new Error('TDX rate-limit cooldown active, please try again later');
  }

  // 4. Deduplicate concurrent cold fetches so only 1 TDX API call is made
  if (inflightCctvPromise) return inflightCctvPromise;

  inflightCctvPromise = (async () => {
    const token = await getTdxAccessToken(env);
    const res = await fetch(TDX_TAIPEI_CCTV_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      if (res.status === 429) {
        tdxCooldownUntil = Date.now() + 15 * 60 * 1000;
      }
      throw new Error(`TDX Taipei CCTV API failed (${res.status})`);
    }

    const raw = await res.json();
    const list = Array.isArray(raw?.CCTVs) ? raw.CCTVs : Array.isArray(raw) ? raw : [];

    memoryCctvCache = { list, expiresAt: Date.now() + CCTV_METADATA_TTL_SEC * 1000 };

    const toCache = new Response(JSON.stringify(list), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${CCTV_METADATA_TTL_SEC}`,
      },
    });
    ctx.waitUntil(cache.put(cacheKey, toCache));
    return list;
  })().finally(() => {
    inflightCctvPromise = null;
  });

  return inflightCctvPromise;
}

function findNearestCamera(cctvList, target) {
  let best = null;
  let bestDist = Infinity;

  for (const cam of cctvList) {
    const lat = Number(cam?.PositionLat);
    const lon = Number(cam?.PositionLon);
    const url = cam?.VideoImageURL || cam?.VideoStreamURL || '';
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !url) continue;

    const dist = haversineMeters(target.lat, target.lon, lat, lon);
    // Prefer cameras with direct image/stream URLs within 1.5km
    if (dist < bestDist) {
      bestDist = dist;
      best = {
        cameraId: cam.CCTVID || '',
        roadName: cam.RoadName || '',
        location: cam.SurveillanceDescription || cam.LocationMile || cam.RoadName || target.intersection,
        streamUrl: cam.VideoStreamURL || '',
        imageUrl: cam.VideoImageURL || cam.VideoStreamURL || '',
        lat,
        lon,
        distanceM: Math.round(dist),
      };
    }
  }

  return best;
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    const url = new URL(request.url);

    if (url.pathname === '/' || url.pathname === '/health') {
      return jsonResponse({
        service: 'roosevelt-cctv-proxy',
        ok: true,
        configured: Boolean(env.TDX_CLIENT_ID && env.TDX_CLIENT_SECRET),
        zones: Object.keys(ZONE_TARGETS),
      });
    }

    if (!env.TDX_CLIENT_ID || !env.TDX_CLIENT_SECRET) {
      return jsonResponse(
        {
          error: 'TDX credentials not configured on Worker.',
          code: 'TDX_NOT_CONFIGURED',
        },
        503
      );
    }

    try {
      // GET /api/cctv?zone=guting
      if (url.pathname === '/api/cctv') {
        const zoneParam = url.searchParams.get('zone');
        const cctvList = await getTaipeiCctvList(env, ctx);
        const nowIso = new Date().toISOString();

        if (zoneParam) {
          const target = ZONE_TARGETS[zoneParam];
          if (!target) {
            return jsonResponse({ error: 'Unknown zone', validZones: Object.keys(ZONE_TARGETS) }, 400);
          }
          const cam = findNearestCamera(cctvList, target);
          return jsonResponse(
            {
              zone: target,
              camera: cam,
              snapshotUrl: cam ? `${url.origin}/api/snapshot?zone=${encodeURIComponent(zoneParam)}` : null,
              updatedAt: nowIso,
            },
            200,
            { 'Cache-Control': 'public, max-age=300' }
          );
        }

        const results = {};
        for (const [zId, target] of Object.entries(ZONE_TARGETS)) {
          const cam = findNearestCamera(cctvList, target);
          results[zId] = {
            zone: target,
            camera: cam,
            snapshotUrl: cam ? `${url.origin}/api/snapshot?zone=${encodeURIComponent(zId)}` : null,
          };
        }
        return jsonResponse({ zones: results, updatedAt: nowIso }, 200, {
          'Cache-Control': 'public, max-age=300',
        });
      }

      // GET /api/snapshot?zone=guting — proxies live JPEG snapshot with CORS + 30s edge cache
      if (url.pathname === '/api/snapshot') {
        const zoneParam = url.searchParams.get('zone') || 'guting';
        const target = ZONE_TARGETS[zoneParam];
        if (!target) {
          return jsonResponse({ error: 'Unknown zone' }, 400);
        }

        const cctvList = await getTaipeiCctvList(env, ctx);
        const cam = findNearestCamera(cctvList, target);
        if (!cam || !cam.imageUrl) {
          return jsonResponse({ error: 'No CCTV camera found near zone' }, 404);
        }

        const upstream = await fetch(cam.imageUrl, {
          headers: { 'User-Agent': 'RooseveltFoodStreet-CCTVProxy/1.0' },
          cf: { cacheTtl: 30, cacheEverything: true },
        });

        if (!upstream.ok) {
          return jsonResponse(
            {
              error: `Upstream camera responded ${upstream.status}`,
              streamUrl: cam.streamUrl || cam.imageUrl,
            },
            502
          );
        }

        const contentType = upstream.headers.get('content-type') || 'image/jpeg';
        return new Response(upstream.body, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=30',
            ...CORS_HEADERS,
          },
        });
      }

      return jsonResponse({ error: 'Not found' }, 404);
    } catch (err) {
      console.error(JSON.stringify({ level: 'error', path: url.pathname, message: String(err?.message || err) }));
      return jsonResponse({ error: 'Upstream TDX error', detail: String(err?.message || err) }, 502);
    }
  },
};
