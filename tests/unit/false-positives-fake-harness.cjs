/**
 * `scripts-dev/false-positives.cjs` with a harness that has no browser and no
 * model, for `false-positives-real-persons.test.js`. The test starts this file
 * as a program with the arguments of the script, thus it can stop it and look
 * at the disk. FAKE_HARNESS is a JSON object:
 *
 *   failAt    the image number where the browser gives an error, with the last
 *             descriptor in the text of the error and in the browser log
 *   hangAt    the image number where the program says "waiting" and waits for a signal
 *   deleteAt  the image number where the last person deletes the face set, as
 *             `purgeFromExports` of the backend does it
 */

const fs = require('node:fs');
const path = require('node:path');

/** Numbers from 0 to 1 that are always the same for one text. */
function numbersFrom(text) {
   let state = [...text].reduce((sum, letter) => Math.imul(sum ^ letter.charCodeAt(0), 16777619), 2166136261);
   return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
   };
}

/** An invented descriptor with the form of face-api: 128 numbers with six decimals. */
function fakeDescriptor(file, paint = '') {
   const person = numbersFrom(path.posix.dirname(file));
   const picture = numbersFrom(file + paint);
   return Array.from({ length: 128 }, () => Number(((person() - 0.5) * 0.25 + (picture() - 0.5) * 0.05).toFixed(6)));
}

function fakeHarness(folder, { failAt, hangAt, deleteAt }) {
   let count = 0;
   return async (baseUrl, { ghostyles }) => ({
      info: { backend: 'none', detector: {} },
      close: async () => {},
      call: async (name, { url }) => {
         const file = url.replace('/__faces/', '');
         const row = (paint) => ({ detection: 'ok', score: 0.9, descriptor: fakeDescriptor(file, paint) });
         count += 1;
         if (count === failAt) throw new Error(`page.evaluate: Error: bad tensor [${fakeDescriptor(file)}]\n  browser log: ${JSON.stringify({ ...fakeDescriptor(file) })}`);
         if (count === hangAt) { process.stdout.write('waiting\n'); await new Promise(() => { setInterval(() => {}, 1000); }); }
         if (count === deleteAt) {
            const target = path.join(folder, 'dataset.json');
            const dataset = JSON.parse(fs.readFileSync(target, 'utf8'));
            const gone = dataset.identities.pop();
            fs.rmSync(path.join(folder, 'faces', gone.id), { recursive: true });
            fs.writeFileSync(target, JSON.stringify(dataset));
         }
         return { width: 512, height: 512, pose: { yaw: 0, pitch: 0, roll: 0 }, clean: row(''), ghostyles: Object.fromEntries(ghostyles.map(({ id }) => [id, row(id)])) };
      },
   });
}

if (require.main === module) {
   const argv = process.argv.slice(2);
   const { run } = require('../../scripts-dev/false-positives.cjs');
   run(argv, {
      open: fakeHarness(argv[argv.indexOf('--dataset') + 1], JSON.parse(process.env.FAKE_HARNESS || '{}')),
      checkModels: (id) => [{ file: `${id}.onnx`, sha256: 'none' }],
   });
}

module.exports = { fakeDescriptor };
