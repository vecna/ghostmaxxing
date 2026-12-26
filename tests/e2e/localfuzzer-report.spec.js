import { test, expect } from '@playwright/test';
import reportModule from '../../scripts-dev/ghostyle-fuzz/report.cjs';
import { readFileSync } from 'node:fs';

const { buildReportHtml } = reportModule;

function reportFixture() {
  const imprints = [
    { id: 0, t: 0, yaw: -5, pitch: 0, roll: 0, bin: [-1, 0], noise: 0.12, width: 160, height: 120 },
    { id: 1, t: 2, yaw: 5, pitch: 0, roll: 0, bin: [0, 0], noise: 0.15, width: 160, height: 120 },
  ];
  const trial = (recipeId, seed, distances) => {
    const rows = distances.map((distance, id) => ({
      id,
      t: imprints[id].t,
      yaw: imprints[id].yaw,
      pitch: 0,
      detection: distance === null ? 'lost' : 'ok',
      dAtlas: distance,
      dPair: distance === null ? null : distance + 0.05,
    }));
    const lost = distances.filter((value) => value === null).length;
    const descriptor = distances.filter((value) => value !== null && value > 0.6).length;
    return {
      recipeId,
      seed,
      pruned: false,
      recipe: { name: recipeId, opacity: 0.8 },
      rows,
      coverage: 0.16,
      palette: { colours: [{ hex: '#101010', xterm: 233, deltaL: 55, deltaE: 42 }] },
      strokes: [{ colour: '#101010', colourIndex: 0, anchorPolygonPx: [[20, 20], [80, 20], [80, 35], [20, 35]], clippedShare: 0, regions: { eyes: 0.2, brows: 0, nose: 0, lips: 0 } }],
      scores: {
        imprints: distances.length,
        lost,
        lostRate: lost / distances.length,
        descriptorEscape: descriptor / distances.length,
        descriptorEscapeDetected: descriptor / (distances.length - lost),
        escapeRate: (lost + descriptor) / distances.length,
        worstCase: Math.min(...distances.filter((value) => value !== null)),
        allLost: false,
        medianMargin: 0.02,
      },
    };
  };
  return {
    threshold: 0.6,
    atlasArg: 'pose-atlas.json',
    anchorImage: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="160" height="120"/%3E',
    runs: [{ seed: 10 }],
    atlas: {
      source: { file: 'fixture.mp4', width: 160, height: 120, fps: 30, duration: 2 },
      imprints,
      anchorId: 0,
      config: { bin: 10 },
      presence: { gaps: [] },
      unrecognisedBins: [],
      skinSwatch: { hexForDisplay: '#b98065', lab: [61, 18, 16], lRange: [48, 73] },
    },
    trials: [
      trial('recipe-one', 10, [0.60, 0.72]),
      trial('recipe-one', 11, [null, 0.65]),
      trial('recipe-two', 20, [0.31, 0.68]),
      trial('recipe-two', 21, [0.48, null]),
    ],
  };
}

test('print view expands every recipe and explains visualizations once', async ({ page }) => {
  await page.setContent(buildReportHtml(reportFixture()));

  await expect(page.locator('a[href="https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer-report.html"]').first()).toBeVisible();
  await expect(page.locator('#summary')).toContainText('66.7%');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));

  const printRecipes = page.locator('#printReport > .print-recipe');
  await expect(printRecipes).toHaveCount(2);
  await expect(printRecipes.nth(0)).toContainText('recipe-one');
  await expect(printRecipes.nth(1)).toContainText('recipe-two');
  await expect(printRecipes.nth(0).locator('.print-guide')).toHaveCount(8);
  await expect(printRecipes.nth(1).locator('.print-guide')).toHaveCount(0);
  const guideSource = readFileSync('docs-src/en/localfuzzer-report.body.html', 'utf8');
  const printedGuidance = await printRecipes.nth(0).locator('.print-guide p').allTextContents();
  for (const paragraph of printedGuidance) expect(guideSource).toContain(paragraph);
  await expect(printRecipes.locator('canvas')).toHaveCount(0);
  await expect(printRecipes.locator('img.print-canvas')).toHaveCount(2);

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#screenReport')).toBeHidden();
  await expect(page.locator('#printReport')).toBeVisible();
});

test('anchor preview draws grouped mesh fragments and masks the face openings', async ({ page }) => {
  const data = reportFixture();
  data.anchorOpenings = [[[40, 20], [60, 20], [60, 35], [40, 35]]];
  for (const trial of data.trials) {
    trial.geometryVersion = 2;
    trial.strokes[0].anchorPolygonsPx = [
      [[20, 20], [40, 20], [40, 35], [20, 35]],
      [[60, 20], [80, 20], [80, 35], [60, 35]],
    ];
  }
  await page.setContent(buildReportHtml(data));
  await expect(page.locator('#thumb mask polygon')).toHaveCount(1);
  const paint = page.locator('#thumb g[mask="url(#anchor-openings)"]');
  await expect(paint.locator('path')).toHaveAttribute('d', 'M 20,20 40,20 40,35 20,35 Z M 60,20 80,20 80,35 60,35 Z');
  await expect(paint.locator('path')).toHaveAttribute('fill-opacity', '0.8');
});

/** The two patterns of recipe-one with another model. Row = [detection, distance]. */
function otherModel(engine, threshold, byName) {
  const rowsOf = (list) => list.map(([detection, dAtlas], id) => ({ id, yaw: id ? 5 : -5, detection, dAtlas }));
  const patterns = Object.entries(byName).map(([name, list]) => {
    const lost = list.filter(([detection]) => detection === 'lost').length;
    const escaped = list.filter(([detection, distance]) => detection === 'lost' || distance > threshold).length;
    const pattern = /^\d+$/.test(name) ? { recipeId: 'recipe-one', seed: Number(name) } : { ghostyle: name };
    return { ...pattern, rows: rowsOf(list), scores: { imprints: list.length, lost, escapeRate: escaped / list.length } };
  });
  return { engine, name: engine, threshold, thresholdFrom: 'a test', clean: { imprints: 2, found: 2 }, patterns };
}

test('each recognition model has its own table and its own threshold', async ({ page }) => {
  const data = reportFixture();
  // The same distance, 1.0: recognised at the threshold 1.128, not recognised at the threshold 0.9.
  data.models = [
    otherModel('model-a', 1.128, { 10: [['ok', 1], ['ok', 1]], 11: [['ok', 1], ['lost', null]], tiger: [['ok', 1.2], ['ok', 1.3]] }),
    otherModel('model-b', 0.9, { 10: [['ok', 1], ['ok', 0.2]] }),
  ];
  await page.setContent(buildReportHtml(data));
  const table = (engine) => page.locator(`#models [data-engine="${engine}"] tbody tr`);
  const cells = async (engine) => (await table(engine).allTextContents()).map((text) => text.replace(/yaw.*$/, ''));
  // The pattern that the model recognises least is first.
  expect(await cells('model-a')).toEqual(['tiger2 of 20 of 2', 'seed 111 of 21 of 2', 'seed 102 of 22 of 2']);
  expect(await cells('model-b')).toEqual(['seed 102 of 21 of 2']);
  // face-api has the same patterns, from the trials of the search.
  expect(await cells('face-api')).toEqual(['seed 111 of 20 of 2', 'seed 102 of 21 of 2']);
  await expect(table('model-a').nth(1).locator('svg.strip rect')).toHaveCount(2);
  await table('model-b').first().click();
  await expect(page.locator('#trialTitle')).toContainText('#10');
  await page.locator('#recipe').selectOption('recipe-two');
  expect(await cells('model-b')).toEqual([]);
  expect(await cells('model-a')).toEqual(['tiger2 of 20 of 2']);
});

test('a recipe that face-api did not measure has the part of the other models only', async ({ page }) => {
  const data = reportFixture();
  const model = otherModel('model-a', 1.128, { 5: [['ok', 1.2], ['ok', 1]], 6: [['ok', 1], ['ok', 1]] });
  model.patterns = model.patterns.map((pattern) => ({ ...pattern, recipeId: 'recipe-three', files: pattern.seed === 5 ? { sheet: 'sheet.jpg', ghostyle: 'fuzz-5.json' } : null }));
  data.models = [model];
  await page.setContent(buildReportHtml(data));
  await expect(page.locator('#scatter')).toBeVisible();
  await page.locator('#recipe').selectOption('recipe-three');
  await expect(page.locator('#noTrials')).toBeVisible();
  await expect(page.locator('#scatter')).toBeHidden();
  await expect(page.locator('#matrix')).toBeHidden();
  const rows = page.locator('#models [data-engine="model-a"] tbody tr');
  await expect(rows.first()).toContainText('seed 5');
  await expect(rows.first().getByRole('link', { name: '.json' })).toHaveAttribute('href', 'fuzz-5.json');
  await rows.nth(1).click();
  await expect(rows.nth(1)).toHaveClass('sel');
  await expect(page.locator('#models [data-engine="face-api"] table')).toHaveCount(0);
  await page.locator('#recipe').selectOption('recipe-two');
  await expect(page.locator('#noTrials')).toBeHidden();
  await expect(page.locator('#scatter')).toBeVisible();
});

test('a report without measurements of other models has no section for them', async ({ page }) => {
  await page.setContent(buildReportHtml(reportFixture()));
  await expect(page.locator('#models')).toHaveCount(0);
});

test('a report with only existing Ghostyles shows every result and file for face-api', async ({ page }) => {
  const data = reportFixture();
  data.catalog = true;
  data.runs = [];
  data.trials = [];
  const names = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`ghostyle-${i}`, [['ok', 0.2], ['ok', 0.8]]]));
  const model = otherModel('face-api', 0.6, names);
  model.patterns.forEach((pattern) => { pattern.files = { ghostyle: `https://ghostmaxxing.vecna.eu/ghostyles/${pattern.ghostyle}.json` }; });
  data.models = [model];
  await page.setContent(buildReportHtml(data));
  const rows = page.locator('#models [data-engine="face-api"] tbody tr');
  await expect(rows).toHaveCount(25);
  await expect(rows.first().getByRole('link', { name: '.json' })).toHaveAttribute('href', /^https:\/\/ghostmaxxing\.vecna\.eu\/ghostyles\/ghostyle-\d+\.json$/);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('#printReport tbody tr').filter({ hasText: 'ghostyle-' })).toHaveCount(25);
});

test('a mixed report prints the shared catalog once', async ({ page }) => {
  const data = reportFixture();
  data.catalog = true;
  data.models = [otherModel('face-api', 0.6, { tiger: [['ok', 0.2], ['ok', 0.8]] })];
  await page.setContent(buildReportHtml(data));
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('#printReport .print-recipe')).toHaveCount(3);
  await expect(page.locator('#printReport tbody tr').filter({ hasText: 'tiger' })).toHaveCount(1);
});

test('all recipes distinguish the same seed and share a time axis with the original samples', async ({ page }) => {
  const data = reportFixture();
  data.trials[2].seed = data.trials[0].seed;
  data.atlas.imprints.forEach((i) => { i.photo = data.anchorImage; });
  data.candidates = [0];
  data.atlas.presence.samples = data.atlas.imprints.map((i) => ({ ...i, present: true }));
  await page.setContent(buildReportHtml(data));
  await expect(page.locator('#recipe')).toHaveValue('*');
  await expect(page.locator('#board tbody tr')).toHaveCount(4);
  await page.locator('#showPhotos').click();
  await expect(page.locator('#gallery img')).toHaveCount(2);
  await page.locator('#gallery button').last().click();
  await expect(page.locator('#gallery button').last()).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#posemap button').first().click();
  await expect(page.locator('#gallery button').first()).toHaveAttribute('aria-pressed', 'true');
  const axis = (id) => page.locator(id + ' [data-sample]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('x')));
  expect(await axis('#profile')).toEqual(await axis('#motion'));
  const rows = page.locator('#board tbody tr').filter({ hasText: 'recipe-two' });
  await rows.filter({ has: page.locator('td', { hasText: /^10$/ }) }).click();
  await expect(page.locator('#trialTitle')).toContainText('recipe-two');
  await page.locator('#recipe').selectOption('recipe-one');
  await expect(page.locator('#board tbody tr')).toHaveCount(2);
  await expect(page.locator('#trialTitle')).toContainText('recipe-one');
});

test('catalogue reports use the same views and respect the selected model and missing poses', async ({ page }) => {
  const data = reportFixture();
  data.catalog = true;
  data.trials = [];
  data.runs = [];
  data.models = [
    otherModel('face-api', 0.6, { tiger: [['ok', 0.61], ['lost', null]] }),
    otherModel('model-b', 1.128, { tiger: [['ok', 0.61]] }),
  ];
  await page.setContent(buildReportHtml(data));
  await expect(page.locator('#board tbody tr')).toHaveCount(1);
  await expect(page.locator('#posemap [data-status="near"]')).toHaveCount(1);
  await expect(page.locator('#posemap [data-status="absent"]')).toHaveCount(1);
  await expect(page.locator('#outcomes button')).toHaveCount(1);
  await expect(page.locator('#properties')).toBeHidden();
  await expect(page.locator('#profile svg')).toBeVisible();
  await expect(page.locator('#matrix canvas')).toBeVisible();
  await expect(page.locator('#scatter svg')).toBeVisible();
  await page.locator('#engine').selectOption('model-b');
  await expect(page.locator('#posemap [data-status="matched"]')).toHaveCount(1);
  await expect(page.locator('#posemap [data-status="missing"]')).toHaveCount(1);
  await expect(page.locator('#posemap [data-status="absent"]')).toHaveCount(0);
  await page.locator('#board input').check();
  await expect(page.locator('#compare svg')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('#engine')).toHaveValue('model-b');
  await expect(page.locator('#board input')).toBeChecked();
});

test('generated patterns measured only by another model open directly in the common views', async ({ page }) => {
  const data = reportFixture();
  data.models = [otherModel('model-b', 1.128, { 10: [['ok', 1.2], ['ok', 1]] })];
  data.trials = [];
  data.runs = [];
  await page.setContent(buildReportHtml(data));
  await expect(page.locator('#engine')).toHaveValue('model-b');
  await expect(page.locator('#board tbody tr')).toHaveCount(1);
  await expect(page.locator('#profile circle')).toHaveCount(2);
  await expect(page.locator('#matrix canvas')).toBeVisible();
});

test('the completed job can retry a report rebuild without creating or resuming a job', async ({ page }) => {
  const job = {
    id: 'existing', label: 'Saved', status: 'done', preset: 'quick', video: { original: 'video.mp4' },
    steps: [], commands: [], hasReport: true, atlasDirName: 'atlas',
    reportVersion: '1.5.0', reportUpdateVersion: '1.5.2',
  };
  const writes = [];
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET' && path.startsWith('/api/jobs')) {
      writes.push([request.method(), path, request.headers()['x-localfuzzer']]);
    }
    if (path === '/api/info') return route.fulfill({ json: {
      tool: 'test', warnings: [], presets: { quick: { label: 'Quick', plan: { atlas: {}, cells: [] } } },
      reportActions: { open: 'open', rebuild: 'build', pending: 'pending', failed: 'failed', ready: 'ready' },
    } });
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: [job] } });
    if (path === '/api/jobs/existing') return route.fulfill({ json: job });
    if (path === '/api/jobs/existing/report') {
      if (writes.length === 1) return route.fulfill({ status: 422, json: { error: 'incomplete' } });
      job.reportVersion = job.reportUpdateVersion;
      job.reportUpdateVersion = null;
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto('/scripts-dev/localfuzzer/public/');
  await page.locator('#jobs .actions button').first().click();
  const button = page.locator('#rebuildReport');
  const link = page.locator('#detailBody a[href$="/report.html"]');
  await expect(link).toContainText('(v1.5.0)');
  await expect(button).toContainText('(v1.5.2)');
  await button.click();
  await expect(page.locator('#rebuildReport + .error')).toBeVisible();
  await expect(link).toContainText('(v1.5.0)');
  await button.click();
  await expect(link).toHaveAttribute('href', '/jobs/existing/files/atlas/report.html');
  await expect(link).toContainText('(v1.5.2)');
  await expect(button).toHaveCount(0);
  expect(writes).toEqual(Array(2).fill(['POST', '/api/jobs/existing/report', '1']));
});
