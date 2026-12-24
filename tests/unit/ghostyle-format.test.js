import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
   ERASE,
   GHOSTYLE_FORMAT,
   GHOSTYLE_MESH,
   ID_PATTERN,
   LIMITS,
   LINE_WIDTH,
   MESH_POINT_COUNT,
   isCssColor,
   isPoint,
   nearestPoint,
   paintGhostyle,
   parseGhostyle,
   resolvePoint,
   stringifyGhostyle,
   stringifyJson,
   validateGhostyle,
} from '../../lab-js/ghostyle-format.mjs';

const ROOT = path.resolve(__dirname, '../..');
const ATLAS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/face_canonical_uv.json'), 'utf8'));

/** A valid Ghostyle with the given shapes. */
function ghostyle(shapes = [{ points: [2, 8, 10], fill: '#c0306a' }], extra = {}) {
   return { format: GHOSTYLE_FORMAT, id: 'test-ghostyle', mesh: GHOSTYLE_MESH, generator: { tool: 'test' }, ...extra, shapes };
}

/** Errors of a Ghostyle with one shape. */
function shapeErrors(shape) {
   return validateGhostyle(ghostyle([shape])).errors;
}

/** Small UV map: three known vertices, the others at the origin. */
function smallUv() {
   const uv = Array.from({ length: MESH_POINT_COUNT }, () => [0, 0]);
   uv[0] = [0.1, 0.2];
   uv[1] = [0.3, 0.2];
   uv[2] = [0.2, 0.4];
   return uv;
}

/** Records the canvas calls and the state at each fill and stroke. */
function recorder({ conic = true } = {}) {
   const calls = [];
   const state = { globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1, fillStyle: '#000', strokeStyle: '#000' };
   const stack = [];
   const ctx = new Proxy(state, {
      get(target, key) {
         if (key in target) return target[key];
         if (key === 'createConicGradient' && !conic) return undefined;
         return (...args) => {
            calls.push([key, ...args]);
            if (key === 'save') stack.push({ ...target });
            if (key === 'restore') Object.assign(target, stack.pop());
            if (key === 'fill' || key === 'stroke') calls.at(-1).push({ ...target });
            if (key.startsWith('create')) return { kind: key, args, stops: [], addColorStop(...stop) { this.stops.push(stop); } };
            return undefined;
         };
      },
   });
   return { ctx, calls, state };
}

describe('Ghostyle format: check', () => {
   it('accepts the Ghostyles of the repository', () => {
      const folder = path.join(ROOT, 'ghostyles');
      const files = fs.readdirSync(folder).filter(name => name.endsWith('.json'));
      expect(files.length).toBeGreaterThan(0);
      for (const name of files) {
         const parsed = parseGhostyle(fs.readFileSync(path.join(folder, name), 'utf8'));
         expect(`${parsed.id}.json`).toBe(name);
      }
   });

   it('reports each problem of the top fields with its name', () => {
      const { ok, errors } = validateGhostyle({
         format: 'ghostyle/0', id: 'Bad Id', mesh: 'other', description: 'A name is not a field', author: '', created: '2026-13-40',
         generator: [], measured: 'high', shapes: [],
      });
      expect(ok).toBe(false);
      expect(errors).toEqual([
         'unknown key "description"',
         'format: must be "ghostyle/1"',
         expect.stringMatching(/^id: /),
         'mesh: must be "mediapipe-face-468"',
         expect.stringMatching(/^author: /),
         'created: must be a date as YYYY-MM-DD',
         'generator: must be an object with the "tool" that made the Ghostyle',
         'measured: must be an object',
         'shapes: must be a list of 1 to 500 shapes',
      ]);
      expect(validateGhostyle([]).errors).toEqual(['The Ghostyle must be a JSON object']);
   });

   it('requires the tool that made the Ghostyle, and checks its parent and method', () => {
      const errors = generator => validateGhostyle(ghostyle(undefined, { generator })).errors;
      expect(errors({ tool: 'ghostyle-showroom', parent: 'fuzz-six-thin-lines-1058', method: 'less-paint', tests: 40 })).toEqual([]);
      expect(validateGhostyle({ ...ghostyle(), generator: undefined }).errors)
         .toEqual(['generator: must be an object with the "tool" that made the Ghostyle']);
      expect(errors({})).toEqual(['generator.tool: must have 1 to 40 lower case letters, digits or hyphens']);
      expect(errors({ tool: 'Ghostyle Fuzzer' })).toEqual(['generator.tool: must have 1 to 40 lower case letters, digits or hyphens']);
      expect(errors({ tool: 'x', parent: 'Not An Id', method: 'x'.repeat(41) })).toEqual([
         'generator.parent: must be the id of a Ghostyle',
         'generator.method: must have 1 to 40 lower case letters, digits or hyphens',
      ]);
   });

   it('accepts ids of 3 to 64 lower case letters, digits and hyphens', () => {
      for (const id of ['abc', 'fuzz-six-thin-lines-1058', 'showroom-k3x9q2ab', 'showroom-quiet-falcon-42', 'a'.repeat(64)]) expect(ID_PATTERN.test(id)).toBe(true);
      for (const id of ['ab', 'a'.repeat(65), '-abc', 'abc-', 'ABC', 'a_b', 'a.b']) expect(ID_PATTERN.test(id)).toBe(false);
   });

   it('accepts a mesh vertex from 0 to 467, alone or with an offset of at most 1000', () => {
      for (const point of [0, 467, [10, 4, -3], [10, 1000, -1000], [10, 0.5, 0]]) expect(isPoint(point)).toBe(true);
      for (const point of [468, 477, -1, 1.5, '2', [10, 4], [10, 1001, 0], [468, 0, 0], [10, Number.NaN, 0], null]) {
         expect(isPoint(point)).toBe(false);
      }
   });

   it('needs three points to fill and one point to stroke', () => {
      expect(shapeErrors({ points: [1, 2], fill: 'red' })).toEqual(['shapes[0].points: must be a list of at least 3 points']);
      expect(shapeErrors({ points: [1], stroke: 'red' })).toEqual([]);
      expect(shapeErrors({ paths: [[1, 2, 3], [4, 5]], fill: 'red' })).toEqual(['shapes[0].paths[1]: must be a list of at least 3 points']);
      expect(shapeErrors({ points: [1, 2, 3] })).toEqual(['shapes[0]: must have "fill", "stroke" or both']);
      expect(shapeErrors({ points: [1, 2, 3], paths: [[1, 2, 3]], fill: 'red' })).toEqual(['shapes[0]: must have "points" or "paths", not both']);
      expect(shapeErrors({ points: [1, 2, 999], fill: 'red' })).toEqual([expect.stringMatching(/^shapes\[0\]\.points\[2\]: not a valid point/)]);
   });

   it('accepts only the keys of the Canvas API that the format lists', () => {
      expect(shapeErrors({
         points: [1, 2, 3], fill: 'red', stroke: 'blue', fillRule: 'evenodd', closePath: true, globalAlpha: 0.5,
         globalCompositeOperation: 'multiply', lineWidth: 6, lineCap: 'round', lineJoin: 'bevel', miterLimit: 4,
         setLineDash: [4, 2], lineDashOffset: -3, shadowBlur: 10, shadowColor: 'rgba(0, 0, 0, 0.5)', shadowOffsetX: 2, shadowOffsetY: -2,
      })).toEqual([]);
      expect(shapeErrors({ points: [1, 2, 3], fill: 'red', font: '10px serif', globalCompositeOperation: 'destination-in' })).toEqual([
         'shapes[0]: unknown key "font"',
         'shapes[0].globalCompositeOperation: must be one of source-over, multiply, screen, overlay, darken, lighten, color-dodge, color-burn, hard-light, soft-light, difference, exclusion, hue, saturation, color, luminosity, destination-out',
      ]);
      expect(shapeErrors({ points: [1, 2], stroke: '#000000', globalCompositeOperation: ERASE })).toEqual([]);
      expect(shapeErrors({ points: [1, 2, 3], fill: 'red', globalAlpha: 2, lineWidth: 0, closePath: 'yes', setLineDash: [4, 300] })).toEqual([
         'shapes[0].closePath: must be true or false',
         'shapes[0].globalAlpha: must be a number from 0 to 1',
         'shapes[0].lineWidth: must be a number from 0.1 to 200 thousandths of the UV map',
         'shapes[0].setLineDash[1]: must be a number from 0 to 200 thousandths of the UV map',
      ]);
   });

   it('accepts a gradient that names one canvas constructor, with points, lengths and colour stops', () => {
      const stops = [[0, '#ffffff'], [1, 'transparent']];
      expect(shapeErrors({ points: [1, 2, 3], fill: { createLinearGradient: [10, [152, 0, 5]], addColorStop: stops } })).toEqual([]);
      expect(shapeErrors({ points: [1, 2, 3], fill: { createRadialGradient: [1, 0, 1, 40], addColorStop: stops } })).toEqual([]);
      expect(shapeErrors({ points: [1, 2, 3], stroke: { createConicGradient: [90, 1], addColorStop: stops } })).toEqual([]);
      expect(shapeErrors({ points: [1, 2, 3], fill: { createLinearGradient: [10], addColorStop: stops } })).toEqual([
         'shapes[0].fill.createLinearGradient: must be a list of 2 values (point, point)',
      ]);
      expect(shapeErrors({ points: [1, 2, 3], fill: { createLinearGradient: [10, 20], createRadialGradient: [1, 0, 1, 4], addColorStop: stops } })).toEqual([
         'shapes[0].fill: must have one of createLinearGradient, createRadialGradient, createConicGradient',
      ]);
      expect(shapeErrors({ points: [1, 2, 3], fill: { createRadialGradient: [1, -1, 999, 40], addColorStop: [[2, 'red'], [0.5, 'url(x)'], 'red'] } })).toEqual([
         'shapes[0].fill.createRadialGradient[1]: must be a number from 0 to 1000 thousandths of the UV map',
         'shapes[0].fill.createRadialGradient[2]: not a valid point',
         'shapes[0].fill.addColorStop[0]: offset must be from 0 to 1',
         'shapes[0].fill.addColorStop[1]: "url(x)" is not a supported CSS colour',
         'shapes[0].fill.addColorStop[2]: must be [offset, colour]',
      ]);
      expect(shapeErrors({ points: [1, 2, 3], fill: { createLinearGradient: [1, 2], addColorStop: [], repeat: true } })).toEqual([
         'shapes[0].fill: unknown key "repeat"',
         'shapes[0].fill.addColorStop: must be a list of 1 to 16 [offset, colour] pairs',
      ]);
   });

   it('accepts CSS colours that every browser paints, and nothing that loads or runs', () => {
      for (const colour of ['#abc', '#abcd', '#aabbcc', '#aabbccdd', 'RebeccaPurple', 'transparent', 'rgb(1, 2, 3)', 'rgba(1,2,3,0.5)',
         'rgb(10% 20% 30% / 50%)', 'hsl(120, 50%, 50%)', 'hsla(120deg 50% 50% / 0.2)', 'hsl(0.5turn, 10%, 10%)']) {
         expect(isCssColor(colour), colour).toBe(true);
      }
      for (const colour of ['#12345', 'url(x)', 'var(--red)', 'red; background: url(x)', 'linear-gradient(red, blue)',
         'currentcolor', 'oklch(0.5 0.1 10)', 'rgb(1, 2)', 'notacolour', '', 7, null]) {
         expect(isCssColor(colour), String(colour)).toBe(false);
      }
   });

   it('limits the number of shapes, points and bytes', () => {
      const many = Array.from({ length: LIMITS.shapes + 1 }, () => ({ points: [1, 2, 3], fill: 'red' }));
      expect(validateGhostyle(ghostyle(many)).errors).toEqual(['shapes: must be a list of 1 to 500 shapes']);
      const long = Array.from({ length: LIMITS.points + 1 }, (_, i) => i % MESH_POINT_COUNT);
      expect(validateGhostyle(ghostyle([{ points: long, stroke: 'red' }])).errors).toEqual(['shapes: 20001 points, the limit is 20000']);
      const big = JSON.stringify(ghostyle(undefined, { generator: { tool: 'test', note: 'x'.repeat(LIMITS.bytes) } }));
      expect(() => parseGhostyle(big)).toThrow(/bytes, the limit is 262144/);
   });

   it('parses a file and lists each problem of an invalid one', () => {
      expect(parseGhostyle(JSON.stringify(ghostyle()))).toEqual(ghostyle());
      expect(() => parseGhostyle('{ "format": ')).toThrow(/not valid JSON/);
      let thrown;
      try {
         parseGhostyle(JSON.stringify(ghostyle([{ points: [1], fill: 'nope' }])));
      } catch (error) {
         thrown = error;
      }
      expect(thrown.message).toBe('The Ghostyle has 2 error(s): shapes[0].points: must be a list of at least 3 points');
      expect(thrown.errors).toHaveLength(2);
   });

   it('writes a short shape on one line and a long one on lines of a readable length', () => {
      const value = ghostyle([
         { points: [2, 8, 10], fill: 'red' },
         { points: Array.from({ length: 12 }, (_, i) => [i, 2.5, -3]), stroke: 'blue', lineWidth: 2 },
      ], { generator: { tool: 'test', seed: 1 } });
      const text = stringifyGhostyle(value);
      expect(text.slice(text.indexOf('  "generator"'))).toBe([
         '  "generator": { "tool": "test", "seed": 1 },',
         '  "shapes": [',
         '    { "points": [2, 8, 10], "fill": "red" },',
         '    {',
         '      "points": [',
         '        [0, 2.5, -3], [1, 2.5, -3], [2, 2.5, -3], [3, 2.5, -3],',
         '        [4, 2.5, -3], [5, 2.5, -3], [6, 2.5, -3], [7, 2.5, -3],',
         '        [8, 2.5, -3], [9, 2.5, -3], [10, 2.5, -3], [11, 2.5, -3]',
         '      ],',
         '      "stroke": "blue",',
         '      "lineWidth": 2',
         '    }',
         '  ]',
         '}',
         '',
      ].join('\n'));
      expect(parseGhostyle(text)).toEqual(value);
   });

   it('writes each Ghostyle of the site without a long line, and does not change it', () => {
      const folder = path.resolve(__dirname, '../../ghostyles');
      for (const name of fs.readdirSync(folder).filter(file => file.endsWith('.json'))) {
         const value = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
         const text = stringifyGhostyle(value);
         expect(JSON.stringify(JSON.parse(text)), name).toBe(JSON.stringify(value));
         // JSON has no way to write one text on two lines.
         const long = text.split('\n').filter(line => line.length > LINE_WIDTH && !line.includes('"note": '));
         expect(long, name).toEqual([]);
      }
   });

   it('writes any JSON value as JSON.stringify does, with another layout', () => {
      const values = [null, 'a "b" \u2028', -1.5e-7, [], {}, [null, true, []], { a: undefined, b: { c: [[], {}] } },
         { long: 'x'.repeat(100), list: ['y'.repeat(100), [1, 2]] }, Array.from({ length: 60 }, (_, i) => ({ i }))];
      for (const value of values) {
         const text = stringifyJson(value);
         expect(JSON.stringify(JSON.parse(text))).toBe(JSON.stringify(value));
         expect(text.endsWith('\n')).toBe(true);
      }
   });
});

describe('Ghostyle format: points', () => {
   it('moves a point right on the photograph and up to the forehead with positive offsets', () => {
      const chin = resolvePoint(152, ATLAS.uv);
      const forehead = resolvePoint(10, ATLAS.uv);
      expect(forehead[1]).toBeGreaterThan(chin[1]);
      const rightEye = resolvePoint(33, ATLAS.uv);
      const leftEye = resolvePoint(263, ATLAS.uv);
      expect(leftEye[0]).toBeGreaterThan(rightEye[0]);
      const moved = resolvePoint([152, 4, -3], ATLAS.uv);
      expect(moved[0]).toBeCloseTo(chin[0] + 0.004, 12);
      expect(moved[1]).toBeCloseTo(chin[1] - 0.003, 12);
   });

   it('writes a UV position as the nearest vertex and an offset with one decimal', () => {
      const [u, v] = ATLAS.uv[1];
      expect(nearestPoint(u, v, ATLAS.uv)).toBe(1);
      expect(nearestPoint(u + 0.00412, v - 0.00297, ATLAS.uv)).toEqual([1, 4.1, -3]);
      for (let i = 0; i < 200; i += 1) {
         const target = [0.2 + (i % 20) * 0.03, 0.1 + Math.floor(i / 20) * 0.08];
         const back = resolvePoint(nearestPoint(...target, ATLAS.uv), ATLAS.uv);
         expect(Math.abs(back[0] - target[0])).toBeLessThanOrEqual(0.00005 + 1e-12);
         expect(Math.abs(back[1] - target[1])).toBeLessThanOrEqual(0.00005 + 1e-12);
      }
   });

   it('never refers to the iris when it writes a point', () => {
      const [u, v] = ATLAS.uv[473];
      const point = nearestPoint(u, v, ATLAS.uv);
      expect(Array.isArray(point) ? point[0] : point).toBeLessThan(MESH_POINT_COUNT);
   });
});

describe('Ghostyle format: painting', () => {
   it('fills each path at the UV position of its points, with the state of its shape only', () => {
      const { ctx, calls, state } = recorder();
      paintGhostyle(ctx, ghostyle([
         { paths: [[0, 1, 2], [[0, 10, 0], 1, 2]], fill: '#c0306a', fillRule: 'evenodd', globalAlpha: 0.5, globalCompositeOperation: 'multiply' },
      ]), smallUv(), 1000);
      expect(calls.filter(([name]) => ['moveTo', 'lineTo'].includes(name))).toEqual([
         ['moveTo', 100, 200], ['lineTo', 300, 200], ['lineTo', 200, 400],
         ['moveTo', 110, 200], ['lineTo', 300, 200], ['lineTo', 200, 400],
      ]);
      const fill = calls.find(([name]) => name === 'fill');
      expect(fill.slice(1, 2)).toEqual(['evenodd']);
      expect(fill[2]).toMatchObject({ fillStyle: '#c0306a', globalAlpha: 0.5, globalCompositeOperation: 'multiply' });
      expect(state).toMatchObject({ globalAlpha: 1, globalCompositeOperation: 'source-over' });
   });

   it('scales lengths with the texture and draws a stroke of one point as a dot', () => {
      const shape = { points: [0], stroke: 'blue', lineWidth: 6, shadowBlur: 3, shadowColor: 'black', shadowOffsetY: -2, setLineDash: [4, 2] };
      const small = recorder();
      paintGhostyle(small.ctx, ghostyle([shape]), smallUv(), 1000);
      const big = recorder();
      paintGhostyle(big.ctx, ghostyle([shape]), smallUv(), 2000);
      expect(small.calls.find(([name]) => name === 'arc')).toEqual(['arc', 100, 200, 3, 0, Math.PI * 2]);
      expect(big.calls.find(([name]) => name === 'arc')).toEqual(['arc', 200, 400, 6, 0, Math.PI * 2]);
      expect(big.calls.find(([name]) => name === 'setLineDash')).toEqual(['setLineDash', [8, 4]]);
      expect(big.calls.find(([name]) => name === 'fill').at(-1)).toMatchObject({ fillStyle: 'blue', shadowBlur: 6, shadowOffsetY: -4, lineWidth: 12 });
      expect(big.calls.some(([name]) => name === 'stroke')).toBe(false);
   });

   it('strokes a line and closes it only when closePath is true', () => {
      const open = recorder();
      paintGhostyle(open.ctx, ghostyle([{ points: [0, 1, 2], stroke: 'red' }]), smallUv(), 1000);
      expect(open.calls.some(([name]) => name === 'closePath')).toBe(false);
      expect(open.calls.find(([name]) => name === 'stroke')[1]).toMatchObject({ strokeStyle: 'red', lineWidth: 1 });
      const closed = recorder();
      paintGhostyle(closed.ctx, ghostyle([{ points: [0, 1, 2], stroke: 'red', closePath: true }]), smallUv(), 1000);
      expect(closed.calls.some(([name]) => name === 'closePath')).toBe(true);
   });

   it('builds gradients from points and lengths, and falls back to the first colour without conic gradients', () => {
      const stops = [[0, '#ffffff'], [1, 'transparent']];
      const { ctx, calls } = recorder();
      paintGhostyle(ctx, ghostyle([
         { points: [0, 1, 2], fill: { createLinearGradient: [0, [1, 0, 100]], addColorStop: stops } },
         { points: [0, 1, 2], fill: { createRadialGradient: [0, 10, 2, 50], addColorStop: stops } },
         { points: [0, 1, 2], stroke: { createConicGradient: [90, 2], addColorStop: stops } },
      ]), smallUv(), 1000);
      const fills = calls.filter(([name]) => name === 'fill').map(call => call.at(-1).fillStyle);
      const near = (actual, expected) => expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 9));
      expect(fills[0]).toMatchObject({ kind: 'createLinearGradient', stops });
      near(fills[0].args, [100, 200, 300, 300]);
      expect(fills[1]).toMatchObject({ kind: 'createRadialGradient', stops });
      near(fills[1].args, [100, 200, 10, 200, 400, 50]);
      const conic = calls.find(([name]) => name === 'stroke').at(-1).strokeStyle;
      expect(conic.kind).toBe('createConicGradient');
      expect(conic.args[0]).toBeCloseTo(Math.PI / 2, 12);
      expect(conic.args.slice(1)).toEqual([200, 400]);

      const old = recorder({ conic: false });
      paintGhostyle(old.ctx, ghostyle([{ points: [0, 1, 2], fill: { createConicGradient: [0, 2], addColorStop: stops } }]), smallUv(), 1000);
      expect(old.calls.find(([name]) => name === 'fill').at(-1).fillStyle).toBe('#ffffff');
   });

   it('paints the shapes in the order of the file', () => {
      const { ctx, calls } = recorder();
      paintGhostyle(ctx, ghostyle([
         { points: [0, 1, 2], fill: 'red' },
         { points: [0, 1], stroke: 'blue' },
      ]), smallUv(), 1000);
      expect(calls.filter(([name]) => name === 'fill' || name === 'stroke').map(([name]) => name)).toEqual(['fill', 'stroke']);
      expect(vi.isMockFunction(ctx.fill)).toBe(false);
   });
});

describe('the Ghostyles of the site', () => {
   it('name a project of the list in generator.inspiredBy, and tell its background', () => {
      const read = file => JSON.parse(fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8'));
      const slugs = read('projects/PROJECTS.json').projects.map(project => project.slug);
      const inspired = read('ghostyles.json').map(({ url }) => read(url).generator).filter(generator => generator.inspiredBy);
      expect(inspired.length).toBeGreaterThan(0);
      for (const { inspiredBy, background } of inspired) {
         expect(slugs).toContain(inspiredBy);
         expect(background.length).toBeGreaterThan(0);
         expect(background.every(line => typeof line === 'string')).toBe(true);
      }
   });
});
