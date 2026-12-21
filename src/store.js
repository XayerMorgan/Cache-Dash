// Cache Dash: in-memory state & local IndexedDB persistence (100% private, offline-first)

export const DEFAULT_SETTINGS = {
  theme: 'light', // 'light' | 'dark'
  units: 'imperial', // 'imperial' (ft/mi) | 'metric' (m/km)
  mapStyle: 'street', // 'street' | 'satellite' | 'topo'
  soundEnabled: true,
  soundVolume: 0.7, // Master audio volume (0..1)
  sonarEnabled: false, // Warm/Cold proximity audio beacon
  voiceEnabled: false, // Local TTS arrival announcements
  narrativeGoal: 'Find the hidden treasures around town!',
  narrativeStory: '',
  targetTimeMinutes: 0,
  triggerRadiusFt: 75, // Unified default: 75 feet
  playMode: 'race', // 'race' | 'tour' (Guided Audio Tour)
  hotDropsEnabled: true, // Time-limited 5x bonus drops during Race Mode
  isSequential: false,
  game: {
    isActive: false,
    startTime: null,
    activeTargetId: null,
    score: 0,
    bestCombo: 1,
    distanceMiles: 0,
    lastCheckinTime: null,
    adversary: {
      isActive: false,
      speedLevel: 0, // 0: Off, 1: Stalker (3mph), 2: Hunter (6mph), 3: Slayer (12mph)
      lat: null,
      lng: null,
      radiusFt: 150
    }
  }
};

export function createDefaultSettings() {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
}

export function mergeSettings(base, incoming) {
  const merged = {
    ...createDefaultSettings(),
    ...(base || {}),
    ...(incoming || {})
  };
  merged.game = {
    ...createDefaultSettings().game,
    ...(base?.game || {}),
    ...(incoming?.game || {}),
    adversary: {
      ...createDefaultSettings().game.adversary,
      ...(base?.game?.adversary || {}),
      ...(incoming?.game?.adversary || {})
    }
  };
  return merged;
}

export const state = {
  version: '1.0',
  caches: [],
  runs: [],
  courses: [],
  settings: createDefaultSettings()
};

const DB_NAME = 'LocusDB';
const STORE_NAME = 'caches';
const SETTINGS_STORE = 'settings';
const RUNS_STORE = 'runs';
const COURSES_STORE = 'courses';
const DB_VERSION = 4;

let dbPromise = null;

// CRC32 checksum for .gcache payload integrity
export function crc32(str) {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < str.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ str.charCodeAt(i)) & 0xFF];
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

export function generateExportData() {
  const cleanCaches = state.caches.map(({ checkedInTime, pointsAwarded, ...rest }) => rest);
  const exportCore = {
    version: state.version,
    count: cleanCaches.length,
    settings: {
      ...state.settings,
      game: {
        ...createDefaultSettings().game,
        adversary: {
          ...createDefaultSettings().game.adversary,
          isActive: !!state.settings.game?.adversary?.isActive,
          speedLevel: state.settings.game?.adversary?.speedLevel || 0
        }
      }
    },
    caches: cleanCaches
  };
  const payload = JSON.stringify(exportCore);
  const checksum = crc32(payload);
  return {
    ...exportCore,
    _checksum: checksum
  };
}

// IndexedDB Helper
function getDB() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(RUNS_STORE)) {
        db.createObjectStore(RUNS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(COURSES_STORE)) {
        db.createObjectStore(COURSES_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return dbPromise;
}

// --- Settings Persistence ---
export async function loadSettings() {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readonly');
    const store = tx.objectStore(SETTINGS_STORE);
    const request = store.get('game_config');

    request.onsuccess = () => {
      if (request.result && request.result.data) {
        state.settings = mergeSettings(DEFAULT_SETTINGS, request.result.data);
      } else {
        state.settings = createDefaultSettings();
      }
      resolve(state.settings);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function saveSettings(newSettings) {
  state.settings = mergeSettings(state.settings, newSettings);
  const db = await getDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    const store = tx.objectStore(SETTINGS_STORE);
    const request = store.put({ id: 'game_config', data: state.settings });

    request.onsuccess = () => resolve(state.settings);
    request.onerror = () => reject(request.error);
  });
}

// --- Cache Persistence ---
export async function loadAllCaches() {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      state.caches = request.result || [];
      resolve(state.caches);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function saveCache(cacheObj) {
  const db = await getDB();

  const index = state.caches.findIndex((c) => c.id === cacheObj.id);
  if (index >= 0) {
    state.caches[index] = cacheObj;
  } else {
    state.caches.push(cacheObj);
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(cacheObj);

    request.onsuccess = () => resolve(cacheObj);
    request.onerror = () => reject(request.error);
  });
}

export async function deleteCache(id) {
  const db = await getDB();
  state.caches = state.caches.filter((c) => c.id !== id);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => resolve(id);
    request.onerror = () => reject(request.error);
  });
}

export async function deleteAllCaches() {
  const db = await getDB();
  state.caches = [];

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.clear();

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// --- Run History Persistence ---
export async function loadRunHistory() {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readonly');
    const store = tx.objectStore(RUNS_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const list = (request.result || []).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
      state.runs = list;
      resolve(state.runs);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function saveRunRecord(runObj) {
  const db = await getDB();
  const idx = state.runs.findIndex((r) => r.id === runObj.id);
  if (idx >= 0) state.runs[idx] = runObj;
  else state.runs.unshift(runObj);
  state.runs.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));

  return new Promise((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    const store = tx.objectStore(RUNS_STORE);
    const request = store.put(runObj);
    request.onsuccess = () => resolve(runObj);
    request.onerror = () => reject(request.error);
  });
}

export async function deleteRunRecord(id) {
  const db = await getDB();
  state.runs = state.runs.filter((r) => r.id !== id);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    const store = tx.objectStore(RUNS_STORE);
    const request = store.delete(id);
    request.onsuccess = () => resolve(id);
    request.onerror = () => reject(request.error);
  });
}

// --- Local Multi-Course Library Persistence ---
export function createCourseSnapshot(caches, settings) {
  const cleanCaches = (Array.isArray(caches) ? caches : []).map(({ checkedInTime, pointsAwarded, ...rest }) => ({
    ...rest
  }));
  const now = Date.now();
  return {
    id: `COURSE_${now}`,
    name: String(settings?.narrativeGoal || 'Untitled Course').trim() || 'Untitled Course',
    savedAt: now,
    caches: cleanCaches,
    settings: {
      narrativeGoal: settings?.narrativeGoal || 'Untitled Course',
      narrativeStory: settings?.narrativeStory || '',
      playMode: settings?.playMode === 'tour' ? 'tour' : 'race',
      isSequential: Boolean(settings?.isSequential),
      targetTimeMinutes: Number(settings?.targetTimeMinutes) || 0,
      triggerRadiusFt: Number(settings?.triggerRadiusFt) || 75
    }
  };
}

export async function loadSavedCourses() {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(COURSES_STORE, 'readonly');
    const store = tx.objectStore(COURSES_STORE);
    const request = store.getAll();
    request.onsuccess = () => {
      state.courses = (request.result || []).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
      resolve(state.courses);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function saveCourseToLibrary(courseObj) {
  const db = await getDB();
  const idx = state.courses.findIndex((c) => c.id === courseObj.id);
  if (idx >= 0) state.courses[idx] = courseObj;
  else state.courses.unshift(courseObj);
  state.courses.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));

  return new Promise((resolve, reject) => {
    const tx = db.transaction(COURSES_STORE, 'readwrite');
    const store = tx.objectStore(COURSES_STORE);
    const request = store.put(courseObj);
    request.onsuccess = () => resolve(courseObj);
    request.onerror = () => reject(request.error);
  });
}

export async function deleteSavedCourse(id) {
  const db = await getDB();
  state.courses = state.courses.filter((c) => c.id !== id);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(COURSES_STORE, 'readwrite');
    const store = tx.objectStore(COURSES_STORE);
    const request = store.delete(id);
    request.onsuccess = () => resolve(id);
    request.onerror = () => reject(request.error);
  });
}
