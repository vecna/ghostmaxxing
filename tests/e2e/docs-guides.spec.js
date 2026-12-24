import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  execFileSync(process.execPath, ['scripts-dev/build-functional-docs.cjs']);
});

// The step picture of each tool, in images/home/.
const pictures = {
  'Ghostyle Showroom': 'how-showroom.svg',
  'Makeup Lab': 'how-paint.svg',
  'Ghostyle Fuzzer': 'how-fuzz.svg',
  'Makeup Inspector': 'how-inspect.svg',
  'Ghostyle Editor': 'how-edit.svg',
  'Ghostyle Transfer': 'how-transfer.svg',
  'Video Analyser': 'how-video.svg',
};

test('each tool has its picture beside it', async ({ page }) => {
  await page.goto('/docs/');
  await expect(page.locator('.docs-directory h2')).toHaveText(['Primary tools', 'Secondary tools']);
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [name, file] of Object.entries(pictures)) {
      const tool = page.locator('.docs-tool', { has: page.getByRole('heading', { name, exact: true }) });
      const image = tool.locator('img');
      await expect(image).toHaveAttribute('src', '/images/home/' + file);
      await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBe(220);
      const [picture, title] = [await image.boundingBox(), await tool.locator('h3').boundingBox()];
      expect(picture.x + picture.width).toBeLessThan(title.x);
      expect(title.y).toBeLessThan(picture.y + picture.height);
    }
  }
});

test('the directory links each tool to its guide and back', async ({ page }) => {
  await page.goto('/docs/');
  const groups = {
    tools: ['Ghostyle Showroom', 'Makeup Lab', 'Ghostyle Fuzzer'],
    advanced: ['Makeup Inspector', 'Ghostyle Editor', 'Ghostyle Transfer', 'Video Analyser'],
  };
  for (const [id, names] of Object.entries(groups)) {
    const tools = page.locator('#' + id + ' .docs-tool');
    await expect(tools.locator('h3')).toHaveText(names);
    for (const [i, name] of names.entries()) {
      const links = await tools.nth(i).locator('a').evaluateAll(nodes => nodes.map(a => a.pathname));
      for (const guide of links.filter(path => path.startsWith('/docs/'))) {
        await page.goto(guide);
        await expect(page.locator('main h1')).toContainText(name);
        await expect(page.locator('.content-page__kicker a')).toHaveAttribute('href', '/docs/#' + id);
        if (!links[0].startsWith('/docs/')) {
          await expect(page.locator('.content-page__actions a').first()).toHaveAttribute('href', links[0]);
        }
        expect(await page.locator('.docs-toc a').evaluateAll(nodes =>
          nodes.filter(a => !document.getElementById(a.hash.slice(1))).map(a => a.hash))).toEqual([]);
        await page.goto('/docs/');
      }
    }
  }
});

test('the definition leads to the Showroom on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/docs/');
  await page.locator('#ghostyles a').click();
  await expect(page.locator('main .docs-link--primary')).toHaveAttribute('href', '/ghostyle-showroom.html');
  await page.locator('.docs-next a').click();
  await expect(page.getByRole('heading', { name: 'Customize Ghostyle' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Test real makeup' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
