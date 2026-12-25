/**
 * @file The recognition models of the local fuzzer web service: which ones can
 * run now, and the download of the files of the others.
 * @description
 * face-api is in the repository. The other models are ONNX files that
 * `scripts-dev/recognition-models/models.mjs` checks (SHA-256) and downloads.
 * The Docker image has the files of YuNet and SFace. The files of InsightFace
 * are for non-commercial research only: nobody distributes them here, the
 * person downloads them from the page after reading the licence.
 *
 * The engine list, the file functions and the check of the runtime are
 * arguments, thus the unit tests (tests/unit/localfuzzer-models.test.js) need
 * no network.
 */

/**
 * @param {object} deps
 * @param {Record<string, object>} deps.engines ENGINES of recognition-models/engines.mjs.
 * @param {{checkModels: Function, installModels: Function, findModel: Function, readLock: Function}} deps.files recognition-models/models.mjs.
 * @param {() => boolean} deps.hasRuntime True when onnxruntime-web is installed.
 * @param {(line: string) => void} [deps.log]
 */
function createModelFiles({ engines, files, hasRuntime, log = () => {} }) {
   const lock = files.readLock();
   const states = new Map(Object.keys(engines).map((id) => [id, { state: 'unknown', error: null, received: 0, expected: 0 }]));
   const present = (id) => engines[id].models.every((file) => files.findModel(file));

   /** Read the files again. The SHA-256 of 40 MB takes time: the result stays until the files change state. */
   function check(id) {
      const own = states.get(id);
      if (own.state === 'downloading') return;
      if (engines[id].models.length && !hasRuntime()) { Object.assign(own, { state: 'missing', error: 'onnxruntime-web is not installed: run npm ci' }); return; }
      if (!present(id)) { if (own.state !== 'failed') Object.assign(own, { state: 'missing', error: null }); return; }
      if (own.state === 'ready') return;
      try { files.checkModels(id); Object.assign(own, { state: 'ready', error: null }); }
      catch (error) { Object.assign(own, { state: 'failed', error: error.message }); }
   }

   function describe(id) {
      const { label, detail, name, matchThreshold, matchThresholdFrom, models } = engines[id];
      const { state, error, received, expected } = states.get(id);
      const missing = state === 'ready' ? [] : models.filter((file) => !files.findModel(file));
      const entries = models.map((file) => lock[file]);
      return {
         id, label, detail, name, threshold: matchThreshold, thresholdFrom: matchThresholdFrom, state, error, received, expected,
         licences: [...new Set(entries.map((entry) => entry.license))],
         bytes: missing.reduce((sum, file) => sum + lock[file].bytes, 0),
         hosts: [...new Set(entries.flatMap((entry) => entry.sources.map((source) => new URL(source.url).host)))],
      };
   }

   return {
      list() { return [...states.keys()].map((id) => { check(id); return describe(id); }); },
      isReady(id) { if (!states.has(id)) return false; check(id); return states.get(id).state === 'ready'; },
      has: (id) => states.has(id),
      /** Start the download of the files of a model. It resolves to the state after the download and does not throw. */
      async install(id) {
         const own = states.get(id);
         if (own.state === 'downloading') return describe(id);
         // A source can be an archive that is larger than its files: the size that the source gives is the one to expect.
         const parts = new Map(engines[id].models.filter((file) => !files.findModel(file)).map((file) => [file, { received: 0, total: lock[file].bytes }]));
         const sum = (key) => [...parts.values()].reduce((total, part) => total + part[key], 0);
         Object.assign(own, { state: 'downloading', error: null, received: 0, expected: sum('total') });
         try {
            await files.installModels(id, {
               log: (line) => log(`${id}: ${line}`),
               onBytes: ({ file, received, total }) => {
                  parts.set(file, { received, total: Math.max(received, total ?? lock[file].bytes) });
                  Object.assign(own, { received: sum('received'), expected: sum('total') });
               },
            });
            own.state = 'unknown';
            check(id);
         } catch (error) {
            log(`${id}: ${error.message}`);
            Object.assign(own, { state: 'failed', error: error.message });
         }
         return describe(id);
      },
   };
}

module.exports = { createModelFiles };
