import { describe, expect, test } from 'vitest';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { svgFiles, watermarkConstants } = require('../../scripts-dev/build-logo.cjs');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('logo files', () => {
  test.each([...svgFiles()])('%s agrees with the geometry in build-logo.cjs', (file, content) => {
    expect(fs.readFileSync(path.join(ROOT, file), 'utf8')).toBe(content);
  });

  test('the colour variants keep a dark eye, so the eye is visible on a cream body', () => {
    const files = svgFiles();
    for (const name of ['mark-color.svg', 'mark-ondark.svg', 'mark-small-ondark.svg']) {
      expect(files.get(path.join('images', 'logo', name))).toMatch(/<circle[^>]*fill="#072e26"/);
    }
  });

  test('no logo file uses an id, so inline copies cannot collide', () => {
    for (const content of svgFiles().values()) expect(content).not.toMatch(/\sid="/);
  });

  test('the capture watermark draws the small cut of the mark', () => {
    const source = fs.readFileSync(path.join(ROOT, 'lab-js/realtime/realtime-gallery.js'), 'utf8');
    for (const line of watermarkConstants()) expect(source).toContain(line);
  });
});
