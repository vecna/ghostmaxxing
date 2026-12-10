/**
 * @module agent/catalogue
 * @description Client of the public Ghostmaxxing server: the catalogue of
 * published Ghostyles and the Public Research results. Read only. These
 * requests go to the internet and send no data of the user.
 */

const MAX_MODULE_BYTES = 512 * 1024;

export class CatalogueError extends Error {}

/**
 * Makes a client for one server address.
 * @param {object} [options]
 * @param {string} [options.baseUrl] Address of the server.
 * @returns {object} Functions that call the server.
 */
export function createCatalogueClient(options = {}) {
   const baseUrl = String(options.baseUrl || process.env.GHOSTMAXXING_API_URL || 'https://ghostmaxxing.vecna.eu').replace(/\/+$/, '');
   const origin = new URL(baseUrl).origin;

   async function get(pathname, { json = true } = {}) {
      let response;
      try {
         response = await fetch(`${baseUrl}${pathname}`, { headers: { Accept: json ? 'application/json' : 'text/javascript' }, redirect: 'error', signal: AbortSignal.timeout(20000) });
      } catch (error) {
         throw new CatalogueError(`The Ghostmaxxing server at ${baseUrl} did not answer (${error.name}).`);
      }
      if (response.status === 404) throw new CatalogueError('Not found on the Ghostmaxxing server.');
      if (!response.ok) throw new CatalogueError(`The Ghostmaxxing server answered ${response.status}.`);
      return json ? response.json() : response.text();
   }

   return {
      baseUrl,
      listGhostyles({ limit = 20, cursor } = {}) {
         const query = new URLSearchParams({ limit: String(limit) });
         if (cursor) query.set('cursor', cursor);
         return get(`/api/ghostyles?${query}`);
      },
      getGhostyle: (id) => get(`/api/ghostyles/${encodeURIComponent(id)}`),
      /** Reads the JavaScript of a published Ghostyle. Same origin only. */
      async ghostyleSource(entry) {
         const url = new URL(entry.url, baseUrl);
         if (url.origin !== origin) throw new CatalogueError('The Ghostyle file is on a different server. It is not read.');
         const text = await get(`${url.pathname}${url.search}`, { json: false });
         if (Buffer.byteLength(text, 'utf8') > MAX_MODULE_BYTES) throw new CatalogueError('The Ghostyle file is too large.');
         return text;
      },
      listResearch({ limit = 10, before } = {}) {
         const query = new URLSearchParams({ limit: String(limit) });
         if (before) query.set('before', before);
         return get(`/api/fuzzer-results?${query}`);
      },
      getResearch: (id) => get(`/api/fuzzer-results/${encodeURIComponent(id)}`),
   };
}
