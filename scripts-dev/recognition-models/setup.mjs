#!/usr/bin/env node
/**
 * Download the model files of the ONNX engines to
 * `scripts-dev/recognition-models/assets/`.
 *
 * Usage:
 *   node scripts-dev/recognition-models/setup.mjs yunet-sface
 *   node scripts-dev/recognition-models/setup.mjs scrfd-arcface
 *
 * Without the name of an engine it prints the list with the licences and
 * downloads nothing. The files of InsightFace are for non-commercial research
 * only. Do not commit the files, and do not put them on the site. The Docker
 * image has YuNet and SFace: never put the files of InsightFace in it.
 */

import { ENGINES, ENGINE_IDS, getEngine } from './engines.mjs';
import { installModels, readLock } from './models.mjs';

const ids = process.argv.slice(2);
const engines = ENGINE_IDS.filter((id) => ENGINES[id].models.length);

try {
   if (!ids.length || ids.includes('--help') || ids.includes('-h')) {
      const lock = readLock();
      console.log('Usage: node scripts-dev/recognition-models/setup.mjs <engine> [<engine>]\n\nEngines:');
      for (const id of engines) {
         console.log(`  ${id}: ${ENGINES[id].name}`);
         for (const file of ENGINES[id].models) console.log(`    ${file}, ${(lock[file].bytes / 1e6).toFixed(1)} MB. Licence: ${lock[file].license}`);
      }
   } else {
      for (const id of ids) if (!getEngine(id).models.length) throw new Error(`${id} has no file to download. Engines: ${engines.join(', ')}`);
      for (const id of ids) await installModels(id, { log: (line) => console.log(line) });
   }
} catch (error) {
   console.error(`recognition-models: ${error.message}`);
   process.exitCode = 1;
}
