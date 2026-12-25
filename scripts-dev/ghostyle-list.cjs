/**
 * The Ghostyle files that a maintenance script measures, from the ids of the
 * command line. `false-positives.cjs` and `ghostyle-fuzz.cjs` use it.
 */

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const CONTROLS = path.join(__dirname, 'false-positives', 'controls');

/**
 * `all` is each Ghostyle of ghostyles.json. `controls` is each pattern of
 * scripts-dev/false-positives/controls/: they are not in the gallery, because
 * they are there to check the measurement.
 *
 * @param {string[]} ids
 * @returns {{id: string, name: string, file: string, url: string}[]} `file` is relative to the repository.
 */
function resolveGhostyles(ids) {
   if (!ids.length) return [];
   const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'ghostyles.json'), 'utf8')).map(({ id, url }) => ({ id, file: url }));
   const controls = fs.readdirSync(CONTROLS).filter((name) => name.endsWith('.json')).sort()
      .map((name) => ({ id: name.slice(0, -5), file: path.relative(ROOT, path.join(CONTROLS, name)).split(path.sep).join('/') }));
   const groups = { all: list, controls };
   const chosen = ids.flatMap((id) => {
      if (Object.hasOwn(groups, id)) return groups[id];
      const entry = [...list, ...controls].find((g) => g.id === id);
      if (!entry) throw new Error(`Ghostyle ${id} is not in ghostyles.json and is not a control`);
      return [entry];
   });
   const unique = new Map(chosen.map((entry) => [entry.id, entry]));
   return [...unique.values()].map(({ id, file }) => ({ id, name: id, file, url: `/${file}` }));
}

/**
 * Save one checked catalogue for all the models and resumed runs of a job.
 * The manifest is written last, so an interrupted download is retried.
 */
async function snapshotGhostyles(dir, limit, { origin = 'https://ghostmaxxing.vecna.eu', request = fetch } = {}) {
   const manifest = path.join(dir, '_manifest.json');
   if (fs.existsSync(manifest)) return JSON.parse(fs.readFileSync(manifest, 'utf8')).map((entry) => entry.id ?? entry);
   const { ID_PATTERN, LIMITS, parseGhostyle } = await import(pathToFileURL(path.join(ROOT, 'lab-js/ghostyle-format.mjs')).href);
   const entries = new Map();
   const get = async (url) => {
      let response;
      try {
         response = await request(url.href, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15000) });
      } catch (error) {
         throw new Error(`Could not download ${url.href}: ${error.message}`, { cause: error });
      }
      if (!response.ok) throw new Error(`${url.href} returned HTTP ${response.status}`);
      return response;
   };
   function collect(items) {
      if (!Array.isArray(items)) throw new Error('Ghostyle server returned an unexpected list');
      for (const entry of items) {
         if (entries.size >= limit) break;
         if (typeof entry?.id !== 'string' || !ID_PATTERN.test(entry.id) || typeof entry.url !== 'string') throw new Error('Ghostyle server returned an invalid entry');
         if (entries.has(entry.id)) continue;
         const url = new URL(entry.url, origin);
         if (url.origin !== origin || url.username || url.password || url.protocol !== 'https:') throw new Error(`Ghostyle ${entry.id} has an unallowed URL`);
         entries.set(entry.id, url);
      }
   }

   collect(await (await get(new URL('/ghostyles.json', origin))).json());
   const listUrl = new URL('/api/ghostyles?limit=50', origin);
   const cursors = new Set();
   while (entries.size < limit) {
      const page = await (await get(listUrl)).json();
      collect(page?.items);
      if (!page.next_cursor) break;
      if (cursors.has(page.next_cursor)) throw new Error('Ghostyle server repeated a catalogue cursor');
      cursors.add(page.next_cursor);
      listUrl.searchParams.set('cursor', page.next_cursor);
   }
   if (!entries.size) throw new Error('No Ghostyles in the catalogue');
   fs.mkdirSync(dir, { recursive: true });
   for (const [id, url] of entries) {
      const text = await (await get(url)).text();
      if (Buffer.byteLength(text) > LIMITS.bytes) throw new Error(`Ghostyle ${id} is too large`);
      if (parseGhostyle(text).id !== id) throw new Error(`Ghostyle ${id} has a different id`);
      fs.writeFileSync(path.join(dir, `${id}.json`), text);
   }
   const tmp = `${manifest}.tmp`;
   fs.writeFileSync(tmp, JSON.stringify(Array.from(entries, ([id, url]) => ({ id, url: url.href }))));
   fs.renameSync(tmp, manifest);
   return [...entries.keys()];
}

module.exports = { resolveGhostyles, snapshotGhostyles };
