/**
 * @module ghostmaxxing/api
 * @description
 * Client for the Ghostyle list API (docs/api/ghostyles.openapi.yaml).
 *
 * A Ghostyle is a JavaScript module, so loading one from the API means running
 * code received over the network, with the same access as the page (camera
 * picture, face baseline). The client therefore accepts a module only when:
 *   - its URL is on this site's origin or on the API origin, over HTTPS
 *     (plain HTTP is accepted for localhost only);
 *   - the API origin itself comes from the site's own configuration, never
 *     from the address bar or from a link;
 *   - the source is smaller than MODULE_MAX_BYTES;
 *   - when the list entry carries a `sha256`, the downloaded source matches it.
 * These checks limit where code can come from. They do not sandbox it: the
 * API operator is trusted in the same way as the site itself.
 */
import { backendOrigin } from '../backend-url.js';

export const API_PATH = '/api/ghostyles';
export const PAGE_LIMIT = 12;
export const REQUEST_TIMEOUT_MS = 8000;
export const MODULE_MAX_BYTES = 512 * 1024;

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const TEXT_LIMITS = { name: 80, author: 80, version: 24, licence: 40, release_date: 10, description: 400 };

/**
 * Finds the API origin. The default is the site's backend. A site operator can
 * set another one with `<meta name="ghostmaxxing-api" content="https://…">`.
 * @param {Document} [doc] Page document.
 * @param {Location} [locationLike] Page location.
 * @returns {string} Origin such as `https://ghostmaxxing.vecna.eu`.
 */
export function apiOrigin(doc = globalThis.document, locationLike = globalThis.location) {
   const configured = doc?.querySelector?.('meta[name="ghostmaxxing-api"]')?.getAttribute('content')?.trim();
   if (configured) {
      try {
         const url = new URL(configured, locationLike?.href);
         if (isSecureOrigin(url)) return url.origin;
      } catch {
         // Fall through to the default backend.
      }
   }
   return backendOrigin(locationLike);
}

/** Whether a URL uses HTTPS, or HTTP on this computer. */
function isSecureOrigin(url) {
   return url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.includes(url.hostname));
}

/**
 * Lists the origins a Ghostyle module may be loaded from.
 * @param {string} api API origin.
 * @param {Location} [locationLike] Page location.
 * @returns {string[]} Allowed origins.
 */
export function allowedOrigins(api, locationLike = globalThis.location) {
   return [...new Set([locationLike?.origin, api].filter(Boolean))];
}

/**
 * Resolves and checks a module URL.
 * @param {string} value URL from a list entry or from the saved list.
 * @param {string} base URL that relative values are resolved against.
 * @param {string[]} origins Allowed origins.
 * @returns {?string} Absolute URL, or null when it is not allowed.
 */
export function allowedModuleUrl(value, base, origins) {
   if (typeof value !== 'string' || !value) return null;
   let url;
   try {
      url = new URL(value, base);
   } catch {
      return null;
   }
   if (!isSecureOrigin(url) || !origins.includes(url.origin)) return null;
   if (url.username || url.password) return null;
   return url.href;
}

/** Keeps a string field within its length limit, or drops it. */
function text(value, limit) {
   return typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : undefined;
}

/**
 * Checks one entry received from the API and keeps the known fields only.
 * @param {*} raw Entry as received.
 * @param {object} context Where the entry came from.
 * @param {string} context.base URL that relative module URLs are resolved against.
 * @param {string[]} context.origins Allowed module origins.
 * @returns {?object} Deck entry, or null when the entry is rejected.
 */
export function validateEntry(raw, { base, origins }) {
   if (!raw || typeof raw !== 'object' || !ID_PATTERN.test(raw.id ?? '')) return null;
   const url = allowedModuleUrl(raw.url, base, origins);
   if (!url) return null;
   const entry = { id: raw.id, name: text(raw.name, TEXT_LIMITS.name) ?? raw.id, url, source: 'api' };
   for (const field of ['author', 'version', 'licence', 'release_date', 'description']) {
      const value = text(raw[field], TEXT_LIMITS[field]);
      if (value) entry[field] = value;
   }
   if (typeof raw.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(raw.sha256)) entry.sha256 = raw.sha256.toLowerCase();
   if (raw.measured && typeof raw.measured === 'object') {
      const measured = {};
      for (const field of ['escape_rate', 'threshold']) {
         if (Number.isFinite(raw.measured[field])) measured[field] = raw.measured[field];
      }
      const tool = text(raw.measured.tool, 40);
      if (tool) measured.tool = tool;
      if (Object.keys(measured).length) entry.measured = measured;
   }
   return entry;
}

/** Fetches JSON with a time limit and turns HTTP errors into exceptions. */
async function getJson(url, request, timeoutMs) {
   const controller = new AbortController();
   const timer = setTimeout(() => controller.abort(), timeoutMs);
   try {
      const response = await request(url, {
         headers: { Accept: 'application/json' },
         credentials: 'omit',
         signal: controller.signal,
      });
      if (!response.ok) throw new Error('Ghostyle API returned HTTP ' + response.status);
      return await response.json();
   } finally {
      clearTimeout(timer);
   }
}

/**
 * Reads the Ghostyle list page by page.
 * @param {object} [options] Connection settings.
 * @param {string} [options.origin] API origin.
 * @param {string[]} [options.origins] Allowed module origins.
 * @param {Function} [options.request] fetch or a test double.
 * @param {number} [options.limit] Entries per page.
 * @param {number} [options.timeoutMs] Time limit per request.
 * @returns {object} Remote list.
 */
export function createGhostyleApi({
   origin = apiOrigin(),
   origins = allowedOrigins(origin),
   request = (...args) => fetch(...args),
   limit = PAGE_LIMIT,
   timeoutMs = REQUEST_TIMEOUT_MS,
} = {}) {
   const listUrl = new URL(API_PATH, origin).href;
   let cursor = null;
   let started = false;
   let exhausted = false;
   let pending = null;

   return {
      origin,
      origins,
      /** True when the last page has been read. */
      get exhausted() { return exhausted; },
      /**
       * Reads the next page. Calls made while a page is loading share its result.
       * @returns {Promise<object[]>} Accepted entries of that page. Empty after the last page.
       */
      nextPage() {
         if (exhausted) return Promise.resolve([]);
         pending ??= (async () => {
            const url = new URL(listUrl);
            url.searchParams.set('limit', String(limit));
            if (cursor) url.searchParams.set('cursor', cursor);
            const page = await getJson(url.href, request, timeoutMs);
            if (!page || !Array.isArray(page.items)) throw new Error('Ghostyle API returned an unexpected list');
            started = true;
            cursor = typeof page.next_cursor === 'string' && page.next_cursor ? page.next_cursor : null;
            if (!cursor) exhausted = true;
            return page.items
               .map(item => validateEntry(item, { base: listUrl, origins }))
               .filter(Boolean);
         })().finally(() => { pending = null; });
         return pending;
      },
      /** True once at least one page has been read. */
      get started() { return started; },
      /**
       * Reads one Ghostyle by id, for a share link.
       * @param {string} id Ghostyle identifier.
       * @returns {Promise<?object>} Accepted entry, or null when the id or the answer is not valid.
       */
      async byId(id) {
         if (!ID_PATTERN.test(id ?? '')) return null;
         const raw = await getJson(listUrl + '/' + encodeURIComponent(id), request, timeoutMs);
         return validateEntry(raw, { base: listUrl, origins });
      },
   };
}

/**
 * SHA-256 of a text, as lowercase hex.
 * @param {string} source Text to hash.
 * @param {SubtleCrypto} [subtle] Web Crypto or a test double.
 * @returns {Promise<string>} Digest.
 */
export async function sha256Hex(source, subtle = globalThis.crypto?.subtle) {
   if (!subtle) throw new Error('This browser cannot verify the Ghostyle checksum.');
   const digest = await subtle.digest('SHA-256', new TextEncoder().encode(source));
   return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Downloads the source of a Ghostyle received from the API and applies the
 * size and checksum checks. The caller compiles the returned text.
 * @param {object} entry Entry accepted by validateEntry.
 * @param {object} [options] Network and crypto doubles.
 * @param {Function} [options.request] fetch or a test double.
 * @param {string[]} [options.origins] Allowed module origins.
 * @param {Function} [options.digest] Hash function.
 * @param {number} [options.maxBytes] Size limit.
 * @returns {Promise<string>} Module source.
 */
export async function fetchRemoteSource(entry, {
   request = (...args) => fetch(...args),
   origins,
   digest = sha256Hex,
   maxBytes = MODULE_MAX_BYTES,
} = {}) {
   if (origins && !allowedModuleUrl(entry.url, entry.url, origins)) {
      throw new Error('This Ghostyle is not on an allowed origin.');
   }
   const response = await request(entry.url, { credentials: 'omit', redirect: 'error' });
   if (!response.ok) throw new Error('Ghostyle source returned HTTP ' + response.status);
   const source = await response.text();
   if (new TextEncoder().encode(source).length > maxBytes) throw new Error('This Ghostyle is too large to load.');
   if (entry.sha256 && await digest(source) !== entry.sha256) {
      throw new Error('This Ghostyle does not match its checksum.');
   }
   return source;
}

/**
 * Reads the `==Ghostyle==` header of a module source.
 * @param {string} source Module source.
 * @returns {object} Header fields such as name, author, version, description.
 */
export function parseGhostyleHeader(source) {
   const start = source.indexOf('==Ghostyle==');
   const end = source.indexOf('==/Ghostyle==');
   const fields = {};
   if (start < 0 || end <= start) return fields;
   for (const line of source.slice(start, end).split('\n')) {
      const match = /@([a-z_]+)\s+(.+?)\s*$/.exec(line);
      if (match && !(match[1] in fields)) fields[match[1]] = match[2];
   }
   return fields;
}
