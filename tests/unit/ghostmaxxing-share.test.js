import { describe, expect, it, vi } from 'vitest';
import { copyText, readShareLink, shareUrl } from '../../lab-js/ghostmaxxing/share.js';

const PAGE = { origin: 'https://ghostmaxxing.vecna.eu', pathname: '/ghostyle-showroom.html', search: '' };

describe('share link', () => {
   it('builds a link with the Ghostyle', () => {
      expect(shareUrl('fuzz-six-thin-lines-1058', PAGE)).toBe('https://ghostmaxxing.vecna.eu/ghostyle-showroom.html?ghostyle=fuzz-six-thin-lines-1058');
   });

   it('reads a link back and ignores anything that is not an id', () => {
      expect(readShareLink({ search: '?ghostyle=fuzz-six-thin-lines-1058&colour=00e5ff' })).toEqual({ id: 'fuzz-six-thin-lines-1058' });
      expect(readShareLink({ search: '?ghostyle=<script>' })).toEqual({ id: null });
      expect(readShareLink({ search: '?ghostyle=ab' })).toEqual({ id: null });
      expect(readShareLink({ search: '' })).toEqual({ id: null });
   });
});

describe('copyText', () => {
   /** Document double for the selection-command fallback. */
   function fallbackDocument(result) {
      const field = { setAttribute: vi.fn(), select: vi.fn(), remove: vi.fn(), style: {} };
      return {
         field,
         createElement: vi.fn(() => field),
         body: { append: vi.fn() },
         execCommand: vi.fn(() => {
            if (result instanceof Error) throw result;
            return result;
         }),
      };
   }

   it('uses the Clipboard API when it works', async () => {
      const writeText = vi.fn().mockResolvedValue();
      expect(await copyText('hello', { browser: { clipboard: { writeText } }, doc: fallbackDocument(true) })).toBe('copied');
      expect(writeText).toHaveBeenCalledWith('hello');
   });

   it('falls back to the selection command when the Clipboard API is missing or refused', async () => {
      const missing = fallbackDocument(true);
      expect(await copyText('hello', { browser: {}, doc: missing })).toBe('copied');
      expect(missing.field.value).toBe('hello');
      expect(missing.field.remove).toHaveBeenCalled();

      const refused = fallbackDocument(true);
      const writeText = vi.fn().mockRejectedValue(new Error('denied'));
      expect(await copyText('hello', { browser: { clipboard: { writeText } }, doc: refused })).toBe('copied');
      expect(refused.execCommand).toHaveBeenCalledWith('copy');
   });

   it('asks for manual copying when both ways fail', async () => {
      expect(await copyText('hello', { browser: {}, doc: fallbackDocument(false) })).toBe('manual');
      expect(await copyText('hello', { browser: {}, doc: fallbackDocument(new Error('no')) })).toBe('manual');
   });
});
