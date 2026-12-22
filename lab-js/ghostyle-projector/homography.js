/**
 * @module ghostyle-projector/homography
 * @description Finds the homography between the image of the webcam and the
 * image of the projector. A homography is a 3 × 3 matrix that moves each
 * point of one flat image to its position in a different flat image. The
 * module has no side effects at load and runs in Node for the unit tests.
 */

/**
 * A point seen in two images.
 * @typedef {object} PointPair
 * @property {number[]} from `[x, y]` in the first image.
 * @property {number[]} to `[x, y]` of the same point in the second image.
 */

/**
 * Moves a list of points to have their centre at zero and a mean distance of
 * √2 from it. The fit is exact to more digits with such points.
 * @param {number[][]} points The points.
 * @returns {{scale: number, cx: number, cy: number}} The move: `(p - c) × scale`.
 */
function normalization(points) {
   const cx = points.reduce((sum, point) => sum + point[0], 0) / points.length;
   const cy = points.reduce((sum, point) => sum + point[1], 0) / points.length;
   const spread = points.reduce((sum, point) => sum + Math.hypot(point[0] - cx, point[1] - cy), 0) / points.length;
   return { scale: spread > 0 ? Math.SQRT2 / spread : 1, cx, cy };
}

/**
 * Solves a linear system with Gaussian elimination and partial pivoting.
 * @param {number[][]} a Square matrix. The function changes it.
 * @param {number[]} b Right side. The function changes it.
 * @returns {?number[]} The solution, or null if the matrix is singular.
 */
function solve(a, b) {
   const n = b.length;
   for (let column = 0; column < n; column += 1) {
      let pivot = column;
      for (let row = column + 1; row < n; row += 1) {
         if (Math.abs(a[row][column]) > Math.abs(a[pivot][column])) pivot = row;
      }
      if (Math.abs(a[pivot][column]) < 1e-9) return null;
      [a[column], a[pivot]] = [a[pivot], a[column]];
      [b[column], b[pivot]] = [b[pivot], b[column]];
      for (let row = column + 1; row < n; row += 1) {
         const factor = a[row][column] / a[column][column];
         for (let k = column; k < n; k += 1) a[row][k] -= factor * a[column][k];
         b[row] -= factor * b[column];
      }
   }
   const x = new Array(n);
   for (let row = n - 1; row >= 0; row -= 1) {
      let sum = b[row];
      for (let k = row + 1; k < n; k += 1) sum -= a[row][k] * x[k];
      x[row] = sum / a[row][row];
   }
   return x;
}

/** Multiplies two 3 × 3 matrices given as 9 numbers, row by row. */
const multiply = (p, q) => Array.from({ length: 9 }, (_, i) => (
   p[3 * Math.floor(i / 3)] * q[i % 3] + p[3 * Math.floor(i / 3) + 1] * q[3 + i % 3] + p[3 * Math.floor(i / 3) + 2] * q[6 + i % 3]
));

/**
 * Finds the homography that best moves each `from` point to its `to` point,
 * with the least squares method.
 * @param {PointPair[]} pairs Four pairs or more. Three points on one line are not sufficient.
 * @returns {?number[]} The matrix as 9 numbers, row by row, with the last number equal to 1. Null if the pairs do not define a homography.
 */
export function fitHomography(pairs) {
   if (pairs.length < 4) return null;
   const source = normalization(pairs.map(pair => pair.from));
   const target = normalization(pairs.map(pair => pair.to));
   // Normal equations of the 8 unknown numbers of the matrix.
   const ata = Array.from({ length: 8 }, () => new Array(8).fill(0));
   const atb = new Array(8).fill(0);
   for (const { from, to } of pairs) {
      const x = (from[0] - source.cx) * source.scale;
      const y = (from[1] - source.cy) * source.scale;
      const u = (to[0] - target.cx) * target.scale;
      const v = (to[1] - target.cy) * target.scale;
      for (const [row, value] of [[[x, y, 1, 0, 0, 0, -u * x, -u * y], u], [[0, 0, 0, x, y, 1, -v * x, -v * y], v]]) {
         for (let i = 0; i < 8; i += 1) {
            atb[i] += row[i] * value;
            for (let j = 0; j < 8; j += 1) ata[i][j] += row[i] * row[j];
         }
      }
   }
   const h = solve(ata, atb);
   if (!h) return null;
   const before = [source.scale, 0, -source.cx * source.scale, 0, source.scale, -source.cy * source.scale, 0, 0, 1];
   const after = [1 / target.scale, 0, target.cx, 0, 1 / target.scale, target.cy, 0, 0, 1];
   const matrix = multiply(after, multiply([...h, 1], before));
   if (Math.abs(matrix[8]) < 1e-12) return null;
   return matrix.map(value => value / matrix[8]);
}

/**
 * Moves one point with a homography.
 * @param {number[]} matrix The 9 numbers of the homography.
 * @param {number} x X in the first image.
 * @param {number} y Y in the first image.
 * @returns {number[]} `[x, y]` in the second image.
 */
export function applyHomography(matrix, x, y) {
   const w = matrix[6] * x + matrix[7] * y + matrix[8];
   return [(matrix[0] * x + matrix[1] * y + matrix[2]) / w, (matrix[3] * x + matrix[4] * y + matrix[5]) / w];
}

/**
 * Fits a homography, then removes the pairs that it moves far from their
 * target, and fits again. One bad dot, such as a reflection that the webcam
 * took for a dot, thus does not move the result. The function repeats the
 * two steps, because the first fit also moves the good pairs.
 * @param {PointPair[]} pairs Four pairs or more.
 * @returns {?{matrix: number[], used: number, error: number}} The homography, the number of pairs in the last fit, and the mean distance between the moved points and their targets, in units of the second image. Null if there is no fit.
 */
export function fitRobust(pairs) {
   let kept = pairs;
   let matrix = fitHomography(kept);
   if (!matrix) return null;
   const distance = ({ from, to }) => {
      const [x, y] = applyHomography(matrix, from[0], from[1]);
      return Math.hypot(x - to[0], y - to[1]);
   };
   for (let round = 0; round < 4 && pairs.length >= 6; round += 1) {
      const distances = pairs.map(distance);
      const sorted = [...distances].sort((a, b) => a - b);
      const limit = Math.max(2, 3 * sorted[Math.floor((sorted.length - 1) / 2)]);
      const inliers = pairs.filter((_, i) => distances[i] <= limit);
      if (inliers.length < 4 || (inliers.length === kept.length && inliers.every((pair, i) => pair === kept[i]))) break;
      const again = fitHomography(inliers);
      if (!again) break;
      kept = inliers;
      matrix = again;
   }
   return { matrix, used: kept.length, error: kept.reduce((sum, pair) => sum + distance(pair), 0) / kept.length };
}
