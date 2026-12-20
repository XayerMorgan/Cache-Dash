import { crc32, saveCache, deleteAllCaches } from './store.js';
import { parseAndValidateGcache } from './geo.js';
import { parseGpxToCaches } from './gpx.js';

/**
 * Import a Cache Dash (.gcache / .json) or standard GPX (.gpx) file.
 * Supports checksum-verified exports, open external .gcache payloads, and GPX 1.0/1.1 files.
 */
export async function importCaches(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const text = String(e.target.result || '');
        const isGpx = /\.gpx$/i.test(file?.name || '') || /^\s*<\?xml|^\s*<gpx\b/i.test(text);

        const { caches: sanitizedCaches, settings, verified, format } = isGpx
          ? parseGpxToCaches(text)
          : { ...parseAndValidateGcache(text, crc32), format: 'gcache' };

        await deleteAllCaches();

        for (const incomingCache of sanitizedCaches) {
          await saveCache(incomingCache);
        }

        resolve({
          count: sanitizedCaches.length,
          settings,
          verified,
          format
        });
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    };

    reader.onerror = () => {
      reject(new Error('Failed to read the selected file from disk.'));
    };

    reader.readAsText(file);
  });
}
