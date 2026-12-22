/**
 * @module ghostyle-transfer/palette
 * @description The 64 colours that Ghostyle Transfer can write in a Ghostyle,
 * and the colour space that compares them. A photo shows one paint in many
 * shades, because the light changes on the face. The tool replaces each
 * shade with the nearest colour of this fixed list. The module has no side
 * effects at load and runs in Node for the unit tests.
 */

/** Number of colours in the list. */
export const PALETTE_SIZE = 64;

/** Linear value, 0 to 1, of each 8-bit sRGB value. */
export const SRGB_TO_LINEAR = Float64Array.from({ length: 256 }, (_, value) => {
   const c = value / 255;
   return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

// The list is 9 greys and 11 hues in 5 tones. Each grey is a lightness in
// OKLCH. Four tones are a lightness and a chroma: tint, light, muted and
// deep. A chroma outside sRGB is reduced until the colour fits. The fifth
// tone, vivid, is the most chromatic colour that sRGB has for the hue: a
// vivid yellow is light and a vivid blue is dark.
const GREYS = [0.1, 0.25, 0.38, 0.5, 0.62, 0.73, 0.83, 0.91, 0.97];
const TINT = [0.87, 0.045];
const LIGHT = [0.76, 0.12];
const MUTED = [0.6, 0.065];
const DEEP = [0.43, 0.12];
const HUES = 11;
const FIRST_HUE = 25;

/**
 * Converts one sRGB colour to OKLab.
 * @param {number} r Red, 0 to 255.
 * @param {number} g Green, 0 to 255.
 * @param {number} b Blue, 0 to 255.
 * @returns {number[]} `[L, a, b]`. L is 0 for black and 1 for white.
 */
export function rgbToOklab(r, g, b) {
   return linearToOklab(SRGB_TO_LINEAR[r], SRGB_TO_LINEAR[g], SRGB_TO_LINEAR[b]);
}

/**
 * Converts one linear sRGB colour to OKLab.
 * @param {number} lr Linear red, 0 to 1.
 * @param {number} lg Linear green, 0 to 1.
 * @param {number} lb Linear blue, 0 to 1.
 * @returns {number[]} `[L, a, b]`.
 */
export function linearToOklab(lr, lg, lb) {
   const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
   const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
   const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
   return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
   ];
}


/**
 * Converts one OKLab colour to linear sRGB, without a limit on the range.
 * @param {number} L Lightness.
 * @param {number} a Green to red axis.
 * @param {number} b Blue to yellow axis.
 * @returns {number[]} Linear red, green and blue. A value outside 0 to 1 is outside sRGB.
 */
function oklabToLinear(L, a, b) {
   const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
   const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
   const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
   return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
   ];
}

const inGamut = linear => linear.every(value => value >= -0.0005 && value <= 1.0005);

/**
 * Finds the most chromatic sRGB colour of a hue.
 * @param {number} hue Hue in degrees.
 * @returns {number[]} Lightness and chroma in OKLCH.
 */
function vividTone(hue) {
   const angle = hue * Math.PI / 180;
   let best = [0.6, 0];
   for (let l = 40; l <= 96; l += 1) {
      let step = 0;
      while (inGamut(oklabToLinear(l / 100, (step + 1) / 200 * Math.cos(angle), (step + 1) / 200 * Math.sin(angle)))) step += 1;
      if (step / 200 > best[1]) best = [l / 100, step / 200];
   }
   return best;
}

/**
 * Writes an OKLCH colour as CSS hex. The function reduces the chroma in
 * steps until the colour is inside sRGB.
 * @param {number} lightness Lightness, 0 to 1.
 * @param {number} chroma Chroma. 0 is grey.
 * @param {number} hue Hue in degrees.
 * @returns {string} The colour as `#rrggbb`.
 */
function oklchToHex(lightness, chroma, hue) {
   const angle = hue * Math.PI / 180;
   let linear;
   for (let step = Math.round(chroma * 200); step >= 0; step -= 1) {
      linear = oklabToLinear(lightness, step / 200 * Math.cos(angle), step / 200 * Math.sin(angle));
      if (inGamut(linear)) break;
   }
   return '#' + linear.map(value => {
      const v = Math.max(0, Math.min(1, value));
      const encoded = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
      return Math.round(encoded * 255).toString(16).padStart(2, '0');
   }).join('');
}

/**
 * Reads a `#rrggbb` colour.
 * @param {string} hex The colour.
 * @returns {number[]} Red, green and blue, 0 to 255.
 */
export function hexToRgb(hex) {
   return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16));
}

/**
 * The 64 colours, as CSS hex. The index of a colour does not change:
 * 0 to 8 are the greys from dark to light, then each of the 11 hues has
 * its 5 tones: tint, light, vivid, muted and deep. The first hue is red.
 * @type {ReadonlyArray<string>}
 */
export const PALETTE = Object.freeze([
   ...GREYS.map(lightness => oklchToHex(lightness, 0, 0)),
   ...Array.from({ length: HUES }, (_, index) => {
      const hue = FIRST_HUE + index * 360 / HUES;
      return [TINT, LIGHT, vividTone(hue), MUTED, DEEP].map(([lightness, chroma]) => oklchToHex(lightness, chroma, hue));
   }).flat(),
]);

/** OKLab values of the 64 colours: L, a and b of colour 0, then of colour 1, and so on. */
export const PALETTE_LAB = Float32Array.from(PALETTE.flatMap(hex => rgbToOklab(...hexToRgb(hex))));

/**
 * Weight of the lightness when the tool looks for the nearest colour of the
 * list. Shadow changes the lightness of a paint more than its hue, thus a
 * pale blue in shadow stays a blue and does not become a grey.
 */
export const SNAP_LIGHTNESS_WEIGHT = 0.5;

/**
 * Finds the colour of the list that is nearest to an OKLab colour.
 * @param {number} L Lightness.
 * @param {number} a Green to red axis.
 * @param {number} b Blue to yellow axis.
 * @returns {number} Index in `PALETTE`.
 */
export function nearestPaletteIndex(L, a, b) {
   let best = 0;
   let bestDistance = Infinity;
   for (let i = 0; i < PALETTE_SIZE; i += 1) {
      const dL = (PALETTE_LAB[i * 3] - L) * SNAP_LIGHTNESS_WEIGHT;
      const da = PALETTE_LAB[i * 3 + 1] - a;
      const db = PALETTE_LAB[i * 3 + 2] - b;
      const distance = dL * dL + da * da + db * db;
      if (distance < bestDistance) {
         bestDistance = distance;
         best = i;
      }
   }
   return best;
}
