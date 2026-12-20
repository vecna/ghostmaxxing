import { describe, expect, it, vi } from 'vitest';
import {
   MODULE_MAX_BYTES, allowedModuleUrl, allowedOrigins, apiOrigin, createGhostyleApi, fetchRemoteSource,
   parseGhostyleHeader, sha256Hex, validateEntry,
} from '../../lab-js/ghostmaxxing/api.js';

const SITE = { origin: 'https://ghostmaxxing.vecna.eu', hostname: 'ghostmaxxing.vecna.eu', href: 'https://ghostmaxxing.vecna.eu/ghostyle-showroom.html' };
const ORIGINS = ['https://ghostmaxxing.vecna.eu'];
const CONTEXT = { base: 'https://ghostmaxxing.vecna.eu/api/ghostyles', origins: ORIGINS };

/** A fetch double that answers with JSON or text. */
function respond(body, { status = 200 } = {}) {
   return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
   };
}

/** Document double with an optional API meta tag. */
function documentWith(content) {
   return { querySelector: () => (content == null ? null : { getAttribute: () => content }) };
}

describe('API origin and module origins', () => {
   it('uses the site backend unless the page configures another HTTPS origin', () => {
      expect(apiOrigin(documentWith(null), SITE)).toBe('https://ghostmaxxing.vecna.eu');
      expect(apiOrigin(documentWith('https://api.example.org/v1'), SITE)).toBe('https://api.example.org');
      expect(apiOrigin(documentWith('http://api.example.org'), SITE)).toBe('https://ghostmaxxing.vecna.eu');
      expect(apiOrigin(documentWith('javascript:alert(1)'), SITE)).toBe('https://ghostmaxxing.vecna.eu');
      expect(apiOrigin(documentWith(null), { hostname: 'localhost', origin: 'http://localhost:8080' })).toBe('http://localhost:4040');
   });

   it('allows the page origin and the API origin only', () => {
      expect(allowedOrigins('https://api.example.org', SITE)).toEqual(['https://ghostmaxxing.vecna.eu', 'https://api.example.org']);
      expect(allowedOrigins('https://ghostmaxxing.vecna.eu', SITE)).toEqual(['https://ghostmaxxing.vecna.eu']);
   });

   it('accepts module URLs on an allowed origin and rejects the rest', () => {
      expect(allowedModuleUrl('ghostyles/a.js', CONTEXT.base, ORIGINS)).toBe('https://ghostmaxxing.vecna.eu/api/ghostyles/a.js');
      expect(allowedModuleUrl('/ghostyles/a.js', CONTEXT.base, ORIGINS)).toBe('https://ghostmaxxing.vecna.eu/ghostyles/a.js');
      for (const bad of [
         'https://evil.example/a.js',
         '//evil.example/a.js',
         'http://ghostmaxxing.vecna.eu/a.js',
         'https://user:pass@ghostmaxxing.vecna.eu/a.js',
         'data:text/javascript,alert(1)',
         'blob:https://ghostmaxxing.vecna.eu/1',
         'javascript:alert(1)',
         '',
         null,
         7,
      ]) {
         expect(allowedModuleUrl(bad, CONTEXT.base, ORIGINS)).toBeNull();
      }
      expect(allowedModuleUrl('http://localhost:4040/g/a.js', 'http://localhost:4040/api/ghostyles', ['http://localhost:4040']))
         .toBe('http://localhost:4040/g/a.js');
   });
});

describe('validateEntry', () => {
   it('keeps the known fields and marks the entry as coming from the API', () => {
      const entry = validateEntry({
         id: 'six-lines-1058',
         name: '  Six thin lines  ',
         url: '/api/ghostyles/six-lines-1058/module.js',
         author: 'ghostyle-fuzz',
         description: 'x'.repeat(900),
         sha256: 'AB'.repeat(32),
         measured: { escape_rate: 0.92, threshold: 0.6, tool: 'ghostyle-fuzz 1.1.0', extra: 'dropped' },
         onclick: 'ignored',
      }, CONTEXT);
      expect(entry).toMatchObject({
         id: 'six-lines-1058',
         name: 'Six thin lines',
         url: 'https://ghostmaxxing.vecna.eu/api/ghostyles/six-lines-1058/module.js',
         source: 'api',
         author: 'ghostyle-fuzz',
         sha256: 'ab'.repeat(32),
         measured: { escape_rate: 0.92, threshold: 0.6, tool: 'ghostyle-fuzz 1.1.0' },
      });
      expect(entry.description).toHaveLength(400);
      expect(entry).not.toHaveProperty('onclick');
      expect(entry.measured).not.toHaveProperty('extra');
   });

   it('falls back to the id as name and drops malformed optional fields', () => {
      const entry = validateEntry({ id: 'a1', url: 'a1.js', name: 5, sha256: 'short', measured: { escape_rate: 'high' } }, CONTEXT);
      expect(entry).toEqual({ id: 'a1', name: 'a1', url: 'https://ghostmaxxing.vecna.eu/api/a1.js', source: 'api' });
   });

   it('rejects bad ids and module URLs outside the allowed origins', () => {
      expect(validateEntry({ id: 'Bad Id', url: 'a.js' }, CONTEXT)).toBeNull();
      expect(validateEntry({ id: '../x', url: 'a.js' }, CONTEXT)).toBeNull();
      expect(validateEntry({ id: 'ok', url: 'https://evil.example/a.js' }, CONTEXT)).toBeNull();
      expect(validateEntry({ id: 'ok' }, CONTEXT)).toBeNull();
      expect(validateEntry(null, CONTEXT)).toBeNull();
      expect(validateEntry('text', CONTEXT)).toBeNull();
   });
});

describe('createGhostyleApi', () => {
   it('pages with the cursor, filters rejected entries and stops after the last page', async () => {
      const request = vi.fn()
         .mockResolvedValueOnce(respond({
            items: [{ id: 'a', url: '/g/a.js' }, { id: 'evil', url: 'https://evil.example/e.js' }],
            next_cursor: 'c2',
         }))
         .mockResolvedValueOnce(respond({ items: [{ id: 'b', url: '/g/b.js', name: 'B' }], next_cursor: null }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request, limit: 2 });

      expect((await api.nextPage()).map(entry => entry.id)).toEqual(['a']);
      expect(api.exhausted).toBe(false);
      expect((await api.nextPage()).map(entry => entry.id)).toEqual(['b']);
      expect(api.exhausted).toBe(true);
      expect(await api.nextPage()).toEqual([]);

      expect(request).toHaveBeenCalledTimes(2);
      expect(request.mock.calls[0][0]).toBe('https://ghostmaxxing.vecna.eu/api/ghostyles?limit=2');
      expect(request.mock.calls[1][0]).toBe('https://ghostmaxxing.vecna.eu/api/ghostyles?limit=2&cursor=c2');
      expect(request.mock.calls[0][1]).toMatchObject({ credentials: 'omit' });
   });

   it('shares one request between calls made while a page is loading', async () => {
      const request = vi.fn().mockResolvedValue(respond({ items: [{ id: 'a', url: '/g/a.js' }], next_cursor: null }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request });
      const [first, second] = await Promise.all([api.nextPage(), api.nextPage()]);
      expect(first).toBe(second);
      expect(request).toHaveBeenCalledTimes(1);
   });

   it('throws on HTTP errors, network errors and unexpected answers, and can be retried', async () => {
      const request = vi.fn()
         .mockResolvedValueOnce(respond({ error: 'down' }, { status: 503 }))
         .mockRejectedValueOnce(new TypeError('Failed to fetch'))
         .mockResolvedValueOnce(respond({ unexpected: true }))
         .mockResolvedValueOnce(respond({ items: [{ id: 'a', url: '/g/a.js' }] }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request });
      await expect(api.nextPage()).rejects.toThrow('HTTP 503');
      await expect(api.nextPage()).rejects.toThrow('Failed to fetch');
      await expect(api.nextPage()).rejects.toThrow('unexpected list');
      expect(api.exhausted).toBe(false);
      expect((await api.nextPage()).map(entry => entry.id)).toEqual(['a']);
      expect(api.exhausted).toBe(true);
   });

   it('aborts a request that takes longer than the time limit', async () => {
      const request = vi.fn((url, { signal }) => new Promise((resolve, reject) => {
         signal.addEventListener('abort', () => reject(new Error('aborted')));
      }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request, timeoutMs: 10 });
      await expect(api.nextPage()).rejects.toThrow('aborted');
   });

   it('reads one Ghostyle by id and refuses invalid ids without a request', async () => {
      const request = vi.fn().mockResolvedValue(respond({ id: 'a', url: '/g/a.js' }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request });
      expect(await api.byId('../../etc')).toBeNull();
      expect(request).not.toHaveBeenCalled();
      expect((await api.byId('a')).url).toBe('https://ghostmaxxing.vecna.eu/g/a.js');
      expect(request.mock.calls[0][0]).toBe('https://ghostmaxxing.vecna.eu/api/ghostyles/a');
   });
});

describe('fetchRemoteSource', () => {
   const source = 'export function paintUV() {}';
   const entry = { id: 'a', url: 'https://ghostmaxxing.vecna.eu/g/a.js' };

   it('returns the source when origin, size and checksum are right', async () => {
      const sha256 = await sha256Hex(source);
      expect(sha256).toMatch(/^[0-9a-f]{64}$/);
      const request = vi.fn().mockResolvedValue(respond(source));
      expect(await fetchRemoteSource({ ...entry, sha256 }, { request, origins: ORIGINS })).toBe(source);
      expect(request.mock.calls[0][1]).toMatchObject({ credentials: 'omit', redirect: 'error' });
   });

   it('refuses a checksum mismatch, an oversized module, an HTTP error and a foreign origin', async () => {
      const request = vi.fn().mockResolvedValue(respond(source));
      await expect(fetchRemoteSource({ ...entry, sha256: '0'.repeat(64) }, { request, origins: ORIGINS }))
         .rejects.toThrow('checksum');
      await expect(fetchRemoteSource(entry, { request, origins: ORIGINS, maxBytes: 5 })).rejects.toThrow('too large');
      await expect(fetchRemoteSource(entry, { request: async () => respond('', { status: 404 }), origins: ORIGINS }))
         .rejects.toThrow('HTTP 404');
      const foreign = vi.fn();
      await expect(fetchRemoteSource({ id: 'e', url: 'https://evil.example/e.js' }, { request: foreign, origins: ORIGINS }))
         .rejects.toThrow('allowed origin');
      expect(foreign).not.toHaveBeenCalled();
      expect(MODULE_MAX_BYTES).toBe(512 * 1024);
   });
});

describe('parseGhostyleHeader', () => {
   it('reads the fields between the Ghostyle markers', () => {
      const header = parseGhostyleHeader([
         '/**',
         ' * ==Ghostyle==',
         ' * @name         UV Stripes',
         ' * @version      1.0.0',
         ' * @author       edne',
         ' * @release_date 2026-10-15',
         ' * @description  Oblique stripes in UV space.',
         ' * ==/Ghostyle==',
         ' */',
         '/** @param {number} x not a header field */',
      ].join('\n'));
      expect(header).toEqual({
         name: 'UV Stripes', version: '1.0.0', author: 'edne', release_date: '2026-10-15',
         description: 'Oblique stripes in UV space.',
      });
      expect(parseGhostyleHeader('export const x = 1;')).toEqual({});
   });
});
