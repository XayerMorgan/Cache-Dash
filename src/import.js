import { crc32, saveCache, deleteAllCaches } from './store.js';
import { parseAndValidateGcache } from './geo.js';

/**
 * Import a Cache Dash (.gcache or .json) map file.
 * Supports both checksum-verified exports AND open external/LLM-authored .gcache payloads.
 */
export async function importCaches(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const text = e.target.result;
        const { caches: sanitizedCaches, settings, verified } = parseAndValidateGcache(text, crc32);

        await deleteAllCaches();

        for (const incomingCache of sanitizedCaches) {
          await saveCache(incomingCache);
        }

        resolve({
          count: sanitizedCaches.length,
          settings,
          verified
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
