/**
 * @module ghostyle-player/catalog
 * @description
 * Reads the list of bundled Ghostyles and the Ghostyle files. A Ghostyle is
 * JSON data: it is parsed and checked with `ghostyle-format.mjs` before a
 * tool paints it.
 */
import { parseGhostyle } from '../ghostyle-format.mjs';

/**
 * Reads the bundled list and resolves each Ghostyle URL from the site root.
 * @param {URL} manifest List location (`ghostyles.json`).
 * @param {Function} [request] Browser fetch or a test double.
 * @returns {Promise.<Array.<{id: string, url: string}>>} List entries with absolute URLs.
 */
export async function loadCatalog(manifest, request = fetch) {
   const response = await request(manifest);
   if (!response.ok) throw new Error('Ghostyle list returned HTTP ' + response.status);
   const entries = await response.json();
   return entries.map(entry => ({
      id: entry.id,
      url: new URL(entry.url, manifest).href,
   }));
}

/**
 * Reads the text of a Ghostyle file.
 * @param {string} url Ghostyle URL.
 * @param {Function} [request] Browser fetch or a test double.
 * @returns {Promise<string>} The JSON text.
 */
export async function loadSource(url, request = fetch) {
   const response = await request(url);
   if (!response.ok) throw new Error('Ghostyle file returned HTTP ' + response.status);
   return response.text();
}

/**
 * Reads and checks a Ghostyle file.
 * @param {string} url Ghostyle URL.
 * @param {string} [id] Expected id. A file with another id is refused.
 * @param {Function} [request] Browser fetch or a test double.
 * @returns {Promise<{ghostyle: object, text: string}>} The Ghostyle and its text.
 */
export async function loadGhostyle(url, id, request = fetch) {
   const text = await loadSource(url, request);
   const ghostyle = parseGhostyle(text);
   if (id && ghostyle.id !== id) throw new Error(`The file has the id ${ghostyle.id}, not ${id}`);
   return { ghostyle, text };
}
