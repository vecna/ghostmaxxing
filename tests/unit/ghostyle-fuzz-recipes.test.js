import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import former from '../../scripts-dev/ghostyle-fuzz/former-recipes.cjs';
import { ghostyleId, normaliseRecipe, recipeWithOptions, trialRecipeId } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';

const file = (name) => resolve(former.RECIPES_DIR, name);
const read = (name) => former.readRecipe(file(name));
const idOf = (raw) => trialRecipeId(normaliseRecipe(raw));

/** The ids that these files gave in version 1.5.3, before they were removed. */
const IDS = {
   'circles-four.json': 'circles-four-1eece442-g2',
   'circles-three.json': 'circles-three-8583fd95-g2',
   'circles-two.json': 'circles-two-b1806976-g2',
   'eye-bands.json': 'eye-bands-3768ebff-g2',
   'forehead-cheeks-lines.json': 'forehead-cheeks-lines-949e7e47-g2',
   'four-lines.json': 'four-lines-0c0d29da-g2',
   'no-eyes-bands.json': 'no-eyes-bands-8a120d75-g2',
   'nose-bands.json': 'nose-bands-e5c8ec12-g2',
   'one-long-band.json': 'one-long-band-7f7de2fc-g2',
   'six-thin-lines.json': 'six-thin-lines-0c43ac7e-g2',
   'ten-hairlines.json': 'ten-hairlines-77b5ce62-g2',
   'three-bands-any-colour.json': 'three-bands-any-colour-92805155-g2',
   'three-bands-black.json': 'three-bands-black-bde6469f-g2',
   'three-bands-no-overlap.json': 'three-bands-no-overlap-c4a17be9-g2',
   'three-bands-opaque.json': 'three-bands-opaque-69d57e98-g2',
   'three-bands-perceptual.json': 'three-bands-perceptual-ecb1303a-g2',
   'three-bands-white.json': 'three-bands-white-5b15346d-g2',
   'two-patches.json': 'two-patches-142953f9-g2',
};

describe('former recipes', () => {
   it('gives the same recipe id as the files that were removed', () => {
      expect(Object.fromEntries(Object.entries(former.formerRecipes()).map(([name, recipe]) => [name, idOf(recipe)]))).toEqual(IDS);
      // These two files did not change.
      expect(idOf(read('three-bands.json'))).toBe('three-bands-1d7a652d-g2');
      expect(idOf(read('circles.json'))).toBe('circles-bb39dd90-g2');
   });

   it('makes again the recipes of the Ghostyles in the gallery', () => {
      for (const id of ['fuzz-six-thin-lines-1058', 'fuzz-six-thin-lines-1068', 'fuzz-three-bands-opaque-1044']) {
         const { generator } = JSON.parse(readFileSync(resolve('ghostyles', `${id}.json`), 'utf8'));
         const recipe = normaliseRecipe({ ...read(`${generator.recipe.name}.json`), pairedSeeds: true });
         expect(trialRecipeId(recipe, 1)).toBe(generator.recipeId);
         expect(ghostyleId(recipe, generator.seed)).toBe(id);
      }
   });

   it('reads a former name in the recipes folder only', () => {
      expect(() => former.readRecipe(resolve('four-lines.json'))).toThrow(/ENOENT/);
      expect(() => read('five-lines.json')).toThrow(/ENOENT/);
      const trial = (...args) => spawnSync(process.execPath, ['scripts-dev/ghostyle-fuzz.cjs', 'trial', '--atlas', 'package.json', ...args], { encoding: 'utf8' }).stderr;
      expect(trial('--recipe', file('five-lines.json'))).toMatch(/No such file/);
      expect(trial('--recipe', file('four-lines.json'), '--engine', 'a,b')).toMatch(/one --engine/);
   });
});

describe('recipe options', () => {
   it('gives the recipe id that the file of the variant had', () => {
      const bands = read('three-bands.json');
      expect(idOf(recipeWithOptions(bands, { opacity: 1 }))).toBe(IDS['three-bands-opaque.json']);
      expect(idOf(recipeWithOptions(bands, { palette: 'any-colour' }))).toBe(IDS['three-bands-any-colour.json']);
      expect(idOf(recipeWithOptions(bands, { palette: 'perceptual' }))).toBe(IDS['three-bands-perceptual.json']);
      for (const [count, word] of [[2, 'two'], [3, 'three'], [4, 'four']]) expect(idOf(recipeWithOptions(read('circles.json'), { count }))).toBe(IDS[`circles-${word}.json`]);
   });

   it('puts each value that is different in the name, and changes nothing for the same value', () => {
      const lines = read('lines.json');
      const name = (options) => recipeWithOptions(lines, options).name;
      expect(name({ count: 6, lengthCm: 5 })).toBe('lines-6x5cm');
      expect(name({ lengthCm: 2.5, opacity: 0.9, palette: 'perceptual' })).toBe('lines-10x2.5cm-opacity-90-perceptual');
      expect(idOf(recipeWithOptions(lines, { count: lines.count, lengthCm: lines.lengthCm, opacity: lines.opacity, palette: 'lightness' }))).toBe(idOf(lines));
      expect(recipeWithOptions(lines, { count: null, opacity: undefined })).toBe(lines);
      // A long name keeps its options, thus two variants never have the same Ghostyle id.
      const long = recipeWithOptions({ name: 'x'.repeat(40), count: 2 }, { count: 3, opacity: 1 });
      expect(normaliseRecipe(long).name).toMatch(/^x+-3x5cm-opaque$/);
      // The other keys of the recipe stay.
      expect(recipeWithOptions({ ...lines, zones: ['eyes'], overlap: false }, { count: 3 })).toMatchObject({ count: 3, widthCm: 1, zones: ['eyes'], overlap: false });
   });

   it('refuses a value that the recipe cannot have', () => {
      const change = (name, options) => () => recipeWithOptions(read(name), options);
      expect(change('three-bands.json', { opacity: 80 })).toThrow(/opacity/);
      expect(change('three-bands.json', { opacity: 0 })).toThrow(/opacity/);
      expect(change('three-bands.json', { palette: 'nice' })).toThrow(/lightness, perceptual, any-colour/);
      expect(change('three-bands-white.json', { palette: 'perceptual' })).toThrow(/exclude/);
      expect(change('circles.json', { count: 5 })).toThrow(/circle count/);
      expect(change('circles.json', { lengthCm: 5 })).toThrow(/lengthCm/);
      expect(change('natural-makeup.json', { opacity: 0.5 })).toThrow(/makeup/);
   });
});
