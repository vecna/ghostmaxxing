/**
 * @module tool-bar.spec
 * @description The seven tools have the same bar (styles/tool-bar.css): the same
 * height, the mark at the same place, the saved faces at the right, and no menu
 * or link to a different tool.
 */
import { test, expect } from '@playwright/test';
import { storageText, uiText } from './helpers/ui-text.js';

const TOOLS = {
  'Makeup Lab': '/lab.html',
  'Ghostyle Showroom': '/ghostyle-showroom.html',
  'Makeup Inspector': '/realtime.html',
  'Video Analyser': '/loader.html',
  'Ghostyle Editor': '/ghostyle-player.html',
  'Ghostyle Transfer': '/ghostyle-transfer.html',
  'Ghostyle Projector': '/ghostyle-projector.html',
};
const PATHS = Object.values(TOOLS);

for (const [name, path] of Object.entries(TOOLS)) {
  test(`${name} has the shared bar`, async ({ page }) => {
    await page.goto(path);
    const bar = page.locator('.tool-bar');
    await expect(bar).toHaveCount(1);
    const home = bar.getByRole('link', { name: 'Home', exact: true });
    await expect(home).toHaveAttribute('href', '/');
    await expect(home.locator('img')).toHaveAttribute('src', '/images/logo/mark-small-ondark.svg');

    // The camera tools have a reading in place of the name.
    if (!['Makeup Lab', 'Ghostyle Showroom'].includes(name)) {
      await expect(bar.getByRole('heading', { level: 1, name })).toBeVisible();
    }

    for (const [width, markX] of [[1280, 14], [768, 14], [320, 11]]) {
      await page.setViewportSize({ width, height: 720 });
      const box = await bar.boundingBox();
      expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, width, 42]);
      const mark = await home.locator('img').boundingBox();
      expect([mark.x, mark.width]).toEqual([markX, 22]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const faces = await bar.locator('.tool-bar__saved').boundingBox();
      expect(faces.x + faces.width).toBe(width - 8);
    }

    // The "+" takes a new face, in the tools that use the saved faces.
    const unused = ['Video Analyser', 'Ghostyle Projector'].includes(name);
    await expect(bar.getByRole('button', { name: uiText('faces_new') })).toHaveCount(unused ? 0 : 1);

    // The saved faces open in a new window, so that the tool goes on.
    const faces = bar.locator('.tool-bar__faces');
    await expect(faces).toHaveText(/^0\b/);
    await expect(faces).toHaveAttribute('href', '/saved-faces.html');
    await expect(faces).toHaveAttribute('target', 'ghostmaxxing-saved-faces');
    const title = [uiText('faces_link_title'), storageText(24)];
    if (unused) title.unshift(uiText('faces_link_none'));
    await expect(faces).toHaveAttribute('title', title.join(' '));

    // The About dialog of Makeup Lab is the only list of the tools.
    const links = await page.locator('a').evaluateAll(anchors => anchors
      .filter(anchor => !anchor.closest('dialog')).map(anchor => anchor.pathname));
    expect(links.filter(link => PATHS.includes(link))).toEqual([]);
    await expect(bar.locator('details, nav')).toHaveCount(0);
  });
}

test('the bar stays in view when the page of a tool scrolls', async ({ page }) => {
  for (const path of ['/loader.html', '/ghostyle-transfer.html']) {
    await page.setViewportSize({ width: 390, height: 500 });
    await page.goto(path);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
    expect((await page.locator('.tool-bar').boundingBox()).y).toBe(0);
  }
});
