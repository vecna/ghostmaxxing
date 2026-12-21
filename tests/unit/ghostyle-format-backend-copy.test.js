/**
 * The backend checks the Ghostyles that Ghostyle Showroom sends with a copy of
 * lab-js/ghostyle-format.mjs (gstmxx-backend/lib/ghostyle-format.mjs). When
 * the two repositories are side by side, the copy must be the same file.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');
const COPY = path.resolve(ROOT, '../gstmxx-backend/lib/ghostyle-format.mjs');

describe('backend copy of the Ghostyle format', () => {
   it.skipIf(!fs.existsSync(COPY))('is the same file as lab-js/ghostyle-format.mjs', () => {
      const source = fs.readFileSync(path.join(ROOT, 'lab-js/ghostyle-format.mjs'), 'utf8');
      expect(fs.readFileSync(COPY, 'utf8'), 'copy lab-js/ghostyle-format.mjs to ../gstmxx-backend/lib/').toBe(source);
   });
});
