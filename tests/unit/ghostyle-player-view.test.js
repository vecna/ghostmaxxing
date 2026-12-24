import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REACH_PX, createPointer, facingVertices, nearestVertex } from '../../lab-js/ghostyle-player/pointer.js';
import { MAX_ZOOM, WHOLE, createView, moveBy, visiblePart, zoomAt } from '../../lab-js/ghostyle-player/view.js';

const ATLAS = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/face_canonical_uv.json'), 'utf8'));
/** Landmarks of a face that looks at the camera and fills the frame. */
const FRONT = ATLAS.uv.map(([u, v]) => ({ x: u, y: 1 - v, z: 0 }));
const BOUNDS = { left: 100, top: 50, right: 900, bottom: 450, width: 800, height: 400 };

/** Sends a pointer event to an element. */
function send(element, type, x, y, init = {}) {
   const event = new PointerEvent(type, {
      clientX: x, clientY: y, pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, buttons: 1, bubbles: true, cancelable: true, ...init,
   });
   element.dispatchEvent(event);
   return event;
}

/** A frame of 800 x 400 pixels with the picture and one layer. */
function mount() {
   document.body.innerHTML = '<div><div id="picture"><canvas id="layer" width="800" height="400"></canvas></div><i id="ring" hidden></i><i id="point" hidden><b></b></i></div>';
   const [picture, layer, ring, point] = ['picture', 'layer', 'ring', 'point'].map(id => document.getElementById(id));
   for (const element of [picture.parentElement, layer]) element.getBoundingClientRect = () => BOUNDS;
   picture.setPointerCapture = vi.fn();
   return { picture, layer, ring, point };
}

afterEach(() => { document.body.innerHTML = ''; });

describe('zoom of the Ghostyle Editor', () => {
   it('keeps the place under the pointer, the frame full and the zoom in its range', () => {
      const at = { x: 0.25, y: 0.75 };
      const near = zoomAt(WHOLE, 4, at);
      expect(near).toEqual({ scale: 4, x: 0.25 - 0.25 * 4, y: 0.75 - 0.75 * 4 });
      const nearer = zoomAt(near, 6, at);
      for (const axis of ['x', 'y']) {
         expect((at[axis] - nearer[axis]) / nearer.scale).toBeCloseTo((at[axis] - near[axis]) / near.scale, 9);
      }
      expect(zoomAt(near, 100, at).scale).toBe(MAX_ZOOM);
      expect(zoomAt(near, 0.1, at)).toEqual(WHOLE);
      expect(moveBy(near, 9, -9)).toEqual({ scale: 4, x: 0, y: -3 });
      expect(moveBy(WHOLE, 0.2, 0.2)).toEqual(WHOLE);
   });

   it('tells which part of the camera picture the frame shows', () => {
      // A frame that is taller than the picture: empty bands of 100 pixels at the top and at the bottom.
      const frame = { width: 400, height: 425 };
      const camera = { width: 1280, height: 720 };
      expect(visiblePart(WHOLE, frame, camera)).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
      const centre = { x: 0.5, y: 0.5 };
      expect(visiblePart(zoomAt(WHOLE, 4, centre), frame, camera)).toEqual({ x: 480, y: 190, width: 320, height: 340 });
      // The picture becomes higher than the frame at 1.89: before that, all its height is visible.
      expect(visiblePart(zoomAt(WHOLE, 1.6, centre), frame, camera)).toEqual({ x: 240, y: 0, width: 800, height: 720 });
      const corner = visiblePart(zoomAt(WHOLE, 4, { x: 1, y: 1 }), frame, camera);
      expect(corner).toEqual({ x: 960, y: 720 - 20, width: 320, height: 20 });
      expect(visiblePart(zoomAt(WHOLE, 8, { x: 0, y: 0 }), frame, camera)).toBeNull();
   });

   it('zooms with the wheel and the buttons, and moves the enlarged picture with a drag that is not a click', () => {
      const { picture } = mount();
      const changed = vi.fn();
      const clicked = vi.fn();
      const view = createView(picture, { drawing: () => false, interrupt: vi.fn(), changed });
      picture.addEventListener('click', clicked);
      const wheel = new WheelEvent('wheel', { deltaY: -300, clientX: 500, clientY: 250, cancelable: true });
      picture.dispatchEvent(wheel);
      expect(wheel.defaultPrevented).toBe(true);
      expect(view.scale).toBeCloseTo(Math.exp(0.6), 9);
      view.reset();
      expect(picture.style.transform).toBe('');
      view.zoomBy(2);
      expect(picture.style.transform).toBe('translate(-62.5%, -62.5%) scale(2.25)');
      expect(picture.hasAttribute('data-zoomed')).toBe(true);

      send(picture, 'pointerdown', 500, 250);
      send(picture, 'pointermove', 502, 250);
      send(picture, 'pointerup', 502, 250, { buttons: 0 });
      send(picture, 'click', 502, 250);
      expect(clicked).toHaveBeenCalledOnce();
      expect(changed).toHaveBeenLastCalledWith({ scale: 2.25, x: -0.625, y: -0.625 });

      send(picture, 'pointerdown', 500, 250);
      send(picture, 'pointermove', 580, 210);
      expect(changed).toHaveBeenLastCalledWith({ scale: 2.25, x: expect.closeTo(-0.525, 9), y: expect.closeTo(-0.725, 9) });
      send(picture, 'pointerup', 580, 210, { buttons: 0 });
      send(picture, 'click', 580, 210);
      expect(clicked).toHaveBeenCalledOnce();
      // The button came up outside the picture: the movement after that does nothing.
      const calls = changed.mock.calls.length;
      send(picture, 'pointerdown', 500, 250);
      send(picture, 'pointermove', 600, 250, { buttons: 0 });
      send(picture, 'pointermove', 700, 250);
      expect(changed).toHaveBeenCalledTimes(calls);
   });

   it('leaves the drag to the tool that draws, except with Shift and with two fingers', () => {
      const { picture } = mount();
      const interrupt = vi.fn();
      const changed = vi.fn();
      const view = createView(picture, { drawing: () => true, interrupt, changed });
      view.zoomBy(1);
      changed.mockClear();
      send(picture, 'pointerdown', 500, 250);
      send(picture, 'pointermove', 600, 250);
      send(picture, 'pointerup', 600, 250, { buttons: 0 });
      expect(changed).not.toHaveBeenCalled();
      send(picture, 'pointerdown', 500, 250, { shiftKey: true });
      send(picture, 'pointermove', 540, 250);
      send(picture, 'pointerup', 540, 250, { buttons: 0 });
      expect(changed).toHaveBeenCalledOnce();

      view.reset();
      const finger = { pointerType: 'touch' };
      send(picture, 'pointerdown', 450, 250, finger);
      expect(interrupt).not.toHaveBeenCalled();
      send(picture, 'pointerdown', 550, 250, { ...finger, pointerId: 2, isPrimary: false });
      expect(interrupt).toHaveBeenCalledOnce();
      send(picture, 'pointermove', 400, 250, finger);
      send(picture, 'pointermove', 600, 250, { ...finger, pointerId: 2, isPrimary: false });
      expect(view.scale).toBeCloseTo(2, 9);
      // The place between the fingers did not move: it is the centre of the frame.
      expect(changed.mock.lastCall[0]).toEqual({ scale: expect.closeTo(2, 9), x: expect.closeTo(-0.5, 9), y: expect.closeTo(-0.5, 9) });
   });
});

describe('marks at the pointer in the Ghostyle Editor', () => {
   it('finds the nearest vertex of the format, within reach', () => {
      const camera = { width: 1000, height: 1000 };
      const [u, v] = ATLAS.uv[205];
      const near = { x: u * 1000 + 3, y: (1 - v) * 1000 - 2 };
      expect(nearestVertex(near, FRONT, camera, 10)).toBe(205);
      expect(nearestVertex(near, FRONT, camera, 3)).toBeNull();
      expect(nearestVertex(near, FRONT, camera, 100, index => index !== 205)).not.toBe(205);
      // The points of the iris come after the 468 points of the format.
      expect(nearestVertex({ x: 5, y: 5 }, [...FRONT, { x: 0.005, y: 0.005 }], camera, 10)).toBeNull();
   });

   it('knows the points that the camera cannot see when the head turns', () => {
      expect(facingVertices(FRONT, ATLAS.uv, ATLAS.triangles).size).toBe(468);
      // Half a cylinder, turned by 60 degrees: one side of the face goes behind.
      const turned = ATLAS.uv.map(([u, v]) => ({ x: 0.5 + 0.5 * Math.sin((u - 0.5) * Math.PI + Math.PI / 3), y: 1 - v }));
      const seen = facingVertices(turned, ATLAS.uv, ATLAS.triangles);
      expect(seen.has(234)).toBe(true);
      expect(seen.has(454)).toBe(false);
   });

   it('shows the number of the point near the pointer and gives it on a click, or shows the width of the tool', () => {
      const { picture, layer, ring, point } = mount();
      const picked = vi.fn();
      let shown = { size: null, mesh: FRONT };
      const pointer = createPointer({ picture, layer, ring, point, getAtlas: () => ATLAS, look: () => shown, picked });
      pointer.update();
      expect(point.hidden).toBe(true);
      // The camera image is mirrored. Vertex 205 is in the left half of the camera.
      const [u, v] = ATLAS.uv[205];
      const place = [100 + (1 - u) * 800, 50 + (1 - v) * 400];
      send(picture, 'pointermove', place[0] + 2, place[1], { buttons: 0 });
      pointer.update();
      expect(point.hidden).toBe(false);
      expect(point.textContent).toBe('205');
      const [left, top] = point.style.translate.split(' ').map(parseFloat);
      expect(left).toBeCloseTo(place[0] - 100, 3);
      expect(top).toBeCloseTo(place[1] - 50, 3);
      send(picture, 'click', place[0] + 2, place[1]);
      expect(picked.mock.calls).toEqual([[205]]);
      send(picture, 'click', 100 + REACH_PX.mouse / 4, 52);
      expect(picked).toHaveBeenCalledOnce();

      shown = { size: 26, mesh: null };
      pointer.update();
      expect([ring.hidden, point.hidden, pointer.vertex]).toEqual([false, true, null]);
      expect(ring.style.getPropertyValue('--size')).toBe('26px');
      send(picture, 'click', ...place);
      expect(picked).toHaveBeenCalledOnce();
      send(picture, 'pointerleave', 0, 0);
      pointer.update();
      expect(ring.hidden).toBe(true);
   });
});
