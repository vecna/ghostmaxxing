/**
 * @module ghostyle-projector.spec
 * @description The Ghostyle Projector prototype with the fake camera of the
 * default project. The simulation takes the place of the projector: it adds
 * the projected light to the camera image.
 */
import { expect, test } from '@playwright/test';

/** Counts the pixels of a canvas that are not black: the light of the projector. */
const litPixels = canvas => canvas.evaluate(element => {
   const { data } = element.getContext('2d').getImageData(0, 0, element.width, element.height);
   let count = 0;
   for (let i = 0; i < data.length; i += 4) {
      if (data[i] + data[i + 1] + data[i + 2] > 60) count += 1;
   }
   return count;
});

test('calibrates the simulated projector, projects the mesh points and holds with Space', async ({ page }) => {
   await page.goto('/ghostyle-projector.html');
   const status = page.locator('#projector-status');
   const result = page.locator('#projector-calibration-result');
   const calibrate = page.getByRole('button', { name: 'Calibrate', exact: true });
   const hold = page.getByRole('button', { name: 'Hold (Space)' });
   const view = page.getByRole('img', { name: 'What the webcam sees' });
   await expect(status).toHaveText('Start the camera.');
   await expect(calibrate).toBeDisabled();

   await page.getByRole('button', { name: 'Start camera' }).click();
   await expect(status).toHaveText('Open the projector window, or select the simulation.', { timeout: 30_000 });
   await expect(view).toBeVisible();
   await page.getByLabel('Simulate the projector').check();
   await expect(status).toHaveText('Calibrate the projector.');
   const projected = page.getByRole('img', { name: 'What the simulated projector shows' });
   await expect(projected).toBeVisible();
   await expect.poll(() => litPixels(projected)).toBe(0);

   await page.getByLabel('Wait for each dot (ms)').fill('20');
   await calibrate.click();
   // The test video moves, thus the webcam does not confirm each dot.
   await expect(result).toHaveText(/^Calibration ready: \d+ of 16 dots, mean error \d+\.\d px\.$/, { timeout: 30_000 });
   const [, found, error] = (await result.textContent()).match(/: (\d+) of 16 dots, mean error (\d+\.\d) px/);
   expect(Number(found)).toBeGreaterThanOrEqual(6);
   expect(Number(error)).toBeLessThan(2);
   await expect(status).toHaveText('The picture follows the face.');
   // The projector shows the points of the mesh, and no other light.
   await expect.poll(() => litPixels(projected)).toBeGreaterThan(1500);
   expect(await litPixels(projected)).toBeLessThan(1280 * 720 * 0.05);

   // Space holds the picture, also when a button has the focus. It does not press the button.
   await calibrate.focus();
   await page.keyboard.press('Space');
   await expect(status).toHaveText('The picture is held. Press Space to follow the face.');
   await expect(hold).toHaveAttribute('aria-pressed', 'true');
   await expect(result).toHaveText(/^Calibration ready/);
   await page.keyboard.press('Space');
   await expect(status).toHaveText('The picture follows the face.');
   await expect(hold).toHaveAttribute('aria-pressed', 'false');

   // Without a layer, the projector sends no light.
   await page.getByLabel('Mesh points').uncheck();
   await expect.poll(() => litPixels(projected)).toBe(0);
   await page.getByLabel('Face contours').check();
   await expect.poll(() => litPixels(projected)).toBeGreaterThan(1500);
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);
});

test('opens a black projector window and reports a calibration that finds no dot', async ({ page }) => {
   await page.goto('/ghostyle-projector.html');
   await page.getByRole('button', { name: 'Start camera' }).click();
   await expect(page.locator('#projector-status')).toHaveText('Open the projector window, or select the simulation.', { timeout: 30_000 });
   const opened = page.waitForEvent('popup');
   await page.getByRole('button', { name: 'Open projector window' }).click();
   const popup = await opened;
   await expect(popup).toHaveTitle('Ghostyle Projector');
   await expect(popup.locator('p')).toHaveText('Move this window to the projector. Press F for full screen.');
   const canvas = popup.locator('canvas');
   await expect(canvas).toBeVisible();
   expect(await popup.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');

   // The fake camera does not see the window, thus the webcam finds no dot.
   await page.getByLabel('Wait for each dot (ms)').fill('0');
   await page.getByRole('button', { name: 'Calibrate', exact: true }).click();
   const result = page.locator('#projector-calibration-result');
   await expect(result).toHaveText('Calibration failed: the webcam found 0 of 16 dots. Make the room darker, or increase the wait for each dot.', { timeout: 30_000 });
   await expect(result).toHaveAttribute('data-error', '');
   await expect(page.locator('#projector-status')).toHaveText('Calibrate the projector.');

   // Space in the projector window holds the picture too.
   await popup.keyboard.press('Space');
   await expect(page.getByRole('button', { name: 'Hold (Space)' })).toHaveAttribute('aria-pressed', 'true');
   await popup.close();
   await expect(page.locator('#projector-status')).toHaveText('Open the projector window, or select the simulation.');
});
