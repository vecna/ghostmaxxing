/**
 * @module ghostmaxxing/api
 * @description
 * Client for the Ghostyle list API (docs/api/ghostyles.openapi.yaml).
 *
 * A Ghostyle is JSON data: the client parses and checks it with
 * `ghostyle-format.mjs` before it paints it, and no code from the network
 * runs. The client still loads a Ghostyle only from this site's origin or
 * from the API origin, over HTTPS (plain HTTP is accepted for localhost
 * only), so that the page sends no request to a third party. The API origin
 * comes from the site's own configuration, never from the address bar or
 * from a link.
 */
import { backendOrigin } from '../backend-url.js';
import { GENERATOR_NAME_PATTERN, ID_PATTERN, LIMITS, parseGhostyle } from '../ghostyle-format.mjs';

export const API_PATH = '/api/ghostyles';
/** Path where the Showroom sends a Ghostyle for a review. */
export const SUBMIT_PATH = '/api/ghostyle-submissions';
export const PAGE_LIMIT = 12;
export const REQUEST_TIMEOUT_MS = 8000;

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const TEXT_LIMITS = { author: LIMITS.authorLength, created: 10 };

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
 * Lists the origins a Ghostyle may be loaded from.
 * @param {string} api API origin.
 * @param {Location} [locationLike] Page location.
 * @returns {string[]} Allowed origins.
 */
export function allowedOrigins(api, locationLike = globalThis.location) {
   return [...new Set([locationLike?.origin, api].filter(Boolean))];
}

/**
 * Resolves and checks a Ghostyle URL.
 * @param {string} value URL from a list entry or from the saved list.
 * @param {string} base URL that relative values are resolved against.
 * @param {string[]} origins Allowed origins.
 * @returns {?string} Absolute URL, or null when it is not allowed.
 */
export function allowedGhostyleUrl(value, base, origins) {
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
 * @param {string} context.base URL that relative Ghostyle URLs are resolved against.
 * @param {string[]} context.origins Allowed Ghostyle origins.
 * @returns {?object} Deck entry, or null when the entry is rejected.
 */
export function validateEntry(raw, { base, origins }) {
   if (!raw || typeof raw !== 'object' || !ID_PATTERN.test(raw.id ?? '')) return null;
   const url = allowedGhostyleUrl(raw.url, base, origins);
   if (!url) return null;
   const entry = { id: raw.id, url, source: 'api' };
   for (const field of ['author', 'created']) {
      const value = text(raw[field], TEXT_LIMITS[field]);
      if (value) entry[field] = value;
   }
   const generator = readGenerator(raw.generator);
   if (generator) entry.generator = generator;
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

/** Keeps the tool, parent and method of a list entry, when they have the form of the file format. */
function readGenerator(raw) {
   if (!raw || typeof raw !== 'object') return null;
   const generator = {};
   for (const field of ['tool', 'method']) {
      if (typeof raw[field] === 'string' && GENERATOR_NAME_PATTERN.test(raw[field])) generator[field] = raw[field];
   }
   if (typeof raw.parent === 'string' && ID_PATTERN.test(raw.parent)) generator.parent = raw.parent;
   return generator.tool ? generator : null;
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
 * @param {string[]} [options.origins] Allowed Ghostyle origins.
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
      /**
       * Sends a Ghostyle made in the Showroom for a review. The body is the
       * Ghostyle file and nothing else: no picture, no face data, no cookie.
       * @param {object} ghostyle A checked Ghostyle.
       * @returns {Promise<{submissionId: string}>} The receipt.
       */
      async submit(ghostyle) {
         const controller = new AbortController();
         const timer = setTimeout(() => controller.abort(), timeoutMs);
         try {
            const response = await request(new URL(SUBMIT_PATH, origin).href, {
               method: 'POST',
               headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
               body: JSON.stringify(ghostyle),
               credentials: 'omit',
               signal: controller.signal,
            });
            const answer = await response.json().catch(() => ({}));
            if (!response.ok || !answer.ok || typeof answer.submissionId !== 'string') {
               const error = new Error(answer.message || 'Ghostyle API returned HTTP ' + response.status);
               error.code = answer.error || 'http_' + response.status;
               throw error;
            }
            return { submissionId: answer.submissionId };
         } finally {
            clearTimeout(timer);
         }
      },
   };
}

/**
 * Downloads a Ghostyle received from the API, then checks its size, its
 * format and its id.
 * @param {object} entry Entry accepted by validateEntry.
 * @param {object} [options] Network doubles and limits.
 * @param {Function} [options.request] fetch or a test double.
 * @param {string[]} [options.origins] Allowed Ghostyle origins.
 * @param {number} [options.maxBytes] Size limit.
 * @returns {Promise<{ghostyle: object, text: string}>} The checked Ghostyle and its text.
 */
export async function fetchRemoteGhostyle(entry, {
   request = (...args) => fetch(...args),
   origins,
   maxBytes = LIMITS.bytes,
} = {}) {
   if (origins && !allowedGhostyleUrl(entry.url, entry.url, origins)) {
      throw new Error('This Ghostyle is not on an allowed origin.');
   }
   const response = await request(entry.url, { credentials: 'omit', redirect: 'error' });
   if (!response.ok) throw new Error('Ghostyle file returned HTTP ' + response.status);
   const text = await response.text();
   if (new TextEncoder().encode(text).length > maxBytes) throw new Error('This Ghostyle is too large to load.');
   const ghostyle = parseGhostyle(text);
   if (ghostyle.id !== entry.id) throw new Error('This Ghostyle file has another id.');
   return { ghostyle, text };
}
