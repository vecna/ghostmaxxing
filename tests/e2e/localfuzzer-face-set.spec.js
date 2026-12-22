import { expect, test } from '@playwright/test';

// The second invitation of the Ghostyle Fuzzer page: pictures of the face for
// the research on false positives. The local server is mocked: this test is
// about what the page shows and sends, and in which order.

const jobId = 'fixture-job';
const faceSetId = 'c0ffee00-fd65-4d11-bb18-34b49d4cccb4';
const pagePath = '/scripts-dev/localfuzzer/public/';
const pixel = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const frames = [
   { file: 'frame-00.jpg', yaw: 0.1, pitch: -0.5, roll: 0, anchor: true, side: 512, bytes: 20000, url: `/jobs/${jobId}/files/face-set/frame-00.jpg` },
   { file: 'frame-01.jpg', yaw: -24, pitch: 3, roll: 1, anchor: false, side: 512, bytes: 20000, url: `/jobs/${jobId}/files/face-set/frame-01.jpg` },
   { file: 'frame-02.jpg', yaw: 22, pitch: -9, roll: 1, anchor: false, side: 512, bytes: 20000, url: `/jobs/${jobId}/files/face-set/frame-02.jpg` },
];
const consent = {
   consentVersion: 'faces-2026-12-v1', supported: true, researchUrl: 'http://localhost:8080/research-false-positives.html',
   text: ['I send up to 9 pictures of my face to the Ghostmaxxing research on false positives.', 'This is the only use of my pictures.'],
   limits: { maxFrames: 9, pendingDays: 30 },
};
const job = {
   id: jobId, label: 'Fixture run', status: 'done', preset: 'quick', video: { original: 'local.mp4' },
   steps: [], commands: [], summary: {
      generatedAt: '2026-12-01T09:00:00.000Z', threshold: 0.6, recipes: [], materialised: [],
      atlas: { imprints: 12, yaw: [-30, 30], pitch: [-10, 10], pxPerCm: 1, sharpnessMedian: 2, cleanScoreMean: 0.9, noiseFloor: { median: 0.1, p90: 0.2 } },
   },
};
const info = {
   tool: 'fixture', warnings: [], presets: { quick: { label: 'Quick', plan: { atlas: {}, cells: [] } } },
   feedback: { endpoint: 'http://localhost:8080/api/fuzzer-results', consentVersion: '2026-11-v2' },
   faceSets: { endpoint: 'http://localhost:8080/api/face-sets', consentVersion: 'faces-2026-12-v1', maxFrames: 9 },
};

async function mockServer(page, calls) {
   let state = { available: true, reason: null, frames: null, receipt: null, maxFrames: 9 };
   const receipt = (extra) => ({ faceSetId, endpoint: info.faceSets.endpoint, sentAt: '2026-12-01T10:00:00.000Z', sent: 2, accepted: 2, dropped: [], linkedResultId: null, pendingDays: 30, status: 'pending', checkedAt: null, canDelete: true, ...extra });
   await page.route('**/api/info', (route) => route.fulfill({ json: info }));
   await page.route('**/api/jobs', (route) => route.fulfill({ json: { jobs: [job] } }));
   await page.route(`**/api/jobs/${jobId}`, (route) => route.fulfill({ json: job }));
   await page.route(`**/api/jobs/${jobId}/log?*`, (route) => route.fulfill({ json: {} }));
   await page.route(`**/jobs/${jobId}/files/face-set/*.jpg`, (route) => route.fulfill({ contentType: 'image/jpeg', body: pixel }));
   await page.route(`**/api/jobs/${jobId}/face-set`, (route) => {
      if (route.request().method() === 'DELETE') { calls.push('delete'); state = { ...state, receipt: receipt({ status: 'deleted', canDelete: false }) }; }
      return route.fulfill({ json: state });
   });
   await page.route(`**/api/jobs/${jobId}/face-set/prepare`, (route) => { calls.push('prepare'); state = { ...state, frames }; return route.fulfill({ json: state }); });
   await page.route(`**/api/jobs/${jobId}/face-set/consent`, (route) => { calls.push('consent'); return route.fulfill({ json: consent }); });
   await page.route(`**/api/jobs/${jobId}/face-set/send`, (route) => {
      calls.push(route.request().postDataJSON());
      state = { ...state, receipt: receipt() };
      return route.fulfill({ status: 201, json: state });
   });
   await page.route(`**/api/jobs/${jobId}/face-set/check`, (route) => { calls.push('check'); state = { ...state, receipt: receipt({ status: 'approved', checkedAt: '2026-12-02T10:00:00.000Z' }) }; return route.fulfill({ json: state }); });
   await page.route(`**/api/jobs/${jobId}/face-set/receipt`, (route) => route.fulfill({ json: { faceSetId, deleteToken: 'token-for-the-file', endpoint: info.faceSets.endpoint, status: 'pending' } }));
}

test('the Ghostyle Fuzzer sends face pictures only after the person sees them and agrees', async ({ page }) => {
   const calls = [];
   await mockServer(page, calls);
   await page.goto(pagePath);
   await page.getByRole('button', { name: 'View results', exact: true }).click();
   const panel = page.locator('#facePanel');
   await expect(panel.getByRole('heading', { name: 'Give pictures of your face to the research on false positives' })).toBeVisible();

   // Before a request: no picture is cut, no consent text is asked from the server.
   await expect(panel.locator('img')).toHaveCount(0);
   await expect(panel.getByRole('button', { name: /^Send/ })).toHaveCount(0);
   expect(calls).toEqual([]);

   await panel.getByRole('button', { name: 'Show me the pictures first' }).click();
   await expect(panel.locator('img')).toHaveCount(3);
   await expect(panel.getByText('This is the only use of my pictures.')).toBeVisible();
   await expect(panel.getByRole('link', { name: 'read about the research' })).toHaveAttribute('href', consent.researchUrl);
   expect(calls).toEqual(['prepare', 'consent']);

   // The frontal picture is necessary. Another picture can stay on the device.
   await expect(panel.getByLabel('frontal')).toBeDisabled();
   await panel.getByLabel(/yaw 22°/).uncheck();
   await expect(panel.getByRole('button', { name: 'Send 2 pictures' })).toBeVisible();

   // No consent, no call.
   await panel.getByRole('button', { name: 'Send 2 pictures' }).click();
   await expect(panel.getByText('Tick the consent box before sending.')).toBeVisible();
   expect(calls).toHaveLength(2);

   await panel.getByLabel(/I agree\. This is my face/).check();
   await panel.getByRole('button', { name: 'Send 2 pictures' }).click();
   await expect(panel.getByText('The pictures wait for a review.')).toBeVisible();
   expect(calls[2]).toEqual({ consent: true, consentVersion: 'faces-2026-12-v1', files: ['frame-00.jpg', 'frame-01.jpg'], fuzzerResultId: null });
   await expect(panel.locator('img')).toHaveCount(0);
   // The page state has no delete token.
   expect(await page.evaluate(() => document.documentElement.outerHTML + JSON.stringify(localStorage))).not.toContain('token-for-the-file');

   const download = page.waitForEvent('download');
   await panel.getByRole('button', { name: 'Save the receipt' }).click();
   expect((await download).suggestedFilename()).toBe(`ghostmaxxing-face-set-${faceSetId}.json`);

   await panel.getByRole('button', { name: 'Check the state' }).click();
   await expect(panel.getByText('The research accepted the pictures.')).toBeVisible();

   page.once('dialog', (dialog) => dialog.accept());
   await panel.getByRole('button', { name: 'Delete my pictures from the server' }).click();
   await expect(panel.getByText('The pictures are deleted from the server.')).toBeVisible();
   await expect(panel.getByRole('button', { name: 'Delete my pictures from the server' })).toHaveCount(0);
   expect(calls.slice(3)).toEqual(['check', 'delete']);
});

test('the Ghostyle Fuzzer sends nothing when the consent text of the server is newer', async ({ page }) => {
   const calls = [];
   await mockServer(page, calls);
   await page.route(`**/api/jobs/${jobId}/face-set/consent`, (route) => route.fulfill({ json: { ...consent, consentVersion: 'faces-2027-01-v2', supported: false } }));
   await page.goto(pagePath);
   await page.getByRole('button', { name: 'View results', exact: true }).click();
   const panel = page.locator('#facePanel');
   await panel.getByRole('button', { name: 'Show me the pictures first' }).click();
   await expect(panel.getByText(/Update the Ghostyle Fuzzer to send pictures/)).toBeVisible();
   await expect(panel.getByRole('button', { name: /^Send/ })).toHaveCount(0);
   await expect(panel.getByLabel(/I agree/)).toHaveCount(0);
});
