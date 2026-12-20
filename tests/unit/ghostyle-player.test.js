import { describe, expect, it, vi } from 'vitest';
import { containedFrame, createBrush } from '../../lab-js/ghostyle-player/brush.js';
import { ghostyleDefaults, loadCatalog } from '../../lab-js/ghostyle-player/catalog.js';
import { indentJavaScript, readJavaScript } from '../../lab-js/ghostyle-player/editor.js';

describe('Ghostyle Player data', () => {
   it('resolves bundled names and module paths from the catalog location', async () => {
      const request = vi.fn(async () => ({
         ok: true,
         json: async () => [{ id: 'demo', name: 'Demo', url: 'ghostyles/demo.js' }],
      }));
      const manifest = new URL('https://example.test/nested/ghostyles.json');
      expect(await loadCatalog(manifest, request)).toEqual([
         { id: 'demo', name: 'Demo', url: 'https://example.test/nested/ghostyles/demo.js' },
      ]);
   });

   it('types UV defaults for existing modules and rejects source with no painter', () => {
      expect(ghostyleDefaults({
         paintUV() {},
         params: [
            { name: 'color', type: 'color', default: '#7af' },
            { name: 'alpha', type: 'range', default: 0.4 },
            { name: 'gap', type: 'bool', default: true },
         ],
      })).toEqual({ color: [119, 170, 255], alpha: 0.4, gap: true });
      expect(() => ghostyleDefaults({})).toThrow('Export onDraw or paintUV');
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


describe('Ghostyle editor', () => {
   it('classifies comments, keywords, literals and numbers in an unfinished draft', () => {
      const source = '// test\nexport const color = "#f00"; const n = 2; "';
      const result = readJavaScript(source);
      expect(result.complete).toBe(false);
      const styled = result.tokens.filter(token => token.style);
      expect(styled.map(token => [source.slice(token.start, token.end), token.style])).toEqual([
         ['// test', 'comment'],
         ['export', 'keyword'],
         ['const', 'keyword'],
         ['"#f00"', 'string'],
         ['const', 'keyword'],
         ['2', 'number'],
      ]);
   });

   it('indents delimiters while preserving multiline template and comment content', () => {
      const source = [
         'export function onDraw(ctx) {',
         'const sample = `first',
         '  second ${ctx.canvas.width}`;',
         '/* {',
         ' literal text */',
         'if (sample) {',
         'ctx.fillRect(',
         '0, 0, 10, 10',
         ');',
         '}',
         '}',
         '',
      ].join('\r\n');
      expect(indentJavaScript(source)).toBe([
         'export function onDraw(ctx) {',
         '   const sample = `first',
         '  second ${ctx.canvas.width}`;',
         '   /* {',
         ' literal text */',
         '   if (sample) {',
         '      ctx.fillRect(',
         '         0, 0, 10, 10',
         '      );',
         '   }',
         '}',
         '',
      ].join('\r\n'));
   });
});

/** Builds 68 separate landmarks, with eyes that give a tilted face frame. */
function face(transform = point => point) {
   return Array.from({ length: 68 }, (_, i) => transform({
      x: 40 + (i % 9) * 14,
      y: 30 + Math.floor(i / 9) * 17,
   }));
}

/** Rotates by 90°, scales by 2 and translates: the same face, moved in the frame. */
function moved(point) {
   return { x: 300 - 2 * point.y, y: 10 + 2 * point.x };
}

/** Records the canvas calls of the brush and of exported Ghostyles. */
function recorder() {
   const ctx = {};
   for (const name of ['clearRect', 'save', 'restore', 'beginPath', 'arc', 'fill', 'moveTo', 'quadraticCurveTo', 'lineTo', 'stroke']) {
      ctx[name] = vi.fn();
   }
   return ctx;
}

/** Compares recorded coordinates with expected ones, within float rounding. */
function expectPoints(calls, expected) {
   expect(calls).toHaveLength(expected.length);
   calls.forEach((call, i) => {
      expected[i].forEach((value, j) => expect(call[j]).toBeCloseTo(value, 6));
   });
}

/** Creates a 200 x 200 brush layer shown inside the given on-screen bounds. */
function mountBrush(bounds = { left: 0, top: 0, width: 200, height: 200 }) {
   const canvas = document.createElement('canvas');
   canvas.width = 200;
   canvas.height = 200;
   canvas.getBoundingClientRect = () => bounds;
   canvas.setPointerCapture = vi.fn();
   const ctx = recorder();
   canvas.getContext = vi.fn(() => ctx);
   const options = {
      settings: vi.fn(() => ({ color: '#ff0066', size: 12, opacity: 0.5 })),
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
   return { canvas, ctx, brush, pointer, ...options };
}

describe('Ghostyle Player brush', () => {
   it('asks for a face before it starts a stroke', () => {
      const { brush, ctx, pointer, unavailable, changed } = mountBrush();
      expect(pointer('pointerdown', 150, 60).defaultPrevented).toBe(false);
      pointer('pointerup', 150, 60);
      expect(unavailable).toHaveBeenCalledOnce();
      expect(changed).not.toHaveBeenCalled();

      brush.draw(face().slice(0, 67));
      pointer('pointerdown', 150, 60);
      expect(unavailable).toHaveBeenCalledTimes(2);
      expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 200, 200);
      expect(ctx.arc).not.toHaveBeenCalled();
   });

   it('stores a click as a dot on the mirrored source pixel and keeps it on the moving face', () => {
      const { brush, canvas, ctx, pointer, changed } = mountBrush();
      brush.draw(face());
      expect(pointer('pointerdown', 150, 60).defaultPrevented).toBe(true);
      expect(canvas.setPointerCapture).toHaveBeenCalledWith(1);
      pointer('pointerup', 150, 60);
      expect(changed).toHaveBeenCalledWith(1);

      brush.draw(face());
      expectPoints(ctx.arc.mock.calls, [[50, 60, 6]]);
      expect(ctx).toMatchObject({ fillStyle: '#ff0066', globalAlpha: 0.5, lineCap: 'round' });

      ctx.arc.mockClear();
      brush.draw(face(moved));
      const target = moved({ x: 50, y: 60 });
      expectPoints(ctx.arc.mock.calls, [[target.x, target.y, 12]]);
   });

   it('reads the pointer inside the letterboxed image and ignores the bars', () => {
      const { brush, canvas, ctx, pointer, unavailable, changed } = mountBrush({ left: 0, top: 0, width: 400, height: 200 });
      brush.draw(face());
      expect(pointer('pointerdown', 50, 60).defaultPrevented).toBe(false);
      pointer('pointerup', 50, 60);
      expect(canvas.setPointerCapture).not.toHaveBeenCalled();
      expect(unavailable).not.toHaveBeenCalled();
      expect(changed).not.toHaveBeenCalled();

      pointer('pointerdown', 150, 60);
      pointer('pointerup', 150, 60);
      brush.draw(face());
      expectPoints(ctx.arc.mock.calls, [[150, 60, 6]]);
   });

   it('adds a drag sample after 2 px of movement and draws the stroke while it is in progress', () => {
      const { brush, ctx, pointer, changed } = mountBrush();
      brush.draw(face());
      pointer('pointerdown', 150, 60);
      pointer('pointermove', 149, 60);
      pointer('pointermove', 140, 60);
      pointer('pointermove', 130, 70);
      pointer('pointermove', 130, 70, { pointerId: 2 });

      brush.draw(face());
      expect(changed).not.toHaveBeenCalled();
      expectPoints(ctx.moveTo.mock.calls, [[50, 60]]);
      expectPoints(ctx.quadraticCurveTo.mock.calls, [[60, 60, 65, 65]]);
      expectPoints(ctx.lineTo.mock.calls, [[70, 70]]);
      expect(ctx.stroke).toHaveBeenCalledOnce();
      expect(ctx.lineWidth).toBeCloseTo(12);

      pointer('pointerup', 130, 70);
      expect(changed).toHaveBeenCalledWith(1);
   });

   it('ends a stroke only for its own pointer, or when Brush is switched off', () => {
      const { brush, canvas, pointer, changed } = mountBrush();
      brush.draw(face());
      pointer('pointerdown', 150, 60, { button: 2 });
      expect(canvas.setPointerCapture).not.toHaveBeenCalled();

      pointer('pointerdown', 150, 60);
      pointer('pointerdown', 120, 60, { pointerId: 2 });
      expect(canvas.setPointerCapture).toHaveBeenCalledOnce();
      pointer('pointerup', 120, 60, { pointerId: 2 });
      pointer('lostpointercapture', 120, 60, { pointerId: 2 });
      expect(changed).not.toHaveBeenCalled();
      pointer('pointercancel', 150, 60);
      expect(changed).toHaveBeenLastCalledWith(1);

      pointer('pointerdown', 120, 60, { pointerId: 3 });
      brush.finish();
      brush.finish();
      expect(changed.mock.calls).toEqual([[1], [2]]);
   });

   it('undoes the last stroke and clears all strokes, with the one in progress', () => {
      const { brush, ctx, pointer, changed } = mountBrush();
      brush.draw(face());
      pointer('pointerdown', 150, 60);
      pointer('pointerup', 150, 60);
      pointer('pointerdown', 100, 120);
      pointer('pointerup', 100, 120);
      brush.undo();
      expect(changed).toHaveBeenLastCalledWith(1);
      ctx.arc.mockClear();
      brush.draw(face());
      expectPoints(ctx.arc.mock.calls, [[50, 60, 6]]);

      pointer('pointerdown', 100, 120);
      brush.clear();
      pointer('pointerup', 100, 120);
      expect(changed.mock.calls.at(-1)).toEqual([0]);
      expect(changed).toHaveBeenCalledTimes(4);
      ctx.arc.mockClear();
      brush.draw(face());
      expect(ctx.arc).not.toHaveBeenCalled();
   });

   it('exports a Ghostyle that draws the same strokes on a new face', () => {
      const { brush, ctx, pointer } = mountBrush();
      brush.draw(face());
      pointer('pointerdown', 150, 60);
      pointer('pointerup', 150, 60);
      pointer('pointerdown', 110, 100);
      pointer('pointermove', 100, 110);
      pointer('pointermove', 90, 100);
      pointer('pointerup', 90, 100);

      const source = brush.toSource();
      expect(source).toMatch(/==Ghostyle==[\s\S]*@name Brush Sketch[\s\S]*@slug brush-sketch[\s\S]*==\/Ghostyle==/);
      expect(source).toMatch(/export function onDraw\(ctx, landmarks\) \{/);
      const onDraw = new Function(`${source.replace('export function onDraw', 'function onDraw')}\nreturn onDraw;`)();

      const exported = recorder();
      onDraw(exported, { positions: face(moved) });
      Object.values(ctx).forEach(spy => spy.mockClear());
      brush.draw(face(moved));
      expect(exported.arc).toHaveBeenCalledOnce();
      expect(exported.lineTo).toHaveBeenCalledOnce();
      for (const name of ['arc', 'moveTo', 'quadraticCurveTo', 'lineTo', 'fill', 'stroke']) {
         expect(exported[name].mock.calls).toEqual(ctx[name].mock.calls);
      }
   });
});
