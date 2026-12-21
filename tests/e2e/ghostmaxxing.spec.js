import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { stringifyGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { captureClipboardImages } from './helpers/workshop.js';

const API = 'http://localhost:4040';
const CORS = { 'access-control-allow-origin': '*' };
const atlas = JSON.parse(readFileSync('data/face_canonical_uv.json', 'utf8'));
const bundled = JSON.parse(readFileSync('ghostyles.json', 'utf8')).map(entry => entry.id);

// The mocked face: the UV map as a photograph, scaled into the frame.
const FACE = { offset: 0.1, scale: 0.8 };
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const CHEEK = [0, 1].map(axis => [123, 101, 206, 187].reduce((sum, i) => sum + atlas.uv[i][axis], 0) / 4);

/** The file that the test API serves for an id: the face oval in red. */
function remoteFile(id) {
   return stringifyGhostyle({
      format: 'ghostyle/1',
      id,
      mesh: 'mediapipe-face-468',
      description: 'Served by the test API.',
      shapes: [{ points: FACE_OVAL, fill: '#ff0000' }],
   });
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
            const value = composite ? window.gxComposite : window.gxRaw;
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
            TinyFaceDetectorOptions: class {},
            nets: { tinyFaceDetector: net, faceLandmark68Net: net, faceRecognitionNet: net },
            detectSingleFace: frame => ({
               withFaceLandmarks: () => {
                  const result = Promise.resolve(observe(frame));
                  result.withFaceDescriptor = () => Promise.resolve(observe(frame));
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
      await expect(page.locator('.gx-invite__title')).toHaveText('Look at the point and keep your face centred.');
      await expect(page.locator('.gx-invite__local')).toHaveText('No data is sent, it only runs locally.');
      await expect(page.locator('#gx-reading')).toHaveAttribute('data-status', 'empty');
      await expect(page.locator('#gx-next')).toBeDisabled();
      expect(await page.evaluate(() => window.gxCameraRequests)).toBe(0);

      await page.locator('#gx-start').click();
      await expect.poll(async () => (await state(page)).phase, { timeout: 20000 }).toBe('deck');
      const ready = await state(page);
      expect(ready.hasBaseline).toBe(true);
      expect(ready.deckSize).toBe(bundled.length);
      await expect(page.locator('#gx-invite')).toBeHidden();
      await expect(page.locator('#gx-count')).toHaveText('1 / ' + bundled.length);
      await expect(page.locator('#gx-notice')).toHaveText('More Ghostyles could not be loaded. Showing the included ones.');
      await expect.poll(async () => (await state(page)).apiFailed).toBe(true);
      expect((await state(page)).ghostyle).toBe(bundled[0]);
      await expect(page.locator('#gx-name')).toHaveText(bundled[0]);
   });

   test('explains swiping once, saves to the right and skips to the left', async ({ page }) => {
      await mockApi(page, [{ items: ['remote-a', 'remote-b', 'remote-c', 'remote-d'].map(id => remote(id)), next_cursor: null }]);
      await startDeck(page);

      await expect(page.locator('#gx-coach')).toBeVisible();
      await expect(page.locator('#gx-coach')).toContainText('Right saves this Ghostyle.');
      await expect(page.locator('#gx-coach')).toContainText('Left shows the next one.');
      await page.locator('#gx-coach-close').click();
      await expect(page.locator('#gx-coach')).toBeHidden();
      await expect.poll(async () => (await state(page)).deckSize).toBe(bundled.length + 4);

      const first = (await state(page)).ghostyle;
      await drag(page, 0.45);
      await expect.poll(async () => (await state(page)).index).toBe(1);
      expect((await state(page)).saved).toEqual([first]);
      await expect(page.locator('#gx-saved-count')).toHaveText('1');

      await drag(page, -0.45);
      await expect.poll(async () => (await state(page)).index).toBe(2);
      expect((await state(page)).saved).toEqual([first]);

      // A short, slow drag is not a swipe.
      await drag(page, 0.1, 500);
      await page.waitForTimeout(400);
      expect((await state(page)).index).toBe(2);

      // Keyboard and buttons do the same.
      const third = (await state(page)).ghostyle;
      await page.keyboard.press('ArrowRight');
      await expect.poll(async () => (await state(page)).index).toBe(3);
      expect((await state(page)).saved).toEqual([first, third]);
      await page.locator('#gx-next').click();
      await expect.poll(async () => (await state(page)).index).toBe(4);
      await page.locator('#gx-save').click();
      await expect.poll(async () => (await state(page)).saved.length).toBe(3);

      // Saved sheet: open one, remove one.
      await page.locator('#gx-open-saved').click();
      await expect(page.locator('#gx-saved-list li')).toHaveCount(3);
      await page.locator('#gx-saved-list li').nth(1).getByRole('button', { name: /^Remove/ }).click();
      await expect(page.locator('#gx-saved-list li')).toHaveCount(2);
      await page.locator('#gx-saved-list .gx-saved-open').first().click();
      await expect(page.locator('#gx-sheet-saved')).toBeHidden();
      await expect.poll(async () => (await state(page)).ghostyle).toBe(first);
      await expect(page.locator('#gx')).toHaveAttribute('data-current-saved', '');

      // Second visit: the list is kept and the explanation is not shown again.
      await startDeck(page);
      await expect(page.locator('#gx-coach')).toBeHidden();
      expect((await state(page)).saved).toHaveLength(2);
   });

   test('appends Ghostyles from the API, rejects foreign URLs and wrong files, and inverts the colours', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true'));
      const api = await mockApi(page, [
         {
            items: [
               remote('remote-red', { author: 'api-test', description: 'From the list.', measured: { escape_rate: 0.42, threshold: 0.6, tool: 'ghostyle-fuzz' } }),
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
         await page.keyboard.press('ArrowLeft');
         await expect.poll(async () => (await state(page)).index).toBe(index + 1);
      }
      await expect.poll(async () => (await state(page)).ghostyle).toBe('remote-red');
      await expect.poll(async () => (await state(page)).deckSize).toBe(bundled.length + 3);
      expect((await state(page)).apiExhausted).toBe(true);
      expect(api.calls()).toBe(2);
      await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);

      // Info comes from the file, then from the list entry.
      await page.locator('#gx-open-info').click();
      await expect(page.locator('[data-i18n="gx_guide"]')).toHaveAttribute('href', '/docs/guides/ghostyle-showroom.html');
      await expect(page.locator('#gx-info-title')).toHaveText('remote-red');
      await expect(page.locator('#gx-info-description')).toHaveText('Served by the test API.');
      await expect(page.locator('#gx-info-facts')).toContainText('api-test');
      await expect(page.locator('#gx-info-facts')).toContainText('Loaded from the Ghostyle list');
      await expect(page.locator('#gx-info-facts')).toContainText('Escaped in 42% of test poses at threshold 0.60');
      await page.keyboard.press('Escape');
      await expect(page.locator('#gx-sheet-info')).toBeHidden();

      // Invert gives the opposite colour of each painted pixel.
      await page.locator('#gx-invert').click();
      await expect(page.locator('#gx-invert')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#gx-notice')).toHaveText('Colours inverted. The reading is taken with the inverted colours.');
      await expect.poll(() => cheek(page)).toEqual([0, 255, 255, 255]);
      expect((await state(page)).invert).toBe(true);
      await page.locator('#gx-invert').click();
      await expect(page.locator('#gx-notice')).toHaveText('The Ghostyle has its own colours.');
      await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
      expect((await state(page)).invert).toBe(false);

      // A file with another id is skipped with a message.
      await page.keyboard.press('ArrowLeft');
      await expect(page.locator('#gx-notice')).toHaveText('“bad-file” could not be loaded.');
      await expect.poll(async () => (await state(page)).ghostyle).toBe('remote-two');
   });

   test('shows the reading against 0.60 in the Lab colours and measures the real face in makeup mode', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true'));
      await mockApi(page);
      await startDeck(page);
      const reading = page.locator('#gx-reading');

      await expect(reading).toHaveAttribute('data-status', 'matched');
      await expect(page.locator('#gx-reading-value')).toHaveText('0.30');
      await expect(page.locator('#gx-reading-state')).toHaveText('Recognised');
      await expect(page.locator('#gx-threshold')).toHaveText('0.60');
      const red = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--workshop-red').trim());
      expect(await reading.evaluate(element => getComputedStyle(element).getPropertyValue('--observation').trim())).toBe(red);

      await page.evaluate(() => { window.gxComposite = 0.62; });
      await expect(reading).toHaveAttribute('data-status', 'near');
      await expect(page.locator('#gx-reading-state')).toHaveText('Near threshold');
      await page.evaluate(() => { window.gxComposite = 0.9; });
      await expect(reading).toHaveAttribute('data-status', 'far');
      await expect(page.locator('#gx-reading-value')).toHaveText('0.90');
      await page.evaluate(() => { window.gxComposite = null; });
      await expect(reading).toHaveAttribute('data-status', 'absent');
      await expect(page.locator('#gx-reading-state')).toHaveText('Not detected with this Ghostyle');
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
      expect(await state(page)).toMatchObject({ ghostyle: bundled[1], invert: false });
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
      expect(copied.image.footerPixel).toEqual([16, 13, 10, 255]);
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
