import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const require = createRequire(import.meta.url);
const build = require('../../scripts-dev/extension-build.cjs');
const EXT = path.resolve(__dirname, '../../extension');
const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));

/** Read a zip with the central directory: [{name, data}]. */
function unzip(buffer) {
   const end = buffer.length - 22;
   expect(buffer.readUInt32LE(end)).toBe(0x06054b50);
   let offset = buffer.readUInt32LE(end + 16);
   return Array.from({ length: buffer.readUInt16LE(end + 10) }, () => {
      const method = buffer.readUInt16LE(offset + 10);
      const packed = buffer.readUInt32LE(offset + 20);
      const nameLength = buffer.readUInt16LE(offset + 28);
      const local = buffer.readUInt32LE(offset + 42);
      const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
      const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
      const body = buffer.subarray(start, start + packed);
      const data = method === 8 ? zlib.inflateRawSync(body) : body;
      expect(zlib.crc32(data) >>> 0).toBe(buffer.readUInt32LE(offset + 16));
      offset += 46 + nameLength;
      return { name, data };
   });
}

describe('Ghostmaxxing research extension: the package', () => {
   it('asks for the minimum: the active tab and the Ghostmaxxing server', () => {
      expect(manifest.manifest_version).toBe(3);
      expect(manifest.name).toBe('Ghostmaxxing research');
      expect(manifest.permissions).toEqual(['activeTab']);
      expect(manifest.host_permissions).toEqual(['https://ghostmaxxing.vecna.eu/*']);
      expect(manifest.background).toBeUndefined();
      expect(manifest.content_scripts).toBeUndefined();
      expect(manifest.description.length).toBeLessThanOrEqual(132);
      expect(manifest.browser_specific_settings.gecko.data_collection_permissions.required).toEqual(['websiteContent']);
   });

   it('copies the official MediaPipe files and passes its own rules', () => {
      build.vendor();
      const { version, files } = build.check();
      expect(version).toBe(manifest.version);
      expect(files).toContain('vendor/mediapipe/wasm/vision_wasm_internal.wasm');
      expect(files.filter((name) => /\.(md|txt)$/.test(name))).toEqual(['THIRD-PARTY.md', 'licenses/Apache-2.0.txt']);
      const notes = fs.readFileSync(path.join(EXT, 'THIRD-PARTY.md'), 'utf8');
      for (const library of JSON.parse(fs.readFileSync(path.join(EXT, 'third-party.json'), 'utf8')).libraries) {
         expect(notes).toContain(library.release);
         for (const file of library.files) expect(notes, file.path).toContain(file.sha256);
      }
   });

   it('shows the research page and never scrolls', () => {
      const html = fs.readFileSync(path.join(EXT, 'popup.html'), 'utf8');
      const css = fs.readFileSync(path.join(EXT, 'popup.css'), 'utf8');
      const config = fs.readFileSync(path.join(EXT, 'config.js'), 'utf8');
      expect(html).toContain('id="research"');
      expect(config).toContain('/research-false-positives.html');
      expect(css).toMatch(/html, body \{[^}]*overflow: hidden/);
      // The colours are the tokens of the site.
      const tokens = fs.readFileSync(path.resolve(EXT, '../styles/tokens.css'), 'utf8');
      for (const [, name, value] of css.matchAll(/(--gm-[a-z-]+):\s*([^;]+);/g)) expect(tokens, name).toContain(`${name}: ${value};`);
   });

   it('writes a zip that is the same each time, and a development package for another server', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-ext-zip-'));
      try {
         const first = build.zip({ out: path.join(dir, 'a.zip') });
         const second = build.zip({ out: path.join(dir, 'b.zip') });
         expect(second.sha256).toBe(first.sha256);
         const entries = unzip(fs.readFileSync(first.file));
         expect(entries.map((entry) => entry.name)).toEqual(build.packageFiles());
         expect(entries.find((entry) => entry.name === 'manifest.json').data.equals(fs.readFileSync(path.join(EXT, 'manifest.json')))).toBe(true);
         expect(entries.some((entry) => /README|STORE|FOLDER-DESCRIPTION|third-party\.json/.test(entry.name))).toBe(false);

         const dev = build.zip({ origin: 'http://localhost:3000', out: path.join(dir, 'dev.zip') });
         expect(dev.development).toBe(true);
         const devEntries = unzip(fs.readFileSync(dev.file));
         expect(JSON.parse(devEntries.find((entry) => entry.name === 'manifest.json').data).host_permissions).toEqual(['http://localhost:3000/*']);
         expect(devEntries.find((entry) => entry.name === 'config.js').data.toString()).toContain("SITE_ORIGIN = 'http://localhost:3000'");
         expect(() => build.zip({ origin: 'http://localhost:3000/path', out: path.join(dir, 'x.zip') })).toThrow(/origin/);
      } finally {
         fs.rmSync(dir, { recursive: true, force: true });
      }
   });
});
