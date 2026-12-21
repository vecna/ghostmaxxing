import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { containedFrame, createBrush, locateOnMesh } from '../../lab-js/ghostyle-player/brush.js';
import { loadCatalog, loadGhostyle } from '../../lab-js/ghostyle-player/catalog.js';
import { downloadGhostyle, formatJson, readJson } from '../../lab-js/ghostyle-player/editor.js';
import { paintableTriangles } from '../../lab-js/face-paint-mesh.mjs';
import {
   GHOSTYLE_FORMAT, GHOSTYLE_MESH, nearestPoint, stringifyGhostyle, validateGhostyle,
} from '../../lab-js/ghostyle-format.mjs';

const ATLAS = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/face_canonical_uv.json'), 'utf8'));
const TRIANGLE = { format: GHOSTYLE_FORMAT, id: 'demo', mesh: GHOSTYLE_MESH, generator: { tool: 'test' }, shapes: [{ points: [2, 8, 10], fill: 'red' }] };

/** Answers like fetch with a text body. */
function answer(text, ok = true) {
   return vi.fn(async () => ({ ok, status: ok ? 200 : 404, text: async () => text, json: async () => JSON.parse(text) }));
}

describe('Ghostyle Editor data', () => {
   it('resolves the Ghostyle URLs from the list location', async () => {
      const request = answer(JSON.stringify([{ id: 'demo', url: 'ghostyles/demo.json' }]));
      const manifest = new URL('https://example.test/nested/ghostyles.json');
      expect(await loadCatalog(manifest, request)).toEqual([
         { id: 'demo', url: 'https://example.test/nested/ghostyles/demo.json' },
      ]);
      await expect(loadCatalog(manifest, answer('[]', false))).rejects.toThrow('HTTP 404');
   });

   it('reads a Ghostyle file and refuses a file with another id or another format', async () => {
      const text = JSON.stringify(TRIANGLE);
      expect(await loadGhostyle('demo.json', 'demo', answer(text))).toEqual({ ghostyle: TRIANGLE, text });
      await expect(loadGhostyle('demo.json', 'other', answer(text))).rejects.toThrow('The file has the id demo, not other');
      await expect(loadGhostyle('demo.json', 'demo', answer('export function paintUV() {}'))).rejects.toThrow(/not valid JSON/);
      await expect(loadGhostyle('demo.json', 'demo', answer(JSON.stringify({ ...TRIANGLE, shapes: [] })))).rejects.toThrow(/shapes/);
      await expect(loadGhostyle('demo.json', 'demo', answer('', false))).rejects.toThrow('HTTP 404');
   });

   it('keeps brush coordinates inside the same letterboxed camera image', () => {
      expect(containedFrame({ left: 10, top: 20, width: 400, height: 300 }, 800, 400)).toEqual({
         left: 10, top: 70, width: 400, height: 200, scale: 0.5,
      });
      expect(containedFrame({ left: 10, top: 20, width: 300, height: 400 }, 400, 800)).toEqual({
         left: 60, top: 20, width: 200, height: 400, scale: 0.5,
      });
   });
});

describe('Ghostyle Editor JSON text', () => {
   it('colours keys, text values, numbers and literals in an unfinished draft', () => {
      const source = '{\n  "format": "ghostyle/1",\n  "ok": true, "n": -1.5e2, "x": null, "points": [2, [8, 4, -3]';
      expect(readJson(source).map(token => [source.slice(token.start, token.end), token.style])).toEqual([
         ['"format"', 'keyword'], ['"ghostyle/1"', 'string'],
         ['"ok"', 'keyword'], ['true', 'keyword'],
         ['"n"', 'keyword'], ['-1.5e2', 'number'],
         ['"x"', 'keyword'], ['null', 'keyword'],
         ['"points"', 'keyword'], ['2', 'number'], ['8', 'number'], ['4', 'number'], ['-3', 'number'],
      ]);
      expect(readJson('"a \\" b": 1').map(token => token.style)).toEqual(['keyword', 'number']);
   });

   it('formats a Ghostyle with one shape on each line, other JSON with two spaces, and leaves broken text', () => {
      expect(formatJson(JSON.stringify(TRIANGLE))).toBe(stringifyGhostyle(TRIANGLE));
      expect(formatJson('{"a":[1,2]}')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}\n');
      expect(formatJson('{"a":')).toBe('{"a":');
   });

   it('downloads the draft as a JSON file named after the id', async () => {
      const blobs = [];
      vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => {
         blobs.push(blob);
         return 'blob:test';
      });
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function record() {
         expect(this.download).toBe('brush-abc_1.json');
      });
      downloadGhostyle('{"id":"x"}', 'brush-abc.1');
      expect(click).toHaveBeenCalledOnce();
      expect(blobs[0].type).toBe('application/json');
      expect(await blobs[0].text()).toBe('{"id":"x"}');
      vi.restoreAllMocks();
   });
});

/** Landmarks at the UV position of each vertex, scaled: one camera pixel is `1 / scale` thousandths of the map. */
function mesh(scale = 1) {
   return ATLAS.uv.map(([u, v]) => ({ x: u * scale, y: v * scale, z: 0 }));
}

/** Creates a 1000 x 1000 brush layer shown inside the given on-screen bounds. */
function mountBrush(bounds = { left: 0, top: 0, width: 1000, height: 1000 }, { atlas = ATLAS } = {}) {
   const canvas = document.createElement('canvas');
   canvas.width = 1000;
   canvas.height = 1000;
   canvas.getBoundingClientRect = () => bounds;
   canvas.setPointerCapture = vi.fn();
   const options = {
      settings: vi.fn(() => ({ color: '#ff0066', size: 12, opacity: 0.5 })),
      getAtlas: vi.fn(() => atlas),
      unavailable: vi.fn(),
      changed: vi.fn(),
   };
   const brush = createBrush(canvas, options);
   /** Dispatches a primary pointer event at a client position. */
   const pointer = (type, x, y, init = {}) => {
      const event = new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, button: 0, cancelable: true, ...init });
      canvas.dispatchEvent(event);
      return event;
   };
   /** The Ghostyle point under a camera position, with the identity mesh. */
   const at = (x, y) => nearestPoint(x / 1000, y / 1000, ATLAS.uv);
   return { canvas, brush, pointer, at, ...options };
}

describe('Ghostyle Editor brush', () => {
   afterEach(() => vi.restoreAllMocks());

   it('finds the UV coordinate under a camera position, on the triangle nearest to the camera', () => {
      const triangles = paintableTriangles(ATLAS.triangles);
      const found = locateOnMesh({ x: 500, y: 300 }, mesh(), 1000, 1000, ATLAS.uv, triangles);
      expect(found.u).toBeCloseTo(0.5, 9);
      expect(found.v).toBeCloseTo(0.3, 9);
      expect(found.scale).toBeCloseTo(1, 9);
      expect(locateOnMesh({ x: 250, y: 150 }, mesh(0.5), 1000, 1000, ATLAS.uv, triangles).scale).toBeCloseTo(2, 9);
      expect(locateOnMesh({ x: 5, y: 5 }, mesh(), 1000, 1000, ATLAS.uv, triangles)).toBeNull();

      // Two triangles on the same pixels: the one with the smaller z is in front.
      const uv = [[0, 0], [1, 0], [0, 1], [0.5, 0.5], [0.6, 0.5], [0.5, 0.6]];
      const points = [{ x: 0, y: 0, z: 5 }, { x: 1, y: 0, z: 5 }, { x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: -5 }, { x: 1, y: 0, z: -5 }, { x: 0, y: 1, z: -5 }];
      const front = locateOnMesh({ x: 10, y: 10 }, points, 100, 100, uv, [[0, 1, 2], [3, 4, 5]]);
      expect(front.u).toBeCloseTo(0.51, 9);
      expect(front.v).toBeCloseTo(0.51, 9);
   });

   it('asks for a face before it starts a stroke', () => {
      const { brush, pointer, unavailable, changed, canvas } = mountBrush();
      pointer('pointerdown', 500, 300);
      brush.update(mesh().slice(0, 400));
      pointer('pointerdown', 500, 300);
      expect(unavailable).toHaveBeenCalledTimes(2);
      const noAtlas = mountBrush(undefined, { atlas: null });
      noAtlas.brush.update(mesh());
      noAtlas.pointer('pointerdown', 500, 300);
      expect(noAtlas.unavailable).toHaveBeenCalledOnce();
      expect(canvas.setPointerCapture).not.toHaveBeenCalled();
      expect(changed).not.toHaveBeenCalled();
   });

   it('turns a click into a dot at the mirrored point of the face, as wide as the brush', () => {
      const { brush, canvas, pointer, changed, at } = mountBrush();
      brush.update(mesh());
      expect(pointer('pointerdown', 720, 624).defaultPrevented).toBe(true);
      expect(canvas.setPointerCapture).toHaveBeenCalledWith(1);
      pointer('pointerup', 720, 624);
      expect(changed).toHaveBeenCalledWith(1);
      expect(brush.shapes()).toEqual([{
         points: [at(280, 624)], stroke: '#ff0066', lineWidth: 12, lineCap: 'round', lineJoin: 'round', globalAlpha: 0.5,
      }]);
      // Camera pixel 280 is on the right eye of the person: vertex 33 is 0.28 of the map from the left.
      expect(Array.isArray(at(280, 624)) ? at(280, 624)[0] : at(280, 624)).toBe(33);
   });

   it('reads the pointer inside the letterboxed image and ignores the bars and the places outside the face', () => {
      const { brush, canvas, pointer, unavailable, at } = mountBrush({ left: 0, top: 0, width: 2000, height: 1000 });
      brush.update(mesh());
      expect(pointer('pointerdown', 100, 300).defaultPrevented).toBe(false);
      expect(pointer('pointerdown', 500 + 995, 5).defaultPrevented).toBe(false);
      expect(canvas.setPointerCapture).not.toHaveBeenCalled();
      expect(unavailable).not.toHaveBeenCalled();
      pointer('pointerdown', 500 + 500, 300);
      pointer('pointerup', 500 + 500, 300);
      expect(brush.shapes()[0].points).toEqual([at(500, 300)]);
   });

   it('adds a point after 2 px of movement and shows the stroke while it is in progress', () => {
      const { brush, pointer, changed, at } = mountBrush();
      brush.update(mesh());
      pointer('pointerdown', 500, 300);
      const started = brush.version;
      pointer('pointermove', 501, 300);
      pointer('pointermove', 510, 300);
      pointer('pointermove', 995, 5);
      pointer('pointermove', 520, 310);
      pointer('pointermove', 530, 310, { pointerId: 2 });
      expect(changed).not.toHaveBeenCalled();
      expect(brush.version).toBe(started + 2);
      expect(brush.shapes()[0].points).toEqual([at(500, 300), at(490, 300), at(480, 310)]);
      expect(brush.shapes()).toBe(brush.shapes());
      pointer('pointerup', 520, 310);
      expect(changed).toHaveBeenCalledWith(1);
   });

   it('writes the line width in thousandths of the map, from the size of the face on the camera', () => {
      const small = mountBrush();
      small.brush.update(mesh(0.5));
      small.pointer('pointerdown', 750, 150);
      small.pointer('pointerup', 750, 150);
      expect(small.brush.shapes()[0].lineWidth).toBeCloseTo(24, 6);

      const wide = mountBrush();
      wide.settings.mockReturnValue({ color: '#000000', size: 500, opacity: 1 });
      wide.brush.update(mesh());
      wide.pointer('pointerdown', 500, 300);
      wide.pointer('pointerup', 500, 300);
      expect(wide.brush.shapes()[0]).toMatchObject({ lineWidth: 200, stroke: '#000000' });
      expect(wide.brush.shapes()[0]).not.toHaveProperty('globalAlpha');
   });

   it('ends a stroke only for its own pointer, or when Brush is switched off', () => {
      const { brush, canvas, pointer, changed } = mountBrush();
      brush.update(mesh());
      pointer('pointerdown', 500, 300, { button: 2 });
      expect(canvas.setPointerCapture).not.toHaveBeenCalled();

      pointer('pointerdown', 500, 300);
      pointer('pointerdown', 520, 300, { pointerId: 2 });
      expect(canvas.setPointerCapture).toHaveBeenCalledOnce();
      pointer('pointerup', 520, 300, { pointerId: 2 });
      pointer('lostpointercapture', 520, 300, { pointerId: 2 });
      expect(changed).not.toHaveBeenCalled();
      pointer('pointercancel', 500, 300);
      expect(changed).toHaveBeenLastCalledWith(1);

      pointer('pointerdown', 520, 300, { pointerId: 3 });
      brush.finish();
      brush.finish();
      expect(changed.mock.calls).toEqual([[1], [2]]);
   });

   it('undoes the last stroke and clears all strokes, with the one in progress', () => {
      const { brush, pointer, changed, at } = mountBrush();
      brush.update(mesh());
      pointer('pointerdown', 500, 300);
      pointer('pointerup', 500, 300);
      pointer('pointerdown', 450, 350);
      pointer('pointerup', 450, 350);
      brush.undo();
      expect(changed).toHaveBeenLastCalledWith(1);
      expect(brush.shapes().map(shape => shape.points)).toEqual([[at(500, 300)]]);

      pointer('pointerdown', 450, 350);
      brush.clear();
      pointer('pointerup', 450, 350);
      expect(changed.mock.calls.at(-1)).toEqual([0]);
      expect(changed).toHaveBeenCalledTimes(4);
      expect(brush.shapes()).toEqual([]);
   });

   it('makes strokes that are valid shapes of a Ghostyle', () => {
      const { brush, pointer } = mountBrush();
      brush.update(mesh());
      pointer('pointerdown', 500, 300);
      pointer('pointerup', 500, 300);
      pointer('pointerdown', 400, 300);
      for (let x = 410; x <= 600; x += 10) pointer('pointermove', x, 320);
      pointer('pointerup', 600, 320);
      const check = validateGhostyle({ ...TRIANGLE, shapes: brush.shapes() });
      expect(check).toEqual({ ok: true, errors: [] });
   });
});
