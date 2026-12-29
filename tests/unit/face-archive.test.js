import { describe, expect, it, vi } from 'vitest';
import {
   createFaceArchive, FACE_ARCHIVE_KEY, FACE_DESCRIPTOR_MODEL, isKept, onFaceArchiveChange,
} from '../../lab-js/face-archive.js';

const descriptor = new Float32Array(128).fill(0.25);
const savedAt = '2026-11-01T12:00:00Z';

describe('shared face archive', () => {
   it('allocates stable IDs for cooperating tabs and keeps a failed write out of the archive', async () => {
      let persisted = null;
      const storage = {
         getItem: () => persisted,
         setItem: vi.fn((key, value) => { persisted = value; }),
      };
      let queue = Promise.resolve();
      const locks = { request: vi.fn((key, commit) => {
         const operation = queue.then(commit);
         queue = operation.catch(() => {});
         return operation;
      }) };
      const firstTab = createFaceArchive({ storage, locks });
      const secondTab = createFaceArchive({ storage, locks });
      const added = await Promise.all([
         firstTab.save({ descriptor, savedAt }),
         secondTab.save({ descriptor, savedAt }),
      ]);

      expect(added.map(face => face.id)).toEqual([0, 1]);
      expect(locks.request).toHaveBeenCalledWith(FACE_ARCHIVE_KEY, expect.any(Function));
      expect(firstTab.read().faces).toHaveLength(2);

      const failure = new Error('quota');
      storage.setItem.mockImplementationOnce(() => { throw failure; });
      await expect(secondTab.save({ descriptor, savedAt })).rejects.toBe(failure);
      expect(firstTab.read().nextId).toBe(2);
      await firstTab.remove(0);
      expect(await secondTab.save({ descriptor, savedAt })).toMatchObject({ id: 2 });
      expect(firstTab.read().faces.map(face => face.id)).toEqual([1, 2]);
   });

   it('rejects incompatible or invalid persisted face descriptors', () => {
      const storage = { getItem: vi.fn() };
      const archive = createFaceArchive({ storage });
      const faces = [{ id: 5, descriptor: Array.from(descriptor) }, { id: 6, descriptor: [0] }];
      storage.getItem.mockReturnValueOnce(JSON.stringify({ model: 'another-model', faces }));
      expect(archive.read().faces).toEqual([]);
      storage.getItem.mockReturnValueOnce(JSON.stringify({ model: FACE_DESCRIPTOR_MODEL, faces }));
      expect(archive.read()).toMatchObject({ nextId: 6, faces: [faces[0]] });
   });

   /** An archive with its own storage and a clock that the test moves. */
   function testArchive(record = null) {
      const time = { now: Date.parse(savedAt) };
      let persisted = record && JSON.stringify({ model: FACE_DESCRIPTOR_MODEL, ...record });
      const storage = { getItem: () => persisted, setItem: (key, value) => { persisted = value; } };
      const archive = createFaceArchive({ storage, locks: null, now: () => time.now });
      return { archive, time, stored: () => JSON.parse(persisted) };
   }
   const HOUR = 3600000;

   it('puts a new face in use, and follows the choice of the person', async () => {
      const { archive } = testArchive();
      expect(archive.active()).toBeNull();
      await archive.save({ descriptor, savedAt });
      const second = await archive.save({ descriptor, savedAt, source: { tool: 'makeup-lab' } });
      expect(archive.active()).toMatchObject({ id: second.id, source: { tool: 'makeup-lab' } });
      await archive.use(0);
      expect(archive.active().id).toBe(0);
      await archive.use(99);
      expect(archive.active().id).toBe(0);
      await archive.remove(1);
      expect(archive.active().id).toBe(0);
      await archive.remove(0);
      expect(archive.read()).toMatchObject({ activeId: null, faces: [], nextId: 2 });
   });

   it('reads the archive of an older version: the face of the Inspector is in use, and no face has a time limit', async () => {
      const old = { id: 4, descriptor: Array.from(descriptor), realtime: { format: 1 } };
      const { archive, time, stored } = testArchive({ nextId: 5, activeRealtimeId: 4, faces: [old] });
      expect(archive.active()).toEqual(old);
      expect(isKept(archive.active())).toBe(true);
      time.now += 1000 * HOUR;
      expect(await archive.purge()).toBe(false);
      await archive.use(null);
      expect(stored()).toMatchObject({ activeId: null, faces: [old] });
      expect(archive.active()).toBeNull();
   });

   it('deletes a face after its time, but not a face that the person keeps', async () => {
      const { archive, time, stored } = testArchive();
      await archive.save({ descriptor, savedAt });
      await archive.save({ descriptor, savedAt });
      await archive.keep(0, true);
      time.now += 24 * HOUR - 1;
      expect(archive.read().faces).toHaveLength(2);
      time.now += 1;
      expect(archive.read()).toMatchObject({ activeId: null, faces: [{ id: 0 }] });
      expect(stored().faces).toHaveLength(2);
      expect(await archive.purge()).toBe(true);
      expect(stored().faces.map(face => face.id)).toEqual([0]);
      expect(await archive.purge()).toBe(false);

      // The time starts again when the person does not keep the face any more.
      await archive.keep(0, false);
      expect(archive.active()).toBeNull();
      expect(archive.read().faces[0].expiresAt).toBe(time.now + 24 * HOUR);
   });

   it('applies a new time limit from now, so that no face is deleted at once', async () => {
      const { archive, time } = testArchive();
      await archive.save({ descriptor, savedAt });
      await archive.save({ descriptor, savedAt });
      await archive.keep(0, true);
      time.now += 5 * HOUR;
      await archive.setHours(1);
      expect(archive.read().faces.map(face => face.expiresAt)).toEqual([null, time.now + HOUR]);
      expect(archive.expiresAt()).toBe(time.now + HOUR);
      await archive.setHours(null);
      time.now += 1000 * HOUR;
      expect(archive.read()).toMatchObject({ hours: null, faces: [{ id: 0 }, { id: 1, expiresAt: null }] });
      expect(archive.expiresAt()).toBeNull();
   });

   it('gives a name to a face and does not change its number', async () => {
      const { archive } = testArchive();
      await archive.save({ descriptor, savedAt });
      await archive.rename(0, '  window light  ');
      expect(archive.active()).toMatchObject({ id: 0, name: 'window light' });
      await archive.rename(0, 'x'.repeat(60));
      expect(archive.active().name).toHaveLength(40);
      await archive.rename(0, ' ');
      expect(archive.active()).not.toHaveProperty('name');
      await archive.rename(7, 'nobody');
      expect(archive.read().faces).toHaveLength(1);
   });

   it('deletes all the faces and does not use their numbers again', async () => {
      const { archive } = testArchive();
      await archive.save({ descriptor, savedAt });
      await archive.save({ descriptor, savedAt });
      await archive.clear();
      expect(archive.read()).toMatchObject({ faces: [], activeId: null });
      expect(await archive.save({ descriptor, savedAt })).toMatchObject({ id: 2 });
   });

   it('tells this window about its own changes and about those of another window', async () => {
      const { archive } = testArchive();
      const listener = vi.fn();
      const stop = onFaceArchiveChange(listener);
      await archive.save({ descriptor, savedAt });
      expect(listener).toHaveBeenCalledTimes(1);
      window.dispatchEvent(new StorageEvent('storage', { key: FACE_ARCHIVE_KEY }));
      window.dispatchEvent(new StorageEvent('storage', { key: 'ghostmaxxing-locale' }));
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
      expect(listener).toHaveBeenCalledTimes(3);
      stop();
      await archive.remove(0);
      expect(listener).toHaveBeenCalledTimes(3);
   });
});
