import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normaliseRecipe } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';
import { choose, compare, confirmed, describeRecipe, imageEffect, minifiedRecipe, selectFaces, variant } from '../../scripts-dev/research/minified-recipes/core.mjs';

const FOLDER = 'scripts-dev/research/minified-recipes';
const RECIPES = 'scripts-dev/ghostyle-fuzz/recipes';
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const design = json(`${FOLDER}/design.json`);
const settings = { seed: 1, samples: 200 };

/** An invented row: `null` is a pose with no face found. */
const row = (face, distances, coverage = 0.1) => ({ face, coverage, poses: Object.fromEntries(distances.map((distance, i) => [`p${i}`, { found: distance !== null, distance }])) });

describe('minified recipes: the design', () => {
   it('has only candidates that the Ghostyle Fuzzer accepts', () => {
      for (const [name, changes] of Object.entries(design.recipes)) {
         const raw = json(`${RECIPES}/${name}.json`);
         for (const change of changes) expect(variant(raw, change)).toMatchObject({ ...change, pairedSeeds: true });
      }
   });

   it('does not use a face for the selection and for the confirmation', () => {
      const ids = Array.from({ length: 98 }, (_, i) => String(i + 1).padStart(3, '0'));
      const { select, confirm } = selectFaces(ids, design.faceSet);
      expect([select.length, confirm.length]).toEqual([20, 40]);
      expect(new Set([...select, ...confirm]).size).toBe(60);
   });
});

describe('minified recipes: the numbers', () => {
   it('gives the highest effect to a face that the model does not find or does not recognise', () => {
      expect(imageEffect({ found: true, distance: 0.3 }, 0.6)).toBe(0.5);
      expect(imageEffect({ found: true, distance: 0.9 }, 0.6)).toBe(1);
      expect(imageEffect({ found: false, distance: null }, 0.6)).toBe(1);
   });

   it('counts a distance equal to the threshold as a match', () => {
      const result = describeRecipe([row('1', [0.6, 0.7]), row('2', [null, 0.7])], 0.6);
      expect(result).toMatchObject({ patterns: 2, images: 4, notRecognised: 3, notFound: 1, worksInEachPose: 1 });
   });

   it('compares the two recipes face by face', () => {
      const original = [row('1', [0.2]), row('2', [0.4])];
      const result = compare([row('2', [0.5]), row('1', [0.3])], original, 1, settings);
      expect(result).toEqual({ faces: 2, difference: 0.1, standardError: 0, interval: [0.1, 0.1] });
   });

   it('chooses the least paint, and only if no model loses effect', () => {
      const item = (coverage, ...differences) => ({ coverage, comparisons: Object.fromEntries(differences.map((difference, i) => [i, { difference, standardError: 0.01 }])) });
      const [large, small, oneModel] = [item(0.1, 0.02, 0.03), item(0.08, 0.02, 0.01), item(0.02, 0.2, -0.01)];
      expect(choose([large, small, oneModel], 0.12)).toBe(small);
      expect(choose([large, small], 0.08)).toBeNull();
      expect(choose([oneModel], 0.12)).toBeNull();
      // With a tolerance, a small loss is possible with each model, but not a larger one.
      expect(choose([large, small, oneModel], 0.12, 0.01)).toBe(oneModel);
      expect(choose([item(0.02, 0.2, -0.011), small], 0.12, 0.01)).toBe(small);
   });

   it('confirms a recipe only when each model keeps the effect', () => {
      expect(confirmed({ a: { interval: [-0.01, 0.1] }, b: { interval: [0, 0.1] } }, 0.02)).toBe(true);
      expect(confirmed({ a: { interval: [-0.03, 0.1] }, b: { interval: [0, 0.1] } }, 0.02)).toBe(false);
   });
});

describe('minified recipes: the files', () => {
   it('are the originals with the measured values, beside the originals', () => {
      const { confirmation } = json(`${FOLDER}/results/results.json`);
      const files = readdirSync(RECIPES).filter((file) => file.endsWith('-minified.json'));
      expect(files.sort()).toEqual(Object.entries(confirmation).filter(([, r]) => r.minified).map(([name]) => `${name}-minified.json`).sort());
      for (const file of files) {
         const name = file.replace('-minified.json', '');
         expect(existsSync(`${RECIPES}/${name}.json`)).toBe(true);
         const recipe = json(`${RECIPES}/${file}`);
         expect(recipe).toEqual(minifiedRecipe(json(`${RECIPES}/${name}.json`), confirmation[name].tested[confirmation[name].minified].change));
         expect(() => normaliseRecipe(recipe)).not.toThrow();
      }
   });
});
