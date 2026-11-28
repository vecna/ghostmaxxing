/**
 * @module ghostmaxxing/colour
 * @description
 * Colour override for any Ghostyle. Ghostyles state their colours in three
 * different ways (constants in shapes, values inside onDraw code, `color`
 * parameters read by paintUV), so the override does not touch the Ghostyle. It
 * recolours the pixels the Ghostyle has already drawn on its own transparent
 * layer: hue and saturation come from the chosen colour, alpha is kept, and the
 * pixel's lightness is kept but squeezed into a middle range, so that white
 * and black shapes also take the colour while light stays lighter than dark.
 */

/** Lightness given to a black pixel of the Ghostyle. */
export const LIGHTNESS_FLOOR = 0.22;
/** Lightness given to a white pixel of the Ghostyle. */
export const LIGHTNESS_CEILING = 0.78;
/** Saturation used for colours picked on the wheel. */
export const WHEEL_SATURATION = 0.9;

/**
 * Reads a six-digit hex colour.
 * @param {string} value Colour such as `#00e5ff` or `00e5ff`.
 * @returns {?number[]} RGB channels, or null when the text is not a hex colour.
 */
export function hexToRgb(value) {
   const match = /^#?([0-9a-f]{6})$/i.exec(String(value ?? '').trim());
   if (!match) return null;
   return match[1].match(/../g).map(channel => Number.parseInt(channel, 16));
}

/**
 * Writes RGB channels as a lowercase hex colour.
 * @param {number[]} rgb Channels from 0 to 255.
 * @returns {string} Colour such as `#00e5ff`.
 */
export function rgbToHex(rgb) {
   return '#' + rgb.map(channel => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0')).join('');
}

/**
 * Converts RGB to hue (degrees), saturation and lightness (0 to 1).
 * @param {number[]} rgb Channels from 0 to 255.
 * @returns {number[]} Hue, saturation, lightness.
 */
export function rgbToHsl([red, green, blue]) {
   const r = red / 255;
   const g = green / 255;
   const b = blue / 255;
   const max = Math.max(r, g, b);
   const min = Math.min(r, g, b);
   const lightness = (max + min) / 2;
   const delta = max - min;
   if (!delta) return [0, 0, lightness];
   const saturation = delta / (1 - Math.abs(2 * lightness - 1));
   let hue;
   if (max === r) hue = ((g - b) / delta) % 6;
   else if (max === g) hue = (b - r) / delta + 2;
   else hue = (r - g) / delta + 4;
   return [(hue * 60 + 360) % 360, Math.min(1, saturation), lightness];
}

/**
 * Converts hue (degrees), saturation and lightness (0 to 1) to RGB.
 * @param {number[]} hsl Hue, saturation, lightness.
 * @returns {number[]} Channels from 0 to 255.
 */
export function hslToRgb([hue, saturation, lightness]) {
   const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
   const sector = (((hue % 360) + 360) % 360) / 60;
   const second = chroma * (1 - Math.abs((sector % 2) - 1));
   const [r, g, b] = [
      [chroma, second, 0], [second, chroma, 0], [0, chroma, second],
      [0, second, chroma], [second, 0, chroma], [chroma, 0, second],
   ][Math.min(5, Math.floor(sector))];
   const offset = lightness - chroma / 2;
   return [r, g, b].map(channel => Math.round((channel + offset) * 255));
}

/**
 * Turns a position on the colour wheel into a hue. Red is at the top and the
 * hue grows clockwise, matching `conic-gradient(from 0deg, ...)` in the CSS.
 * @param {number} x Pointer x.
 * @param {number} y Pointer y.
 * @param {number} centreX Wheel centre x.
 * @param {number} centreY Wheel centre y.
 * @returns {number} Hue in degrees, 0 to 359.
 */
export function hueFromPoint(x, y, centreX, centreY) {
   const degrees = Math.atan2(x - centreX, centreY - y) * 180 / Math.PI;
   return Math.round((degrees + 360) % 360) % 360;
}

/**
 * The colour the wheel stands for at one hue.
 * @param {number} hue Hue in degrees.
 * @returns {string} Hex colour.
 */
export function wheelColour(hue) {
   return rgbToHex(hslToRgb([hue, WHEEL_SATURATION, 0.5]));
}

/**
 * Precomputes the recolouring for every possible pixel lightness.
 * @param {number[]} rgb Chosen colour.
 * @returns {Uint8ClampedArray} 256 RGB triplets indexed by `max + min` of a pixel, halved.
 */
export function buildColourRamp(rgb) {
   const [hue, saturation] = rgbToHsl(rgb);
   const ramp = new Uint8ClampedArray(256 * 3);
   for (let level = 0; level < 256; level += 1) {
      const lightness = LIGHTNESS_FLOOR + (level / 255) * (LIGHTNESS_CEILING - LIGHTNESS_FLOOR);
      const [r, g, b] = hslToRgb([hue, saturation, lightness]);
      ramp[level * 3] = r;
      ramp[level * 3 + 1] = g;
      ramp[level * 3 + 2] = b;
   }
   return ramp;
}

/**
 * Recolours RGBA pixels in place. Transparent pixels are skipped and alpha is
 * never changed.
 * @param {Uint8ClampedArray} data RGBA bytes, as in `ImageData.data`.
 * @param {Uint8ClampedArray} ramp Result of buildColourRamp.
 * @returns {number} Number of pixels recoloured.
 */
export function recolourPixels(data, ramp) {
   let changed = 0;
   for (let offset = 0; offset < data.length; offset += 4) {
      if (!data[offset + 3]) continue;
      const r = data[offset];
      const g = data[offset + 1];
      const b = data[offset + 2];
      const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const level = ((max + min) >> 1) * 3;
      data[offset] = ramp[level];
      data[offset + 1] = ramp[level + 1];
      data[offset + 2] = ramp[level + 2];
      changed += 1;
   }
   return changed;
}

/**
 * Finds the pixel rectangle that holds the face, so only that part of a layer
 * is read back and recoloured.
 * @param {?Array<{x: number, y: number}>} points Normalised mesh landmarks, or null.
 * @param {number} width Layer width in pixels.
 * @param {number} height Layer height in pixels.
 * @param {number} [padding=0.2] Margin around the face, as a share of its size.
 * @returns {{x: number, y: number, width: number, height: number}} Rectangle inside the layer.
 */
export function faceRegion(points, width, height, padding = 0.2) {
   if (!points?.length) return { x: 0, y: 0, width, height };
   let left = Infinity;
   let top = Infinity;
   let right = -Infinity;
   let bottom = -Infinity;
   for (const point of points) {
      if (point.x < left) left = point.x;
      if (point.x > right) right = point.x;
      if (point.y < top) top = point.y;
      if (point.y > bottom) bottom = point.y;
   }
   const padX = (right - left) * padding;
   const padY = (bottom - top) * padding;
   const clamp = (value, limit) => Math.max(0, Math.min(limit, value));
   const x = clamp(Math.floor((left - padX) * width), width);
   const y = clamp(Math.floor((top - padY) * height), height);
   const x2 = clamp(Math.ceil((right + padX) * width), width);
   const y2 = clamp(Math.ceil((bottom + padY) * height), height);
   if (!(x2 > x) || !(y2 > y)) return { x: 0, y: 0, width, height };
   return { x, y, width: x2 - x, height: y2 - y };
}

/**
 * Applies the override to one Ghostyle layer.
 * @param {HTMLCanvasElement} canvas Layer the Ghostyle has just drawn.
 * @param {Uint8ClampedArray} ramp Result of buildColourRamp.
 * @param {{x: number, y: number, width: number, height: number}} region Part of the layer to recolour.
 * @returns {void}
 */
export function recolourLayer(canvas, ramp, region) {
   if (!canvas.width || !canvas.height || !region.width || !region.height) return;
   const context = canvas.getContext('2d');
   const image = context.getImageData(region.x, region.y, region.width, region.height);
   if (recolourPixels(image.data, ramp)) context.putImageData(image, region.x, region.y);
}
