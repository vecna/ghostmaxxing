import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { FACE_OVAL, convexHull, paintShare, pointInPolygon } from '../../lab-js/ghostmaxxing/coverage.js';
import { DIRECTIONS, directionOf, headPose, meanPose } from '../../lab-js/ghostmaxxing/pose.js';

const ATLAS = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/face_canonical_uv.json'), 'utf8'));
/** The UV map as a face in the middle of the frame, forehead up. */
const MESH = ATLAS.uv.map(([u, v]) => ({ x: 0.1 + 0.8 * u, y: 0.1 + 0.8 * (1 - v), z: 0 }));

function layer(paint) {
   const canvas = createCanvas(200, 200);
   const context = canvas.getContext('2d');
   paint(context);
   return context.getImageData(0, 0, 200, 200);
}

describe('paint share', () => {
   it('is the painted share of the face oval, without the eyes and the mouth', () => {
      expect(paintShare(layer(() => {}), MESH)).toBe(0);
      expect(paintShare(layer(context => { context.fillStyle = 'red'; context.fillRect(0, 0, 200, 200); }), MESH)).toBe(1);
      const half = paintShare(layer(context => { context.fillStyle = 'red'; context.fillRect(0, 0, 100, 200); }), MESH);
      expect(half).toBeGreaterThan(0.4);
      expect(half).toBeLessThan(0.6);
      // Paint below 10% opacity does not count.
      expect(paintShare(layer(context => { context.fillStyle = 'rgba(255, 0, 0, 0.05)'; context.fillRect(0, 0, 200, 200); }), MESH)).toBe(0);
   });

   it('has no value without a face or a layer', () => {
      expect(paintShare(layer(() => {}), null)).toBeNull();
      expect(paintShare(null, MESH)).toBeNull();
      expect(paintShare(layer(() => {}), MESH.slice(0, 10))).toBeNull();
   });

   it('uses the convex hull of the 36 oval points', () => {
      expect(FACE_OVAL).toHaveLength(36);
      const hull = convexHull([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 0, y: 2 }]);
      expect(hull).toHaveLength(4);
      expect(pointInPolygon(1, 1.5, hull)).toBe(true);
      expect(pointInPolygon(3, 1, hull)).toBe(false);
   });
});

describe('direction of the head', () => {
   /** A mesh with the five points that the pose reads. */
   function mesh({ nose = [0.5, 0.55] } = {}) {
      const points = [];
      points[1] = { x: nose[0], y: nose[1] };
      points[234] = { x: 0.3, y: 0.5 };
      points[454] = { x: 0.7, y: 0.5 };
      points[10] = { x: 0.5, y: 0.2 };
      points[152] = { x: 0.5, y: 0.8 };
      return points;
   }

   it('reads the position of the nose between the sides, the forehead and the chin', () => {
      expect(headPose(mesh())).toEqual({ yaw: 0, pitch: expect.closeTo(0.0833, 3) });
      expect(headPose(null)).toBeNull();
      expect(headPose([])).toBeNull();
   });

   it('gives the side of the mirrored screen, compared with the start pose', () => {
      const reference = meanPose([mesh(), mesh()]);
      expect(directionOf(headPose(mesh()), reference)).toBe('centre');
      expect(directionOf(headPose(mesh({ nose: [0.54, 0.55] })), reference)).toBe('left');
      expect(directionOf(headPose(mesh({ nose: [0.46, 0.55] })), reference)).toBe('right');
      expect(directionOf(headPose(mesh({ nose: [0.5, 0.5] })), reference)).toBe('up');
      expect(directionOf(headPose(mesh({ nose: [0.5, 0.6] })), reference)).toBe('down');
      expect(directionOf(null, reference)).toBeNull();
      expect(DIRECTIONS).toEqual(['centre', 'left', 'right', 'up', 'down']);
      expect(meanPose([null])).toEqual({ yaw: 0, pitch: 0 });
   });

   it('reads a centred pose from the canonical face', () => {
      expect(directionOf(headPose(MESH), meanPose([MESH]))).toBe('centre');
   });
});
