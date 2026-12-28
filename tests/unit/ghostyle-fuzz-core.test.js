import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ID_PATTERN, resolvePoint, validateGhostyle } from '../../lab-js/ghostyle-format.mjs';
import localfuzzer from '../../scripts-dev/localfuzzer/jobs-core.cjs';
import {
   ZONES,
   buildGhostyle,
   ghostyleId,
   clipToConvex,
   convexHull,
   convexPolygonsOverlap,
   deltaE2000,
   drawPalette,
   drawTrial,
   fixedPalette,
   meshToPx,
   mulberry32,
   normaliseRecipe,
   paretoFront,
   parseCssColour,
   polygonArea,
   poseFromMatrix,
   recipeHash,
   rgbToLab,
   scoreProfile,
   profileRow,
   escapes,
   selectTop,
   stratifiedSubset,
   trialSeed,
   recipeWithOptions, trialRecipeId,
   xterm256Pool,
   zonesOfMesh,
} from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';

const { PRESETS } = localfuzzer;

describe('ghostyle-fuzz core: randomness', () => {
   it('mulberry32 repeats for a seed and stays in [0, 1)', () => {
      const a = mulberry32(42);
      const b = mulberry32(42);
      const xs = Array.from({ length: 1000 }, () => a());
      expect(Array.from({ length: 1000 }, () => b())).toEqual(xs);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...xs)).toBeLessThan(1);
   });

   it('trial k of master seed S has seed S + k, wrapping at 2^32', () => {
      expect(trialSeed(100, 3)).toBe(103);
      expect(trialSeed(0xFFFFFFFF, 1)).toBe(0);
   });
});

describe('ghostyle-fuzz core: colour', () => {
   it('converts white and black to CIELAB', () => {
      const white = rgbToLab([255, 255, 255]);
      expect(white[0]).toBeCloseTo(100, 1);
      expect(Math.abs(white[1])).toBeLessThan(0.5);
      expect(rgbToLab([0, 0, 0])[0]).toBeCloseTo(0, 5);
   });

   it('matches the CIEDE2000 reference pairs (Sharma et al. 2005)', () => {
      expect(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 3);
      expect(deltaE2000([50, -1.3802, -84.2814], [50, 0, -82.7485])).toBeCloseTo(1.0, 3);
      expect(deltaE2000([2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514])).toBeCloseTo(0.9082, 3);
   });

   it('builds the xterm-256 pool without the 16 system colours', () => {
      const pool = xterm256Pool();
      expect(pool).toHaveLength(240);
      expect(pool[0]).toMatchObject({ xterm: 16, hex: '#000000' });
      expect(pool.find((c) => c.xterm === 231).hex).toBe('#ffffff');
      expect(pool.find((c) => c.xterm === 232).hex).toBe('#080808');
   });

   it('draws a repeatable, high-contrast, varied palette', () => {
      const skin = [68, 17, 13];
      const spec = { size: 4, contrast: 'luminance', quantile: 0.75, minPairDeltaE: 20 };
      const a = drawPalette(mulberry32(7), skin, spec);
      const b = drawPalette(mulberry32(7), skin, spec);
      expect(a).toEqual(b);
      expect(a.colours).toHaveLength(4);
      for (const c of a.colours) expect(c.deltaL).toBeGreaterThanOrEqual(a.contrastThreshold - 1e-9);
      for (let i = 0; i < 4; i += 1) {
         for (let j = i + 1; j < 4; j += 1) {
            expect(deltaE2000(a.colours[i].lab, a.colours[j].lab)).toBeGreaterThanOrEqual(a.usedMinPairDeltaE - 0.01);
         }
      }
   });
});

describe('ghostyle-fuzz core: geometry', () => {
   const square = (x, y, s) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];

   it('clips a polygon against a convex one', () => {
      expect(polygonArea(clipToConvex(square(0, 0, 10), square(5, 5, 10)))).toBeCloseTo(25, 6);
      expect(clipToConvex(square(0, 0, 1), square(5, 5, 1))).toHaveLength(0);
   });

   it('computes a convex hull', () => {
      const hull = convexHull([...square(0, 0, 4), { x: 2, y: 2 }, { x: 1, y: 3 }]);
      expect(hull).toHaveLength(4);
      expect(polygonArea(hull)).toBeCloseTo(16, 6);
   });

   it('reads pose from an identity transformation matrix in either layout', () => {
      const columnMajor = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, -40, 1];
      const rowMajor = [1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, -40, 0, 0, 0, 1];
      for (const data of [columnMajor, rowMajor]) {
         const pose = poseFromMatrix(data);
         expect(Math.abs(pose.yaw) + Math.abs(pose.pitch) + Math.abs(pose.roll)).toBeLessThan(1e-9);
      }
   });

   it('reads a pure yaw of 30 degrees', () => {
      const t = (30 * Math.PI) / 180;
      // Rotation about y, column-major.
      const data = [Math.cos(t), 0, -Math.sin(t), 0, 0, 1, 0, 0, Math.sin(t), 0, Math.cos(t), 0, 0, 0, -40, 1];
      const pose = poseFromMatrix(data);
      expect(Math.abs(pose.yaw)).toBeCloseTo(30, 1);
      expect(Math.abs(pose.pitch)).toBeLessThan(1e-6);
   });
});

describe('ghostyle-fuzz core: scores', () => {
   const row = (id, dAtlas, detection = 'ok') => ({ id, t: id, yaw: id, pitch: 0, detection, dAtlas, dPair: dAtlas, noise: 0.2 });

   it('scores a profile: escape rate, worst case, all lost', () => {
      const s = scoreProfile([row(0, 0.4), row(1, 0.7), row(2, null, 'lost'), row(3, 0.65, 'weak')]);
      expect(s.escapeRate).toBe(0.75);
      expect(s.worstCase).toBe(0.4);
      expect(s.allLost).toBe(false);
      expect(s.lost).toBe(1);
      const lost = scoreProfile([row(0, null, 'lost'), row(1, null, 'lost')]);
      expect(lost).toMatchObject({ escapeRate: 1, worstCase: null, allLost: true });
   });

   it('uses the unrounded distance and treats exactly 0.60 as a match', () => {
      const imprint = { id: 0, descriptor: [0] };
      const rows = [0.59999, 0.60, 0.60001].map(distance =>
         profileRow(imprint, [distance], [imprint], 'ok', 1));
      expect(rows.map(item => item.dAtlas)).toEqual([0.59999, 0.60, 0.60001]);
      expect(rows.map(item => escapes(item))).toEqual([false, false, true]);
      expect(scoreProfile([...rows, row(3, null, 'lost')])).toMatchObject({
         escapeRate: 0.5, lostRate: 0.25, descriptorEscape: 0.25,
         descriptorEscapeDetected: 0.3333,
      });
   });

   it('finds the Pareto front on (escapeRate, worstCase)', () => {
      const t = (escapeRate, worstCase, allLost = false) => ({ scores: { escapeRate, worstCase, allLost } });
      const a = t(0.9, 0.3);
      const b = t(0.5, 0.55);
      const c = t(0.4, 0.4); // dominated by b
      const d = t(1, null, true); // all lost beats everything
      expect(paretoFront([a, b, c])).toEqual(new Set([a, b]));
      expect(paretoFront([a, b, c, d])).toEqual(new Set([d]));
      expect(selectTop([a, b, c], 2)).toEqual([a, b]);
   });

   it('spreads the early-stopping subset across yaw', () => {
      const imprints = Array.from({ length: 30 }, (_, i) => ({ yaw: i - 15 }));
      const subset = stratifiedSubset(imprints, 5);
      expect(subset).toHaveLength(5);
      expect(subset).toContain(0);
      expect(subset).toContain(29);
   });
});

describe('ghostyle-fuzz core: recipe and Ghostyle source', () => {
   it('normalises a recipe, reading opacity 80 as 80 %', () => {
      const r = normaliseRecipe({ name: 'three bands', count: 3, lengthCm: 5, widthCm: 2, opacity: 80 });
      expect(r.opacity).toBe(0.8);
      expect(r.name).toBe('three-bands');
      expect(r.palette).toMatchObject({ pool: 'xterm256', size: 4, contrast: 'luminance' });
      expect(recipeHash(r)).toMatch(/^[0-9a-f]{8}$/);
   });

   it('rejects unknown recipe keys', () => {
      expect(() => normaliseRecipe({ widht: 2 })).toThrow(/unknown key/);
      expect(() => normaliseRecipe({ palette: { colours: 4 } })).toThrow(/unknown key/);
   });

   it('writes a valid Ghostyle with one shape for each stroke and the fragments as paths', () => {
      const uv = JSON.parse(readFileSync(resolve(__dirname, '../../data/face_canonical_uv.json'), 'utf8')).uv;
      const recipe = normaliseRecipe({ name: 'x', count: 2, opacity: 0.8 });
      const fragments = [[[0.4, 0.4], [0.45, 0.4], [0.45, 0.45]], [[0.45, 0.4], [0.5, 0.4], [0.5, 0.45], [0.45, 0.45]]];
      const ghostyle = buildGhostyle({
         recipe,
         recipeId: 'x-00000000',
         seed: 5,
         date: '2026-10-20',
         uv,
         palette: { colours: [{ hex: '#000000', xterm: 16, deltaL: 60 }] },
         strokes: [
            { colour: '#000000', uvPolygons: fragments },
            { colour: '#ffffff', uvPolygons: [] },
         ],
         measured: { escape_rate: 0.5, threshold: 0.6, tool: 'ghostyle-fuzz test' },
      });
      expect(validateGhostyle(ghostyle)).toEqual({ ok: true, errors: [] });
      expect(ghostyle).toMatchObject({
         id: 'fuzz-x-5',
         author: 'Ghostyle Fuzzer',
         created: '2026-10-20',
         generator: { tool: 'ghostyle-fuzz', recipeId: 'x-00000000', seed: 5, palette: ['#000000'], atlas: null },
         measured: { escape_rate: 0.5 },
      });
      expect(ghostyle.shapes).toHaveLength(1);
      expect(ghostyle.shapes[0]).toMatchObject({ fill: '#000000', globalAlpha: 0.8 });
      expect(ghostyle.shapes[0].paths).toHaveLength(2);
      ghostyle.shapes[0].paths.forEach((path, i) => path.forEach((point, j) => {
         const [u, v] = resolvePoint(point, uv);
         expect(Math.abs(u - fragments[i][j][0])).toBeLessThanOrEqual(0.00005 + 1e-12);
         expect(Math.abs(v - fragments[i][j][1])).toBeLessThanOrEqual(0.00005 + 1e-12);
      }));
      expect(trialRecipeId(recipe)).toBe(`x-${recipeHash(recipe)}-g2`);
      expect(trialRecipeId(recipe, 1)).toBe(`x-${recipeHash(recipe)}`);
   });

   it('names the Ghostyle of a trial after its recipe and seed, as a valid id', () => {
      expect(ghostyleId({ name: 'six-thin-lines' }, 1058)).toBe('fuzz-six-thin-lines-1058');
      expect(ghostyleId({ name: 'My Recipe_2' }, 7)).toBe('fuzz-my-recipe-2-7');
      expect(ghostyleId({ name: '' }, 7)).toBe('fuzz-trial-7');
      expect(ghostyleId({ name: 'six-thin-lines' }, 1)).toBe('fuzz-six-thin-lines-1');
      expect(ghostyleId({ name: 'x'.repeat(80) }, 7)).toMatch(/^fuzz-x{57}-7$/);
   });

   it('writes the options that change the strokes of a recipe in the id', () => {
      const id = (options, seed = 1) => ghostyleId(normaliseRecipe({ name: 'three-bands', ...options }), seed);
      expect(id({ pairedSeeds: true })).toBe('fuzz-three-bands-1');
      expect(id({ color: 'white' })).toBe('fuzz-three-bands-white-1');
      expect(id({ color: '#000' })).toBe('fuzz-three-bands-black-1');
      expect(id({ color: '#ff0000' })).toBe('fuzz-three-bands-ff0000-1');
      expect(id({ overlap: false })).toBe('fuzz-three-bands-no-overlap-1');
      expect(id({ overlap: false, zones: ['eyes'] })).toBe('fuzz-three-bands-no-overlap-eyes-1');
      expect(id({ zones: ['forehead', 'nose-cheeks', 'mouth-chin'] })).toBe('fuzz-three-bands-no-eyes-1');
      expect(id({ zones: ['eyes', 'nose-cheeks'] })).toBe('fuzz-three-bands-eyes-nose-cheeks-1');
      // The name of a bundled recipe has the option already.
      expect(id({ name: 'three-bands-white', color: 'white' })).toBe('fuzz-three-bands-white-1');
      expect(id({ name: 'three-bands-no-overlap', overlap: false })).toBe('fuzz-three-bands-no-overlap-1');
      // A long name is cut. The options and the seed stay.
      const long = id({ name: 'x'.repeat(40), color: '#123456', overlap: false, zones: ['nose-cheeks', 'mouth-chin'] }, 4294967295);
      expect(long).toMatch(/^fuzz-x+-123456-no-overlap-nose-cheeks-mouth-chin-4294967295$/);
      expect(ID_PATTERN.test(long)).toBe(true);
   });

   it('gives each trial of a preset its own id', () => {
      const recipe = (name) => JSON.parse(readFileSync(resolve('scripts-dev/ghostyle-fuzz/recipes', name), 'utf8'));
      for (const { plan } of Object.values(PRESETS)) {
         const ids = plan.cells.flatMap((cell) => {
            const options = {
               ...(cell.color && { color: cell.color }), ...(cell.noOverlap && { overlap: false }),
               ...(cell.zones && { zones: cell.zones }), ...(cell.paired && { pairedSeeds: true }),
            };
            const full = normaliseRecipe({ ...options, ...recipe(cell.recipe) });
            return Array.from({ length: cell.trials }, (_, k) => ghostyleId(full, cell.seed + k));
         });
         expect(new Set(ids).size).toBe(ids.length);
      }
   });
});

describe('ghostyle-fuzz core 1.1.0: forced colour, overlap, zones, paired seeds', () => {
   it('parses CSS colours and rejects the rest', () => {
      expect(parseCssColour('#0f0')).toEqual([0, 255, 0]);
      expect(parseCssColour('#FFFFFF')).toEqual([255, 255, 255]);
      expect(parseCssColour('RebeccaPurple')).toEqual([102, 51, 153]);
      expect(parseCssColour('rgb(1, 2, 3)')).toEqual([1, 2, 3]);
      expect(() => parseCssColour('blurple')).toThrow(/not a CSS/);
      expect(() => parseCssColour('rgb(300, 0, 0)')).toThrow(/0-255/);
      expect(() => parseCssColour('#ffffff80')).toThrow(/not a CSS/);
   });

   it('builds a one-colour palette with the contrast fields of a drawn one', () => {
      const p = fixedPalette('white', [60, 20, 15]);
      expect(p.colours).toHaveLength(1);
      expect(p.colours[0]).toMatchObject({ hex: '#ffffff', xterm: null, deltaL: 40 });
      expect(p.colours[0].deltaE).toBeGreaterThan(20);
   });

   it('detects overlapping convex polygons and accepts touching ones', () => {
      const sq = (x, y, s) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
      expect(convexPolygonsOverlap(sq(0, 0, 2), sq(1, 1, 2))).toBe(true);
      expect(convexPolygonsOverlap(sq(0, 0, 2), sq(3, 3, 2))).toBe(false);
      expect(convexPolygonsOverlap(sq(0, 0, 2), sq(2, 0, 2))).toBe(false); // shared edge
      expect(convexPolygonsOverlap(sq(0, 0, 4), sq(1, 1, 1))).toBe(true); // containment
      expect(convexPolygonsOverlap(sq(0, 0, 2), [{ x: 1, y: 3 }, { x: 3, y: 1 }, { x: 3, y: 3 }])).toBe(false); // diagonal near miss
   });

   it('keeps the 1.0.0 recipe hash when the new keys are absent or at their defaults', () => {
      const base = { name: 'three-bands', shape: 'line', count: 3, lengthCm: 5, widthCm: 2, opacity: 0.8, palette: { pool: 'xterm256', size: 4, contrast: 'luminance', quantile: 0.75, minPairDeltaE: 20 } };
      expect(recipeHash(normaliseRecipe(base))).toBe('1d7a652d');
      expect(recipeHash(normaliseRecipe({ ...base, overlap: true, pairedSeeds: false, zones: ZONES, color: null }))).toBe('1d7a652d');
      const hashes = new Set([recipeHash(normaliseRecipe({ ...base, color: 'white' })), recipeHash(normaliseRecipe({ ...base, overlap: false })), recipeHash(normaliseRecipe({ ...base, zones: ['eyes'] })), recipeHash(normaliseRecipe({ ...base, pairedSeeds: true }))]);
      expect(hashes.size).toBe(4);
      expect(hashes.has('1d7a652d')).toBe(false);
      // colour spelling does not change the recipe
      expect(recipeHash(normaliseRecipe({ ...base, color: 'white' }))).toBe(recipeHash(normaliseRecipe({ ...base, color: '#FFF' })));
      expect(normaliseRecipe({ ...base, zones: ['nose-cheeks', 'eyes'] }).zones).toEqual(['eyes', 'nose-cheeks']);
   });

   it('rejects bad values of the new keys and the colour + pairedSeeds combination', () => {
      expect(() => normaliseRecipe({ color: 'nope' })).toThrow(/not a CSS/);
      expect(() => normaliseRecipe({ overlap: 'no' })).toThrow(/true or false/);
      expect(() => normaliseRecipe({ zones: ['chin'] })).toThrow(/unknown zone/);
      expect(() => normaliseRecipe({ zones: [] })).toThrow(/non-empty/);
      expect(() => normaliseRecipe({ color: 'white', pairedSeeds: true })).toThrow(/exclude each other/);
   });

   it('splits escapeRate into lostRate and descriptorEscape', () => {
      const s = scoreProfile([{ detection: 'lost', dAtlas: null }, { detection: 'ok', dAtlas: 0.7 }, { detection: 'weak', dAtlas: 0.3 }, { detection: 'ok', dAtlas: 0.5 }]);
      expect(s).toMatchObject({ escapeRate: 0.5, lostRate: 0.25, descriptorEscape: 0.25, descriptorEscapeDetected: 0.3333, lost: 1 });
      expect(scoreProfile([{ detection: 'lost', dAtlas: null }]).descriptorEscapeDetected).toBeNull();
   });

   // A synthetic frontal face: the canonical UV layout as a 400×400 image (v grows upwards, image y downwards).
   function syntheticAnchor() {
      const data = JSON.parse(readFileSync(resolve(process.cwd(), 'data/face_canonical_uv.json'), 'utf8'));
      const mesh = data.uv.map(([u, v]) => [u, 1 - v, 0]);
      return { meshPx: meshToPx(mesh, 400, 400), pxPerCm: 400 / 14, triangles: data.triangles, uv: data.uv };
   }
   const skin = [60, 20, 15];

   it('cuts the face into four zones, top to bottom', () => {
      const z = zonesOfMesh(syntheticAnchor().meshPx);
      expect(z).toHaveLength(468);
      expect(z[10]).toBe('forehead'); // top of the forehead
      expect(z[468 - 1]).toBeDefined();
      expect(z[1]).toBe('nose-cheeks'); // nose tip
      expect(z[152]).toBe('mouth-chin'); // chin
      expect(z[33]).toBe('eyes'); // eye corner
      for (const zone of ZONES) expect(z.filter((v) => v === zone).length).toBeGreaterThan(10);
   });

   const recipeFolder = resolve(process.cwd(), 'scripts-dev/ghostyle-fuzz/recipes');
   // A makeup recipe needs a model for its pattern: ghostyle-fuzz-makeup.test.js.
   const recipeCases = readdirSync(recipeFolder).filter(file => file.endsWith('.json') && !file.startsWith('natural-makeup')).sort()
      .flatMap(name => [1, 2, 3].map(seed => ({ name, seed })));

   function buildRecipeGhostyle(name, seed, options) {
      const anchor = syntheticAnchor();
      const recipe = normaliseRecipe(recipeWithOptions(JSON.parse(readFileSync(resolve(recipeFolder, name), 'utf8')), options));
      const trial = drawTrial(seed, recipe, anchor, skin);
      return buildGhostyle({ ...trial, recipe, recipeId: trialRecipeId(recipe), date: '2026-12-20', uv: anchor.uv });
   }

   // Each geometry trial has its own timeout, even as the recipe list grows.
   it.each(recipeCases)('writes a valid Ghostyle for $name with seed $seed', ({ name, seed }) => {
      const ghostyle = buildRecipeGhostyle(name, seed);
      expect(validateGhostyle(ghostyle)).toEqual({ ok: true, errors: [] });
   });

   it('writes a valid Ghostyle for a long band with more than 64 fragments', () => {
      const ghostyle = buildRecipeGhostyle('three-bands.json', 1, { count: 1, lengthCm: 15 });
      expect(validateGhostyle(ghostyle)).toEqual({ ok: true, errors: [] });
      // A band of several centimetres crosses more than 64 triangles of the mesh.
      const largest = Math.max(...ghostyle.shapes.map(shape => shape.paths.length));
      expect(largest).toBeGreaterThan(64);
   });

   it('fixes the circle mix and reproduces the matching mixed trial', () => {
      const anchor = syntheticAnchor();
      const raw = JSON.parse(readFileSync(resolve(recipeFolder, 'circles.json'), 'utf8'));
      const mixed = normaliseRecipe(raw);
      const variants = [2, 3, 4].map(count => normaliseRecipe(recipeWithOptions(raw, { count })));
      for (const seed of [1000, 1001, 1014, 1018]) {
         const original = drawTrial(seed, mixed, anchor, skin);
         for (const [index, recipe] of variants.entries()) {
            const trial = drawTrial(seed, recipe, anchor, skin);
            expect(trial.strokes.map(s => s.kind).join(' ')).toBe(['disk ring', 'disk disk ring', 'disk disk ring ring'][index]);
            if (original.strokes.length === recipe.count) expect(trial).toEqual(original);
         }
      }
      expect(() => normaliseRecipe({ ...mixed, count: 2.5 })).toThrow(/circle count/);
   });

   it('draws the same strokes for a seed with --color and --paired, unlike the default', () => {
      const base = normaliseRecipe({ name: 'x', count: 3 });
      const anchor = syntheticAnchor();
      const centres = (recipe, s = 7) => drawTrial(s, recipe, anchor, s === 7 ? skin : skin).strokes.map((st) => st.centreIndex);
      const white = centres(normaliseRecipe({ name: 'x', count: 3, color: 'white' }));
      const paired = centres(normaliseRecipe({ name: 'x', count: 3, pairedSeeds: true }));
      expect(white).toEqual(paired);
      // the default stream depends on how many palette draws the skin caused: another skin, other strokes
      const defaultA = drawTrial(7, base, anchor, [60, 20, 15]).strokes.map((st) => st.centreIndex);
      const pairedB = drawTrial(7, normaliseRecipe({ name: 'x', count: 3, pairedSeeds: true }), anchor, [35, 15, 20]).strokes.map((st) => st.centreIndex);
      expect(pairedB).toEqual(paired);
      expect(defaultA).not.toEqual(paired);
   });

   it('measures mesh coverage with the eye and mouth openings removed', () => {
      const recipe = normaliseRecipe({ count: 1, lengthCm: 30, widthCm: 30, color: 'white' });
      const { strokes, coverage } = drawTrial(1, recipe, syntheticAnchor(), skin);
      // The rectangle covers the entire anchor. No fragment covers the 46
      // opening triangles or the 8 iris triangles in the 906-triangle atlas.
      expect(strokes[0].uvPolygons).toHaveLength(852);
      expect(strokes[0].regions.eyes).toBe(0);
      expect(strokes[0].regions.lips).toBeGreaterThan(0);
      expect(coverage).toBeGreaterThan(0.95);
      expect(coverage).toBeLessThan(1);
   });

   it('restricts stroke centres to the zones and refuses overlaps', () => {
      const anchor = syntheticAnchor();
      const zones = zonesOfMesh(anchor.meshPx);
      for (let seed = 1; seed <= 5; seed += 1) {
         const t = drawTrial(seed, normaliseRecipe({ name: 'x', count: 4, zones: ['nose-cheeks'] }), anchor, skin);
         expect(t.strokes.map((s) => zones[s.centreIndex])).toEqual(['nose-cheeks', 'nose-cheeks', 'nose-cheeks', 'nose-cheeks']);
         const n = drawTrial(seed, normaliseRecipe({ name: 'x', count: 6, lengthCm: 4, widthCm: 1, overlap: false }), anchor, skin);
         const polys = n.strokes.map((s) => s.anchorPolygonPx.map(([x, y]) => ({ x, y })));
         for (let i = 0; i < polys.length; i += 1) for (let j = i + 1; j < polys.length; j += 1) expect(convexPolygonsOverlap(polys[i], polys[j])).toBe(false);
      }
      expect(() => drawTrial(1, normaliseRecipe({ name: 'x', count: 50, lengthCm: 10, widthCm: 5, overlap: false }), anchor, skin)).toThrow(/without overlap/);
   });
});
