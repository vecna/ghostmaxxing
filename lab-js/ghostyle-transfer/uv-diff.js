/**
 * @module ghostyle-transfer/uv-diff
 * @description Puts the clean photo and the painted photo on the same UV map
 * and measures how much each point of the face changed. The 468 points of
 * the MediaPipe mesh give the position: a point of the face has the same UV
 * coordinate in the two photos, also when the pose or the framing changes.
 * The module has no side effects at load and runs in Node for the unit tests.
 */
import { paintableTriangles } from '../face-paint-mesh.mjs';
import { SRGB_TO_LINEAR, linearToOklab } from './palette.js';

/** Side of the UV grid of the comparison, in samples. */
export const TRANSFER_TEXTURE_SIZE = 384;

/**
 * Search distance, as a fraction of the UV map. The two meshes do not agree
 * exactly. A painted sample is compared with each clean sample within this
 * distance, and the smallest difference is its score.
 */
export const SEARCH_RADIUS = 0.011;

// A triangle that the photo shows smaller than this share of the median
// triangle is at a steep angle to the camera. Its colours are stretched
// and mixed with hair or background, thus the tool does not compare it.
const STEEP_SHARE = 0.15;
// Two adjacent samples are the same surface when the sum of their L, a
// and b differences is below this.
const SAME_SURFACE = 0.1;
// Largest correction of the light between the two photos: a gain of each
// colour channel from 1 / 1.8 to 1.8.
const MAX_LIGHT_GAIN = 1.8;
// Largest correction of the contrast: a gamma from 1 / 1.3 to 1.3.
const MAX_LIGHT_GAMMA = 1.3;
// Number of histogram bins on each side of zero for the light estimate.
const LIGHT_BINS = 24;
// Side of a block of samples for the light estimate.
const LIGHT_BLOCK = 8;

// Weight of the lightness in a colour difference. Light changes the
// lightness of the skin more than its hue.
const LIGHTNESS_WEIGHT = 0.7;

/**
 * A source photo and the mesh predicted on that photo.
 * @typedef {object} TransferFrame
 * @property {ImageData} pixels RGBA source pixels.
 * @property {Array.<{x: number, y: number}>} mesh Landmarks normalized to the source dimensions.
 */

/**
 * Rasterizes the mesh in UV space and reads the colour of the photo at each
 * covered sample, with the same barycentric coordinates. Triangles that
 * face away from the camera or are at a steep angle to it are omitted. The
 * triangles that close the eyes and the mouth are omitted too: a Ghostyle
 * does not paint them.
 * @param {TransferFrame} frame Source photo and landmark geometry.
 * @param {object} atlas Canonical UV positions and triangle indices.
 * @param {number} size Width and height of the UV sample grid.
 * @returns {{rgb: Uint8ClampedArray, valid: Uint8Array}} Aligned samples and coverage.
 */
export function sampleUv({ pixels, mesh }, { uv, triangles }, size) {
   const rgb = new Uint8ClampedArray(size * size * 3);
   const valid = new Uint8Array(size * size);
   const { width, height, data } = pixels;
   const projected = mesh.map(p => [p.x * width - 0.5, p.y * height - 0.5]);
   const signedArea = ([a, b, c]) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
   const geometry = paintableTriangles(triangles).map(indices => {
      const points = indices.map(index => uv[index]?.map(value => value * size));
      const source = indices.map(index => projected[index]);
      if (!points.every(Boolean) || !source.every(Boolean)) return null;
      const area = signedArea(points);
      const projectedArea = signedArea(source);
      if (!Number.isFinite(projectedArea) || Math.abs(projectedArea) < 1e-6 || Math.abs(area) < 1e-6) return null;
      return { points, source, area, orientation: Math.sign(area * projectedArea), scale: Math.abs(projectedArea / area) };
   }).filter(Boolean);
   const orientation = Math.sign(geometry.reduce((sum, triangle) => sum + triangle.orientation, 0));
   const steep = STEEP_SHARE * median(Float32Array.from(geometry, triangle => triangle.scale));

   for (const { points: [a, b, c], source: [p, q, r], area, orientation: facing, scale } of geometry) {
      if (facing !== orientation || scale < steep) continue;
      const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const right = Math.min(size - 1, Math.floor(Math.max(a[0], b[0], c[0])));
      const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const bottom = Math.min(size - 1, Math.floor(Math.max(a[1], b[1], c[1])));
      for (let y = top; y <= bottom; y += 1) {
         for (let x = left; x <= right; x += 1) {
            const dx = x + 0.5 - a[0];
            const dy = y + 0.5 - a[1];
            const v = (dx * (c[1] - a[1]) - dy * (c[0] - a[0])) / area;
            const w = ((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / area;
            const u = 1 - v - w;
            if (u < -1e-8 || v < -1e-8 || w < -1e-8) continue;
            const sx = u * p[0] + v * q[0] + w * r[0];
            const sy = u * p[1] + v * q[1] + w * r[1];
            if (sx < 0 || sx > width - 1 || sy < 0 || sy > height - 1) continue;
            // Bilinear read: the same UV position falls between different
            // pixels in the two photos.
            const x0 = Math.floor(sx);
            const y0 = Math.floor(sy);
            const x1 = Math.min(x0 + 1, width - 1);
            const y1 = Math.min(y0 + 1, height - 1);
            const fx = sx - x0;
            const fy = sy - y0;
            const i00 = 4 * (y0 * width + x0);
            const i10 = 4 * (y0 * width + x1);
            const i01 = 4 * (y1 * width + x0);
            const i11 = 4 * (y1 * width + x1);
            const w00 = (1 - fx) * (1 - fy);
            const w10 = fx * (1 - fy);
            const w01 = (1 - fx) * fy;
            const w11 = fx * fy;
            // A transparent pixel has no colour to compare.
            if (data[i00 + 3] * w00 + data[i10 + 3] * w10 + data[i01 + 3] * w01 + data[i11 + 3] * w11 < 254) continue;
            const index = y * size + x;
            for (let channel = 0; channel < 3; channel += 1) {
               rgb[index * 3 + channel] = data[i00 + channel] * w00 + data[i10 + channel] * w10
                  + data[i01 + channel] * w01 + data[i11 + channel] * w11;
            }
            valid[index] = 1;
         }
      }
   }
   return { rgb, valid };
}

/**
 * Converts the samples to OKLab and smooths them with a 3 × 3 mean over the
 * covered samples. The mean removes the noise of the sensor and of the JPEG
 * compression before the comparison. A neighbour with a very different
 * colour is not in the mean, thus the edge of a paint area stays sharp.
 * @param {Uint8ClampedArray} rgb RGB samples.
 * @param {Uint8Array} valid Coverage of the samples.
 * @param {number} size Side of the grid.
 * @param {LightCurve[]} [light] Light of this photo relative to the other. The function removes it.
 * @returns {Float32Array} Smoothed L, a and b for each sample.
 */
function smoothLab(rgb, valid, size, light) {
   // One table for each channel: the linear value in the light of the other photo.
   const tables = [0, 1, 2].map(channel => Float64Array.from(SRGB_TO_LINEAR, value => {
      if (!light) return value;
      const { gain, gamma } = light[channel];
      return Math.min(1, (value / gain) ** (1 / gamma));
   }));
   const raw = new Float32Array(size * size * 3);
   for (let i = 0; i < valid.length; i += 1) {
      if (!valid[i]) continue;
      raw.set(linearToOklab(tables[0][rgb[i * 3]], tables[1][rgb[i * 3 + 1]], tables[2][rgb[i * 3 + 2]]), i * 3);
   }
   const lab = new Float32Array(raw.length);
   for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
         const index = y * size + x;
         if (!valid[index]) continue;
         let L = 0;
         let a = 0;
         let b = 0;
         let count = 0;
         for (let ny = Math.max(0, y - 1); ny <= Math.min(size - 1, y + 1); ny += 1) {
            for (let nx = Math.max(0, x - 1); nx <= Math.min(size - 1, x + 1); nx += 1) {
               const neighbour = ny * size + nx;
               if (!valid[neighbour]) continue;
               const nL = raw[neighbour * 3];
               const na = raw[neighbour * 3 + 1];
               const nb = raw[neighbour * 3 + 2];
               // A neighbour of a different colour is across an edge.
               if (Math.abs(nL - raw[index * 3]) + Math.abs(na - raw[index * 3 + 1]) + Math.abs(nb - raw[index * 3 + 2]) > SAME_SURFACE) continue;
               L += nL;
               a += na;
               b += nb;
               count += 1;
            }
         }
         lab[index * 3] = L / count;
         lab[index * 3 + 1] = a / count;
         lab[index * 3 + 2] = b / count;
      }
   }
   return lab;
}

/**
 * Returns the median of a list of numbers. A median is less influenced by a
 * painted area than a mean.
 * @param {Float32Array} values The numbers. The function sorts this array.
 * @returns {number} The lower median, or 0 for an empty list.
 */
export function median(values) {
   if (!values.length) return 0;
   values.sort();
   return values[Math.floor((values.length - 1) / 2)];
}

/**
 * Finds the most frequent value of a list, in a range around zero. A value
 * near zero counts more.
 * @param {Float32Array} values The values. NaN is not counted.
 * @param {number} limit The range is from `-limit` to `limit`.
 * @returns {{mode: number, width: number}} Centre of the most frequent bin, and the width of a bin.
 */
function frequentValue(values, limit) {
   const bins = 2 * LIGHT_BINS + 1;
   const histogram = new Float32Array(bins);
   for (const value of values) {
      const position = Math.round(value / limit * LIGHT_BINS) + LIGHT_BINS;
      if (position >= 0 && position < bins) histogram[position] += 1;
   }
   let mode = LIGHT_BINS;
   let most = -1;
   for (let position = 1; position < bins - 1; position += 1) {
      const offset = (position - LIGHT_BINS) / LIGHT_BINS;
      const count = (histogram[position - 1] + 2 * histogram[position] + histogram[position + 1])
         * Math.exp(-offset * offset * 8);
      if (count > most) {
         most = count;
         mode = position;
      }
   }
   return { mode: (mode - LIGHT_BINS) / LIGHT_BINS * limit, width: limit / LIGHT_BINS };
}

/**
 * The light of the painted photo relative to the clean photo, for one
 * colour channel: `painted = gain × clean ^ gamma`, on linear values.
 * @typedef {object} LightCurve
 * @property {number} gain Exposure or white balance. 1 is no change.
 * @property {number} gamma Contrast. 1 is no change.
 */

/**
 * Estimates the light of the painted photo relative to the clean photo,
 * for each of red, green and blue. A different exposure, white balance or
 * contrast changes the colour of bare skin by the same rule at each
 * sample. Paint changes it by a different ratio for each paint. The most
 * frequent ratio is thus the one of the light. A ratio near 1 counts more,
 * because the guide asks for the same light in the two photos. The
 * samples near that ratio then give the gain and the gamma: the
 * function compares the dark half of them with the light half. The
 * function reads means of blocks of samples, not single samples.
 * @param {Uint8ClampedArray} cleanRgb RGB samples of the clean photo.
 * @param {Uint8ClampedArray} paintedRgb RGB samples of the painted photo.
 * @param {Uint8Array} valid Samples that the two photos share.
 * @returns {LightCurve[]} The curve of red, green and blue.
 */
export function lightCurves(cleanRgb, paintedRgb, valid) {
   const limit = Math.log(MAX_LIGHT_GAIN);
   const size = Math.round(Math.sqrt(valid.length));
   const blocks = Math.ceil(size / LIGHT_BLOCK);
   // The mean of a block of samples has little sensor noise. The noise of
   // one dark sample is larger than the change of the light.
   const sums = [cleanRgb, paintedRgb].map(() => new Float64Array(blocks * blocks * 3));
   const counts = new Uint16Array(blocks * blocks);
   for (let i = 0; i < valid.length; i += 1) {
      if (!valid[i]) continue;
      const block = Math.floor(Math.floor(i / size) / LIGHT_BLOCK) * blocks + Math.floor(i % size / LIGHT_BLOCK);
      counts[block] += 1;
      for (let channel = 0; channel < 3; channel += 1) {
         sums[0][block * 3 + channel] += SRGB_TO_LINEAR[cleanRgb[i * 3 + channel]];
         sums[1][block * 3 + channel] += SRGB_TO_LINEAR[paintedRgb[i * 3 + channel]];
      }
   }
   const full = LIGHT_BLOCK * LIGHT_BLOCK * 0.75;
   // A very dark or a clipped block has no reliable ratio.
   const usable = value => value >= 0.005 && value <= 0.9;
   const mean = (photo, block, channel) => sums[photo][block * 3 + channel] / counts[block];
   const luma = (photo, block) => 0.2126 * mean(photo, block, 0) + 0.7152 * mean(photo, block, 1) + 0.0722 * mean(photo, block, 2);

   // First the brightness, then each channel among the blocks that agree
   // on the brightness. The three channels thus describe the same blocks.
   const brightness = new Float32Array(counts.length).fill(NaN);
   let count = 0;
   for (let block = 0; block < counts.length; block += 1) {
      if (counts[block] < full) continue;
      count += 1;
      if (usable(luma(0, block)) && usable(luma(1, block))) brightness[block] = Math.log(luma(1, block) / luma(0, block));
   }
   const bright = frequentValue(brightness, limit);
   const agree = block => Math.abs(brightness[block] - bright.mode) <= 2.5 * bright.width;

   return [0, 1, 2].map(channel => {
      const before = new Float32Array(counts.length).fill(NaN);
      const ratios = new Float32Array(counts.length).fill(NaN);
      for (let block = 0; block < counts.length; block += 1) {
         if (!agree(block)) continue;
         const clean = mean(0, block, channel);
         const painted = mean(1, block, channel);
         if (!usable(clean) || !usable(painted)) continue;
         before[block] = Math.log(clean);
         ratios[block] = Math.log(painted / clean);
      }
      const { mode, width } = frequentValue(ratios, limit);
      const near = [];
      for (let i = 0; i < ratios.length; i += 1) {
         if (Math.abs(ratios[i] - mode) <= 2.5 * width) near.push(i);
      }
      if (near.length < Math.max(8, count * 0.05)) return { gain: 1, gamma: 1 };
      near.sort((p, q) => before[p] - before[q]);
      const half = near.length >> 1;
      const centre = (list, values) => median(Float32Array.from(list, i => values[i]));
      const dark = near.slice(0, half);
      const light = near.slice(half);
      const x0 = centre(dark, before);
      const x1 = centre(light, before);
      const y0 = x0 + centre(dark, ratios);
      const y1 = x1 + centre(light, ratios);
      // Without a range of tones there is no slope to measure.
      const gamma = x1 - x0 > 0.3 ? Math.max(1 / MAX_LIGHT_GAMMA, Math.min(MAX_LIGHT_GAMMA, (y1 - y0) / (x1 - x0))) : 1;
      const offset = (y0 + y1) / 2 - gamma * (x0 + x1) / 2;
      return { gain: Math.exp(Math.max(-limit, Math.min(limit, offset))), gamma };
   });
}

/**
 * The result of the comparison of two photos.
 * @typedef {object} TransferEvidence
 * @property {number} size Side of the UV grid.
 * @property {Float32Array} scores Colour difference of each sample, in OKLab units. 0 where the photos do not overlap.
 * @property {Float32Array} lab Smoothed OKLab colour of the painted photo, in its own light.
 * @property {Uint8ClampedArray} rgb RGB colour of the painted photo.
 * @property {Uint8Array} valid 1 where the two photos show the same point of the face.
 * @property {number} coverage Number of samples that the two photos share.
 * @property {LightCurve[]} light Light of the painted photo relative to the clean photo, for red, green and blue.
 */

/**
 * Compares the two photos on the face surface that both show.
 *
 * The function first gives the painted photo the light of the clean photo
 * (see `lightCurves`), thus a different exposure, white balance or contrast
 * is not paint. The `lab` colours of the result do not have this
 * correction: the Ghostyle has the colours that the painted photo shows. The score of a painted
 * sample is then its distance from the most similar clean sample within
 * `SEARCH_RADIUS`. A skin detail that the two meshes put at slightly
 * different positions, such as a mole or the edge of an eyebrow, thus gets
 * a low score. The scores do not depend on the sensitivity: the slider
 * reads the same evidence again.
 * @param {TransferFrame} clean Clean source.
 * @param {TransferFrame} painted Painted source of the same face.
 * @param {object} atlas Canonical UV geometry.
 * @param {number} [size=384] UV grid size.
 * @returns {TransferEvidence} Difference evidence.
 */
export function compareFaces(clean, painted, atlas, size = TRANSFER_TEXTURE_SIZE) {
   const before = sampleUv(clean, atlas, size);
   const after = sampleUv(painted, atlas, size);
   const valid = new Uint8Array(size * size);
   let coverage = 0;
   for (let i = 0; i < valid.length; i += 1) {
      valid[i] = before.valid[i] & after.valid[i];
      coverage += valid[i];
   }
   const scores = new Float32Array(size * size);
   const light = lightCurves(before.rgb, after.rgb, valid);
   const lab = smoothLab(after.rgb, after.valid, size);
   if (!coverage) return { size, scores, lab, rgb: after.rgb, valid, coverage, light };
   const matched = smoothLab(after.rgb, after.valid, size, light);
   const cleanLab = smoothLab(before.rgb, before.valid, size);

   const radius = Math.max(1, Math.round(SEARCH_RADIUS * size));
   const weight = LIGHTNESS_WEIGHT * LIGHTNESS_WEIGHT;
   for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
         const index = y * size + x;
         if (!valid[index]) continue;
         const L = matched[index * 3];
         const a = matched[index * 3 + 1];
         const b = matched[index * 3 + 2];
         let best = Infinity;
         for (let ny = Math.max(0, y - radius); ny <= Math.min(size - 1, y + radius); ny += 1) {
            for (let nx = Math.max(0, x - radius); nx <= Math.min(size - 1, x + radius); nx += 1) {
               const neighbour = ny * size + nx;
               if (!before.valid[neighbour]) continue;
               const dL = L - cleanLab[neighbour * 3];
               const da = a - cleanLab[neighbour * 3 + 1];
               const db = b - cleanLab[neighbour * 3 + 2];
               const distance = weight * dL * dL + da * da + db * db;
               if (distance < best) best = distance;
            }
         }
         scores[index] = Math.sqrt(best);
      }
   }
   return { size, scores, lab, rgb: after.rgb, valid, coverage, light };
}
