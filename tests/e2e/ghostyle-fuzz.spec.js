import { expect, test } from '@playwright/test';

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
