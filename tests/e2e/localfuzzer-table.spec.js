import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import lf from '../../scripts-dev/localfuzzer/jobs-core.cjs';
import former from '../../scripts-dev/ghostyle-fuzz/former-recipes.cjs';
import { PALETTE_RULES, normaliseRecipe, parseCssColour, recipeWithOptions } from '../../scripts-dev/ghostyle-fuzz/fuzz-core.mjs';

// The table of the Ghostyle Fuzzer page: recipes and models. The files and the
// queue of the server are mocked. The plan and the times are those of the real
// module, thus the page is tested with the answers that it gets.

const pagePath = '/scripts-dev/localfuzzer/public/';
const folder = 'scripts-dev/ghostyle-fuzz/recipes';
const recipes = Object.fromEntries(readdirSync(folder).filter((name) => name.endsWith('.json')).map((name) => [name, JSON.parse(readFileSync(`${folder}/${name}`, 'utf8'))]));
const planContext = { recipes: { ...former.formerRecipes(), ...recipes }, parseColour: parseCssColour, normaliseRecipe, recipeWithOptions };
const model = (id, label, state, extra) => ({ id, label, detail: '', name: label, threshold: 1, thresholdFrom: 'a test', state, error: null, received: 0, expected: 0, licences: [], bytes: 0, hosts: [], ...extra });

async function mockServer(page) {
   const calls = { jobs: [], installs: [] };
   const models = [
      model('face-api', 'face-api', 'ready'), model('yunet-sface', 'YuNet + SFace', 'ready'),
      model('scrfd-arcface', 'InsightFace', 'missing', { bytes: 16e6, licences: ['InsightFace: non-commercial research only'], hosts: ['models.test'] }),
   ];
   await page.route('**/api/info', (route) => route.fulfill({ json: {
      tool: 'fixture', warnings: [], recipes, formerRecipes: former.formerRecipes(), paletteRules: PALETTE_RULES, zones: lf.ZONES, newCell: lf.TABLE_CELLS[0], tableCells: lf.TABLE_CELLS.map((c) => c.name), models,
      presets: Object.fromEntries(Object.entries(lf.PRESETS).map(([key, p]) => [key, { label: p.label, description: p.description, plan: lf.tablePlan(p.plan) }])),
      feedback: { endpoint: 'http://localhost:8080/api/fuzzer-results', consentVersion: 'x' },
   } }));
   await page.route('**/api/preview', (route) => {
      const { plan, errors } = lf.normalisePlan(route.request().postDataJSON().plan, planContext);
      if (errors.length) return route.fulfill({ status: 400, json: { errors } });
      const table = (imprints) => lf.tableSeconds(plan, { imprints });
      return route.fulfill({ json: { plan, trials: 0, commands: [], estimate: { low: 1, typical: 2, high: 3 }, table: { low: table(10), typical: table(20), high: table(30) } } });
   });
   await page.route('**/api/upload?*', (route) => route.fulfill({ json: { uploadId: 'u', name: 'v.mp4', size: 1000, probe: { width: 1, height: 1, fps: 30, duration: 20 } } }));
   await page.route('**/api/models/*/install', (route) => {
      calls.installs.push(new URL(route.request().url()).pathname);
      Object.assign(models[2], { state: 'downloading', received: 4e6, expected: 16e6 });
      return route.fulfill({ status: 202, json: { models } });
   });
   await page.route('**/api/models', (route) => { Object.assign(models[2], { state: 'ready', bytes: 0 }); return route.fulfill({ json: { models } }); });
   await page.route('**/api/jobs', (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { jobs: [] } });
      calls.jobs.push(route.request().postDataJSON());
      return route.fulfill({ status: 400, json: { errors: ['the test stops here'] } });
   });
   return calls;
}

const square = (page, recipe, id) => page.locator(`#matrix [data-recipe="${recipe}"] [data-model="${id}"]`);
const head = (page, id) => page.locator(`#matrix thead [data-model="${id}"]`);
const selected = (page, id) => page.locator(`#matrix tbody [data-model="${id}"][aria-pressed="true"]`);
/** Minutes of the total. */
const total = async (page) => {
   const text = await page.locator('#total').textContent();
   return Number(/(\d+) h/.exec(text)?.[1] ?? 0) * 60 + Number(/(\d+) min/.exec(text)?.[1] ?? 0);
};

test('a square, a number of patterns and the name of a model change the selection and the time', async ({ page }) => {
   await mockServer(page);
   await page.goto(pagePath);
   // The preset selects its recipes for each model that has its files.
   await expect(selected(page, 'face-api')).toHaveCount(3);
   await expect(selected(page, 'yunet-sface')).toHaveCount(3);
   await expect(square(page, 'bands', 'scrfd-arcface')).toBeDisabled();
   await expect(page.locator('#total')).toBeVisible();
   const start = await total(page);

   await square(page, 'circles', 'face-api').click();
   await expect(square(page, 'circles', 'face-api')).toHaveAttribute('aria-pressed', 'true');
   const more = await total(page);
   expect(more).toBeGreaterThan(start);
   await square(page, 'circles', 'face-api').click();
   expect(await total(page)).toBe(start);

   await page.getByLabel('Random patterns of bands', { exact: true }).fill('300');
   await expect.poll(() => total(page)).toBeGreaterThan(more);

   // The name of the model: all its recipes, then one less, then all again, then none.
   const rows = lf.TABLE_CELLS.length;
   const name = head(page, 'yunet-sface').getByRole('button', { name: 'YuNet + SFace' });
   await expect(name).toHaveAttribute('aria-pressed', 'mixed');
   await name.click();
   await expect(selected(page, 'yunet-sface')).toHaveCount(rows);
   await expect(selected(page, 'face-api')).toHaveCount(3);
   await square(page, 'natural-makeup', 'yunet-sface').click();
   await expect(selected(page, 'yunet-sface')).toHaveCount(rows - 1);
   await name.click();
   await expect(name).toHaveAttribute('aria-pressed', 'true');
   await name.click();
   await expect(selected(page, 'yunet-sface')).toHaveCount(0);
});

test('a job gets the selected squares only, and an empty table cannot start', async ({ page }) => {
   const calls = await mockServer(page);
   await page.goto(pagePath);
   await page.locator('#file').setInputFiles({ name: 'v.mp4', mimeType: 'video/mp4', buffer: Buffer.from('video') });
   const start = page.locator('#start');
   await expect(start).toBeEnabled();
   for (const id of ['face-api', 'yunet-sface']) for (let i = 0; i < 2; i += 1) await head(page, id).locator('.model').click();
   await expect(start).toBeDisabled();
   await square(page, 'circles', 'yunet-sface').click();
   await page.getByLabel('Random patterns of circles', { exact: true }).fill('7');
   await expect(start).toBeEnabled();
   await start.click();
   await expect(page.locator('#planErrors')).toContainText('the test stops here');
   const { plan } = calls.jobs[0];
   expect(plan.cells.filter((c) => c.models.length)).toMatchObject([{ name: 'circles', count: 4, trials: 7, models: ['yunet-sface'] }]);
});

test('the options of a row change its recipe, its description and the job', async ({ page }) => {
   const calls = await mockServer(page);
   await page.goto(pagePath);
   await page.locator('#file').setInputFiles({ name: 'v.mp4', mimeType: 'video/mp4', buffer: Buffer.from('video') });
   const row = (name) => page.locator(`#matrix tr[data-recipe="${name}"]`);
   const options = page.locator('#matrix .options');
   await expect(row('lines')).toContainText('10 lines of 3×1 cm, opaque');
   await page.getByLabel('Options of lines', { exact: true }).click();
   // The field shows the value of the recipe when the row has no value of its own.
   await expect(options.getByLabel('shapes')).toHaveAttribute('placeholder', '10');
   await options.getByLabel('shapes').fill('6');
   await options.getByLabel('length, cm').fill('5');
   await options.getByLabel('opacity').fill('0.9');
   await options.getByLabel('one colour').fill('white');
   await options.getByLabel('colours').selectOption('any-colour');
   await expect(options.getByLabel('one colour')).toHaveValue('');
   await expect(row('lines')).toContainText('6 lines of 5×1 cm, any colour, opacity 0.9');
   // Circles have no length, and usual makeup has none of these values.
   await page.getByLabel('Options of circles', { exact: true }).click();
   await expect(options.getByLabel('circles')).toHaveValue('4');
   await expect(options.getByLabel('length, cm')).toHaveCount(0);
   await options.getByLabel('circles').fill('');
   await expect(row('circles')).toContainText('circles of 2–5.5 cm');
   await page.getByLabel('Options of natural-makeup', { exact: true }).click();
   await expect(options.getByLabel('opacity')).toHaveCount(0);
   await page.locator('#start').click();
   await expect(page.locator('#planErrors')).toContainText('the test stops here');
   const sent = calls.jobs[0].plan.cells;
   expect(sent.find((c) => c.name === 'lines')).toMatchObject({ recipe: 'lines.json', count: 6, lengthCm: 5, opacity: 0.9, palette: 'any-colour', color: null });
   expect(sent.find((c) => c.name === 'circles')).toMatchObject({ recipe: 'circles.json', count: null });
});

test('another recipe in a row starts from its own values, and a custom one keeps those of the row', async ({ page }) => {
   await mockServer(page);
   await page.goto(pagePath);
   await page.locator('#addCell').click();
   const options = page.locator('#matrix .options');
   const recipe = options.getByLabel('recipe', { exact: true });
   // A new row is the same as the first one: the person changes one thing and compares.
   await expect(options.getByLabel('opacity')).toHaveValue('1');
   await options.getByLabel('shapes').fill('5');
   await recipe.selectOption('__custom__');
   expect(JSON.parse(await options.getByLabel('custom recipe JSON').inputValue())).toMatchObject({ count: 5, opacity: 1, widthCm: 2 });
   await recipe.selectOption('lines.json');
   await expect(options.getByLabel('shapes')).toHaveValue('');
   await expect(options.getByLabel('opacity')).toHaveAttribute('placeholder', '0.8');
});

test('removing a recipe drops all its models and keeps the next options on the right row', async ({ page }) => {
   const calls = await mockServer(page);
   await page.goto(pagePath);
   const rows = page.locator('#matrix tr[data-recipe]');
   const first = await rows.first().getAttribute('data-recipe');
   const second = await rows.nth(1).getAttribute('data-recipe');
   await page.getByLabel(`Options of ${second}`, { exact: true }).click();
   await page.getByLabel(`Remove recipe ${first}`, { exact: true }).click();
   await expect(page.getByLabel(`Options of ${second}`, { exact: true })).toHaveAttribute('aria-expanded', 'true');
   await page.getByLabel('Remove recipe existing-ghostyles').click();
   await page.locator('#addCell').click();
   await rows.last().getByRole('button', { name: /Remove recipe/ }).click();
   await expect(page.locator('#matrix .options')).toHaveCount(0);
   await page.locator('#file').setInputFiles({ name: 'v.mp4', mimeType: 'video/mp4', buffer: Buffer.from('video') });
   await page.locator('#start').click();
   await expect(page.locator('#planErrors')).toContainText('the test stops here');
   const { plan } = lf.normalisePlan(calls.jobs[0].plan, planContext);
   for (const name of [first, 'existing-ghostyles']) {
      expect(plan.cells.some((row) => row.name === name)).toBe(false);
      expect(lf.tablePlan(lf.runnablePlan(plan)).cells.some((row) => row.name === name)).toBe(false);
   }
});

test('existing Ghostyles have a maximum, no other options, and can be selected for each model', async ({ page }) => {
   const calls = await mockServer(page);
   await page.goto(pagePath);
   const row = page.locator('#matrix [data-recipe="existing-ghostyles"]');
   await expect(row.getByLabel('Maximum Ghostyles')).toHaveValue('100');
   await expect(row.getByRole('button', { name: /Options/ })).toHaveCount(0);
   await row.getByLabel('Maximum Ghostyles').fill('12');
   await square(page, 'existing-ghostyles', 'face-api').click();
   await square(page, 'existing-ghostyles', 'yunet-sface').click();
   await page.locator('#file').setInputFiles({ name: 'v.mp4', mimeType: 'video/mp4', buffer: Buffer.from('video') });
   await page.locator('#start').click();
   await expect(page.locator('#planErrors')).toContainText('the test stops here');
   expect(calls.jobs[0].plan.cells.find((c) => c.name === 'existing-ghostyles')).toMatchObject({ trials: 12, models: ['face-api', 'yunet-sface'] });
});

test('one click downloads the files of a model, after its licence, and then its column can be selected', async ({ page }) => {
   const calls = await mockServer(page);
   await page.goto(pagePath);
   const column = head(page, 'scrfd-arcface');
   await expect(column).toContainText('non-commercial research only');
   await expect(column).toContainText('models.test');
   expect(calls.installs).toEqual([]);
   await column.getByRole('button', { name: /Download/ }).click();
   await expect(column.locator('.bar')).toBeVisible();
   await expect(column.locator('.model')).toBeEnabled();
   expect(calls.installs).toEqual(['/api/models/scrfd-arcface/install']);
   await expect(column.getByRole('button', { name: /Download/ })).toHaveCount(0);
   await expect(selected(page, 'scrfd-arcface')).toHaveCount(0);
   await column.locator('.model').click();
   await expect(selected(page, 'scrfd-arcface')).toHaveCount(lf.TABLE_CELLS.length);
});

test('the table fits a phone when each model has its files', async ({ page }) => {
   await page.setViewportSize({ width: 390, height: 800 });
   await mockServer(page);
   await page.goto(pagePath);
   await head(page, 'scrfd-arcface').getByRole('button', { name: /Download/ }).click();
   await expect(head(page, 'scrfd-arcface').locator('.model')).toBeEnabled();
   expect(await page.locator('#matrix').evaluate((table) => table.scrollWidth <= table.parentNode.clientWidth)).toBe(true);
   expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
