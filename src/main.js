import 'leaflet/dist/leaflet.css';
import './style.css';
import L from 'leaflet';
import {
  loadAllCaches,
  saveCache,
  deleteCache,
  deleteAllCaches,
  loadRunHistory,
  saveRunRecord,
  deleteRunRecord,
  createCourseSnapshot,
  loadSavedCourses,
  saveCourseToLibrary,
  deleteSavedCourse,
  crc32,
  state,
  loadSettings,
  saveSettings,
  createDefaultSettings
} from './store.js';
import { buildGpxDocument, downloadGpxFile } from './gpx.js';
import {
  escapeHtml,
  showToast,
  showGpsPill,
  hideGpsPill,
  showCustomModal,
  dismissActiveModal
} from './ui.js';
import {
  calculateDistanceMiles,
  calculateBearing,
  bearingToCardinal,
  formatDistance as formatDistanceWithUnits,
  formatTriggerRadius as formatTriggerRadiusWithUnits,
  computeComboMultiplier,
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
} from './geo.js';
import { getHomeLocation, generateRandomCaches } from './random_caches.js';
import { CACHE_ICONS } from './icons.js';
import { computeCourseTileUrls, precacheTiles } from './tiles.js';
import {
  encodeCourseToShareToken,
  decodeCourseFromShareToken,
  buildShareCourseUrl,
  extractShareTokenFromInput
} from './share.js';
import { generateQrSvg } from './qr.js';
import { buildPrintableCueSheetHtml } from './print.js';
import { buildFullBackupPayload, parseAndValidateFullBackup } from './backup.js';
import { COURSE_TEMPLATES, buildTemplateCourse } from './templates.js';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.4.0';
export const GIT_SHA = typeof __GIT_SHA__ !== 'undefined' ? __GIT_SHA__ : 'dev';
export const BUILD_LABEL = `v${APP_VERSION} · ${GIT_SHA}`;
import {
  getMasterVolume as getAudioMasterVolume,
  playTargetLockTick as audioTargetLockTick,
  playCaptureChime as audioCaptureChime,
  playVictoryFanfare as audioVictoryFanfare,
  playRedAlert as audioRedAlert,
  speakLocal as audioSpeakLocal,
  stopSonarLoop,
  scheduleSonarPing as audioScheduleSonarPing
} from './audio.js';
import { marked } from 'marked';
import faqRaw from '../FAQ.md?raw';
import NoSleep from 'nosleep.js';

export { calculateDistanceMiles, calculateBearing, CACHE_ICONS };

// --- Runtime State ---
let map = null;
let mapLayers = {};
let currentMapStyle = 'street';

let currentCacheMarker = null;
let activeCacheId = null;
let currentLocationMarker = null;
let gpsAccuracyCircle = null;
let adversaryMarker = null;
let adversaryDangerCircle = null;
let targetTetherLayer = null;
let targetRadiusCircle = null;
let sequenceRouteLayer = null;
let runTrailLayer = null;
let runTrailPoints = [];
let historyPreviewLayer = null;
let activeHotDrop = null;
let hotDropMarker = null;
let hotDropSpawnedThisRun = false;

let gameTimerInterval = null;
let wakeLock = null;
let autoConfirmActive = false;
let isStartingRace = false;
let isSavingCache = false;
let lastAlertTime = 0;
let selectedIconId = 'box';
let rosterSortMode = 'sequence'; // 'sequence' | 'distance'
let rosterStatusFilter = 'all'; // 'all' | 'remaining' | 'secured'
let rosterSearchQuery = '';
let rosterActiveTab = 'caches'; // 'caches' | 'history'
let simGpsEnabled = false;
let activeDrawerId = null;
let lastFocusedElement = null;

window.isAutoCenter = true;

const mapMarkers = {};
const noSleep = new NoSleep();

// --- Utilities ---
function getStoredHome() {
  const raw = localStorage.getItem('locus_home');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (Number.isFinite(parsed?.lat) && Number.isFinite(parsed?.lng)) return parsed;
  } catch (_) {}
  return null;
}

function setStoredHome(lat, lng) {
  localStorage.setItem('locus_home', JSON.stringify({ lat, lng }));
}

function formatShortDuration(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return h > 0 ? `${h}h ${m}m ${rem}s` : `${m}m ${rem}s`;
}

function loadPersonalBests() {
  try {
    const raw = localStorage.getItem('locus_pbs');
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function getCoursePersonalBest() {
  if (!state.caches || state.caches.length === 0) return null;
  const key = computeCourseKey(state.settings.narrativeGoal, state.caches);
  const mapObj = loadPersonalBests();
  return mapObj[key] || null;
}

function recordCoursePersonalBest(runStats) {
  if (!state.caches || state.caches.length === 0) return { isNewBest: false, record: null };
  const key = computeCourseKey(state.settings.narrativeGoal, state.caches);
  const mapObj = loadPersonalBests();
  const res = evaluatePersonalBest(mapObj[key] || null, runStats);
  if (res.isNewBest) {
    mapObj[key] = res.record;
    try {
      localStorage.setItem('locus_pbs', JSON.stringify(mapObj));
    } catch (_) {}
  }
  return res;
}

function formatDistance(miles) {
  return formatDistanceWithUnits(miles, state.settings.units || 'imperial');
}

function formatTriggerRadius(feet) {
  return formatTriggerRadiusWithUnits(feet, state.settings.units || 'imperial');
}

// --- Wake Lock ---
async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch (_) {}
  try {
    if (!noSleep.isEnabled) noSleep.enable();
  } catch (_) {}
}

async function releaseWakeLock() {
  if (wakeLock !== null) {
    try {
      await wakeLock.release();
    } catch (_) {}
    wakeLock = null;
  }
  try {
    if (noSleep.isEnabled) noSleep.disable();
  } catch (_) {}
}

// --- Audio & Local TTS Engine (delegated to src/audio.js) ---
const getMasterVolume = () => getAudioMasterVolume(state.settings);
const playTargetLockTick = () => audioTargetLockTick(state.settings);
const playCaptureChime = (combo = 1) => audioCaptureChime(state.settings, combo);
const playVictoryFanfare = () => audioVictoryFanfare(state.settings);
const playRedAlert = () => audioRedAlert(state.settings);
const speakLocal = (text) => audioSpeakLocal(state.settings, text);

function scheduleSonarPing() {
  audioScheduleSonarPing({
    getSettings: () => state.settings,
    getCaches: () => state.caches,
    getHome: getStoredHome,
    calcDistanceMiles: calculateDistanceMiles
  });
}

// --- Theme & Map Style ---
function applyTheme(theme) {
  const safeTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', safeTheme);
  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.themeChoice === safeTheme);
  });
}

function applyUnitsUI(units) {
  const safeUnits = units === 'metric' ? 'metric' : 'imperial';
  document.querySelectorAll('[data-units-choice]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.unitsChoice === safeUnits);
  });
  const radiusDisplay = document.getElementById('trigger-radius-display');
  if (radiusDisplay) {
    radiusDisplay.textContent = formatTriggerRadius(state.settings.triggerRadiusFt || 75);
  }
  updateDistanceBadge();
  if (activeDrawerId === 'roster-drawer') renderRoster();
}

function applyMapStyle(styleKey, notify = false) {
  const valid = ['street', 'satellite', 'topo'].includes(styleKey) ? styleKey : 'street';
  currentMapStyle = valid;
  if (map) {
    Object.entries(mapLayers).forEach(([key, layer]) => {
      if (key === valid) {
        if (!map.hasLayer(layer)) layer.addTo(map);
      } else if (map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
    });
    const container = document.getElementById('map-container');
    if (container) {
      container.classList.toggle('map-street-tiles', valid === 'street');
    }
  }

  const tagMap = { street: 'MAP', satellite: 'SAT', topo: 'TOPO' };
  const labelMap = { street: 'Street', satellite: 'Satellite', topo: 'Topographic' };
  const tagEl = document.getElementById('map-style-tag');
  const toggleBtn = document.getElementById('btn-map-toggle');
  if (tagEl) tagEl.textContent = tagMap[valid];
  if (toggleBtn) toggleBtn.title = `Map Style: ${labelMap[valid]}`;

  document.querySelectorAll('[data-map-choice]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mapChoice === valid);
  });

  if (notify) showToast(`Map view: ${labelMap[valid]}`, 'info', 1800);
}

window.toggleMapLayer = async () => {
  const order = ['street', 'satellite', 'topo'];
  const next = order[(order.indexOf(currentMapStyle) + 1) % order.length];
  applyMapStyle(next, true);
  await saveSettings({ mapStyle: next });
};

// --- Drawer Management (Accessible + Escape + Focus Restore) ---
function openDrawerById(id) {
  closeAllDrawers(false);
  const drawer = document.getElementById(id);
  const backdrop = document.getElementById('drawer-backdrop');
  if (!drawer || !backdrop) return;

  lastFocusedElement = document.activeElement;
  activeDrawerId = id;
  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');

  // Keep map interactive when placing/editing a cache pin
  const isInteractiveMapDrawer = id === 'designer-drawer';
  document.body.classList.toggle('designer-open', isInteractiveMapDrawer);
  if (!isInteractiveMapDrawer) {
    backdrop.classList.add('active');
    backdrop.setAttribute('aria-hidden', 'false');
  } else {
    backdrop.classList.remove('active');
    backdrop.setAttribute('aria-hidden', 'true');
  }

  if (id === 'roster-drawer') renderRoster();
  if (id === 'settings-drawer') syncSettingsUI();

  const firstFocusable = drawer.querySelector('input, button, textarea, select');
  if (firstFocusable) setTimeout(() => firstFocusable.focus(), 80);
}

function closeAllDrawers(restoreFocus = true) {
  const wasDesigner = activeDrawerId === 'designer-drawer';
  document.querySelectorAll('.drawer.open').forEach((d) => {
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
  });
  const backdrop = document.getElementById('drawer-backdrop');
  if (backdrop) {
    backdrop.classList.remove('active');
    backdrop.setAttribute('aria-hidden', 'true');
  }
  activeDrawerId = null;
  document.body.classList.remove('designer-open');

  if (wasDesigner) {
    if (currentCacheMarker && map) {
      map.removeLayer(currentCacheMarker);
      currentCacheMarker = null;
    }
    activeCacheId = null;
    renderAllSavedPins();
  }

  if (restoreFocus && lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
    lastFocusedElement = null;
  }
}

// --- Mission Header & Dock Status Sync ---
function getTotalPossibleScore() {
  return (state.caches || []).reduce((sum, c) => {
    if (c.checkedInTime) return sum + (c.pointsAwarded || 0);
    return sum + (c.points !== undefined ? c.points : 10);
  }, 0);
}

const isTourMode = () => state.settings.playMode === 'tour';

function updateMissionHeader() {
  const count = state.caches.length;
  const totalPts = state.caches.reduce((s, c) => s + (c.points !== undefined ? c.points : 10), 0);
  const goal = state.settings.narrativeGoal || 'Find the hidden treasures around town!';
  const story = (state.settings.narrativeStory || '').trim();
  const targetMins = state.settings.targetTimeMinutes || 0;
  const adv = state.settings.game?.adversary;
  const tour = isTourMode();

  const titleEl = document.getElementById('narrative-text');
  if (titleEl) titleEl.textContent = goal;

  const countChip = document.getElementById('meta-cache-count');
  if (countChip) countChip.textContent = `${count} ${count === 1 ? (tour ? 'Stop' : 'Cache') : (tour ? 'Stops' : 'Caches')}`;

  const ptsChip = document.getElementById('meta-points-total');
  if (ptsChip) {
    ptsChip.hidden = tour;
    ptsChip.textContent = `${totalPts} pts`;
  }

  const modeChip = document.getElementById('meta-mode-chip');
  if (modeChip) {
    modeChip.textContent = tour
      ? (state.settings.isSequential ? 'Guided Tour · Seq' : 'Guided Tour')
      : (state.settings.isSequential ? 'Sequential' : 'Free Roam');
  }

  const routeChip = document.getElementById('meta-route-chip');
  if (routeChip) {
    if (count >= 2) {
      const stats = computeCourseStats(state.caches, {
        isSequential: !!state.settings.isSequential,
        startPoint: getStoredHome()
      });
      const estMins = stats.walkMinutes;
      const estLabel = estMins >= 60 ? `${Math.floor(estMins / 60)}h ${estMins % 60}m` : `${estMins}m`;
      routeChip.hidden = false;
      routeChip.textContent = `${state.settings.isSequential ? '' : '~'}${formatDistance(stats.totalMiles)} · ${estLabel} walk`;
      routeChip.title = `Estimated walk (~3 mph): ${estLabel} · Jog (~6 mph): ${stats.jogMinutes}m`;
    } else {
      routeChip.hidden = true;
    }
  }

  const playBtn = document.getElementById('btn-play-game');
  const playLabel = playBtn?.querySelector('span');
  if (playLabel) playLabel.textContent = tour ? 'Tour' : 'Start';
  if (playBtn) playBtn.setAttribute('aria-label', tour ? 'Start tour' : 'Start race');

  const stopBtn = document.getElementById('btn-stop-game');
  const stopLabel = stopBtn?.querySelector('span');
  if (stopLabel) stopLabel.textContent = tour ? 'End Tour' : 'Stop Race';
  if (stopBtn) stopBtn.setAttribute('aria-label', tour ? 'End tour' : 'Stop race');

  const timerChip = document.getElementById('meta-timer-chip');
  if (timerChip) timerChip.textContent = targetMins > 0 ? `${targetMins}m Limit` : 'Open Timer';

  const pbChip = document.getElementById('meta-pb-chip');
  if (pbChip) {
    const pb = getCoursePersonalBest();
    if (pb) {
      pbChip.hidden = false;
      pbChip.textContent = `PB: ${pb.score} pts · ${formatShortDuration(pb.elapsedSeconds)}`;
    } else {
      pbChip.hidden = true;
    }
  }

  const storyBtn = document.getElementById('btn-read-story');
  if (storyBtn) storyBtn.hidden = !story;

  const rosterBadge = document.getElementById('dock-roster-count');
  if (rosterBadge) rosterBadge.textContent = String(count);

  const hunterBtn = document.getElementById('btn-adversary-mode');
  const hunterDot = document.getElementById('hunter-active-dot');
  const hunterLbl = document.getElementById('dock-hunter-label');
  const hunterActive = !!(adv?.isActive && adv?.speedLevel > 0);
  if (hunterBtn) hunterBtn.classList.toggle('hunter-on', hunterActive);
  if (hunterDot) hunterDot.hidden = !hunterActive;
  if (hunterLbl) {
    const names = { 1: 'Stalker', 2: 'Hunter', 3: 'Slayer' };
    hunterLbl.textContent = hunterActive ? names[adv.speedLevel] || 'Hunter' : 'Hunter';
  }

  const simBadge = document.getElementById('virtual-gps-badge');
  if (simBadge) simBadge.hidden = !simGpsEnabled;

  const offlineBadge = document.getElementById('offline-status-badge');
  if (offlineBadge) offlineBadge.hidden = navigator.onLine !== false;
}

// --- Map Initialization ---
async function initMap() {
  map = L.map('map-container', {
    zoomControl: false,
    attributionControl: true
  }).setView([39.09, -96.71], 5);

  mapLayers = {
    street: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }),
    satellite: L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri'
      }
    ),
    topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17,
      attribution: '&copy; OpenTopoMap'
    })
  };

  // Unlock Follow Mode whenever the user drags the map manually
  map.on('dragstart', () => {
    if (window.isAutoCenter) {
      setFollowMode(false);
    }
  });

  // Map Click: Drop/move pin while Designer Drawer is open, OR simulate GPS movement in Indoor Test Mode
  map.on('click', (e) => {
    if (activeDrawerId === 'designer-drawer') {
      updateDraftMarker(e.latlng, true);
      return;
    }
    if (simGpsEnabled && state.settings.game?.isActive) {
      setStoredHome(e.latlng.lat, e.latlng.lng);
      updateUserLocationMarker(e.latlng.lat, e.latlng.lng, 10);
      showToast('Simulated GPS moved', 'info', 1200);
    }
  });

  // Load persisted settings and caches
  try {
    await loadSettings();
    await loadAllCaches();
    await loadRunHistory();
    await loadSavedCourses();

    applyTheme(state.settings.theme);
    applyMapStyle(state.settings.mapStyle || 'street', false);
    applyUnitsUI(state.settings.units || 'imperial');
    updateMissionHeader();

    if (state.settings.game?.isActive) {
      startGameLoop(true);
    }

    renderAllSavedPins();
    updateDistanceBadge();
  } catch (err) {
    console.error('Failed to load local IndexedDB:', err);
    showToast('Could not load saved local data.', 'error');
  }

  startLocationWatcher();
}

function setFollowMode(enabled) {
  window.isAutoCenter = !!enabled;
  const btn = document.getElementById('btn-my-location');
  if (btn) {
    btn.classList.toggle('active', window.isAutoCenter);
    btn.setAttribute('aria-pressed', String(window.isAutoCenter));
    btn.title = window.isAutoCenter ? 'Following Location (Tap to unlock)' : 'Center on My Location';
  }
}

function updateUserLocationMarker(lat, lng, accuracyMeters = null) {
  const latlng = { lat, lng };
  if (!currentLocationMarker) {
    const gpsDotIcon = L.divIcon({
      className: 'user-location-dot',
      html: '<div class="user-gps-dot"></div>',
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    });
    currentLocationMarker = L.marker(latlng, { icon: gpsDotIcon, zIndexOffset: 1000, interactive: false }).addTo(map);
  } else {
    currentLocationMarker.setLatLng(latlng);
  }

  if (Number.isFinite(accuracyMeters) && accuracyMeters > 0 && accuracyMeters < 500) {
    if (!gpsAccuracyCircle) {
      gpsAccuracyCircle = L.circle(latlng, {
        radius: accuracyMeters,
        color: '#2563eb',
        weight: 1,
        fillColor: '#3b82f6',
        fillOpacity: 0.1,
        interactive: false
      }).addTo(map);
    } else {
      gpsAccuracyCircle.setLatLng(latlng).setRadius(accuracyMeters);
    }
  }

  if (state.settings.game?.isActive) {
    recordRunTrailPoint(lat, lng);
    if (window.isAutoCenter && map) {
      map.panTo(latlng, { animate: true });
    }
  }
  updateDistanceBadge();
  updateActiveOverlayLines();
}

// --- Live GPS Breadcrumb Trail, History Preview & Signature Capture Burst ---
// --- Time-Limited 5x Hot Drop Engine ---
function despawnHotDrop() {
  if (hotDropMarker && map) {
    map.removeLayer(hotDropMarker);
    hotDropMarker = null;
  }
  activeHotDrop = null;
  const badge = document.getElementById('hot-drop-badge');
  if (badge) badge.hidden = true;
}

function maybeSpawnHotDrop() {
  if (
    !map ||
    !state.settings.game?.isActive ||
    isTourMode() ||
    state.settings.hotDropsEnabled === false ||
    activeHotDrop ||
    hotDropSpawnedThisRun ||
    state.caches.length < 2
  ) {
    return;
  }
  const home = getStoredHome() || map.getCenter();
  const drop = createHotDropWaypoint(home.lat, home.lng, {
    minMiles: 0.08,
    maxMiles: 0.24,
    durationSec: 180,
    points: 50
  });
  if (!drop) return;

  activeHotDrop = drop;
  hotDropSpawnedThisRun = true;

  const icon = L.divIcon({
    className: 'custom-l-icon',
    html: `<div class="pin-bubble pin-hotdrop">5x</div>`,
    iconSize: [46, 46],
    iconAnchor: [23, 23]
  });

  hotDropMarker = L.marker([drop.lat, drop.lng], { icon, zIndexOffset: 950 }).addTo(map);
  hotDropMarker.bindPopup(
    () => {
      const rem = getHotDropRemainingSeconds(activeHotDrop);
      const mins = Math.floor(rem / 60);
      const secs = String(rem % 60).padStart(2, '0');
      const h = getStoredHome();
      const d = h ? calculateDistanceMiles(h.lat, h.lng, drop.lat, drop.lng) : Infinity;
      return `
        <div class="popup-card">
          <div class="popup-head">
            <h3 class="popup-title">🔥 5x Hot Drop</h3>
            <span class="popup-pts">+${drop.points} pts</span>
          </div>
          <div class="popup-dist">${Number.isFinite(d) ? `${formatDistance(d)} · ` : ''}Expires in ${mins}:${secs}</div>
          <p class="popup-desc">Time-limited bonus beacon! Grab it before the countdown hits zero.</p>
          <div class="popup-actions">
            <button type="button" onclick="window.actionClaimHotDrop()" class="popup-btn popup-btn-amber">Claim +${drop.points} pts</button>
          </div>
        </div>`;
    },
    {
      minWidth: 220,
      autoPan: true,
      autoPanPaddingTopLeft: L.point(16, 200),
      autoPanPaddingBottomRight: L.point(76, 115)
    }
  );

  showToast(`🔥 5x Hot Drop spawned nearby (+${drop.points} pts, 3:00)!`, 'warning', 3800);
  speakLocal('Five X Hot Drop spawned nearby! Three minutes to claim.');
}

window.actionClaimHotDrop = async () => {
  if (!activeHotDrop || !state.settings.game?.isActive) return;
  const drop = activeHotDrop;
  if (map) map.closePopup();
  despawnHotDrop();

  const newScore = (state.settings.game?.score || 0) + drop.points;
  await saveSettings({
    game: {
      ...state.settings.game,
      score: newScore,
      bestCombo: Math.max(state.settings.game?.bestCombo || 1, 5)
    }
  });
  playCaptureChime(3);
  spawnCaptureBurst(drop.lat, drop.lng, drop.points, 5);
  updateDistanceBadge();
  showToast(`🔥 Claimed 5x Hot Drop! +${drop.points} pts!`, 'success', 3000);
};

function clearHistoryTrailPreview() {
  if (historyPreviewLayer && map) {
    map.removeLayer(historyPreviewLayer);
    historyPreviewLayer = null;
  }
}

function previewRunTrailOnMap(run) {
  if (!map || !Array.isArray(run?.trail) || run.trail.length < 2) {
    showToast('No recorded GPS path for this run.', 'info', 2200);
    return;
  }
  clearHistoryTrailPreview();
  closeAllDrawers(false);
  setFollowMode(false);
  historyPreviewLayer = L.polyline(run.trail, {
    color: '#2563eb',
    weight: 4.5,
    opacity: 0.85,
    dashArray: '2 8',
    lineCap: 'round',
    lineJoin: 'round',
    interactive: false
  }).addTo(map);
  map.fitBounds(L.latLngBounds(run.trail), {
    paddingTopLeft: [36, 195],
    paddingBottomRight: [76, 115],
    maxZoom: 17
  });
  showToast(`Previewing trail: ${run.goal || 'Run'}`, 'info', 8000, {
    label: 'Clear',
    onClick: () => clearHistoryTrailPreview()
  });
}

function clearRunTrail() {
  runTrailPoints = [];
  if (runTrailLayer && map) {
    map.removeLayer(runTrailLayer);
    runTrailLayer = null;
  }
}

function recordRunTrailPoint(lat, lng) {
  if (!map || !state.settings.game?.isActive) return;
  const { added, deltaMiles } = appendTrailPoint(runTrailPoints, lat, lng);
  if (!added) return;

  if (deltaMiles > 0) {
    state.settings.game.distanceMiles = (state.settings.game.distanceMiles || 0) + deltaMiles;
  }

  if (!runTrailLayer) {
    runTrailLayer = L.polyline(runTrailPoints, {
      color: '#16a34a',
      weight: 4,
      opacity: 0.72,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false
    }).addTo(map);
  } else {
    runTrailLayer.addLatLng([lat, lng]);
  }
}

function spawnCaptureBurst(lat, lng, points, combo = 1) {
  if (!map) return;
  const isCombo = combo > 1;
  const label = isCombo ? `+${points} pts · ${combo}x!` : `+${points} pts`;
  const burstIcon = L.divIcon({
    className: 'capture-burst-icon',
    html: `
      <div class="capture-burst-wrap" aria-hidden="true">
        <div class="capture-burst-ring ${isCombo ? 'is-combo' : ''}"></div>
        <div class="capture-score-pop ${isCombo ? 'is-combo' : ''}">${label}</div>
      </div>`,
    iconSize: [120, 120],
    iconAnchor: [60, 60]
  });
  const burstMarker = L.marker([lat, lng], {
    icon: burstIcon,
    interactive: false,
    zIndexOffset: 1400
  }).addTo(map);
  setTimeout(() => {
    if (map && map.hasLayer(burstMarker)) map.removeLayer(burstMarker);
  }, 1150);

  const scoreBadge = document.getElementById('game-score-badge');
  if (scoreBadge) {
    scoreBadge.classList.remove('score-pulse');
    void scoreBadge.offsetWidth;
    scoreBadge.classList.add('score-pulse');
  }
}

// --- Live Location Watcher ---
async function startLocationWatcher() {
  // Compass Orientation fallback when stationary
  if (window.DeviceOrientationEvent) {
    window.addEventListener('deviceorientationabsolute', (e) => {
      if (typeof e.alpha === 'number') {
        window.locusUserCompass = (360 - e.alpha) % 360;
        if (state.settings.game?.isActive) updateDistanceBadge();
      }
    });
    window.addEventListener('deviceorientation', (e) => {
      if (typeof e.webkitCompassHeading === 'number') {
        window.locusUserCompass = e.webkitCompassHeading;
        if (state.settings.game?.isActive) updateDistanceBadge();
      } else if (typeof e.alpha === 'number' && !('ondeviceorientationabsolute' in window)) {
        window.locusUserCompass = (360 - e.alpha) % 360;
        if (state.settings.game?.isActive) updateDistanceBadge();
      }
    });
  }

  try {
    const { Geolocation } = await import('@capacitor/geolocation');
    await Geolocation.watchPosition({ enableHighAccuracy: true }, (position, err) => {
      if (!err && position && !simGpsEnabled) {
        if (typeof position.coords.heading === 'number' && !Number.isNaN(position.coords.heading)) {
          window.locusUserHeading = position.coords.heading;
        }
        hideGpsPill();
        setStoredHome(position.coords.latitude, position.coords.longitude);
        updateUserLocationMarker(position.coords.latitude, position.coords.longitude, position.coords.accuracy);
      }
    });
  } catch (_) {
    if ('geolocation' in navigator) {
      navigator.geolocation.watchPosition(
        (pos) => {
          if (simGpsEnabled) return;
          if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)) {
            window.locusUserHeading = pos.coords.heading;
          }
          hideGpsPill();
          setStoredHome(pos.coords.latitude, pos.coords.longitude);
          updateUserLocationMarker(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        },
        () => {
          hideGpsPill();
        },
        { enableHighAccuracy: true, maximumAge: 5000 }
      );
    }
  }
}

// --- Target Selection Helper (Respects Sequential Mode!) ---
function pickNextTargetId() {
  const remaining = state.caches.filter((c) => !c.checkedInTime);
  if (remaining.length === 0) return null;

  if (state.settings.isSequential) {
    remaining.sort((a, b) => (a.sequenceNum || 9999) - (b.sequenceNum || 9999));
    return remaining[0].id;
  }

  const home = getStoredHome();
  if (home) {
    let bestId = remaining[0].id;
    let minDist = Infinity;
    for (const c of remaining) {
      const d = calculateDistanceMiles(home.lat, home.lng, c.lat, c.lng);
      if (d < minDist) {
        minDist = d;
        bestId = c.id;
      }
    }
    return bestId;
  }

  return remaining[0].id;
}

// --- Active Map Visual Overlays (Tether Line, Capture Radius, Sequence Route) ---
function clearActiveOverlayLines() {
  if (targetTetherLayer && map) {
    map.removeLayer(targetTetherLayer);
    targetTetherLayer = null;
  }
  if (targetRadiusCircle && map) {
    map.removeLayer(targetRadiusCircle);
    targetRadiusCircle = null;
  }
}

function updateActiveOverlayLines() {
  clearActiveOverlayLines();
  if (!map || !state.settings.game?.isActive) return;

  const target = state.caches.find((c) => c.id === state.settings.game.activeTargetId && !c.checkedInTime);
  if (!target) return;

  // Draw Auto-Trigger capture radius ring around active target
  const radiusMeters = (state.settings.triggerRadiusFt || 75) * 0.3048;
  targetRadiusCircle = L.circle([target.lat, target.lng], {
    radius: radiusMeters,
    color: '#d97706',
    weight: 2,
    dashArray: '6 6',
    fillColor: '#fbbf24',
    fillOpacity: 0.16,
    interactive: false
  }).addTo(map);

  // Draw live dashed bearing tether from player to target
  const home = getStoredHome();
  if (home) {
    targetTetherLayer = L.polyline(
      [
        [home.lat, home.lng],
        [target.lat, target.lng]
      ],
      {
        color: '#1d4ed8',
        weight: 3,
        dashArray: '8 8',
        opacity: 0.78,
        interactive: false
      }
    ).addTo(map);
  }
}

function renderSequenceRoute() {
  if (sequenceRouteLayer && map) {
    map.removeLayer(sequenceRouteLayer);
    sequenceRouteLayer = null;
  }
  if (!map || !state.settings.isSequential || state.caches.length < 2) return;

  const sorted = [...state.caches].sort((a, b) => (a.sequenceNum || 0) - (b.sequenceNum || 0));
  const coords = sorted.map((c) => [c.lat, c.lng]);
  sequenceRouteLayer = L.polyline(coords, {
    color: '#15803d',
    weight: 3,
    dashArray: '5 9',
    opacity: 0.65,
    interactive: false
  }).addTo(map);
}

// --- Game Loop Engine ---
function setGameplayChrome(active) {
  const navContainer = document.getElementById('narrative-container');
  const preDock = document.getElementById('pre-game-dock');
  const hudPanel = document.getElementById('game-hud-panel');
  const activeBar = document.getElementById('active-game-bar');

  if (navContainer) navContainer.hidden = active;
  if (preDock) preDock.hidden = active;
  if (hudPanel) hudPanel.hidden = !active;
  if (activeBar) activeBar.hidden = !active;

  const sonarBtn = document.getElementById('btn-hud-sonar');
  if (sonarBtn) {
    sonarBtn.setAttribute('aria-pressed', String(!!state.settings.sonarEnabled));
  }
}

async function startGameLoop(isResume = false) {
  if (isStartingRace) return;
  if (state.caches.length === 0) {
    showToast('Add or scatter at least one cache before starting a race.', 'warning');
    return;
  }
  isStartingRace = true;
  try {

  requestWakeLock();
  closeAllDrawers(false);

  // Clear any old Adversary markers, hot drops, history preview & previous trail
  despawnAdversary();
  despawnHotDrop();
  if (!isResume) hotDropSpawnedThisRun = false;
  clearHistoryTrailPreview();
  if (!isResume) clearRunTrail();

  if (!isResume || !state.settings.game?.startTime) {
    // Reset previous check-ins for a fresh run
    for (const c of state.caches) {
      if (c.checkedInTime) {
        c.checkedInTime = null;
        c.pointsAwarded = 0;
        await saveCache(c);
      }
    }

    // Respect user's manual target in Free Roam; enforce #1 in Sequential Mode
    let targetIdToUse = state.settings.isSequential
      ? pickNextTargetId()
      : (state.settings.game?.activeTargetId &&
          state.caches.some((c) => c.id === state.settings.game.activeTargetId && !c.checkedInTime))
        ? state.settings.game.activeTargetId
        : pickNextTargetId();

    await saveSettings({
      game: {
        ...state.settings.game,
        isActive: true,
        startTime: Date.now(),
        score: 0,
        bestCombo: 1,
        distanceMiles: 0,
        lastCheckinTime: null,
        activeTargetId: targetIdToUse
      }
    });
  }

  // Ensure a home point exists if Indoor Test Mode is enabled so distance works immediately
  const initialHome = getStoredHome();
  if (!initialHome && map) {
    const center = map.getCenter();
    setStoredHome(center.lat, center.lng);
    updateUserLocationMarker(center.lat, center.lng);
  } else if (initialHome) {
    recordRunTrailPoint(initialHome.lat, initialHome.lng);
  }

  setGameplayChrome(true);
  renderAllSavedPins();
  updateDistanceBadge();
  updateActiveOverlayLines();
  scheduleSonarPing();

  if (gameTimerInterval) clearInterval(gameTimerInterval);

  const tick = () => {
    const now = Date.now();
    const elapsedTotalSeconds = Math.max(0, Math.floor((now - (state.settings.game.startTime || now)) / 1000));
    const targetMinutes = state.settings.targetTimeMinutes || 0;
    const timerEl = document.getElementById('game-timer');

    if (targetMinutes > 0) {
      const remainingSeconds = targetMinutes * 60 - elapsedTotalSeconds;
      if (remainingSeconds <= 0) {
        if (timerEl) {
          timerEl.classList.add('urgent');
          timerEl.textContent = '00:00:00';
        }
        stopGameLoop();
        showCustomModal(
          'Time Up!',
          `Your ${targetMinutes}-minute countdown has finished.<br><br><strong>Score:</strong> ${state.settings.game.score || 0} points`,
          { hideCancel: true, confirmText: 'Back to Map' }
        );
        return;
      }
      const h = String(Math.floor(remainingSeconds / 3600)).padStart(2, '0');
      const m = String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, '0');
      const s = String(remainingSeconds % 60).padStart(2, '0');
      if (timerEl) {
        timerEl.classList.toggle('urgent', remainingSeconds <= 60);
        timerEl.textContent = `${h}:${m}:${s}`;
      }
    } else {
      const h = String(Math.floor(elapsedTotalSeconds / 3600)).padStart(2, '0');
      const m = String(Math.floor((elapsedTotalSeconds % 3600) / 60)).padStart(2, '0');
      const s = String(elapsedTotalSeconds % 60).padStart(2, '0');
      if (timerEl) {
        timerEl.classList.remove('urgent');
        timerEl.textContent = `${h}:${m}:${s}`;
      }
    }

    // Live Combo Countdown Pill (Race Mode only)
    const comboBadge = document.getElementById('game-combo-badge');
    const lastTime = state.settings.game.lastCheckinTime;
    if (comboBadge) {
      if (!isTourMode() && lastTime) {
        const elapsed = Math.floor((now - lastTime) / 1000);
        if (elapsed <= 45) {
          comboBadge.hidden = false;
          comboBadge.textContent = `3x · ${45 - elapsed}s`;
        } else if (elapsed <= 90) {
          comboBadge.hidden = false;
          comboBadge.textContent = `2x · ${90 - elapsed}s`;
        } else {
          comboBadge.hidden = true;
        }
      } else {
        comboBadge.hidden = true;
      }
    }

    // Live PB Ghost Split Pill (Race Mode when course has a Personal Best)
    const pbSplitEl = document.getElementById('hud-pb-split');
    if (pbSplitEl) {
      const pb = !isTourMode() ? getCoursePersonalBest() : null;
      const securedNow = state.caches.filter((c) => c.checkedInTime).length;
      const split = pb
        ? computePbSplitStatus({
            pbSeconds: pb.elapsedSeconds,
            elapsedSeconds: elapsedTotalSeconds,
            securedCount: securedNow,
            totalCount: state.caches.length
          })
        : null;
      if (split) {
        pbSplitEl.hidden = false;
        pbSplitEl.textContent = split.label;
        pbSplitEl.classList.remove('ahead', 'behind', 'even', 'target');
        pbSplitEl.classList.add(split.state);
      } else {
        pbSplitEl.hidden = true;
      }
    }

    // Step Adversary Hunter Physics (Race Mode only)
    if (!isTourMode() && state.settings.game?.adversary?.isActive && state.settings.game.adversary.speedLevel > 0) {
      stepAdversary();
      updateDistanceBadge();
    }

    // Tick active 5x Hot Drop countdown
    const hotBadge = document.getElementById('hot-drop-badge');
    if (activeHotDrop) {
      const rem = getHotDropRemainingSeconds(activeHotDrop, now);
      if (rem <= 0) {
        despawnHotDrop();
        showToast('5x Hot Drop expired!', 'info', 2200);
      } else if (hotBadge) {
        const m = Math.floor(rem / 60);
        const s = String(rem % 60).padStart(2, '0');
        hotBadge.hidden = false;
        hotBadge.textContent = `🔥 5x · ${m}:${s}`;
      }
    } else if (hotBadge) {
      hotBadge.hidden = true;
    }
  };

  tick();
  gameTimerInterval = setInterval(tick, 1000);

  if (!isResume) {
    showToast('Race started! Follow the golden beacon.', 'success', 2600);
    speakLocal(`Race started. ${state.settings.narrativeGoal || ''}`);
  }
  } finally {
    isStartingRace = false;
  }
}

function despawnAdversary() {
  if (adversaryMarker && map) {
    map.removeLayer(adversaryMarker);
    adversaryMarker = null;
  }
  if (adversaryDangerCircle && map) {
    map.removeLayer(adversaryDangerCircle);
    adversaryDangerCircle = null;
  }
  document.body.classList.remove('red-alert');
}

async function stopGameLoop() {
  releaseWakeLock();
  stopSonarLoop();
  if (gameTimerInterval) {
    clearInterval(gameTimerInterval);
    gameTimerInterval = null;
  }
  despawnAdversary();
  despawnHotDrop();
  hotDropSpawnedThisRun = false;
  clearActiveOverlayLines();
  clearRunTrail();
  autoConfirmActive = false;

  await saveSettings({
    game: {
      ...state.settings.game,
      isActive: false,
      startTime: null
    }
  });

  setGameplayChrome(false);
  updateMissionHeader();
  renderAllSavedPins();
  updateDistanceBadge();
}

// --- Live HUD Telemetry & Proximity Logic ---
export function updateDistanceBadge() {
  const distValEl = document.getElementById('hud-distance-value');
  const bearingEl = document.getElementById('hud-bearing-text');
  const arrowEl = document.getElementById('hud-compass-arrow');
  const fillEl = document.getElementById('hud-proximity-fill');
  const targetNameEl = document.getElementById('hud-target-name');
  const progressPillEl = document.getElementById('hud-progress-pill');
  const scoreBadgeEl = document.getElementById('game-score-badge');
  const advBadge = document.getElementById('adv-status-badge');
  const checkinBtn = document.getElementById('btn-proximity-checkin');
  const checkinLabel = document.getElementById('proximity-checkin-label');

  const gameActive = !!state.settings.game?.isActive;
  const targetId = state.settings.game?.activeTargetId;
  const homeLoc = getStoredHome();

  const securedCount = state.caches.filter((c) => c.checkedInTime).length;
  if (progressPillEl) progressPillEl.textContent = `${securedCount} / ${state.caches.length}`;
  if (scoreBadgeEl) {
    scoreBadgeEl.textContent = isTourMode()
      ? 'Guided Tour'
      : `${state.settings.game?.score || 0} / ${getTotalPossibleScore()} pts`;
  }

  const routeTelEl = document.getElementById('hud-route-telemetry');
  if (routeTelEl) {
    if (gameActive && homeLoc) {
      const walkedMi = state.settings.game?.distanceMiles || 0;
      const leftMi = computeRemainingRouteMiles(state.caches, {
        isSequential: !!state.settings.isSequential,
        home: homeLoc
      });
      routeTelEl.hidden = false;
      routeTelEl.textContent = `${formatDistance(walkedMi)} · ${formatDistance(leftMi)} left`;
      routeTelEl.title = `Distance covered: ${formatDistance(walkedMi)} · Remaining course: ${formatDistance(leftMi)}`;
    } else {
      routeTelEl.hidden = true;
    }
  }

  // --- Adversary HUD & Proximity Alarm ---
  if (advBadge) {
    const advCfg = state.settings.game?.adversary;
    if (gameActive && !isTourMode() && advCfg?.isActive && advCfg.speedLevel > 0) {
      advBadge.hidden = false;
      const names = { 1: 'Stalker', 2: 'Hunter', 3: 'Slayer' };
      let label = names[advCfg.speedLevel] || 'Hunter';
      let isDanger = false;

      if (adversaryMarker && homeLoc) {
        const advPos = adversaryMarker.getLatLng();
        const distM = calculateDistanceMiles(homeLoc.lat, homeLoc.lng, advPos.lat, advPos.lng);
        const distF = distM * 5280;
        label += ` · ${formatDistance(distM)}`;
        isDanger = distF <= 500;
        document.body.classList.toggle('red-alert', isDanger);

        if (isDanger) {
          const now = Date.now();
          if (now - lastAlertTime > 2200) {
            lastAlertTime = now;
            playRedAlert();
            if (navigator.vibrate) navigator.vibrate([180, 90, 180]);
          }
        }
      }
      advBadge.textContent = label;
      advBadge.classList.toggle('danger', isDanger);
    } else {
      advBadge.hidden = true;
      document.body.classList.remove('red-alert');
    }
  }

  if (!gameActive) {
    if (checkinBtn) checkinBtn.hidden = true;
    return;
  }

  // Auto-claim active 5x Hot Drop if player walks within trigger radius
  if (homeLoc && activeHotDrop) {
    const hotDistFt = calculateDistanceMiles(homeLoc.lat, homeLoc.lng, activeHotDrop.lat, activeHotDrop.lng) * 5280;
    if (hotDistFt <= (state.settings.triggerRadiusFt || 75)) {
      window.actionClaimHotDrop();
    }
  }

  // --- Auto-Trigger Proximity Check (Respects Sequential Order!) ---
  if (homeLoc && !autoConfirmActive) {
    const triggerRadius = state.settings.triggerRadiusFt || 75;
    const candidates = state.settings.isSequential
      ? state.caches.filter((c) => c.id === targetId && !c.checkedInTime)
      : state.caches.filter((c) => !c.checkedInTime);

    for (const c of candidates) {
      const distFt = calculateDistanceMiles(homeLoc.lat, homeLoc.lng, c.lat, c.lng) * 5280;
      if (distFt <= triggerRadius) {
        autoConfirmActive = true;
        triggerAutoConfirm(c.id, c.name || 'Geocache');
        break;
      }
    }
  }

  // --- Active Target Distance, Bearing, Proximity Bar & Quick Check-In Button ---
  const targetCache = state.caches.find((c) => c.id === targetId && !c.checkedInTime);
  if (!targetCache) {
    if (targetNameEl) targetNameEl.textContent = 'Select a target cache';
    if (distValEl) distValEl.textContent = '--';
    if (bearingEl) bearingEl.textContent = 'Tap any pin or open Targets';
    if (fillEl) fillEl.style.width = '0%';
    if (checkinBtn) checkinBtn.hidden = true;
    return;
  }

  if (targetNameEl) {
    const prefix = state.settings.isSequential ? `#${targetCache.sequenceNum || 1} ` : '';
    targetNameEl.textContent = `${prefix}${targetCache.name || 'Unnamed Cache'}`;
  }

  if (!homeLoc) {
    if (distValEl) distValEl.textContent = '--';
    if (bearingEl) bearingEl.textContent = 'Waiting for GPS…';
    if (fillEl) fillEl.style.width = '0%';
    if (checkinBtn) checkinBtn.hidden = true;
    return;
  }

  const distMiles = calculateDistanceMiles(homeLoc.lat, homeLoc.lng, targetCache.lat, targetCache.lng);
  const distFeet = distMiles * 5280;
  const bearing = calculateBearing(homeLoc.lat, homeLoc.lng, targetCache.lat, targetCache.lng);

  let rot = bearing;
  let modeNote = 'True North';
  if (typeof window.locusUserCompass === 'number') {
    rot = bearing - window.locusUserCompass;
    modeNote = 'Compass';
  } else if (typeof window.locusUserHeading === 'number' && window.locusUserHeading !== 0) {
    rot = bearing - window.locusUserHeading;
    modeNote = 'Heading';
  }

  if (distValEl) distValEl.textContent = formatDistance(distMiles);
  if (bearingEl) bearingEl.textContent = `${bearingToCardinal(bearing)} · ${Math.round(bearing)}° (${modeNote})`;
  if (arrowEl) arrowEl.style.transform = `rotate(${rot}deg)`;

  // Fill proximity progress bar smoothly from 0.5 mi down to triggerRadius
  if (fillEl) {
    const triggerFt = state.settings.triggerRadiusFt || 75;
    const pct = Math.max(4, Math.min(100, Math.round((1 - (distFeet - triggerFt) / 2000) * 100)));
    fillEl.style.width = `${pct}%`;
  }

  // Contextual thumb-zone Check-In button when within 150 ft
  if (checkinBtn && checkinLabel) {
    if (distFeet <= 150) {
      checkinBtn.hidden = false;
      checkinLabel.textContent = `Check In: ${targetCache.name || 'Target'} (${formatDistance(distMiles)})`;
      checkinBtn.onclick = () => window.actionCheckIn(targetCache.id);
    } else {
      checkinBtn.hidden = true;
    }
  }
}

function triggerAutoConfirm(cacheId, cacheName) {
  let timeLeft = 4;
  let timerInterval = null;
  let completed = false;

  const safeName = escapeHtml(cacheName);
  showCustomModal(
    'Target Reached!',
    `You entered the capture zone for <strong>${safeName}</strong>.<br><br>Auto-securing in <strong id="auto-confirm-timer" style="font-size:1.25rem; color:var(--brand-emerald);">${timeLeft}s</strong>…`,
    {
      hideDefaultButtons: true,
      htmlContent: `
        <div style="display:flex; gap:10px; margin-top:16px;">
          <button type="button" id="btn-auto-cancel" class="btn-secondary" style="flex:1;">Wait</button>
          <button type="button" id="btn-auto-confirm-now" class="btn-primary btn-emerald" style="flex:1.5;">Secure Now</button>
        </div>`
    }
  ).then(() => {
    if (timerInterval) clearInterval(timerInterval);
    if (!completed) {
      setTimeout(() => {
        autoConfirmActive = false;
      }, 5000);
    }
  });

  const completeCapture = () => {
    if (completed) return;
    completed = true;
    if (timerInterval) clearInterval(timerInterval);
    dismissActiveModal();
    window.actionCheckIn(cacheId);
    setTimeout(() => {
      autoConfirmActive = false;
    }, 1800);
  };

  timerInterval = setInterval(() => {
    timeLeft -= 1;
    const span = document.getElementById('auto-confirm-timer');
    if (span) span.textContent = `${Math.max(0, timeLeft)}s`;
    if (timeLeft <= 0) completeCapture();
  }, 1000);

  setTimeout(() => {
    const nowBtn = document.getElementById('btn-auto-confirm-now');
    const waitBtn = document.getElementById('btn-auto-cancel');
    if (nowBtn) nowBtn.onclick = completeCapture;
    if (waitBtn) waitBtn.onclick = () => dismissActiveModal();
  }, 60);
}

// --- Adversary Hunter Physics ---
function stepAdversary() {
  if (!currentLocationMarker || !state.settings.game?.isActive) return;
  const playerPos = currentLocationMarker.getLatLng();

  if (!adversaryMarker) {
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = 0.25; // miles
    const latOffset = (spawnDist / 69) * Math.cos(angle);
    const lngOffset = (spawnDist / (69 * Math.max(0.1, Math.cos((playerPos.lat * Math.PI) / 180)))) * Math.sin(angle);
    const spawnLatLng = [playerPos.lat + latOffset, playerPos.lng + lngOffset];

    const adversaryIcon = L.divIcon({
      className: 'adversary-icon',
      html: `<div class="hunter-marker-dot" aria-label="The Hunter">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" style="width:15px;height:15px;">
          <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 5a5 5 0 110 10 5 5 0 010-10z"/>
        </svg>
      </div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });

    adversaryMarker = L.marker(spawnLatLng, { icon: adversaryIcon, zIndexOffset: 999, interactive: false }).addTo(map);
    adversaryDangerCircle = L.circle(spawnLatLng, {
      radius: 152, // ~500ft alarm perimeter
      color: '#dc2626',
      weight: 1.5,
      dashArray: '4 6',
      fillColor: '#ef4444',
      fillOpacity: 0.12,
      interactive: false
    }).addTo(map);
  }

  const advPos = adversaryMarker.getLatLng();
  const speedScale = state.settings.game.adversary.speedLevel || 1;
  const step = stepAdversaryPosition(advPos.lat, advPos.lng, playerPos.lat, playerPos.lng, speedScale, 1);

  if (step.caught) {
    stopGameLoop();
    playRedAlert();
    showCustomModal(
      'Caught by The Hunter',
      'The adversary intercepted your trail and ended this run. Ready for a rematch?',
      {
        hideDefaultButtons: true,
        htmlContent: `
          <div style="display:flex; flex-direction:column; gap:10px; margin-top:16px;">
            <button type="button" onclick="window.actionPlayAgain()" class="btn-primary btn-emerald">Play Again</button>
            <button type="button" onclick="window.actionExitToMap()" class="btn-secondary">Return to Map</button>
          </div>`
      }
    );
    return;
  }

  const nextLatLng = [step.lat, step.lng];
  adversaryMarker.setLatLng(nextLatLng);
  if (adversaryDangerCircle) adversaryDangerCircle.setLatLng(nextLatLng);
}

// --- Pin Rendering ---
function createCustomIcon(iconId, isTarget = false, isFaded = false) {
  const iconObj = CACHE_ICONS.find((c) => c.id === iconId) || CACHE_ICONS[0];
  const size = isTarget ? 50 : 38;
  const classes = ['pin-bubble', isTarget ? 'pin-target' : 'pin-standard', isFaded ? 'pin-faded' : '']
    .filter(Boolean)
    .join(' ');

  return L.divIcon({
    className: 'custom-l-icon',
    html: `<div class="${classes}">${iconObj.svg}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

function renderAllSavedPins() {
  if (!map) return;

  const gameActive = !!state.settings.game?.isActive;
  const sortedCaches = [...state.caches].sort((a, b) =>
    state.settings.isSequential ? (a.sequenceNum || 0) - (b.sequenceNum || 0) : (a.timestamp || 0) - (b.timestamp || 0)
  );

  // 1. Remove markers for deleted caches only
  const activeIds = new Set(sortedCaches.map((c) => c.id));
  for (const existingId of Object.keys(mapMarkers)) {
    if (!activeIds.has(existingId)) {
      map.removeLayer(mapMarkers[existingId]);
      delete mapMarkers[existingId];
    }
  }

  // 2. Create or incrementally diff existing markers without DOM teardown
  sortedCaches.forEach((cache, index) => {
    const cacheId = cache.id;
    const isCompleted = !!cache.checkedInTime;
    const isTarget = gameActive && cacheId === state.settings.game.activeTargetId;
    const isFaded = gameActive && !isTarget && !isCompleted;
    const seqNum = cache.sequenceNum || index + 1;
    const visualKey = `${isCompleted ? 1 : 0}|${isTarget ? 1 : 0}|${isFaded ? 1 : 0}|${state.settings.isSequential ? seqNum : cache.iconId || 'box'}`;
    const desiredZ = isTarget ? 900 : isCompleted ? 100 : 300;

    const buildMarkerIcon = () => {
      if (isCompleted) {
        return L.divIcon({
          className: 'custom-l-icon-completed',
          html: `<div class="pin-bubble pin-completed"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="3" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg></div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17]
        });
      }
      if (state.settings.isSequential) {
        const size = isTarget ? 50 : 38;
        const classes = ['pin-bubble', isTarget ? 'pin-target' : 'pin-seq', isFaded ? 'pin-faded' : '']
          .filter(Boolean)
          .join(' ');
        return L.divIcon({
          className: 'custom-l-icon-sequence',
          html: `<div class="${classes}">${seqNum}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2]
        });
      }
      return createCustomIcon(cache.iconId, isTarget, isFaded);
    };

    const existingMarker = mapMarkers[cacheId];
    if (existingMarker) {
      if (!map.hasLayer(existingMarker) && activeCacheId !== cacheId) {
        existingMarker.addTo(map);
      }
      const pos = existingMarker.getLatLng();
      if (Math.abs(pos.lat - cache.lat) > 1e-7 || Math.abs(pos.lng - cache.lng) > 1e-7) {
        existingMarker.setLatLng([cache.lat, cache.lng]);
      }
      if (existingMarker._locusVisualKey !== visualKey) {
        existingMarker.setIcon(buildMarkerIcon());
        existingMarker._locusVisualKey = visualKey;
      }
      existingMarker.setZIndexOffset(desiredZ);
      if (existingMarker.dragging) {
        if (gameActive) existingMarker.dragging.disable();
        else existingMarker.dragging.enable();
      }
      return;
    }

    // Create new marker (only allow dragging outside active races)
    const marker = L.marker([cache.lat, cache.lng], {
      icon: buildMarkerIcon(),
      draggable: !gameActive,
      zIndexOffset: desiredZ
    }).addTo(map);
    marker._locusVisualKey = visualKey;

    marker.on('dragend', async (e) => {
      const liveCache = state.caches.find((c) => c.id === cacheId);
      if (!liveCache) return;
      const pos = e.target.getLatLng();
      liveCache.lat = Number(pos.lat.toFixed(6));
      liveCache.lng = Number(pos.lng.toFixed(6));
      liveCache.timestamp = Date.now();
      await saveCache(liveCache);
      renderSequenceRoute();
      updateActiveOverlayLines();
      if (activeCacheId === cacheId && activeDrawerId === 'designer-drawer') {
        document.getElementById('cache-lat').value = liveCache.lat.toFixed(5);
        document.getElementById('cache-lng').value = liveCache.lng.toFixed(5);
      }
      showToast(`Moved "${liveCache.name}"`, 'info', 1600);
    });

    marker.bindPopup(
      () => {
        const liveCache = state.caches.find((c) => c.id === cacheId);
        if (!liveCache) return '';
        const safeName = escapeHtml(liveCache.name || 'Unnamed Cache');
        const safeDesc = escapeHtml(liveCache.desc || '');
        const pts = liveCache.points !== undefined ? liveCache.points : 10;
        const home = getStoredHome();
        const distMiles = home ? calculateDistanceMiles(home.lat, home.lng, liveCache.lat, liveCache.lng) : Infinity;
        const distFeet = distMiles * 5280;

        let actionHtml = '';
        if (liveCache.checkedInTime) {
          actionHtml = `<div class="popup-btn popup-btn-emerald" style="text-align:center; cursor:default;">Secured (+${liveCache.pointsAwarded || pts} pts)</div>`;
        } else if (state.settings.game?.isActive && state.settings.game?.activeTargetId === cacheId) {
          if (distFeet <= 150) {
            actionHtml = `<button type="button" onclick="window.actionCheckIn('${cacheId}')" class="popup-btn popup-btn-emerald">Check In Now</button>`;
          } else {
            actionHtml = `
              <button type="button" class="popup-btn popup-btn-muted" disabled>Move within ${formatTriggerRadius(150)} to check in</button>
              <button type="button" onclick="window.actionOverrideCheckIn('${cacheId}')" class="popup-btn popup-btn-amber">Override Check-In</button>
            `;
          }
        } else if (state.settings.game?.isActive) {
          if (state.settings.isSequential) {
            actionHtml = `<button type="button" class="popup-btn popup-btn-muted" disabled>Locked (Sequential #${liveCache.sequenceNum || 1})</button>`;
          } else {
            actionHtml = `<button type="button" onclick="window.actionTarget('${cacheId}')" class="popup-btn popup-btn-primary">Set as Active Target</button>`;
          }
        } else {
          actionHtml = `<button type="button" onclick="window.actionEdit('${cacheId}')" class="popup-btn popup-btn-primary">Edit Cache</button>`;
        }

        const secondaryEdit = state.settings.game?.isActive
          ? `<button type="button" onclick="window.actionEdit('${cacheId}')" class="popup-btn popup-btn-ghost">Edit Details</button>`
          : '';

        return `
          <div class="popup-card">
            <div class="popup-head">
              <h3 class="popup-title">${state.settings.isSequential ? `#${liveCache.sequenceNum || 1} ` : ''}${safeName}</h3>
              <span class="popup-pts">${pts} pts</span>
            </div>
            ${Number.isFinite(distMiles) ? `<div class="popup-dist">Distance: ${formatDistance(distMiles)}</div>` : ''}
            ${safeDesc ? `<p class="popup-desc">${safeDesc}</p>` : ''}
            <div class="popup-actions">
              ${actionHtml}
              ${secondaryEdit}
            </div>
          </div>
        `;
      },
      {
        minWidth: 220,
        autoPan: true,
        autoPanPaddingTopLeft: L.point(16, 200),
        autoPanPaddingBottomRight: L.point(76, 115)
      }
    );

    // Right-click / long-press quick target lock in Free Roam
    marker.on('contextmenu', () => {
      const liveCache = state.caches.find((c) => c.id === cacheId);
      if (state.settings.game?.isActive && !state.settings.isSequential && liveCache && !liveCache.checkedInTime) {
        window.actionTarget(cacheId);
        if (navigator.vibrate) navigator.vibrate(40);
      }
    });

    mapMarkers[cacheId] = marker;
  });

  renderSequenceRoute();
  updateMissionHeader();
  if (activeDrawerId === 'roster-drawer') renderRoster();
}

function fitAllCachesOnMap(silentIfEmpty = false) {
  if (!map) return;
  const points = state.caches.map((c) => [c.lat, c.lng]);
  const home = getStoredHome();
  if (home) points.push([home.lat, home.lng]);

  if (points.length === 0) {
    if (!silentIfEmpty) showToast('No caches placed yet to frame.', 'info');
    return;
  }

  setFollowMode(false);
  if (points.length === 1) {
    map.flyTo(points[0], 16, { duration: 0.7 });
  } else {
    map.fitBounds(L.latLngBounds(points), {
      paddingTopLeft: [36, 195],
      paddingBottomRight: [76, 115],
      maxZoom: 17
    });
  }
}

// --- Add / Edit Cache Drawer ---
function populateIconSelector() {
  const container = document.getElementById('icon-selector');
  if (!container) return;
  container.innerHTML = '';

  CACHE_ICONS.forEach((iconObj) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-option';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(iconObj.id === selectedIconId));
    btn.setAttribute('aria-label', iconObj.label);
    btn.dataset.iconId = iconObj.id;
    btn.innerHTML = `${iconObj.svg}<span>${iconObj.label}</span>`;
    if (iconObj.id === selectedIconId) btn.classList.add('selected');

    btn.addEventListener('click', () => {
      selectedIconId = iconObj.id;
      container.querySelectorAll('.icon-option').forEach((n) => {
        const isSel = n.dataset.iconId === selectedIconId;
        n.classList.toggle('selected', isSel);
        n.setAttribute('aria-checked', String(isSel));
      });
    });

    container.appendChild(btn);
  });
}

function selectIconInUI(iconId) {
  selectedIconId = CACHE_ICONS.some((c) => c.id === iconId) ? iconId : 'box';
  document.querySelectorAll('#icon-selector .icon-option').forEach((n) => {
    const isSel = n.dataset.iconId === selectedIconId;
    n.classList.toggle('selected', isSel);
    n.setAttribute('aria-checked', String(isSel));
  });
}

function clearFormErrors() {
  const nameErr = document.getElementById('cache-name-error');
  const coordErr = document.getElementById('cache-coord-error');
  if (nameErr) nameErr.hidden = true;
  if (coordErr) coordErr.hidden = true;
}

function openAddCacheDrawer() {
  activeCacheId = null;
  clearFormErrors();

  document.getElementById('drawer-title').textContent = 'Add Geocache';
  document.getElementById('btn-delete-cache').hidden = true;
  document.getElementById('cache-name').value = '';
  document.getElementById('cache-desc').value = '';
  document.getElementById('cache-points').value = '10';

  const maxSeq = state.caches.reduce((max, c) => Math.max(max, c.sequenceNum || 0), 0);
  document.getElementById('cache-sequence').value = String(maxSeq + 1);
  document.getElementById('group-sequence-order').hidden = !state.settings.isSequential;
  document.getElementById('group-icon-selector').hidden = !!state.settings.isSequential;

  selectIconInUI('box');
  if (map) updateDraftMarker(map.getCenter(), true);
  openDrawerById('designer-drawer');
}

function openCacheForEdit(cache) {
  activeCacheId = cache.id;
  clearFormErrors();

  document.getElementById('drawer-title').textContent = 'Edit Geocache';
  document.getElementById('btn-delete-cache').hidden = false;

  if (mapMarkers[cache.id] && map) {
    map.removeLayer(mapMarkers[cache.id]);
  }

  document.getElementById('cache-name').value = cache.name || '';
  document.getElementById('cache-desc').value = cache.desc || '';
  document.getElementById('cache-lat').value = Number(cache.lat).toFixed(5);
  document.getElementById('cache-lng').value = Number(cache.lng).toFixed(5);
  document.getElementById('cache-points').value = String(cache.points !== undefined ? cache.points : 10);
  document.getElementById('cache-sequence').value = String(cache.sequenceNum || 1);

  document.getElementById('group-sequence-order').hidden = !state.settings.isSequential;
  document.getElementById('group-icon-selector').hidden = !!state.settings.isSequential;

  selectIconInUI(cache.iconId);
  updateDraftMarker({ lat: cache.lat, lng: cache.lng }, false);
  if (map) map.panTo([cache.lat, cache.lng]);
  openDrawerById('designer-drawer');
}

function updateDraftMarker(latlng, updateInputs = true) {
  if (!map) return;
  if (updateInputs) {
    document.getElementById('cache-lat').value = Number(latlng.lat).toFixed(5);
    document.getElementById('cache-lng').value = Number(latlng.lng).toFixed(5);
  }

  if (!currentCacheMarker) {
    const draftIcon = L.divIcon({
      className: 'custom-l-icon',
      html: `<div class="pin-bubble pin-draft"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2.2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg></div>`,
      iconSize: [44, 44],
      iconAnchor: [22, 22]
    });
    currentCacheMarker = L.marker(latlng, { icon: draftIcon, draggable: true, zIndexOffset: 1100 }).addTo(map);
    currentCacheMarker.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      document.getElementById('cache-lat').value = pos.lat.toFixed(5);
      document.getElementById('cache-lng').value = pos.lng.toFixed(5);
    });
  } else {
    currentCacheMarker.setLatLng(latlng);
  }
}

// --- Dedicated Cache Roster, Live Scoreboard & Run History ---
function renderRunHistory(container, subtitle) {
  const runs = state.runs || [];
  if (subtitle) {
    subtitle.textContent = `${runs.length} completed ${runs.length === 1 ? 'run' : 'runs'} saved locally`;
  }

  if (runs.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No Completed Runs Yet</h3>
        <p>Finish a course to log your score, time, distance, and downloadable GPX route trail here.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = runs
    .map((run) => {
      const safeGoal = escapeHtml(run.goal || 'Cache Dash Run');
      const dateStr = run.completedAt
        ? new Date(run.completedAt).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
          })
        : '';
      const timeStr = formatShortDuration(run.elapsedSeconds || 0);
      const distStr = formatDistance(run.distanceMiles || 0);
      const pbChip = run.isNewBest ? `<span class="meta-chip meta-chip-pb">★ PB</span>` : '';
      const cacheCountNum = run.cacheCount || 0;
      const cacheWord = cacheCountNum === 1 ? 'cache' : 'caches';
      const hasTrail = Array.isArray(run.trail) && run.trail.length >= 2;

      return `
        <div class="history-card">
          <div class="history-card-top">
            <div>
              <div class="history-card-title">${safeGoal}</div>
              <div class="history-card-date">${dateStr} · ${cacheCountNum} ${cacheWord}</div>
            </div>
            <div class="history-card-actions">
              ${hasTrail ? `<button type="button" class="chip-btn" data-run-preview="${run.id}" aria-label="Preview trail for ${safeGoal}">Trail</button>` : ''}
              <button type="button" class="chip-btn" data-run-gpx="${run.id}" aria-label="Download GPX for ${safeGoal}">GPX</button>
              <button type="button" class="roster-icon-btn" data-run-delete="${run.id}" title="Delete run" aria-label="Delete run ${safeGoal}">×</button>
            </div>
          </div>
          <div class="history-card-stats">
            ${pbChip}
            <span class="meta-chip">${run.score || 0} pts</span>
            <span class="meta-chip">${timeStr}</span>
            <span class="meta-chip">${distStr}</span>
            <span class="meta-chip">${run.bestCombo || 1}x combo</span>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('[data-run-preview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = (state.runs || []).find((r) => r.id === btn.dataset.runPreview);
      if (target) previewRunTrailOnMap(target);
    });
  });

  container.querySelectorAll('[data-run-gpx]').forEach((btn) => {
    btn.addEventListener('click', () => window.actionDownloadRunGpx(btn.dataset.runGpx));
  });

  container.querySelectorAll('[data-run-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = (state.runs || []).find((r) => r.id === btn.dataset.runDelete);
      if (!target) return;
      const snapshot = { ...target };
      await deleteRunRecord(snapshot.id);
      renderRoster();
      showToast('Run removed from history', 'info', 5500, {
        label: 'Undo',
        onClick: async () => {
          await saveRunRecord(snapshot);
          renderRoster();
          showToast('Run restored', 'success', 2000);
        }
      });
    });
  });
}

function renderSavedCourses(container, subtitle) {
  const courses = state.courses || [];
  if (subtitle) {
    subtitle.textContent = `${courses.length} saved ${courses.length === 1 ? 'course' : 'courses'} on this device`;
  }

  const saveBarHtml = `
    <div style="margin-bottom:10px;">
      <button type="button" id="btn-save-course-library" class="btn-primary btn-emerald" style="width:100%;">
        + Save Current Course (${state.caches.length} ${state.caches.length === 1 ? 'cache' : 'caches'})
      </button>
    </div>`;

  if (courses.length === 0) {
    container.innerHTML = `${saveBarHtml}
      <div class="empty-state">
        <h3>Your Course Library is Empty</h3>
        <p>Save your current course here to switch between favorite trails, tours, and sprints in one tap.</p>
      </div>`;
  } else {
    container.innerHTML =
      saveBarHtml +
      courses
        .map((course) => {
          const safeName = escapeHtml(course.name || 'Untitled Course');
          const count = course.caches?.length || 0;
          const dateStr = course.savedAt
            ? new Date(course.savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
            : '';
          const modeLabel = course.settings?.playMode === 'tour' ? 'Guided Tour' : 'Race';
          const seqLabel = course.settings?.isSequential ? 'Sequential' : 'Free Roam';
          return `
            <div class="history-card">
              <div class="history-card-top">
                <div>
                  <div class="history-card-title">${safeName}</div>
                  <div class="history-card-date">${dateStr} · ${count} ${count === 1 ? 'cache' : 'caches'}</div>
                </div>
                <div class="history-card-actions">
                  <button type="button" class="chip-btn" data-course-load="${course.id}" aria-label="Load course ${safeName}">Load</button>
                  <button type="button" class="roster-icon-btn" data-course-delete="${course.id}" title="Delete saved course" aria-label="Delete course ${safeName}">×</button>
                </div>
              </div>
              <div class="history-card-stats">
                <span class="meta-chip">${modeLabel}</span>
                <span class="meta-chip">${seqLabel}</span>
              </div>
            </div>`;
        })
        .join('');
  }

  document.getElementById('btn-save-course-library')?.addEventListener('click', async () => {
    if (state.caches.length === 0) {
      showToast('Add or scatter caches before saving a course.', 'warning');
      return;
    }
    const snapshot = createCourseSnapshot(state.caches, state.settings);
    await saveCourseToLibrary(snapshot);
    renderRoster();
    showToast(`Saved "${snapshot.name}" to library!`, 'success', 2400);
  });

  container.querySelectorAll('[data-course-load]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = (state.courses || []).find((c) => c.id === btn.dataset.courseLoad);
      if (!target) return;
      await stopGameLoop();
      await deleteAllCaches();
      for (const c of target.caches || []) {
        await saveCache({ ...c });
      }
      await saveSettings({
        ...target.settings,
        game: { ...createDefaultSettings().game }
      });
      closeAllDrawers(false);
      renderAllSavedPins();
      updateMissionHeader();
      fitAllCachesOnMap(true);
      showToast(`Loaded "${target.name}"!`, 'success', 2600);
    });
  });

  container.querySelectorAll('[data-course-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = (state.courses || []).find((c) => c.id === btn.dataset.courseDelete);
      if (!target) return;
      const snapshot = { ...target };
      await deleteSavedCourse(snapshot.id);
      renderRoster();
      showToast(`Removed "${snapshot.name}"`, 'info', 5500, {
        label: 'Undo',
        onClick: async () => {
          await saveCourseToLibrary(snapshot);
          renderRoster();
          showToast(`Restored "${snapshot.name}"`, 'success', 2000);
        }
      });
    });
  });
}

function renderRoster() {
  const container = document.getElementById('scoreboard-content');
  const subtitle = document.getElementById('roster-subtitle');
  const progressFill = document.getElementById('roster-progress-fill');
  const cachesControls = document.getElementById('roster-caches-controls');
  if (!container) return;

  document.querySelectorAll('[data-roster-tab]').forEach((btn) => {
    const isAct = btn.dataset.rosterTab === rosterActiveTab;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });

  if (rosterActiveTab === 'courses') {
    if (cachesControls) cachesControls.hidden = true;
    renderSavedCourses(container, subtitle);
    return;
  }

  if (rosterActiveTab === 'history') {
    if (cachesControls) cachesControls.hidden = true;
    renderRunHistory(container, subtitle);
    return;
  }

  if (cachesControls) cachesControls.hidden = false;

  const total = state.caches.length;
  const secured = state.caches.filter((c) => c.checkedInTime).length;
  const earnedScore = state.caches.reduce((s, c) => s + (c.checkedInTime ? c.pointsAwarded || c.points || 10 : 0), 0);
  const possible = getTotalPossibleScore();

  if (subtitle) subtitle.textContent = `${secured} of ${total} secured · ${earnedScore} / ${possible} pts`;
  if (progressFill) progressFill.style.width = total > 0 ? `${Math.round((secured / total) * 100)}%` : '0%';

  const filterRow = document.getElementById('roster-filter-row');
  if (filterRow) filterRow.hidden = total === 0;

  const optBtn = document.getElementById('btn-optimize-route');
  if (optBtn) optBtn.hidden = total < 3 || !!state.settings.game?.isActive;

  if (total === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No Caches on This Map Yet</h3>
        <p>Drop custom pins manually or scatter random caches around your area to start racing.</p>
        <div class="empty-state-actions">
          <button type="button" id="btn-empty-add" class="btn-primary">Add Cache</button>
          <button type="button" id="btn-empty-scatter" class="btn-secondary">Quick Scatter</button>
        </div>
      </div>
    `;
    const addBtn = document.getElementById('btn-empty-add');
    const scatterBtn = document.getElementById('btn-empty-scatter');
    if (addBtn) addBtn.onclick = () => openAddCacheDrawer();
    if (scatterBtn) {
      scatterBtn.onclick = () => {
        closeAllDrawers(false);
        openQuickScatterModal();
      };
    }
    return;
  }

  const home = getStoredHome();
  const sorted = filterAndSortCaches(state.caches, {
    query: rosterSearchQuery,
    status: rosterStatusFilter,
    sortMode: rosterSortMode,
    home
  });

  if (sorted.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No Matching Caches</h3>
        <p>Try clearing your search or switching the status filter.</p>
        <div class="empty-state-actions">
          <button type="button" id="btn-reset-roster-filter" class="btn-secondary">Reset Filter</button>
        </div>
      </div>
    `;
    const resetBtn = document.getElementById('btn-reset-roster-filter');
    if (resetBtn) {
      resetBtn.onclick = () => {
        rosterSearchQuery = '';
        rosterStatusFilter = 'all';
        const searchEl = document.getElementById('roster-search-input');
        if (searchEl) searchEl.value = '';
        document.querySelectorAll('[data-roster-status]').forEach((b) =>
          b.classList.toggle('active', b.dataset.rosterStatus === 'all')
        );
        renderRoster();
      };
    }
    return;
  }

  const gameActive = !!state.settings.game?.isActive;
  const activeTargetId = state.settings.game?.activeTargetId;

  container.innerHTML = sorted
    .map((cache, idx) => {
      const isSecured = !!cache.checkedInTime;
      const isTarget = gameActive && cache.id === activeTargetId && !isSecured;
      const basePts = cache.points !== undefined ? cache.points : 10;
      const distStr = home ? formatDistance(calculateDistanceMiles(home.lat, home.lng, cache.lat, cache.lng)) : 'GPS pending';
      const safeName = escapeHtml(cache.name || 'Unnamed Cache');

      const badgeLabel = isSecured ? '✓' : state.settings.isSequential ? String(cache.sequenceNum || idx + 1) : String(idx + 1);
      const cardClass = ['roster-card', isSecured ? 'is-secured' : '', isTarget ? 'is-target' : ''].filter(Boolean).join(' ');

      const reorderControls =
        state.settings.isSequential && rosterSortMode === 'sequence' && !gameActive
          ? `
            <button type="button" class="roster-icon-btn" data-move-up="${cache.id}" aria-label="Move ${safeName} up" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="roster-icon-btn" data-move-down="${cache.id}" aria-label="Move ${safeName} down" ${idx === sorted.length - 1 ? 'disabled' : ''}>↓</button>
          `
          : '';

      const targetControl =
        gameActive && !isSecured && !state.settings.isSequential
          ? `<button type="button" class="roster-icon-btn ${isTarget ? '' : 'target-btn'}" data-roster-target="${cache.id}" title="Lock as active target" aria-label="Target ${safeName}">🎯</button>`
          : '';

      return `
        <div class="${cardClass}">
          <div class="roster-card-left">
            <div class="roster-seq-badge">${badgeLabel}</div>
            <div class="roster-card-meta">
              <div class="roster-card-name">${safeName}</div>
              <div class="roster-card-sub">
                ${isSecured ? `Secured · +${cache.pointsAwarded || basePts} pts` : `${basePts} pts · ${distStr}`}
              </div>
            </div>
          </div>
          <div class="roster-card-actions">
            ${reorderControls}
            <button type="button" class="roster-icon-btn" data-roster-fly="${cache.id}" title="Focus on map" aria-label="View ${safeName} on map">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width:17px;height:17px;"><path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" /><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>
            </button>
            ${targetControl}
            ${
              !gameActive
                ? `<button type="button" class="roster-icon-btn" data-roster-edit="${cache.id}" title="Edit cache" aria-label="Edit ${safeName}">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width:17px;height:17px;"><path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" /></svg>
                  </button>`
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  // Bind Roster Card Buttons
  container.querySelectorAll('[data-roster-fly]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cache = state.caches.find((c) => c.id === btn.dataset.rosterFly);
      if (cache && map) {
        closeAllDrawers(false);
        setFollowMode(false);
        map.flyTo([cache.lat, cache.lng], 17, { duration: 0.7 });
        setTimeout(() => {
          if (mapMarkers[cache.id]) mapMarkers[cache.id].openPopup();
        }, 550);
      }
    });
  });

  container.querySelectorAll('[data-roster-target]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await window.actionTarget(btn.dataset.rosterTarget);
      closeAllDrawers(false);
    });
  });

  container.querySelectorAll('[data-roster-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cache = state.caches.find((c) => c.id === btn.dataset.rosterEdit);
      if (cache) openCacheForEdit(cache);
    });
  });

  const swapSequence = async (id, direction) => {
    const ordered = [...state.caches].sort((a, b) => (a.sequenceNum || 0) - (b.sequenceNum || 0));
    const idx = ordered.findIndex((c) => c.id === id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= ordered.length) return;
    // Normalize sequence numbers 1..N then swap
    ordered.forEach((c, i) => {
      c.sequenceNum = i + 1;
    });
    const tmp = ordered[idx].sequenceNum;
    ordered[idx].sequenceNum = ordered[swapIdx].sequenceNum;
    ordered[swapIdx].sequenceNum = tmp;
    for (const c of ordered) {
      await saveCache(c);
    }
    renderAllSavedPins();
    renderRoster();
  };

  container.querySelectorAll('[data-move-up]').forEach((btn) => {
    btn.addEventListener('click', () => swapSequence(btn.dataset.moveUp, -1));
  });
  container.querySelectorAll('[data-move-down]').forEach((btn) => {
    btn.addEventListener('click', () => swapSequence(btn.dataset.moveDown, 1));
  });
}

// --- Settings Drawer Sync ---
function syncSettingsUI() {
  const mode = isTourMode() ? 'tour' : 'race';
  document.querySelectorAll('[data-playmode-choice]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.playmodeChoice === mode);
  });
  document.getElementById('toggle-sequence').checked = !!state.settings.isSequential;
  const hotToggle = document.getElementById('toggle-hot-drops');
  if (hotToggle) hotToggle.checked = state.settings.hotDropsEnabled !== false;
  document.getElementById('toggle-sound').checked = state.settings.soundEnabled !== false;
  const volPct = Math.round(getMasterVolume() * 100);
  const volSlider = document.getElementById('sound-volume');
  const volDisplay = document.getElementById('sound-volume-display');
  if (volSlider) volSlider.value = String(volPct);
  if (volDisplay) volDisplay.textContent = `${volPct}%`;
  document.getElementById('toggle-sonar').checked = !!state.settings.sonarEnabled;
  document.getElementById('toggle-voice').checked = !!state.settings.voiceEnabled;
  document.getElementById('toggle-sim-gps').checked = simGpsEnabled;

  const rad = state.settings.triggerRadiusFt || 75;
  document.getElementById('trigger-radius').value = String(rad);
  document.getElementById('trigger-radius-display').textContent = formatTriggerRadius(rad);

  applyTheme(state.settings.theme);
  applyUnitsUI(state.settings.units);
  applyMapStyle(state.settings.mapStyle || currentMapStyle, false);
}

// --- Single-Screen Quick Scatter Generator (Replaces 5 Sequential Modals!) ---
async function openQuickScatterModal() {
  const isMetric = state.settings.units === 'metric';
  const unitLabel = isMetric ? 'km' : 'mi';
  const radiusPresets = isMetric
    ? [
        { label: '0.4 km', miles: 0.25 },
        { label: '0.8 km', miles: 0.5 },
        { label: '1.5 km', miles: 0.93 },
        { label: '3 km', miles: 1.86 }
      ]
    : [
        { label: '0.25 mi', miles: 0.25 },
        { label: '0.5 mi', miles: 0.5 },
        { label: '1 mi', miles: 1 },
        { label: '2 mi', miles: 2 }
      ];

  const templatesHtml = COURSE_TEMPLATES.map(
    (t) => `
      <button type="button" class="template-card-btn" onclick="window.actionApplyTemplate('${t.id}')">
        <span class="template-card-title">${escapeHtml(t.title)}</span>
        <span class="template-card-badge">${escapeHtml(t.badge)}</span>
      </button>`
  ).join('');

  const html = `
    <div style="display:flex; flex-direction:column; gap:14px; margin-top:8px;">
      <div class="form-group" style="margin-bottom:0;">
        <span class="field-group-label">1-Tap Starter Templates</span>
        <div class="template-grid">${templatesHtml}</div>
      </div>

      <div class="form-group" style="margin-bottom:0;">
        <span class="field-group-label">Or Custom Scatter — Number of Caches</span>
        <div class="chip-group" id="scatter-count-chips">
          <button type="button" class="chip-btn" data-count="5">5</button>
          <button type="button" class="chip-btn active" data-count="10">10</button>
          <button type="button" class="chip-btn" data-count="15">15</button>
          <button type="button" class="chip-btn" data-count="25">25</button>
        </div>
      </div>

      <div class="form-group" style="margin-bottom:0;">
        <span class="field-group-label">Search Radius (${unitLabel})</span>
        <div class="chip-group" id="scatter-radius-chips">
          ${radiusPresets
            .map(
              (p, i) =>
                `<button type="button" class="chip-btn ${i === 2 ? 'active' : ''}" data-miles="${p.miles}">${p.label}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="coord-row">
        <div class="form-group" style="margin-bottom:0;">
          <label for="scatter-base-name">Base Name</label>
          <input type="text" id="scatter-base-name" value="Trail Node" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label for="scatter-points">Points Each</label>
          <input type="number" id="scatter-points" value="10" min="0" step="5" />
        </div>
      </div>

      <div class="form-group" style="margin-bottom:0;">
        <label for="scatter-desc">Default Clue / Note</label>
        <input type="text" id="scatter-desc" value="Explore nearby to claim this cache." />
      </div>

      <div class="setting-row" style="padding:10px 12px; background:var(--surface-subtle); border-radius:12px;">
        <div class="setting-text">
          <label for="scatter-use-map-center" class="setting-label" style="font-size:0.86rem;">Scatter around current map view</label>
          <p class="setting-help">Off = scatter around your GPS location.</p>
        </div>
        <input type="checkbox" id="scatter-use-map-center" class="toggle-switch" ${!getStoredHome() ? 'checked' : ''} />
      </div>
    </div>
  `;

  let selectedCount = 10;
  let selectedMiles = radiusPresets[2].miles;

  setTimeout(() => {
    document.querySelectorAll('#scatter-count-chips .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCount = parseInt(btn.dataset.count, 10) || 10;
        document.querySelectorAll('#scatter-count-chips .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
    document.querySelectorAll('#scatter-radius-chips .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMiles = parseFloat(btn.dataset.miles) || 1;
        document.querySelectorAll('#scatter-radius-chips .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
  }, 40);

  const result = await showCustomModal(
    'Quick Scatter Caches',
    'Generate a fresh course in one tap around your location or map view.',
    {
      htmlContent: html,
      confirmText: 'Generate Caches',
      confirmClass: 'btn-primary btn-emerald'
    }
  );

  if (!result) return;

  const baseName = document.getElementById('scatter-base-name')?.value.trim() || 'Trail Node';
  const baseDesc = document.getElementById('scatter-desc')?.value.trim() || 'Explore nearby to claim this cache.';
  const basePts = Math.max(0, parseInt(document.getElementById('scatter-points')?.value, 10) || 10);
  const useMapCenter = !!document.getElementById('scatter-use-map-center')?.checked;

  const mapCenter = map ? map.getCenter() : { lat: 39.09, lng: -96.71 };
  const origin = useMapCenter
    ? { lat: mapCenter.lat, lng: mapCenter.lng }
    : (await getHomeLocation(mapCenter)) || { lat: mapCenter.lat, lng: mapCenter.lng };

  const nextSeq = state.caches.reduce((max, c) => Math.max(max, c.sequenceNum || 0), 0) + 1;
  const generated = generateRandomCaches(
    origin.lat,
    origin.lng,
    CACHE_ICONS,
    selectedCount,
    selectedMiles,
    baseName,
    baseDesc,
    basePts,
    nextSeq
  );

  for (const cache of generated) {
    await saveCache(cache);
  }

  renderAllSavedPins();
  fitAllCachesOnMap(true);
  showToast(`Scattered ${generated.length} new caches!`, 'success');
}

// --- Adversary Hunter Mode Selector Modal ---
async function openAdversaryModal() {
  const currentLevel = state.settings.game?.adversary?.isActive ? state.settings.game.adversary.speedLevel || 1 : 0;
  const options = [
    { level: 0, title: 'Off — Classic Cache Dash', desc: 'Explore and race at your own pace with no pursuit.', badge: 'Safe' },
    { level: 1, title: 'Stalker', desc: 'Steady relentless pressure for brisk walking routes.', badge: '3 mph' },
    { level: 2, title: 'Hunter', desc: 'High-tempo chase built for runners and trail jogs.', badge: '6 mph' },
    { level: 3, title: 'Slayer', desc: 'Extreme sprint or cycling escape challenge.', badge: '12 mph' }
  ];

  const html = `
    <div style="display:flex; flex-direction:column; gap:8px; margin-top:12px;">
      ${options
        .map(
          (o) => `
          <button type="button" class="hunter-option-card ${currentLevel === o.level ? 'selected' : ''}" onclick="window.actionSetAdversary(${o.level})">
            <div>
              <span class="hunter-option-title">${o.title}</span>
              <span class="hunter-option-desc">${o.desc}</span>
            </div>
            <span class="hunter-speed-pill">${o.badge}</span>
          </button>`
        )
        .join('')}
    </div>
  `;

  await showCustomModal(
    'Adversary Mode (The Hunter)',
    'Enable a hostile pursuer that spawns nearby and tracks your GPS during active races. If it catches you within 30 ft, the run ends.',
    { hideDefaultButtons: true, htmlContent: html }
  );
}

// --- Onboarding / Boot Welcome ---
async function runBootSequence() {
  if (state.caches.length > 0) return;
  if (sessionStorage.getItem('cachedash_welcomed') === '1') return;
  sessionStorage.setItem('cachedash_welcomed', '1');

  await showCustomModal(
    'Welcome to Cache Dash',
    'Create a local geocaching adventure, scatter instant caches around you, or import a friend’s <code>.gcache</code> map. Everything runs 100% locally on your device.',
    {
      hideDefaultButtons: true,
      htmlContent: `
        <div style="display:flex; flex-direction:column; gap:10px; margin-top:16px;">
          <button type="button" onclick="window.bootQuickScatter()" class="btn-primary btn-emerald">Quick Scatter Near Me</button>
          <button type="button" onclick="window.bootNewMap()" class="btn-primary">Create Custom Mission</button>
          <button type="button" onclick="window.actionLoadNewMap()" class="btn-secondary">Import .gcache Map File</button>
        </div>`
    }
  );
}

// --- Global Interactive Actions (Popups & Modals) ---
window.bootQuickScatter = () => {
  dismissActiveModal();
  setTimeout(() => openQuickScatterModal(), 120);
};

window.actionApplyTemplate = async (templateId) => {
  dismissActiveModal();
  try {
    const mapCenter = map ? map.getCenter() : { lat: 39.09, lng: -96.71 };
    const home = getStoredHome();
    const origin = home || { lat: mapCenter.lat, lng: mapCenter.lng };
    const { caches, settings: tplSettings, template } = buildTemplateCourse(
      templateId,
      origin.lat,
      origin.lng,
      CACHE_ICONS
    );

    await stopGameLoop();
    await deleteAllCaches();
    for (const c of caches) {
      await saveCache(c);
    }
    const advLevel = tplSettings.adversaryLevel || 0;
    await saveSettings({
      narrativeGoal: tplSettings.narrativeGoal,
      narrativeStory: tplSettings.narrativeStory,
      playMode: tplSettings.playMode,
      isSequential: tplSettings.isSequential,
      targetTimeMinutes: tplSettings.targetTimeMinutes,
      triggerRadiusFt: tplSettings.triggerRadiusFt,
      hotDropsEnabled: tplSettings.hotDropsEnabled,
      game: {
        ...createDefaultSettings().game,
        adversary: {
          ...createDefaultSettings().game.adversary,
          isActive: advLevel > 0,
          speedLevel: advLevel
        }
      }
    });

    renderAllSavedPins();
    updateMissionHeader();
    fitAllCachesOnMap(true);
    showToast(`Loaded template: ${template.title} (${caches.length} ${tplSettings.playMode === 'tour' ? 'stops' : 'caches'})!`, 'success', 3200);
  } catch (err) {
    showToast(`Template error: ${err.message}`, 'error');
  }
};

window.bootNewMap = async () => {
  dismissActiveModal();
  const result = await showCustomModal(
    'New Mission Setup',
    'Give your geocaching course a goal, optional story briefing, and optional countdown limit.',
    {
      showInput: true,
      inputLabel: 'Mission Goal Title',
      inputValue: state.settings.narrativeGoal || 'Find the hidden treasures around town!',
      showStory: true,
      storyValue: state.settings.narrativeStory || '',
      showTimeInfo: true,
      timeValue: state.settings.targetTimeMinutes || 0,
      confirmText: 'Save Mission'
    }
  );

  if (result && result.text.trim()) {
    await saveSettings({
      narrativeGoal: result.text.trim(),
      narrativeStory: (result.story || '').trim(),
      targetTimeMinutes: result.timeMinutes
    });
    updateMissionHeader();
    showToast('Mission saved! Tap Add or Scatter to place caches.', 'success');
  }
};

window.actionSetAdversary = async (advSpeed) => {
  dismissActiveModal();
  const isActive = advSpeed > 0;
  if (!isActive) despawnAdversary();

  await saveSettings({
    game: {
      ...state.settings.game,
      adversary: {
        ...state.settings.game.adversary,
        isActive,
        speedLevel: advSpeed
      }
    }
  });

  updateMissionHeader();
  updateDistanceBadge();

  const labels = { 1: 'Stalker (3 mph)', 2: 'Hunter (6 mph)', 3: 'Slayer (12 mph)' };
  showToast(isActive ? `Adversary armed: ${labels[advSpeed]}` : 'Adversary disabled (Classic Mode)', isActive ? 'warning' : 'info');
};

window.actionEdit = (id) => {
  if (map) map.closePopup();
  const cache = state.caches.find((c) => c.id === id);
  if (cache) openCacheForEdit(cache);
};

window.actionTarget = async (id) => {
  if (map) map.closePopup();
  const cache = state.caches.find((c) => c.id === id);
  if (!cache || cache.checkedInTime) return;

  await saveSettings({
    game: {
      ...state.settings.game,
      activeTargetId: id
    }
  });

  updateDistanceBadge();
  updateActiveOverlayLines();
  renderAllSavedPins();
  playTargetLockTick();
  showToast(`Target locked: ${cache.name}`, 'info', 1800);
};

window.actionOverrideCheckIn = async (id) => {
  if (map) map.closePopup();
  const confirmed = await showCustomModal(
    'Override Check-In?',
    'Mark this cache as secured manually even though you are outside the GPS capture ring?',
    { confirmText: 'Secure Anyway', confirmClass: 'btn-amber' }
  );
  if (confirmed) {
    await window.actionCheckIn(id);
  }
};

window.actionCheckIn = async (id) => {
  if (map) map.closePopup();
  const cache = state.caches.find((c) => c.id === id);
  if (!cache || cache.checkedInTime) return;

  const now = Date.now();
  const basePoints = cache.points !== undefined ? cache.points : 10;
  const combo = computeComboMultiplier(state.settings.game?.lastCheckinTime, now);

  const points = basePoints * combo;
  cache.checkedInTime = now;
  cache.pointsAwarded = points;
  await saveCache(cache);

  const newScore = (state.settings.game?.score || 0) + points;
  const bestCombo = Math.max(state.settings.game?.bestCombo || 1, combo);

  await saveSettings({
    game: {
      ...state.settings.game,
      activeTargetId: null,
      score: newScore,
      bestCombo,
      lastCheckinTime: now
    }
  });

  playCaptureChime(combo);
  spawnCaptureBurst(cache.lat, cache.lng, points, combo);
  if (navigator.vibrate) navigator.vibrate([40, 40, 80]);

  const checkedInCount = state.caches.filter((c) => c.checkedInTime).length;
  const allComplete = checkedInCount >= state.caches.length && state.caches.length > 0;

  if (allComplete) {
    // CRITICAL FIX: Stop game loop & Hunter immediately on victory!
    const startTime = state.settings.game?.startTime || now;
    const elapsedTotal = Math.max(1, Math.floor((now - startTime) / 1000));
    const timeLabel = formatShortDuration(elapsedTotal);
    const ptsPerMin = (newScore / (elapsedTotal / 60)).toFixed(1);
    const distanceMiles = state.settings.game?.distanceMiles || 0;
    const distLabel = formatDistance(distanceMiles);
    const tour = isTourMode();
    const pbResult = tour
      ? { isNewBest: false, record: null }
      : recordCoursePersonalBest({
          score: newScore,
          elapsedSeconds: elapsedTotal,
          distanceMiles
        });

    const trailSnapshot = runTrailPoints.map((pt) => [...pt]);
    const waypointsSnapshot = state.caches.map((c) => ({
      name: c.name,
      desc: c.desc,
      lat: c.lat,
      lng: c.lng
    }));
    const runRecord = {
      id: `RUN_${now}`,
      goal: state.settings.narrativeGoal || (tour ? 'Guided Audio Tour' : 'Cache Dash Run'),
      score: newScore,
      elapsedSeconds: elapsedTotal,
      distanceMiles,
      bestCombo,
      cacheCount: state.caches.length,
      isNewBest: pbResult.isNewBest,
      playMode: tour ? 'tour' : 'race',
      completedAt: now,
      trail: trailSnapshot,
      waypoints: waypointsSnapshot
    };
    await saveRunRecord(runRecord);
    window._lastCompletedRunId = runRecord.id;

    await stopGameLoop();
    playVictoryFanfare();
    speakLocal(
      tour
        ? `Tour complete! You visited all ${state.caches.length} stops in ${timeLabel}.`
        : `Course complete! ${pbResult.isNewBest ? 'New personal best! ' : ''}Final score ${newScore} points in ${timeLabel}.`
    );

    const summaryText = tour
      ? `I completed the "${state.settings.narrativeGoal || 'Guided Tour'}" walking tour in Cache Dash!\nStops: ${state.caches.length}\nTime: ${timeLabel}\nDistance: ${distLabel}`
      : `I conquered "${state.settings.narrativeGoal || 'Cache Dash'}" in Cache Dash!${pbResult.isNewBest ? ' (NEW PERSONAL BEST)' : ''}\nScore: ${newScore} pts\nTime: ${timeLabel}\nDistance: ${distLabel}\nPace: ${ptsPerMin} pts/min\nBest Combo: ${bestCombo}x`;
    window._lastVictoryShareText = summaryText;

    const pbBannerHtml = pbResult.isNewBest
      ? `<div class="victory-pb-banner">★ NEW PERSONAL BEST!</div>`
      : '';

    const statsGridHtml = tour
      ? `
        <div class="victory-grid">
          <div class="victory-stat"><span class="victory-stat-value">${state.caches.length}</span><span class="victory-stat-label">Stops Visited</span></div>
          <div class="victory-stat"><span class="victory-stat-value">${timeLabel}</span><span class="victory-stat-label">Walk Time</span></div>
          <div class="victory-stat"><span class="victory-stat-value">${distLabel}</span><span class="victory-stat-label">Distance</span></div>
          <div class="victory-stat"><span class="victory-stat-value">Tour</span><span class="victory-stat-label">Mode</span></div>
        </div>`
      : `
        <div class="victory-grid">
          <div class="victory-stat"><span class="victory-stat-value">${newScore}</span><span class="victory-stat-label">Final Score</span></div>
          <div class="victory-stat"><span class="victory-stat-value">${timeLabel}</span><span class="victory-stat-label">Total Time</span></div>
          <div class="victory-stat"><span class="victory-stat-value">${distLabel}</span><span class="victory-stat-label">Distance</span></div>
          <div class="victory-stat"><span class="victory-stat-value">${bestCombo}x</span><span class="victory-stat-label">Peak Combo</span></div>
        </div>`;

    setTimeout(() => {
      showCustomModal(
        tour ? 'Tour Complete!' : 'Course Complete!',
        tour
          ? `You visited all <strong>${state.caches.length}</strong> ${state.caches.length === 1 ? 'stop' : 'stops'} on <strong>${escapeHtml(state.settings.narrativeGoal)}</strong>.`
          : `You secured all <strong>${state.caches.length}</strong> ${state.caches.length === 1 ? 'cache' : 'caches'} in <strong>${escapeHtml(state.settings.narrativeGoal)}</strong>.`,
        {
          hideDefaultButtons: true,
          htmlContent: `
            ${pbBannerHtml}
            ${statsGridHtml}
            <div style="display:flex; flex-direction:column; gap:8px; margin-top:12px;">
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                <button type="button" onclick="window.actionShareResults()" class="btn-amber">Share Results</button>
                <button type="button" onclick="window.actionDownloadRunGpx('${runRecord.id}')" class="btn-primary">Export GPX</button>
              </div>
              <button type="button" onclick="window.actionPlayAgain()" class="btn-primary btn-emerald">${tour ? 'Restart Tour' : 'Play Again'}</button>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                <button type="button" onclick="window.actionLoadNewMap()" class="btn-secondary">Import Map</button>
                <button type="button" onclick="window.actionExitToMap()" class="btn-secondary">Back to Map</button>
              </div>
            </div>
          `
        }
      );
    }, 350);
    return;
  }

  // Announce capture & auto-chain to next target (respects Sequential Mode)
  const comboNote = combo > 1 ? ` (${combo}x combo!)` : '';
  if (!isTourMode()) {
    showToast(`Secured "${cache.name}" +${points} pts${comboNote}`, 'success', 2600);
  } else {
    showToast(`Arrived at Stop ${checkedInCount} of ${state.caches.length}: ${cache.name}`, 'success', 2600);
  }
  speakLocal(isTourMode() ? `${cache.name}. ${cache.desc || ''}` : `Secured ${cache.name}. ${cache.desc || ''}`);

  const nextId = pickNextTargetId();
  if (nextId) {
    await saveSettings({
      game: {
        ...state.settings.game,
        activeTargetId: nextId
      }
    });
  }

  renderAllSavedPins();
  updateDistanceBadge();
  updateActiveOverlayLines();

  // Trigger a nearby 5x Hot Drop after the first capture in Race Mode
  if (!isTourMode() && checkedInCount === 1) {
    maybeSpawnHotDrop();
  }

  // In Guided Audio Tour Mode, open a Waypoint Story Card with Read Aloud + Next Stop
  if (isTourMode()) {
    const storyBody = (cache.desc || '').trim() || 'Take a moment to explore this waypoint before continuing to the next stop.';
    window._activeTourSpeech = `${cache.name}. ${storyBody}`;
    showCustomModal(
      `Stop ${checkedInCount} of ${state.caches.length}: ${cache.name || 'Waypoint'}`,
      `<p style="white-space:pre-line; line-height:1.55;">${escapeHtml(storyBody)}</p>`,
      {
        hideDefaultButtons: true,
        htmlContent: `
          <div style="display:flex; gap:10px; margin-top:16px;">
            <button type="button" onclick="window.actionReadTourStop()" class="btn-secondary" style="flex:1;">🔊 Read Aloud</button>
            <button type="button" onclick="window.actionExitToMap()" class="btn-primary btn-emerald" style="flex:1.3;">Next Stop →</button>
          </div>`
      }
    );
  }
};

window.actionReadTourStop = () => {
  const text = window._activeTourSpeech || '';
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    showToast('Offline device voice is unavailable in this browser.', 'warning');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.0;
    window.speechSynthesis.speak(utter);
    showToast('Reading stop aloud…', 'info', 1800);
  } catch (_) {}
};

window.actionPlayAgain = async () => {
  dismissActiveModal();
  await startGameLoop(false);
};

window.actionLoadNewMap = () => {
  dismissActiveModal();
  document.getElementById('locus-file-import')?.click();
};

window.actionExitToMap = () => {
  dismissActiveModal();
};

window.actionDownloadRunGpx = (runId) => {
  const run = (state.runs || []).find((r) => r.id === runId);
  if (!run) {
    showToast('Run record not found.', 'error');
    return;
  }
  const gpxXml = buildGpxDocument({
    name: run.goal || 'Cache Dash Run',
    timeIso: new Date(run.completedAt || Date.now()).toISOString(),
    points: run.trail || [],
    waypoints: run.waypoints || []
  });
  const fileName = downloadGpxFile(gpxXml, run.goal || 'cachedash_run');
  showToast(`Exported ${fileName}`, 'success', 2600);
};

window.actionShareResults = async () => {
  const shareText =
    window._lastVictoryShareText ||
    `I completed "${state.settings.narrativeGoal || 'Cache Dash'}" in Cache Dash!`;
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

  if (isMobile && navigator.share) {
    try {
      await navigator.share({ title: 'Cache Dash Results', text: shareText });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(shareText);
      showToast('Results copied to clipboard!', 'success');
      return;
    }
  } catch (_) {}

  // Legacy fallback
  const ta = document.createElement('textarea');
  ta.value = shareText;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  showToast(ok ? 'Results copied to clipboard!' : 'Could not copy results automatically.', ok ? 'success' : 'error');
};

window.actionProceedExport = async (mode) => {
  const inputEl = document.getElementById('export-filename-input');
  const finalName = inputEl?.value.trim() || 'cachedash_map';
  dismissActiveModal();

  try {
    const { exportCaches } = await import('./export.js');
    const res = await exportCaches(finalName, mode);
    if (res?.status === 'downloaded') showToast(`Saved ${res.fileName}`, 'success');
    else if (res?.status === 'shared') showToast(`Shared ${res.fileName}`, 'success');
  } catch (err) {
    showToast(`Export failed: ${err.message}`, 'error');
  }
};

window.actionPrintCueSheet = () => {
  const sheet = document.getElementById('print-cue-sheet');
  if (!sheet) return;
  const stats = computeCourseStats(state.caches, {
    isSequential: !!state.settings.isSequential,
    startPoint: getStoredHome()
  });
  sheet.innerHTML = buildPrintableCueSheetHtml({
    caches: state.caches,
    settings: state.settings,
    qrSvg: window._lastQrSvg || null,
    distanceLabel: stats.totalMiles > 0 ? formatDistance(stats.totalMiles) : '',
    walkMinutes: stats.walkMinutes,
    buildLabel: BUILD_LABEL
  });
  dismissActiveModal();
  setTimeout(() => {
    try {
      window.print();
    } catch (_) {
      showToast('Print dialog unavailable in this environment.', 'info');
    }
  }, 80);
};

window.actionDownloadQrSvg = () => {
  const svg = window._lastQrSvg;
  if (!svg) return;
  const inputEl = document.getElementById('export-filename-input');
  const base = (inputEl?.value.trim() || 'cachedash_qr').replace(/[^a-z0-9._-]+/gi, '_').toLowerCase();
  const fileName = `${base}_qr.svg`;
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(`Saved ${fileName}`, 'success', 2400);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
};

window.actionCopyShareLink = async () => {
  try {
    const token = encodeCourseToShareToken({ caches: state.caches, settings: state.settings });
    const shareUrl = buildShareCourseUrl(window.location.href, token);
    dismissActiveModal();

    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Shareable course link copied to clipboard!', 'success', 3200);
      return;
    }

    const ta = document.createElement('textarea');
    ta.value = shareUrl;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    showToast(ok ? 'Shareable course link copied!' : 'Could not copy link automatically.', ok ? 'success' : 'error');
  } catch (err) {
    showToast(err.message || 'Could not generate share link.', 'error', 4000);
  }
};

// --- Bootstrap & Event Wiring ---
document.addEventListener('DOMContentLoaded', async () => {
  // Stamp visible QC version badge in header, settings footer, and global metadata
  const headerVer = document.getElementById('header-version-badge');
  const footerVer = document.getElementById('settings-version-footer');
  if (headerVer) headerVer.textContent = BUILD_LABEL;
  if (footerVer) footerVer.textContent = `Cache Dash ${BUILD_LABEL} · 100% Local Offline`;
  window.__CACHEDASH_BUILD__ = { version: APP_VERSION, gitSha: GIT_SHA, label: BUILD_LABEL };

  populateIconSelector();
  await initMap();

  // Global keyboard navigation: Escape, WCAG Modal Focus Trap, and desktop shortcuts
  document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('custom-modal');
    const isModalOpen = !!(modal && modal.classList.contains('open'));

    if (e.key === 'Escape') {
      if (isModalOpen) {
        dismissActiveModal();
      } else if (activeDrawerId) {
        closeAllDrawers(true);
      }
      return;
    }

    // WCAG 2.1.2 / APG Dialog Focus Trap for open modal or modal drawers
    if (e.key === 'Tab') {
      const trapContainer = isModalOpen
        ? modal
        : activeDrawerId && activeDrawerId !== 'designer-drawer'
          ? document.getElementById(activeDrawerId)
          : null;
      if (trapContainer) {
        const focusables = Array.from(
          trapContainer.querySelectorAll(
            'button:not([disabled]):not([hidden]), input:not([disabled]):not([hidden]), textarea:not([disabled]):not([hidden]), select:not([disabled]):not([hidden]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
      return;
    }

    // Desktop single-key shortcuts (only when no modal/drawer/input is active)
    if (isModalOpen || activeDrawerId || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;

    const key = e.key.toLowerCase();
    if (key === 'a' && !state.settings.game?.isActive) {
      e.preventDefault();
      openAddCacheDrawer();
    } else if (key === 'r') {
      e.preventDefault();
      openDrawerById('roster-drawer');
    } else if (key === 'f') {
      e.preventDefault();
      fitAllCachesOnMap(false);
    } else if (key === 'm') {
      e.preventDefault();
      window.toggleMapLayer();
    } else if (key === 'n' && state.settings.game?.isActive) {
      e.preventDefault();
      cycleNextTarget();
    } else if (e.key === '?') {
      e.preventDefault();
      document.getElementById('btn-show-help')?.click();
    }
  });

  // Shared Drawer Close Triggers
  document.getElementById('drawer-backdrop')?.addEventListener('click', () => closeAllDrawers(true));
  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => closeAllDrawers(true));
  });

  // Header Actions
  const openEditGoalModal = async () => {
    const result = await showCustomModal('Mission Goal & Story', 'Customize the mission briefing and optional countdown limit.', {
      showInput: true,
      inputLabel: 'Mission Goal Title',
      inputValue: state.settings.narrativeGoal || '',
      showStory: true,
      storyValue: state.settings.narrativeStory || '',
      showTimeInfo: true,
      timeValue: state.settings.targetTimeMinutes || 0,
      confirmText: 'Save Changes'
    });

    if (result && result.text.trim()) {
      await saveSettings({
        narrativeGoal: result.text.trim(),
        narrativeStory: (result.story || '').trim(),
        targetTimeMinutes: result.timeMinutes
      });
      updateMissionHeader();
      showToast('Mission updated', 'success', 2000);
    }
  };

  document.getElementById('btn-edit-narrative')?.addEventListener('click', openEditGoalModal);
  document.getElementById('btn-narrative-title')?.addEventListener('click', openEditGoalModal);

  document.getElementById('btn-read-story')?.addEventListener('click', () => {
    showCustomModal(
      state.settings.narrativeGoal || 'Mission Story',
      `<p style="white-space:pre-line;">${escapeHtml(state.settings.narrativeStory || '')}</p>`,
      { hideCancel: true, confirmText: 'Got It' }
    );
  });

  document.getElementById('btn-import-map')?.addEventListener('click', async () => {
    const canScanQr = typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
    await showCustomModal(
      'Import Course',
      'Load a .gcache or .gpx file, paste a friend’s zero-server share link, or scan a QR code.',
      {
        hideDefaultButtons: true,
        htmlContent: `
          <div style="display:flex; flex-direction:column; gap:10px; margin-top:8px;">
            <button type="button" onclick="window.actionLoadNewMap()" class="btn-primary">Choose .gcache / .gpx File</button>
            <div style="display:flex; flex-direction:column; gap:6px; padding:12px; border-radius:14px; background:var(--surface-subtle); border:1px solid var(--border-subtle);">
              <label for="import-share-link-input" style="font-size:0.8rem; font-weight:700; color:var(--text-secondary);">Paste Share Link or Course Code</label>
              <div style="display:flex; gap:6px;">
                <input type="text" id="import-share-link-input" placeholder="https://…/#course=…" style="flex:1; min-width:0;" />
                <button type="button" onclick="window.actionImportPastedLink()" class="btn-primary btn-emerald" style="padding:0 14px; flex-shrink:0;">Load</button>
              </div>
            </div>
            ${canScanQr ? `<button type="button" onclick="window.actionScanCourseQr()" class="btn-secondary">📷 Scan Course QR Code</button>` : ''}
            <div id="qr-scanner-wrap" hidden style="display:flex; flex-direction:column; gap:8px;">
              <video id="qr-scanner-video" playsinline muted style="width:100%; max-height:220px; border-radius:12px; background:#0f172a; object-fit:cover;"></video>
              <button type="button" onclick="window.actionStopQrScan()" class="btn-secondary">Stop Camera</button>
            </div>
          </div>`
      }
    );
    window.actionStopQrScan();
  });

  let qrScanStream = null;
  let qrScanRaf = null;

  window.actionStopQrScan = () => {
    if (qrScanRaf) {
      cancelAnimationFrame(qrScanRaf);
      qrScanRaf = null;
    }
    if (qrScanStream) {
      qrScanStream.getTracks().forEach((t) => t.stop());
      qrScanStream = null;
    }
    const wrap = document.getElementById('qr-scanner-wrap');
    if (wrap) wrap.hidden = true;
  };

  window.actionImportPastedLink = async () => {
    const raw = document.getElementById('import-share-link-input')?.value || '';
    const token = extractShareTokenFromInput(raw);
    if (!token) {
      showToast('Paste a share link or course code first.', 'warning');
      return;
    }
    try {
      const decoded = decodeCourseFromShareToken(token);
      dismissActiveModal();
      await stopGameLoop();
      await deleteAllCaches();
      for (const c of decoded.caches) {
        await saveCache(c);
      }
      await saveSettings({
        ...decoded.settings,
        game: { ...createDefaultSettings().game }
      });
      renderAllSavedPins();
      updateMissionHeader();
      fitAllCachesOnMap(true);
      const count = decoded.caches.length;
      showToast(`Loaded "${decoded.settings.narrativeGoal}" (${count} ${count === 1 ? 'cache' : 'caches'})!`, 'success', 3200);
    } catch (err) {
      showToast(`Invalid share link: ${err.message}`, 'error', 4000);
    }
  };

  window.actionScanCourseQr = async () => {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
      showToast('Use your phone camera app to scan any Cache Dash QR code!', 'info', 3400);
      return;
    }
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const wrap = document.getElementById('qr-scanner-wrap');
      const video = document.getElementById('qr-scanner-video');
      if (!wrap || !video) return;

      qrScanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = qrScanStream;
      await video.play();
      wrap.hidden = false;

      const scanLoop = async () => {
        if (!qrScanStream) return;
        try {
          const codes = await detector.detect(video);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            window.actionStopQrScan();
            const inputEl = document.getElementById('import-share-link-input');
            if (inputEl) inputEl.value = codes[0].rawValue;
            await window.actionImportPastedLink();
            return;
          }
        } catch (_) {}
        qrScanRaf = requestAnimationFrame(scanLoop);
      };
      qrScanRaf = requestAnimationFrame(scanLoop);
    } catch (err) {
      window.actionStopQrScan();
      showToast(`Camera unavailable: ${err.message}`, 'error', 3600);
    }
  };

  document.getElementById('btn-sync')?.addEventListener('click', async () => {
    if (state.caches.length === 0) {
      showToast('Add at least one cache before exporting a map.', 'warning');
      return;
    }
    const defaultName = (state.settings.narrativeGoal || 'cachedash_map')
      .replace(/[^a-z0-9]+/gi, '_')
      .replace(/^_|_$/g, '')
      .toLowerCase();
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

    let qrBlockHtml = '';
    window._lastQrSvg = null;
    try {
      const token = encodeCourseToShareToken({ caches: state.caches, settings: state.settings });
      const shareUrl = buildShareCourseUrl(window.location.href, token);
      const qrSvg = generateQrSvg(shareUrl);
      if (qrSvg) {
        window._lastQrSvg = qrSvg;
        qrBlockHtml = `
          <div class="qr-share-card" id="export-qr-card">
            <div class="qr-svg-frame">${qrSvg}</div>
            <span class="qr-share-caption">Scan with any phone camera to load this course offline</span>
            <button type="button" onclick="window.actionDownloadQrSvg()" class="chip-btn">Download QR (.svg)</button>
          </div>`;
      } else {
        qrBlockHtml = `<p class="setting-help" style="text-align:center;">Course too dense for a single QR code — use Copy Link or .gcache file below.</p>`;
      }
    } catch (_) {}

    await showCustomModal('Share & Export Course', 'Scan the QR code, copy a zero-server link, or save a .gcache backup file.', {
      hideDefaultButtons: true,
      htmlContent: `
        <div style="display:flex; flex-direction:column; gap:10px; margin-top:8px;">
          ${qrBlockHtml}
          <div class="form-group" style="margin-bottom:2px;">
            <label for="export-filename-input">File Name</label>
            <input type="text" id="export-filename-input" value="${escapeHtml(defaultName || 'cachedash_map')}" />
          </div>
          <button type="button" onclick="window.actionCopyShareLink()" class="btn-primary btn-emerald">Copy Shareable Link (Zero-Server)</button>
          <button type="button" onclick="window.actionProceedExport('local')" class="btn-primary">Download .gcache File</button>
          <button type="button" onclick="window.actionPrintCueSheet()" class="btn-secondary">Print / Save PDF Trail Sheet</button>
          ${isMobile ? `<button type="button" onclick="window.actionProceedExport('cloud')" class="btn-secondary">Share via OS Sheet / Drive</button>` : ''}
        </div>`
    });
  });

  document.getElementById('btn-open-settings')?.addEventListener('click', () => openDrawerById('settings-drawer'));

  document.getElementById('btn-show-help')?.addEventListener('click', () => {
    showCustomModal('Cache Dash Field Guide', `<div class="markdown-body">${marked.parse(faqRaw)}</div>`, {
      hideCancel: true,
      confirmText: 'Close Guide'
    });
  });

  // Map Utility Rail
  document.getElementById('btn-map-toggle')?.addEventListener('click', () => window.toggleMapLayer());
  document.getElementById('btn-fit-caches')?.addEventListener('click', () => fitAllCachesOnMap(false));

  // Fixed Single Click-Listener for My Location / Follow Toggle!
  setFollowMode(true);
  document.getElementById('btn-my-location')?.addEventListener('click', async () => {
    if (window.isAutoCenter) {
      setFollowMode(false);
      showToast('Map follow paused — pan freely', 'info', 1600);
      return;
    }

    setFollowMode(true);
    const known = currentLocationMarker?.getLatLng() || getStoredHome();
    if (known && map) {
      map.flyTo([known.lat, known.lng], Math.max(map.getZoom(), 16), { duration: 0.65 });
      showToast('Following your location', 'info', 1600);
      return;
    }

    showGpsPill('Acquiring GPS signal…');
    try {
      const { Geolocation } = await import('@capacitor/geolocation');
      const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 8000 });
      const { latitude, longitude, accuracy } = pos.coords;
      setStoredHome(latitude, longitude);
      updateUserLocationMarker(latitude, longitude, accuracy);
      map.flyTo([latitude, longitude], 16, { duration: 0.7 });
      hideGpsPill();
    } catch (_) {
      hideGpsPill();
      showToast('GPS unavailable — enable Location or use Indoor Test Mode in Settings.', 'warning', 3800);
    }
  });

  // Bottom Command Dock (Pre-Game)
  document.getElementById('btn-add-cache')?.addEventListener('click', openAddCacheDrawer);
  document.getElementById('btn-generate-random')?.addEventListener('click', openQuickScatterModal);
  document.getElementById('btn-play-game')?.addEventListener('click', () => startGameLoop(false));
  document.getElementById('btn-adversary-mode')?.addEventListener('click', openAdversaryModal);
  document.getElementById('btn-open-roster')?.addEventListener('click', () => openDrawerById('roster-drawer'));

  // Active Gameplay Controls
  const cycleNextTarget = async () => {
    if (!state.settings.game?.isActive) return;
    if (state.settings.isSequential) {
      showToast('Sequential mode locks targets in numbered order.', 'info', 2000);
      return;
    }
    const home = getStoredHome();
    const remaining = filterAndSortCaches(state.caches, {
      status: 'remaining',
      sortMode: home ? 'distance' : 'sequence',
      home
    });
    if (remaining.length <= 1) {
      showToast('Only one target remaining!', 'info', 1600);
      return;
    }
    const curIdx = remaining.findIndex((c) => c.id === state.settings.game?.activeTargetId);
    const nextCache = remaining[(curIdx + 1) % remaining.length];
    await window.actionTarget(nextCache.id);
  };

  document.getElementById('hot-drop-badge')?.addEventListener('click', () => {
    if (activeHotDrop && map) {
      setFollowMode(false);
      map.flyTo([activeHotDrop.lat, activeHotDrop.lng], Math.max(map.getZoom(), 16), { duration: 0.6 });
      if (hotDropMarker) setTimeout(() => hotDropMarker?.openPopup(), 450);
    }
  });

  document.getElementById('btn-hud-cycle-target')?.addEventListener('click', cycleNextTarget);

  let compassPermissionRequested = false;
  document.getElementById('btn-hud-compass')?.addEventListener('click', async () => {
    // Request iOS 13+ Safari compass sensor permission once on user gesture when available
    if (
      !compassPermissionRequested &&
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function' &&
      typeof window.locusUserCompass !== 'number'
    ) {
      compassPermissionRequested = true;
      try {
        await DeviceOrientationEvent.requestPermission();
      } catch (_) {}
    }

    // Always frame both player and active target on the map
    const target = state.caches.find((c) => c.id === state.settings.game?.activeTargetId && !c.checkedInTime);
    const home = getStoredHome();
    if (map && target && home) {
      setFollowMode(false);
      map.fitBounds(
        L.latLngBounds([
          [home.lat, home.lng],
          [target.lat, target.lng]
        ]),
        {
          paddingTopLeft: [36, 205],
          paddingBottomRight: [76, 120],
          maxZoom: 17
        }
      );
      showToast(`Framed target: ${target.name || 'Target'}`, 'info', 1600);
    } else if (map && target) {
      setFollowMode(false);
      map.flyTo([target.lat, target.lng], 16, { duration: 0.6 });
      showToast(`Framed target: ${target.name || 'Target'}`, 'info', 1600);
    }
  });

  document.getElementById('btn-active-roster')?.addEventListener('click', () => openDrawerById('roster-drawer'));
  document.getElementById('btn-stop-game')?.addEventListener('click', async () => {
    const confirmed = await showCustomModal('Stop Current Race?', 'Pause and return to the mission map? Your current run timer will stop.', {
      confirmText: 'Stop Race',
      confirmClass: 'btn-danger'
    });
    if (confirmed) {
      await stopGameLoop();
      showToast('Race stopped', 'info', 1800);
    }
  });

  document.getElementById('btn-hud-sonar')?.addEventListener('click', async () => {
    const next = !state.settings.sonarEnabled;
    await saveSettings({ sonarEnabled: next });
    const btn = document.getElementById('btn-hud-sonar');
    if (btn) btn.setAttribute('aria-pressed', String(next));
    if (next) {
      scheduleSonarPing();
      showToast('Warm/Cold proximity sonar ON', 'info', 1800);
    } else {
      stopSonarLoop();
      showToast('Proximity sonar muted', 'info', 1800);
    }
  });

  // Cache Designer Form
  document.getElementById('btn-cancel-cache')?.addEventListener('click', () => closeAllDrawers(true));

  document.getElementById('btn-coord-gps')?.addEventListener('click', () => {
    const home = getStoredHome();
    if (!home) {
      showToast('No GPS fix yet — using map center.', 'warning');
      if (map) updateDraftMarker(map.getCenter(), true);
      return;
    }
    updateDraftMarker(home, true);
    if (map) map.panTo([home.lat, home.lng]);
  });

  document.getElementById('btn-coord-center')?.addEventListener('click', () => {
    if (map) updateDraftMarker(map.getCenter(), true);
  });

  const syncCoordInputs = () => {
    const lat = parseFloat(document.getElementById('cache-lat').value);
    const lng = parseFloat(document.getElementById('cache-lng').value);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      updateDraftMarker({ lat, lng }, false);
      if (map) map.panTo([lat, lng]);
    }
  };
  document.getElementById('cache-lat')?.addEventListener('input', syncCoordInputs);
  document.getElementById('cache-lng')?.addEventListener('input', syncCoordInputs);

  document.getElementById('cache-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSavingCache) return;
    clearFormErrors();

    const name = document.getElementById('cache-name').value.trim();
    const desc = document.getElementById('cache-desc').value.trim();
    const lat = parseFloat(document.getElementById('cache-lat').value);
    const lng = parseFloat(document.getElementById('cache-lng').value);
    const pts = Math.max(0, parseInt(document.getElementById('cache-points').value, 10) || 10);
    const seq = parseInt(document.getElementById('cache-sequence').value, 10);

    if (!name) {
      const err = document.getElementById('cache-name-error');
      err.textContent = 'Please enter a name for this cache.';
      err.hidden = false;
      document.getElementById('cache-name').focus();
      return;
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      const err = document.getElementById('cache-coord-error');
      err.textContent = 'Enter valid latitude (-90 to 90) and longitude (-180 to 180).';
      err.hidden = false;
      document.getElementById('cache-lat').focus();
      return;
    }

    let finalSeq = Number.isFinite(seq) && seq > 0 ? seq : state.caches.length + 1;
    if (state.settings.isSequential) {
      const duplicate = state.caches.find((c) => c.sequenceNum === finalSeq && c.id !== activeCacheId);
      if (duplicate) {
        showToast(`Sequence #${finalSeq} is already used by "${duplicate.name}".`, 'error');
        document.getElementById('cache-sequence').focus();
        return;
      }
    }

    const existing = activeCacheId ? state.caches.find((c) => c.id === activeCacheId) : null;
    const payload = {
      ...(existing || {}),
      id: activeCacheId || `CACHE_${Date.now()}`,
      name,
      desc,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      iconId: selectedIconId,
      sequenceNum: finalSeq,
      points: pts,
      timestamp: existing?.timestamp || Date.now()
    };

    isSavingCache = true;
    try {
      await saveCache(payload);
      const wasEdit = !!activeCacheId;
      closeAllDrawers(true);
      renderAllSavedPins();
      showToast(wasEdit ? `Updated "${name}"` : `Added "${name}"`, 'success');
    } finally {
      isSavingCache = false;
    }
  });

  document.getElementById('btn-delete-cache')?.addEventListener('click', async () => {
    if (!activeCacheId) return;
    const target = state.caches.find((c) => c.id === activeCacheId);
    if (!target) return;
    const snapshot = { ...target };
    await deleteCache(snapshot.id);
    closeAllDrawers(true);
    renderAllSavedPins();
    showToast(`Deleted "${snapshot.name || 'Cache'}"`, 'info', 6000, {
      label: 'Undo',
      onClick: async () => {
        await saveCache(snapshot);
        renderAllSavedPins();
        showToast(`Restored "${snapshot.name || 'Cache'}"`, 'success', 2000);
      }
    });
  });

  // Roster Controls
  document.querySelectorAll('[data-roster-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rosterActiveTab = btn.dataset.rosterTab || 'caches';
      renderRoster();
    });
  });

  document.querySelectorAll('[data-roster-sort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rosterSortMode = btn.dataset.rosterSort;
      document.querySelectorAll('[data-roster-sort]').forEach((b) => b.classList.toggle('active', b === btn));
      renderRoster();
    });
  });

  document.querySelectorAll('[data-roster-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rosterStatusFilter = btn.dataset.rosterStatus || 'all';
      document.querySelectorAll('[data-roster-status]').forEach((b) => b.classList.toggle('active', b === btn));
      renderRoster();
    });
  });

  document.getElementById('roster-search-input')?.addEventListener('input', (e) => {
    rosterSearchQuery = e.target.value || '';
    renderRoster();
  });

  document.getElementById('btn-roster-add')?.addEventListener('click', () => openAddCacheDrawer());

  document.getElementById('btn-optimize-route')?.addEventListener('click', async () => {
    if (state.caches.length < 3 || state.settings.game?.isActive) return;
    const prevOrder = state.caches.map((c) => ({ id: c.id, sequenceNum: c.sequenceNum }));
    const prevSeqFlag = !!state.settings.isSequential;
    const home = getStoredHome();
    const { orderedIds, beforeMiles, afterMiles, savedPct } = optimizeSequentialRoute(state.caches, home);

    if (savedPct <= 0) {
      if (!prevSeqFlag) {
        await saveSettings({ isSequential: true });
        renderAllSavedPins();
        updateMissionHeader();
      }
      showToast('Route is already optimal!', 'info', 2200);
      return;
    }

    const rankMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
    for (const c of state.caches) {
      c.sequenceNum = rankMap.get(c.id) || c.sequenceNum;
      await saveCache(c);
    }
    if (!prevSeqFlag) {
      await saveSettings({ isSequential: true });
    }
    renderAllSavedPins();
    renderRoster();
    updateMissionHeader();

    showToast(
      `Route optimized: ${formatDistance(beforeMiles)} → ${formatDistance(afterMiles)} (-${savedPct}%)`,
      'success',
      6000,
      {
        label: 'Undo',
        onClick: async () => {
          const oldMap = new Map(prevOrder.map((o) => [o.id, o.sequenceNum]));
          for (const c of state.caches) {
            if (oldMap.has(c.id)) {
              c.sequenceNum = oldMap.get(c.id);
              await saveCache(c);
            }
          }
          if (!prevSeqFlag) await saveSettings({ isSequential: false });
          renderAllSavedPins();
          renderRoster();
          updateMissionHeader();
          showToast('Previous route order restored', 'info', 2200);
        }
      }
    );
  });

  // Settings Controls
  document.querySelectorAll('[data-playmode-choice]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const playMode = btn.dataset.playmodeChoice === 'tour' ? 'tour' : 'race';
      await saveSettings({ playMode });
      document.querySelectorAll('[data-playmode-choice]').forEach((b) =>
        b.classList.toggle('active', b.dataset.playmodeChoice === playMode)
      );
      updateMissionHeader();
      updateDistanceBadge();
      showToast(
        playMode === 'tour' ? 'Guided Audio Tour Mode enabled' : 'Classic Race Mode enabled',
        'info',
        2000
      );
    });
  });

  document.getElementById('toggle-sequence')?.addEventListener('change', async (e) => {
    await saveSettings({ isSequential: e.target.checked });
    // Ensure every cache has a unique sequence number when enabling sequential mode
    if (e.target.checked) {
      const sorted = [...state.caches].sort((a, b) => (a.sequenceNum || 9999) - (b.sequenceNum || 9999));
      for (let i = 0; i < sorted.length; i++) {
        sorted[i].sequenceNum = i + 1;
        await saveCache(sorted[i]);
      }
    }
    renderAllSavedPins();
    updateMissionHeader();
  });

  document.getElementById('toggle-hot-drops')?.addEventListener('change', async (e) => {
    await saveSettings({ hotDropsEnabled: e.target.checked });
    if (!e.target.checked) despawnHotDrop();
  });

  const radiusSlider = document.getElementById('trigger-radius');
  const radiusDisplay = document.getElementById('trigger-radius-display');
  radiusSlider?.addEventListener('input', (e) => {
    if (radiusDisplay) radiusDisplay.textContent = formatTriggerRadius(parseInt(e.target.value, 10));
  });
  radiusSlider?.addEventListener('change', async (e) => {
    await saveSettings({ triggerRadiusFt: parseInt(e.target.value, 10) || 75 });
    updateActiveOverlayLines();
  });

  document.getElementById('toggle-sound')?.addEventListener('change', async (e) => {
    await saveSettings({ soundEnabled: e.target.checked });
    if (!e.target.checked) stopSonarLoop();
  });

  const volSlider = document.getElementById('sound-volume');
  const volDisplay = document.getElementById('sound-volume-display');
  volSlider?.addEventListener('input', (e) => {
    const pct = parseInt(e.target.value, 10) || 70;
    if (volDisplay) volDisplay.textContent = `${pct}%`;
  });
  volSlider?.addEventListener('change', async (e) => {
    const pct = Math.max(10, Math.min(100, parseInt(e.target.value, 10) || 70));
    await saveSettings({ soundVolume: pct / 100 });
    playTargetLockTick();
  });

  document.getElementById('toggle-sonar')?.addEventListener('change', async (e) => {
    await saveSettings({ sonarEnabled: e.target.checked });
    if (e.target.checked && state.settings.game?.isActive) scheduleSonarPing();
    else stopSonarLoop();
  });

  document.getElementById('toggle-voice')?.addEventListener('change', async (e) => {
    await saveSettings({ voiceEnabled: e.target.checked });
    if (e.target.checked) speakLocal('Local voice guidance enabled.');
  });

  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const theme = btn.dataset.themeChoice;
      applyTheme(theme);
      await saveSettings({ theme });
    });
  });

  document.querySelectorAll('[data-units-choice]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const units = btn.dataset.unitsChoice;
      await saveSettings({ units });
      applyUnitsUI(units);
    });
  });

  document.querySelectorAll('[data-map-choice]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const style = btn.dataset.mapChoice;
      applyMapStyle(style, false);
      await saveSettings({ mapStyle: style });
    });
  });

  document.getElementById('toggle-sim-gps')?.addEventListener('change', (e) => {
    simGpsEnabled = e.target.checked;
    updateMissionHeader();
    showToast(
      simGpsEnabled ? 'Indoor Test Mode ON: click map during a race to walk.' : 'Indoor Test Mode OFF',
      'info',
      2800
    );
  });

  // Offline Backcountry Map Tile Pre-Cacher
  let tilePrecacheController = null;
  const btnPrecache = document.getElementById('btn-precache-tiles');
  const btnCancelPrecache = document.getElementById('btn-cancel-precache');
  const packStatus = document.getElementById('offline-pack-status');
  const packProgressWrap = document.getElementById('offline-pack-progress');
  const packFill = document.getElementById('offline-pack-fill');

  btnCancelPrecache?.addEventListener('click', () => {
    if (tilePrecacheController) tilePrecacheController.abort();
  });

  btnPrecache?.addEventListener('click', async () => {
    const points = state.caches.map((c) => ({ lat: c.lat, lng: c.lng }));
    const home = getStoredHome();
    if (home) points.push(home);
    else if (map) points.push(map.getCenter());

    const urls = computeCourseTileUrls(points, {
      mapStyle: currentMapStyle,
      zooms: [13, 14, 15, 16],
      maxTiles: 96
    });
    if (urls.length === 0) {
      showToast('Place or scatter caches first to pre-cache tiles.', 'warning');
      return;
    }

    tilePrecacheController = new AbortController();
    if (btnPrecache) btnPrecache.disabled = true;
    if (btnCancelPrecache) btnCancelPrecache.hidden = false;
    if (packProgressWrap) packProgressWrap.hidden = false;
    if (packFill) packFill.style.width = '4%';
    if (packStatus) packStatus.textContent = `Caching 0 / ${urls.length} ${currentMapStyle} tiles…`;

    try {
      const res = await precacheTiles(urls, {
        signal: tilePrecacheController.signal,
        onProgress: ({ completed, total }) => {
          const pct = Math.max(4, Math.round((completed / total) * 100));
          if (packFill) packFill.style.width = `${pct}%`;
          if (packStatus) packStatus.textContent = `Caching ${completed} / ${total} ${currentMapStyle} tiles…`;
        }
      });
      if (res.aborted) {
        if (packStatus) packStatus.textContent = `Paused: ${res.cachedCount} tiles saved locally.`;
        showToast(`Offline tile caching cancelled (${res.cachedCount} saved).`, 'info');
      } else {
        if (packStatus) packStatus.textContent = `Ready offline: ${res.cachedCount} / ${res.total} ${currentMapStyle} tiles cached.`;
        showToast(`Cached ${res.cachedCount} map tiles for offline use!`, 'success', 3200);
      }
    } catch (err) {
      if (packStatus) packStatus.textContent = `Could not cache tiles: ${err.message}`;
      showToast(`Offline cache failed: ${err.message}`, 'error');
    } finally {
      tilePrecacheController = null;
      if (btnPrecache) btnPrecache.disabled = false;
      if (btnCancelPrecache) btnCancelPrecache.hidden = true;
    }
  });

  // Explicit Offline / Online status indicator
  window.addEventListener('online', () => {
    updateMissionHeader();
    showToast('Back online', 'info', 1800);
  });
  window.addEventListener('offline', () => {
    updateMissionHeader();
    showToast('Offline mode — all local courses & cached tiles remain ready.', 'info', 3000);
  });

  // Full Local Profile Backup & Restore
  document.getElementById('btn-backup-all')?.addEventListener('click', () => {
    const payload = buildFullBackupPayload(
      {
        caches: state.caches,
        runs: state.runs,
        courses: state.courses,
        settings: state.settings,
        personalBests: loadPersonalBests()
      },
      crc32
    );
    const jsonStr = JSON.stringify(payload, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `cachedash_full_backup_${stamp}.json`;
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`Saved full backup (${fileName})`, 'success', 3000);
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  });

  document.getElementById('btn-restore-backup')?.addEventListener('click', () => {
    document.getElementById('locus-backup-import')?.click();
  });

  document.getElementById('locus-backup-import')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseAndValidateFullBackup(text, crc32);
      await stopGameLoop();
      await deleteAllCaches();
      for (const c of parsed.caches) await saveCache(c);
      for (const r of parsed.runs) await saveRunRecord(r);
      for (const cr of parsed.courses) await saveCourseToLibrary(cr);
      await saveSettings({ ...parsed.settings, game: { ...createDefaultSettings().game } });
      try {
        localStorage.setItem('locus_pbs', JSON.stringify(parsed.personalBests || {}));
      } catch (_) {}
      closeAllDrawers(false);
      applyTheme(state.settings.theme);
      applyMapStyle(state.settings.mapStyle || 'street', false);
      applyUnitsUI(state.settings.units || 'imperial');
      renderAllSavedPins();
      updateMissionHeader();
      fitAllCachesOnMap(true);
      showToast(
        `Restored ${parsed.caches.length} caches, ${parsed.courses.length} saved courses & ${parsed.runs.length} runs!`,
        'success',
        3600
      );
    } catch (err) {
      showToast(`Backup restore failed: ${err.message}`, 'error', 4200);
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('btn-reset-progress')?.addEventListener('click', async () => {
    const confirmed = await showCustomModal(
      'Reset Run Progress?',
      'Keep all caches on your map, but clear secured check-ins and reset your score to 0?',
      { confirmText: 'Reset Progress' }
    );
    if (!confirmed) return;

    await stopGameLoop();
    for (const c of state.caches) {
      if (c.checkedInTime || c.pointsAwarded) {
        c.checkedInTime = null;
        c.pointsAwarded = 0;
        await saveCache(c);
      }
    }
    await saveSettings({
      game: { ...state.settings.game, score: 0, bestCombo: 1, activeTargetId: null, lastCheckinTime: null }
    });
    closeAllDrawers(false);
    renderAllSavedPins();
    showToast('Run progress reset', 'success');
  });

  document.getElementById('btn-delete-all')?.addEventListener('click', async () => {
    const confirmed = await showCustomModal(
      'Delete All Caches?',
      'Permanently delete <strong>all caches</strong> and reset your mission settings? This cannot be undone.',
      { confirmText: 'Delete Everything', confirmClass: 'btn-danger' }
    );
    if (!confirmed) return;

    await stopGameLoop();
    await deleteAllCaches();

    const fresh = createDefaultSettings();
    fresh.theme = state.settings.theme;
    fresh.units = state.settings.units;
    fresh.mapStyle = state.settings.mapStyle;
    await saveSettings(fresh);

    closeAllDrawers(false);
    if (map) map.closePopup();
    renderAllSavedPins();
    updateMissionHeader();
    showToast('All local caches cleared', 'info');
  });

  // File Import (.gcache, open .json, and standard .gpx) + Drag-and-Drop
  const handleCourseFileImport = async (file) => {
    if (!file) return;
    try {
      const { importCaches } = await import('./import.js');
      const { count, settings: imp, verified, format } = await importCaches(file);

      await stopGameLoop();
      await saveSettings({
        narrativeGoal: imp.narrativeGoal || file.name.replace(/\.(gcache|json|gpx)$/i, ''),
        narrativeStory: imp.narrativeStory || '',
        isSequential: Boolean(imp.isSequential),
        targetTimeMinutes: Number(imp.targetTimeMinutes) || 0,
        triggerRadiusFt: Number(imp.triggerRadiusFt) || state.settings.triggerRadiusFt || 75,
        game: {
          ...createDefaultSettings().game,
          adversary: imp.game?.adversary || createDefaultSettings().game.adversary
        }
      });

      closeAllDrawers(false);
      dismissActiveModal();
      if (map) map.closePopup();
      renderAllSavedPins();
      updateMissionHeader();
      fitAllCachesOnMap(true);

      const suffix = format === 'gpx' ? ' from GPX' : verified ? ' (verified)' : '';
      showToast(
        `Loaded ${count} ${count === 1 ? 'cache' : 'caches'}${suffix}!`,
        'success',
        3200
      );
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error', 4500);
    }
  };

  document.getElementById('locus-file-import')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    try {
      await handleCourseFileImport(file);
    } finally {
      e.target.value = '';
    }
  });

  // Drag-and-drop .gcache / .json / .gpx onto the app window
  const dropOverlay = document.getElementById('file-drop-overlay');
  let dragDepth = 0;
  const hasDraggedFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');

  window.addEventListener('dragenter', (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    dragDepth += 1;
    if (dropOverlay) dropOverlay.hidden = false;
  });

  window.addEventListener('dragover', (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
  });

  window.addEventListener('dragleave', (e) => {
    if (!hasDraggedFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0 && dropOverlay) dropOverlay.hidden = true;
  });

  window.addEventListener('drop', async (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    if (dropOverlay) dropOverlay.hidden = true;
    const file = e.dataTransfer?.files?.[0];
    if (file) await handleCourseFileImport(file);
  });

  // Initial Map Centering
  const savedHome = getStoredHome();
  if (savedHome) {
    map.setView([savedHome.lat, savedHome.lng], 14);
    updateUserLocationMarker(savedHome.lat, savedHome.lng);
  } else if (state.caches.length > 0) {
    fitAllCachesOnMap(true);
  }

  // Check for incoming Zero-Server Shareable Course Link (#course=...)
  const checkIncomingShareHash = async () => {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#course=')) return false;
    const token = hash.slice('#course='.length);
    try {
      const decoded = decodeCourseFromShareToken(token);
      const safeGoal = escapeHtml(decoded.settings.narrativeGoal);
      const count = decoded.caches.length;
      const confirmed = await showCustomModal(
        'Import Shared Course?',
        `Load <strong>${safeGoal}</strong> (<strong>${count}</strong> ${count === 1 ? 'cache' : 'caches'}) from this share link? This replaces your current map caches.`,
        { confirmText: 'Load Course', confirmClass: 'btn-primary btn-emerald' }
      );
      // Clear hash cleanly so reloading does not re-prompt
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      if (confirmed) {
        await stopGameLoop();
        await deleteAllCaches();
        for (const c of decoded.caches) {
          await saveCache(c);
        }
        await saveSettings({
          ...decoded.settings,
          game: { ...createDefaultSettings().game }
        });
        renderAllSavedPins();
        updateMissionHeader();
        fitAllCachesOnMap(true);
        showToast(`Loaded "${decoded.settings.narrativeGoal}" (${count} ${count === 1 ? 'cache' : 'caches'})!`, 'success', 3400);
      }
      return true;
    } catch (err) {
      showToast(`Shared link error: ${err.message}`, 'error', 4200);
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      return false;
    }
  };

  window.addEventListener('hashchange', () => {
    checkIncomingShareHash();
  });

  // Trigger share-link import if present, otherwise clean first-run welcome if map is empty
  setTimeout(async () => {
    const handledShare = await checkIncomingShareHash();
    if (!handledShare) runBootSequence();
  }, 220);

  // Register Service Worker for Offline Caching
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
    });
  }
});
