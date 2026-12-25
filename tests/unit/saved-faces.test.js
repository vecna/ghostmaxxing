import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale, t } from '../../lab-js/i18n.js';
import { faceFile } from '../../lab-js/saved-faces/face-file.js';
import { showFaces } from '../../lab-js/saved-faces/link.js';
import { createDoubleClick, createPendingDelete } from '../../lab-js/saved-faces/pending-delete.js';
import { hoursLeft, startStorageText, storageText, toolName } from '../../lab-js/saved-faces/text.js';

const HOUR = 3600000;

beforeEach(() => { setLocale('en'); });

describe('the deletion of a face', () => {
   beforeEach(() => vi.useFakeTimers());
   afterEach(() => vi.useRealTimers());

   function pendingDelete() {
      const actions = { changed: vi.fn(), cancelled: vi.fn(), remove: vi.fn() };
      return { actions, pending: createPendingDelete(actions) };
   }

   it('happens after one second', () => {
      const { actions, pending } = pendingDelete();
      pending.start(3);
      expect(pending.id).toBe(3);
      expect(actions.changed).toHaveBeenCalledWith(3);
      vi.advanceTimersByTime(999);
      expect(actions.remove).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(actions.remove).toHaveBeenCalledExactlyOnceWith(3);
      expect(pending.id).toBeNull();
      expect(pending.cancel()).toBe(false);
   });

   it('does not happen when the person cancels it', () => {
      const { actions, pending } = pendingDelete();
      pending.start(3);
      vi.advanceTimersByTime(900);
      expect(pending.cancel()).toBe(true);
      vi.advanceTimersByTime(5000);
      expect(actions.remove).not.toHaveBeenCalled();
      expect(actions.cancelled).toHaveBeenCalledExactlyOnceWith(3);
   });

   it('waits for one face at a time', () => {
      const { actions, pending } = pendingDelete();
      pending.start(3);
      pending.start(4);
      vi.advanceTimersByTime(1000);
      expect(actions.remove).toHaveBeenCalledExactlyOnceWith(3);
   });

   it('starts only with a quick double click on the face that is already in use', () => {
      const isSecond = createDoubleClick();
      expect(isSecond(3, true, 0)).toBe(false);
      expect(isSecond(3, true, 300)).toBe(true);
      // Two slow clicks.
      expect(isSecond(3, true, 1000)).toBe(false);
      expect(isSecond(3, true, 1500)).toBe(false);
      // A double click on another face only puts it in use.
      expect(isSecond(4, false, 2000)).toBe(false);
      expect(isSecond(4, true, 2200)).toBe(false);
      // Two faces.
      expect(isSecond(3, true, 3000)).toBe(false);
      expect(isSecond(4, true, 3100)).toBe(false);
   });
});

describe('the words about the saved faces', () => {
   const face = { id: 3, kept: false, expiresAt: 23.2 * HOUR, source: { tool: 'ghostyle-showroom' } };

   it('says when the data is deleted', () => {
      expect(storageText(24)).toContain(t('faces_hours', { hours: 24 }));
      expect(storageText(1)).toContain(t('faces_hour', { hours: 1 }));
      expect(storageText(null)).toBe(t('faces_storage_kept'));
   });

   it('counts the time that a face has left', () => {
      expect(hoursLeft(face, 0)).toBe(24);
      expect(hoursLeft(face, 23.1 * HOUR)).toBe(1);
      expect(hoursLeft({ ...face, kept: true, expiresAt: null }, 0)).toBeNull();
      expect(hoursLeft({ id: 1 }, 0)).toBeNull();
   });

   it('gives the time of the face in use, or of a new face', () => {
      const kept = { id: 1, kept: true, expiresAt: null };
      expect(startStorageText({ faces: [kept], activeId: 1, hours: 24 })).toBe(t('faces_storage_kept'));
      expect(startStorageText({ faces: [kept], activeId: null, hours: 8 })).toBe(storageText(8));
   });

   it('names the tool of the source', () => {
      expect(toolName(face)).toBe('Ghostyle Showroom');
      expect(toolName({ id: 1 })).toBe('');
   });
});

describe('the link in the bar', () => {
   const faces = [1, 2, 3].map(id => ({ id, kept: true }));

   function link(kind, state) {
      const element = document.createElement('a');
      element.dataset.faces = kind;
      showFaces(element, { hours: 24, ...state });
      return element;
   }
   const text = (kind, state) => link(kind, state).textContent;

   it('shows the face in use and the number of faces in a tool that compares with one face', () => {
      expect(text('one', { faces, activeId: 2 })).toMatch(/#2\D+3$/);
      expect(text('one', { faces, activeId: null })).toMatch(/—\D+3$/);
      expect(text('one', { faces: [], activeId: null })).toMatch(/^0\b/);
   });

   it('shows only the number of faces in the other tools', () => {
      expect(text('all', { faces, activeId: 2 })).toMatch(/^3\b/);
      expect(text('all', { faces: faces.slice(0, 1), activeId: null })).toMatch(/^1\b/);
   });

   it('shows the picture of the face in use, and an icon when there is none', () => {
      const pictures = faces.map(face => ({ ...face, thumbnail: 'data:image/jpeg;base64,A' + face.id }));
      expect(link('one', { faces: pictures, activeId: 2 }).querySelector('img').src).toContain('A2');
      expect(link('one', { faces, activeId: 2 }).querySelector('img')).toBeNull();
      expect(link('all', { faces: pictures, activeId: 2 }).querySelector('img')).toBeNull();
      for (const kind of ['one', 'all', 'none']) expect(link(kind, { faces, activeId: null }).querySelector('svg')).not.toBeNull();
   });

   it('says when a tool does not use the saved faces', () => {
      expect(link('none', { faces, activeId: 2 }).title).toContain(t('faces_link_none'));
      expect(link('one', { faces, activeId: 2 }).title).not.toContain(t('faces_link_none'));
   });
});

describe('the file of a face', () => {
   it('has the descriptor and its source, and no image', () => {
      const file = faceFile({
         id: 3, descriptor: [1, 2], savedAt: '2026-12-24T10:00:00Z', thumbnail: 'data:image/jpeg;base64,AA',
         source: { tool: 'makeup-lab' }, realtime: { guide: {} }, kept: true, expiresAt: null,
      });
      expect(file).toEqual({
         format: 'ghostmaxxing-face/1', id: 3, name: null, savedAt: '2026-12-24T10:00:00Z',
         source: { tool: 'makeup-lab' }, model: 'face-api-128d-v1', matchThreshold: 0.6, descriptor: [1, 2],
      });
   });
});
