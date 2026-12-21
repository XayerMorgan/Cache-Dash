// Cache Dash: Zero-server Shareable Course Link codec (#course=<base64url>)
// Encodes compact course JSON directly into the URL hash — 100% private, no backend.

const MAX_TOKEN_LENGTH = 24000;

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
  const clean = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (clean.length % 4)) % 4;
  const padded = clean + '='.repeat(padLen);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

export function encodeCourseToShareToken({ caches = [], settings = {} } = {}) {
  const validCaches = (Array.isArray(caches) ? caches : [])
    .filter((c) => Number.isFinite(Number(c?.lat)) && Number.isFinite(Number(c?.lng)))
    .map((c, idx) => [
      String(c.name || `Cache #${idx + 1}`).slice(0, 80),
      Number(Number(c.lat).toFixed(5)),
      Number(Number(c.lng).toFixed(5)),
      Math.max(0, Math.round(Number(c.points ?? 10))),
      String(c.iconId || 'box'),
      Math.max(1, Math.round(Number(c.sequenceNum || idx + 1))),
      String(c.desc || '').slice(0, 180)
    ]);

  if (validCaches.length === 0) {
    throw new Error('Add at least one cache before creating a share link.');
  }

  const compact = {
    v: 1,
    g: String(settings.narrativeGoal || 'Shared Cache Dash Course').slice(0, 120),
    s: String(settings.narrativeStory || '').slice(0, 400),
    q: settings.isSequential ? 1 : 0,
    m: settings.playMode === 'tour' ? 1 : 0,
    t: Math.max(0, Math.round(Number(settings.targetTimeMinutes || 0))),
    r: Math.max(15, Math.min(300, Math.round(Number(settings.triggerRadiusFt || 75)))),
    c: validCaches
  };

  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  const token = bytesToBase64Url(bytes);
  if (token.length > MAX_TOKEN_LENGTH) {
    throw new Error('Course is too large for a URL link — use Export .gcache File instead.');
  }
  return token;
}

export function decodeCourseFromShareToken(token) {
  const raw = String(token || '').trim();
  if (!raw || raw.length > MAX_TOKEN_LENGTH) {
    throw new Error('Share link is empty or exceeds maximum length.');
  }

  let parsed;
  try {
    const bytes = base64UrlToBytes(raw);
    const json = new TextDecoder().decode(bytes);
    parsed = JSON.parse(json);
  } catch (_) {
    throw new Error('Invalid or corrupted course share link.');
  }

  if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.c) || parsed.c.length === 0) {
    throw new Error('Share link does not contain a valid Cache Dash course.');
  }

  const now = Date.now();
  const caches = parsed.c.map((tuple, idx) => {
    if (!Array.isArray(tuple) || tuple.length < 3) {
      throw new Error(`Shared cache #${idx + 1} is malformed.`);
    }
    const lat = Number(tuple[1]);
    const lng = Number(tuple[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new Error(`Shared cache #${idx + 1} has invalid coordinates.`);
    }
    return {
      id: `SHR_${now}_${idx}`,
      name: String(tuple[0] || `Cache #${idx + 1}`).trim(),
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      points: Number.isFinite(Number(tuple[3])) ? Math.max(0, Math.round(Number(tuple[3]))) : 10,
      iconId: String(tuple[4] || 'box'),
      sequenceNum: Number.isFinite(Number(tuple[5])) && Number(tuple[5]) > 0 ? Math.round(Number(tuple[5])) : idx + 1,
      desc: String(tuple[6] || '').trim(),
      timestamp: now + idx
    };
  });

  return {
    caches,
    settings: {
      narrativeGoal: String(parsed.g || 'Shared Cache Dash Course'),
      narrativeStory: String(parsed.s || ''),
      isSequential: Boolean(parsed.q),
      playMode: parsed.m ? 'tour' : 'race',
      targetTimeMinutes: Math.max(0, Math.round(Number(parsed.t || 0))),
      triggerRadiusFt: Math.max(15, Math.min(300, Math.round(Number(parsed.r || 75))))
    }
  };
}

export function buildShareCourseUrl(baseUrl, token) {
  const cleanBase = String(baseUrl || '').split('#')[0];
  return `${cleanBase}#course=${token}`;
}

export function extractShareTokenFromInput(rawInput) {
  const str = String(rawInput || '').trim();
  if (!str) return '';
  const idx = str.indexOf('#course=');
  if (idx >= 0) {
    return str.slice(idx + '#course='.length).split(/[&\s]/)[0].trim();
  }
  return str;
}
