// Cache Dash: Pure GPX 1.1 route & waypoint generator (offline, zero deps)

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(str) {
  return String(str ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function extractXmlTag(block, tagName) {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? unescapeXml(m[1]) : '';
}

function extractAttr(attrsStr, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']+)["']`, 'i');
  const m = attrsStr.match(re);
  return m ? m[1] : null;
}

/**
 * Parse a GPX 1.0/1.1 XML string into Cache Dash caches + mission settings.
 * Prefers <wpt> waypoints; falls back to <rtept> route points or downsampled <trkpt> stops.
 */
export function parseGpxToCaches(xmlText, { maxTrackWaypoints = 25 } = {}) {
  const text = String(xmlText || '');
  if (!/<gpx\b/i.test(text)) {
    throw new Error('Invalid GPX file: missing <gpx> root element.');
  }

  const metaMatch = text.match(/<metadata\b[^>]*>([\s\S]*?)<\/metadata>/i);
  const trkNameMatch = text.match(/<trk\b[^>]*>[\s\S]*?<name\b[^>]*>([\s\S]*?)<\/name>/i);
  const narrativeGoal =
    (metaMatch ? extractXmlTag(metaMatch[1], 'name') : '') ||
    (trkNameMatch ? unescapeXml(trkNameMatch[1]) : '') ||
    'Imported GPX Course';
  const narrativeStory = metaMatch ? extractXmlTag(metaMatch[1], 'desc') : '';

  const now = Date.now();
  const extractPointsByTag = (tag) => {
    const results = [];
    const re = new RegExp(`<${tag}\\b([^>]*)(?:\\/>|>([\\s\\S]*?)<\\/${tag}>)`, 'gi');
    let match;
    while ((match = re.exec(text)) !== null) {
      const attrs = match[1] || '';
      const body = match[2] || '';
      const lat = Number(extractAttr(attrs, 'lat'));
      const lng = Number(extractAttr(attrs, 'lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        continue;
      }
      results.push({
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        name: extractXmlTag(body, 'name'),
        desc: extractXmlTag(body, 'desc') || extractXmlTag(body, 'cmt')
      });
    }
    return results;
  };

  let rawPoints = extractPointsByTag('wpt');
  let isSequential = false;

  if (rawPoints.length === 0) {
    rawPoints = extractPointsByTag('rtept');
    if (rawPoints.length > 0) isSequential = true;
  }

  if (rawPoints.length === 0) {
    const trkPoints = extractPointsByTag('trkpt');
    if (trkPoints.length > 0) {
      isSequential = true;
      if (trkPoints.length <= maxTrackWaypoints) {
        rawPoints = trkPoints;
      } else {
        // Evenly sample start..end checkpoints so huge 5,000+ point GPX tracks never freeze the map
        const sampled = [];
        const step = (trkPoints.length - 1) / (maxTrackWaypoints - 1);
        for (let i = 0; i < maxTrackWaypoints; i++) {
          sampled.push(trkPoints[Math.round(i * step)]);
        }
        rawPoints = sampled;
      }
    }
  }

  if (rawPoints.length === 0) {
    throw new Error('No valid waypoints (<wpt>, <rtept>, or <trkpt>) found in GPX file.');
  }

  const caches = rawPoints.map((pt, idx) => ({
    id: `GPX_${now}_${idx}`,
    name: pt.name || `Waypoint #${idx + 1}`,
    desc: pt.desc || '',
    lat: pt.lat,
    lng: pt.lng,
    iconId: isSequential ? 'flag' : 'compass',
    points: 10,
    sequenceNum: idx + 1,
    timestamp: now + idx
  }));

  return {
    caches,
    settings: {
      narrativeGoal,
      narrativeStory,
      isSequential
    },
    verified: false,
    format: 'gpx'
  };
}

export function buildGpxDocument({ name = 'Cache Dash Run', timeIso = new Date().toISOString(), points = [], waypoints = [] } = {}) {
  const safeName = escapeXml(name);
  const safeTime = escapeXml(timeIso);

  const wptXml = (Array.isArray(waypoints) ? waypoints : [])
    .filter((w) => Number.isFinite(Number(w?.lat)) && Number.isFinite(Number(w?.lng)))
    .map((w) => {
      const lat = Number(w.lat).toFixed(6);
      const lng = Number(w.lng).toFixed(6);
      const wName = escapeXml(w.name || 'Geocache');
      const wDesc = w.desc ? `\n    <desc>${escapeXml(w.desc)}</desc>` : '';
      return `  <wpt lat="${lat}" lon="${lng}">\n    <name>${wName}</name>${wDesc}\n  </wpt>`;
    })
    .join('\n');

  const trkptsXml = (Array.isArray(points) ? points : [])
    .filter((pt) => Array.isArray(pt) && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1])))
    .map((pt) => `      <trkpt lat="${Number(pt[0]).toFixed(6)}" lon="${Number(pt[1]).toFixed(6)}"></trkpt>`)
    .join('\n');

  const trkSection = trkptsXml
    ? `\n  <trk>\n    <name>${safeName}</name>\n    <trkseg>\n${trkptsXml}\n    </trkseg>\n  </trk>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Cache Dash" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${safeName}</name>
    <time>${safeTime}</time>
  </metadata>${wptXml ? `\n${wptXml}` : ''}${trkSection}
</gpx>
`;
}

export function downloadGpxFile(gpxXml, baseFileName = 'cachedash_run') {
  const safeBase = String(baseFileName || 'cachedash_run')
    .replace(/[^a-z0-9._-]+/gi, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase();
  const fileName = safeBase.endsWith('.gpx') ? safeBase : `${safeBase || 'cachedash_run'}.gpx`;
  const blob = new Blob([gpxXml], { type: 'application/gpx+xml' });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return fileName;
}
