import { describe, expect, it } from 'vitest';
import versions from '../../scripts-dev/sync-version.cjs';

describe('package version', () => {
   it('is the same in all the files, and no script has a version of its own', () => {
      expect(versions.check()).toEqual([]);
   });

   it('reports each file that has a different version', () => {
      const problems = versions.check('99.0.0');
      for (const { file } of versions.TARGETS) expect(problems.some((line) => line.startsWith(`${file}: `)), file).toBe(true);
   });

   it('gives the unreleased part of the changelog the version and the date', () => {
      const date = new Date(2027, 0, 5);
      expect(versions.releaseChangelog('# Changelog\n\n## Unreleased\n\n- A fix.\n', '1.5.1', date))
         .toBe('# Changelog\n\n## 1.5.1 (5 January 2027)\n\n- A fix.\n');
      expect(versions.releaseChangelog('# Changelog\n', '1.5.1', date)).toBe('# Changelog\n');
   });
});
