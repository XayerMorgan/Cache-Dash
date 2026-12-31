// Pure geospatial, formatting, scoring, and .gcache validation utilities (zero DOM/browser deps)

export function calculateDistanceMiles(lat1, lon1, lat2, lon2) {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function calculateBearing(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function bearingToCardinal(deg) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

export function formatDistance(miles, units = 'imperial') {
  if (!Number.isFinite(miles) || miles < 0) return '--';
  if (units === 'metric') {
    const meters = miles * 1609.344;
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(2)} km`;
  }
  const feet = miles * 5280;
  if (miles < 0.15) return `${Math.round(feet)} ft`;
  return `${miles.toFixed(2)} mi`;
}

export function formatTriggerRadius(feet, units = 'imperial') {
  if (!Number.isFinite(feet) || feet < 0) return '--';
  if (units === 'metric') {
    return `${Math.round(feet * 0.3048)} m`;
  }
  return `${Math.round(feet)} ft`;
}

export function computeComboMultiplier(lastCheckinTime, now = Date.now()) {
  if (!lastCheckinTime || !Number.isFinite(lastCheckinTime)) return 1;
  const elapsedSeconds = Math.floor((now - lastCheckinTime) / 1000);
  if (elapsedSeconds < 0) return 1;
  if (elapsedSeconds <= 45) return 3;
  if (elapsedSeconds <= 90) return 2;
  return 1;
}

export function appendTrailPoint(trail, lat, lng, minStepMiles = 0.0028) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { added: false, deltaMiles: 0 };
  }
  if (!Array.isArray(trail) || trail.length === 0) {
    if (Array.isArray(trail)) trail.push([lat, lng]);
    return { added: true, deltaMiles: 0 };
  }
  const prev = trail[trail.length - 1];
  const dist = calculateDistanceMiles(prev[0], prev[1], lat, lng);
  if (dist < minStepMiles) {
    return { added: false, deltaMiles: 0 };
  }
  trail.push([lat, lng]);
  return { added: true, deltaMiles: dist };
}

export function computeCourseKey(goal, caches) {
  const safeGoal = String(goal || 'course').trim().toLowerCase();
  const sig = (Array.isArray(caches) ? caches : [])
    .map((c) => `${Number(c.lat).toFixed(4)},${Number(c.lng).toFixed(4)}`)
    .sort()
    .join('|');
  return `${safeGoal}::${sig}`;
}

export function evaluatePersonalBest(existingPb, runStats) {
  const score = Number(runStats?.score) || 0;
  const elapsedSeconds = Math.max(1, Number(runStats?.elapsedSeconds) || 1);
  const distanceMiles = Number(runStats?.distanceMiles) || 0;

  if (!existingPb) {
    return {
      isNewBest: true,
      record: { score, elapsedSeconds, distanceMiles, achievedAt: Date.now() }
    };
  }

  const beatsScore = score > existingPb.score;
  const tiesScoreFaster = score === existingPb.score && elapsedSeconds < existingPb.elapsedSeconds;

  if (beatsScore || tiesScoreFaster) {
    return {
      isNewBest: true,
      record: { score, elapsedSeconds, distanceMiles, achievedAt: Date.now() }
    };
  }

  return { isNewBest: false, record: existingPb };
}

export function filterAndSortCaches(
  caches,
  { query = '', status = 'all', sortMode = 'sequence', home = null } = {}
) {
  const q = String(query || '').trim().toLowerCase();
  const filtered = (Array.isArray(caches) ? caches : []).filter((c) => {
    if (status === 'remaining' && c.checkedInTime) return false;
    if (status === 'secured' && !c.checkedInTime) return false;
    if (q) {
      const hay = `${c.name || ''} ${c.desc || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (sortMode === 'distance' && home && Number.isFinite(home.lat) && Number.isFinite(home.lng)) {
      const da = calculateDistanceMiles(home.lat, home.lng, a.lat, a.lng);
      const db = calculateDistanceMiles(home.lat, home.lng, b.lat, b.lng);
      return da - db;
    }
    return (a.sequenceNum || 0) - (b.sequenceNum || 0) || (a.timestamp || 0) - (b.timestamp || 0);
  });
}

export function stepAdversaryPosition(advLat, advLng, playerLat, playerLng, speedLevel = 1, deltaSeconds = 1) {
  const distMiles = calculateDistanceMiles(advLat, advLng, playerLat, playerLng);
  const distFeet = distMiles * 5280;
  if (distFeet <= 30) {
    return { caught: true, lat: playerLat, lng: playerLng, distFeet };
  }
  const mph = speedLevel === 1 ? 3 : speedLevel === 2 ? 6 : 12;
  const stepMiles = (mph / 3600) * Math.max(0.1, deltaSeconds);
  const ratio = distMiles > 0 ? Math.min(1, stepMiles / distMiles) : 1;
  const nextLat = advLat + (playerLat - advLat) * ratio;
  const nextLng = advLng + (playerLng - advLng) * ratio;
  const nextDistFeet = calculateDistanceMiles(nextLat, nextLng, playerLat, playerLng) * 5280;
  return {
    caught: nextDistFeet <= 30,
    lat: nextLat,
    lng: nextLng,
    distFeet: nextDistFeet
  };
}

export function computeRouteDistanceMiles(orderedCaches, startPoint = null) {
  if (!Array.isArray(orderedCaches) || orderedCaches.length === 0) return 0;
  let total = 0;
  let prev =
    startPoint && Number.isFinite(startPoint.lat) && Number.isFinite(startPoint.lng)
      ? startPoint
      : null;
  for (const c of orderedCaches) {
    if (prev) total += calculateDistanceMiles(prev.lat, prev.lng, c.lat, c.lng);
    prev = c;
  }
  return total;
}

/**
 * Nearest-Neighbor + 2-opt path optimizer for Sequential Mode courses.
 * Returns { orderedIds, beforeMiles, afterMiles, savedPct } without mutating inputs.
 */
export function optimizeSequentialRoute(caches, startPoint = null) {
  const list = [...(Array.isArray(caches) ? caches : [])].sort(
    (a, b) => (a.sequenceNum || 0) - (b.sequenceNum || 0) || (a.timestamp || 0) - (b.timestamp || 0)
  );
  if (list.length < 3) {
    const dist = computeRouteDistanceMiles(list, startPoint);
    return { orderedIds: list.map((c) => c.id), beforeMiles: dist, afterMiles: dist, savedPct: 0 };
  }

  const beforeMiles = computeRouteDistanceMiles(list, startPoint);

  // 1. Greedy Nearest-Neighbor seed (from startPoint if available, else cache #1)
  const remaining = [...list];
  const route = [];
  let cursor =
    startPoint && Number.isFinite(startPoint.lat) && Number.isFinite(startPoint.lng)
      ? startPoint
      : remaining.shift();
  if (cursor && cursor.id) route.push(cursor);

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = calculateDistanceMiles(cursor.lat, cursor.lng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    cursor = remaining.splice(bestIdx, 1)[0];
    route.push(cursor);
  }

  // 2. 2-opt local search refinement (capped at 40 passes for instant <5ms execution)
  const n = route.length;
  let improved = true;
  let passes = 0;
  while (improved && passes < 40) {
    improved = false;
    passes += 1;
    for (let i = 0; i < n - 2; i++) {
      for (let k = i + 2; k < n; k++) {
        const a = i === 0 ? startPoint : route[i - 1];
        const b = route[i];
        const c = route[k];
        const d = k + 1 < n ? route[k + 1] : null;

        const currentEdge =
          (a ? calculateDistanceMiles(a.lat, a.lng, b.lat, b.lng) : 0) +
          (d ? calculateDistanceMiles(c.lat, c.lng, d.lat, d.lng) : 0);
        const swappedEdge =
          (a ? calculateDistanceMiles(a.lat, a.lng, c.lat, c.lng) : 0) +
          (d ? calculateDistanceMiles(b.lat, b.lng, d.lat, d.lng) : 0);

        if (swappedEdge + 1e-6 < currentEdge) {
          const reversed = route.slice(i, k + 1).reverse();
          route.splice(i, k - i + 1, ...reversed);
          improved = true;
        }
      }
    }
  }

  const afterMiles = computeRouteDistanceMiles(route, startPoint);
  if (afterMiles >= beforeMiles) {
    return { orderedIds: list.map((c) => c.id), beforeMiles, afterMiles: beforeMiles, savedPct: 0 };
  }
  const savedPct = beforeMiles > 0 ? Math.round(((beforeMiles - afterMiles) / beforeMiles) * 100) : 0;
  return { orderedIds: route.map((c) => c.id), beforeMiles, afterMiles, savedPct };
}

export function computeCourseStats(caches, { isSequential = false, startPoint = null } = {}) {
  const valid = (Array.isArray(caches) ? caches : []).filter(
    (c) => Number.isFinite(Number(c?.lat)) && Number.isFinite(Number(c?.lng))
  );
  if (valid.length < 2) {
    return { totalMiles: 0, walkMinutes: 0, jogMinutes: 0 };
  }

  let totalMiles = 0;
  if (isSequential) {
    const ordered = [...valid].sort((a, b) => (a.sequenceNum || 0) - (b.sequenceNum || 0));
    totalMiles = computeRouteDistanceMiles(ordered, startPoint);
  } else {
    totalMiles = optimizeSequentialRoute(valid, startPoint).afterMiles;
  }

  const walkMinutes = Math.max(1, Math.round((totalMiles / 3) * 60));
  const jogMinutes = Math.max(1, Math.round((totalMiles / 6) * 60));
  return { totalMiles, walkMinutes, jogMinutes };
}

export function createHotDropWaypoint(
  centerLat,
  centerLng,
  { minMiles = 0.08, maxMiles = 0.25, durationSec = 180, points = 50, now = Date.now(), angleRad = null } = {}
) {
  if (!Number.isFinite(centerLat) || !Number.isFinite(centerLng)) return null;
  const angle = Number.isFinite(angleRad) ? angleRad : Math.random() * 2 * Math.PI;
  const distMiles = minMiles + Math.random() * Math.max(0.01, maxMiles - minMiles);
  const cosLat = Math.max(0.1, Math.cos((centerLat * Math.PI) / 180));
  const dLat = (distMiles / 69) * Math.sin(angle);
  const dLng = ((distMiles / 69) * Math.cos(angle)) / cosLat;

  return {
    id: `HOT_${now}`,
    name: '5x Hot Drop',
    lat: Number((centerLat + dLat).toFixed(6)),
    lng: Number((centerLng + dLng).toFixed(6)),
    points,
    spawnedAt: now,
    expiresAt: now + durationSec * 1000
  };
}

export function getHotDropRemainingSeconds(hotDrop, now = Date.now()) {
  if (!hotDrop || !Number.isFinite(hotDrop.expiresAt)) return 0;
  return Math.max(0, Math.ceil((hotDrop.expiresAt - now) / 1000));
}

export function computeRemainingRouteMiles(caches, { isSequential = false, home = null } = {}) {
  const remaining = (Array.isArray(caches) ? caches : []).filter(
    (c) => !c.checkedInTime && Number.isFinite(Number(c?.lat)) && Number.isFinite(Number(c?.lng))
  );
  if (remaining.length === 0) return 0;
  if (remaining.length === 1) {
    if (home && Number.isFinite(home.lat) && Number.isFinite(home.lng)) {
      return calculateDistanceMiles(home.lat, home.lng, remaining[0].lat, remaining[0].lng);
    }
    return 0;
  }
  if (isSequential) {
    const ordered = [...remaining].sort((a, b) => (a.sequenceNum || 0) - (b.sequenceNum || 0));
    return computeRouteDistanceMiles(ordered, home);
  }
  return optimizeSequentialRoute(remaining, home).afterMiles;
}

export function computePbSplitStatus({ pbSeconds = 0, elapsedSeconds = 0, securedCount = 0, totalCount = 0 } = {}) {
  if (!Number.isFinite(pbSeconds) || pbSeconds <= 0 || !Number.isFinite(totalCount) || totalCount <= 0) {
    return null;
  }
  const elapsed = Math.max(0, Math.round(elapsedSeconds || 0));
  const secured = Math.max(0, Math.min(totalCount, Math.round(securedCount || 0)));

  if (secured === 0) {
    if (elapsed > pbSeconds) {
      const over = elapsed - Math.round(pbSeconds);
      return { state: 'behind', deltaSec: over, label: `+${over}s vs PB` };
    }
    const m = Math.floor(pbSeconds / 60);
    const s = Math.round(pbSeconds % 60);
    return { state: 'target', deltaSec: 0, label: `PB ${m}m ${s}s` };
  }

  const expectedSec = Math.round(pbSeconds * (secured / totalCount));
  const deltaSec = elapsed - expectedSec;
  if (deltaSec <= -2) {
    return { state: 'ahead', deltaSec, label: `${deltaSec}s vs PB` };
  }
  if (deltaSec >= 2) {
    return { state: 'behind', deltaSec, label: `+${deltaSec}s vs PB` };
  }
  return { state: 'even', deltaSec: 0, label: 'On PB pace' };
}

export function parseAndValidateGcache(jsonText, crc32Fn) {
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch (_) {
    throw new Error('Invalid JSON: could not parse .gcache file.');
  }

  if (!data || typeof data !== 'object' || !Array.isArray(data.caches)) {
    throw new Error('Invalid .gcache file: expected a JSON object containing a "caches" array.');
  }

  let verified = false;
  if (data._checksum !== undefined && data._checksum !== null) {
    const providedChecksum = data._checksum;
    const verifyData = { ...data };
    delete verifyData._checksum;

    const computedChecksum = crc32Fn(JSON.stringify(verifyData));
    if (computedChecksum !== providedChecksum) {
      throw new Error('File integrity check failed: checksum mismatch. File may be corrupted or modified.');
    }
    verified = true;
  }

  if (data.version && data.version !== '1.0') {
    throw new Error(`Unsupported Cache Dash map version "${data.version}".`);
  }

  const now = Date.now();
  const sanitizedCaches = data.caches.map((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      throw new Error(`Cache #${idx + 1} is malformed.`);
    }
    const lat = Number(raw.lat);
    const lng = Number(raw.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new Error(`Cache #${idx + 1} ("${raw.name || 'Unnamed'}") has invalid coordinates.`);
    }
    return {
      id: String(raw.id || `IMP_${now}_${idx}`),
      name: String(raw.name || `Cache #${idx + 1}`).trim(),
      desc: String(raw.desc || '').trim(),
      lat,
      lng,
      iconId: String(raw.iconId || 'box'),
      points: Number.isFinite(Number(raw.points)) ? Math.max(0, Math.round(Number(raw.points))) : 10,
      sequenceNum:
        Number.isFinite(Number(raw.sequenceNum)) && Number(raw.sequenceNum) > 0
          ? Math.round(Number(raw.sequenceNum))
          : idx + 1,
      timestamp: Number(raw.timestamp) || now + idx
    };
  });

  return {
    caches: sanitizedCaches,
    settings: data.settings && typeof data.settings === 'object' ? data.settings : {},
    verified
  };
}
