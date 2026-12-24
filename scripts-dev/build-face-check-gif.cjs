#!/usr/bin/env node
/**
 * Makes the animated face check for social networks: the steps of
 * scripts-dev/face-check-gif.html as a GIF that plays in a loop.
 * node scripts-dev/build-face-check-gif.cjs [--variants landscape,square] [--output directory]
 * Takes one picture of each frame with Playwright, then ffmpeg makes the GIF
 * with the time of each frame. Needs ffmpeg and `npm run prepare:e2e`.
 * Documentation: docs-src/en/maintain.body.html (#build-face-check-gif).
 */
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const VARIANTS = {
   landscape: { width: 1200, height: 675, file: 'face-check.gif' },
   square: { width: 1080, height: 1080, file: 'face-check-square.gif' },
};
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

/** Runs ffmpeg and rejects with its last lines when it fails. */
function ffmpeg(args) {
   return new Promise((resolve, reject) => {
      execFile('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], (error, stdout, stderr) => {
         if (error) reject(new Error(error.code === 'ENOENT' ? 'ffmpeg is not installed.' : `ffmpeg: ${stderr.trim().split('\n').slice(-3).join(' ')}`));
         else resolve();
      });
   });
}

async function main() {
   let variants = Object.keys(VARIANTS);
   let output = path.join(ROOT, 'images/social');
   const args = process.argv.slice(2);
   if (args.includes('--help')) {
      console.log('Usage: node scripts-dev/build-face-check-gif.cjs [--variants landscape,square] [--output directory]');
      return;
   }
   for (let i = 0; i < args.length; i++) {
      const flag = args[i];
      const value = args[++i];
      if (!value) throw new Error(`Missing value: ${flag}`);
      if (flag === '--variants') variants = [...new Set(value.split(','))];
      else if (flag === '--output') output = path.resolve(value);
      else throw new Error(`Unknown option: ${flag}`);
   }
   if (!variants.length || variants.some(variant => !VARIANTS[variant])) throw new Error('Use variants landscape,square.');

   const { chromium } = require('@playwright/test');
   const server = http.createServer(async (req, res) => {
      try {
         const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
         if (pathname.split('/').some(part => part.startsWith('.'))) throw new Error('Hidden path');
         const file = path.resolve(ROOT, '.' + pathname);
         if (!file.startsWith(ROOT + path.sep)) throw new Error('Outside root');
         res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
         res.end(await fs.readFile(file));
      } catch {
         res.statusCode = 404;
         res.end('Not found');
      }
   });
   const frames = await fs.mkdtemp(path.join(os.tmpdir(), 'face-check-gif-'));
   let browser;
   try {
      await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
      // The same variable as playwright.config.js: a Chromium that is already on the computer.
      browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
      const page = await browser.newPage({ viewport: { width: 1280, height: 1160 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
      const failures = [];
      page.on('requestfailed', request => failures.push(request.url()));
      page.on('response', response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
      await fs.mkdir(output, { recursive: true });

      for (const variant of variants) {
         const { width, height, file } = VARIANTS[variant];
         failures.length = 0;
         await page.goto(`http://127.0.0.1:${server.address().port}/scripts-dev/face-check-gif.html?variant=${variant}`, { waitUntil: 'networkidle' });
         await page.evaluate(() => document.fonts.ready);
         if (failures.length) throw new Error(`Missing resources: ${failures.join(', ')}`);
         const card = page.locator('#card');
         const steps = await page.evaluate(() => window.FRAMES.map(frame => frame.seconds));
         const list = [];
         for (let index = 0; index < steps.length; index++) {
            const metrics = await page.evaluate(i => {
               window.showFrame(i);
               const node = document.getElementById('card');
               const box = node.getBoundingClientRect();
               const over = [...node.querySelectorAll('.title, .phase, .footer')].filter(part => part.scrollWidth > part.clientWidth + 1).length;
               return { width: box.width, height: box.height, over, fonts: document.fonts.check('700 40px Newsreader') };
            }, index);
            if (metrics.width !== width || metrics.height !== height || metrics.over || !metrics.fonts) {
               throw new Error(`Invalid layout: ${variant}, frame ${index} ${JSON.stringify(metrics)}`);
            }
            const picture = path.join(frames, `${variant}-${String(index).padStart(3, '0')}.png`);
            await card.screenshot({ path: picture, type: 'png', animations: 'disabled' });
            list.push(`file '${picture}'\nduration ${steps[index]}`);
         }
         // The concat demuxer needs the last file one more time to keep its duration.
         list.push(list[list.length - 1].split('\n')[0]);
         const listFile = path.join(frames, `${variant}.txt`);
         await fs.writeFile(listFile, list.join('\n') + '\n');
         const target = path.join(output, file);
         await ffmpeg(['-f', 'concat', '-safe', '0', '-i', listFile,
            '-filter_complex', 'split[a][b];[a]palettegen=max_colors=48:stats_mode=full[p];[b][p]paletteuse=dither=none',
            '-fps_mode', 'vfr', '-loop', '0', target]);
         const seconds = steps.reduce((sum, value) => sum + value, 0);
         console.log(`Exported ${path.relative(ROOT, target)}: ${steps.length} frames, ${seconds.toFixed(1)} s, ${(await fs.stat(target)).size} bytes`);
      }
   } finally {
      if (browser) await browser.close();
      await new Promise(resolve => server.close(resolve));
      await fs.rm(frames, { recursive: true, force: true });
   }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
