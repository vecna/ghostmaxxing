#!/usr/bin/env node
/**
 * Build steps of the Ghostmaxxing research browser extension (extension/).
 *
 *   node scripts-dev/extension-build.cjs vendor   copy the MediaPipe release files into extension/vendor/
 *   node scripts-dev/extension-build.cjs check    check the manifest, the file list and the code rules
 *   node scripts-dev/extension-build.cjs zip      vendor + check + write build/extension/<name>-<version>.zip
 *
 *   zip --origin http://localhost:3000   a development package that talks to another server
 *   zip --out <file>                     another place for the zip
 *
 * The code of the extension is plain JavaScript: this script does not change
 * a source file, it copies files. The one third-party library, MediaPipe
 * Tasks Vision, is copied from lab-js/vendor/ and each file must have the
 * SHA-256 of the official release (extension/third-party.json). A store
 * reviewer compares the same numbers.
 *
 * The zip is reproducible: sorted names, a fixed date, no extra fields.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..');
const EXT = path.join(ROOT, 'extension');
const PRODUCTION_ORIGIN = 'https://ghostmaxxing.vecna.eu';

/** The files of the package that are in the repository. The rest of extension/ is documentation. */
const OWN_FILES = [
   'manifest.json', 'popup.html', 'popup.css', 'popup.js', 'config.js',
   'lib/frames.js', 'lib/detector.js',
   'icons/icon-16.png', 'icons/icon-32.png', 'icons/icon-48.png', 'icons/icon-96.png', 'icons/icon-128.png', 'icons/mark.svg',
   'THIRD-PARTY.md', 'licenses/Apache-2.0.txt',
];
const OWN_CODE = ['popup.js', 'config.js', 'lib/frames.js', 'lib/detector.js'];

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const readThirdParty = () => JSON.parse(fs.readFileSync(path.join(EXT, 'third-party.json'), 'utf8'));
const vendorFiles = () => readThirdParty().libraries.flatMap((library) => library.files);

/** Copy the release files of the third-party libraries. Refuse a file that is not the release file. */
function vendor() {
   const copied = [];
   for (const file of vendorFiles()) {
      const source = path.join(ROOT, file.from);
      const data = fs.readFileSync(source);
      if (sha256(data) !== file.sha256) throw new Error(`${file.from} is not the official release file: its SHA-256 is different`);
      const target = path.join(EXT, file.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data);
      copied.push(file.path);
   }
   return copied;
}

/** The names of all the files of the package, sorted. */
const packageFiles = () => [...OWN_FILES, ...vendorFiles().map((file) => file.path)].sort();

/**
 * Check what a store reviewer checks first.
 * @returns {{version:string, files:string[]}}
 * @throws {Error} with all the problems, one per line.
 */
function check({ origin = PRODUCTION_ORIGIN } = {}) {
   const problems = [];
   const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
   if (manifest.manifest_version !== 3) problems.push('manifest_version must be 3');
   if (!/^\d+\.\d+\.\d+$/.test(String(manifest.version))) problems.push('version must look like 1.2.3');
   if (manifest.name !== 'Ghostmaxxing research') problems.push('the name must be "Ghostmaxxing research"');
   if (String(manifest.description || '').length > 132) problems.push('the description has more than 132 characters');
   if (JSON.stringify(manifest.permissions) !== '["activeTab"]') problems.push('the only permission is activeTab');
   if (JSON.stringify(manifest.host_permissions) !== JSON.stringify([`${origin}/*`])) problems.push(`the only host permission is ${origin}/*`);
   if ('background' in manifest || 'content_scripts' in manifest) problems.push('the extension has no background script and no content script');
   const csp = (manifest.content_security_policy && manifest.content_security_policy.extension_pages) || '';
   if (csp !== "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'") problems.push('unexpected content security policy');

   const files = packageFiles();
   for (const name of files) if (!fs.existsSync(path.join(EXT, name))) problems.push(`missing file: ${name} (run the vendor step)`);
   for (const file of vendorFiles()) {
      const target = path.join(EXT, file.path);
      if (fs.existsSync(target) && sha256(fs.readFileSync(target)) !== file.sha256) problems.push(`${file.path} is not the official release file`);
   }
   for (const name of OWN_CODE) {
      if (!fs.existsSync(path.join(EXT, name))) continue;
      const code = fs.readFileSync(path.join(EXT, name), 'utf8');
      if (/\beval\s*\(|new\s+Function\s*\(|importScripts\s*\(|document\.write\s*\(/.test(code)) problems.push(`${name}: code from a string is not permitted`);
      for (const match of code.matchAll(/import\s*\(([^)]*)\)/g)) {
         if (!/^\s*'\.\.?\/[^']+'\s*$/.test(match[1])) problems.push(`${name}: import() needs a fixed local path`);
      }
      for (const match of code.matchAll(/https?:\/\/[^\s'"`)]+/g)) {
         if (!match[0].startsWith(origin)) problems.push(`${name}: unexpected address ${match[0]}`);
      }
   }
   const html = fs.existsSync(path.join(EXT, 'popup.html')) ? fs.readFileSync(path.join(EXT, 'popup.html'), 'utf8') : '';
   if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html) || /\son[a-z]+\s*=/i.test(html)) problems.push('popup.html: no inline script and no inline event handler');
   if (/(?:src|href)\s*=\s*["']https?:/i.test(html)) problems.push('popup.html: no remote file');
   if (problems.length) throw new Error(problems.join('\n'));
   return { version: manifest.version, files };
}

/**
 * A zip file from a list of entries. Deflate, UTF-8 names, one fixed date.
 * @param {Array<{name:string, data:Buffer}>} entries
 * @returns {Buffer}
 */
function zipBuffer(entries) {
   const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // 2026-01-01, time 00:00:00
   const locals = [];
   const central = [];
   let offset = 0;
   for (const { name, data } of entries) {
      const file = Buffer.from(name, 'utf8');
      const packed = zlib.deflateRawSync(data, { level: 9 });
      const method = packed.length < data.length ? 8 : 0;
      const body = method ? packed : data;
      const head = Buffer.alloc(26);
      head.writeUInt16LE(20, 0);          // version needed
      head.writeUInt16LE(0x0800, 2);      // names are UTF-8
      head.writeUInt16LE(method, 4);
      head.writeUInt16LE(0, 6);           // time
      head.writeUInt16LE(DATE, 8);
      head.writeUInt32LE(zlib.crc32(data) >>> 0, 10);
      head.writeUInt32LE(body.length, 14);
      head.writeUInt32LE(data.length, 18);
      head.writeUInt16LE(file.length, 22);
      head.writeUInt16LE(0, 24);          // no extra field
      const local = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), head, file, body]);
      const tail = Buffer.alloc(16);
      tail.writeUInt16LE(0, 0);           // comment length
      tail.writeUInt16LE(0, 2);           // disk
      tail.writeUInt16LE(0, 4);           // internal attributes
      tail.writeUInt32LE((0o100644 << 16) >>> 0, 6);
      tail.writeUInt32LE(offset, 10);
      central.push(Buffer.concat([Buffer.from([0x50, 0x4b, 0x01, 0x02, 20, 3]), head, tail.subarray(0, 14), file]));
      locals.push(local);
      offset += local.length;
   }
   const directory = Buffer.concat(central);
   const end = Buffer.alloc(22);
   end.writeUInt32LE(0x06054b50, 0);
   end.writeUInt16LE(entries.length, 8);
   end.writeUInt16LE(entries.length, 10);
   end.writeUInt32LE(directory.length, 12);
   end.writeUInt32LE(offset, 16);
   return Buffer.concat([...locals, directory, end]);
}

/**
 * The files of the package, with their content.
 * A development package talks to another origin: only config.js and manifest.json change.
 * @param {string} [origin]
 * @returns {{entries:Array<{name:string, data:Buffer}>, version:string, development:boolean}}
 */
function packageEntries(origin = PRODUCTION_ORIGIN) {
   vendor();
   const { version, files } = check();
   const target = new URL(origin);
   if (!['http:', 'https:'].includes(target.protocol) || target.pathname !== '/' || target.search || target.hash) throw new Error('--origin must be an origin, for example http://localhost:3000');
   const development = target.origin !== PRODUCTION_ORIGIN;
   const entries = files.map((name) => {
      let data = fs.readFileSync(path.join(EXT, name));
      if (development && (name === 'config.js' || name === 'manifest.json')) {
         data = Buffer.from(data.toString('utf8').replaceAll(PRODUCTION_ORIGIN, target.origin));
      }
      return { name, data };
   });
   return { entries, version, development };
}

/**
 * Write the package as a zip file.
 * @param {{origin?:string, out?:string}} [options]
 * @returns {{file:string, bytes:number, sha256:string, files:string[], version:string, development:boolean}}
 */
function zip({ origin, out } = {}) {
   const { entries, version, development } = packageEntries(origin);
   const buffer = zipBuffer(entries);
   const file = path.resolve(out || path.join(ROOT, 'build', 'extension', `ghostmaxxing-research-${version}${development ? '-dev' : ''}.zip`));
   fs.mkdirSync(path.dirname(file), { recursive: true });
   fs.writeFileSync(file, buffer);
   return { file, bytes: buffer.length, sha256: sha256(buffer), files: entries.map((entry) => entry.name), version, development };
}

/**
 * Write the package as a folder, to load it in a browser without a zip.
 * @param {string} folder
 * @param {{origin?:string}} [options]
 */
function stage(folder, { origin } = {}) {
   const { entries, version, development } = packageEntries(origin);
   for (const { name, data } of entries) {
      const target = path.join(folder, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data);
   }
   return { folder, version, development, files: entries.map((entry) => entry.name) };
}

function main(argv) {
   const [command, ...rest] = argv;
   const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
   if (command === 'vendor') {
      for (const name of vendor()) console.log(`copied extension/${name}`);
   } else if (command === 'check') {
      const { version, files } = check();
      console.log(`Ghostmaxxing research ${version}: ${files.length} files, the rules are met.`);
   } else if (command === 'zip') {
      const result = zip({ origin: option('--origin'), out: option('--out') });
      console.log(`${path.relative(process.cwd(), result.file)}`);
      console.log(`  version ${result.version}${result.development ? ' (development package, do not upload)' : ''}`);
      console.log(`  ${result.files.length} files, ${(result.bytes / 1024 / 1024).toFixed(2)} MB`);
      console.log(`  sha256 ${result.sha256}`);
   } else {
      console.error('Usage: node scripts-dev/extension-build.cjs vendor | check | zip [--origin <url>] [--out <file>]');
      process.exitCode = 2;
   }
}

if (require.main === module) {
   try {
      main(process.argv.slice(2));
   } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
   }
}

module.exports = { OWN_FILES, PRODUCTION_ORIGIN, vendor, check, zip, stage, zipBuffer, packageFiles, sha256 };
