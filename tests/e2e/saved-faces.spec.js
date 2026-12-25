/**
 * @module saved-faces.spec
 * @description One face goes from tool to tool, and Saved Faces shows, selects and deletes it.
 */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { FACE_ARCHIVE_KEY, FACE_DESCRIPTOR_MODEL } from '../../lab-js/face-archive.js';
import { mockModels } from './helpers/reading-models.js';
import { storageText, uiText } from './helpers/ui-text.js';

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

/** The "+" in the bar. */
const newFace = page => page.locator('.tool-bar__new-face');
/** The question over the camera, and one of its answers. */
const question = page => page.locator('.face-question');
const answer = (page, key, values) => question(page).getByRole('button', { name: uiText(key, values), exact: true });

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
      await expect(link).toHaveText(/^0\b/);
      await expect(link).toHaveAttribute('target', 'ghostmaxxing-saved-faces');
      await expect(page.locator('#gx-invite-storage')).toHaveText(storageText(24));
      await startShowroom(page);
      await expect(link).toHaveText(/#0\D+1$/);
      await expect.poll(async () => (await state(page)).face).toBe(0);
      const [face] = (await archive(page)).faces;
      expect(face.source).toMatchObject({ tool: 'ghostyle-showroom', input: 'camera', saved: 'automatic', frames: 5 });
      expect(face.thumbnail).toMatch(/^data:image\/jpeg;base64,/);
      expect(face.expiresAt - Date.now()).toBeGreaterThan(23.9 * HOUR);

      // The next start takes no new reading. The start images are there for the search.
      await page.reload();
      await expect(page.locator('#gx-invite-title')).toHaveText(uiText('gx_invite_saved', { id: 0 }));
      await page.evaluate(() => { window.gxRaw = 0.7; });
      await startShowroom(page);
      await expect.poll(async () => (await state(page)).startImages, { timeout: 10000 }).toBe(5);
      expect(await state(page)).toMatchObject({ face: 0, hasBaseline: true });
      expect((await archive(page)).faces).toHaveLength(1);
      await expect(page.locator('#gx-notice')).not.toHaveText(uiText('lab_mesh_error'));
      await page.locator('#gx-open-mine').click();
      await expect(page.locator('#gx-mine-start')).toBeEnabled();
      await page.keyboard.press('Escape');
      await expect.poll(async () => (await state(page)).ranking.length, { timeout: 10000 }).toBeGreaterThan(0);

      // Ghostyle Editor: the reading starts at once, with the same face.
      await page.goto('/ghostyle-player.html');
      await page.locator('#player-measure').click();
      await expect.poll(async () => (await state(page)).reading, { timeout: 20000 }).toBe('on');
      expect((await state(page)).face).toBe(0);
      // The "+" takes a new face and puts it in use.
      await newFace(page).click();
      await expect(link).toHaveText(/#1\D+2$/, { timeout: 20000 });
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
      await page.locator('#gx-open-mine').click({ force: true });
      await expect(page.locator('#gx-notice')).toHaveText(uiText('gx_mine_face_no_images', { id: 1 }));

      const opened = context.waitForEvent('page');
      await page.locator('.tool-bar__faces').click();
      const faces = await opened;
      await faces.locator('[data-face="2"]').click();
      await expect(faces.locator('#faces-state')).toHaveText(uiText('faces_state_used', { id: 2 }));
      await expect.poll(async () => (await state(page)).face).toBe(2);
      expect((await state(page)).phase).toBe('deck');

      // Without a face the camera stops. The Showroom does not take a new face until the person starts it.
      await faces.getByRole('button', { name: uiText('faces_new') }).click();
      await expect.poll(async () => (await state(page)).phase).toBe('invite');
      expect(await page.locator('#video').evaluate(video => video.srcObject)).toBeNull();
      await expect(page.locator('#gx-invite-title')).toHaveText(uiText('gx_invite_title'));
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

   test('the "+" of the Showroom takes a new face, and the person can go back', async ({ page }) => {
      await page.goto('/saved-faces.html');
      await putFaces(page, [{ id: 1 }], { activeId: 1 });
      await page.goto('/ghostyle-showroom.html');
      // Before the start: the camera starts with a new face.
      await newFace(page).click();
      await expect.poll(async () => (await state(page)).phase, { timeout: 20000 }).toBe('baseline');
      await expect(newFace(page)).toBeDisabled();
      const keep = page.getByRole('button', { name: uiText('faces_new_cancel', { id: 1 }) });
      await keep.click();
      await expect.poll(async () => (await state(page)).phase).toBe('deck');
      expect(await state(page)).toMatchObject({ face: 1, hasBaseline: true });

      // With the camera on. The Ghostyle on the camera stays.
      const before = (await state(page)).ghostyle;
      await page.locator('#gx-next').click();
      await expect.poll(async () => (await state(page)).ghostyle).not.toBe(before);
      const { ghostyle } = await state(page);
      await newFace(page).click();
      await expect(keep).toBeVisible();
      await expect.poll(async () => (await state(page)).face, { timeout: 15000 }).toBe(9);
      expect(await state(page)).toMatchObject({ phase: 'deck', ghostyle, startImages: 5 });
      expect(await archive(page)).toMatchObject({ activeId: 9, faces: [{ id: 1 }, { id: 9 }] });
   });

   test('the Showroom and the Editor ask when a different person is in front of the camera', async ({ page }) => {
      test.setTimeout(90000);
      await page.goto('/saved-faces.html');
      await putFaces(page, [{ id: 1 }], { activeId: 1 });
      await page.addInitScript(() => { window.gxRaw = 0.9; window.gxComposite = 0.9; });

      await startShowroom(page);
      const reading = page.locator('#gx-reading');
      await expect(question(page)).toBeVisible();
      await expect(reading).toHaveAttribute('data-status', 'person');
      expect(await state(page)).toMatchObject({ distance: null, directions: [], ranking: [] });
      await answer(page, 'faces_question_me').click();
      await expect(question(page)).toBeHidden();
      await expect(reading).toHaveAttribute('data-status', 'far');

      await page.goto('/ghostyle-player.html');
      await page.locator('#player-measure').click();
      await expect(question(page)).toBeVisible({ timeout: 20000 });
      await expect(reading).toHaveAttribute('data-status', 'person');
      // The right person comes back: the question closes.
      await page.evaluate(() => { window.gxRaw = 0.1; });
      await expect(question(page)).toBeHidden();
      await expect(reading).toHaveAttribute('data-status', 'far');
      // Nobody, then a different person.
      await page.evaluate(() => { window.gxRaw = null; });
      await page.waitForTimeout(2200);
      await page.evaluate(() => { window.gxRaw = 0.9; });
      await answer(page, 'faces_new').click();
      await expect.poll(async () => (await state(page)).face, { timeout: 15000 }).toBe(9);
      await expect(question(page)).toBeHidden();
   });

   test('the Inspector asks about the person at the start, and about the face during a makeup step', async ({ page, context }) => {
      test.setTimeout(90000);
      await page.goto('/saved-faces.html');
      await putFaces(page, [{ id: 1 }, { id: 2 }], { activeId: 2 });
      await page.addInitScript(() => { window.gxRaw = 0.9; });
      await page.goto('/realtime.html');
      const quality = page.locator('#distance-quality');
      const inspector = () => page.evaluate(() => window.gstmxxRealtime?.getState());
      await expect(quality).toHaveAttribute('data-quality', 'no-baseline');
      await expect(question(page)).toBeVisible({ timeout: 20000 });
      await expect(quality).toHaveAttribute('data-quality', 'person');
      expect((await inspector()).sampleCount).toBe(0);
      await answer(page, 'faces_question_me').click();
      await expect(quality).toHaveAttribute('data-quality', 'valid');

      // Another tool takes a face during a step. The step is not lost.
      const faces = await context.newPage();
      await faces.goto('/saved-faces.html');
      const use = async id => {
         await faces.locator(`.faces-card[data-face="${id}"]`).click();
         await expect(faces.locator('#faces-state')).toHaveText(uiText('faces_state_used', { id }));
      };
      await page.locator('#btn-start-change').click();
      await expect(newFace(page)).toBeDisabled();
      await use(1);
      await answer(page, 'faces_question_continue').click();
      await expect.poll(async () => (await archive(page)).activeId).toBe(2);
      expect((await inspector()).sessionPhase).toBe('applying');
      await use(1);
      await answer(page, 'faces_question_use', { id: 1 }).click();
      await expect.poll(async () => (await inspector()).sessionPhase).toBe('ready');
      expect((await archive(page)).activeId).toBe(1);

      // The "+" keeps the other faces, and the session until the new face is there.
      await expect(newFace(page)).toBeEnabled();
      await newFace(page).click();
      expect((await inspector()).appState).toBe('CAPTURING');
      await page.locator('#btn-keep-face').click();
      await expect.poll(async () => (await inspector()).appState).toBe('TRACKING');
      await newFace(page).click();
      await expect.poll(async () => (await archive(page)).activeId, { timeout: 15000 }).toBe(9);
      expect((await archive(page)).faces).toHaveLength(3);
   });

   test('the "+" of the Lab saves a face', async ({ page }) => {
      await page.goto('/lab.html');
      await expect(newFace(page)).toBeEnabled({ timeout: 20000 });
      await newFace(page).click();
      await expect(page.locator('.tool-bar__faces')).toHaveText(/^1\b/);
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
      await expect(page.locator('#capture-storage')).toHaveText(storageText(24));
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
   await expect(waiting).toContainText(uiText('faces_deleting', { id: 4 }));
   const width = () => waiting.locator('.faces-card__bar').evaluate(bar => bar.getBoundingClientRect().width);
   const before = await width();
   await page.waitForTimeout(200);
   expect(await width()).toBeLessThan(before);
   await three.click();
   await expect(waiting).toHaveCount(0);
   await expect(page.locator('#faces-state')).toHaveText(uiText('faces_not_deleted', { id: 4 }));
   await page.waitForTimeout(1300);
   await expect(four).toHaveAttribute('aria-pressed', 'true');

   await four.dblclick();
   await expect(four).toHaveCount(0, { timeout: 3000 });
   await expect(page.locator('#faces-state')).toHaveText(uiText('faces_deleted', { id: 4 }));
   await expect(page.getByRole('button', { name: uiText('faces_new') })).toHaveAttribute('aria-pressed', 'true');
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

test('without a face, the page says how to take one and has nothing to delete', async ({ page }) => {
   await page.goto('/saved-faces.html');
   await expect(page.locator('#faces-hint')).toHaveText(uiText('faces_hint_empty'));
   await expect(page.locator('#faces-delete-all')).toBeHidden();
   await putFaces(page, [{ id: 1 }]);
   await page.reload();
   await expect(page.locator('#faces-hint')).toHaveText(uiText('faces_hint'));
   await expect(page.locator('#faces-delete-all')).toBeVisible();
});

test('names, keeps and downloads a face, and changes the time limit', async ({ page }) => {
   await page.goto('/saved-faces.html');
   const source = { tool: 'ghostyle-showroom', version: '1.5.0', input: 'camera', saved: 'automatic', frames: 5, spread: 0.0612 };
   await putFaces(page, [{ id: 1 }, { id: 3, source }], { activeId: 3 });
   await page.reload();
   const three = page.locator('[data-face="3"]');
   await expect(three).toContainText('Ghostyle Showroom');
   await expect(three).toContainText(uiText('faces_left', { time: uiText('faces_hours', { hours: 6 }) }));
   await expect(page.locator('#faces-facts')).toContainText(uiText('faces_source_automatic'));
   await expect(page.locator('#faces-facts')).toContainText(uiText('faces_source_frames', { frames: 5, spread: '0.061' }));

   await page.getByRole('textbox', { name: uiText('faces_name') }).fill('window light');
   await page.keyboard.press('Enter');
   await expect(three).toContainText('#3 window light');

   const saved = page.waitForEvent('download');
   await page.getByRole('button', { name: uiText('faces_download') }).click();
   const download = await saved;
   expect(download.suggestedFilename()).toBe('ghostmaxxing-face-3.json');
   const file = JSON.parse(readFileSync(await download.path(), 'utf8'));
   expect(file).toMatchObject({ format: 'ghostmaxxing-face/1', id: 3, name: 'window light', source, model: FACE_DESCRIPTOR_MODEL });
   expect(file.descriptor).toHaveLength(128);

   await page.getByRole('checkbox', { name: uiText('faces_keep') }).check();
   await expect(three).toContainText(uiText('faces_kept'));
   await page.getByRole('combobox', { name: uiText('faces_limit') }).selectOption('8');
   await expect(page.locator('#faces-storage')).toHaveText(storageText(8));
   await expect(page.locator('[data-face="1"]')).toContainText(uiText('faces_left', { time: uiText('faces_hours', { hours: 8 }) }));
   await expect(three).toContainText(uiText('faces_kept'));
   await page.getByRole('combobox', { name: uiText('faces_limit') }).selectOption({ label: uiText('faces_limit_never') });
   await expect(page.locator('#faces-storage')).toHaveText(uiText('faces_storage_kept'));

   // All the data, with a second click to confirm.
   const all = page.getByRole('button', { name: uiText('faces_delete_all') });
   await all.click();
   expect((await archive(page)).faces).toHaveLength(2);
   await page.getByRole('button', { name: uiText('faces_confirm') }).click();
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
   await expect(page.locator('.tool-bar__faces')).toHaveText(/^1\b/);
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
