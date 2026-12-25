import { test, expect } from '@playwright/test';

const origin = 'https://ghostmaxxing.vecna.eu';
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const post = (id, title, media = null) => ({ id, title, media, url: `${origin}/posts/${id}`, createdAt: '2026-12-23T07:30:46.000Z' });
const picture = alt => ({ type: 'image', thumbnailUrl: `${origin}/clipboard/a.png`, alt });
const account = (handle, posts, items) => ({
  handle, posts, items, address: `@${handle}@ghostmaxxing.vecna.eu`, actorUrl: `${origin}/federation/actors/${handle}`,
});
const accounts = [
  account('video', 1, [post('v', 'A clip', { type: 'video', thumbnailUrl: `${origin}/thumbnails/v.jpg`, alt: 'A clip' })]),
  account('ghostyles', 5, ['a', 'b', 'c'].map(id => post(id, `New Ghostyle: showroom-quiet-falcon-${id}`, picture(id)))),
  account('news', 1, [post('n', 'Version 1.5.0')]),
  account('clipboard', 0, []),
];

/** The page with the preview of the backend. Each request to a different host is in the returned list. */
async function openPage(page, { api = { json: { ok: true, accounts } } } = {}) {
  const outside = [];
  await page.context().route(url => url.hostname !== 'localhost', route => {
    outside.push(route.request().url());
    return route.request().resourceType() === 'image'
      ? route.fulfill({ contentType: 'image/png', body: PIXEL })
      : route.fulfill({ contentType: 'text/html', body: '<title>My server</title>' });
  });
  await page.route('**/api/fediverse', route => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' }, ...api,
  }));
  await page.goto('/fediverse.html');
  return outside;
}

const row = (page, handle) => page.locator(`#${handle}.fedi-account`);

test('each account shows its recent posts, with no beta notice and no digest account', async ({ page }) => {
  await openPage(page);
  await expect(page.locator('.gm-beta')).toHaveCount(0);
  await expect(page.locator('.fedi-account__address')).toHaveText([
    '@ghostyles@ghostmaxxing.vecna.eu', '@video@ghostmaxxing.vecna.eu',
    '@news@ghostmaxxing.vecna.eu', '@clipboard@ghostmaxxing.vecna.eu',
  ]);
  await expect(page.locator('main')).not.toContainText(/daily|weekly|top-rated/);

  await expect(row(page, 'ghostyles').locator('.fedi-post')).toHaveCount(3);
  await expect(row(page, 'ghostyles').locator('.fedi-account__count')).toHaveText('5 posts');
  await expect(row(page, 'video').locator('time')).toHaveText('Clip, 23 Dec 2026');
  await expect(row(page, 'news').locator('.fedi-post')).toContainText('Version 1.5.0');
  await expect(row(page, 'clipboard').locator('.fedi-post')).toHaveCount(0);
  await expect(page.locator('#fedi-status')).toBeHidden();
});

test('the first Follow asks for the server, the next ones open it at once', async ({ page }) => {
  const outside = await openPage(page);
  const dialog = page.getByRole('dialog', { name: 'Where is your account?' });
  await page.getByRole('link', { name: 'Follow @ghostyles' }).click();
  await expect(dialog.getByLabel('Name of your Fediverse server')).toBeFocused();

  await dialog.getByRole('textbox').fill('not a server');
  await page.keyboard.press('Enter');
  const alert = dialog.getByRole('alert');
  await expect(alert).not.toBeEmpty();
  const notAServer = await alert.innerText();
  await dialog.getByRole('textbox').fill('ghostmaxxing.vecna.eu');
  await page.keyboard.press('Enter');
  // This server has no accounts for readers: the message is a different one.
  await expect(alert).not.toHaveText(notAServer);
  await expect(alert).not.toBeEmpty();

  await dialog.getByRole('textbox').fill('@name@social.example');
  const first = page.waitForEvent('popup');
  await dialog.getByRole('button', { name: 'Open my server' }).click();
  await expect.poll(async () => (await first).url()).toBe(
    `https://social.example/authorize_interaction?uri=${encodeURIComponent(`${origin}/federation/actors/ghostyles`)}`);
  await expect(dialog).toBeHidden();
  await expect(page.locator('#fedi-server')).toContainText('social.example');

  await page.reload();
  const second = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Follow @news' }).click();
  await expect.poll(async () => (await second).url()).toContain('federation%2Factors%2Fnews');

  // The page itself sends nothing to the server, and does not keep the account name.
  expect(outside.filter(url => new URL(url).pathname !== '/authorize_interaction' && !url.startsWith(origin))).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe('{"gm-fediverse-server":"social.example"}');
});

test('a person can change or forget the server', async ({ page }) => {
  await page.addInitScript(() => localStorage.getItem('gm-fediverse-server') ?? localStorage.setItem('gm-fediverse-server', 'one.example'));
  await openPage(page);
  const link = page.getByRole('link', { name: 'Follow @video' });
  await expect(link).toHaveAttribute('href', /^https:\/\/one\.example\//);
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');

  await page.getByRole('button', { name: 'Change server' }).click();
  await page.getByRole('textbox').fill('two.example');
  await page.getByRole('button', { name: 'Save server' }).click();
  await expect(link).toHaveAttribute('href', /^https:\/\/two\.example\//);
  expect(page.context().pages()).toHaveLength(1);

  await page.getByRole('button', { name: 'Forget server' }).click();
  await expect(page.locator('#fedi-server')).toBeHidden();
  await expect(link).toHaveAttribute('href', '#follow');
  expect(await page.evaluate(() => localStorage.getItem('gm-fediverse-server'))).toBeNull();
});

test('Escape closes the dialog and gives the focus back', async ({ page }) => {
  await openPage(page);
  const link = page.getByRole('link', { name: 'Follow @news' });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(link).toBeFocused();
});

test('the address goes to the clipboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openPage(page);
  await row(page, 'ghostyles').getByRole('button', { name: 'Copy address' }).click();
  await expect(row(page, 'ghostyles').getByRole('button')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('@ghostyles@ghostmaxxing.vecna.eu');
});

test('without the backend a person can still follow', async ({ page }) => {
  await openPage(page, { api: { status: 404, json: { ok: false } } });
  await expect(page.locator('#fedi-status')).toBeVisible();
  await expect(page.locator('.fedi-post')).toHaveCount(0);
  await page.getByRole('link', { name: 'Follow @ghostyles' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('without JavaScript the Follow link goes to the instructions', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/fediverse.html');
  await expect(page.getByRole('link', { name: 'Follow @ghostyles' })).toHaveAttribute('href', '#follow');
  await expect(page.getByRole('button', { name: 'Copy address' })).toHaveCount(0);
  await expect(page.locator('#ghostyles .fedi-account__address')).toBeVisible();
  await context.close();
});

test('the page has no horizontal scroll on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openPage(page);
  await expect(row(page, 'ghostyles').locator('.fedi-post')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
