import { describe, expect, it } from 'vitest';
import {
   LIGHTNESS_CEILING, LIGHTNESS_FLOOR, buildColourRamp, faceRegion, hexToRgb, hslToRgb, hueFromPoint,
   recolourPixels, rgbToHex, rgbToHsl, wheelColour,
} from '../../lab-js/ghostmaxxing/colour.js';

describe('colour conversions', () => {
   it('reads and writes hex colours', () => {
      expect(hexToRgb('#00e5ff')).toEqual([0, 229, 255]);
      expect(hexToRgb('FF0000')).toEqual([255, 0, 0]);
      expect(hexToRgb('#fff')).toBeNull();
      expect(hexToRgb('javascript:1')).toBeNull();
      expect(hexToRgb(null)).toBeNull();
      expect(rgbToHex([0, 229.4, 300])).toBe('#00e5ff');
   });

   it('round-trips RGB through HSL', () => {
      for (const rgb of [[255, 0, 0], [0, 255, 0], [0, 0, 255], [18, 200, 90], [240, 194, 74], [128, 128, 128]]) {
         const back = hslToRgb(rgbToHsl(rgb));
         for (let channel = 0; channel < 3; channel += 1) expect(Math.abs(back[channel] - rgb[channel])).toBeLessThanOrEqual(1);
      }
      expect(rgbToHsl([255, 255, 255])).toEqual([0, 0, 1]);
   });

   it('maps wheel positions to hues clockwise from the top', () => {
      expect(hueFromPoint(50, 0, 50, 50)).toBe(0);
      expect(hueFromPoint(100, 50, 50, 50)).toBe(90);
      expect(hueFromPoint(50, 100, 50, 50)).toBe(180);
      expect(hueFromPoint(0, 50, 50, 50)).toBe(270);
      expect(Math.round(rgbToHsl(hexToRgb(wheelColour(120)))[0])).toBe(120);
   });
});

describe('colour override', () => {
   const blue = [0, 0, 255];

   it('gives every drawn pixel the chosen hue and keeps alpha', () => {
      const data = new Uint8ClampedArray([
         255, 0, 0, 255,      // red, opaque
         255, 255, 255, 128,  // white, half transparent
         0, 0, 0, 200,        // black
         10, 200, 30, 0,      // fully transparent: untouched
      ]);
      expect(recolourPixels(data, buildColourRamp(blue))).toBe(3);
      for (const offset of [0, 4, 8]) {
         const [hue, saturation] = rgbToHsl([data[offset], data[offset + 1], data[offset + 2]]);
         expect(Math.round(hue)).toBe(240);
         expect(saturation).toBeGreaterThan(0.9);
      }
      expect([data[3], data[7], data[11], data[15]]).toEqual([255, 128, 200, 0]);
      expect([...data.slice(12, 16)]).toEqual([10, 200, 30, 0]);
   });

   it('keeps light areas lighter than dark areas, inside the middle range', () => {
      const data = new Uint8ClampedArray([255, 255, 255, 255, 128, 128, 128, 255, 0, 0, 0, 255]);
      recolourPixels(data, buildColourRamp(blue));
      const lightness = [0, 4, 8].map(offset => rgbToHsl([data[offset], data[offset + 1], data[offset + 2]])[2]);
      expect(lightness[0]).toBeGreaterThan(lightness[1]);
      expect(lightness[1]).toBeGreaterThan(lightness[2]);
      expect(lightness[0]).toBeCloseTo(LIGHTNESS_CEILING, 1);
      expect(lightness[2]).toBeCloseTo(LIGHTNESS_FLOOR, 1);
   });

   it('reports nothing to do for an empty layer', () => {
      expect(recolourPixels(new Uint8ClampedArray(16), buildColourRamp(blue))).toBe(0);
   });
});

describe('faceRegion', () => {
   it('pads the face bounds and stays inside the layer', () => {
      const points = [{ x: 0.4, y: 0.3 }, { x: 0.6, y: 0.7 }];
      expect(faceRegion(points, 1000, 1000, 0.1)).toEqual({ x: 380, y: 260, width: 240, height: 480 });
      expect(faceRegion([{ x: 0, y: 0 }, { x: 1, y: 1 }], 100, 50, 0.5)).toEqual({ x: 0, y: 0, width: 100, height: 50 });
   });

   it('falls back to the whole layer without a mesh', () => {
      expect(faceRegion(null, 640, 480)).toEqual({ x: 0, y: 0, width: 640, height: 480 });
      expect(faceRegion([{ x: 2, y: 2 }], 640, 480)).toEqual({ x: 0, y: 0, width: 640, height: 480 });
   });
});
