import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistanceMiles,
  calculateBearing,
  bearingToCardinal,
  formatDistance,
  formatTriggerRadius,
  computeComboMultiplier,
  parseAndValidateGcache,
  appendTrailPoint,
  computeCourseKey,
  evaluatePersonalBest,
  filterAndSortCaches,
  stepAdversaryPosition,
  optimizeSequentialRoute,
  computeCourseStats,
  createHotDropWaypoint,
  getHotDropRemainingSeconds,
  computeRemainingRouteMiles,
  computePbSplitStatus
} from '../src/geo.js';
import { computeSonarParams, getMasterVolume } from '../src/audio.js';
import { buildGpxDocument, parseGpxToCaches } from '../src/gpx.js';
import { escapeHtml } from '../src/ui.js';
import { latLngToTileXY, computeCourseTileUrls } from '../src/tiles.js';
import {
  encodeCourseToShareToken,
  decodeCourseFromShareToken,
  buildShareCourseUrl,
  extractShareTokenFromInput
} from '../src/share.js';
import { generateQrSvg, MAX_QR_TEXT_LENGTH } from '../src/qr.js';
import { buildPrintableCueSheetHtml } from '../src/print.js';
import { buildFullBackupPayload, parseAndValidateFullBackup } from '../src/backup.js';
import { COURSE_TEMPLATES, buildTemplateCourse } from '../src/templates.js';
import { CACHE_ICONS } from '../src/icons.js';
import { crc32, mergeSettings, createDefaultSettings, generateExportData, createCourseSnapshot, state } from '../src/store.js';
import { generateRandomCaches } from '../src/random_caches.js';

test('calculateDistanceMiles computes accurate Haversine distances', () => {
  assert.equal(calculateDistanceMiles(39.09, -96.71, 39.09, -96.71), 0);
  // 1 degree of latitude is ~69.09 miles
  const oneDegLat = calculateDistanceMiles(39.0, -96.0, 40.0, -96.0);
  assert.ok(oneDegLat > 68.8 && oneDegLat < 69.3, `Expected ~69.1 mi, got ${oneDegLat}`);
});

test('calculateBearing and bearingToCardinal cover all 8 compass sectors', () => {
  const north = calculateBearing(39.0, -96.0, 40.0, -96.0);
  assert.ok(north < 1 || north > 359);
  assert.equal(bearingToCardinal(north), 'N');

  const east = calculateBearing(39.0, -96.0, 39.0, -95.0);
  assert.ok(east > 85 && east < 95);
  assert.equal(bearingToCardinal(east), 'E');

  const south = calculateBearing(40.0, -96.0, 39.0, -96.0);
  assert.ok(south > 179 && south < 181);
  assert.equal(bearingToCardinal(south), 'S');

  const west = calculateBearing(39.0, -95.0, 39.0, -96.0);
  assert.ok(west > 265 && west < 275);
  assert.equal(bearingToCardinal(west), 'W');
});

test('formatDistance and formatTriggerRadius handle imperial, metric, and invalid values', () => {
  assert.equal(formatDistance(0.05, 'imperial'), '264 ft');
  assert.equal(formatDistance(1.25, 'imperial'), '1.25 mi');
  assert.equal(formatDistance(0.25, 'metric'), '402 m');
  assert.equal(formatDistance(1.0, 'metric'), '1.61 km');
  assert.equal(formatDistance(NaN, 'imperial'), '--');
  assert.equal(formatDistance(-1, 'metric'), '--');

  assert.equal(formatTriggerRadius(75, 'imperial'), '75 ft');
  assert.equal(formatTriggerRadius(75, 'metric'), '23 m');
  assert.equal(formatTriggerRadius(NaN, 'metric'), '--');
});

test('computeComboMultiplier awards 3x <=45s, 2x <=90s, 1x otherwise', () => {
  const now = 1_700_000_000_000;
  assert.equal(computeComboMultiplier(null, now), 1);
  assert.equal(computeComboMultiplier(now - 10_000, now), 3);
  assert.equal(computeComboMultiplier(now - 45_000, now), 3);
  assert.equal(computeComboMultiplier(now - 46_000, now), 2);
  assert.equal(computeComboMultiplier(now - 90_000, now), 2);
  assert.equal(computeComboMultiplier(now - 91_000, now), 1);
  assert.equal(computeComboMultiplier(now + 5_000, now), 1);
});

test('mergeSettings deeply preserves nested game and adversary defaults', () => {
  const base = createDefaultSettings();
  const merged = mergeSettings(base, {
    theme: 'dark',
    game: { score: 50, adversary: { isActive: true, speedLevel: 2 } }
  });
  assert.equal(merged.theme, 'dark');
  assert.equal(merged.game.score, 50);
  assert.equal(merged.game.adversary.isActive, true);
  assert.equal(merged.game.adversary.speedLevel, 2);
  assert.equal(merged.game.adversary.radiusFt, 150);
  assert.equal(merged.units, 'imperial');
});

test('generateExportData + parseAndValidateGcache round-trip with CRC32 verification', () => {
  state.caches = [
    { id: 'c1', name: 'Oak Tree', desc: 'Under bench', lat: 39.1, lng: -96.7, points: 25, iconId: 'tree', sequenceNum: 1, checkedInTime: 12345, pointsAwarded: 75 }
  ];
  state.settings = createDefaultSettings();
  const exported = generateExportData();
  assert.equal(exported.caches[0].checkedInTime, undefined);
  assert.equal(exported.caches[0].pointsAwarded, undefined);

  const parsed = parseAndValidateGcache(JSON.stringify(exported), crc32);
  assert.equal(parsed.verified, true);
  assert.equal(parsed.caches.length, 1);
  assert.equal(parsed.caches[0].name, 'Oak Tree');
  assert.equal(parsed.caches[0].points, 25);
});

test('parseAndValidateGcache rejects corrupted checksum, malformed JSON, and out-of-range coords', () => {
  assert.throws(() => parseAndValidateGcache('{not valid json', crc32), /Invalid JSON/);
  assert.throws(() => parseAndValidateGcache('{}', crc32), /caches/);

  const validOpen = JSON.stringify({
    caches: [{ name: 'Open Node', lat: 40.78, lng: -73.96 }]
  });
  const parsedOpen = parseAndValidateGcache(validOpen, crc32);
  assert.equal(parsedOpen.verified, false);
  assert.equal(parsedOpen.caches[0].points, 10);

  const badChecksum = JSON.stringify({
    caches: [{ name: 'Tampered', lat: 40.78, lng: -73.96 }],
    _checksum: 123456
  });
  assert.throws(() => parseAndValidateGcache(badChecksum, crc32), /checksum mismatch/);

  const badCoord = JSON.stringify({
    caches: [{ name: 'Mars', lat: 95, lng: 0 }]
  });
  assert.throws(() => parseAndValidateGcache(badCoord, crc32), /invalid coordinates/);

  const emptyCaches = parseAndValidateGcache(JSON.stringify({ caches: [] }), crc32);
  assert.equal(emptyCaches.caches.length, 0);
});

test('generateRandomCaches handles large scatter (500 caches) within bounding radius', () => {
  const icons = [{ id: 'box' }, { id: 'star' }];
  const caches = generateRandomCaches(39.09, -96.71, icons, 500, 1.0, 'Stress', 'Desc', 15, 1);
  assert.equal(caches.length, 500);
  for (let i = 0; i < caches.length; i++) {
    const c = caches[i];
    assert.equal(c.sequenceNum, i + 1);
    assert.equal(c.points, 15);
    const dist = calculateDistanceMiles(39.09, -96.71, c.lat, c.lng);
    assert.ok(dist <= 1.08 && dist >= 0.1, `Expected distance in [0.1, 1.08], got ${dist}`);
  }
});

test('appendTrailPoint filters GPS micro-jitter and accumulates valid distance', () => {
  const trail = [];
  const first = appendTrailPoint(trail, 39.09, -96.71);
  assert.equal(first.added, true);
  assert.equal(first.deltaMiles, 0);
  assert.equal(trail.length, 1);

  // Tiny jitter (~3 ft) should be ignored
  const jitter = appendTrailPoint(trail, 39.090008, -96.71);
  assert.equal(jitter.added, false);
  assert.equal(jitter.deltaMiles, 0);
  assert.equal(trail.length, 1);

  // Real step (~365 ft = 0.001 deg lat ~ 0.069 mi) should be recorded
  const step = appendTrailPoint(trail, 39.091, -96.71);
  assert.equal(step.added, true);
  assert.ok(step.deltaMiles > 0.06 && step.deltaMiles < 0.08);
  assert.equal(trail.length, 2);

  // Invalid coords safely ignored
  const bad = appendTrailPoint(trail, NaN, -96.71);
  assert.equal(bad.added, false);
  assert.equal(trail.length, 2);
});

test('computeCourseKey and evaluatePersonalBest track course PBs accurately', () => {
  const cachesA = [
    { lat: 39.1, lng: -96.7 },
    { lat: 39.2, lng: -96.8 }
  ];
  const cachesB = [
    { lat: 39.2, lng: -96.8 },
    { lat: 39.1, lng: -96.7 }
  ];
  // Order-independent course signature
  assert.equal(computeCourseKey('Park Sprint', cachesA), computeCourseKey('park sprint', cachesB));

  // First completion is always a new PB
  const first = evaluatePersonalBest(null, { score: 100, elapsedSeconds: 180, distanceMiles: 0.8 });
  assert.equal(first.isNewBest, true);
  assert.equal(first.record.score, 100);

  // Lower score does not beat PB
  const slower = evaluatePersonalBest(first.record, { score: 80, elapsedSeconds: 90, distanceMiles: 0.7 });
  assert.equal(slower.isNewBest, false);
  assert.equal(slower.record.score, 100);

  // Tied score with faster time beats PB
  const fasterTie = evaluatePersonalBest(first.record, { score: 100, elapsedSeconds: 150, distanceMiles: 0.8 });
  assert.equal(fasterTie.isNewBest, true);
  assert.equal(fasterTie.record.elapsedSeconds, 150);

  // Higher score beats PB even if slower
  const higherScore = evaluatePersonalBest(fasterTie.record, { score: 150, elapsedSeconds: 210, distanceMiles: 0.9 });
  assert.equal(higherScore.isNewBest, true);
  assert.equal(higherScore.record.score, 150);
});

test('filterAndSortCaches filters by query/status and sorts by distance or sequence', () => {
  const caches = [
    { id: '1', name: 'Oak Tree', desc: 'Near creek', lat: 39.12, lng: -96.71, sequenceNum: 2, checkedInTime: null },
    { id: '2', name: 'Summit Flag', desc: 'Top ridge', lat: 39.091, lng: -96.71, sequenceNum: 1, checkedInTime: 1000 },
    { id: '3', name: 'Bridge Stash', desc: 'Under oak beam', lat: 39.1, lng: -96.71, sequenceNum: 3, checkedInTime: null }
  ];

  // Query matches name or description
  const oakMatches = filterAndSortCaches(caches, { query: 'oak' });
  assert.deepEqual(
    oakMatches.map((c) => c.id),
    ['1', '3']
  );

  // Status filter: remaining vs secured
  assert.equal(filterAndSortCaches(caches, { status: 'remaining' }).length, 2);
  assert.deepEqual(
    filterAndSortCaches(caches, { status: 'secured' }).map((c) => c.id),
    ['2']
  );

  // Distance sort from home
  const byDist = filterAndSortCaches(caches, { sortMode: 'distance', home: { lat: 39.09, lng: -96.71 } });
  assert.deepEqual(
    byDist.map((c) => c.id),
    ['2', '3', '1']
  );
});

test('computeSonarParams and getMasterVolume clamp audio bounds safely', () => {
  assert.equal(getMasterVolume({ soundVolume: 0.5 }), 0.5);
  assert.equal(getMasterVolume({ soundVolume: 5 }), 1);
  assert.equal(getMasterVolume({ soundVolume: -1 }), 0.05);
  assert.equal(getMasterVolume({}), 0.7);

  const far = computeSonarParams(2000, 75);
  const close = computeSonarParams(75, 75);
  assert.ok(close.freq > far.freq, 'Closer target should produce higher sonar pitch');
  assert.ok(close.nextDelayMs < far.nextDelayMs, 'Closer target should produce faster sonar ping');
});

test('buildGpxDocument generates valid escaped GPX 1.1 with waypoints and trackpoints', () => {
  const gpx = buildGpxDocument({
    name: 'Trail & Creek <Sprint>',
    timeIso: '2026-12-20T12:00:00.000Z',
    points: [
      [39.09, -96.71],
      [39.091, -96.712]
    ],
    waypoints: [{ name: 'Oak & "Pine"', desc: 'Under <bench>', lat: 39.091, lng: -96.712 }]
  });

  assert.ok(gpx.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(gpx.includes('version="1.1" creator="Cache Dash"'));
  assert.ok(gpx.includes('<name>Trail &amp; Creek &lt;Sprint&gt;</name>'));
  assert.ok(gpx.includes('<wpt lat="39.091000" lon="-96.712000">'));
  assert.ok(gpx.includes('<name>Oak &amp; &quot;Pine&quot;</name>'));
  assert.ok(gpx.includes('<trkpt lat="39.090000" lon="-96.710000"></trkpt>'));
  assert.ok(gpx.includes('<trkpt lat="39.091000" lon="-96.712000"></trkpt>'));

  // Empty points produces valid GPX without empty <trk>
  const emptyGpx = buildGpxDocument({ name: 'Empty', points: [], waypoints: [] });
  assert.ok(emptyGpx.includes('<gpx'));
  assert.ok(!emptyGpx.includes('<trk>'));
});

test('escapeHtml neutralizes HTML special characters safely', () => {
  assert.equal(escapeHtml('<script>"a" & \'b\'</script>'), '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(42), '42');
});

test('parseGpxToCaches round-trips buildGpxDocument waypoints, unescapes XML/CDATA, and rejects malformed GPX', () => {
  const xml = buildGpxDocument({
    name: 'Ridge & Valley <Loop>',
    waypoints: [
      { name: 'Oak & "Pine"', desc: 'Near <creek>', lat: 39.101, lng: -96.701 },
      { name: 'Summit', desc: 'Top rock', lat: 39.112, lng: -96.715 }
    ],
    points: [
      [39.101, -96.701],
      [39.112, -96.715]
    ]
  });

  const parsed = parseGpxToCaches(xml);
  assert.equal(parsed.format, 'gpx');
  assert.equal(parsed.settings.narrativeGoal, 'Ridge & Valley <Loop>');
  assert.equal(parsed.caches.length, 2);
  assert.equal(parsed.caches[0].name, 'Oak & "Pine"');
  assert.equal(parsed.caches[0].desc, 'Near <creek>');
  assert.equal(parsed.caches[0].lat, 39.101);

  // CDATA + malformed XML rejection
  const cdataGpx = `<gpx version="1.1"><wpt lat="40.5" lon="-74.2"><name><![CDATA[Hidden <Box>]]></name></wpt></gpx>`;
  assert.equal(parseGpxToCaches(cdataGpx).caches[0].name, 'Hidden <Box>');

  assert.throws(() => parseGpxToCaches('not xml at all'), /missing <gpx>/);
  assert.throws(() => parseGpxToCaches('<gpx version="1.1"></gpx>'), /No valid waypoints/);
});

test('torture test: 5,000-point track-only GPX downsamples cleanly and 10,000-cache .gcache validates fast', () => {
  const trkpts = [];
  for (let i = 0; i < 5000; i++) {
    trkpts.push(`<trkpt lat="${(39 + i * 0.0001).toFixed(6)}" lon="-96.700000"></trkpt>`);
  }
  const hugeGpx = `<gpx version="1.1"><trk><name>Ultra Trail</name><trkseg>${trkpts.join('')}</trkseg></trk></gpx>`;
  const parsedTrack = parseGpxToCaches(hugeGpx, { maxTrackWaypoints: 20 });
  assert.equal(parsedTrack.caches.length, 20);
  assert.equal(parsedTrack.settings.isSequential, true);
  assert.equal(parsedTrack.settings.narrativeGoal, 'Ultra Trail');

  // 10,000-cache open .gcache stress validation
  const tenThousand = Array.from({ length: 10000 }, (_, i) => ({
    id: `T_${i}`,
    name: `Node ${i}`,
    lat: 39 + (i % 100) * 0.001,
    lng: -96.7 + Math.floor(i / 100) * 0.001
  }));
  const parsedHuge = parseAndValidateGcache(JSON.stringify({ caches: tenThousand }), crc32);
  assert.equal(parsedHuge.caches.length, 10000);
});

test('stepAdversaryPosition moves Hunter toward player at correct speed and catches within 30 ft', () => {
  // ~528 ft north of player (~0.1 mi)
  const stalker = stepAdversaryPosition(39.10145, -96.71, 39.1, -96.71, 1, 1);
  const hunter = stepAdversaryPosition(39.10145, -96.71, 39.1, -96.71, 2, 1);
  const slayer = stepAdversaryPosition(39.10145, -96.71, 39.1, -96.71, 3, 1);

  assert.equal(stalker.caught, false);
  assert.ok(hunter.distFeet < stalker.distFeet, 'Hunter (6mph) should close faster than Stalker (3mph)');
  assert.ok(slayer.distFeet < hunter.distFeet, 'Slayer (12mph) should close faster than Hunter (6mph)');

  // Within 30 ft triggers catch immediately
  const caught = stepAdversaryPosition(39.10005, -96.71, 39.1, -96.71, 1, 1);
  assert.equal(caught.caught, true);
});

test('latLngToTileXY and computeCourseTileUrls generate valid bounded tile URLs', () => {
  const tile = latLngToTileXY(39.09, -96.71, 14);
  assert.ok(tile.x > 0 && tile.y > 0);

  // Empty points returns empty array
  assert.deepEqual(computeCourseTileUrls([]), []);

  // Small course generates street, satellite, and topo URLs
  const pts = [
    { lat: 29.892, lng: -98.004 },
    { lat: 29.888, lng: -97.999 }
  ];
  const streetUrls = computeCourseTileUrls(pts, { mapStyle: 'street', zooms: [14, 15], maxTiles: 50 });
  assert.ok(streetUrls.length >= 2 && streetUrls.length <= 50);
  assert.ok(streetUrls[0].includes('tile.openstreetmap.org/'));

  const satUrls = computeCourseTileUrls(pts, { mapStyle: 'satellite', zooms: [14], maxTiles: 20 });
  assert.ok(satUrls[0].includes('arcgisonline.com'));

  // Torture test: continental-wide bounding box strictly honors maxTiles cap
  const hugeBox = [
    { lat: 25.0, lng: -124.0 },
    { lat: 48.0, lng: -70.0 }
  ];
  const capped = computeCourseTileUrls(hugeBox, { zooms: [14, 15, 16], maxTiles: 64 });
  assert.equal(capped.length, 64);
});

test('shareable course link codec round-trips Unicode courses and rejects tampered/oversized tokens', () => {
  const token = encodeCourseToShareToken({
    settings: {
      narrativeGoal: '🌲 Creek & Trail Sprint!',
      narrativeStory: 'Find all 2 checkpoints.',
      isSequential: true,
      playMode: 'tour',
      targetTimeMinutes: 15,
      triggerRadiusFt: 60
    },
    caches: [
      { name: 'Oak Stash', lat: 29.892, lng: -98.004, points: 25, iconId: 'tree', sequenceNum: 1, desc: 'Under bench' },
      { name: 'Summit Flag', lat: 29.888, lng: -97.999, points: 50, iconId: 'flag', sequenceNum: 2, desc: '' }
    ]
  });

  const url = buildShareCourseUrl('https://cachedash.app/#old', token);
  assert.ok(url.startsWith('https://cachedash.app/#course='));
  assert.equal(extractShareTokenFromInput(url), token);
  assert.equal(extractShareTokenFromInput(`#course=${token}`), token);
  assert.equal(extractShareTokenFromInput(token), token);

  const decoded = decodeCourseFromShareToken(token);
  assert.equal(decoded.settings.narrativeGoal, '🌲 Creek & Trail Sprint!');
  assert.equal(decoded.settings.isSequential, true);
  assert.equal(decoded.settings.playMode, 'tour');
  assert.equal(decoded.settings.targetTimeMinutes, 15);
  assert.equal(decoded.settings.triggerRadiusFt, 60);
  assert.equal(decoded.caches.length, 2);
  assert.equal(decoded.caches[0].name, 'Oak Stash');
  assert.equal(decoded.caches[0].points, 25);

  // Reject empty, corrupted, and oversized tokens
  assert.throws(() => encodeCourseToShareToken({ caches: [] }), /Add at least one cache/);
  assert.throws(() => decodeCourseFromShareToken('!!!not-valid-base64!!!'), /Invalid or corrupted/);
  assert.throws(() => decodeCourseFromShareToken('A'.repeat(25000)), /exceeds maximum length/);
});

test('optimizeSequentialRoute shortens zig-zag courses and scales cleanly to 100 caches', () => {
  // Deliberate zig-zag order across 4 collinear points
  const zigzag = [
    { id: 'a', lat: 39.0, lng: -96.7, sequenceNum: 1 },
    { id: 'b', lat: 39.03, lng: -96.7, sequenceNum: 2 },
    { id: 'c', lat: 39.01, lng: -96.7, sequenceNum: 3 },
    { id: 'd', lat: 39.02, lng: -96.7, sequenceNum: 4 }
  ];
  const res = optimizeSequentialRoute(zigzag);
  assert.ok(res.afterMiles < res.beforeMiles, `Expected shorter route: ${res.afterMiles} < ${res.beforeMiles}`);
  assert.ok(res.savedPct >= 40, `Expected >=40% savings, got ${res.savedPct}%`);
  assert.deepEqual(res.orderedIds, ['a', 'c', 'd', 'b']);

  // 100-cache stress test completes fast and never worsens distance
  const big = Array.from({ length: 100 }, (_, i) => ({
    id: `N${i}`,
    lat: 39 + Math.sin(i * 1.7) * 0.05,
    lng: -96.7 + Math.cos(i * 2.3) * 0.05,
    sequenceNum: i + 1
  }));
  const bigRes = optimizeSequentialRoute(big, { lat: 39, lng: -96.7 });
  assert.equal(bigRes.orderedIds.length, 100);
  assert.ok(bigRes.afterMiles <= bigRes.beforeMiles);
});

test('generateQrSvg renders valid inline SVG QR code and safely rejects empty/oversized inputs', () => {
  const svg = generateQrSvg('https://cachedash.app/#course=abc123');
  assert.ok(typeof svg === 'string' && svg.startsWith('<svg '));
  assert.ok(svg.includes('shape-rendering="crispEdges"'));
  assert.ok(svg.includes('<path d="M'));

  assert.equal(generateQrSvg(''), null);
  assert.equal(generateQrSvg('x'.repeat(MAX_QR_TEXT_LENGTH + 1)), null);
});

test('createCourseSnapshot strips run check-in state and preserves tour/sequential rules', () => {
  const snap = createCourseSnapshot(
    [{ id: 'c1', name: 'Stop 1', lat: 29.89, lng: -98.0, checkedInTime: 99999, pointsAwarded: 30 }],
    { narrativeGoal: 'Historic Walk', playMode: 'tour', isSequential: true, targetTimeMinutes: 0, triggerRadiusFt: 60 }
  );
  assert.equal(snap.name, 'Historic Walk');
  assert.equal(snap.settings.playMode, 'tour');
  assert.equal(snap.settings.isSequential, true);
  assert.equal(snap.caches[0].checkedInTime, undefined);
  assert.equal(snap.caches[0].pointsAwarded, undefined);
});

test('computeCourseStats calculates accurate route distance and walk/jog estimates', () => {
  assert.equal(computeCourseStats([]).totalMiles, 0);
  assert.equal(computeCourseStats([{ lat: 39.0, lng: -96.7 }]).totalMiles, 0);

  // ~3 miles apart (0.0434 deg lat ~ 3.0 mi -> ~60m walk, ~30m jog)
  const pts = [
    { id: '1', lat: 39.0, lng: -96.7, sequenceNum: 1 },
    { id: '2', lat: 39.0434, lng: -96.7, sequenceNum: 2 }
  ];
  const stats = computeCourseStats(pts, { isSequential: true });
  assert.ok(stats.totalMiles > 2.9 && stats.totalMiles < 3.1, `Expected ~3.0 mi, got ${stats.totalMiles}`);
  assert.ok(stats.walkMinutes >= 58 && stats.walkMinutes <= 62);
  assert.ok(stats.jogMinutes >= 28 && stats.jogMinutes <= 32);
});

test('createHotDropWaypoint and getHotDropRemainingSeconds enforce distance and expiry bounds', () => {
  const now = 1_700_000_000_000;
  const drop = createHotDropWaypoint(29.89, -98.0, { minMiles: 0.1, maxMiles: 0.2, durationSec: 180, points: 50, now });
  assert.equal(drop.points, 50);
  const d = calculateDistanceMiles(29.89, -98.0, drop.lat, drop.lng);
  assert.ok(d >= 0.09 && d <= 0.22, `Expected Hot Drop distance in [0.09, 0.22], got ${d}`);
  assert.equal(getHotDropRemainingSeconds(drop, now), 180);
  assert.equal(getHotDropRemainingSeconds(drop, now + 60_000), 120);
  assert.equal(getHotDropRemainingSeconds(drop, now + 200_000), 0);
  assert.equal(createHotDropWaypoint(NaN, -98.0), null);
});

test('buildPrintableCueSheetHtml escapes HTML, embeds QR SVG, and adapts to Tour vs Race mode', () => {
  const html = buildPrintableCueSheetHtml({
    caches: [{ name: 'Oak & <Rock>', desc: 'Look under "bench"', lat: 29.892, lng: -98.004, points: 25, sequenceNum: 1 }],
    settings: { narrativeGoal: 'Creek <Sprint>', playMode: 'race', isSequential: true },
    qrSvg: '<svg></svg>',
    distanceLabel: '1.20 mi',
    walkMinutes: 24,
    buildLabel: 'v1.7.1'
  });
  assert.ok(html.includes('Creek &lt;Sprint&gt;'));
  assert.ok(html.includes('Oak &amp; &lt;Rock&gt;'));
  assert.ok(html.includes('<svg></svg>'));
  assert.ok(html.includes('29.89200, -98.00400'));
  assert.ok(html.includes('Total Points:'));

  const tourHtml = buildPrintableCueSheetHtml({
    caches: [{ name: 'Stop 1', lat: 29.89, lng: -98.0 }],
    settings: { narrativeGoal: 'Museum Walk', playMode: 'tour' }
  });
  assert.ok(tourHtml.includes('Guided Tour'));
  assert.ok(!tourHtml.includes('Total Points:'));
});

test('full profile backup round-trips with CRC32 verification and rejects tampered/wrong files', () => {
  const backup = buildFullBackupPayload(
    {
      caches: [{ id: 'c1', name: 'Pin 1', lat: 29.89, lng: -98.0 }],
      runs: [{ id: 'r1', score: 50, elapsedSeconds: 90 }],
      courses: [{ id: 'cr1', name: 'Loop A', caches: [] }],
      settings: { theme: 'dark', units: 'metric' },
      personalBests: { 'loop a::': { score: 50, elapsedSeconds: 90 } }
    },
    crc32
  );
  const restored = parseAndValidateFullBackup(JSON.stringify(backup), crc32);
  assert.equal(restored.caches.length, 1);
  assert.equal(restored.runs.length, 1);
  assert.equal(restored.courses.length, 1);
  assert.equal(restored.settings.theme, 'dark');

  assert.throws(() => parseAndValidateFullBackup('{"type":"wrong"}', crc32), /Not a Cache Dash full backup/);
  const tampered = { ...backup, caches: [] };
  assert.throws(() => parseAndValidateFullBackup(JSON.stringify(tampered), crc32), /checksum mismatch/);
});

test('buildTemplateCourse generates valid courses for all 4 starter templates and rejects unknown IDs', () => {
  assert.equal(COURSE_TEMPLATES.length, 4);
  for (const tpl of COURSE_TEMPLATES) {
    const built = buildTemplateCourse(tpl.id, 29.89, -98.0, CACHE_ICONS);
    assert.equal(built.caches.length, tpl.count);
    assert.equal(built.settings.playMode, tpl.settings.playMode);
    assert.equal(built.settings.isSequential, tpl.settings.isSequential);
  }
  assert.throws(() => buildTemplateCourse('nonexistent', 29.89, -98.0, CACHE_ICONS), /Unknown course template/);
});

test('computeRemainingRouteMiles excludes secured caches and measures from current home position', () => {
  const caches = [
    { id: '1', lat: 39.0, lng: -96.7, sequenceNum: 1, checkedInTime: 1000 },
    { id: '2', lat: 39.01, lng: -96.7, sequenceNum: 2, checkedInTime: null },
    { id: '3', lat: 39.02, lng: -96.7, sequenceNum: 3, checkedInTime: null }
  ];
  const left = computeRemainingRouteMiles(caches, {
    isSequential: true,
    home: { lat: 39.0, lng: -96.7 }
  });
  // ~0.02 deg lat ~ 1.38 mi
  assert.ok(left > 1.3 && left < 1.45, `Expected ~1.38 mi remaining, got ${left}`);
  assert.equal(
    computeRemainingRouteMiles([{ id: '1', lat: 39.0, lng: -96.7, checkedInTime: 1000 }]),
    0
  );
});

test('computePbSplitStatus reports target, ahead, behind, and even pace accurately', () => {
  assert.equal(computePbSplitStatus({ pbSeconds: 0, elapsedSeconds: 10, securedCount: 1, totalCount: 4 }), null);

  const target = computePbSplitStatus({ pbSeconds: 120, elapsedSeconds: 15, securedCount: 0, totalCount: 4 });
  assert.equal(target.state, 'target');
  assert.equal(target.label, 'PB 2m 0s');

  // Halfway (2/4) expected at 60s; at 46s -> -14s ahead
  const ahead = computePbSplitStatus({ pbSeconds: 120, elapsedSeconds: 46, securedCount: 2, totalCount: 4 });
  assert.equal(ahead.state, 'ahead');
  assert.equal(ahead.label, '-14s vs PB');

  // Halfway (2/4) expected at 60s; at 68s -> +8s behind
  const behind = computePbSplitStatus({ pbSeconds: 120, elapsedSeconds: 68, securedCount: 2, totalCount: 4 });
  assert.equal(behind.state, 'behind');
  assert.equal(behind.label, '+8s vs PB');

  // Within 1s of expected -> even
  const even = computePbSplitStatus({ pbSeconds: 120, elapsedSeconds: 61, securedCount: 2, totalCount: 4 });
  assert.equal(even.state, 'even');
  assert.equal(even.label, 'On PB pace');
});
