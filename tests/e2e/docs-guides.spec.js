import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  execFileSync(process.execPath, ['scripts-dev/build-functional-docs.cjs']);
});

test('the directory links each tool to its guide and back', async ({ page }) => {
  await page.goto('/docs/');
  const groups = {
    tools: ['Ghostyle Showroom', 'Makeup Lab', 'Ghostyle Fuzzer'],
    advanced: ['Makeup Inspector', 'Ghostyle Editor', 'Ghostyle Transfer', 'Video Analyser'],
  };
  for (const [id, names] of Object.entries(groups)) {
    const cards = page.locator('#' + id + ' .docs-card');
    await expect(cards.locator('h3')).toHaveText(names);
    for (const [i, name] of names.entries()) {
      const links = await cards.nth(i).locator('a').evaluateAll(nodes => nodes.map(a => a.pathname));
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
  await expect(page.locator('#makeup')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
