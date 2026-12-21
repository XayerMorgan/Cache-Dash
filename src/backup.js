// Cache Dash: Full Local Profile Backup & Restore (CRC32-verified, 100% private)

export function buildFullBackupPayload(
  { caches = [], runs = [], courses = [], settings = {}, personalBests = {} } = {},
  crc32Fn
) {
  const core = {
    type: 'cachedash-backup',
    version: '1.0',
    exportedAt: Date.now(),
    caches: Array.isArray(caches) ? caches : [],
    runs: Array.isArray(runs) ? runs : [],
    courses: Array.isArray(courses) ? courses : [],
    settings: settings && typeof settings === 'object' ? settings : {},
    personalBests: personalBests && typeof personalBests === 'object' ? personalBests : {}
  };
  const checksum = crc32Fn(JSON.stringify(core));
  return { ...core, _checksum: checksum };
}

export function parseAndValidateFullBackup(jsonText, crc32Fn) {
  let data;
  try {
    data = JSON.parse(String(jsonText || ''));
  } catch (_) {
    throw new Error('Invalid JSON: could not parse backup file.');
  }

  if (!data || typeof data !== 'object' || data.type !== 'cachedash-backup') {
    throw new Error('Not a Cache Dash full backup file (expected type "cachedash-backup").');
  }

  if (data._checksum !== undefined && data._checksum !== null) {
    const provided = data._checksum;
    const verifyObj = { ...data };
    delete verifyObj._checksum;
    if (crc32Fn(JSON.stringify(verifyObj)) !== provided) {
      throw new Error('Backup integrity check failed: checksum mismatch.');
    }
  }

  if (!Array.isArray(data.caches) || !Array.isArray(data.runs) || !Array.isArray(data.courses)) {
    throw new Error('Backup file is missing required caches, runs, or courses collections.');
  }

  return {
    caches: data.caches,
    runs: data.runs,
    courses: data.courses,
    settings: data.settings && typeof data.settings === 'object' ? data.settings : {},
    personalBests: data.personalBests && typeof data.personalBests === 'object' ? data.personalBests : {}
  };
}
