import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, run } from '../../lab-js/local-db.js';

vi.mock('../../lab-js/local-db.js', () => ({ openDb: vi.fn(), run: vi.fn() }));

let records;
let store;

beforeEach(() => {
   vi.resetModules();
   vi.resetAllMocks();
   records = new Map();
   store = {
      put: vi.fn(record => records.set(record.id, record)),
      get: vi.fn(id => records.get(id)),
      getAll: vi.fn(() => [...records.values()]),
      getAllKeys: vi.fn(() => [...records.keys()]),
      delete: vi.fn(id => records.delete(id)),
   };
   openDb.mockResolvedValue({ name: 'database' });
   run.mockImplementation(async (_db, _table, _mode, work) => work(store));
   vi.stubGlobal('createImageBitmap', vi.fn(async blob => ({ blob })));
});

afterEach(() => vi.unstubAllGlobals());

describe('saved face start images', () => {
   it('stores PNG images, counts them and decodes them on load', async () => {
      const { saveFaceImages, loadFaceImages, countFaceImages } = await import('../../lab-js/face-images.js');
      const blobs = [new Blob(['one']), new Blob(['two'])];
      const canvases = blobs.map(blob => ({ toBlob: vi.fn(callback => callback(blob)) }));

      await saveFaceImages(3, canvases);
      expect(canvases.map(canvas => canvas.toBlob.mock.calls[0][1])).toEqual(['image/png', 'image/png']);
      expect(await countFaceImages()).toEqual(new Map([[3, 2]]));
      expect(await loadFaceImages(3)).toEqual(blobs.map(blob => ({ blob })));
      expect(await loadFaceImages(4)).toEqual([]);
      expect(openDb).toHaveBeenCalledOnce();
   });

   it('leaves stored images unchanged if a canvas cannot be encoded', async () => {
      const { saveFaceImages } = await import('../../lab-js/face-images.js');
      const previous = { id: 3, images: [new Blob(['previous'])] };
      records.set(3, previous);

      await expect(saveFaceImages(3, [{ toBlob: callback => callback(null) }])).rejects.toThrow();
      expect(records.get(3)).toBe(previous);
      expect(openDb).not.toHaveBeenCalled();
   });

   it('retries opening the database after an error', async () => {
      const { countFaceImages } = await import('../../lab-js/face-images.js');
      const failure = new Error('test failure');
      openDb.mockRejectedValueOnce(failure);

      await expect(countFaceImages()).rejects.toBe(failure);
      expect(await countFaceImages()).toEqual(new Map());
      expect(openDb).toHaveBeenCalledTimes(2);
   });

   it('reads the archive after listing images and removes only orphaned images', async () => {
      const { pruneFaceImages } = await import('../../lab-js/face-images.js');
      for (const id of [1, 2, 3]) records.set(id, { id, images: [] });
      const saved = vi.fn(() => {
         expect(store.getAllKeys).toHaveBeenCalledOnce();
         return [1, 3];
      });

      await pruneFaceImages(saved);
      expect(saved).toHaveBeenCalledOnce();
      expect([...records.keys()]).toEqual([1, 3]);
      expect(store.delete).toHaveBeenCalledExactlyOnceWith(2);
   });
});
