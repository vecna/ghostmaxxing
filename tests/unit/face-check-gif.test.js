import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('scripts-dev/face-check-gif.html', 'utf8');

describe('the animated face check', () => {
   it.each([
      ['images/social/face-check.gif', 1200, 675],
      ['images/social/face-check-square.gif', 1080, 1080],
   ])('%s is a GIF of the documented size that plays in a loop', (file, width, height) => {
      const gif = readFileSync(file);
      expect(gif.subarray(0, 6).toString('latin1')).toBe('GIF89a');
      expect([gif.readUInt16LE(6), gif.readUInt16LE(8)]).toEqual([width, height]);
      // The NETSCAPE2.0 block with a loop count of 0: the animation does not stop.
      const loop = gif.indexOf(Buffer.from('NETSCAPE2.0', 'latin1'));
      expect(loop).toBeGreaterThan(0);
      expect(gif.readUInt16LE(loop + 13)).toBe(0);
      expect(gif.length).toBeLessThan(1024 * 1024);
   });

   it('shows the two steps with the mark of the site, and no distance', () => {
      expect(source).toContain('href="../styles/face-check.css"');
      expect(source).toMatch(/class="phase__number">1<\/span><span class="phase__name">Detection<\/span><span class="phase__task">find a face</);
      expect(source).toMatch(/class="phase__number">2<\/span><span class="phase__name">Matching<\/span><span class="phase__task">compare the face</);
      const words = source.slice(source.indexOf('var DETECTION'), source.indexOf('window.FRAMES'));
      expect(words).not.toMatch(/0\.\d\d/);
   });
});
