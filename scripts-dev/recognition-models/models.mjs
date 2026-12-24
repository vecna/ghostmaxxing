/**
 * @module recognition-models/models
 * @description
 * The model files of the ONNX engines on the disk, for Node.js. The files are
 * in `assets/`, which Git and Docker ignore. `models.lock.json` has the
 * SHA-256, the licence and the sources of each file. A file with another
 * SHA-256 is refused: the results of two different models are not comparable.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { getEngine } from './engines.mjs';

const FOLDER = path.dirname(fileURLToPath(import.meta.url));
export const ASSETS = path.join(FOLDER, 'assets');

export const readLock = () => JSON.parse(fs.readFileSync(path.join(FOLDER, 'models.lock.json'), 'utf8'));
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * Check the files of an engine before a measurement.
 *
 * @param {string} id
 * @param {{assets?: string, lock?: object}} [options]
 * @returns {{file: string, sha256: string}[]} The models, to write in the measurement.
 */
export function checkModels(id, { assets = ASSETS, lock = readLock() } = {}) {
   return getEngine(id).models.map((file) => {
      const target = path.join(assets, file);
      if (!fs.existsSync(target)) throw new Error(`the model file ${file} is not there. Run: node scripts-dev/recognition-models/setup.mjs ${id}`);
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
 * Download the files of an engine that are not in `assets/`. Each source is
 * tried in order. A file is written only if its SHA-256 is the one of the lock.
 *
 * @param {string} id
 * @param {{assets?: string, lock?: object, download?: (url: string) => Promise<Buffer>, log?: (line: string) => void}} [options]
 */
export async function installModels(id, { assets = ASSETS, lock = readLock(), download = downloadFile, log = () => {} } = {}) {
   fs.mkdirSync(assets, { recursive: true });
   const archives = new Map();
   for (const file of getEngine(id).models) {
      const entry = lock[file];
      const target = path.join(assets, file);
      if (fs.existsSync(target) && sha256(fs.readFileSync(target)) === entry.sha256) { log(`${file}: already there. Licence: ${entry.license}`); continue; }
      const problems = [];
      let bytes = null;
      for (const source of entry.sources) {
         try {
            if (!archives.has(source.url)) {
               log(`${file}: download from ${new URL(source.url).host}`);
               const content = await download(source.url);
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

async function downloadFile(url) {
   const response = await fetch(url, { signal: AbortSignal.timeout(600000) });
   if (!response.ok) throw new Error(`HTTP ${response.status}`);
   return Buffer.from(await response.arrayBuffer());
}
