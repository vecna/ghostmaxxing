import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as core from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';
import * as makeup from '../../scripts-dev/ghostyle-fuzz/makeup-core.mjs';
import { validateGhostyle } from '../../lab-js/ghostyle-format.mjs';

const { uv } = JSON.parse(readFileSync(resolve(process.cwd(), 'data/face_canonical_uv.json'), 'utf8'));
const mirror = makeup.mirrorTable(uv);
const recipesDir = resolve(process.cwd(), 'scripts-dev/ghostyle-fuzz/recipes');
const kit = makeup.drawKit(core.mulberry32(1));

describe('makeup elements', () => {
   it('the mirror of the mesh gives each point back, and keeps the middle of the face', () => {
      expect(mirror.every((other, i) => mirror[other] === i)).toBe(true);
      expect(mirror[152]).toBe(152); // chin
      expect(mirror[33]).toBe(263); // outer corners of the eyes
   });

   it('each element at each level is a valid Ghostyle', () => {
      const recipe = core.normaliseRecipe({ name: 'natural-makeup', shape: 'makeup' });
      for (const id of makeup.MAKEUP_ELEMENT_IDS) {
         for (let level = 1; level <= makeup.MAKEUP_LEVELS; level += 1) {
            const shapes = makeup.planShapes(Array(level).fill(id), kit, mirror);
            const ghostyle = core.buildGhostyle({
               recipe, recipeId: core.trialRecipeId(recipe), seed: 1, strokes: [], shapes, uv, date: '2026-12-27',
               palette: core.makeupPalette(makeup.planColours([id], kit), [60, 15, 15]),
            });
            expect(validateGhostyle(ghostyle).errors, `${id} ${level}`).toEqual([]);
         }
      }
   });

   it('the colours have no blue, green or white', () => {
      for (const hex of Object.values(makeup.MAKEUP_SHADES).flat()) {
         const [r, g, b] = core.parseCssColour(hex);
         expect(r, hex).toBeGreaterThan(g);
         expect(r, hex).toBeGreaterThan(b);
         expect(core.rgbToLab([r, g, b])[0], hex).toBeLessThan(70);
      }
   });
});

describe('makeup plans', () => {
   it('the seed gives the kit, and one more step gives more paint', () => {
      expect(makeup.drawKit(core.mulberry32(7))).toEqual(makeup.drawKit(core.mulberry32(7)));
      const alpha = (n) => makeup.planShapes(Array(n).fill('lipstick'), kit, mirror)[0].globalAlpha;
      expect([1, 2, 3, 4].map(alpha)).toEqual([...[1, 2, 3, 4].map(alpha)].sort((a, b) => a - b));
      expect(alpha(4)).toBeCloseTo(makeup.MAKEUP_ELEMENTS.lipstick.alpha, 3);
   });

   it('the order of the steps does not change the picture', () => {
      expect(makeup.planShapes(['brows', 'blush', 'brows'], kit, mirror)).toEqual(makeup.planShapes(['blush', 'brows', 'brows'], kit, mirror));
   });

   it('an element at its highest level is closed', () => {
      expect(makeup.openElements(Array(makeup.MAKEUP_LEVELS).fill('brows'))).not.toContain('brows');
      expect(makeup.openElements(makeup.MAKEUP_ELEMENT_IDS.flatMap((id) => Array(makeup.MAKEUP_LEVELS).fill(id)))).toEqual([]);
      expect(() => makeup.planLevels(['moustache'])).toThrow(/unknown/);
   });

   it('the intensity is zero without makeup and increases with it', () => {
      const clean = new Uint8ClampedArray([200, 150, 130, 255, 200, 150, 130, 255]);
      const some = new Uint8ClampedArray([180, 130, 115, 255, 200, 150, 130, 255]);
      const more = new Uint8ClampedArray([120, 60, 60, 255, 200, 150, 130, 255]);
      expect(makeup.makeupIntensity(clean, clean)).toBe(0);
      expect(makeup.makeupIntensity(some, clean)).toBeGreaterThan(0);
      expect(makeup.makeupIntensity(more, clean)).toBeGreaterThan(makeup.makeupIntensity(some, clean));
   });
});

describe('makeup recipes', () => {
   it('the heatmap has other persons with a descriptor of face-api', () => {
      const { descriptors } = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts-dev/ghostyle-fuzz/other-faces.json'), 'utf8'));
      expect(descriptors.length).toBeGreaterThan(1);
      expect(descriptors.every((d) => d.length === 128 && d.every(Number.isFinite))).toBe(true);
   });

   it('accepts the three searches and refuses the options of the strokes', () => {
      for (const search of makeup.MAKEUP_SEARCHES) expect(core.normaliseRecipe({ shape: 'makeup', search })).toEqual({ name: 'recipe', shape: 'makeup', search, steps: 12 });
      expect(() => core.normaliseRecipe({ shape: 'makeup', color: 'red' })).toThrow(/color/);
      expect(() => core.normaliseRecipe({ shape: 'makeup', search: 'best' })).toThrow(/search/);
      expect(() => core.normaliseRecipe({ shape: 'makeup', steps: 1000 })).toThrow(/steps/);
      expect(() => core.normaliseRecipe({ shape: 'line', steps: 3 })).toThrow(/makeup only/);
   });

   it('a seed alone does not give the pattern', () => {
      expect(() => core.drawTrial(1, core.normaliseRecipe({ shape: 'makeup' }), {}, [60, 15, 15])).toThrow(/search/);
   });

   it('the bundled ones have the same limit of steps, thus the control is a fair one', () => {
      const bundled = readdirSync(recipesDir).filter((f) => f.startsWith('natural-makeup')).map((f) => core.normaliseRecipe(JSON.parse(readFileSync(resolve(recipesDir, f), 'utf8'))));
      expect(bundled.map((r) => r.search).sort()).toEqual([...makeup.MAKEUP_SEARCHES].sort());
      expect(new Set(bundled.map((r) => r.steps)).size).toBe(1);
      expect(new Set(bundled.map((r) => core.trialRecipeId(r))).size).toBe(bundled.length);
   });
});
