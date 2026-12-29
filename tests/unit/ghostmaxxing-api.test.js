import { describe, expect, it, vi } from 'vitest';
import {
   allowedGhostyleUrl, allowedOrigins, apiOrigin, createGhostyleApi, fetchRemoteGhostyle, validateEntry,
} from '../../lab-js/ghostmaxxing/api.js';
import { GHOSTYLE_FORMAT, GHOSTYLE_MESH } from '../../lab-js/ghostyle-format.mjs';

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

describe('API origin and Ghostyle origins', () => {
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

   it('accepts Ghostyle URLs on an allowed origin and rejects the rest', () => {
      expect(allowedGhostyleUrl('ghostyles/a.json', CONTEXT.base, ORIGINS)).toBe('https://ghostmaxxing.vecna.eu/api/ghostyles/a.json');
      expect(allowedGhostyleUrl('/ghostyles/a.json', CONTEXT.base, ORIGINS)).toBe('https://ghostmaxxing.vecna.eu/ghostyles/a.json');
      for (const bad of [
         'https://evil.example/a.json',
         '//evil.example/a.json',
         'http://ghostmaxxing.vecna.eu/a.json',
         'https://user:pass@ghostmaxxing.vecna.eu/a.json',
         'data:application/json,{}',
         'blob:https://ghostmaxxing.vecna.eu/1',
         'javascript:alert(1)',
         '',
         null,
         7,
      ]) {
         expect(allowedGhostyleUrl(bad, CONTEXT.base, ORIGINS)).toBeNull();
      }
      expect(allowedGhostyleUrl('http://localhost:4040/g/a.json', 'http://localhost:4040/api/ghostyles', ['http://localhost:4040']))
         .toBe('http://localhost:4040/g/a.json');
   });
});

describe('validateEntry', () => {
   it('keeps the known fields and marks the entry as coming from the API', () => {
      const entry = validateEntry({
         id: 'six-lines-1058',
         name: 'Not a field any more',
         url: '/api/ghostyles/six-lines-1058/ghostyle.json',
         author: '  Ghostyle Fuzzer  ',
         created: '2026-11-20',
         description: 'Not a field any more',
         generator: { tool: 'ghostyle-showroom', parent: 'fuzz-1058', method: 'less-paint', tests: 40 },
         sha256: 'AB'.repeat(32),
         measured: { escape_rate: 0.92, threshold: 0.6, tool: 'ghostyle-fuzz 1.3.0', extra: 'dropped' },
         onclick: 'ignored',
      }, CONTEXT);
      expect(entry).toEqual({
         id: 'six-lines-1058',
         url: 'https://ghostmaxxing.vecna.eu/api/ghostyles/six-lines-1058/ghostyle.json',
         source: 'api',
         author: 'Ghostyle Fuzzer',
         created: '2026-11-20',
         generator: { tool: 'ghostyle-showroom', parent: 'fuzz-1058', method: 'less-paint' },
         measured: { escape_rate: 0.92, threshold: 0.6, tool: 'ghostyle-fuzz 1.3.0' },
      });
   });

   it('drops malformed optional fields', () => {
      const entry = validateEntry({
         id: 'a1b', url: 'a1b.json', author: 5, created: '', measured: { escape_rate: 'high' },
         generator: { tool: 'Bad Tool', parent: 'Bad Parent' },
      }, CONTEXT);
      expect(entry).toEqual({ id: 'a1b', url: 'https://ghostmaxxing.vecna.eu/api/a1b.json', source: 'api' });
   });

   it('rejects bad ids and module URLs outside the allowed origins', () => {
      expect(validateEntry({ id: 'Bad Id', url: 'a.json' }, CONTEXT)).toBeNull();
      expect(validateEntry({ id: '../x', url: 'a.json' }, CONTEXT)).toBeNull();
      expect(validateEntry({ id: 'ok', url: 'a.json' }, CONTEXT)).toBeNull();
      expect(validateEntry({ id: 'fine', url: 'https://evil.example/a.json' }, CONTEXT)).toBeNull();
      expect(validateEntry({ id: 'fine' }, CONTEXT)).toBeNull();
      expect(validateEntry(null, CONTEXT)).toBeNull();
      expect(validateEntry('text', CONTEXT)).toBeNull();
   });
});

describe('createGhostyleApi', () => {
   it('pages with the cursor, filters rejected entries and stops after the last page', async () => {
      const request = vi.fn()
         .mockResolvedValueOnce(respond({
            items: [{ id: 'aaa', url: '/g/aaa.json' }, { id: 'evil', url: 'https://evil.example/e.json' }],
            next_cursor: 'c2',
         }))
         .mockResolvedValueOnce(respond({ items: [{ id: 'bbb', url: '/g/bbb.json' }], next_cursor: null }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request, limit: 2 });

      expect((await api.nextPage()).map(entry => entry.id)).toEqual(['aaa']);
      expect(api.exhausted).toBe(false);
      expect((await api.nextPage()).map(entry => entry.id)).toEqual(['bbb']);
      expect(api.exhausted).toBe(true);
      expect(await api.nextPage()).toEqual([]);

      expect(request).toHaveBeenCalledTimes(2);
      expect(request.mock.calls[0][0]).toBe('https://ghostmaxxing.vecna.eu/api/ghostyles?limit=2');
      expect(request.mock.calls[1][0]).toBe('https://ghostmaxxing.vecna.eu/api/ghostyles?limit=2&cursor=c2');
      expect(request.mock.calls[0][1]).toMatchObject({ credentials: 'omit' });
   });

   it('shares one request between calls made while a page is loading', async () => {
      const request = vi.fn().mockResolvedValue(respond({ items: [{ id: 'aaa', url: '/g/aaa.json' }], next_cursor: null }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request });
      const [first, second] = await Promise.all([api.nextPage(), api.nextPage()]);
      expect(first).toBe(second);
      expect(request).toHaveBeenCalledTimes(1);
   });

   it('throws on HTTP errors, network errors and unexpected answers, and can be retried', async () => {
      const networkError = new TypeError('network failure');
      const request = vi.fn()
         .mockResolvedValueOnce(respond({ error: 'down' }, { status: 503 }))
         .mockRejectedValueOnce(networkError)
         .mockResolvedValueOnce(respond({ unexpected: true }))
         .mockResolvedValueOnce(respond({ items: [{ id: 'aaa', url: '/g/aaa.json' }] }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request });
      await expect(api.nextPage()).rejects.toThrow();
      await expect(api.nextPage()).rejects.toBe(networkError);
      await expect(api.nextPage()).rejects.toThrow();
      expect(api.exhausted).toBe(false);
      expect((await api.nextPage()).map(entry => entry.id)).toEqual(['aaa']);
      expect(api.exhausted).toBe(true);
   });

   it('aborts a request that takes longer than the time limit', async () => {
      const aborted = new Error('test abort');
      const request = vi.fn((url, { signal }) => new Promise((resolve, reject) => {
         signal.addEventListener('abort', () => reject(aborted));
      }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request, timeoutMs: 10 });
      await expect(api.nextPage()).rejects.toBe(aborted);
      expect(request.mock.calls[0][1].signal.aborted).toBe(true);
   });

   it('reads one Ghostyle by id and refuses invalid ids without a request', async () => {
      const request = vi.fn().mockResolvedValue(respond({ id: 'aaa', url: '/g/aaa.json' }));
      const api = createGhostyleApi({ origin: ORIGINS[0], origins: ORIGINS, request });
      expect(await api.byId('../../etc')).toBeNull();
      expect(request).not.toHaveBeenCalled();
      expect((await api.byId('aaa')).url).toBe('https://ghostmaxxing.vecna.eu/g/aaa.json');
      expect(request.mock.calls[0][0]).toBe('https://ghostmaxxing.vecna.eu/api/ghostyles/aaa');
   });
});

describe('fetchRemoteGhostyle', () => {
   const ghostyle = { format: GHOSTYLE_FORMAT, id: 'aaa', mesh: GHOSTYLE_MESH, generator: { tool: 'test' }, shapes: [{ points: [2, 8, 10], fill: 'red' }] };
   const text = JSON.stringify(ghostyle);
   const entry = { id: 'aaa', url: 'https://ghostmaxxing.vecna.eu/g/aaa.json' };

   it('returns the checked Ghostyle when origin, size, format and id are right', async () => {
      const request = vi.fn().mockResolvedValue(respond(text));
      expect(await fetchRemoteGhostyle(entry, { request, origins: ORIGINS })).toEqual({ ghostyle, text });
      expect(request.mock.calls[0][1]).toMatchObject({ credentials: 'omit', redirect: 'error' });
   });

   it('refuses a large file, an HTTP error, a foreign origin, another id and code', async () => {
      const request = vi.fn().mockResolvedValue(respond(text));
      await expect(fetchRemoteGhostyle(entry, { request, origins: ORIGINS, maxBytes: 5 })).rejects.toThrow();
      await expect(fetchRemoteGhostyle(entry, { request: async () => respond('', { status: 404 }), origins: ORIGINS }))
         .rejects.toThrow();
      const foreign = vi.fn();
      await expect(fetchRemoteGhostyle({ id: 'eee', url: 'https://evil.example/e.json' }, { request: foreign, origins: ORIGINS }))
         .rejects.toThrow();
      expect(foreign).not.toHaveBeenCalled();
      await expect(fetchRemoteGhostyle({ ...entry, id: 'bbb' }, { request, origins: ORIGINS })).rejects.toThrow();
      const code = vi.fn().mockResolvedValue(respond('export function paintUV(ctx) { fetch("https://evil.example"); }'));
      await expect(fetchRemoteGhostyle(entry, { request: code, origins: ORIGINS })).rejects.toThrow();
      const invalid = vi.fn().mockResolvedValue(respond(JSON.stringify({ ...ghostyle, shapes: [{ points: [1], fill: 'url(x)' }] })));
      await expect(fetchRemoteGhostyle(entry, { request: invalid, origins: ORIGINS })).rejects.toThrow();
   });
});
