/**
 * @module ghostyle-transfer/regions
 * @description Decides which samples of the UV map are paint and gives each
 * of them one of the 64 colours of the list. The input is the evidence of
 * `compareFaces`. The module has no side effects at load and runs in Node
 * for the unit tests.
 */
import { PALETTE, PALETTE_LAB, PALETTE_SIZE, nearestPaletteIndex } from './palette.js';

/** Label of a sample that is not paint. */
export const NO_PAINT = 255;

// Two groups of samples are one paint when their mean colours are nearer
// than this. The unit is the one of `shadeDistance`.
const SAME_PAINT = 0.06;
const LIGHTNESS_WEIGHT = 0.25;
// Below this lightness the chroma of a sample is noise.
const DARKEST = 0.35;
// Two colours of the list are near shades when they are nearer than this.
const NEAR_SHADE = 0.065;
// See shadeWeight. With 20, a tint counts about two times a grey of the same area.
const CHROMA_BONUS = 20;
// A weak sample is paint only near a strong sample: see changedMask.
const WEAK_SHARE = 0.6;
const EDGE_REACH = 3;

// Width of the edge of a paint area where the photo mixes paint and skin, in samples.
const EDGE_WIDTH = 2;

const DX = [1, 0, -1, 0, 1, 1, -1, -1];
const DY = [0, 1, 0, -1, 1, -1, 1, -1];

/**
 * Converts the slider value to the smallest colour difference that counts
 * as paint. The scale is exponential: one step changes the result by the
 * same proportion at each position of the slider.
 * @param {number} sensitivity Slider value from 0 to 100.
 * @returns {number} Threshold in OKLab units, from 0.15 (at 0) to 0.015 (at 100).
 */
export function paintThreshold(sensitivity) {
   return 0.15 * 0.1 ** (Math.max(0, Math.min(100, sensitivity)) / 100);
}

/**
 * Marks the samples that changed. A sample above the threshold is a seed.
 * A sample above 60% of the threshold is paint when it is `EDGE_REACH`
 * samples or less from a seed, along a chain of such samples. The soft
 * edge of a brush stroke thus stays with the stroke. A weak change far
 * from a seed, such as a small difference of the light on a cheek, does
 * not become paint.
 * @param {Float32Array} scores Colour difference of each sample.
 * @param {number} size Side of the grid.
 * @param {number} threshold Difference of a seed.
 * @returns {Uint8Array} 1 for paint.
 */
function changedMask(scores, size, threshold) {
   const weak = threshold * WEAK_SHARE;
   const mask = new Uint8Array(scores.length);
   let front = [];
   for (let i = 0; i < scores.length; i += 1) {
      if (scores[i] > threshold) {
         mask[i] = 1;
         front.push(i);
      }
   }
   for (let step = 0; step < EDGE_REACH && front.length; step += 1) {
      const next = [];
      for (const index of front) {
         const x = index % size;
         const y = Math.floor(index / size);
         for (let d = 0; d < 8; d += 1) {
            const nx = x + DX[d];
            const ny = y + DY[d];
            if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
            const neighbour = ny * size + nx;
            if (mask[neighbour] || scores[neighbour] <= weak) continue;
            mask[neighbour] = 1;
            next.push(neighbour);
         }
      }
      front = next;
   }
   return mask;
}

/**
 * Gives each paint sample one of the 64 colours. A sample at the edge of a
 * paint area shows a mix of paint and skin. The function thus reads the
 * colour only from the core: the samples that are `EDGE_WIDTH` or more
 * from the skin. Each edge sample then takes the colour of the nearest
 * core sample. A stroke too thin to have a core keeps its own colours.
 * @param {Uint8Array} mask 1 for paint.
 * @param {Float32Array} lab OKLab colour of each sample.
 * @param {number} size Side of the grid.
 * @returns {Uint8Array} Colour index of each sample, or `NO_PAINT`.
 */
function labelPaint(mask, lab, size) {
   let core = mask;
   for (let step = 0; step < EDGE_WIDTH; step += 1) {
      const next = new Uint8Array(core.length);
      for (let y = 1; y < size - 1; y += 1) {
         for (let x = 1; x < size - 1; x += 1) {
            const i = y * size + x;
            next[i] = core[i] & core[i - 1] & core[i + 1] & core[i - size] & core[i + size];
         }
      }
      core = next;
   }
   const labels = new Uint8Array(mask.length).fill(NO_PAINT);
   const queue = new Uint32Array(mask.length);
   const nearest = i => nearestPaletteIndex(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]);
   let end = 0;
   for (let i = 0; i < mask.length; i += 1) {
      if (!core[i]) continue;
      labels[i] = nearest(i);
      queue[end++] = i;
   }
   for (let i = 0; i < end; i += 1) {
      const x = queue[i] % size;
      const y = Math.floor(queue[i] / size);
      for (let d = 0; d < 8; d += 1) {
         const nx = x + DX[d];
         const ny = y + DY[d];
         if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
         const neighbour = ny * size + nx;
         if (!mask[neighbour] || labels[neighbour] !== NO_PAINT) continue;
         labels[neighbour] = labels[queue[i]];
         queue[end++] = neighbour;
      }
   }
   for (let i = 0; i < mask.length; i += 1) {
      if (mask[i] && labels[i] === NO_PAINT) labels[i] = nearest(i);
   }
   return labels;
}

/**
 * Measures how different two colours are as shades of one paint. Shadow
 * makes a paint darker and reduces its chroma by the same proportion. The
 * function thus compares the chroma divided by the lightness, and gives
 * the lightness a small weight. A vivid red and a deep red are near. A
 * grey and a muted red are not.
 * @param {ArrayLike<number>} p OKLab colour.
 * @param {ArrayLike<number>} q OKLab colour.
 * @returns {number} Distance without a unit. 0 is the same shade.
 */
export function shadeDistance(p, q) {
   const ps = 1 / Math.max(p[0], DARKEST);
   const qs = 1 / Math.max(q[0], DARKEST);
   return Math.hypot(LIGHTNESS_WEIGHT * (p[0] - q[0]), p[1] * ps - q[1] * qs, p[2] * ps - q[2] * qs);
}

const paletteLab = index => PALETTE_LAB.subarray(index * 3, index * 3 + 3);

/**
 * Gives the weight of an area in a choice between two shades. Shadow, and
 * the mix with skin at the edge of a stroke, reduce the chroma of a paint.
 * The more chromatic shade is thus nearer to the paint, and its area
 * counts more.
 * @param {number} area Number of samples.
 * @param {ArrayLike<number>} colour OKLab colour of the area.
 * @returns {number} Weighted area.
 */
function shadeWeight(area, colour) {
   return area * (1 + CHROMA_BONUS * Math.hypot(colour[1], colour[2]) / Math.max(colour[0], DARKEST));
}

/**
 * Joins the colours of the list that show the same paint in the whole
 * photo. Light and shadow put one paint in two or three adjacent colours.
 * The function reads the colours from the largest area to the smallest. A
 * colour joins the nearest colour of more weight (see `shadeWeight`) if their mean sample colours are
 * nearer than `SAME_PAINT`. The larger colour gives its name to the group.
 * @param {Uint8Array} labels Colour index of each sample, or `NO_PAINT`. The function replaces the indices.
 * @param {Float32Array} lab OKLab colour of each sample.
 */
function joinShades(labels, lab) {
   const groups = Array.from({ length: PALETTE_SIZE }, (_, index) => ({ index, count: 0, mean: [0, 0, 0] }));
   for (let i = 0; i < labels.length; i += 1) {
      if (labels[i] === NO_PAINT) continue;
      const group = groups[labels[i]];
      group.count += 1;
      for (let c = 0; c < 3; c += 1) group.mean[c] += lab[i * 3 + c];
   }
   const replace = Uint8Array.from(groups, group => group.index);
   const leaders = [];
   const live = groups.filter(group => group.count);
   for (const group of live) {
      group.mean = group.mean.map(value => value / group.count);
      group.weight = shadeWeight(group.count, group.mean);
   }
   for (const group of live.sort((p, q) => q.weight - p.weight || p.index - q.index)) {
      let best = SAME_PAINT;
      let leader = null;
      for (const candidate of leaders) {
         const distance = shadeDistance(group.mean, candidate.mean);
         if (distance < best) {
            best = distance;
            leader = candidate;
         }
      }
      if (leader) replace[group.index] = leader.index;
      else leaders.push(group);
   }
   for (let i = 0; i < labels.length; i += 1) {
      if (labels[i] !== NO_PAINT) labels[i] = replace[labels[i]];
   }
}

/**
 * Gives each paint sample the colour that most of its 8 neighbours have.
 * This removes single samples of a different colour inside an area.
 * @param {Uint8Array} labels Colour index of each sample, or `NO_PAINT`.
 * @param {number} size Side of the grid.
 * @returns {Uint8Array} New labels. The paint area does not change.
 */
function majority(labels, size) {
   const out = Uint8Array.from(labels);
   const votes = new Uint8Array(PALETTE_SIZE);
   for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
         const index = y * size + x;
         if (labels[index] === NO_PAINT) continue;
         votes.fill(0);
         votes[labels[index]] = 1;
         let winner = labels[index];
         for (let d = 0; d < 8; d += 1) {
            const nx = x + DX[d];
            const ny = y + DY[d];
            if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
            const label = labels[ny * size + nx];
            if (label === NO_PAINT) continue;
            votes[label] += 1;
            if (votes[label] > votes[winner]) winner = label;
         }
         out[index] = winner;
      }
   }
   return out;
}

/**
 * Cleans the map of the paint areas, one connected area at a time.
 *
 * An area smaller than `minArea` is too small to be a brush stroke. If it
 * touches a different paint, it takes the colour of that paint. If it has
 * skin on all sides, the function removes it.
 *
 * A larger area takes the colour of an area that it touches when the two
 * colours are near shades (`NEAR_SHADE`) and the other colour has more
 * weight on the face (see `shadeWeight`). A stroke that goes from light into shadow thus keeps one
 * colour.
 * @param {Uint8Array} labels Colour index of each sample, or `NO_PAINT`. The function changes it.
 * @param {number} size Side of the grid.
 * @param {number} minArea Smallest area that stays, in samples.
 * @returns {boolean} True if an area changed.
 */
function cleanAreas(labels, size, minArea) {
   const totals = new Float64Array(PALETTE_SIZE);
   for (const label of labels) {
      if (label !== NO_PAINT) totals[label] += 1;
   }
   totals.forEach((area, index) => { totals[index] = shadeWeight(area, paletteLab(index)); });
   const seen = new Uint8Array(labels.length);
   const queue = new Uint32Array(labels.length);
   const votes = new Uint32Array(PALETTE_SIZE);
   const changes = [];
   for (let seed = 0; seed < labels.length; seed += 1) {
      if (seen[seed] || labels[seed] === NO_PAINT) continue;
      const label = labels[seed];
      votes.fill(0);
      queue[0] = seed;
      seen[seed] = 1;
      let end = 1;
      for (let i = 0; i < end; i += 1) {
         const x = queue[i] % size;
         const y = Math.floor(queue[i] / size);
         for (let d = 0; d < 4; d += 1) {
            const nx = x + DX[d];
            const ny = y + DY[d];
            if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
            const neighbour = ny * size + nx;
            if (labels[neighbour] === label) {
               if (seen[neighbour]) continue;
               seen[neighbour] = 1;
               queue[end++] = neighbour;
            } else if (labels[neighbour] !== NO_PAINT) {
               votes[labels[neighbour]] += 1;
            }
         }
      }
      let winner = NO_PAINT;
      let most = 0;
      for (let index = 0; index < PALETTE_SIZE; index += 1) {
         if (!votes[index]) continue;
         const near = shadeDistance(paletteLab(label), paletteLab(index)) <= NEAR_SHADE && totals[index] > totals[label] && votes[index] >= 3;
         if ((end < minArea || near) && votes[index] > most) {
            most = votes[index];
            winner = index;
         }
      }
      if (end < minArea || winner !== NO_PAINT) changes.push([queue.slice(0, end), winner]);
   }
   for (const [samples, winner] of changes) {
      for (const sample of samples) labels[sample] = winner;
   }
   return changes.length > 0;
}

/**
 * One colour that the tool found in the painted photo.
 * @typedef {object} TransferColour
 * @property {number} index Index in `PALETTE`.
 * @property {string} hex The colour as `#rrggbb`.
 * @property {number} area Number of UV samples with this colour.
 */

/**
 * Finds the paint in the evidence of two photos.
 *
 * The steps: mark the changed samples, give each one the nearest colour of
 * the 64, join the colours that show the same paint, then clean the map.
 * The result has few colours, and each colour is one that a person can
 * remove with one action.
 * @param {object} evidence Output of `compareFaces`.
 * @param {number} sensitivity Slider value from 0 to 100.
 * @param {object} [options] Values for tests.
 * @param {number} [options.minArea] Smallest paint area, in UV samples.
 * @returns {{size: number, labels: Uint8Array, colours: TransferColour[]}} Colour index of each sample, and the colours from the largest area to the smallest.
 */
export function findPaint({ size, scores, lab }, sensitivity, {
   minArea = Math.max(4, Math.ceil(size * size * 0.0003)),
} = {}) {
   const mask = changedMask(scores, size, paintThreshold(sensitivity));
   let labels = labelPaint(mask, lab, size);
   joinShades(labels, lab);
   labels = majority(majority(labels, size), size);
   for (let pass = 0; pass < 6 && cleanAreas(labels, size, minArea); pass += 1);

   const areas = new Uint32Array(PALETTE_SIZE);
   for (const label of labels) {
      if (label !== NO_PAINT) areas[label] += 1;
   }
   const colours = Array.from(areas, (area, index) => ({ index, hex: PALETTE[index], area }))
      .filter(colour => colour.area)
      .sort((a, b) => b.area - a.area || a.index - b.index);
   return { size, labels, colours };
}
