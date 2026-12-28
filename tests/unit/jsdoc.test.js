import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const jsdoc = createRequire(import.meta.url).resolve('jsdoc/jsdoc.js');

describe('API reference', () => {
   // `npm run docs` stops at the first type that JSDoc cannot read, such as `typeof fetch` or `{a?:object}` of TypeScript.
   it('has only types that JSDoc can read', () => {
      const { status, stderr } = spawnSync(process.execPath, [jsdoc, '--explain', '-c', 'jsdoc.clean.json'], { encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'] });
      expect(stderr).toBe('');
      expect(status).toBe(0);
   }, 60000);
});
