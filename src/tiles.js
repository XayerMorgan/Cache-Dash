// Cache Dash: Pure slippy-map tile math & offline backcountry tile pre-cacher

export const OFFLINE_TILE_CACHE_NAME = 'cachedash-offline-v10';

const TILE_TEMPLATES = {
  street: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
  satellite: (z, x, y) =>
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
  topo: (z, x, y) => `https://a.tile.opentopomap.org/${z}/${x}/${y}.png`
};

export function latLngToTileXY(lat, lng, zoom) {
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, Number(lat) || 0));
  const clampedLng = Math.max(-180, Math.min(180, Number(lng) || 0));
  const n = 2 ** zoom;
  const latRad = (clampedLat * Math.PI) / 180;
  const x = Math.floor(((clampedLng + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return {
    x: Math.max(0, Math.min(n - 1, x)),
    y: Math.max(0, Math.min(n - 1, y))
  };
}

export function computeCourseTileUrls(
  points,
  { mapStyle = 'street', zooms = [13, 14, 15, 16], maxTiles = 100 } = {}
) {
  const valid = (Array.isArray(points) ? points : []).filter(
    (p) => Number.isFinite(Number(p?.lat)) && Number.isFinite(Number(p?.lng))
  );
  if (valid.length === 0) return [];

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of valid) {
    const lat = Number(p.lat);
    const lng = Number(p.lng);
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  // Add a small ~0.004 deg (~400m) buffer around the course perimeter
  const pad = 0.004;
  minLat -= pad;
  maxLat += pad;
  minLng -= pad;
  maxLng += pad;

  const template = TILE_TEMPLATES[mapStyle] || TILE_TEMPLATES.street;
  const urls = [];
  const seen = new Set();

  for (const z of zooms) {
    const nw = latLngToTileXY(maxLat, minLng, z);
    const se = latLngToTileXY(minLat, maxLng, z);
    for (let x = nw.x; x <= se.x; x++) {
      for (let y = nw.y; y <= se.y; y++) {
        if (urls.length >= maxTiles) return urls;
        const u = template(z, x, y);
        if (!seen.has(u)) {
          seen.add(u);
          urls.push(u);
        }
      }
    }
  }
  return urls;
}

export async function precacheTiles(
  urls,
  { cacheName = OFFLINE_TILE_CACHE_NAME, onProgress = null, signal = null, concurrency = 4 } = {}
) {
  if (typeof caches === 'undefined') {
    throw new Error('Browser Cache API unavailable in this environment.');
  }
  const cache = await caches.open(cacheName);
  const total = urls.length;
  let completed = 0;
  let cachedCount = 0;
  let cursor = 0;

  const worker = async () => {
    while (cursor < total) {
      if (signal?.aborted) return;
      const idx = cursor++;
      const url = urls[idx];
      try {
        const existing = await cache.match(url);
        if (existing) {
          cachedCount += 1;
        } else {
          const res = await fetch(url, { mode: 'cors', signal });
          if (res && res.ok) {
            await cache.put(url, res.clone());
            cachedCount += 1;
          }
        }
      } catch (_) {
        // Ignore individual tile fetch failure or abort
      } finally {
        completed += 1;
        if (onProgress) onProgress({ completed, total, cachedCount });
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, total)) }, () => worker()));
  return { completed, total, cachedCount, aborted: !!signal?.aborted };
}
