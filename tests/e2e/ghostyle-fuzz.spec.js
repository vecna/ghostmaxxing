import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import reportModule from '../../scripts-dev/ghostyle-fuzz/report.cjs';
import { scoreProfile } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';

const THRESHOLDS = JSON.parse(readFileSync('scripts-dev/research/match-threshold/thresholds.json', 'utf8'));

/** A report with four poses, two generated patterns for face-api and one of them for SFace. */
function thresholdReport() {
   const imprints = [-15, -5, 5, 15].map((yaw, id) => ({ id, t: id, yaw, pitch: 0, roll: 0, bin: [Math.floor(yaw / 10), 0], noise: 0.1, width: 160, height: 120 }));
   const pattern = (seed, threshold, distances) => {
      const rows = distances.map((dAtlas, id) => ({ id, yaw: imprints[id].yaw, detection: dAtlas === null ? 'lost' : 'ok', dAtlas, dPair: dAtlas }));
      return { recipeId: 'recipe-one', seed, pruned: false, recipe: { name: 'recipe-one', opacity: 0.8 }, rows, coverage: 0.1, scores: scoreProfile(rows, threshold) };
   };
   const [strict] = THRESHOLDS['face-api'].slice(-1);
   // Pattern 10 is just above the strictest threshold in each pose. Pattern 11 is near 0.60 in one pose, and very near its own face in the others.
   const above = strict.threshold + 0.001;
   return {
      threshold: 0.6, atlasArg: 'pose-atlas.json', runs: [{ seed: 10 }],
      atlas: { source: { file: 'fixture.mp4', width: 160, height: 120, fps: 30, duration: 3 }, imprints, anchorId: 1, config: { bin: 10 }, presence: { gaps: [] }, unrecognisedBins: [] },
      trials: [pattern(10, 0.6, [above, above, above, above]), pattern(11, 0.6, [0.62, 0.1, 0.1, null])],
      models: [
         { engine: 'yunet-sface', name: 'SFace', threshold: 1.128, thresholdFrom: 'a test', clean: { imprints: 4, found: 4 }, patterns: [pattern(10, 1.128, [1.1, 1.1, 0.2, 0.2])] },
         { engine: 'other', name: 'Other', threshold: 0.9, thresholdFrom: 'a test', clean: { imprints: 4, found: 4 }, patterns: [pattern(10, 0.9, [1, 0.2, 0.2, 0.2])] },
      ],
   };
}

test('the threshold of the report changes the scores from the saved distances only', async ({ page }) => {
   const data = thresholdReport();
   const strict = THRESHOLDS['face-api'].at(-1);
   const errors = [];
   page.on('pageerror', (error) => errors.push(error.message));
   await page.setContent(reportModule.buildReportHtml(data));
   const choice = page.locator('#threshold');
   const seeds = () => page.locator('#board tbody tr td:nth-child(3)').allTextContents();
   const escapeRates = () => page.locator('#board tbody tr td:nth-child(4)').allTextContents();
   const modelRow = (engine) => page.locator(`#models [data-engine="${engine}"] tbody tr`).first().locator('td').nth(2);
   const matchLine = page.locator('#profile svg text', { hasText: strict.threshold.toString() });

   // The first value is the threshold of the measurement: the scores are the saved ones.
   await expect(choice).toHaveValue('saved');
   await expect(page.locator('#thresholdNote')).toBeHidden();
   expect(await seeds()).toEqual(['11', '10']);
   expect(await escapeRates()).toEqual(['50.0%', '0.0%']);
   await expect(page.locator('#keys .key')).toHaveCount(4);
   await expect(page.locator('#posemap [data-status="near"]')).toHaveCount(1);
   const before = await page.locator('#screenReport').innerText();

   await choice.selectOption(String(strict.rate));
   await expect(page.locator('#thresholdNote')).toBeVisible();
   await expect(page.locator('#thresholdNote')).toContainText(strict.interval[0].toString());
   expect(await seeds()).toEqual(['10', '11']);
   expect(await escapeRates()).toEqual(['100.0%', '50.0%']);
   await expect(matchLine).toHaveCount(1);
   // The yellow band is for the threshold 0.60 only.
   await expect(page.locator('#keys .key')).toHaveCount(3);
   await expect(page.locator('#screenReport [data-status="near"]')).toHaveCount(0);
   // Each model has its own threshold. A model without a calculated one keeps the threshold of its measurement.
   await expect(modelRow('yunet-sface')).toHaveText('2 of 4');
   await expect(modelRow('other')).toHaveText('3 of 4');
   await page.locator('#engine').selectOption('other');
   await expect(page.locator('#thresholdValue')).toContainText('0.9');
   await page.locator('#engine').selectOption('face-api');

   // The print view has the threshold in its title.
   await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
   await expect(page.locator('.print-recipe__title')).toContainText(strict.threshold.toString());
   await expect(choice).toHaveValue(String(strict.rate));

   await choice.selectOption('saved');
   await expect(page.locator('#thresholdNote')).toBeHidden();
   expect(await seeds()).toEqual(['11', '10']);
   await page.locator('#board tbody tr').first().click();
   expect(await page.locator('#screenReport').innerText()).toBe(before);
   expect(errors).toEqual([]);
});

test('the report calculates each score like the Ghostyle Fuzzer', async ({ page }) => {
   const data = thresholdReport();
   await page.setContent(reportModule.buildReportHtml(data));
   for (const { rate, threshold } of THRESHOLDS['face-api']) {
      await page.locator('#threshold').selectOption(String(rate));
      for (const trial of data.trials) {
         const expected = scoreProfile(trial.rows, threshold);
         const row = page.locator('#board tbody tr').filter({ has: page.locator('td:nth-child(3)', { hasText: new RegExp(`^${trial.seed}$`) }) });
         const share = (value) => `${(100 * value).toFixed(1)}%`;
         await expect(row.locator('td').nth(3)).toHaveText(share(expected.escapeRate));
         await expect(row.locator('td').nth(4)).toHaveText(share(expected.lostRate));
         await expect(row.locator('td').nth(5)).toHaveText(share(expected.descriptorEscape));
         await expect(row.locator('td').nth(6)).toHaveText(expected.worstCase.toFixed(3));
         await expect(row.locator('td').nth(7)).toHaveText(expected.medianMargin.toFixed(3));
      }
   }
});

test('exported JSON bands follow the lips and leave the moving eyes clear', async ({ page }) => {
   await page.goto('/data/face_canonical_uv.json');
   const result = await page.evaluate(async () => {
      const core = await import('/scripts-dev/ghostyle-fuzz/fuzz-core.mjs');
      const { parseGhostyle } = await import('/lab-js/ghostyle-format.mjs');
      const { createUvRenderer } = await import('/lab-js/ghostyle3d-uv-renderer.js');
      const atlas = await fetch('/data/face_canonical_uv.json').then(response => response.json());
      const size = 400;
      const closed = atlas.uv.map(([u, v]) => [u, 1 - v, 0]);
      const rightIris = [[127, 151], [131, 151], [127, 155], [123, 151], [127, 147]];
      rightIris.forEach(([x, y], i) => { closed[468 + i] = [x / size, y / size, 0]; });
      const anchor = { ...atlas, meshPx: core.meshToPx(closed, size, size), pxPerCm: 25 };
      const recipe = core.normaliseRecipe({ name: 'expressions', count: 2, lengthCm: 5, widthCm: 3, opacity: 1 });
      const palette = { colours: [{ hex: '#000000', xterm: 16, deltaL: 60 }] };
      // Horizontal strokes centred on the inner upper lip and right lower eyelid.
      const draws = [13.5 / 468, 0, 0, 145.5 / 468, 0, 0];
      const { strokes, coverage } = core.drawStrokes(() => draws.shift(), anchor, recipe, palette.colours);
      const built = core.buildGhostyle({ recipe, recipeId: core.trialRecipeId(recipe), seed: 1, strokes, palette, date: '2026-11-23', uv: atlas.uv });
      // The file that the fuzzer writes must pass the check of the tools.
      const ghostyle = parseGhostyle(core.stringifyGhostyle(built));
      const renderer = createUvRenderer({ atlas });
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      const render = (mesh) => {
         ctx.clearRect(0, 0, size, size);
         renderer.render(ghostyle, ctx, mesh.map(([x, y, z]) => ({ x, y, z })));
      };
      const alpha = (x, y) => ctx.getImageData(x, y, 1, 1).data[3];

      render(closed);
      const closedLips = [alpha(205, 273), alpha(205, 280)];
      const eye = [alpha(127, 151), alpha(146, 153)];
      const eyelid = alpha(136, 168);

      // Move the lower jaw down by 32 px and the iris sideways inside the open eye.
      const open = closed.map(([x, y, z], i) => {
         if (i >= 468 && i <= 472) return [x + 0.045, y, z];
         return [x, y > 0.694 ? y + 0.08 : y, z];
      });
      render(open);
      const openLips = [alpha(205, 273), alpha(205, 312)];
      const insideMouth = alpha(205, 293);
      const movedIris = alpha(146, 153);

      // Bring both eyelid edges together. The lower eyelid's paint moves with it.
      const blink = open.map(([x, y, z], i) => [x, core.LANDMARK_SETS.rightEye.includes(i) ? 0.39 : y, z]);
      render(blink);
      const blinkEyelid = alpha(136, 159);

      return { closedLips, openLips, insideMouth, eye, movedIris, eyelid, blinkEyelid, coverage, fragments: ghostyle.shapes.map(shape => shape.paths.length) };
   });

   expect(result.fragments.every(count => count > 1)).toBe(true);
   expect(result.coverage).toBeGreaterThan(0);
   for (const alpha of [...result.closedLips, ...result.openLips, result.eyelid, result.blinkEyelid]) {
      expect(alpha).toBeGreaterThan(128);
   }
   expect([result.insideMouth, ...result.eye, result.movedIris]).toEqual([0, 0, 0, 0]);
});

test('circles stay inside the face and exported rings keep a clear centre', async ({ page }) => {
   await page.goto('/data/face_canonical_uv.json');
   const result = await page.evaluate(async () => {
      const core = await import('/scripts-dev/ghostyle-fuzz/fuzz-core.mjs');
      const { parseGhostyle } = await import('/lab-js/ghostyle-format.mjs');
      const { createUvRenderer } = await import('/lab-js/ghostyle3d-uv-renderer.js');
      const atlas = await fetch('/data/face_canonical_uv.json').then(r => r.json());
      const raw = await fetch('/scripts-dev/ghostyle-fuzz/recipes/circles.json').then(r => r.json());
      const recipe = core.normaliseRecipe({ ...raw, pairedSeeds: true });
      const mesh = atlas.uv.map(([u, v]) => [u, 1 - v, 0]);
      const anchor = { ...atlas, meshPx: core.meshToPx(mesh, 400, 400), pxPerCm: 25 };
      const perimeter = core.LANDMARK_SETS.faceOval.map(i => anchor.meshPx[i]);
      const renderer = createUvRenderer({ atlas });
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 400;
      const ctx = canvas.getContext('2d');
      const mixes = new Set();
      for (let seed = 1000; seed < 1025; seed++) {
         const trial = core.drawTrial(seed, recipe, anchor, [60, 20, 15]);
         mixes.add(trial.strokes.map(s => s.kind).join(' '));
         const built = core.buildGhostyle({ ...trial, recipe, recipeId: core.trialRecipeId(recipe), date: '2026-12-21', uv: atlas.uv });
         ctx.clearRect(0, 0, 400, 400);
         renderer.render(parseGhostyle(core.stringifyGhostyle(built)), ctx, mesh.map(([x, y]) => ({ x, y })));
         for (const stroke of trial.strokes) {
            const { x, y } = anchor.meshPx[stroke.centreIndex];
            const radius = stroke.diameterCm * anchor.pxPerCm / 2;
            let peak = 0;
            for (let i = 0; i < 80; i++) {
               const dx = radius * Math.cos(i * Math.PI / 40);
               const dy = radius * Math.sin(i * Math.PI / 40);
               if (!core.pointInPolygon({ x: x + dx, y: y + dy }, perimeter)) throw Error('Outside face');
               peak = Math.max(peak, ctx.getImageData(x + dx * 0.8, y + dy * 0.8, 1, 1).data[3]);
            }
            if (peak < 128) throw Error('Missing paint');
            if (stroke.kind === 'ring' && ctx.getImageData(x, y, 1, 1).data[3]) throw Error('Filled ring');
         }
      }
      return [...mixes].sort();
   });
   expect(result).toEqual(['disk disk ring', 'disk disk ring ring', 'disk ring']);
});
