import { expect, test } from '@playwright/test';
import { FACE_ARCHIVE_KEY, FACE_DESCRIPTOR_MODEL } from '../../lab-js/face-archive.js';
import { mockWorkshopDetector } from './helpers/workshop.js';
import { uiText } from './helpers/ui-text.js';

test('updates the timeline when either verdict or candidate changes', async ({ page }) => {
   await mockWorkshopDetector(page);
   await page.addInitScript(({ key, model }) => {
      const faces = [0, 7].map(id => ({
         id,
         savedAt: '2026-11-01T12:00:00Z',
         descriptor: [id === 0 ? 0 : 2, ...Array(127).fill(0)],
      }));
      localStorage.setItem(key, JSON.stringify({ model, faces, nextId: 8 }));
   }, { key: FACE_ARCHIVE_KEY, model: FACE_DESCRIPTOR_MODEL });
   await page.goto('/lab.html');

   const banner = page.locator('#readout');
   const timeline = page.locator('#gm-history');
   await expect(banner).toHaveAttribute('data-status', 'matched');
   await expect(page.locator('#gm-face')).toHaveText('#0');
   await page.evaluate(() => { window.workshopDescriptor = 2; });
   await expect(page.locator('#gm-face')).toHaveText('#7');
   await expect(timeline.getByRole('img', { name: `${uiText('lab_match_recognised')} · #0` })).toBeVisible();
   await expect(timeline.getByRole('img', { name: `${uiText('lab_match_recognised')} · #7` })).toBeVisible();

   await page.evaluate(() => { window.workshopDescriptor = 0.6; });
   await expect(banner).toHaveAttribute('data-status', 'near');
   await expect(page.locator('#gm-num')).toHaveText('0.600');
   await expect(timeline.getByRole('img', { name: `${uiText('lab_match_near')} · #0` })).toBeVisible();

   await page.evaluate(() => { window.workshopDescriptor = 1.3; });
   await expect(banner).toHaveAttribute('data-status', 'far');
   await expect(timeline.getByRole('img', { name: `${uiText('lab_match_far')} · #7` })).toBeVisible();

   await page.evaluate(() => { window.workshopDescriptor = null; });
   await expect(banner).toHaveAttribute('data-status', 'absent');
   await expect(page.locator('#gm-face')).toHaveText('—');
   await expect(timeline.locator('[data-status="absent"]')).toBeVisible();
});

test('the face check shows the detection that found the face, and why there is none', async ({ page }) => {
   await mockWorkshopDetector(page);
   await page.addInitScript(({ key, model }) => {
      localStorage.setItem(key, JSON.stringify({ model, nextId: 1, faces: [{
         id: 0, savedAt: '2026-11-01T12:00:00Z', descriptor: Array(128).fill(0),
      }] }));
      window.workshopMeshGate = new Promise((resolve, reject) => { window.openMesh = { resolve, reject }; });
   }, { key: FACE_ARCHIVE_KEY, model: FACE_DESCRIPTOR_MODEL });
   await page.goto('/lab.html');

   const banner = page.locator('#readout');
   const mark = page.locator('#lab-face-check');
   const words = page.locator('#lab-check-words');
   const misses = page.locator('#gm-history .match-miss');
   await expect(mark).toHaveAttribute('data-detection', 'standard');
   await expect(mark).toHaveAttribute('data-status', 'matched');
   await expect(mark.locator('.gm-check__result')).toHaveText('0.00');
   await expect(misses).toHaveCount(0);

   // MediaPipe is not ready: the approximate detection is not done, and the mark tells it.
   await page.evaluate(() => { window.workshopOnlyApproximate = true; window.workshopDescriptor = 0.9; });
   await expect(banner).toHaveAttribute('data-status', 'partial');
   await expect(mark).toHaveAttribute('data-detection', 'standard-none');
   await expect(mark).not.toHaveAttribute('data-status');

   await page.evaluate(() => window.openMesh.resolve());
   await expect(mark).toHaveAttribute('data-detection', 'approximate');
   await expect(mark).toHaveAttribute('data-status', 'far');
   await expect(words).toHaveText(uiText('lab_match_far'));
   await expect(page.locator('#gm-num')).toHaveText('0.900');
   await expect(misses).toHaveCount(2);
   // The stripes do not cut the segment: the face stays near the detection threshold.
   await page.evaluate(() => { window.workshopOnlyApproximate = false; });
   await expect(mark).toHaveAttribute('data-detection', 'standard');
   await expect(page.locator('#gm-history [data-status="far"]')).toHaveCount(1);

   // A person is there, and the two detections find no face. A late answer of MediaPipe does not change it.
   await page.evaluate(() => { window.workshopDescriptor = null; window.workshopMeshLate = true; });
   await expect(words).toHaveText(uiText('gx_state_lost'));
   await expect(mark).toHaveAttribute('data-detection', 'none');
   await page.waitForTimeout(900);
   await expect(page.locator('#gm-history [data-status="noface"]')).toHaveCount(0);

   // Nobody is there: a face from the approximate detection does not count.
   await page.evaluate(() => { window.workshopPerson = false; window.workshopOnlyApproximate = true; window.workshopDescriptor = 0; });
   await expect(words).toHaveText(uiText('no_face_in_frame_status'));
   await expect(banner).toHaveAttribute('data-status', 'noface');
   await expect(mark).toHaveAttribute('data-detection', 'no-subject');
});

test('saves only a face that the standard detection finds', async ({ page }) => {
   await mockWorkshopDetector(page);
   await page.addInitScript(() => { window.workshopOnlyApproximate = true; });
   await page.goto('/lab.html');
   const mark = page.locator('#lab-face-check');
   const save = page.getByRole('button', { name: 'Save', exact: true });
   const count = page.locator('.tool-bar__faces b');

   // Without a saved face, the squares have a state and the circle has none.
   await expect(mark).toHaveAttribute('data-detection', 'approximate');
   await expect(mark).not.toHaveAttribute('data-status');
   await expect(page.locator('#gm-history .match-segment, #gm-history .match-miss')).toHaveCount(0);
   await save.click();
   await expect(page.locator('#gm-toast')).toBeVisible();
   await expect(save).toBeEnabled();
   await expect(count).toHaveText('0');

   await page.evaluate(() => { window.workshopOnlyApproximate = false; });
   await expect(mark).toHaveAttribute('data-detection', 'standard');
   await expect(mark).not.toHaveAttribute('data-status');
   await save.click();
   await expect(count).toHaveText('1');
   await expect(mark).toHaveAttribute('data-status', 'matched');
});

test('saves and matches two fixture faces and shows an empty frame with the real model', async ({ page }) => {
   test.setTimeout(120000);
   await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
         const fixture = document.createElement('video');
         fixture.muted = true;
         fixture.playsInline = true;
         fixture.src = '/tests/fixtures/workshop-sequence.webm';
         await fixture.play();
         fixture.pause();
         const canvas = document.createElement('canvas');
         canvas.width = fixture.videoWidth;
         canvas.height = fixture.videoHeight;
         const context = canvas.getContext('2d');
         const draw = () => context.drawImage(fixture, 0, 0);
         window.seekWorkshopFixture = async seconds => {
            await new Promise(resolve => {
               fixture.addEventListener('seeked', resolve, { once: true });
               fixture.currentTime = seconds;
            });
            draw();
         };
         await window.seekWorkshopFixture(1);
         const stream = canvas.captureStream(10);
         const timer = setInterval(draw, 100);
         window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
         return stream;
      };
   });
   await page.goto('/lab.html');
   const save = page.getByRole('button', { name: 'Save', exact: true });
   const status = page.locator('#gm-state');
   const count = page.locator('.tool-bar__faces');
   await expect(save).toBeEnabled({ timeout: 60000 });
   await save.click();
   await expect(count).toHaveText(/^1\b/, { timeout: 30000 });
   await expect(status).toHaveText(`${uiText('lab_match_recognised')} · #0`, { timeout: 20000 });

   await page.evaluate(() => window.seekWorkshopFixture(4));
   await expect(status).toHaveText(`${uiText('lab_match_far')} · #0`, { timeout: 20000 });
   await save.click();
   await expect(count).toHaveText(/^2\b/, { timeout: 30000 });
   await expect(status).toHaveText(`${uiText('lab_match_recognised')} · #1`, { timeout: 20000 });

   await page.evaluate(() => window.seekWorkshopFixture(7));
   await expect(page.locator('#readout')).toHaveAttribute('data-status', 'noface', { timeout: 60000 });
   await page.goto('/saved-faces.html');
   await expect(page.locator('[data-face="0"] img')).toBeVisible();
   await expect(page.locator('[data-face="1"] img')).toBeVisible();
});
