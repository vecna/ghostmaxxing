/**
 * @module recognition-models/models
 * @description
 * The model files of the ONNX engines on the disk, for Node.js. The files are
 * in `assets/`, which Git ignores. `RECOGNITION_MODELS_DIR` is a second folder
 * for the files that a person downloads: the Docker image has the files of
 * `yunet-sface` in `assets/`, and this folder is in its data volume.
 * `models.lock.json` has the SHA-256, the licence and the sources of each
 * file. A file with another SHA-256 is refused: the results of two different
 * models are not comparable.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { getEngine } from './engines.mjs';

const FOLDER = path.dirname(fileURLToPath(import.meta.url));
export const ASSETS = path.join(FOLDER, 'assets');

/** The folder where a download goes. */
export const downloadFolder = () => (process.env.RECOGNITION_MODELS_DIR ? path.resolve(process.env.RECOGNITION_MODELS_DIR) : ASSETS);
/** The folders where a model file can be, in the order of the search. */
export const modelFolders = () => [...new Set([ASSETS, downloadFolder()])];
/** The path of a model file, or null when no folder has it. */
export const findModel = (file, folders = modelFolders()) => folders.map((folder) => path.join(folder, file)).find((target) => fs.existsSync(target)) ?? null;

export const readLock = () => JSON.parse(fs.readFileSync(path.join(FOLDER, 'models.lock.json'), 'utf8'));
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * Check the files of an engine before a measurement.
 *
 * @param {string} id
 * @param {{folders?: string[], lock?: object}} [options]
 * @returns {{file: string, sha256: string}[]} The models, to write in the measurement.
 */
export function checkModels(id, { folders = modelFolders(), lock = readLock() } = {}) {
   return getEngine(id).models.map((file) => {
      const target = findModel(file, folders);
      if (!target) throw new Error(`the model file ${file} is not there. Run: node scripts-dev/recognition-models/setup.mjs ${id}`);
      const found = sha256(fs.readFileSync(target));
      if (found !== lock[file].sha256) throw new Error(`the model file ${file} is not the one of models.lock.json. Delete it and run: node scripts-dev/recognition-models/setup.mjs ${id}`);
      return { file, sha256: found };
   });
}

/**
 * One file of a zip archive. Only what the release of InsightFace needs: no
 * encryption and no zip64.
 *
 * @param {Buffer} zip
 * @param {string} name File name, in any folder of the archive.
 * @returns {Buffer}
 */
export function unzipEntry(zip, name) {
   let end = zip.length - 22;
   while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
   if (end < 0) throw new Error('the archive is not a zip file');
   let at = zip.readUInt32LE(end + 16);
   for (let left = zip.readUInt16LE(end + 10); left > 0; left -= 1) {
      if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('the list of files of the archive is not valid');
      const nameLength = zip.readUInt16LE(at + 28);
      const entry = zip.toString('utf8', at + 46, at + 46 + nameLength);
      if (entry.split('/').pop() === name) {
         const method = zip.readUInt16LE(at + 10);
         const size = zip.readUInt32LE(at + 20);
         const local = zip.readUInt32LE(at + 42);
         const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
         const data = zip.subarray(start, start + size);
         if (method === 0) return data;
         if (method === 8) return inflateRawSync(data);
         throw new Error(`${name}: compression method ${method} is not supported`);
      }
      at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
   }
   throw new Error(`the archive has no file ${name}`);
}

/**
 * Download the files of an engine that no folder has. Each source is tried in
 * order. A file is written only if its SHA-256 is the one of the lock.
 *
 * @param {string} id
 * @param {object} [options]
 * @param {?string} [options.assets] The folder where the files go: `downloadFolder()` when it is not given.
 * @param {string[]} [options.folders] The folders that can already have a file.
 * @param {object} [options.lock]
 * @param {(url: string, onBytes: (received: number, total: ?number) => void) => Promise<Buffer>} [options.download]
 * @param {(line: string) => void} [options.log]
 * @param {(state: {file: string, received: number, total: ?number}) => void} [options.onBytes]
 */
export async function installModels(id, { assets = null, folders = assets ? [assets] : modelFolders(), lock = readLock(), download = downloadFile, log = () => {}, onBytes = () => {} } = {}) {
   const into = assets ?? downloadFolder();
   fs.mkdirSync(into, { recursive: true });
   const archives = new Map();
   for (const file of getEngine(id).models) {
      const entry = lock[file];
      const target = path.join(into, file);
      const present = findModel(file, folders);
      if (present && sha256(fs.readFileSync(present)) === entry.sha256) { log(`${file}: already there. Licence: ${entry.license}`); continue; }
      const problems = [];
      let bytes = null;
      for (const source of entry.sources) {
         try {
            if (!archives.has(source.url)) {
               log(`${file}: download from ${new URL(source.url).host}`);
               const content = await download(source.url, (received, total) => onBytes({ file, received, total }));
               if (source.entry) archives.set(source.url, content);
               else bytes = content;
            }
            if (source.entry) bytes = unzipEntry(archives.get(source.url), source.entry);
            if (sha256(bytes) === entry.sha256) break;
            problems.push(`${source.url}: the SHA-256 is not the one of models.lock.json`);
         } catch (error) {
            problems.push(`${source.url}: ${error.cause?.message || error.message}`);
         }
         bytes = null;
      }
      if (!bytes) throw new Error(`${file}: no source gave the file.\n  ${problems.join('\n  ')}`);
      fs.writeFileSync(`${target}.partial`, bytes);
      fs.renameSync(`${target}.partial`, target);
      log(`${file}: ${bytes.length} bytes, SHA-256 checked. Licence: ${entry.license}`);
   }
}

async function downloadFile(url, onBytes) {
   const response = await fetch(url, { signal: AbortSignal.timeout(600000) });
   if (!response.ok) throw new Error(`HTTP ${response.status}`);
   const total = Number(response.headers.get('content-length')) || null;
   const chunks = [];
   let received = 0;
   for await (const chunk of response.body) { chunks.push(chunk); received += chunk.length; onBytes(received, total); }
   return Buffer.concat(chunks);
}
