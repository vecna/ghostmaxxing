import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { uiText } from './helpers/ui-text.js';
import { CONSENT_VERSION } from '../../lab-js/join-research/frames.js';

const ID = '2a04956a-d129-48b5-a7e0-333b40d88618';
const TOKEN = 'zbWpbX3HQMdhDBzxxPl8m6ax4aibBvjFfRepDabt7VU';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const CONSENT = Array.from({ length: 9 }, (_, index) => uiText(`join_consent_${index + 1}`));

/** A stand-in for the server. The contract is in gstmxx-backend, routes/face-sets.js. */
async function server(page, { post = 201, consentVersion = CONSENT_VERSION, text = CONSENT } = {}) {
   const state = { requests: [], status: 'pending', post, body: null };
   await page.route('**/api/face-sets**', async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace('/api/face-sets', '');
      const send = (status, json) => route.fulfill({ status, json, headers: CORS });
      if (request.method() === 'OPTIONS') return send(204, null);
      state.requests.push(`${request.method()} ${path}`);
      if (path === '/consent') return send(200, { ok: true, consentVersion, text, limits: { pendingDays: 30 } });
      if (request.method() === 'POST') {
         state.body = request.postDataBuffer().toString('latin1');
         if (state.post !== 201) return send(state.post, { ok: false, message: 'refused' });
         return send(201, { ok: true, faceSetId: ID, deleteToken: TOKEN, status: 'pending', accepted: 1, dropped: [], pendingDays: 30 });
      }
      if (request.headers()['x-delete-token'] !== TOKEN) return send(403, { ok: false, message: 'Invalid delete token.' });
      if (request.method() === 'DELETE') { state.status = 'deleted'; return send(200, { ok: true }); }
      return send(200, { ok: true, faceSetId: ID, status: state.status, frames: 1, createdAt: '2026-12-27T10:00:00.000Z' });
   });
   return state;
}

/** The fake camera has a still frontal face: the page takes one picture. */
async function takePicture(page) {
   await page.goto('/join-research.html');
   await page.getByRole('button', { name: uiText('join_open') }).click();
   await expect(page.locator('#join-poses img')).toHaveCount(1, { timeout: 45000 });
   await page.getByRole('button', { name: uiText('join_continue') }).click();
   await expect(page.locator('#join-pictures img')).toHaveCount(1);
}

const receipt = (page) => page.locator('.join-receipt');

test('a person takes a picture, gives consent, sends it and withdraws the consent', async ({ page }) => {
   const api = await server(page);
   const other = [];
   page.on('request', (request) => { if (!/^(blob|data):|localhost/.test(request.url())) other.push(request.url()); });
   await takePicture(page);

   // The camera is closed and nothing is sent before the consent.
   expect(await page.locator('#join-video').evaluate((video) => video.srcObject)).toBeNull();
   await expect(page.locator('.join-consent li')).toHaveText(CONSENT);
   await page.locator('#join-send').click();
   await expect(page.locator('#join-send-status')).toHaveText(uiText('join_error_agree'));
   expect(api.requests).toEqual(['GET /consent']);

   await page.locator('#join-agree').check();
   await page.locator('#join-send').click();
   await expect(page.locator('#join-done')).toBeVisible();
   expect(api.requests).toEqual(['GET /consent', 'POST ']);
   expect(api.body).toContain('filename="frame-00.jpg"');
   const manifest = JSON.parse(api.body.match(/name="manifest"\r\n\r\n(\{.*\})/)[1]);
   expect(manifest).toMatchObject({ consent: true, consentVersion: CONSENT_VERSION, frames: [{ file: 'frame-00.jpg', anchor: true }] });
   // A picture has no metadata: the JPEG has no Exif block.
   expect(api.body).not.toContain('Exif');

   // The browser keeps the receipt and no picture.
   const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
   expect(stored).toContain(TOKEN);
   expect(stored).not.toMatch(/image|blob:/);
   await expect(page.locator('#join img[src^="blob:"]')).toHaveCount(0);

   const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: uiText('join_save_receipt') }).click()]);
   const file = readFileSync(await download.path(), 'utf8');
   expect(file).toContain(`#receipt=${ID}.${TOKEN}`);

   await page.getByRole('button', { name: uiText('join_withdraw') }).click();
   expect(api.requests).not.toContain(`DELETE /${ID}`);
   await page.getByRole('button', { name: uiText('join_withdraw_yes'), exact: true }).click();
   await expect(receipt(page)).toHaveAttribute('data-status', 'deleted');
   expect(api.requests).toContain(`DELETE /${ID}`);
   expect(other.filter((url) => !/accounts\.google|gstatic|googleapis/.test(url))).toEqual([]);
});

test('a refusal of the server keeps the pictures on the page', async ({ page }) => {
   const api = await server(page, { post: 429 });
   await takePicture(page);
   await page.locator('#join-agree').check();
   await page.locator('#join-send').click();
   await expect(page.locator('#join-send-status')).toHaveText(uiText('join_error_limit'));
   await expect(page.locator('#join-pictures img')).toHaveCount(1);
   api.post = 201;
   await page.locator('#join-send').click();
   await expect(page.locator('#join-done')).toBeVisible();
});

test('the camera does not open when the consent text is not available or is a different version', async ({ page }) => {
   await page.addInitScript(() => {
      window.cameraCalls = 0;
      navigator.mediaDevices.getUserMedia = async () => { window.cameraCalls += 1; throw new Error('not expected'); };
   });
   await server(page, { consentVersion: 'faces-2030-01-v9' });
   await page.goto('/join-research.html');
   await page.locator('#join-open').click();
   await expect(page.locator('#join-start-status')).toHaveText(uiText('join_error_consent_new'));
   await page.unroute('**/api/face-sets**');
   await page.route('**/api/face-sets**', (route) => route.abort());
   await page.locator('#join-open').click();
   await expect(page.locator('#join-start-status')).toHaveText(uiText('join_error_consent'));
   expect(await page.evaluate(() => window.cameraCalls)).toBe(0);
});

test('a private link opens the receipt in a different browser and leaves the address bar', async ({ page }) => {
   const api = await server(page);
   await page.goto(`/join-research.html#receipt=${ID}.${TOKEN}`);
   await expect(receipt(page)).toHaveAttribute('data-status', 'pending');
   expect(new URL(page.url()).hash).toBe('');
   expect(api.requests).toEqual([`GET /${ID}`]);
   // Remove the receipt from this browser: the pictures stay on the server.
   await page.getByRole('button', { name: uiText('join_forget') }).click();
   await page.getByRole('button', { name: uiText('join_forget_yes'), exact: true }).click();
   await expect(page.locator('#join-receipts')).toBeHidden();
   expect(api.status).toBe('pending');
   expect(await page.evaluate(() => localStorage.getItem('ghostmaxxing-face-receipts-v1'))).toBe('[]');
});

test('the menu and the homepage open the research and the page to join it', async ({ page }) => {
   await page.setViewportSize({ width: 390, height: 844 });
   await page.goto('/');
   await expect(page.locator('.home-case .gm-site-cta')).toHaveAttribute('href', '/join-research.html');
   await page.locator('.gm-site-nav-toggle').click();
   await page.locator('[aria-controls="gmToolsMenu"]').click();
   const first = page.locator('#gmToolsMenu > div').first();
   await expect(first.locator('a[href="/research-false-positives.html"]')).toBeVisible();
   await first.locator('.gm-site-cta').click();
   await expect(page).toHaveURL(/\/join-research\.html$/);
   // The page fits a phone.
   expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
