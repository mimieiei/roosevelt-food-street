/**
 * 出站覓食 ExitBite — Tier 1 Local-First Per-User Storage (v2)
 * - Zero-backend, zero-tracking localStorage persistence (`exitbite_user_state_v2`)
 * - Seamless one-time migration from legacy `roosevelt_food_v1_*` keys
 * - UTF-8 safe Base64URL backup codes (`EB2:...`) & JSON export/import with Last-Write-Wins (LWW) merge
 */

export const STORAGE_KEY_V2 = 'exitbite_user_state_v2';
export const BACKUP_PREFIX = 'EB2:';

const LEGACY_KEYS = {
  bookmarks: 'roosevelt_food_v1_bookmarks',
  visited: 'roosevelt_food_v1_visited',
  notes: 'roosevelt_food_v1_notes',
  lastZone: 'roosevelt_food_v1_last_zone',
};

function createEmptyState(now = Date.now()) {
  return {
    v: 2,
    updatedAt: now,
    bookmarks: {},
    visited: {},
    notes: {},
    lastZone: '',
  };
}

function normalizeRecordMap(raw, { withText = false, fallbackTs = Date.now() } = {}) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, val] of Object.entries(raw)) {
    if (!id || typeof id !== 'string') continue;
    if (withText) {
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed) out[id] = { text: trimmed, ts: fallbackTs };
      } else if (val && typeof val === 'object') {
        const text = String(val.text ?? '').trim();
        const ts = Number.isFinite(Number(val.ts)) ? Number(val.ts) : fallbackTs;
        if (text) out[id] = { text, ts };
      }
    } else if (val && typeof val === 'object') {
      const ts = Number.isFinite(Number(val.ts)) ? Number(val.ts) : fallbackTs;
      out[id] = { ts };
    } else if (val) {
      out[id] = { ts: fallbackTs };
    }
  }
  return out;
}

export function normalizeUserState(raw) {
  const now = Date.now();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptyState(now);
  }
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : now;
  return {
    v: 2,
    updatedAt,
    bookmarks: normalizeRecordMap(raw.bookmarks, { withText: false, fallbackTs: updatedAt }),
    visited: normalizeRecordMap(raw.visited, { withText: false, fallbackTs: updatedAt }),
    notes: normalizeRecordMap(raw.notes, { withText: true, fallbackTs: updatedAt }),
    lastZone: typeof raw.lastZone === 'string' ? raw.lastZone : '',
  };
}

function migrateLegacyV1() {
  try {
    const rawBookmarks = localStorage.getItem(LEGACY_KEYS.bookmarks);
    const rawVisited = localStorage.getItem(LEGACY_KEYS.visited);
    const rawNotes = localStorage.getItem(LEGACY_KEYS.notes);
    const rawLastZone = localStorage.getItem(LEGACY_KEYS.lastZone);

    if (!rawBookmarks && !rawVisited && !rawNotes && !rawLastZone) {
      return null;
    }

    const now = Date.now();
    const state = createEmptyState(now);

    try {
      const arr = rawBookmarks ? JSON.parse(rawBookmarks) : [];
      if (Array.isArray(arr)) {
        for (const id of arr) {
          if (typeof id === 'string' && id) state.bookmarks[id] = { ts: now };
        }
      }
    } catch {
      // ignore malformed legacy bookmarks
    }

    try {
      const arr = rawVisited ? JSON.parse(rawVisited) : [];
      if (Array.isArray(arr)) {
        for (const id of arr) {
          if (typeof id === 'string' && id) state.visited[id] = { ts: now };
        }
      }
    } catch {
      // ignore malformed legacy visited
    }

    try {
      const obj = rawNotes ? JSON.parse(rawNotes) : {};
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [id, text] of Object.entries(obj)) {
          const trimmed = String(text ?? '').trim();
          if (id && trimmed) state.notes[id] = { text: trimmed, ts: now };
        }
      }
    } catch {
      // ignore malformed legacy notes
    }

    if (typeof rawLastZone === 'string' && rawLastZone) {
      state.lastZone = rawLastZone;
    }

    return state;
  } catch {
    return null;
  }
}

export function saveUserState(state) {
  const normalized = normalizeUserState({
    ...state,
    v: 2,
    updatedAt: Date.now(),
  });
  try {
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota or private-mode errors
  }
  return normalized;
}

export function loadUserState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_V2);
    if (raw) {
      return normalizeUserState(JSON.parse(raw));
    }
    const migrated = migrateLegacyV1();
    if (migrated) {
      return saveUserState(migrated);
    }
  } catch {
    // Ignore storage access or parse errors
  }
  return createEmptyState();
}

export function mergeUserStates(localRaw, incomingRaw) {
  const local = normalizeUserState(localRaw);
  const incoming = normalizeUserState(incomingRaw);

  const mergeFlags = (a, b) => {
    const out = { ...a };
    for (const [id, rec] of Object.entries(b)) {
      if (!out[id] || (rec.ts ?? 0) >= (out[id].ts ?? 0)) {
        out[id] = { ts: rec.ts ?? Date.now() };
      }
    }
    return out;
  };

  const mergeNotes = (a, b) => {
    const out = { ...a };
    for (const [id, rec] of Object.entries(b)) {
      if (!out[id] || (rec.ts ?? 0) >= (out[id].ts ?? 0)) {
        out[id] = { text: rec.text, ts: rec.ts ?? Date.now() };
      }
    }
    return out;
  };

  const lastZone =
    incoming.lastZone && (incoming.updatedAt >= local.updatedAt || !local.lastZone)
      ? incoming.lastZone
      : local.lastZone;

  return {
    v: 2,
    updatedAt: Math.max(local.updatedAt, incoming.updatedAt, Date.now()),
    bookmarks: mergeFlags(local.bookmarks, incoming.bookmarks),
    visited: mergeFlags(local.visited, incoming.visited),
    notes: mergeNotes(local.notes, incoming.notes),
    lastZone,
  };
}

function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64url) {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function getStateStats(state) {
  const norm = normalizeUserState(state);
  return {
    visitedCount: Object.keys(norm.visited).length,
    bookmarkCount: Object.keys(norm.bookmarks).length,
    noteCount: Object.keys(norm.notes).length,
  };
}

export function exportBackupCode(state = loadUserState()) {
  const norm = normalizeUserState(state);
  return `${BACKUP_PREFIX}${utf8ToBase64Url(JSON.stringify(norm))}`;
}

export function importBackupCode(code, currentState = loadUserState()) {
  const trimmed = String(code ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: '請先貼上 EB2: 開頭的備份碼' };
  }
  if (!trimmed.startsWith(BACKUP_PREFIX)) {
    return { ok: false, error: '備份碼格式不正確（需以 EB2: 開頭）' };
  }
  try {
    const payload = trimmed.slice(BACKUP_PREFIX.length);
    const jsonStr = base64UrlToUtf8(payload);
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || Number(parsed.v) !== 2) {
      return { ok: false, error: '備份碼版本不相容或已損毀' };
    }
    const merged = saveUserState(mergeUserStates(currentState, parsed));
    return { ok: true, state: merged, stats: getStateStats(merged) };
  } catch {
    return { ok: false, error: '無法解析備份碼，請確認是否完整複製' };
  }
}

export function exportBackupJson(state = loadUserState()) {
  return JSON.stringify(normalizeUserState(state), null, 2);
}

export function importBackupJson(jsonStr, currentState = loadUserState()) {
  const trimmed = String(jsonStr ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: '檔案內容為空' };
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'JSON 格式不正確' };
    }
    if (
      parsed.v !== 2 &&
      !parsed.visited &&
      !parsed.bookmarks &&
      !parsed.notes
    ) {
      return { ok: false, error: '找不到出站覓食備份資料欄位' };
    }
    const merged = saveUserState(mergeUserStates(currentState, parsed));
    return { ok: true, state: merged, stats: getStateStats(merged) };
  } catch {
    return { ok: false, error: 'JSON 解析失敗，請確認檔案格式' };
  }
}
