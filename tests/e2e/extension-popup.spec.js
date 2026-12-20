import { test, expect, chromium } from '@playwright/test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

// The Ghostmaxxing research extension, loaded in a real browser.
//
// What is real: the package that `npm run extension:zip` makes (as a folder),
// the content security policy of Manifest V3, MediaPipe in WebAssembly, the
// capture of a tab, the popup and the request to the server.
//
// What is not: the server is a small stand-in that checks the request, and
// the "film" is a page with photographs. A test cannot press the toolbar
// button that grants `activeTab`, thus the test copy has `<all_urls>` and the
// popup is a window that captures the film window. The released manifest has
// `activeTab` only (tests/unit/extension-build.test.js).

const build = require('../../scripts-dev/extension-build.cjs');
const ROOT = path.resolve(__dirname, '../..');
const PHOTOS = { a: 'images/home/story/balotelli.jpg', b: 'images/home/story/greta.jpg', c: 'images/home/story/naomiwu.jpg' };

/** The stand-in for the Ghostmaxxing server: model, film page, face-set route. */
function startServer(received) {
   const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://x');
      if (url.pathname === '/lab-js/vendor/face_landmarker.task') {
         res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
         return fs.createReadStream(path.join(ROOT, 'lab-js/vendor/face_landmarker.task')).pipe(res);
      }
      if (url.pathname.startsWith('/photo/') && PHOTOS[url.pathname.slice(7)]) {
         res.writeHead(200, { 'Content-Type': 'image/jpeg' });
         return fs.createReadStream(path.join(ROOT, PHOTOS[url.pathname.slice(7)])).pipe(res);
      }
      if (url.pathname === '/film') {
         const height = Number(url.searchParams.get('height')) || 560;
         const images = (url.searchParams.get('photos') || 'a').split(',').map((name) => `<img src="/photo/${name}" height="${height}">`).join('');
         res.writeHead(200, { 'Content-Type': 'text/html' });
         return res.end(`<!doctype html><title>Film</title><body style="margin:0;background:#111;display:flex;gap:120px;align-items:center;justify-content:center;height:100vh">${images}</body>`);
      }
      if (url.pathname === '/api/face-sets' && req.method === 'POST') {
         const chunks = [];
         req.on('data', (chunk) => chunks.push(chunk));
         return req.on('end', () => {
            const body = Buffer.concat(chunks);
            const text = body.toString('latin1');
            const manifest = JSON.parse(Buffer.from(/name="manifest"\r\n\r\n([\s\S]*?)\r\n--/.exec(text)[1], 'latin1').toString('utf8'));
            const files = [...text.matchAll(/name="frames"; filename="(frame-\d\d\.jpg)"\r\nContent-Type: image\/jpeg\r\n\r\n(\xff\xd8)?/g)].map((match) => ({ file: match[1], jpeg: Boolean(match[2]) }));
            const record = { id: crypto.randomUUID(), origin: req.headers.origin || '', cookie: req.headers.cookie || '', bytes: body.length, manifest, files };
            received.sets.push(record);
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, faceSetId: record.id, deleteToken: 't'.repeat(43), status: 'pending', accepted: files.length, dropped: [] }));
         });
      }
      if (url.pathname.startsWith('/api/face-sets/') && req.method === 'DELETE') {
         received.deleted.push({ id: url.pathname.split('/').pop(), token: req.headers['x-delete-token'] });
         res.writeHead(200, { 'Content-Type': 'application/json' });
         return res.end('{"ok":true}');
      }
      res.writeHead(404);
      return res.end();
   });
   return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

test('the research extension finds faces in a tab, keeps the selected ones and sends them', async () => {
   test.setTimeout(180000);
   const received = { sets: [], deleted: [] };
   const server = await startServer(received);
   const origin = `http://127.0.0.1:${server.address().port}`;
   const work = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-extension-'));
   const folder = path.join(work, 'extension');
   let context;
   try {
      // The package for this server, with a fixed ID and the test-only permission.
      build.stage(folder, { origin });
      const { publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'der' }, privateKeyEncoding: { type: 'pkcs8', format: 'der' } });
      const id = [...crypto.createHash('sha256').update(publicKey).digest('hex').slice(0, 32)].map((digit) => String.fromCharCode(97 + parseInt(digit, 16))).join('');
      const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
      expect(manifest.host_permissions).toEqual([`${origin}/*`]);
      fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify({ ...manifest, key: publicKey.toString('base64'), host_permissions: [...manifest.host_permissions, '<all_urls>'] }));

      const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined;
      context = await chromium.launchPersistentContext(path.join(work, 'profile'), {
         executablePath, channel: executablePath ? undefined : 'chromium', headless: false,
         args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${folder}`, `--load-extension=${folder}`],
      });
      await context.addInitScript(() => {
         if (location.protocol !== 'chrome-extension:') return;
         const capture = chrome.tabs.captureVisibleTab.bind(chrome.tabs);
         chrome.tabs.captureVisibleTab = async (options) => {
            const mine = await chrome.windows.getCurrent();
            const film = (await chrome.windows.getAll()).find((item) => item.id !== mine.id);
            return capture(film.id, options);
         };
      });

      const film = context.pages()[0] || await context.newPage();
      await film.goto(`${origin}/film?photos=a`);
      const opened = context.waitForEvent('page');
      await (await context.newCDPSession(film)).send('Target.createTarget', { url: `chrome-extension://${id}/popup.html`, newWindow: true });
      const popup = await opened;
      const errors = [];
      popup.on('pageerror', (error) => errors.push(String(error)));
      await popup.setViewportSize({ width: 376, height: 566 });

      const found = popup.locator('#found li.is-filled button');
      const kept = popup.locator('#kept li.is-filled');
      const keepFirst = async () => {
         await expect(found.first()).toBeVisible({ timeout: 60000 });
         // A new face takes no click for a moment, so that a face that changes is not kept by accident.
         await expect(async () => { const before = await kept.count(); await found.first().click(); expect(await kept.count()).toBe(before + 1); }).toPass({ timeout: 5000 });
      };

      // The model comes from the server, MediaPipe runs in the popup, the face of the film tab appears.
      await keepFirst();
      await expect(popup.locator('#count')).toHaveText('1 of 8 pictures');
      await expect(popup.locator('#send')).toBeDisabled();

      // The film goes on: other faces come. A face with a head position that is
      // kept already is not offered, thus the number of faces that wait is not fixed.
      await film.goto(`${origin}/film?photos=b,c&height=420`);
      await keepFirst();
      await expect(kept).toHaveCount(2);
      await expect(popup.locator('#kept .tag--front')).toHaveCount(1);

      // The popup has a fixed size and nothing is outside of it.
      expect(await popup.evaluate(() => {
         const body = document.body.getBoundingClientRect();
         const parts = [...document.body.children].filter((node) => node.tagName !== 'SCRIPT');
         return document.documentElement.scrollHeight <= 566 && document.documentElement.scrollWidth <= 376 &&
            parts.every((node) => { const box = node.getBoundingClientRect(); return box.bottom <= body.bottom && box.right <= body.right; });
      })).toBe(true);
      await expect(popup.locator('#research')).toHaveAttribute('href', `${origin}/research-false-positives.html`);

      // A removed picture goes away. The labels are necessary.
      await kept.nth(1).locator('button').click();
      await expect(kept).toHaveCount(1);
      await keepFirst();
      await popup.fill('#actor', '  Test   Actor ');
      await expect(popup.locator('#send')).toBeDisabled();
      await popup.fill('#title', 'Test film');
      await popup.click('#send');
      await expect(popup.locator('#status')).toContainText('Sent: 2 pictures of Test Actor', { timeout: 30000 });

      expect(received.sets).toHaveLength(1);
      const [set] = received.sets;
      expect(set.origin).toBe(`chrome-extension://${id}`);
      expect(set.cookie).toBe('');
      expect(set.manifest).toMatchObject({ schemaVersion: '1', source: 'film', app: { name: 'ghostmaxxing-research-extension', version: manifest.version }, label: { actor: 'Test Actor', title: 'Test film' } });
      expect(Object.keys(set.manifest).sort()).toEqual(['app', 'frames', 'label', 'schemaVersion', 'source']);
      expect(set.manifest.frames.map((frame) => frame.file)).toEqual(['frame-00.jpg', 'frame-01.jpg']);
      expect(set.manifest.frames.map((frame) => frame.anchor)).toEqual([true, false]);
      expect(set.files).toEqual([{ file: 'frame-00.jpg', jpeg: true }, { file: 'frame-01.jpg', jpeg: true }]);
      expect(set.bytes).toBeLessThan(2 * 400 * 1024);

      // After the popup closes and opens again: no pictures, the film title and the receipt stay.
      await expect(kept).toHaveCount(0);
      await popup.reload();
      await expect(popup.locator('#title')).toHaveValue('Test film');
      await expect(popup.locator('#actor')).toHaveValue('');
      await popup.click('#forget');
      await expect(popup.locator('#status')).toContainText('The server deleted the set of Test Actor');
      expect(received.deleted).toEqual([{ id: set.id, token: 't'.repeat(43) }]);
      await expect(popup.locator('#forget')).toBeHidden();
      expect(errors).toEqual([]);
   } finally {
      if (context) await context.close();
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(work, { recursive: true, force: true });
   }
});
