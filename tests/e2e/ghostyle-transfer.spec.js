import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { parseGhostyle } from '../../lab-js/ghostyle-format.mjs';
import { uiText, uiTextLike } from './helpers/ui-text.js';

const fixtures = 'tests/fixtures/synthetic-faces';
const cleanPhoto = fixtures + '/figure3-clean.jpeg';
const archiveKey = 'gstmxx.faces.v1';
// The colours of the list that are nearest to the two colours of controlledPhoto.
const controlledFills = ['#10fef2', '#d60afb'];

/**
 * Paints two known shapes on the same source pixels. This isolates transfer
 * errors from inconsistencies between separately rendered reference photos.
 */
async function controlledPhoto() {
   const image = await loadImage(cleanPhoto);
   const canvas = createCanvas(image.width, image.height);
   const ctx = canvas.getContext('2d');
   ctx.drawImage(image, 0, 0);
   ctx.fillStyle = '#19e4db';
   ctx.fillRect(173, 147, 22, 18);
   ctx.fillStyle = '#ba1be5';
   ctx.fillRect(223, 151, 24, 20);
   return { name: 'painted-control.png', mimeType: 'image/png', buffer: canvas.toBuffer('image/png') };
}

/** A photo without a face, in a shape that no fixture has. */
function emptyPhoto() {
   const canvas = createCanvas(300, 300);
   const ctx = canvas.getContext('2d');
   ctx.fillStyle = '#777777';
   ctx.fillRect(0, 0, 300, 300);
   return { name: 'no-face.png', mimeType: 'image/png', buffer: canvas.toBuffer('image/png') };
}

/** Counts the pixels of a canvas that have one of the given colours. */
const countColours = (canvas, colours) => canvas.evaluate((element, list) => {
   const { data } = element.getContext('2d').getImageData(0, 0, element.width, element.height);
   const wanted = list.map(hex => [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16)));
   const counts = list.map(() => 0);
   for (let i = 0; i < data.length; i += 4) {
      wanted.forEach(([r, g, b], n) => {
         if (data[i] === r && data[i + 1] === g && data[i + 2] === b) counts[n] += 1;
      });
   }
   return counts;
}, colours);

/** Clicks the download button and reads the Ghostyle of the file. */
async function downloadGhostyle(page) {
   const downloaded = page.waitForEvent('download');
   await page.getByRole('button', { name: 'Download Ghostyle .json' }).click();
   const file = await downloaded;
   const ghostyle = parseGhostyle(await readFile(await file.path(), 'utf8'));
   expect(file.suggestedFilename()).toBe(ghostyle.id + '.json');
   return ghostyle;
}

test('extracts from two files, shows the four views and downloads the JSON Ghostyle', async ({ page }) => {
   await page.goto('/ghostyle-transfer.html');
   const clean = page.getByRole('button', { name: 'Clean photo', exact: true });
   const painted = page.getByRole('button', { name: 'Painted photo', exact: true });
   const download = page.getByRole('button', { name: 'Download Ghostyle .json' });
   const slider = page.getByRole('slider', { name: 'Sensitivity' });
   const status = page.locator('#transfer-status');
   const preview = page.getByRole('img', { name: 'Ghostyle preview' });
   const flat = page.getByRole('img', { name: 'Ghostyle without a face' });
   const chips = page.getByRole('group', { name: 'Colours' }).getByRole('button');
   const restore = page.getByRole('button', { name: 'Put back all colours' });
   await expect(download).toBeDisabled();
   // The face shape is on the page before the first photo, without paint.
   await expect(flat).toBeVisible();
   expect(await countColours(flat, controlledFills)).toEqual([0, 0]);

   await clean.setInputFiles(cleanPhoto);
   await painted.setInputFiles(await controlledPhoto());
   await expect(status).toHaveText(uiText('transfer_ready', { colours: 2, count: 2 }), { timeout: 25_000 });
   await expect(preview).toBeVisible();
   const topEdges = await page.locator('.transfer-image').evaluateAll(images => (
      images.map(image => image.getBoundingClientRect().top)
   ));
   expect(topEdges).toHaveLength(4);
   expect(new Set(topEdges).size).toBe(1);
   const changed = await preview.evaluate(canvas => {
      const { width, height } = canvas;
      const actual = canvas.getContext('2d').getImageData(0, 0, width, height).data;
      const clean = document.querySelector('#clean-image').getContext('2d').getImageData(0, 0, width, height).data;
      let pixels = 0;
      for (let i = 0; i < actual.length; i += 4) {
         if (Math.abs(actual[i] - clean[i]) + Math.abs(actual[i + 1] - clean[i + 1]) > 60) pixels += 1;
      }
      return pixels;
   });
   expect(changed).toBeGreaterThan(250);
   for (const count of await countColours(flat, controlledFills)) expect(count).toBeGreaterThan(250);
   await page.getByRole('button', { name: 'Light ground' }).click();
   await expect(page.getByRole('button', { name: 'Light ground' })).toHaveAttribute('aria-pressed', 'true');
   for (const count of await countColours(flat, controlledFills)) expect(count).toBeGreaterThan(250);

   let ghostyle = await downloadGhostyle(page);
   expect(ghostyle.id).toMatch(/^transfer-[a-z]{3,8}-[a-z]{3,8}-\d{2}$/);
   expect(ghostyle.generator).toMatchObject({ tool: 'ghostyle-transfer' });
   expect(ghostyle.shapes.map(shape => shape.fill).sort()).toEqual(controlledFills);
   expect(ghostyle.shapes.every(shape => shape.fillRule === 'evenodd' && shape.paths.length >= 1)).toBe(true);

   // One chip for each colour. A chip removes all the areas of its colour.
   await expect(chips).toHaveCount(2);
   await expect(restore).toBeHidden();
   const violet = page.getByRole('button', { name: /^Colour #d60afb, \d+% of the paint$/ });
   await expect(violet).toHaveAttribute('aria-pressed', 'true');
   await violet.click();
   await expect(violet).toHaveAttribute('aria-pressed', 'false');
   await expect(violet).toBeFocused();
   await expect(status).toHaveText(uiText('transfer_ready', { colours: 1, count: 1 }));
   expect((await countColours(flat, controlledFills))[1]).toBe(0);
   ghostyle = await downloadGhostyle(page);
   expect(ghostyle.shapes.map(shape => shape.fill)).toEqual([controlledFills[0]]);
   await page.getByRole('button', { name: /^Colour #10fef2, / }).click();
   await expect(status).toHaveText(uiText('transfer_all_removed'));
   await expect(download).toBeDisabled();
   await restore.click();
   await expect(status).toHaveText(uiText('transfer_ready', { colours: 2, count: 2 }));
   await expect(restore).toBeHidden();

   // A removed colour stays removed when the sensitivity changes.
   await violet.click();
   await slider.fill('78');
   await expect(page.locator('#transfer-sensitivity-value')).toHaveText('78');
   await expect(download).toBeEnabled();
   await expect(violet).toHaveAttribute('aria-pressed', 'false');

   const target = page.getByLabel('Try another face (optional)');
   await target.setInputFiles(fixtures + '/figure10-clean.jpeg');
   await expect(preview).toHaveJSProperty('width', 1448);
   await expect(page.locator('#target-message')).toBeEmpty({ timeout: 15_000 });
   await page.getByRole('button', { name: 'Remove', exact: true }).click();
   await expect(preview).toHaveJSProperty('width', 512);
   await expect(download).toBeEnabled();

   await painted.setInputFiles(cleanPhoto);
   await expect(status).toHaveText(uiText('transfer_no_pattern'), { timeout: 15_000 });
   await expect(download).toBeDisabled();
   await expect(chips).toHaveCount(0);
});

test('reads the makeup of a synthetic face in few colours', async ({ page }) => {
   await page.goto('/ghostyle-transfer.html');
   await page.getByRole('button', { name: 'Clean photo', exact: true }).setInputFiles(fixtures + '/figure10-clean.jpeg');
   await page.getByRole('button', { name: 'Painted photo', exact: true }).setInputFiles(fixtures + '/figure10-painted.jpeg');
   await expect(page.getByRole('button', { name: 'Download Ghostyle .json' })).toBeEnabled({ timeout: 30_000 });
   const chips = page.getByRole('group', { name: 'Colours' }).getByRole('button');
   const labels = await chips.evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));
   const colours = labels.map(label => {
      const [, hex, share] = label.match(/^Colour (#[0-9a-f]{6}), (\d+)% of the paint$/);
      return { hex, share: Number(share) };
   });
   // The face has a light blue paint and an orange paint. They are the two largest colours.
   expect(colours.length).toBeLessThanOrEqual(10);
   const [first, second] = colours.map(({ hex }) => [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16)));
   expect(first[2]).toBeGreaterThan(first[0] + 100);
   expect(second[0]).toBeGreaterThan(second[2] + 100);
   expect(colours[0].share + colours[1].share).toBeGreaterThan(75);

   const ghostyle = await downloadGhostyle(page);
   expect(new Set(ghostyle.shapes.map(shape => shape.fill))).toEqual(new Set(colours.map(colour => colour.hex)));
   expect(ghostyle.shapes.length).toBeLessThan(80);
});

test('uses the face position of the clean photo when the makeup stops the detection', async ({ page }) => {
   await page.goto('/ghostyle-transfer.html');
   const painted = page.getByRole('button', { name: 'Painted photo', exact: true });
   const message = page.locator('#painted-message');
   const download = page.getByRole('button', { name: 'Download Ghostyle .json' });
   await page.getByRole('button', { name: 'Clean photo', exact: true }).setInputFiles(fixtures + '/figure9-clean.jpeg');
   await painted.setInputFiles(fixtures + '/figure9-065-broken-checker.jpeg');
   await expect(download).toBeEnabled({ timeout: 30_000 });
   await expect(message).toHaveText(uiText('transfer_same_position'));
   await expect(message).toHaveAttribute('data-attention', '');
   const ghostyle = await downloadGhostyle(page);
   expect(ghostyle.shapes.length).toBeGreaterThan(20);

   // A photo with a different shape cannot have the same framing.
   await painted.setInputFiles(emptyPhoto());
   await expect(message).toHaveText(uiText('transfer_no_face'), { timeout: 15_000 });
   await expect(message).toHaveAttribute('data-error', '');
   await expect(download).toBeDisabled();
   await expect(page.locator('#transfer-status')).toHaveText(uiText('transfer_check_photos'));
});

test('sends the Ghostyle for a review, and downloads it with the id that the server accepted', async ({ page }) => {
   const sent = [];
   const answers = [
      { status: 409, json: { ok: false, error: 'id_in_use' } },
      { status: 202, json: { ok: true, submissionId: 'a'.repeat(24), status: 'pending' } },
   ];
   await page.route('**/api/ghostyle-submissions', route => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      sent.push(route.request().postDataJSON());
      return route.fulfill({ ...answers[sent.length - 1], headers: { 'access-control-allow-origin': '*' } });
   });
   await page.goto('/ghostyle-transfer.html');
   const upload = page.locator('#upload-transfer');
   const dialog = page.locator('#ghostyle-upload');
   const send = page.locator('#ghostyle-upload-send');
   await expect(upload).toBeDisabled();
   await page.locator('#clean-file').setInputFiles(cleanPhoto);
   await page.locator('#painted-file').setInputFiles(await controlledPhoto());
   await expect(upload).toBeEnabled({ timeout: 25_000 });
   const before = await downloadGhostyle(page);

   // The dialog shows the pattern before the person sends it.
   await upload.click();
   await expect(dialog.locator('#ghostyle-upload-facts')).toContainText(before.id);
   for (const count of await countColours(dialog.locator('canvas'), controlledFills)) expect(count).toBeGreaterThan(50);
   expect(sent).toEqual([]);
   await send.click();
   await expect(dialog.getByRole('status')).toHaveText(uiTextLike('gx_publish_renamed'));
   await expect(send).toBeHidden();
   expect(sent).toHaveLength(2);
   const [first, accepted] = sent;
   expect(first).toEqual(before);
   expect(accepted.id).not.toBe(first.id);
   expect(accepted).toEqual({ ...first, id: accepted.id });
   await page.keyboard.press('Escape');
   expect(await downloadGhostyle(page)).toEqual(accepted);

   // The same Ghostyle is not sent again. A change makes a new one.
   await upload.click();
   await expect(page.locator('#transfer-status')).toHaveText(uiText('player_upload_again'));
   await expect(dialog).toBeHidden();
   await page.locator('.transfer-chip').first().click();
   await upload.click();
   await expect(dialog).toBeVisible();
   await expect(send).toBeEnabled();
   await expect(dialog.locator('#ghostyle-upload-facts')).not.toContainText(accepted.id);
});

test('recovers from an invalid photo on mobile and shares its saved reference with Lab', async ({ page }) => {
   await page.setViewportSize({ width: 390, height: 844 });
   await page.goto('/ghostyle-transfer.html');
   await page.evaluate(key => localStorage.setItem(key, JSON.stringify({
      model: 'face-api-128d-v1',
      nextId: 5,
      activeRealtimeId: 4,
      faces: [{ id: 4, descriptor: Array(128).fill(0), realtime: { calibrated: true } }],
   })), archiveKey);
   const painted = page.getByRole('button', { name: 'Painted photo', exact: true });
   const download = page.getByRole('button', { name: 'Download Ghostyle .json' });
   const save = page.getByRole('button', { name: uiText('transfer_save') });
   await page.getByRole('button', { name: 'Clean photo', exact: true }).setInputFiles(cleanPhoto);
   await painted.setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('invalid') });
   await expect(page.locator('#painted-message')).toHaveText(uiText('transfer_bad_photo'));
   await expect(download).toBeDisabled();
   await painted.setInputFiles(fixtures + '/figure3-painted.jpeg');
   await expect(download).toBeEnabled({ timeout: 25_000 });
   await expect(page.getByRole('group', { name: 'Colours' }).getByRole('button').first()).toBeVisible();
   await expect(save).toBeEnabled({ timeout: 25_000 });
   const archiveBeforeSave = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), archiveKey);
   expect(archiveBeforeSave.faces).toHaveLength(1);
   // The "+" in the bar does the same work as the button.
   await page.getByRole('button', { name: uiText('faces_new') }).click();
   await expect(page.locator('#transfer-save-status')).toHaveText(uiText('lab_face_saved', { id: 5 }));
   await expect(page.locator('#clean-match')).toHaveText(uiText('transfer_reference_matched', { id: 5, distance: '0.00' }));
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

   const archive = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), archiveKey);
   expect(archive).toMatchObject({ model: 'face-api-128d-v1', nextId: 6, activeId: 5 });
   expect(archive.faces[0]).toEqual(archiveBeforeSave.faces[0]);
   expect(archive.faces[1].descriptor).toHaveLength(128);
   expect(archive.faces[1].thumbnail).toMatch(/^data:image\/jpeg;base64,/);
   expect(archive.faces[1].source).toMatchObject({ tool: 'ghostyle-transfer', input: 'photo', saved: 'manual' });
   await expect(page.locator('.tool-bar__faces')).toHaveText('2 faces');
   await page.goto('/saved-faces.html');
   await expect(page.locator('[data-face="5"] img')).toBeVisible();
});
