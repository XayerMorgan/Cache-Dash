// Cache Dash: Pure GPX 1.1 route & waypoint generator (offline, zero deps)

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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
