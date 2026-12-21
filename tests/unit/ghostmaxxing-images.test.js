import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it, vi } from 'vitest';
import { IMAGE_WIDTH, createBench, createStartImages } from '../../lab-js/ghostmaxxing/images.js';

const ATLAS = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/face_canonical_uv.json'), 'utf8'));
const MESH = ATLAS.uv.map(([u, v]) => ({ x: 0.1 + 0.8 * u, y: 0.1 + 0.8 * (1 - v), z: 0 }));
const doc = { createElement: () => createCanvas(1, 1) };

function frame(width, height, colour = '#808080') {
   const canvas = createCanvas(width, height);
   const context = canvas.getContext('2d');
   context.fillStyle = colour;
   context.fillRect(0, 0, width, height);
   return canvas;
}

describe('start images', () => {
   it('copies frames at a reduced size, and finds a missing mesh later', () => {
      const images = createStartImages({ doc });
      images.add(frame(1280, 720), MESH);
      images.add(frame(320, 240), null);
      images.add({ videoWidth: 0, videoHeight: 0 }, MESH);
      expect(images.size).toBe(2);
      expect(images.usable()).toHaveLength(1);
      expect([images.usable()[0].canvas.width, images.usable()[0].canvas.height]).toEqual([IMAGE_WIDTH, 360]);
      expect(images.usable()[0].mesh).not.toBe(MESH);
      const detect = vi.fn(() => MESH);
      expect(images.fillMeshes(detect)).toBe(2);
      expect(detect).toHaveBeenCalledOnce();
      expect(images.fillMeshes(() => { throw new Error('no model'); })).toBe(2);
      images.clear();
      expect(images.size).toBe(0);
   });
});

describe('bench', () => {
   it('paints a Ghostyle on each start image, measures it, and times it', async () => {
      const images = createStartImages({ doc });
      images.add(frame(200, 200), MESH);
      images.add(frame(200, 200), MESH);
      // The fake renderer paints the left half of the image.
      const renderer = {
         ensureLoaded: vi.fn(async () => {}),
         render: vi.fn((ghostyle, context) => { context.fillStyle = ghostyle.colour; context.fillRect(0, 0, 100, 200); }),
      };
      // face-api descriptors have 128 values.
      const descriptor = value => Float32Array.from({ length: 128 }, (_, index) => (index === 0 ? value : 0));
      const answers = [{ descriptor: descriptor(0.8) }, null];
      const detect = vi.fn(async canvas => {
         const [r, g, b] = canvas.getContext('2d').getImageData(50, 100, 1, 1).data;
         expect([r, g, b]).toEqual([255, 0, 0]);
         return answers.shift();
      });
      let clock = 0;
      const bench = createBench({
         images: images.usable, renderer, detect, baseline: () => ({ descriptor: descriptor(0) }), doc,
         now: () => (clock += 50),
      });
      expect(bench.msPerImage).toBe(400);
      bench.msPerImage = 250;
      expect(bench.msPerImage).toBe(250);
      const result = await bench.evaluate({ colour: '#ff0000' });
      expect(result.distances).toEqual([expect.closeTo(0.8, 6), null]);
      expect(result.coverage).toBeGreaterThan(0.4);
      expect(result.coverage).toBeLessThan(0.6);
      expect(renderer.render).toHaveBeenCalledTimes(2);
      expect(renderer.render.mock.calls[0][2]).toBe(images.usable()[0].mesh);
      expect(bench.msPerImage).toBe(50);
   });
});
