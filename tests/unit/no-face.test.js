import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { NO_FACE_COLOURS, noFacePattern, noFaceSvgPattern } from '../../lab-js/no-face.mjs';
import reportModule from '../../scripts-dev/ghostyle-fuzz/report.cjs';

const tokens = readFileSync('styles/tokens.css', 'utf8');

describe('no-face stripes', () => {
   it('have the two colours of the token', () => {
      expect(tokens).toMatch(/--gm-no-face: repeating-linear-gradient\(-45deg, var\(--gm-yellow\) 0 4px, var\(--gm-ink\) 4px 8px\);/);
      expect(tokens).toContain(`--gm-yellow: ${NO_FACE_COLOURS.yellow};`);
      expect(tokens).toContain(`--gm-ink: ${NO_FACE_COLOURS.black};`);
   });

   it('give a pattern to an SVG figure and a fill to a canvas', () => {
      expect(noFaceSvgPattern('x', 3)).toMatch(/^<pattern id="x" width="6" height="6" .*rotate\(45\)/);
      expect(noFacePattern({})).toBe(NO_FACE_COLOURS.yellow);
      const context = { createPattern: vi.fn(() => 'pattern') };
      expect(noFacePattern(context, 4)).toBe('pattern');
      expect(context.createPattern.mock.calls[0][1]).toBe('repeat');
   });

   it('are in the fuzzer report, which has no colour of its own and loads nothing', () => {
      const html = reportModule.buildReportHtml({});
      expect(html).toContain('id="no-face-fine"');
      expect(html).not.toMatch(/(?:src|href)="(?:https?:)?\/\/[^"]+\.(?:css|js|woff2)/);
      const source = readFileSync('scripts-dev/ghostyle-fuzz/report.cjs', 'utf8');
      expect(source.match(/#[0-9a-f]{6}\b/gi)).toBeNull();
      const screen = readFileSync('scripts-dev/localfuzzer/public/style.css', 'utf8');
      expect(screen.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi)).toBeNull();
   });
});
