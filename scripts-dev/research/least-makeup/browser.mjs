/**
 * @module research/least-makeup/browser
 * @description Opens `harness.html` in a headless Chromium. No image and no descriptor leaves the computer.
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from '@playwright/test';

const { startStaticServer } = createRequire(import.meta.url)('../../static-server.cjs');
const FACES_URL = '/__faces/';

function findChromium() {
   if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
   return ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((file) => fs.existsSync(file));
}

/** The URL of a picture of the face set in the harness. */
export const faceUrl = (id, pose) => `${FACES_URL}faces/${id}/${pose}.jpg`;

/**
 * @param {{dataset: string, engine: ?string, ghostyles: object[]}} options
 * @returns {Promise<{call: Function, info: object, version: string, close: Function}>}
 */
export async function openHarness({ dataset, engine = null, ghostyles }) {
   const server = await startStaticServer();
   const browser = await chromium.launch({
      headless: true, executablePath: findChromium(),
      args: ['--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader'],
   });
   const page = await browser.newPage();
   const logs = [];
   page.on('pageerror', (error) => logs.push(error.message.slice(0, 300)));
   await page.route(`**${FACES_URL}**`, (route) => {
      const file = path.resolve(dataset, `.${decodeURIComponent(new URL(route.request().url()).pathname).slice(FACES_URL.length - 1)}`);
      if (!file.startsWith(path.resolve(dataset) + path.sep)) return route.abort();
      return route.fulfill({ path: file });
   });
   await page.goto(`${server.baseUrl}/scripts-dev/research/least-makeup/harness.html`);
   await page.waitForFunction(() => window.lmReady, null, { timeout: 60000 }).catch(() => { throw new Error(`the harness did not load: ${logs.join(' | ')}`); });
   const call = (name, arg) => page.evaluate(([fn, value]) => window.lm[fn](value), [name, arg]);
   const info = await call('init', { engine, ghostyles });
   return { call, info, version: browser.version(), close: async () => { await browser.close(); await server.close(); } };
}
