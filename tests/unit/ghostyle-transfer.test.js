import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { drawFlatGhostyle } from '../../lab-js/ghostyle-transfer/flat.js';
import {
   PALETTE, PALETTE_SIZE, hexToRgb, nearestPaletteIndex, rgbToOklab,
} from '../../lab-js/ghostyle-transfer/palette.js';
import { buildTransferGhostyle, extractPolygons, traceGhostyle } from '../../lab-js/ghostyle-transfer/polygons.js';
import { NO_PAINT, findPaint, paintThreshold, shadeDistance } from '../../lab-js/ghostyle-transfer/regions.js';
import { compareFaces, lightCurves, median } from '../../lab-js/ghostyle-transfer/uv-diff.js';
import { LIMITS, resolvePoint, validateGhostyle } from '../../lab-js/ghostyle-format.mjs';

const skin = [159, 119, 95];
const red = [220, 32, 42];
const blue = [32, 72, 220];
const atlas = { uv: [[0, 0], [1, 0], [1, 1], [0, 1]], triangles: [[0, 1, 2], [0, 2, 3]] };
const realAtlas = JSON.parse(readFileSync(resolve(__dirname, '../../data/face_canonical_uv.json'), 'utf8'));
const bounds = [4, 4, 36, 36];
const size = 32;
const snap = rgb => PALETTE[nearestPaletteIndex(...rgbToOklab(...rgb))];

/**
 * Creates a raster with a face of bare skin, and unrelated background
 * outside the mesh. `paint` gives the colour of a UV sample, or nothing for skin.
 */
function portrait([left, top, right, bottom], background, paint = () => null) {
   const width = 48;
   const height = 48;
   const data = new Uint8ClampedArray(width * height * 4);
   for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
         const ux = Math.floor((x - left + 0.5) * size / (right - left));
         const uy = Math.floor((y - top + 0.5) * size / (bottom - top));
         const face = ux >= 0 && ux < size && uy >= 0 && uy < size;
         data.set([...(face ? paint(ux, uy) ?? skin : background), 255], (y * width + x) * 4);
      }
   }
   const mesh = [[left, top], [right, top], [right, bottom], [left, bottom]]
      .map(([x, y]) => ({ x: x / width, y: y / height }));
   return { pixels: { width, height, data }, mesh };
}

const inside = ([x0, y0, x1, y1]) => (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
const patch = (colour, box = [8, 8, 16, 16]) => (x, y) => (inside(box)(x, y) ? colour : null);

/** Evaluates polygon coverage at UV sample centers for comparison to a known mask. */
function contains(rings, x, y) {
   let hit = false;
   for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 1) {
         const [ax, ay] = ring[i];
         const [bx, by] = ring[(i + 1) % ring.length];
         if ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay)) hit = !hit;
      }
   }
   return hit;
}

/** Makes the output of findPaint from a function that gives the label of a sample. */
function paintMap(side, label) {
   const labels = new Uint8Array(side * side).fill(NO_PAINT);
   const areas = new Map();
   for (let y = 0; y < side; y += 1) {
      for (let x = 0; x < side; x += 1) {
         const value = label(x, y);
         if (value === undefined || value === null) continue;
         labels[y * side + x] = value;
         areas.set(value, (areas.get(value) ?? 0) + 1);
      }
   }
   const colours = [...areas].map(([index, area]) => ({ index, hex: PALETTE[index], area }))
      .sort((a, b) => b.area - a.area);
   return { size: side, labels, colours };
}

describe('the 64 colours', () => {
   it('is a fixed list of 64 different colours: 9 greys, then 11 hues in 5 tones', () => {
      expect(PALETTE).toHaveLength(PALETTE_SIZE);
      expect(PALETTE_SIZE).toBe(64);
      expect(new Set(PALETTE).size).toBe(64);
      expect(PALETTE.every(hex => /^#[0-9a-f]{6}$/.test(hex))).toBe(true);
      const greys = PALETTE.slice(0, 9).map(hexToRgb);
      expect(greys.every(([r, g, b]) => r === g && g === b)).toBe(true);
      expect(greys.map(([r]) => r)).toEqual([...greys.map(([r]) => r)].sort((a, b) => a - b));
      expect(PALETTE.slice(9).map(hexToRgb).every(([r, g, b]) => r !== g || g !== b)).toBe(true);
      expect(() => { PALETTE[0] = '#ffffff'; }).toThrow();
   });

   it('gives each colour of a photo the nearest colour of the list', () => {
      expect(snap([255, 255, 255])).toBe(PALETTE[8]);
      expect(snap([0, 0, 0])).toBe(PALETTE[0]);
      PALETTE.forEach((hex, index) => expect(nearestPaletteIndex(...rgbToOklab(...hexToRgb(hex)))).toBe(index));
      // One paint in light and in shadow stays in the same hue.
      const hue = hex => Math.floor((PALETTE.indexOf(hex) - 9) / 5);
      expect(hue(snap([40, 90, 230]))).toBe(hue(snap([28, 62, 160])));
      // A pale blue is a blue, not a grey.
      expect(PALETTE.indexOf(snap([176, 216, 232]))).toBeGreaterThanOrEqual(9);
   });

   it('measures two shades of one paint as near, and a grey and a colour as far', () => {
      const lit = rgbToOklab(220, 32, 42);
      const shadow = rgbToOklab(150, 22, 29);
      const grey = rgbToOklab(128, 128, 128);
      expect(shadeDistance(lit, shadow)).toBeLessThan(0.08);
      expect(shadeDistance(lit, grey)).toBeGreaterThan(0.25);
      expect(shadeDistance(lit, lit)).toBe(0);
   });
});

describe('comparison of two photos on the UV map', () => {
   it('finds the same paint area when the face is translated and the background changes', () => {
      const clean = portrait(bounds, blue);
      const painted = portrait([9, 12, 41, 44], red, patch(red));
      const evidence = compareFaces(clean, painted, atlas, size);
      expect(evidence.coverage).toBe(size * size);
      const paint = findPaint(evidence, 60);
      expect(paint.colours).toEqual([{ index: PALETTE.indexOf(snap(red)), hex: snap(red), area: 64 }]);
      const [polygon, ...other] = extractPolygons(paint);
      expect(other).toEqual([]);
      expect(polygon.color).toBe(snap(red));
      for (let y = 0; y < size; y += 1) {
         for (let x = 0; x < size; x += 1) {
            expect(contains(polygon.rings, (x + 0.5) / size, (y + 0.5) / size))
               .toBe(x >= 8 && x < 16 && y >= 8 && y < 16);
         }
      }
   });

   it('finds no paint when only the light changes', () => {
      const clean = portrait(bounds, blue);
      const lighter = portrait(bounds, red);
      for (let i = 0; i < lighter.pixels.data.length; i += 4) {
         lighter.pixels.data[i] += 42;
         lighter.pixels.data[i + 1] += 27;
         lighter.pixels.data[i + 2] += 13;
      }
      const evidence = compareFaces(clean, lighter, atlas, size);
      expect(evidence.light[0].gain).toBeGreaterThan(1.4);
      expect(findPaint(evidence, 100).colours).toEqual([]);
      expect(findPaint(compareFaces(clean, clean, atlas, size), 100).colours).toEqual([]);
   });

   it('finds the same area when the painted photo is darker, and gives it the colour that the photo shows', () => {
      const clean = portrait(bounds, blue);
      const darker = portrait(bounds, blue, patch(red));
      for (let i = 0; i < darker.pixels.data.length; i += 4) {
         for (let c = 0; c < 3; c += 1) darker.pixels.data[i + c] *= 0.8;
      }
      const hex = snap(red.map(value => Math.floor(value * 0.8)));
      expect(findPaint(compareFaces(clean, darker, atlas, size), 60).colours)
         .toEqual([{ index: PALETTE.indexOf(hex), hex, area: 64 }]);
   });

   it('measures a gain and a gamma for each channel, and ignores the painted part', () => {
      const side = 64;
      const valid = new Uint8Array(side * side).fill(1);
      const cleanRgb = new Uint8ClampedArray(side * side * 3);
      const paintedRgb = new Uint8ClampedArray(side * side * 3);
      const gains = [1.25, 1, 0.8];
      const encode = value => 255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);
      for (let i = 0; i < side * side; i += 1) {
         // Skin from dark to light, and paint on one third of the face.
         const tone = 0.08 + 0.4 * (i % side) / side;
         const painted = i % side < side / 3 && i < side * side / 2;
         [1, 0.7, 0.55].forEach((share, c) => {
            cleanRgb[i * 3 + c] = encode(tone * share);
            paintedRgb[i * 3 + c] = painted ? [20, 200, 230][c] : encode(tone * share * gains[c]);
         });
      }
      lightCurves(cleanRgb, paintedRgb, valid).forEach(({ gain, gamma }, c) => {
         expect(gain / gains[c]).toBeGreaterThan(0.93);
         expect(gain / gains[c]).toBeLessThan(1.07);
         expect(Math.abs(gamma - 1)).toBeLessThan(0.05);
      });
      expect(lightCurves(cleanRgb, cleanRgb, new Uint8Array(side * side))).toEqual(Array(3).fill({ gain: 1, gamma: 1 }));
      expect(median(Float32Array.of(3, 1, 2, 4))).toBe(2);
      expect(median(new Float32Array(0))).toBe(0);
   });

   it('ignores clipped and transparent samples', () => {
      const clean = portrait(bounds, blue);
      const offscreen = portrait([49, 50, 81, 82], red, patch(red));
      expect(compareFaces(clean, offscreen, atlas, size).coverage).toBe(0);
      const transparent = portrait(bounds, red, patch(red));
      for (let i = 3; i < transparent.pixels.data.length; i += 4) transparent.pixels.data[i] = 0;
      const evidence = compareFaces(clean, transparent, atlas, size);
      expect(evidence.coverage).toBe(0);
      expect(findPaint(evidence, 100).colours).toEqual([]);
   });
});

describe('paint areas and their colours', () => {
   const compare = paint => compareFaces(portrait(bounds, blue), portrait(bounds, blue, paint), atlas, size);

   it('keeps one colour for a stroke that goes from light into shadow', () => {
      const shadow = red.map(value => value * 0.72);
      const evidence = compare((x, y) => {
         if (!inside([6, 8, 22, 16])(x, y)) return null;
         return x < 16 ? red : shadow;
      });
      const paint = findPaint(evidence, 60);
      expect(paint.colours).toEqual([{ index: PALETTE.indexOf(snap(red)), hex: snap(red), area: 128 }]);
      expect(extractPolygons(paint)).toHaveLength(1);
   });

   it('keeps two paints apart, removes a single changed sample, and reads less at a low sensitivity', () => {
      const faint = skin.map(value => value + 14);
      const evidence = compare((x, y) => {
         if (inside([4, 4, 12, 12])(x, y)) return red;
         if (inside([18, 18, 28, 26])(x, y)) return blue;
         if (inside([4, 20, 10, 26])(x, y)) return faint;
         return x === 30 && y === 2 ? red : null;
      });
      const paint = findPaint(evidence, 60);
      expect(paint.colours.map(colour => [colour.hex, colour.area])).toEqual([[snap(blue), 80], [snap(red), 64]]);
      expect(paint.labels[2 * size + 30]).toBe(NO_PAINT);
      expect(findPaint(evidence, 100).colours).toHaveLength(3);
      expect(findPaint(evidence, 0).colours.map(colour => colour.hex)).toEqual([snap(blue), snap(red)]);
      expect(paintThreshold(0)).toBeCloseTo(0.15);
      expect(paintThreshold(100)).toBeCloseTo(0.015);
      expect(paintThreshold(60)).toBeLessThan(paintThreshold(59));
   });

   it('writes only colours of the list, whatever the photo shows', () => {
      let seed = 11;
      const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
      const blocks = Array.from({ length: 64 }, () => [random() * 255, random() * 255, random() * 255]);
      const paint = findPaint(compare((x, y) => blocks[Math.floor(y / 4) * 8 + Math.floor(x / 4)]), 60);
      expect(paint.colours.length).toBeGreaterThan(8);
      expect(paint.colours.length).toBeLessThanOrEqual(64);
      expect(paint.colours.every(colour => PALETTE[colour.index] === colour.hex)).toBe(true);
      expect(paint.colours.map(colour => colour.area)).toEqual(paint.colours.map(colour => colour.area).sort((a, b) => b - a));
   });
});

describe('polygons and the Ghostyle', () => {
   it('separates corner-touching areas, keeps the hole of a ring, and leaves out a removed colour', () => {
      const paint = paintMap(size, (x, y) => {
         if (inside([2, 2, 10, 10])(x, y)) return inside([4, 4, 8, 8])(x, y) ? null : 11;
         if (inside([10, 10, 16, 16])(x, y)) return 11;
         return inside([20, 20, 26, 26])(x, y) ? 47 : null;
      });
      const polygons = extractPolygons(paint);
      expect(polygons.map(({ color, index, rings }) => [color, index, rings.length])).toEqual([
         [PALETTE[11], 11, 2], [PALETTE[11], 11, 1], [PALETTE[47], 47, 1],
      ]);
      expect(contains(polygons[0].rings, 3 / size, 3 / size)).toBe(true);
      expect(contains(polygons[0].rings, 6 / size, 6 / size)).toBe(false);
      expect(extractPolygons(paint, { removed: [11] }).map(polygon => polygon.index)).toEqual([47]);
      expect(extractPolygons(paint, { removed: new Set([11, 47]) })).toEqual([]);
   });

   it('writes a valid Ghostyle: one even-odd shape for each polygon, with its holes', () => {
      const polygon = {
         color: '#102030',
         rings: [[[0.3, 0.3], [0.6, 0.3], [0.6, 0.6], [0.3, 0.6]], [[0.4, 0.4], [0.5, 0.4], [0.5, 0.5]]],
      };
      const ghostyle = buildTransferGhostyle([polygon], realAtlas.uv, { id: 'transfer-test', created: '2026-12-21' });
      expect(validateGhostyle(ghostyle)).toEqual({ ok: true, errors: [] });
      expect(ghostyle).toMatchObject({ id: 'transfer-test', created: '2026-12-21', generator: { tool: 'ghostyle-transfer' } });
      expect(ghostyle.shapes).toEqual([{ paths: expect.any(Array), fill: '#102030', fillRule: 'evenodd' }]);
      ghostyle.shapes[0].paths.forEach((path, i) => path.forEach((point, j) => {
         const [u, v] = resolvePoint(point, realAtlas.uv);
         expect(Math.abs(u - polygon.rings[i][j][0])).toBeLessThanOrEqual(0.00005 + 1e-12);
         expect(Math.abs(v - polygon.rings[i][j][1])).toBeLessThanOrEqual(0.00005 + 1e-12);
      }));
      expect(buildTransferGhostyle([polygon], realAtlas.uv).id).toMatch(/^transfer-[a-z]{3,8}-[a-z]{3,8}-\d{2}$/);
   });

   it('keeps a Ghostyle with very many areas inside the limits of the format', () => {
      const side = 384;
      // A wave edge on each small area gives contours with many corners.
      const paint = paintMap(side, (x, y) => {
         const cell = Math.floor(x / 12) + Math.floor(y / 12);
         if (x % 12 > 9 + (y % 3) || y % 12 > 9 + (x % 3)) return null;
         return 9 + cell % 55;
      });
      const { ghostyle, polygons } = traceGhostyle(paint, realAtlas.uv, { id: 'transfer-test', created: '2026-12-21' });
      expect(polygons).toHaveLength(LIMITS.shapes);
      expect(validateGhostyle(ghostyle)).toEqual({ ok: true, errors: [] });
      expect(traceGhostyle(paint, realAtlas.uv, { removed: paint.colours.map(colour => colour.index) }).polygons).toEqual([]);
   });
});

describe('the Ghostyle without a face', () => {
   const colours = { ground: '#000000', face: '#808080', line: '#808080' };
   const pixel = (ctx, u, v) => [...ctx.getImageData(Math.round(u * 256), Math.round(v * 256), 1, 1).data.slice(0, 3)];

   it('paints the face shape with the forehead at the top and keeps the eyes clear', () => {
      const ctx = createCanvas(256, 256).getContext('2d');
      // A square on the forehead: vertex 10 is at the top of the face, where V is high.
      const [u, v] = realAtlas.uv[10];
      const square = [[u - 0.05, v - 0.12], [u + 0.05, v - 0.12], [u + 0.05, v - 0.04], [u - 0.05, v - 0.04]];
      const ghostyle = buildTransferGhostyle([{ color: '#ff0000', rings: [square] }], realAtlas.uv, { id: 'transfer-test' });
      drawFlatGhostyle(ctx, ghostyle, realAtlas.uv, colours);
      expect(pixel(ctx, u, 1 - (v - 0.08))).toEqual([255, 0, 0]);
      expect(pixel(ctx, u, v - 0.08)).not.toEqual([255, 0, 0]);
      expect(pixel(ctx, 0.01, 0.01)).toEqual([0, 0, 0]);
      expect(pixel(ctx, 0.5, 0.75)).toEqual([128, 128, 128]);
      // The middle of an eye opening has the colour of the ground.
      const eye = [33, 133].map(index => realAtlas.uv[index]);
      expect(pixel(ctx, (eye[0][0] + eye[1][0]) / 2, 1 - (eye[0][1] + eye[1][1]) / 2)).toEqual([0, 0, 0]);

      // An eraser removes the paint and not the face shape under it.
      const eraser = { points: [[10, 0, -80]], stroke: '#000000', lineWidth: 40, globalCompositeOperation: 'destination-out' };
      drawFlatGhostyle(ctx, { ...ghostyle, shapes: [...ghostyle.shapes, eraser] }, realAtlas.uv, colours);
      expect(pixel(ctx, u, 1 - (v - 0.08))).toEqual([128, 128, 128]);
      expect(pixel(ctx, u + 0.04, 1 - (v - 0.08))).toEqual([255, 0, 0]);

      drawFlatGhostyle(ctx, null, realAtlas.uv, colours);
      expect(pixel(ctx, u + 0.04, 1 - (v - 0.08))).toEqual([128, 128, 128]);
   });
});
