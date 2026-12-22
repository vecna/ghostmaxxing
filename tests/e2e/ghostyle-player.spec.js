import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { RIGHT_EYE } from '../../lab-js/face-paint-mesh.mjs';
import { stringifyGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { captureClipboardImages } from './helpers/workshop.js';

const atlas = JSON.parse(readFileSync('data/face_canonical_uv.json', 'utf8'));

// The mocked face: the UV map as a photograph, scaled into the frame.
const FACE = { offset: 0.1, scale: 0.8 };
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const centre = indices => [0, 1].map(axis => indices.reduce((sum, i) => sum + atlas.uv[i][axis], 0) / indices.length);
const CHEEK = centre([123, 101, 206, 187]);
const EYE = centre(RIGHT_EYE);
const NOSE_BRIDGE = [0.5, 0.5];

/** A Ghostyle that fills the face oval with one colour. */
function faceFill(id, fill) {
   return stringifyGhostyle({
      format: 'ghostyle/1',
      id,
      mesh: 'mediapipe-face-468',
      generator: { tool: 'ghostyle-editor' },
      shapes: [{ points: FACE_OVAL, fill }],
   });
}
const original = faceFill('test-red', '#ff0000');
const changed = original.replace('#ff0000', '#0044ff');

/** Supplies independent geometry mocks and rejects any requested recognition model. */
async function mockPlayerModels(page) {
   await page.route('/lab-js/vendor/face-api.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `
         const net = { loadFromUri: async () => {} };
         window.faceapi = {
            TinyFaceDetectorOptions: class {},
            nets: {
               tinyFaceDetector: net,
               faceLandmark68Net: net,
               faceRecognitionNet: { loadFromUri() { throw Error('recognition is forbidden in this test'); } },
            },
            detectSingleFace: frame => ({
               withFaceLandmarks: async () => {
                  const w = frame.videoWidth;
                  const h = frame.videoHeight;
                  const positions = Array.from({ length: 68 }, (_, index) => ({
                     x: w * (0.25 + 0.008 * index), y: h * (0.48 + 0.001 * index),
                  }));
                  return { landmarks: { positions }, detection: { box: { x: w / 4, y: h / 4, width: w / 2, height: h / 2 } } };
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
               return { detectForVideo: () => ({ faceLandmarks: [MESH.map(point => ({ ...point }))] }) };
            }
         }
      `,
   }));
}

/** Replaces the list of Ghostyles with two test files. */
async function mockCatalog(page) {
   await page.route('/ghostyles.json', route => route.fulfill({
      json: [
         { id: 'test-red', url: 'ghostyles/test-red.json' },
         { id: 'test-green', url: 'ghostyles/test-green.json' },
      ],
   }));
   await page.route('/ghostyles/test-red.json', route => route.fulfill({ contentType: 'application/json', body: original }));
   await page.route('/ghostyles/test-green.json', route => route.fulfill({
      contentType: 'application/json', body: faceFill('test-green', '#00ff00'),
   }));
}

/**
 * Reads the most opaque pixel of a canvas near a UV position of the mocked face.
 * Triangle edges of the mesh can leave a pixel partly painted.
 */
function facePixel(page, selector, [u, v], radius = 2) {
   return page.locator(selector).evaluate((canvas, { u, v, radius, face }) => {
      const x = Math.round(canvas.width * (face.offset + face.scale * u));
      const y = Math.round(canvas.height * (face.offset + face.scale * (1 - v)));
      const size = 2 * radius + 1;
      const data = canvas.getContext('2d').getImageData(x - radius, y - radius, size, size).data;
      let best = [0, 0, 0, 0];
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] > best[3]) best = [...data.slice(i, i + 4)];
      return best;
   }, { u, v, radius, face: FACE });
}

const cheek = page => facePixel(page, '#ghostyle-3d', CHEEK);

test.beforeEach(async ({ page }) => {
   await mockPlayerModels(page);
});

test('opens Ghostyles from the list and applies an edited JSON file to the desktop preview', async ({ page }) => {
   await mockCatalog(page);
   await page.setViewportSize({ width: 1280, height: 820 });
   const recognitionRequests = [];
   page.on('request', request => {
      if (/recognition_model|mobilenet|face-archive/.test(request.url())) recognitionRequests.push(request.url());
   });
   await page.goto('/ghostyle-player.html');
   const editor = page.getByRole('textbox', { name: 'Ghostyle JSON' });
   const selector = page.getByRole('combobox', { name: 'Ghostyle' });
   const reload = page.getByRole('button', { name: 'Reload' });
   const status = page.locator('#player-editor-status');
   await expect(selector).toHaveValue('test-red');
   await expect(selector.locator('option')).toContainText(['test-red', 'test-green']);
   await expect(selector.locator('option[value="brush"]')).toHaveCount(0);
   await expect(editor).toHaveValue(original);
   const [previewBox, editorBox] = await Promise.all([
      page.locator('#viewer').boundingBox(), page.locator('#player-source-panel').boundingBox(),
   ]);
   expect(previewBox.width).toBe(editorBox.width);
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   // The eyes stay clear, also under a shape that covers them.
   expect(await facePixel(page, '#ghostyle-3d', EYE, 0)).toEqual([0, 0, 0, 0]);

   await editor.fill(changed);
   await expect(status).toHaveText('Reload to apply your changes.');
   expect(await cheek(page)).toEqual([255, 0, 0, 255]);
   await reload.click();
   await expect(status).toHaveText('Ghostyle applied');
   await expect.poll(() => cheek(page)).toEqual([0, 68, 255, 255]);

   await editor.fill('{ "format": "ghostyle/1",');
   await reload.click();
   await expect(status).toHaveAttribute('data-error', '');
   await expect(status).toContainText('The Ghostyle is not valid JSON');
   expect(await cheek(page)).toEqual([0, 68, 255, 255]);

   await editor.fill(changed.replace('#0044ff', 'redd'));
   await reload.click();
   await expect(status).toContainText('shapes[0].fill: "redd" is not a supported CSS colour');
   expect(await cheek(page)).toEqual([0, 68, 255, 255]);

   await selector.selectOption('');
   await expect(editor).toBeDisabled();
   await expect.poll(() => cheek(page)).toEqual([0, 0, 0, 0]);
   await selector.selectOption('test-red');
   await expect(editor).toHaveValue(changed.replace('#0044ff', 'redd'));
   await expect(status).toHaveAttribute('data-error', '');
   await expect.poll(() => cheek(page)).toEqual([0, 68, 255, 255]);
   await selector.selectOption('test-green');
   await expect.poll(() => cheek(page)).toEqual([0, 255, 0, 255]);
   await expect(status).not.toHaveAttribute('data-error');

   const colors = await Promise.all([
      page.getByRole('button', { name: 'Brush', exact: true }),
      page.getByRole('button', { name: '2D points' }),
      page.getByRole('button', { name: 'Record 2s' }),
   ].map(button => button.evaluate(element => getComputedStyle(element).color)));
   expect(new Set(colors).size).toBe(3);
   expect(recognitionRequests).toEqual([]);
});

test('opens each Ghostyle of the repository list without a problem', async ({ page }) => {
   await page.setViewportSize({ width: 1280, height: 820 });
   await page.goto('/ghostyle-player.html');
   const selector = page.getByRole('combobox', { name: 'Ghostyle' });
   const editor = page.getByRole('textbox', { name: 'Ghostyle JSON' });
   const list = JSON.parse(readFileSync('ghostyles.json', 'utf8'));
   await expect(selector).toHaveValue(list[0].id);
   for (const { id } of list) {
      await selector.selectOption(id);
      await expect(editor).toHaveValue(new RegExp(`"id": "${id}"`));
      await expect(page.locator('#player-editor-status')).not.toHaveAttribute('data-error');
      await expect.poll(() => page.locator('#ghostyle-3d').evaluate(canvas => {
         const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
         let painted = 0;
         for (let i = 3; i < data.length; i += 4) if (data[i]) painted++;
         return painted;
      }), { message: id }).toBeGreaterThan(100);
   }
});

test('paints with the brush on mobile, bakes the strokes to JSON on desktop and toggles diagnostics', async ({ page }) => {
   await mockCatalog(page);
   await page.setViewportSize({ width: 390, height: 844 });
   await page.goto('/ghostyle-player.html');
   const editor = page.getByRole('textbox', { name: 'Ghostyle JSON' });
   const selector = page.getByRole('combobox', { name: 'Ghostyle' });
   const layer = page.locator('#brush-layer');
   const mesh = page.locator('#landmarks-3d');
   const points = page.locator('#landmarks-2d');
   await expect(editor).toBeHidden();
   await page.getByRole('button', { name: 'Show JSON' }).click();
   await expect(page.locator('#player-status')).toHaveText('The JSON editor is available on desktop only.');
   await expect(editor).toBeHidden();
   await expect(selector).toHaveValue('test-red');
   await selector.selectOption('');
   await page.getByRole('button', { name: 'Brush', exact: true }).click();
   await expect(page.getByRole('button', { name: '2D points' })).toBeVisible();
   await page.getByRole('button', { name: '2D points' }).click();
   await page.getByRole('button', { name: '3D mesh' }).click();
   await expect(mesh).toBeVisible();
   await expect(points).toBeVisible();
   await page.getByRole('button', { name: '2D points' }).click();
   await expect(mesh).toBeVisible();
   await expect(points).toBeHidden();

   // A click on the middle of the frame makes a dot on the nose bridge.
   const canPaint = await layer.boundingBox();
   const click = async () => page.mouse.click(canPaint.x + canPaint.width / 2, canPaint.y + canPaint.height / 2);
   await expect(async () => {
      await click();
      expect(await page.getByRole('button', { name: 'Undo' }).isEnabled()).toBe(true);
   }).toPass({ timeout: 8000 });
   await expect.poll(async () => {
      const [r, g, b, a] = await facePixel(page, '#ghostyle-3d', NOSE_BRIDGE);
      return r < 40 && g > 200 && b > 230 && a > 150;
   }).toBe(true);
   await page.getByRole('button', { name: 'Undo' }).click();
   await expect.poll(() => facePixel(page, '#ghostyle-3d', NOSE_BRIDGE)).toEqual([0, 0, 0, 0]);
   await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
   await click();
   await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();

   await page.getByRole('button', { name: 'Bake to JSON' }).click();
   await expect(page.locator('#player-status')).toHaveText('The JSON editor is available on desktop only.');
   await expect(editor).toBeHidden();
   await page.setViewportSize({ width: 1280, height: 800 });
   await page.getByRole('button', { name: 'Bake to JSON' }).click();
   await expect(editor).toBeVisible();
   await expect(selector).toHaveValue(/^brush-[a-z]{3,8}-[a-z]{3,8}-\d{2}$/);
   const baked = JSON.parse(await editor.inputValue());
   expect(baked).toMatchObject({
      format: 'ghostyle/1',
      id: await selector.inputValue(),
      mesh: 'mediapipe-face-468',
      generator: { tool: 'ghostyle-editor', method: 'brush' },
   });
   expect(baked.shapes).toHaveLength(1);
   expect(baked.shapes[0]).toMatchObject({ stroke: '#00e5ff', globalAlpha: 0.85, lineCap: 'round' });
   expect(baked.shapes[0].points).toHaveLength(1);
   expect(baked.shapes[0].lineWidth).toBeGreaterThan(0);
   await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
   await page.getByRole('button', { name: 'Reload' }).click();
   await expect(page.locator('#player-editor-status')).toHaveText('Ghostyle applied');
   await expect.poll(async () => (await facePixel(page, '#ghostyle-3d', NOSE_BRIDGE))[3]).toBeGreaterThan(150);
});

test('records the composited output for about two seconds and requires upload consent', async ({ page }) => {
   await mockCatalog(page);
   await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
      Object.defineProperty(navigator, 'canShare', { value: () => false });
   });
   let uploaded;
   await page.route('**/api/uploads', async route => {
      uploaded = route.request().postDataBuffer();
      await route.fulfill({
         status: 201,
         json: { ok: true, uploadId: 'player-clip', deleteToken: 'fixture-token' },
         headers: { 'access-control-allow-origin': '*' },
      });
   });
   await page.goto('/ghostyle-player.html');
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   const recordingStarted = Date.now();
   await page.getByRole('button', { name: 'Record 2s' }).click();
   await page.locator('#gm-nav-upload').click();
   const dialog = page.getByRole('dialog', { name: 'Upload & report' });
   const copy = dialog.getByRole('button', { name: 'Copy clip' });
   await expect(copy).toBeEnabled({ timeout: 10000 });
   expect(Date.now() - recordingStarted).toBeGreaterThanOrEqual(1800);
   const download = page.waitForEvent('download');
   await copy.click();
   expect((await download).suggestedFilename()).toMatch(/\.(webm|mp4)$/);

   const clip = await dialog.locator('video').evaluate(async (video, { u, v, face }) => {
      video.muted = true;
      await video.play();
      await new Promise(resolve => video.requestVideoFrameCallback(resolve));
      video.pause();
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      context.drawImage(video, 0, 0);
      const x = Math.round(canvas.width * (face.offset + face.scale * u));
      const y = Math.round(canvas.height * (face.offset + face.scale * (1 - v)));
      return [...context.getImageData(x, y, 1, 1).data];
   }, { u: CHEEK[0], v: CHEEK[1], face: FACE });
   expect(clip[0]).toBeGreaterThan(180);
   expect(clip[1]).toBeLessThan(80);
   expect(clip[2]).toBeLessThan(80);

   const submit = dialog.getByRole('button', { name: 'Submit to moderation' });
   await expect(submit).toBeDisabled();
   expect(uploaded).toBeUndefined();
   await dialog.getByRole('checkbox').check();
   await submit.click();
   await expect(dialog.locator('#gm-upload-status')).toHaveAttribute('data-kind', 'ok');
   expect(uploaded.toString()).toContain('name="channel"\r\n\r\nghostyles');
   expect(uploaded.toString()).toContain('name="ghostyle_id"');
   expect(uploaded.toString()).toContain('test-red');
});

test('swaps the JSON label, colours and formats the draft, and downloads the JSON file', async ({ page }) => {
   await mockCatalog(page);
   await page.setViewportSize({ width: 1250, height: 800 });
   await page.goto('/ghostyle-player.html');
   const editor = page.getByRole('textbox', { name: 'Ghostyle JSON' });
   const highlight = page.locator('#source-highlight');

   await expect(page.getByRole('button', { name: 'Hide JSON' })).toHaveAttribute('aria-expanded', 'true');
   await page.getByRole('button', { name: 'Hide JSON' }).click();
   await expect(page.getByRole('button', { name: 'Show JSON' })).toHaveAttribute('aria-expanded', 'false');
   await expect(editor).toBeHidden();
   await page.getByRole('button', { name: 'Show JSON' }).click();
   await expect(editor).toHaveValue(original);
   await expect(highlight.locator('.source-keyword').first()).toHaveText('"format"');
   await expect(highlight.locator('.source-string').first()).toHaveText('"ghostyle/1"');
   await expect(highlight.locator('.source-number').first()).toHaveText('10');

   const manyLines = Array.from({ length: 95 }, (_, index) => '"line ' + index + '",').join('\n');
   await editor.fill('[\n' + manyLines + '\n"' + ' long'.repeat(120) + '"]');
   await editor.evaluate(control => { control.scrollTop = 75; control.scrollLeft = 60; });
   await expect(highlight).toHaveCSS('transform', 'matrix(1, 0, 0, 1, -60, -75)');

   await editor.fill(JSON.stringify(JSON.parse(changed)));
   await page.getByRole('button', { name: 'Format' }).click();
   await expect(editor).toHaveValue(changed);
   await expect(highlight.locator('.source-string').filter({ hasText: '#0044ff' })).toHaveCount(1);

   await editor.fill(changed.replace('"id": "test-red"', '"id": "test-blue"'));
   const downloading = page.waitForEvent('download');
   await page.getByRole('button', { name: 'Download .json' }).click();
   const file = await downloading;
   expect(file.suggestedFilename()).toBe('test-blue.json');
   expect(await readFile(await file.path(), 'utf8')).toBe(changed.replace('"id": "test-red"', '"id": "test-blue"'));
   // A download does not apply the draft.
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
});

test('copies the live composite with the active Ghostyle id and the project URL', async ({ page }) => {
   await mockCatalog(page);
   await captureClipboardImages(page);
   await page.goto('/ghostyle-player.html');
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   const copy = page.getByRole('button', { name: 'Copy image' });
   await expect(copy).toBeEnabled();
   await copy.click();
   await expect(page.locator('#player-status')).toHaveText('Image copied');
   const styled = await page.evaluate(() => window.copiedImages[0]);
   expect(styled.text).toBe('Ghostmaxxing · https://ghostmaxxing.vecna.eu/\nGhostyle test-red');
   expect(styled.footerPixel).toEqual([6, 31, 26, 255]);

   await page.getByRole('combobox', { name: 'Ghostyle' }).selectOption('');
   await expect.poll(() => cheek(page)).toEqual([0, 0, 0, 0]);
   await copy.click();
   await expect.poll(() => page.evaluate(() => window.copiedImages.length)).toBe(2);
   const plain = await page.evaluate(() => window.copiedImages[1]);
   expect(plain.text).toBe('Ghostmaxxing · https://ghostmaxxing.vecna.eu/');
   expect(plain.height).toBeLessThan(styled.height);
});
