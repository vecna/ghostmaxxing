/**
 * @module no-face
 * @description
 * The no-face stripes for a canvas and for an SVG figure: yellow and black at 45 degrees, as
 * `--gm-no-face` of styles/tokens.css. They mean that the detector found no
 * face, thus there is no distance. A page uses the CSS token; a drawing on a
 * canvas and an SVG figure need this module. The fuzzer report has a copy of
 * its text, made by scripts-dev/ghostyle-fuzz/report.cjs.
 */

/** `--gm-yellow` and `--gm-ink`. A canvas does not read a custom property. */
export const NO_FACE_COLOURS = Object.freeze({ yellow: '#f0c24a', black: '#0a0a08' });

const tiles = new Map();

/** One tile that repeats without a seam. The side is the horizontal period of the stripes. */
function tile(stripe) {
   if (tiles.has(stripe)) return tiles.get(stripe);
   const side = Math.max(4, Math.round(stripe * 2 * Math.SQRT2));
   const canvas = document.createElement('canvas');
   canvas.width = side;
   canvas.height = side;
   const context = canvas.getContext('2d');
   context.fillStyle = NO_FACE_COLOURS.black;
   context.fillRect(0, 0, side, side);
   context.fillStyle = NO_FACE_COLOURS.yellow;
   const half = side / 2;
   for (const points of [[[0, half], [half, 0], [side, 0], [0, side]], [[side, half], [side, side], [half, side]]]) {
      context.beginPath();
      points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
      context.fill();
   }
   tiles.set(stripe, canvas);
   return canvas;
}

/**
 * Makes the fill style of the stripes.
 * @param {CanvasRenderingContext2D} context The context that draws the stripes.
 * @param {number} [stripe] Width of one stripe, in pixels of the canvas.
 * @returns {CanvasPattern|string} A value for `fillStyle` or `strokeStyle`.
 */
export function noFacePattern(context, stripe = 4) {
   // A context without patterns gets one flat colour.
   if (typeof context.createPattern !== 'function') return NO_FACE_COLOURS.yellow;
   return context.createPattern(tile(stripe), 'repeat');
}

/**
 * Makes the stripes for an SVG figure. Use them with `fill="url(#id)"`.
 * @param {string} id The id of the pattern in the page.
 * @param {number} [stripe] Width of one stripe, in units of the figure.
 * @returns {string} One `<pattern>` element, for a `<defs>`.
 */
export function noFaceSvgPattern(id, stripe = 4) {
   const { yellow, black } = NO_FACE_COLOURS;
   const side = stripe * 2;
   return `<pattern id="${id}" width="${side}" height="${side}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${side}" height="${side}" fill="${black}"/><rect width="${stripe}" height="${side}" fill="${yellow}"/></pattern>`;
}
