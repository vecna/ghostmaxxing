import { describe, expect, it } from 'vitest';
import modelFiles from '../../scripts-dev/localfuzzer/model-files.cjs';
import { ENGINES } from '../../scripts-dev/recognition-models/engines.mjs';
import { readLock } from '../../scripts-dev/recognition-models/models.mjs';

// The files on the disk are a set of names here: no download and no SHA-256.
function service({ onDisk = [], install = async () => {}, check = () => {}, runtime = true } = {}) {
   const disk = new Set(onDisk);
   const files = {
      readLock,
      findModel: (file) => (disk.has(file) ? file : null),
      checkModels: check,
      installModels: (id, options) => install(disk, options, id),
   };
   const models = modelFiles.createModelFiles({ engines: ENGINES, files, hasRuntime: () => runtime });
   return { models, disk, one: (id) => models.list().find((model) => model.id === id) };
}

describe('localfuzzer: the models of the page', () => {
   it('is ready for face-api, and for the models that have their files', () => {
      const { models, one } = service({ onDisk: ['yunet.onnx', 'sface.onnx', 'scrfd.onnx'] });
      expect(models.list().map(({ id, state }) => [id, state])).toEqual([['face-api', 'ready'], ['yunet-sface', 'ready'], ['scrfd-arcface', 'missing']]);
      // Only the file that is not there is to download. The licence is on the page before the download.
      expect(one('scrfd-arcface').bytes).toBe(readLock()['arcface.onnx'].bytes);
      expect(one('scrfd-arcface').licences.join()).toMatch(/non-commercial/);
      expect(models.isReady('scrfd-arcface')).toBe(false);
      expect(models.isReady('pico')).toBe(false);
   });

   it('downloads the files of one model, and shows how much is there', async () => {
      const seen = [];
      const { models, one } = service({ install: async (disk, { onBytes }) => {
         // The first file comes from an archive that is larger than the file.
         onBytes({ file: 'scrfd.onnx', received: 50e6, total: 100e6 });
         seen.push(one('scrfd-arcface'));
         disk.add('scrfd.onnx').add('arcface.onnx');
      } });
      const after = await models.install('scrfd-arcface');
      expect(seen[0]).toMatchObject({ state: 'downloading', received: 50e6, expected: 100e6 + readLock()['arcface.onnx'].bytes });
      expect(after).toMatchObject({ state: 'ready', bytes: 0, error: null });
      expect(one('yunet-sface').state).toBe('missing');
   });

   it('starts one download at a time for a model', async () => {
      let count = 0;
      const { models } = service({ install: async () => { count += 1; } });
      await Promise.all([models.install('scrfd-arcface'), models.install('scrfd-arcface')]);
      expect(count).toBe(1);
   });

   it('keeps the reason of a download that did not work, and can try again', async () => {
      let broken = true;
      const { models, one } = service({ install: async (disk) => { if (broken) throw new Error('no network'); disk.add('scrfd.onnx').add('arcface.onnx'); } });
      await models.install('scrfd-arcface');
      expect(one('scrfd-arcface')).toMatchObject({ state: 'failed', error: 'no network' });
      broken = false;
      expect(await models.install('scrfd-arcface')).toMatchObject({ state: 'ready', error: null });
   });

   it('does not use a file with another SHA-256, or a model without the runtime', () => {
      const wrong = service({ onDisk: ['yunet.onnx', 'sface.onnx'], check: (id) => { if (id === 'yunet-sface') throw new Error('not the file of the lock'); } });
      expect(wrong.one('yunet-sface')).toMatchObject({ state: 'failed', error: 'not the file of the lock' });
      const without = service({ onDisk: ['yunet.onnx', 'sface.onnx'], runtime: false });
      expect(without.one('yunet-sface').state).toBe('missing');
      expect(without.one('yunet-sface').error).toMatch(/onnxruntime-web/);
      expect(without.one('face-api').state).toBe('ready');
   });
});
