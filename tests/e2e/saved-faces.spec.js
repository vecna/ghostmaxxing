/**
 * @module saved-faces.spec
 * @description One face goes from tool to tool, and Saved Faces shows, selects and deletes it.
 */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { FACE_ARCHIVE_KEY, FACE_DESCRIPTOR_MODEL } from '../../lab-js/face-archive.js';
import { mockModels } from './helpers/reading-models.js';

const HOUR = 3600000;
const state = page => page.evaluate(() => window.gstmxxTool.getState());
const archive = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), FACE_ARCHIVE_KEY);

/** Puts faces in the browser. The first value of each descriptor is different. */
async function putFaces(page, faces, record = {}) {
   await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
      key: FACE_ARCHIVE_KEY,
      value: {
         model: FACE_DESCRIPTOR_MODEL, nextId: 9, activeId: null, hours: 24, ...record,
         faces: faces.map(face => ({
            descriptor: [face.id / 10, ...Array(127).fill(0)], savedAt: '2026-12-24T10:00:00Z',
            kept: false, expiresAt: Date.now() + 5.5 * HOUR, ...face,
         })),
      },
   });
}

/** Starts the Showroom and waits for the Ghostyles. */
async function startShowroom(page) {
   await page.goto('/ghostyle-showroom.html');
   await page.locator('#gx-start').click();
   await expect.poll(async () => (await state(page)).phase, { timeout: 20000 }).toBe('deck');
}

test.describe('with the models of the tests', () => {
   test.beforeEach(async ({ page, context }) => {
      await context.addInitScript(() => localStorage.setItem('ghostmaxxing-swipe-coach-seen', 'true'));
      await mockModels(page);
   });

   test('the Showroom saves the face at the start, and the next start and the other tools use it', async ({ page }) => {
      test.setTimeout(90000);
      await page.goto('/ghostyle-showroom.html');
      const link = page.locator('.tool-bar__faces');
      await expect(link).toHaveText('0 faces');
      await expect(link).toHaveAttribute('target', 'ghostmaxxing-saved-faces');
      await expect(page.locator('#gx-invite-storage')).toHaveText('Data only saved locally, deleted automatically in 24 hours.');
      await startShowroom(page);
      await expect(link).toHaveText('Face #0 of 1');
      await expect.poll(async () => (await state(page)).face).toBe(0);
      const [face] = (await archive(page)).faces;
      expect(face.source).toMatchObject({ tool: 'ghostyle-showroom', input: 'camera', saved: 'automatic', frames: 5 });
      expect(face.thumbnail).toMatch(/^data:image\/jpeg;base64,/);
      expect(face.expiresAt - Date.now()).toBeGreaterThan(23.9 * HOUR);

      // The next start takes no new reading. The start images are there for the search.
      await page.reload();
      await expect(page.locator('#gx-invite-title')).toHaveText('The Showroom compares you with saved face #0. To take a new face, select the number at the top.');
      await page.evaluate(() => { window.gxRaw = 0.7; });
      await startShowroom(page);
      await expect.poll(async () => (await state(page)).startImages, { timeout: 10000 }).toBe(5);
      expect(await state(page)).toMatchObject({ face: 0, hasBaseline: true });
      expect((await archive(page)).faces).toHaveLength(1);
      await expect(page.locator('#gx-notice')).not.toContainText('3D');
      await page.locator('#gx-open-mine').click();
      await expect(page.locator('#gx-mine-start')).toBeEnabled();
      await page.keyboard.press('Escape');
      await expect.poll(async () => (await state(page)).ranking.length, { timeout: 10000 }).toBeGreaterThan(0);

      // Ghostyle Editor: the reading starts at once, with the same face.
      await page.goto('/ghostyle-player.html');
      await page.locator('#player-measure').click();
      await expect(page.locator('#player-measure')).toHaveText('New baseline', { timeout: 20000 });
      expect(await state(page)).toMatchObject({ reading: 'on', face: 0 });
      // "New baseline" takes a new face and puts it in use.
      await page.locator('#player-measure').click();
      await expect(link).toHaveText('Face #1 of 2', { timeout: 20000 });
      expect((await archive(page)).faces[1].source).toMatchObject({ tool: 'ghostyle-editor', saved: 'automatic' });

      // Makeup Inspector: no capture of a baseline is necessary.
      await page.goto('/realtime.html');
      await expect.poll(() => page.evaluate(() => window.gstmxxRealtime?.getState().appState), { timeout: 20000 }).toBe('TRACKING');
      await expect(page.locator('#btn-show-guide')).toBeDisabled();
      expect((await archive(page)).faces).toHaveLength(2);
   });

   test('an open Showroom follows Saved Faces: another face, then no face', async ({ page, context }) => {
      test.setTimeout(90000);
      await page.goto('/saved-faces.html');
      await putFaces(page, [{ id: 1 }, { id: 2 }], { activeId: 1 });
      await startShowroom(page);
      expect((await state(page)).face).toBe(1);
      // These faces have no start images.
      await page.locator('#gx-open-mine').click();
      await expect(page.locator('#gx-mine-unavailable')).toHaveText('The search needs start images, and face #1 has none. Select the face number at the top, then New face, and start again without makeup.');

      const opened = context.waitForEvent('page');
      await page.locator('.tool-bar__faces').click();
      const faces = await opened;
      await faces.locator('[data-face="2"]').click();
      await expect(faces.locator('#faces-state')).toHaveText('Face #2 in use');
      await expect.poll(async () => (await state(page)).face).toBe(2);
      expect((await state(page)).phase).toBe('deck');

      // Without a face the camera stops. The Showroom does not take a new face until the person starts it.
      await faces.getByRole('button', { name: /^New face/ }).click();
      await expect.poll(async () => (await state(page)).phase).toBe('invite');
      expect(await page.locator('#video').evaluate(video => video.srcObject)).toBeNull();
      await expect(page.locator('#gx-invite-title')).toHaveText('Start without makeup. Look at the point and keep your face centred.');
      await expect(page.locator('#gx-next')).toBeDisabled();
      expect((await archive(page)).faces).toHaveLength(2);
      await faces.close();
      await page.locator('#gx-start').click();
      await expect.poll(async () => (await state(page)).face, { timeout: 20000 }).toBe(9);
   });

   test('a face that the person selects during the clean reading replaces it', async ({ page, context }) => {
      await page.goto('/saved-faces.html');
      await putFaces(page, [{ id: 1 }]);
      await page.goto('/ghostyle-showroom.html');
      await page.locator('#gx-start').click();
      await expect.poll(async () => (await state(page)).phase, { timeout: 20000 }).toBe('baseline');
      const faces = await context.newPage();
      await faces.goto('/saved-faces.html');
      await faces.locator('.faces-card[data-face="1"]').click();
      await expect.poll(async () => (await state(page)).phase, { timeout: 10000 }).toBe('deck');
      await page.waitForTimeout(2500);
      expect((await state(page)).face).toBe(1);
      expect((await archive(page)).faces).toHaveLength(1);
   });

   test('the Inspector follows a face that another window deletes', async ({ page, context }) => {
      await page.goto('/saved-faces.html');
      await putFaces(page, [{ id: 1 }, { id: 2 }], { activeId: 2 });
      await page.goto('/realtime.html');
      const phase = () => page.evaluate(() => window.gstmxxRealtime?.getState().appState);
      await expect.poll(phase, { timeout: 20000 }).toBe('TRACKING');
      const faces = await context.newPage();
      await faces.goto('/saved-faces.html');
      await faces.locator('#faces-delete').click();
      await expect(faces.locator('[data-face="2"]')).toHaveCount(0);
      await expect.poll(phase).toBe('NO BASELINE');
      await expect(page.locator('#capture-storage')).toHaveText('Data only saved locally, deleted automatically in 24 hours.');
   });
});

test('a double click on the face in use deletes it after one second, and a click cancels', async ({ page }) => {
   await page.goto('/saved-faces.html');
   await putFaces(page, [{ id: 3 }, { id: 4 }], { activeId: 3 });
   await page.reload();
   const three = page.locator('[data-face="3"]');
   const four = page.locator('[data-face="4"]');
   await expect(three).toHaveAttribute('aria-pressed', 'true');

   // On another face, a double click only puts it in use.
   await four.dblclick();
   await expect(four).toHaveAttribute('aria-pressed', 'true');
   await page.waitForTimeout(1300);
   await expect(four).toHaveCount(1);

   // The bar gets shorter while the face waits. A click in that second cancels, and does nothing else.
   await four.dblclick();
   const waiting = four.locator('.faces-card__deleting');
   await expect(waiting).toContainText('Deleting #4');
   const width = () => waiting.locator('.faces-card__bar').evaluate(bar => bar.getBoundingClientRect().width);
   const before = await width();
   await page.waitForTimeout(200);
   expect(await width()).toBeLessThan(before);
   await three.click();
   await expect(waiting).toHaveCount(0);
   await expect(page.locator('#faces-state')).toHaveText('Face #4 is not deleted.');
   await page.waitForTimeout(1300);
   await expect(four).toHaveAttribute('aria-pressed', 'true');

   await four.dblclick();
   await expect(four).toHaveCount(0, { timeout: 3000 });
   await expect(page.locator('#faces-state')).toHaveText('Face #4 is deleted.');
   await expect(page.getByRole('button', { name: /^New face/ })).toHaveAttribute('aria-pressed', 'true');
   expect(await archive(page)).toMatchObject({ activeId: null, faces: [{ id: 3 }] });

   // The same with the keyboard.
   await three.focus();
   await page.keyboard.press('Enter');
   await expect(three).toHaveAttribute('aria-pressed', 'true');
   await expect(three).toBeFocused();
   await page.keyboard.press('Delete');
   await expect(three.locator('.faces-card__deleting')).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(three.locator('.faces-card__deleting')).toHaveCount(0);
   await page.keyboard.press('Delete');
   await expect(three).toHaveCount(0, { timeout: 3000 });
});

test('names, keeps and downloads a face, and changes the time limit', async ({ page }) => {
   await page.goto('/saved-faces.html');
   const source = { tool: 'ghostyle-showroom', version: '1.5.0', input: 'camera', saved: 'automatic', frames: 5, spread: 0.0612 };
   await putFaces(page, [{ id: 1 }, { id: 3, source }], { activeId: 3 });
   await page.reload();
   const three = page.locator('[data-face="3"]');
   await expect(three).toContainText('Ghostyle Showroom');
   await expect(three).toContainText('6 hours left');
   await expect(page.locator('#faces-facts')).toContainText('Automatic, at the start of the tool');
   await expect(page.locator('#faces-facts')).toContainText('5 images, spread 0.061');

   await page.getByRole('textbox', { name: 'Name' }).fill('window light');
   await page.keyboard.press('Enter');
   await expect(three).toContainText('#3 window light');

   const saved = page.waitForEvent('download');
   await page.getByRole('button', { name: 'Download .json' }).click();
   const download = await saved;
   expect(download.suggestedFilename()).toBe('ghostmaxxing-face-3.json');
   const file = JSON.parse(readFileSync(await download.path(), 'utf8'));
   expect(file).toMatchObject({ format: 'ghostmaxxing-face/1', id: 3, name: 'window light', source, model: FACE_DESCRIPTOR_MODEL });
   expect(file.descriptor).toHaveLength(128);

   await page.getByRole('checkbox', { name: 'Keep this face until I delete it' }).check();
   await expect(three).toContainText('Kept');
   await page.getByRole('combobox', { name: 'Delete automatically after' }).selectOption('8');
   await expect(page.locator('#faces-storage')).toHaveText('Data only saved locally, deleted automatically in 8 hours.');
   await expect(page.locator('[data-face="1"]')).toContainText('8 hours left');
   await expect(three).toContainText('Kept');
   await page.getByRole('combobox', { name: 'Delete automatically after' }).selectOption({ label: 'Do not delete' });
   await expect(page.locator('#faces-storage')).toHaveText('Data only saved locally, until you delete it.');

   // All the data, with a second click to confirm.
   const all = page.getByRole('button', { name: 'Delete all data' });
   await all.click();
   expect((await archive(page)).faces).toHaveLength(2);
   await page.getByRole('button', { name: 'Select again to delete' }).click();
   await expect(page.locator('.faces-card')).toHaveCount(1);
   expect((await archive(page)).faces).toEqual([]);
});

test('a tool deletes the face, its images and the captures that are past their time', async ({ page }) => {
   await page.goto('/saved-faces.html');
   await putFaces(page, [{ id: 1, expiresAt: Date.now() - 1000 }, { id: 2, kept: undefined, expiresAt: undefined }], { activeId: 1 });
   await page.evaluate(async now => {
      const { saveFaceImages } = await import('/lab-js/face-images.js');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 4;
      canvas.getContext('2d');
      await saveFaceImages(1, [canvas]);
      await saveFaceImages(2, [canvas]);
      const { openDb, run } = await import('/lab-js/local-db.js');
      const db = await openDb('gstmxx-realtime', 'captures', ['t']);
      for (const [id, expiresAt] of [['old', now - 1], ['new', now + 1e6], ['before', undefined]]) {
         await run(db, 'captures', 'readwrite', store => store.put({ id, t: 1, expiresAt }));
      }
      db.close();
   }, Date.now());

   await page.goto('/lab.html');
   await expect(page.locator('.tool-bar__faces')).toHaveText('1 face');
   await expect.poll(async () => (await archive(page)).faces.map(face => face.id)).toEqual([2]);
   const left = () => page.evaluate(async () => {
      const { countFaceImages } = await import('/lab-js/face-images.js');
      const { countCaptures } = await import('/lab-js/realtime/realtime-gallery.js');
      return { images: [...(await countFaceImages()).keys()], captures: await countCaptures() };
   });
   await expect.poll(left).toEqual({ images: [2], captures: 2 });
});

test('fits a phone, where a double tap deletes', async ({ browser }) => {
   const context = await browser.newContext({ hasTouch: true, viewport: { width: 320, height: 700 } });
   const page = await context.newPage();
   await page.goto('/saved-faces.html');
   await putFaces(page, [1, 2, 3, 4].map(id => ({ id, name: 'a name of a face '.repeat(2).trim() })), { activeId: 3 });
   await page.reload();
   await expect(page.locator('.faces-card')).toHaveCount(5);
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
   expect((await page.locator('.tool-bar').boundingBox()).height).toBe(42);
   // The controls of the face in use come before the list.
   const [details, list] = await Promise.all(['#faces-details', '.faces-list'].map(id => page.locator(id).boundingBox()));
   expect(details.y).toBeLessThan(list.y);

   const three = page.locator('.faces-card[data-face="3"]');
   await three.tap();
   await three.tap();
   await expect(three.locator('.faces-card__deleting')).toBeVisible();
   await expect(three).toHaveCount(0, { timeout: 3000 });
   await context.close();
});
