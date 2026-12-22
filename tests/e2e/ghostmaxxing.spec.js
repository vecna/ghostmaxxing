import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { stringifyGhostyle, validateGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { captureClipboardImages } from './helpers/workshop.js';

const API = 'http://localhost:4040';
const CORS = { 'access-control-allow-origin': '*' };
const atlas = JSON.parse(readFileSync('data/face_canonical_uv.json', 'utf8'));
const bundled = JSON.parse(readFileSync('ghostyles.json', 'utf8')).map(entry => entry.id);

// The mocked face: the UV map as a photograph, scaled into the frame.
const FACE = { offset: 0.1, scale: 0.8 };
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const CHEEK = [0, 1].map(axis => [123, 101, 206, 187].reduce((sum, i) => sum + atlas.uv[i][axis], 0) / 4);

/** A Ghostyle file with the given shapes. */
function ghostyleFile(id, shapes, generator = { tool: 'ghostyle-fuzz' }) {
   return stringifyGhostyle({ format: 'ghostyle/1', id, mesh: 'mediapipe-face-468', generator, shapes });
}

/** The file that the test API serves for an id: the face oval in red. */
function remoteFile(id) {
   return ghostyleFile(id, [{ points: FACE_OVAL, fill: '#ff0000' }]);
}

// Two Ghostyles for the search: a red patch on the cheek with a blue band on
// the forehead, and the blue band alone. The test model sees red on the cheek.
const BAND = { points: [109, 10, 338, 337, 151, 108], fill: '#0044ff' };
const PATCH = { points: [123, 101, 206, 187], fill: '#ff0000' };
const LOCAL = {
   'cheek-and-brow': ghostyleFile('cheek-and-brow', [PATCH, BAND]),
   'brow-only': ghostyleFile('brow-only', [BAND]),
};

/** Replaces the list of the site with the two Ghostyles for the search. */
async function mockCatalog(page) {
   await page.route('/ghostyles.json', route => route.fulfill({
      json: Object.keys(LOCAL).map(id => ({ id, url: `ghostyles/${id}.json` })),
   }));
   for (const [id, body] of Object.entries(LOCAL)) {
      await page.route(`/ghostyles/${id}.json`, route => route.fulfill({ contentType: 'application/json', body }));
   }
}

/** The test model: red on the cheek gives a distance of 0.75, anything else 0.3. */
async function redCheekModel(page) {
   await page.evaluate(({ u, v, face }) => {
      window.gxCompositeFn = canvas => {
         const x = Math.round(canvas.width * (face.offset + face.scale * u));
         const y = Math.round(canvas.height * (face.offset + face.scale * (1 - v)));
         const [r, g, b] = canvas.getContext('2d').getImageData(x, y, 1, 1).data;
         return r > 200 && g < 80 && b < 80 ? 0.75 : 0.3;
      };
   }, { u: CHEEK[0], v: CHEEK[1], face: FACE });
}

/** A list entry of the test API. */
const remote = (id, extra = {}) => ({ id, url: `/api/ghostyles/${id}/ghostyle.json`, ...extra });

/**
 * Replaces the models with controlled observations. A frame taken from the
 * camera gets `gxRaw`, a composited canvas gets `gxComposite`, as the first
 * descriptor value. `null` means no face.
 */
async function mockModels(page) {
   await page.addInitScript(() => {
      window.gxRaw = 0;
      window.gxComposite = 0.3;
      window.gxCameraRequests = 0;
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = constraints => {
         window.gxCameraRequests += 1;
         return original(constraints);
      };
   });
   await page.route('/lab-js/vendor/face-api.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `
         const net = { loadFromUri: async () => {} };
         function observe(frame) {
            const composite = frame instanceof HTMLCanvasElement;
            const value = !composite ? window.gxRaw : window.gxCompositeFn ? window.gxCompositeFn(frame) : window.gxComposite;
            if (value === null) return null;
            const width = frame.videoWidth || frame.width;
            const height = frame.videoHeight || frame.height;
            const positions = Array.from({ length: 68 }, (_, index) => ({
               x: width * (0.4 + 0.003 * index), y: height * 0.5,
            }));
            positions[36] = { x: width * 0.42, y: height * 0.45 };
            positions[45] = { x: width * 0.58, y: height * 0.45 };
            positions[30] = { x: width * 0.5, y: height * 0.52 };
            const descriptor = new Float32Array(128);
            descriptor[0] = value;
            return {
               descriptor,
               landmarks: { positions },
               detection: { score: 0.99, box: { x: width * 0.3, y: height * 0.2, width: width * 0.4, height: height * 0.6 } },
            };
         }
         window.faceapi = {
            TinyFaceDetectorOptions: class { constructor(options = {}) { Object.assign(this, options); } },
            nets: { tinyFaceDetector: net, faceLandmark68Net: net, faceRecognitionNet: net },
            // With gxOnlyApproximate, only the detection with the score threshold of 0.1 finds the face.
            detectSingleFace: (frame, options) => ({
               withFaceLandmarks: () => {
                  const found = () => (window.gxOnlyApproximate && !(options?.scoreThreshold < 0.5) ? undefined : observe(frame));
                  const result = Promise.resolve(found());
                  result.withFaceDescriptor = () => Promise.resolve(found());
                  return result;
               },
            }),
         };
      `,
   }));
   const mesh = atlas.uv.map(([u, v]) => ({ x: FACE.offset + FACE.scale * u, y: FACE.offset + FACE.scale * (1 - v), z: 0 }));
   await page.route('/lab-js/vendor/tasks-vision@0.10.35.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `
         const MESH = ${JSON.stringify(mesh)};
         export class FilesetResolver { static async forVisionTasks() { return {}; } }
         export class FaceLandmarker {
            static async createFromOptions() {
               return { detectForVideo: () => ({
                  faceLandmarks: window.gxRaw === null ? [] : [MESH.map(point => ({ ...point }))],
               }) };
            }
         }
      `,
   }));
}

/** Answers the Ghostyle list API. Without `pages` every API request fails. */
async function mockApi(page, pages = null) {
   let listCalls = 0;
   await page.route(API + '/api/ghostyles**', route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/ghostyle.json')) {
         const id = url.pathname.split('/').at(-2);
         // `bad-file` serves the file of another Ghostyle.
         const body = remoteFile(id === 'bad-file' ? 'remote-red' : id);
         return route.fulfill({ contentType: 'application/json', headers: CORS, body });
      }
      if (!pages) return route.abort('connectionrefused');
      if (url.pathname === '/api/ghostyles') {
         const body = pages[Math.min(listCalls, pages.length - 1)];
         listCalls += 1;
         return route.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
      }
      const id = url.pathname.split('/').pop();
      const found = pages.flatMap(item => item.items).find(item => item.id === id);
      return route.fulfill({
         status: found ? 200 : 404, contentType: 'application/json', headers: CORS,
         body: JSON.stringify(found ?? { error: 'not_found' }),
      });
   });
   return { calls: () => listCalls };
}

const state = page => page.evaluate(() => window.gstmxxTool.getState());

/** Reads the most opaque pixel of the Ghostyle layer near the cheek of the mocked face. */
function cheek(page) {
   return page.locator('#ghostyle-3d').evaluate((canvas, { u, v, face }) => {
      const x = Math.round(canvas.width * (face.offset + face.scale * u));
      const y = Math.round(canvas.height * (face.offset + face.scale * (1 - v)));
      const data = canvas.getContext('2d').getImageData(x - 2, y - 2, 5, 5).data;
      let best = [0, 0, 0, 0];
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] > best[3]) best = [...data.slice(i, i + 4)];
      return best;
   }, { u: CHEEK[0], v: CHEEK[1], face: FACE });
}

const layerOpacity = page => page.locator('#ghostyle-3d').evaluate(canvas => getComputedStyle(canvas).opacity);

/** Starts the camera and waits for the deck. */
async function startDeck(page, path = '/ghostyle-showroom.html') {
   await page.goto(path);
   await page.locator('#gx-start').click();
   await expect.poll(async () => (await state(page)).phase, { timeout: 20000 }).toBe('deck');
   await expect.poll(async () => (await state(page)).ghostyle, { timeout: 10000 }).not.toBeNull();
}

/**
 * Drags the card horizontally by a share of its width. `holdMs` keeps the
 * pointer down before release, so a short drag is not read as a quick flick.
 */
async function drag(page, share, holdMs = 0) {
   const box = await page.locator('#gx-card').boundingBox();
   const y = box.y + box.height * 0.3;
   const x = box.x + box.width / 2;
   await page.mouse.move(x, y);
   await page.mouse.down();
   await page.mouse.move(x + box.width * share / 2, y, { steps: 4 });
   await page.mouse.move(x + box.width * share, y, { steps: 4 });
   if (holdMs) await page.waitForTimeout(holdMs);
   await page.mouse.up();
}

test.describe('Ghostmaxxing tool', () => {
   test.beforeEach(async ({ page }) => {
      await mockModels(page);
   });

   test('invites first, takes a baseline, then shows the bundled Ghostyles when the API is down', async ({ page }) => {
      await mockApi(page);
      await page.goto('/ghostyle-showroom.html');

      await expect(page.locator('#gx-invite')).toBeVisible();
      await expect(page.locator('.gx-invite__purpose')).toHaveText('Try virtual makeup, see what fits your face, and customize it.');
      await expect(page.locator('.gx-invite__title')).toHaveText('Start without makeup. Look at the point and keep your face centred.');
      await expect(page.locator('.gx-invite__local')).toHaveText('No data is sent, it only runs locally.');
      await expect(page.locator('#gx-reading')).toHaveAttribute('data-status', 'empty');
      await expect(page.locator('#gx-next')).toBeDisabled();
      expect(await page.evaluate(() => window.gxCameraRequests)).toBe(0);

      await page.locator('#gx-start').click();
      await expect.poll(async () => (await state(page)).phase, { timeout: 20000 }).toBe('deck');
      const ready = await state(page);
      expect(ready.hasBaseline).toBe(true);
      // The frames of the reference reading are the start images.
      expect(ready.startImages).toBe(5);
      expect(ready.deckSize).toBe(bundled.length);
      await expect(page.locator('#gx-invite')).toBeHidden();
      await expect(page.locator('#gx-count')).toHaveText('1 / ' + bundled.length);
      await expect(page.locator('#gx-notice')).toHaveText('More Ghostyles could not be loaded. Showing the included ones.');
      await expect.poll(async () => (await state(page)).apiFailed).toBe(true);
      expect((await state(page)).ghostyle).toBe(bundled[0]);
      await expect(page.locator('#gx-name')).toHaveText(bundled[0]);
   });

   test('explains the gestures once: left is the next Ghostyle, right opens Make it yours', async ({ page }) => {
      await mockApi(page, [{ items: ['remote-a', 'remote-b', 'remote-c', 'remote-d'].map(id => remote(id)), next_cursor: null }]);
      await startDeck(page);

      await expect(page.locator('#gx-coach')).toBeVisible();
      await expect(page.locator('#gx-coach')).toContainText('Left shows the next Ghostyle.');
      await expect(page.locator('#gx-coach')).toContainText('Right opens “Make it yours”: the Showroom adapts the Ghostyle to your face.');
      await page.locator('#gx-coach-close').click();
      await expect(page.locator('#gx-coach')).toBeHidden();
      await expect.poll(async () => (await state(page)).deckSize).toBe(bundled.length + 4);

      await drag(page, -0.45);
      await expect.poll(async () => (await state(page)).index).toBe(1);
      await drag(page, 0.45);
      await expect(page.locator('#gx-panel-mine')).toBeVisible();
      await expect(page.locator('#gx-open-mine')).toHaveAttribute('aria-expanded', 'true');
      expect((await state(page)).index).toBe(1);
      await page.keyboard.press('Escape');
      await expect(page.locator('#gx-panel-mine')).toBeHidden();

      // A short, slow drag is not a swipe.
      await drag(page, -0.1, 500);
      await page.waitForTimeout(400);
      expect((await state(page)).index).toBe(1);

      // Keys and buttons: right and Next go forward, left and the arrow go back.
      await page.keyboard.press('ArrowRight');
      await expect.poll(async () => (await state(page)).index).toBe(2);
      await page.keyboard.press('ArrowLeft');
      await expect.poll(async () => (await state(page)).index).toBe(1);
      await page.locator('#gx-previous').click();
      await expect.poll(async () => (await state(page)).index).toBe(0);
      await page.locator('#gx-previous').click();
      await expect.poll(async () => (await state(page)).index).toBe(bundled.length + 3);
      await page.locator('#gx-next').click();
      await expect.poll(async () => (await state(page)).index).toBe(0);
      await page.locator('#gx-next').click();
      await expect.poll(async () => (await state(page)).index).toBe(1);
      const last = (await state(page)).ghostyle;

      // Second visit: the Showroom opens at the last Ghostyle, without the explanation.
      await startDeck(page);
      await expect(page.locator('#gx-coach')).toBeHidden();
      await expect.poll(async () => (await state(page)).ghostyle).toBe(last);
   });

   test('appends Ghostyles from the API, rejects foreign URLs and wrong files, and finds a Ghostyle by id', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true'));
      const api = await mockApi(page, [
         {
            items: [
               remote('remote-red', { author: 'api-test', measured: { escape_rate: 0.42, threshold: 0.6, tool: 'ghostyle-fuzz' } }),
               { id: 'foreign', url: 'https://evil.example/x.json' },
               remote('Not_An_Id'),
               remote('bad-file'),
            ],
            next_cursor: 'page-2',
         },
         { items: [remote('remote-two')], next_cursor: null },
      ]);
      await startDeck(page);

      // The bundled Ghostyles, then the two valid entries of the first page, then the second page.
      await expect.poll(async () => (await state(page)).deckSize).toBeGreaterThanOrEqual(bundled.length + 2);
      await expect(page.locator('#gx-notice')).not.toContainText('could not be loaded');
      for (let index = 0; index < bundled.length; index += 1) {
         await page.keyboard.press('ArrowRight');
         await expect.poll(async () => (await state(page)).index).toBe(index + 1);
      }
      await expect.poll(async () => (await state(page)).ghostyle).toBe('remote-red');
      await expect.poll(async () => (await state(page)).deckSize).toBe(bundled.length + 3);
      expect((await state(page)).apiExhausted).toBe(true);
      expect(api.calls()).toBe(2);
      await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);

      // Info comes from the file, then from the list entry. The id opens it.
      await page.locator('#gx-name-button').click();
      await expect(page.locator('[data-i18n="gx_guide"]')).toHaveAttribute('href', '/docs/guides/ghostyle-showroom.html');
      await expect(page.locator('#gx-info-title')).toHaveText('remote-red');
      await expect(page.locator('#gx-info-facts')).toContainText('Made withghostyle-fuzz');
      await expect(page.locator('#gx-info-facts')).toContainText('api-test');
      await expect(page.locator('#gx-info-facts')).toContainText('Loaded from the Ghostyle list');
      await expect(page.locator('#gx-info-facts')).toContainText('Escaped in 42% of test poses at threshold 0.60');
      const downloading = page.waitForEvent('download');
      await page.locator('#gx-download').click();
      const file = await downloading;
      expect(file.suggestedFilename()).toBe('remote-red.json');
      expect(readFileSync(await file.path(), 'utf8')).toBe(remoteFile('remote-red'));
      await page.keyboard.press('Escape');
      await expect(page.locator('#gx-sheet-info')).toBeHidden();

      // A file with another id is skipped with a message.
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('#gx-notice')).toHaveText('“bad-file” could not be loaded.');
      await expect.poll(async () => (await state(page)).ghostyle).toBe('remote-two');

      // Find by id: a Ghostyle of the deck, a wrong id, an id that nobody has.
      await page.locator('#gx-find').click();
      const field = page.getByLabel('Ghostyle id');
      await field.fill('Not An Id');
      await page.getByRole('button', { name: 'Open' }).click();
      await expect(page.locator('#gx-find-status')).toHaveText('An id has 3 to 64 lower case letters, digits and hyphens.');
      await field.fill('nobody-has-this');
      await page.getByRole('button', { name: 'Open' }).click();
      await expect(page.locator('#gx-find-status')).toHaveText('No Ghostyle has this id.');
      await field.fill('remote-red');
      await page.getByRole('button', { name: 'Open' }).click();
      await expect(page.locator('#gx-sheet-find')).toBeHidden();
      await expect.poll(async () => (await state(page)).ghostyle).toBe('remote-red');
   });

   test('ranks the Ghostyles on the start images, makes a Ghostyle with less paint and publishes it', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true'));
      await mockCatalog(page);
      await mockApi(page);
      const sent = [];
      await page.route(API + '/api/ghostyle-submissions', async route => {
         if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': 'Content-Type' } });
         sent.push({ body: route.request().postData(), headers: route.request().headers() });
         // The first id is in use.
         if (sent.length === 1) return route.fulfill({ status: 409, headers: CORS, json: { ok: false, error: 'id_in_use', message: 'Another Ghostyle has this id.' } });
         return route.fulfill({ status: 202, headers: CORS, json: { ok: true, submissionId: 'a'.repeat(24), status: 'pending' } });
      });
      await page.goto('/ghostyle-showroom.html');
      await redCheekModel(page);
      await page.locator('#gx-start').click();
      await expect.poll(async () => (await state(page)).phase, { timeout: 20000 }).toBe('deck');
      await expect.poll(async () => (await state(page)).ghostyle).toBe('cheek-and-brow');

      // The meter: red on the cheek gives 0.75, green, and a share of paint.
      await expect(page.locator('#gx-reading')).toHaveAttribute('data-status', 'far');
      await expect(page.locator('#gx-reading-value')).toHaveText('0.75');
      await expect(page.locator('#gx-paint')).toHaveText(/^\d+%$/);

      // After a short time on the screen, the Ghostyle is measured on the start images.
      await expect.poll(async () => (await state(page)).ranking).toEqual(['cheek-and-brow']);
      await page.locator('#gx-open-ranking').click();
      await expect(page.locator('#gx-ranking-all')).toHaveText(/^Measure all \(1\), about \d+ s$/);
      await page.locator('#gx-ranking-all').click();
      await expect.poll(async () => (await state(page)).ranking).toEqual(['cheek-and-brow', 'brow-only']);
      const rows = page.locator('#gx-ranking-list li');
      await expect(rows.nth(0)).toContainText('Not matched in 5 of 5 start images');
      await expect(rows.nth(0).locator('.gx-rank__swatch')).toHaveAttribute('data-status', 'far');
      await expect(rows.nth(1)).toContainText('Not matched in 0 of 5 start images');
      await expect(page.locator('#gx-ranking-all')).toBeDisabled();
      await expect(page.locator('#gx-ranking-all')).toHaveText('All Ghostyles are measured');
      // The ranking closes and the Showroom stays on the same Ghostyle.
      await page.keyboard.press('Escape');
      expect((await state(page)).ghostyle).toBe('cheek-and-brow');

      // Make it yours: less paint keeps the red patch and removes or reduces the band.
      await drag(page, 0.45);
      await expect(page.locator('#gx-panel-mine')).toBeVisible();
      await page.locator('#gx-tests').fill('10');
      await expect(page.locator('#gx-estimate')).toHaveText(/^10 tests × 5 images: about \d+ s$/);
      await page.locator('#gx-mine-start').click();
      await expect(page.locator('#gx-mine-summary')).toHaveText(/^Less paint: \d+% → \d+% of the face/, { timeout: 30000 });
      const summary = await page.locator('#gx-mine-summary').textContent();
      const [before, after] = summary.match(/\d+/g).map(Number);
      expect(after).toBeLessThan(before);
      await page.locator('#gx-mine-keep').click();
      await expect(page.locator('#gx-panel-mine')).toBeHidden();
      await expect.poll(async () => (await state(page)).ghostyle).toMatch(/^showroom-[a-z]{3,8}-[a-z]{3,8}-\d{2}$/);
      const refused = (await state(page)).ghostyle;
      expect((await state(page)).deckSize).toBe(3);
      await expect(page.locator('#gx-count')).toHaveText('2 / 3');
      await expect(page.locator('#gx-notice')).toHaveText(`New Ghostyle: ${refused}. Publish it to share it.`);
      expect((await state(page)).ranking[0]).toBe(refused);

      // Publish sends the Ghostyle file and nothing else. An id in use gets another number.
      await expect(page.locator('#gx-publish')).toBeEnabled();
      await page.locator('#gx-publish').click();
      await expect(page.locator('#gx-notice')).toHaveText(/^Sent for a review\. The id was in use: the new id is showroom-/);
      const after409 = await state(page);
      const made = after409.ghostyle;
      expect(made).not.toBe(refused);
      expect(made.replace(/\d+$/, '')).toBe(refused.replace(/\d+$/, ''));
      expect(after409).toMatchObject({ deckSize: 3, published: [made] });
      expect(after409.ranking[0]).toBe(made);
      expect(after409.ranking).not.toContain(refused);
      await expect(page.locator('#gx-name')).toHaveText(made);
      await expect(page.locator('#gx-notice')).toContainText(made);
      await expect(page.locator('#gx-publish')).toBeDisabled();
      expect(sent).toHaveLength(2);
      expect(JSON.parse(sent[0].body).id).toBe(refused);
      expect(sent[1].headers['content-type']).toBe('application/json');
      expect(sent[1].headers.cookie).toBeUndefined();
      const ghostyle = JSON.parse(sent[1].body);
      expect(validateGhostyle(ghostyle)).toEqual({ ok: true, errors: [] });
      expect(Object.keys(ghostyle).sort()).toEqual(['created', 'format', 'generator', 'measured', 'mesh', 'shapes', 'id'].sort());
      expect(ghostyle).toMatchObject({
         id: made,
         generator: { tool: 'ghostyle-showroom', parent: 'cheek-and-brow', method: 'less-paint', images: 5 },
         measured: { tool: 'ghostyle-showroom', escape_rate: 1, threshold: 0.6, images: 5 },
      });
      expect(ghostyle.shapes.some(shape => shape.fill === '#ff0000')).toBe(true);
      await page.locator('#gx-name-button').click();
      await expect(page.locator('#gx-info-facts')).toContainText('Made fromcheek-and-brow');
      await expect(page.locator('#gx-info-facts')).toContainText('Not matched in 100% of the start images of one person, threshold 0.60');
      await page.keyboard.press('Escape');

      // On the band alone the model never sees red: less paint has nothing to keep, colours find nothing better.
      await page.locator('#gx-next').click();
      await expect.poll(async () => (await state(page)).ghostyle).toBe('brow-only');
      await expect(page.locator('#gx-publish')).toBeDisabled();
      await page.locator('#gx-open-mine').click();
      await page.locator('#gx-tests').fill('10');
      await page.locator('#gx-mine-start').click();
      await expect(page.locator('#gx-mine-unavailable')).toHaveText('This Ghostyle does not hide your face on your start images. Try Colours first.');
      await page.getByRole('radio', { name: /Colours/ }).check();
      await page.locator('#gx-mine-start').click();
      await expect(page.locator('#gx-mine-unavailable')).toHaveText('No better version found in 10 tests.', { timeout: 30000 });
      expect((await state(page)).deckSize).toBe(3);
   });

   test('shows the reading against 0.60 in the colours of the results, on the meter and on the border, and measures the real face in makeup mode', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true'));
      await mockApi(page);
      await startDeck(page);
      const reading = page.locator('#gx-reading');

      await expect(reading).toHaveAttribute('data-status', 'matched');
      await expect(page.locator('#gx-reading-value')).toHaveText('0.30');
      await expect(page.locator('#gx-reading-state')).toHaveText('Match');
      await expect(page.locator('#gx-threshold')).toHaveText('0.60');
      const red = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--gm-tool-red').trim());
      expect(await reading.evaluate(element => getComputedStyle(element).getPropertyValue('--status').trim())).toBe(red);
      const border = () => page.locator('.gx-stage').evaluate(element => getComputedStyle(element, '::after').borderTopColor);
      expect(await border()).toBe('rgb(255, 139, 130)');
      expect(await page.locator('.gx-meter__dot').evaluate(element => element.style.left || getComputedStyle(element).left)).not.toBe('');
      await expect.poll(async () => Number(await reading.evaluate(element => element.style.getPropertyValue('--reading')))).toBeCloseTo(0.3, 5);
      await expect(page.locator('#gx-directions')).toBeVisible();
      await expect(page.locator('#gx-directions [data-direction="centre"]')).toHaveAttribute('data-status', 'matched');
      // The face check: the standard detection found the face, the circle has the result colour.
      const check = page.locator('#gx-face-check');
      await expect(check).toBeVisible();
      await expect(check).toHaveAttribute('data-detection', 'standard');
      await expect(check).toHaveAttribute('data-status', 'matched');
      await expect(check).toHaveAttribute('aria-label', 'Standard detection: face found. Approximate detection: not necessary. Match 0.30.');
      await expect(check.locator('.gm-check__result')).toHaveText('0.30');
      expect(await check.locator('.gm-check__result').evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 139, 130)');
      expect(await check.locator('.gm-check__pass').nth(1).evaluate(element => getComputedStyle(element).borderTopStyle)).toBe('dashed');

      await page.evaluate(() => { window.gxComposite = 0.62; });
      await expect(reading).toHaveAttribute('data-status', 'near');
      await expect(page.locator('#gx-reading-state')).toHaveText('Near the threshold');
      await page.evaluate(() => { window.gxComposite = 0.9; });
      await expect(reading).toHaveAttribute('data-status', 'far');
      await expect(page.locator('#gx-reading-value')).toHaveText('0.90');
      await expect.poll(border).toBe('rgb(134, 226, 178)');
      await expect(page.locator('#gx-notice')).toHaveText('Good result. Turn your head slowly to test other directions.');
      // Only the approximate detection finds the face: the reading is the same, the face check says it.
      await page.evaluate(() => { window.gxOnlyApproximate = true; });
      await expect(check).toHaveAttribute('data-detection', 'approximate');
      await expect(check).toHaveAttribute('data-status', 'far');
      await expect(check).toHaveAttribute('aria-label', 'Standard detection: no face found. Approximate detection: face found. No match 0.90.');
      expect(await check.locator('.gm-check__pass').first().evaluate(element => getComputedStyle(element).backgroundImage)).toContain('repeating-linear-gradient');
      expect((await state(page)).detection).toBe('approximate');
      await page.evaluate(() => { window.gxOnlyApproximate = false; });
      await expect(check).toHaveAttribute('data-detection', 'standard');
      await page.evaluate(() => { window.gxComposite = null; });
      await expect(reading).toHaveAttribute('data-status', 'absent');
      await expect(page.locator('#gx-reading-state')).toHaveText('No face found');
      await expect(check).toHaveAttribute('data-detection', 'none');
      await expect(check).not.toHaveAttribute('data-status');
      await expect(check.locator('.gm-check__result')).toHaveText('');
      expect(await page.locator('#gx-directions [data-direction="centre"]').evaluate(element => getComputedStyle(element).borderRadius)).toBe('50%');
      await expect(page.locator('#gx-reading-value')).toHaveText('—');

      // Makeup mode reads the camera frame, not the overlay.
      await page.locator('#gx-makeup').click();
      await expect(page.locator('#gx-makeup')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#gx-mode')).toBeVisible();
      await expect(reading).toHaveAttribute('data-status', 'matched');
      await expect(page.locator('#gx-reading-value')).toHaveText('0.00');
      await expect(page.locator('#gx-card')).toHaveAttribute('data-guide', 'visible');
      await expect.poll(() => layerOpacity(page)).toBe('0.6');
      await page.evaluate(() => { window.gxRaw = 0.7; });
      await expect(reading).toHaveAttribute('data-status', 'far');

      // Nobody in the frame: no mesh, and the guide hides.
      await page.evaluate(() => { window.gxRaw = null; });
      await expect(reading).toHaveAttribute('data-status', 'noface');
      await expect(page.locator('#gx-reading-state')).toHaveText('No face in frame');
      await expect(page.locator('#gx-card')).toHaveAttribute('data-guide', 'hidden');
      await page.evaluate(() => { window.gxRaw = 0; });
      await expect(page.locator('#gx-card')).toHaveAttribute('data-guide', 'visible');

      await page.locator('#gx-makeup').click();
      await expect(page.locator('#gx-mode')).toBeHidden();
      await expect(page.locator('#gx-card')).not.toHaveAttribute('data-guide');
   });

   test('opens a share link', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true'));
      await mockApi(page, [{ items: [remote('remote-red')] }]);

      // A link from the colour version keeps working: the colour is ignored.
      await startDeck(page, `/ghostyle-showroom.html?ghostyle=${bundled[1]}&colour=ff0000`);
      expect(await state(page)).toMatchObject({ ghostyle: bundled[1] });
      await expect(page.locator('#gx-name')).toHaveText(bundled[1]);

      // A Ghostyle that is not bundled is fetched by id.
      await startDeck(page, '/ghostyle-showroom.html?ghostyle=remote-red');
      expect((await state(page)).ghostyle).toBe('remote-red');

      // An unknown id falls back to the first Ghostyle with a message.
      await page.goto('/ghostyle-showroom.html?ghostyle=does-not-exist');
      await page.locator('#gx-start').click();
      await expect(page.locator('#gx-notice')).toHaveText('The linked Ghostyle was not found.');
      await expect.poll(async () => (await state(page)).index).toBe(0);
   });

   test('copies the current camera image and visible Ghostyle with a footer', async ({ page }) => {
      await captureClipboardImages(page);
      await page.addInitScript(() => localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true'));
      await mockApi(page, [{ items: [remote('remote-red')] }]);
      await startDeck(page, '/ghostyle-showroom.html?ghostyle=remote-red');
      await expect.poll(async () => (await state(page)).ghostyle).toBe('remote-red');
      await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
      await page.evaluate(({ u, v, face }) => {
         const video = document.getElementById('video');
         window.copySamplePoint = [
            Math.round(video.videoWidth * (face.offset + face.scale * u)),
            Math.round(video.videoHeight * (face.offset + face.scale * (1 - v))),
         ];
         window.footerLines = [];
         const fillText = CanvasRenderingContext2D.prototype.fillText;
         CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
            window.footerLines.push(text);
            return fillText.call(this, text, ...args);
         };
      }, { u: CHEEK[0], v: CHEEK[1], face: FACE });

      await page.locator('#gx-copy').click();
      await expect(page.locator('#gx-notice')).toHaveText('Image in clipboard');
      const copied = await page.evaluate(() => ({ image: window.copiedImages[0], lines: window.footerLines }));
      expect(copied.image.text).toBe('Ghostmaxxing · https://ghostmaxxing.vecna.eu/\nGhostyle remote-red');
      expect(copied.lines).toEqual(expect.arrayContaining(['Ghostmaxxing · https://ghostmaxxing.vecna.eu/', 'Ghostyle remote-red']));
      expect(copied.image.height).toBeGreaterThan(copied.image.videoHeight);
      expect(copied.image.footerPixel).toEqual([6, 31, 26, 255]);
      const [red, green, blue] = copied.image.samplePixel;
      expect(red).toBeGreaterThan(200);
      expect(green).toBeLessThan(60);
      expect(blue).toBeLessThan(60);

      await page.locator('#gx-makeup').click();
      await expect.poll(() => layerOpacity(page)).toBe('0.6');
      await page.locator('#gx-copy').click();
      await expect.poll(() => page.evaluate(() => window.copiedImages.length)).toBe(2);
      const faded = await page.evaluate(() => window.copiedImages[1].samplePixel);
      expect(faded[0]).toBeGreaterThanOrEqual(153);
      expect(faded).not.toEqual(copied.image.samplePixel);

      await page.evaluate(() => { window.gxRaw = null; });
      await expect(page.locator('#gx-card')).toHaveAttribute('data-guide', 'hidden');
      await expect.poll(() => layerOpacity(page)).toBe('0');
      await page.locator('#gx-copy').click();
      await expect.poll(() => page.evaluate(() => window.copiedImages.length)).toBe(3);
      expect(await page.evaluate(() => window.copiedImages[2].samplePixel)).not.toEqual(copied.image.samplePixel);
   });

   test('downloads the image when clipboard and sharing are unavailable', async ({ page }) => {
      await page.addInitScript(() => {
         localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true');
         Object.defineProperty(navigator, 'clipboard', { value: undefined });
         Object.defineProperty(navigator, 'canShare', { value: () => false });
      });
      await mockApi(page);
      await startDeck(page);
      const download = page.waitForEvent('download');
      await page.locator('#gx-copy').click();
      expect((await download).suggestedFilename()).toBe('ghostmaxxing.png');
      await expect(page.locator('#gx-notice')).toHaveText('Image downloaded');
   });

   test('lets the person continue without a reading when no baseline can be taken', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true'));
      await mockApi(page);
      await page.goto('/ghostyle-showroom.html');
      await page.evaluate(() => { window.gxRaw = null; });
      await page.locator('#gx-start').click();
      await expect(page.locator('#gx-invite-hint')).toHaveText('No clear face yet. Face the camera.');
      await expect(page.locator('#gx-skip-baseline')).toBeVisible({ timeout: 15000 });
      await page.locator('#gx-skip-baseline').click();
      await expect.poll(async () => (await state(page)).phase).toBe('deck');
      expect((await state(page)).hasBaseline).toBe(false);
      await expect(page.locator('#gx-reading')).toHaveAttribute('data-status', 'empty');
      await expect(page.locator('#gx-reading-state')).toHaveText('No baseline yet');
      await page.locator('#gx-open-ranking').click();
      await expect(page.locator('#gx-ranking-empty')).toHaveText('There is no ranking without the start reading. Reload the page and hold still at the start.');
      await page.locator('#gx-open-mine').click();
      await expect(page.locator('#gx-mine-unavailable')).toHaveText('The search needs the start images. Reload the page, start without makeup and hold still.');
      await expect(page.locator('#gx-mine-start')).toBeDisabled();
   });
});

test('opens a Showroom share link on a small screen', async ({ page }) => {
   await page.setViewportSize({ width: 320, height: 568 });
   await page.goto(`/ghostyle-showroom.html?ghostyle=${bundled[1]}`);
   await expect(page).toHaveURL(new RegExp(`ghostyle-showroom\\.html\\?ghostyle=${bundled[1]}$`));
   await expect(page.getByRole('heading', { name: 'Ghostyle Showroom' })).toBeVisible();
   const target = await page.locator('.gx-target').boundingBox();
   const text = await page.locator('.gx-invite__text').boundingBox();
   expect(target.y + target.height).toBeLessThanOrEqual(text.y);
});
