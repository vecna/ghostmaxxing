/**
 * @module ghostyle-fuzz/former-recipes
 * @description The recipes that had a file until version 1.5.3. Each one is a
 * bundled recipe with other values. The table of the local web service does not
 * show them, but their file names stay valid: "Run again" on an old job and
 * `trial --recipe scripts-dev/ghostyle-fuzz/recipes/six-thin-lines.json` give
 * the same recipe id and the same patterns as before.
 */

const fs = require('node:fs');
const path = require('node:path');

const RECIPES_DIR = path.join(__dirname, 'recipes');

/** File name of the bundled recipe, then the values that are different. The name of the recipe is the old file name. */
const FORMER = {
   'three-bands-opaque.json': ['three-bands.json', { opacity: 1 }],
   'three-bands-any-colour.json': ['three-bands.json', { palette: { quantile: 0, minPairDeltaE: 0 } }],
   'three-bands-perceptual.json': ['three-bands.json', { palette: { contrast: 'perceptual' } }],
   'three-bands-white.json': ['three-bands.json', { color: '#ffffff' }],
   'three-bands-black.json': ['three-bands.json', { color: '#000000' }],
   'three-bands-no-overlap.json': ['three-bands.json', { overlap: false }],
   'eye-bands.json': ['three-bands.json', { overlap: false, zones: ['eyes'] }],
   'nose-bands.json': ['three-bands.json', { overlap: false, zones: ['nose-cheeks'] }],
   'no-eyes-bands.json': ['three-bands.json', { overlap: false, zones: ['forehead', 'nose-cheeks', 'mouth-chin'] }],
   'one-long-band.json': ['three-bands.json', { count: 1, lengthCm: 15 }],
   'two-patches.json': ['three-bands.json', { count: 2, widthCm: 3 }],
   'four-lines.json': ['lines.json', { count: 4, lengthCm: 6, opacity: 0.9 }],
   'six-thin-lines.json': ['lines.json', { count: 6, lengthCm: 5 }],
   'ten-hairlines.json': ['lines.json', {}],
   'forehead-cheeks-lines.json': ['lines.json', { count: 5, lengthCm: 6, opacity: 0.9, overlap: false, zones: ['forehead', 'nose-cheeks'] }],
   'circles-two.json': ['circles.json', { count: 2 }],
   'circles-three.json': ['circles.json', { count: 3 }],
   'circles-four.json': ['circles.json', { count: 4 }],
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** True for a path in the recipes folder whose file does not exist any more. */
const isFormer = (file) => path.dirname(path.resolve(file)) === RECIPES_DIR && Object.hasOwn(FORMER, path.basename(file)) && !fs.existsSync(file);

/**
 * Read a recipe file, also one that does not exist any more.
 *
 * @param {string} file Path of the recipe file.
 * @returns {object} The recipe, not normalised.
 * @throws {Error} When the file does not exist and is not a former recipe.
 */
function readRecipe(file) {
   if (!isFormer(file)) return readJson(file);
   const [bundled, values] = FORMER[path.basename(file)];
   const recipe = readJson(path.join(RECIPES_DIR, bundled));
   return { ...recipe, ...values, name: path.basename(file, '.json'), palette: { ...recipe.palette, ...values.palette } };
}

/** The former recipes by file name. */
const formerRecipes = () => Object.fromEntries(Object.keys(FORMER).map((name) => [name, readRecipe(path.join(RECIPES_DIR, name))]));

module.exports = { RECIPES_DIR, formerRecipes, isFormer, readRecipe };
