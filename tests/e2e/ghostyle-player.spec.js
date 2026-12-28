import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { RIGHT_EYE } from '../../lab-js/face-paint-mesh.mjs';
import { LINE_WIDTH, stringifyGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { FACE, mockModels } from './helpers/reading-models.js';
import { captureClipboardImages } from './helpers/workshop.js';
import { uiText, uiTextLike } from './helpers/ui-text.js';

const atlas = JSON.parse(readFileSync('data/face_canonical_uv.json', 'utf8'));

const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const centre = indices => [0, 1].map(axis => indices.reduce((sum, i) => sum + atlas.uv[i][axis], 0) / indices.length);
const CHEEK = centre([123, 101, 206, 187]);
const EYE = centre(RIGHT_EYE);
const NOSE_BRIDGE = [0.5, 0.5];

/** A Ghostyle that fills the face oval with one colour. */
function faceFill(id, fill, generator = { tool: 'ghostyle-fuzz' }) {
   return stringifyGhostyle({
      format: 'ghostyle/1',
      id,
      mesh: 'mediapipe-face-468',
      generator,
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
      if (/recognition_model|mobilenet/.test(request.url())) recognitionRequests.push(request.url());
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
   await expect(status).toHaveText(uiText('player_pending'));
   expect(await cheek(page)).toEqual([255, 0, 0, 255]);
   await reload.click();
   // A Ghostyle of the list does not change: the change makes a new one, with its own id.
   await expect(selector).toHaveValue(/^editor-[a-z]{3,8}-[a-z]{3,8}-\d{2}$/);
   const id = await selector.inputValue();
   await expect(status).toHaveText(uiText('player_new', { name: id }));
   await expect.poll(() => cheek(page)).toEqual([0, 68, 255, 255]);
   const made = await editor.inputValue();
   expect(JSON.parse(made)).toMatchObject({ id, generator: { tool: 'ghostyle-editor', method: 'json', parent: 'test-red' } });

   await editor.fill('{ "format": "ghostyle/1",');
   await reload.click();
   await expect(status).toHaveAttribute('data-error', '');
   expect(await cheek(page)).toEqual([0, 68, 255, 255]);

   const broken = made.replace('#0044ff', 'redd');
   await editor.fill(broken);
   await reload.click();
   await expect(status).toContainText('shapes[0].fill: "redd"');
   expect(await cheek(page)).toEqual([0, 68, 255, 255]);

   await selector.selectOption('');
   await expect(editor).toBeDisabled();
   await expect.poll(() => cheek(page)).toEqual([0, 0, 0, 0]);
   await selector.selectOption(id);
   await expect(editor).toHaveValue(broken);
   await expect(status).toHaveAttribute('data-error', '');
   await expect.poll(() => cheek(page)).toEqual([0, 68, 255, 255]);
   // The next changes stay in the new Ghostyle. The person can give it another id, but not one that is in use.
   await editor.fill(made.replace('#0044ff', '#ffff00').replace(id, 'test-green'));
   await reload.click();
   await expect(status).toHaveText(uiText('player_id_in_use', { name: 'test-green' }));
   await editor.fill(made.replace('#0044ff', '#ffff00').replace(id, 'my-yellow'));
   await reload.click();
   await expect(status).toHaveText(uiText('player_applied'));
   await expect(selector).toHaveValue('my-yellow');
   await expect(selector.locator(`option[value="${id}"]`)).toHaveCount(0);
   await expect.poll(() => cheek(page)).toEqual([255, 255, 0, 255]);

   await selector.selectOption('test-red');
   await expect(editor).toHaveValue(original);
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   // A file from another tool keeps its id and its origin.
   const imported = faceFill('transfer-early-koala-77', '#ff00ff', { tool: 'ghostyle-transfer' });
   await editor.fill(imported);
   await reload.click();
   await expect(selector).toHaveValue('transfer-early-koala-77');
   await expect(editor).toHaveValue(imported);
   await expect.poll(() => cheek(page)).toEqual([255, 0, 255, 255]);
   // An author is not a change of the pattern. Another shape is one.
   const signed = imported.replace('"generator"', '"author": "Anna",\n  "generator"');
   await editor.fill(signed);
   await reload.click();
   await expect(status).toHaveText(uiText('player_applied'));
   await expect(selector).toHaveValue('transfer-early-koala-77');
   expect(JSON.parse(await editor.inputValue())).toEqual(JSON.parse(signed));
   await editor.fill(signed.replace('#ff00ff', '#00ffff'));
   await reload.click();
   await expect(selector).toHaveValue(/^editor-/);
   expect(JSON.parse(await editor.inputValue()).generator.parent).toBe('transfer-early-koala-77');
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
      // No line is longer than the editor, also a line that the format cannot split.
      expect((await editor.inputValue()).split('\n').filter(line => line.length > LINE_WIDTH && !line.includes('"note": '))).toEqual([]);
      expect(await editor.evaluate(control => control.scrollWidth - control.clientWidth), id).toBeLessThanOrEqual(0);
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
   await expect(page.locator('#player-status')).toHaveText(uiText('player_desktop_code'));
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
   await expect(page.locator('#player-status')).toHaveText(uiText('player_desktop_code'));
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
   await expect(page.locator('#player-editor-status')).toHaveText(uiText('player_applied'));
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
   const record = page.getByRole('button', { name: 'Record 2s' });
   const uploadVideo = page.getByRole('button', { name: 'Upload video' });
   const discardVideo = page.getByRole('button', { name: 'Discard video' });
   await expect(uploadVideo).toBeHidden();
   const recordingStarted = Date.now();
   await record.click();
   // The clip replaces the Record button. Discard brings it back.
   await expect(discardVideo).toBeVisible({ timeout: 10000 });
   expect(Date.now() - recordingStarted).toBeGreaterThanOrEqual(1800);
   await expect(record).toBeHidden();
   await discardVideo.click();
   await expect(uploadVideo).toBeHidden();
   await expect(page.getByRole('button', { name: 'Video receipts' })).toBeHidden();
   await record.click();
   await uploadVideo.click({ timeout: 10000 });
   const dialog = page.getByRole('dialog', { name: 'Upload video' });
   const copy = dialog.getByRole('button', { name: 'Copy clip' });
   await expect(copy).toBeEnabled();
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
   await dialog.getByRole('button', { name: 'Close' }).click();
   await expect(record).toBeVisible();
   await page.getByRole('button', { name: 'Video receipts' }).click();
   await expect(dialog.locator('.receipt-card')).toHaveCount(1);
});

test('changes the colours on the camera and in the JSON with the colour buttons, and with the palette of a Fuzzer file', async ({ page }) => {
   const generator = { tool: 'ghostyle-fuzz', seed: 7, palette: ['#ff0000', '#00ff00'] };
   await mockCatalog(page);
   await page.route('/ghostyles/test-red.json', route => route.fulfill({
      contentType: 'application/json', body: faceFill('test-red', '#ff0000cc', generator),
   }));
   await page.setViewportSize({ width: 1280, height: 820 });
   await page.goto('/ghostyle-player.html');
   const editor = page.getByRole('textbox', { name: 'Ghostyle JSON' });
   const selector = page.getByRole('combobox', { name: 'Ghostyle' });
   const status = page.locator('#player-editor-status');
   const colours = page.getByRole('group', { name: 'Ghostyle colours' }).locator('input');
   const read = async () => JSON.parse(await editor.inputValue());
   await expect(colours).toHaveCount(1);
   await expect(colours).toHaveValue('#ff0000');

   // While the picker is open the camera shows the colour and the text stays.
   await colours.evaluate(input => {
      input.value = '#0000ff';
      input.dispatchEvent(new Event('input', { bubbles: true }));
   });
   await expect.poll(async () => (await cheek(page)).slice(0, 3)).toEqual([0, 0, 255]);
   expect((await read()).shapes[0].fill).toBe('#ff0000cc');
   await colours.evaluate(input => input.dispatchEvent(new Event('change', { bubbles: true })));
   await expect(selector).toHaveValue(/^editor-/);
   const id = await selector.inputValue();
   await expect(status).toHaveText(uiText('player_new', { name: id }));
   expect(await read()).toMatchObject({
      id, generator: { tool: 'ghostyle-editor', method: 'colours', parent: 'test-red' }, shapes: [{ fill: '#0000ffcc' }],
   });
   // The next colour stays in the same Ghostyle.
   await colours.fill('#00ffff');
   await expect.poll(async () => (await cheek(page)).slice(0, 3)).toEqual([0, 255, 255]);
   await expect(selector).toHaveValue(id);

   // A change of generator.palette changes the shapes with that colour.
   await selector.selectOption('test-red');
   const text = await editor.inputValue();
   await editor.fill(text.replace('["#ff0000", ', '["#ffff00", '));
   await page.getByRole('button', { name: 'Reload' }).click();
   await expect.poll(async () => (await cheek(page)).slice(0, 3)).toEqual([255, 255, 0]);
   expect((await read()).shapes[0].fill).toBe('#ffff00cc');
   expect((await read()).generator).toEqual({ tool: 'ghostyle-editor', method: 'colours', parent: 'test-red' });
   // No shape has this one: the Editor says where the colours are.
   await selector.selectOption('test-red');
   await editor.fill(text.replace('"#00ff00"]', '"#ff00ff"]'));
   await page.getByRole('button', { name: 'Reload' }).click();
   await expect(status).toHaveText(uiText('player_same_shapes'));
   await expect(selector).toHaveValue('test-red');
   await editor.fill(text.replace('"#00ff00"]', '"pinkk"]'));
   await page.getByRole('button', { name: 'Reload' }).click();
   await expect(status).toContainText('generator.palette[1]: "pinkk"');

   // The colour of a new brush stroke is in the list too.
   await selector.selectOption('');
   await expect(colours).toHaveCount(0);
   await page.getByRole('button', { name: 'Brush', exact: true }).click();
   const layer = await page.locator('#brush-layer').boundingBox();
   await page.mouse.click(layer.x + layer.width / 2, layer.y + layer.height / 2);
   await expect(colours).toHaveValue('#00e5ff');
   await colours.fill('#ff0000');
   await expect.poll(async () => (await facePixel(page, '#ghostyle-3d', NOSE_BRIDGE)).slice(0, 3)).toEqual([255, 0, 0]);
   await expect(selector).toHaveValue('');
});

test('uploads a new Ghostyle to the review queue, with another number when its id is in use', async ({ page }) => {
   await mockCatalog(page);
   const sent = [];
   const answers = [
      { status: 500, json: { ok: false, error: 'internal' } },
      { status: 409, json: { ok: false, error: 'id_in_use' } },
      { status: 202, json: { ok: true, submissionId: 'a'.repeat(24), status: 'pending' } },
   ];
   await page.route('**/api/ghostyle-submissions', route => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      sent.push(route.request().postDataJSON());
      return route.fulfill({ ...answers[sent.length - 1], headers: { 'access-control-allow-origin': '*' } });
   });
   // A phone has no JSON editor. The brush and the upload do not need it.
   await page.setViewportSize({ width: 390, height: 844 });
   await page.goto('/ghostyle-player.html');
   const selector = page.getByRole('combobox', { name: 'Ghostyle' });
   const notice = page.locator('#player-status');
   const upload = page.getByRole('button', { name: 'Upload new Ghostyle' });
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   await upload.click();
   await expect(notice).toHaveText(uiText('player_upload_nothing'));

   await page.getByRole('button', { name: 'Brush', exact: true }).click();
   const layer = await page.locator('#brush-layer').boundingBox();
   await page.mouse.click(layer.x + layer.width / 2, layer.y + layer.height / 2);
   await upload.click();
   const dialog = page.getByRole('dialog', { name: 'Upload new Ghostyle' });
   await expect(dialog).toContainText(uiText('player_upload_content'));
   await expect(dialog).toContainText(uiText('player_upload_review'));
   const facts = dialog.locator('#ghostyle-upload-facts');
   for (const fact of [/brush-[a-z]+-[a-z]+-\d{2}/, uiText('gx_info_parent') + 'test-red', uiText('player_upload_shapes') + '2', '1 KB']) {
      await expect(facts).toContainText(fact);
   }
   expect(sent).toEqual([]);
   // The strokes can still change after the person closes the dialog.
   await dialog.getByRole('button', { name: 'Close' }).click();
   await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
   await expect(selector).toHaveValue('test-red');

   await upload.click();
   const send = dialog.getByRole('button', { name: 'Send for a review' });
   await send.click();
   await expect(dialog.getByRole('status')).toHaveText(uiText('gx_publish_error'));
   await send.click();
   await expect(dialog.getByRole('status')).toHaveText(uiTextLike('gx_publish_renamed'));
   await expect(send).toBeHidden();
   expect(sent).toHaveLength(3);
   const [first, refused, accepted] = sent;
   expect(refused).toEqual(first);
   expect(accepted.id).not.toBe(first.id);
   expect(accepted).toEqual({ ...first, id: accepted.id });
   expect(Object.keys(accepted).sort()).toEqual(['created', 'format', 'generator', 'id', 'mesh', 'shapes']);
   expect(accepted.generator).toEqual({ tool: 'ghostyle-editor', method: 'brush', parent: 'test-red' });
   await expect(selector).toHaveValue(accepted.id);
   await expect(selector.locator('option')).toHaveCount(4);

   await dialog.getByRole('button', { name: 'Close' }).click();
   await upload.click();
   await expect(notice).toHaveText(uiText('player_upload_again'));
   // A change after the upload makes a new Ghostyle: the first one waits for its review.
   await page.getByRole('group', { name: 'Ghostyle colours' }).locator('input').first().fill('#00ff00');
   await expect(selector).toHaveValue(/^editor-/);
   await upload.click();
   await expect(facts).toContainText(uiText('gx_info_parent') + accepted.id);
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
   await editor.evaluate(control => { control.scrollTop = 75; });
   // A long line wraps, in the text and in its colours at the same place.
   await expect(highlight).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -75)');
   const heights = await editor.evaluate((control, code) => [control.scrollHeight, document.querySelector(code).scrollHeight + 20], '#source-highlight');
   expect(heights[0]).toBe(heights[1]);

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
   await expect(page.locator('#player-status')).toHaveText(uiText('lab_snapshot_copied'));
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

test.describe('help for makeup', () => {
   test('reads the distance after a clean reading, and guides real makeup', async ({ page }) => {
      const requests = [];
      page.on('request', request => requests.push(request.method() + ' ' + new URL(request.url()).pathname));
      await mockModels(page);
      await mockCatalog(page);
      await page.setViewportSize({ width: 1280, height: 820 });
      await page.goto('/ghostyle-player.html');
      const player = page.locator('#player');
      const reading = page.locator('#gx-reading');
      const measure = page.locator('#player-measure');
      const opacity = () => page.locator('#ghostyle-3d').evaluate(canvas => getComputedStyle(canvas).opacity);
      const state = () => page.evaluate(() => window.gstmxxTool.getState());
      await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);

      // The paint share needs no reading.
      await expect(page.locator('#gx-paint')).toHaveText(/^(9\d|100)%$/);
      await expect(page.locator('#gx-reading-state')).toHaveText(uiText('gx_state_empty'));
      await expect(page.locator('#gx-check')).toBeHidden();

      // The clean reading hides the Ghostyle. The same button stops it.
      await expect(measure).toHaveText(uiText('player_measure'));
      await measure.click();
      await expect(player).toHaveAttribute('data-reading', 'baseline');
      await expect(page.locator('#player-target')).toBeVisible();
      await expect.poll(opacity).toBe('0');
      await expect(measure).toHaveText(uiText('player_measure_cancel'));
      await measure.click();
      await expect(player).toHaveAttribute('data-reading', 'off');
      await expect(page.locator('#player-target')).toBeHidden();

      await measure.click();
      await expect(player).toHaveAttribute('data-reading', 'on', { timeout: 15000 });
      await expect(measure).toBeHidden();
      await expect.poll(opacity).toBe('1');
      await expect(reading).toHaveAttribute('data-status', 'matched');
      await expect(page.locator('#gx-reading-value')).toHaveText('0.30');
      await expect(page.locator('#gx-face-check')).toHaveAttribute('data-detection', 'standard');
      await expect(page.locator('#gx-directions [data-direction="centre"]')).toHaveAttribute('data-status', 'matched');

      await page.evaluate(() => { window.gxComposite = 0.9; });
      await expect(reading).toHaveAttribute('data-status', 'far');
      await expect(page.locator('#player-status')).toHaveText(uiText('gx_hint_turn'));
      const border = await page.locator('.player-camera').evaluate(element => getComputedStyle(element, '::after').borderTopColor);
      expect(border).toBe('rgb(134, 226, 178)');
      // The directions keep the worst result, for this Ghostyle only: a changed Ghostyle starts again.
      expect((await state()).directions).toEqual(['centre']);
      await expect(page.locator('#gx-directions [data-direction="centre"]')).toHaveAttribute('data-status', 'matched');
      await page.getByRole('group', { name: 'Ghostyle colours' }).locator('input').fill('#00ff00');
      await expect(page.locator('#gx-directions [data-direction="centre"]')).toHaveAttribute('data-status', 'far');
      await page.evaluate(() => { window.gxComposite = null; });
      await expect(reading).toHaveAttribute('data-status', 'absent');

      // Makeup mode reads the real face. The Ghostyle is a guide.
      const makeup = page.locator('#player-makeup');
      await makeup.click();
      await expect(makeup).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#gx-mode')).toBeVisible();
      await expect(reading).toHaveAttribute('data-status', 'matched');
      await expect(page.locator('#gx-reading-value')).toHaveText('0.00');
      await expect(player).toHaveAttribute('data-guide', 'visible');
      await expect.poll(opacity).toBe('0.6');
      await page.evaluate(() => { window.gxRaw = null; });
      await expect(reading).toHaveAttribute('data-status', 'noface');
      await expect(player).toHaveAttribute('data-guide', 'hidden');
      await expect.poll(opacity).toBe('0');
      await page.evaluate(() => { window.gxRaw = 0; });
      await expect(player).toHaveAttribute('data-guide', 'visible');
      await makeup.click();
      await expect(player).not.toHaveAttribute('data-guide');

      // The reading stays in the page.
      expect(requests.filter(request => !request.startsWith('GET '))).toEqual([]);
   });

   test('lets the person draw without a reading when no clean reading can be taken', async ({ page }) => {
      await mockModels(page);
      await mockCatalog(page);
      // A phone on its side: the smallest room for the message and its button.
      await page.setViewportSize({ width: 734, height: 331 });
      await page.goto('/ghostyle-player.html');
      const player = page.locator('#player');
      const target = page.locator('#player-target');
      const hint = page.locator('#player-target-hint');
      const wayOut = page.locator('#player-way-out');
      await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
      await page.evaluate(() => { window.gxRaw = null; });
      await page.locator('#player-measure').click();
      await expect(hint).toHaveText(uiText('gx_hint_detection'));
      await expect(wayOut).toBeHidden();
      await expect(wayOut).toBeVisible({ timeout: 15000 });
      await expect(wayOut).toHaveText(uiText('player_draw_only'));
      await expect(wayOut).toBeInViewport({ ratio: 1 });
      await wayOut.click();
      await expect(player).toHaveAttribute('data-reading', 'off');
      await expect(target).toBeHidden();
      await expect(page.locator('#player-status')).toHaveText(uiText('player_draw_only_notice'));

      // The next reading is a new one, with its own time.
      await page.evaluate(() => { window.gxRaw = 0; });
      await page.locator('#player-measure').click();
      await expect(player).toHaveAttribute('data-reading', 'on', { timeout: 15000 });

      // With a face in use, the button goes back to it.
      await page.evaluate(() => { window.gxRaw = null; });
      await page.getByRole('button', { name: uiText('faces_new') }).click();
      await expect(player).toHaveAttribute('data-reading', 'baseline');
      await expect(wayOut).toBeVisible({ timeout: 15000 });
      const { face } = await page.evaluate(() => window.gstmxxTool.getState());
      await expect(wayOut).toHaveText(uiText('faces_new_cancel', { id: face }));
      await wayOut.click();
      await expect(player).toHaveAttribute('data-reading', 'on');
      await expect(target).toBeHidden();
   });

   for (const [name, breakModel] of [
      ['gives an error', () => { window.gxFail = () => Promise.reject(new Error('simulated failure')); }],
      ['gives no answer', () => { window.gxFail = () => new Promise(() => {}); }],
   ]) {
      test(`tells that the reading stopped when the model ${name}`, async ({ page }) => {
         await mockModels(page);
         await mockCatalog(page);
         await page.goto('/ghostyle-player.html');
         await page.evaluate(() => {
            const detect = window.faceapi.detectSingleFace;
            window.faceapi.detectSingleFace = (...args) => {
               const found = detect(...args);
               return { withFaceLandmarks: () => {
                  const marks = found.withFaceLandmarks();
                  const describeFace = marks.withFaceDescriptor;
                  marks.withFaceDescriptor = () => (window.gxFail ? window.gxFail() : describeFace());
                  return marks;
               } };
            };
            window.gxRaw = null;
         });
         await page.locator('#player-measure').click();
         await expect(page.locator('#player')).toHaveAttribute('data-reading', 'baseline');
         await page.evaluate(breakModel);
         await expect(page.locator('#player-target-hint')).toHaveText(uiText('player_measure_stopped'), { timeout: 10000 });
         await page.locator('#player-way-out').click();
         await expect(page.locator('#player')).toHaveAttribute('data-reading', 'off');
         // The camera loop goes on: the paint share follows the Ghostyle.
         await page.evaluate(() => { window.gxRaw = 0; });
         await expect(page.locator('#gx-paint')).toHaveText(/^(9\d|100)%$/, { timeout: 10000 });
         await page.locator('#ghostyle-select').selectOption('');
         await expect(page.locator('#gx-paint')).toHaveText('0%');
      });
   }

   test('lets the person draw when the recognition model does not finish to load', async ({ page }) => {
      await mockModels(page);
      await mockCatalog(page);
      await page.goto('/ghostyle-player.html');
      await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
      await page.evaluate(() => { window.faceapi.nets.tinyFaceDetector.loadFromUri = () => new Promise(() => {}); });
      await page.locator('#player-measure').click();
      await expect(page.locator('#player')).toHaveAttribute('data-reading', 'loading');
      await page.locator('#player-way-out').click({ timeout: 15000 });
      await expect(page.locator('#player')).toHaveAttribute('data-reading', 'off');
      await expect(page.locator('#player-target')).toBeHidden();
   });

   test('puts the result of the reading in the video, only when there is one', async ({ page }) => {
      await mockModels(page);
      await mockCatalog(page);
      await page.setViewportSize({ width: 1280, height: 820 });
      await page.goto('/ghostyle-player.html');
      await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
      const reading = page.locator('#gx-reading');
      const [width, height] = await page.locator('#video').evaluate(video => [video.videoWidth, video.videoHeight]);
      // The mark is in the top right corner. One square has 1/18 of the height, and the circle is at its right.
      const side = Math.max(10, Math.round(height / 18));
      const at = (fromRight, fromTop) => [1 - fromRight * side / width, fromTop * side / height];
      // The top of the circle, over the number. The first square. The second square. The cheek.
      const places = [at(2.07, 1.35), at(4.6, 1.1), at(4.6, 2.75), [FACE.offset + FACE.scale * (1 - CHEEK[0]), FACE.offset + FACE.scale * (1 - CHEEK[1])]];
      const notice = page.locator('#player-status');
      const colour = name => page.evaluate(name => {
         const context = document.createElement('canvas').getContext('2d');
         context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
         context.fillRect(0, 0, 1, 1);
         return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
      }, name);
      const red = await colour('--gm-tool-red');
      const green = await colour('--gm-tool-green');
      const cream = await colour('--gm-cream');

      const messages = [];
      await page.exposeFunction('gxNotice', text => messages.push(text));
      await notice.evaluate(element => new MutationObserver(() => window.gxNotice(element.textContent)).observe(element, { childList: true }));
      const without = await recordedPicture(page, places);
      expect(near(without.colours[0], red)).toBe(false);
      expect(messages).toContain(uiText('player_clip_no_reading'));

      await page.locator('#player-measure').click();
      await expect(reading).toHaveAttribute('data-status', 'matched', { timeout: 15000 });
      const matched = await recordedPicture(page, places);
      expect(near(matched.colours[0], red), String(matched.colours[0])).toBe(true);
      expect(near(matched.colours[1], cream), String(matched.colours[1])).toBe(true);
      expect(near(matched.colours[2], cream)).toBe(false);
      expect(near(matched.colours[3], RED)).toBe(true);
      expect(messages).toContain(uiText('lab_clip_ready'));

      await page.evaluate(() => { window.gxComposite = 0.9; });
      await expect(reading).toHaveAttribute('data-status', 'far');
      const far = await recordedPicture(page, places);
      expect(near(far.colours[0], green), String(far.colours[0])).toBe(true);

      // In makeup mode the reading is the real face: the video does not have the guide.
      await page.locator('#player-makeup').click();
      await expect(reading).toHaveAttribute('data-status', 'matched');
      const makeup = await recordedPicture(page, places);
      expect(near(makeup.colours[0], red)).toBe(true);
      expect(makeup.colours[3][0] - makeup.colours[3][1]).toBeLessThan(100);
   });
});

/** Records a video, opens it and reads the colours of its last picture at some places, from 0 to 1. Then discards it. */
async function recordedPicture(page, places) {
   await page.getByRole('button', { name: 'Record 2s' }).click();
   await page.getByRole('button', { name: 'Upload video' }).click({ timeout: 10000 });
   const dialog = page.getByRole('dialog', { name: 'Upload video' });
   const picture = await dialog.locator('video').evaluate(async (video, places) => {
      video.muted = true;
      await video.play();
      await new Promise(resolve => { video.onended = resolve; });
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      context.drawImage(video, 0, 0);
      return {
         width: canvas.width,
         height: canvas.height,
         colours: places.map(([x, y]) => [...context.getImageData(Math.round(x * (canvas.width - 1)), Math.round(y * (canvas.height - 1)), 1, 1).data].slice(0, 3)),
      };
   }, places);
   await page.keyboard.press('Escape');
   await page.getByRole('button', { name: 'Discard video' }).click();
   return picture;
}
/** Tells if a colour of a compressed video is near the correct one. */
const near = (colour, correct) => Math.max(...colour.map((value, i) => Math.abs(value - correct[i]))) < 40;
const RED = [255, 0, 0];
const CORNERS = [[0.01, 0.01], [0.99, 0.01], [0.01, 0.99], [0.99, 0.99]];

test('puts only the part in the frame in the video and in the image', async ({ page }) => {
   await mockCatalog(page);
   await captureClipboardImages(page);
   await page.setViewportSize({ width: 1280, height: 820 });
   await page.goto('/ghostyle-player.html');
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   const camera = await page.locator('#video').evaluate(video => [video.videoWidth, video.videoHeight]);
   const notice = page.locator('#player-status');
   const whole = await recordedPicture(page, CORNERS);
   expect([whole.width, whole.height]).toEqual(camera);
   for (const colour of whole.colours) expect(near(colour, RED)).toBe(false);

   // The forehead fills the frame: all that the video has is the red paint.
   const forehead = await onScreen(page, [0.5, 0.78]);
   await page.mouse.move(Math.round(forehead.x), Math.round(forehead.y));
   for (let i = 0; i < 9; i += 1) await page.mouse.wheel(0, -100);
   await expect(page.locator('#zoom-reset')).toHaveText('605%');
   const zoomed = await recordedPicture(page, [...CORNERS, [0.5, 0.5]]);
   for (const colour of zoomed.colours) expect(near(colour, RED), String(colour)).toBe(true);
   const frame = await page.locator('.player-camera').boundingBox();
   expect(zoomed.width / zoomed.height).toBeCloseTo(frame.width / frame.height, 1);

   await page.getByRole('button', { name: 'Copy image' }).click();
   await expect(notice).toHaveText(uiText('lab_snapshot_copied'));
   const [r, g] = await page.evaluate(() => window.copiedImages[0].framePixel);
   expect(r - g).toBeGreaterThan(120);
});

/** Screen position of a UV position of the mocked face. The camera image is mirrored. */
async function onScreen(page, [u, v]) {
   return page.locator('#brush-layer').evaluate((canvas, { u, v, face }) => {
      const box = canvas.getBoundingClientRect();
      const scale = Math.min(box.width / canvas.width, box.height / canvas.height);
      return {
         x: box.left + box.width / 2 + (0.5 - face.offset - face.scale * u) * canvas.width * scale,
         y: box.top + box.height / 2 + (face.offset + face.scale * (1 - v) - 0.5) * canvas.height * scale,
      };
   }, { u, v, face: FACE });
}

test('copies the number of the 3D point near the pointer, ready to paste in the JSON text', async ({ page }) => {
   await mockCatalog(page);
   await page.addInitScript(() => {
      window.copied = [];
      Object.defineProperty(navigator, 'clipboard', { value: {
         writeText: async text => {
            if (window.refuseCopy) throw new Error('refused');
            window.copied.push(text);
         },
      } });
   });
   await page.setViewportSize({ width: 1280, height: 820 });
   await page.goto('/ghostyle-player.html');
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   const notice = page.locator('#player-status');
   const number = page.locator('#mesh-point');
   const threeD = page.getByRole('button', { name: '3D mesh' });
   const place = await onScreen(page, atlas.uv[205]);
   await page.mouse.click(place.x, place.y);
   await expect(number).toBeHidden();
   expect(await page.evaluate(() => window.copied)).toEqual([]);

   await threeD.click();
   await expect(notice).toHaveText(uiText('player_point_hint'));
   await page.mouse.move(place.x + 1, place.y);
   await expect(number).toHaveText('205');
   await page.locator('#ghostyle-source').focus();
   await page.mouse.click(place.x + 1, place.y);
   await expect(notice).toHaveText(uiText('player_point_copied', { n: 205 }));
   expect(await page.evaluate(() => window.copied)).toEqual(['205']);
   // The JSON text keeps the focus.
   await expect(page.locator('#ghostyle-source')).toBeFocused();
   await page.evaluate(() => { window.refuseCopy = true; });
   await page.mouse.click(place.x + 1, place.y);
   await expect(notice).toHaveText(uiText('player_point_not_copied', { n: 205 }));

   // With a tool, a click draws. The ring shows the width of the line.
   await page.getByRole('button', { name: 'Brush', exact: true }).click();
   await page.mouse.move(place.x, place.y);
   await expect(number).toBeHidden();
   await expect(page.locator('#tool-ring')).not.toHaveAttribute('hidden');
   await page.mouse.click(place.x, place.y);
   await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
   await expect(notice).not.toHaveText(uiTextLike('player_point_not_copied'));
});

test('erases the paint of the Ghostyle and of the brush, with Undo and in the JSON text', async ({ page }) => {
   await mockCatalog(page);
   await page.setViewportSize({ width: 1280, height: 820 });
   await page.goto('/ghostyle-player.html');
   const eraser = page.getByRole('button', { name: 'Eraser' });
   const brush = page.getByRole('button', { name: 'Brush', exact: true });
   const undo = page.getByRole('button', { name: 'Undo' });
   const selector = page.getByRole('combobox', { name: 'Ghostyle' });
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   const { x, y } = await onScreen(page, CHEEK);
   const settings = page.locator('#brush-settings');

   await eraser.click();
   await expect(settings).toHaveText(/^\s*Size\s*$/, { useInnerText: true });
   await page.mouse.click(x, y);
   await expect.poll(() => cheek(page)).toEqual([0, 0, 0, 0]);
   // Only the place under the ring is clear.
   expect(await facePixel(page, '#ghostyle-3d', NOSE_BRIDGE)).toEqual([255, 0, 0, 255]);
   await undo.click();
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);

   await brush.click();
   await expect(eraser).toHaveAttribute('aria-pressed', 'false');
   await expect(settings).toContainText('Opacity', { useInnerText: true });
   await page.mouse.click(x, y);
   await expect.poll(async () => (await cheek(page))[2]).toBeGreaterThan(150);
   await eraser.click();
   await page.mouse.click(x, y);
   await expect.poll(() => cheek(page)).toEqual([0, 0, 0, 0]);
   // An eraser has no colour to change.
   await expect(page.getByRole('group', { name: 'Ghostyle colours' }).locator('input')).toHaveCount(2);
   await page.getByRole('button', { name: 'Bake to JSON' }).click();
   await expect(selector).toHaveValue(/^brush-/);
   const { shapes } = JSON.parse(await page.locator('#ghostyle-source').inputValue());
   expect(shapes.map(shape => shape.globalCompositeOperation)).toEqual([undefined, undefined, 'destination-out']);
   await page.getByRole('button', { name: 'Reload' }).click();
   await expect(page.locator('#player-editor-status')).toHaveText(uiText('player_applied'));
   await expect.poll(() => cheek(page)).toEqual([0, 0, 0, 0]);

   await selector.selectOption('');
   await page.mouse.click(x, y);
   await expect(page.locator('#player-status')).toHaveText(uiText('player_erase_nothing'));
   await expect(undo).toBeDisabled();
});

test('keeps the brush and eraser strokes with the Ghostyle on which the person drew them', async ({ page }) => {
   await mockCatalog(page);
   await page.setViewportSize({ width: 1280, height: 820 });
   await page.goto('/ghostyle-player.html');
   const selector = page.getByRole('combobox', { name: 'Ghostyle' });
   const undo = page.locator('#brush-undo');
   const strokes = () => page.evaluate(() => window.gstmxxTool.getState().brushStrokes);
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   const { x, y } = await onScreen(page, CHEEK);
   const nose = await onScreen(page, NOSE_BRIDGE);
   const bridge = () => facePixel(page, '#ghostyle-3d', NOSE_BRIDGE);
   await page.getByRole('button', { name: 'Eraser' }).click();
   await page.mouse.click(x, y);
   await expect.poll(() => cheek(page)).toEqual([0, 0, 0, 0]);
   await page.getByRole('button', { name: 'Brush', exact: true }).click();
   await page.mouse.click(nose.x, nose.y);
   await expect.poll(async () => (await bridge())[2]).toBeGreaterThan(50);

   // Another Ghostyle has no strokes, and neither has the choice without a Ghostyle.
   await selector.selectOption('test-green');
   await expect.poll(() => cheek(page)).toEqual([0, 255, 0, 255]);
   expect(await bridge()).toEqual([0, 255, 0, 255]);
   expect(await strokes()).toBe(0);
   await expect(undo).toBeDisabled();
   await selector.selectOption('');
   await expect.poll(() => cheek(page)).toEqual([0, 0, 0, 0]);
   await page.mouse.click(x, y);
   await expect.poll(async () => (await cheek(page))[2]).toBeGreaterThan(150);

   // The first Ghostyle has its strokes again. A colour change makes a new Ghostyle, and they go with it.
   await selector.selectOption('test-red');
   await expect.poll(() => cheek(page)).toEqual([0, 0, 0, 0]);
   expect((await bridge())[2]).toBeGreaterThan(50);
   await expect(undo).toBeEnabled();
   await page.getByRole('group', { name: 'Ghostyle colours' }).locator('input').first().fill('#ffff00');
   await expect(selector).toHaveValue(/^editor-/);
   expect(await strokes()).toBe(2);
   await selector.selectOption('test-red');
   await expect.poll(() => cheek(page)).toEqual([255, 0, 0, 255]);
   expect(await strokes()).toBe(0);
   await selector.selectOption('');
   await expect.poll(strokes).toBe(1);
});

test('enlarges and holds the picture for fine work, and shows the moving face again for a reading', async ({ page }) => {
   await mockCatalog(page);
   await page.setViewportSize({ width: 1280, height: 820 });
   await page.goto('/ghostyle-player.html');
   const state = () => page.evaluate(() => window.gstmxxTool.getState());
   const hold = page.getByRole('button', { name: 'Hold (Space)' });
   const whole = page.locator('#zoom-reset');
   await page.getByRole('combobox', { name: 'Ghostyle' }).selectOption('');
   await expect.poll(async () => (await state()).hasMesh).toBe(true);
   const before = await onScreen(page, CHEEK);
   await page.mouse.move(before.x, before.y);
   for (let i = 0; i < 6; i += 1) await page.mouse.wheel(0, -100);
   await expect(whole).toHaveText('332%');
   // The place under the pointer stays there, so the brush paints it. A wheel event has whole pixels.
   const after = await onScreen(page, CHEEK);
   expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(4);
   await page.getByRole('button', { name: 'Brush', exact: true }).click();
   await page.locator('#brush-size').fill('2');
   await page.mouse.click(after.x, after.y);
   await expect.poll(async () => (await facePixel(page, '#ghostyle-3d', CHEEK, 1))[3]).toBeGreaterThan(100);
   // Shift and a drag move the picture and do not draw.
   await page.keyboard.down('Shift');
   await page.mouse.down();
   await page.mouse.move(after.x + 60, after.y + 20, { steps: 4 });
   await page.mouse.up();
   await page.keyboard.up('Shift');
   expect(Math.abs((await onScreen(page, CHEEK)).x - after.x - 60)).toBeLessThan(2);
   expect((await state()).brushStrokes).toBe(1);

   // Space holds the picture also when a button has the focus. The paint still changes.
   await page.keyboard.press('Space');
   await expect(hold).toHaveAttribute('aria-pressed', 'true');
   expect(await state()).toMatchObject({ held: true, tool: 'brush' });
   expect(await page.locator('#video').evaluate(video => video.paused)).toBe(true);
   const paint = page.locator('#gx-paint');
   const share = await paint.textContent();
   await page.locator('#brush-size').fill('80');
   const nose = await onScreen(page, NOSE_BRIDGE);
   await page.mouse.click(nose.x, nose.y);
   await expect.poll(async () => (await facePixel(page, '#ghostyle-3d', NOSE_BRIDGE))[3]).toBeGreaterThan(150);
   await expect(paint).not.toHaveText(share);
   // Space is a character in the JSON text.
   await page.getByRole('button', { name: 'Bake to JSON' }).click();
   await page.locator('#ghostyle-source').press('End');
   await page.locator('#ghostyle-source').press('Space');
   await expect(hold).toHaveAttribute('aria-pressed', 'true');

   await page.getByRole('button', { name: 'Makeup' }).click();
   await expect(hold).toHaveAttribute('aria-pressed', 'false');
   await expect(whole).toHaveText('100%');
   await expect(whole).toBeDisabled();
   expect(await page.locator('#video').evaluate(video => video.paused)).toBe(false);
});
