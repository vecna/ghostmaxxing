/**
 * @module ghostyle-projector/calibration
 * @description The two parts of the calibration that do not need a browser:
 * the positions of the dots that the projector shows, and the search for
 * one dot in the image of the webcam. The module has no side effects at
 * load and runs in Node for the unit tests.
 */

/**
 * Gives the positions of the calibration dots: a grid inside the image of
 * the projector. The margin keeps the dots away from the edge, where they
 * can be outside the image of the webcam.
 * @param {number} width Width of the projector image, in pixels.
 * @param {number} height Height of the projector image, in pixels.
 * @param {object} [grid] Shape of the grid.
 * @param {number} [grid.columns=4] Dots in a row.
 * @param {number} [grid.rows=4] Dots in a column.
 * @param {number} [grid.margin=0.2] Empty share of the image on each side.
 * @returns {number[][]} `[x, y]` of each dot, row by row.
 */
export function gridPoints(width, height, { columns = 4, rows = 4, margin = 0.2 } = {}) {
   const points = [];
   for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
         points.push([
            width * (margin + (1 - 2 * margin) * column / (columns - 1)),
            height * (margin + (1 - 2 * margin) * row / (rows - 1)),
         ]);
      }
   }
   return points;
}

/**
 * Finds the dot of the projector in the image of the webcam. The function
 * compares a frame with the dot and a frame without it. The dot is where
 * the image became lighter. Its position is the centre of the light, thus
 * it is exact to less than a pixel.
 * @param {Uint8ClampedArray} on RGBA pixels of the frame with the dot.
 * @param {Uint8ClampedArray} off RGBA pixels of the frame without the dot.
 * @param {number} width Width of the frames.
 * @param {number} height Height of the frames.
 * @param {object} [options] Limits of the search.
 * @param {number} [options.minimum=24] Smallest increase of the brightness, 0 to 255, that is a dot.
 * @returns {?{x: number, y: number, strength: number}} Centre of the dot and its increase of brightness. Null if the frames show no dot, or light in more than one place.
 */
export function findSpot(on, off, width, height, { minimum = 24 } = {}) {
   const rise = new Float32Array(width * height);
   let peak = 0;
   let peakIndex = -1;
   for (let i = 0; i < rise.length; i += 1) {
      const p = i * 4;
      const value = 0.2126 * (on[p] - off[p]) + 0.7152 * (on[p + 1] - off[p + 1]) + 0.0722 * (on[p + 2] - off[p + 2]);
      rise[i] = value;
      if (value > peak) {
         peak = value;
         peakIndex = i;
      }
   }
   if (peak < minimum) return null;

   const threshold = peak / 2;
   const px = peakIndex % width;
   const py = Math.floor(peakIndex / width);
   const reach = Math.max(6, Math.round(width * 0.04));
   let weight = 0;
   let sumX = 0;
   let sumY = 0;
   let inside = 0;
   let outside = 0;
   for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
         const value = rise[y * width + x];
         if (value <= threshold) continue;
         if (Math.abs(x - px) > reach || Math.abs(y - py) > reach) {
            outside += 1;
            continue;
         }
         inside += 1;
         weight += value - threshold;
         sumX += (x + 0.5) * (value - threshold);
         sumY += (y + 0.5) * (value - threshold);
      }
   }
   // Light far from the peak is a change of the scene, not one dot.
   if (!weight || outside > inside) return null;
   return { x: sumX / weight, y: sumY / weight, strength: peak };
}
