import { test, expect } from '@playwright/test';

// Homepage story, shared About layout and camera example in the styleguide.
//
// The things worth protecting here are the ones that would silently stop
// working: the reason for the project must come before the tools, the
// carousel must open on the context card (the documented fact), the page must
// never scroll sideways underneath it, and a card must not be reachable only
// by JavaScript.

test.describe('Ghostmaxxing homepage story', () => {
  test('offers the three primary tools, reporting and four questions', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('header .gm-site-cta')).toHaveAttribute('href', '/ghostyle-showroom.html');
    const rows = page.locator('.home-row');
    await expect(rows).toHaveCount(3);
    for (const [index, path] of ['/ghostyle-showroom.html', '/lab.html', '/docs/guides/localfuzzer.html'].entries()) {
      await expect(rows.nth(index).locator(`a[href="${path}"]`)).toBeVisible();
      expect((await rows.nth(index).locator('p').last().innerText()).length).toBeLessThanOrEqual(140);
    }
    const intro = await page.locator('.home-intro').innerText();
    expect(intro).toContain('A Ghostyle is a digital makeup pattern.');
    expect(intro.match(/Ghostyle/g)).toHaveLength(1);
    await expect(page.locator('main')).not.toContainText('Docker');
    for (const fragment of ['before-you-write', 'questionnaires']) {
      const link = page.locator(`.home-report a[href="https://sindacato.nina.watch/en/ghostati/report/#${fragment}"]`);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /noreferrer/);
    }
    for (const link of await page.locator('.editorial-links a, .home-actions a').all()) {
      await expect(link).toHaveCSS('text-decoration-line', 'underline');
    }
    await expect(page.locator('.home-faq details')).toHaveCount(4);
    await expect(page.locator('#story-card-9 a[href="/research-false-positives.html"]')).toHaveCount(1);
    await expect(page.locator('.story__meter--lost .story__meter-reading')).toHaveCount(0);
  });

  test('states the reason with sources before the tools', async ({ page }) => {
    await page.goto('/index.html');

    // The first screen: the position and a link to the European evidence.
    const intro = page.locator('.home-intro');
    await expect(intro).toContainText('attend a protest without being identified');
    await expect(intro.locator('a[href="/about.html#abuses"]')).toHaveCSS('text-decoration-line', 'underline');

    // The context card is a documented fact with its source, not a reading.
    const context = page.locator('#story-card-context');
    await expect(context.locator('.story__state')).toHaveText('Documented in Hungary');
    await expect(context.locator('a[href^="https://edri.org/"]')).toHaveCount(1);
    await expect(context.locator('.story__meter')).toHaveCount(0);

    // Each claim about the hostile public space has a source on About.
    for (const anchor of ['abuses', 'camera-glasses', 'lobbying']) {
      await expect(page.locator(`.home-case a[href="/about.html#${anchor}"]`)).toHaveCount(1);
    }
    await page.goto('/about.html');
    for (const anchor of ['abuses', 'camera-glasses', 'lobbying']) {
      await expect(page.locator(`#${anchor}`)).toBeVisible();
    }
    await expect(page.locator('#abuses .editorial-links a')).toHaveCount(9);
  });

  test('offers the workshop row with or without a photograph', async ({ page }) => {
    await page.goto('/index.html');
    const row = page.locator('.home-workshop');
    await expect(row.locator('h2')).toHaveText('Run a workshop');
    await expect(row).toContainText('NINA’s Universal Union organises the workshops.');
    await expect(row.locator('a[href^="https://sindacato.nina.watch/"]')).toHaveCount(2);
    // A photograph is optional. If the figure is enabled, the file must exist.
    for (const image of await row.locator('img').all()) {
      await expect.poll(() => image.evaluate((element) => element.complete && element.naturalWidth > 0)).toBe(true);
      expect((await image.getAttribute('alt')).length).toBeGreaterThan(20);
    }
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  });

  test('shows the reference and both results together on small screens', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/index.html');
    const strip = page.locator('.home-comparison');
    await expect(strip.locator('figcaption')).toHaveText(['No makeup', 'Still recognised', 'No face found']);
    await expect.poll(() => strip.locator('img').evaluateAll(images =>
      images.every(image => image.naturalWidth > 0 && image.getBoundingClientRect().right <= innerWidth)
    )).toBe(true);
    for (const [index, card] of [4, 5, 6].entries()) {
      const source = await page.locator(`#story-card-${card} img`).getAttribute('src');
      await expect(strip.locator('img').nth(index)).toHaveAttribute('src', source);
    }
    await expect(page.locator('.home-case img')).toBeVisible();
    await expect(page.locator('.home-report svg')).toBeVisible();
  });

  test('opens on the context card and keeps every card in the document', async ({ page }) => {
    await page.goto('/index.html');

    const cards = page.locator('.story__card');
    await expect(cards).toHaveCount(11);

    // The context card gives the reason for the test to a reader who never
    // swipes. The opening comparison above the carousel already shows the
    // results, so landing on the reason is a behaviour, not a detail.
    const current = page.locator('.story__dot.is-current');
    await expect(current).toHaveCount(1);
    await expect(page.locator('.story__dot')).toHaveCount(11);
    const index = await page.locator('.story__dot').evaluateAll(
      (dots) => dots.findIndex((dot) => dot.classList.contains('is-current')),
    );
    expect(index).toBe(0);
    await expect(page.locator('#story-card-context')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.story__card[aria-current="true"]')).toHaveCount(1);

    // Check the physical scroll position as well as the controls: the context
    // card must be the nearest to the centre, with story-card-1 after it.
    await expect.poll(() => page.locator('#storyTrack').evaluate((track) => {
      const midpoint = track.getBoundingClientRect().left + track.clientWidth / 2;
      return Array.from(track.querySelectorAll('.story__card')).reduce((nearest, card) => {
        const box = card.getBoundingClientRect();
        const gap = Math.abs(box.left + box.width / 2 - midpoint);
        return gap < nearest.gap ? { id: card.id, gap } : nearest;
      }, { id: '', gap: Infinity }).id;
    })).toBe('story-card-context');
    await expect(page.locator('#storyTrack')).toHaveJSProperty('scrollLeft', 0);

    // Every caption is real text, not baked into the image.
    await expect(page.locator('#story-card-2 .story__text'))
      .toContainText('cannot find a face');
  });

  test('advances with the dots and the arrows', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');
    const dots = page.locator('.story__dot');

    await page.locator('.story__arrow[data-story-step="1"]').click();
    await expect(dots.nth(1)).toHaveClass(/is-current/);

    await dots.nth(5).click();
    await expect(dots.nth(5)).toHaveClass(/is-current/);

    await page.locator('.story__arrow[data-story-step="-1"]').click();
    await expect(dots.nth(4)).toHaveClass(/is-current/);
  });

  for (const width of [390, 1440, 1920, 2560]) {
    test(`keeps the penultimate card selected at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/index.html');

      const dots = page.locator('.story__dot');
      const penultimate = page.locator('.story__card').nth(-2);
      await dots.nth(-2).click();

      // The controls update before the browser finishes snapping. Inspect
      // the actual card position as well, then allow the scroll listener
      // to settle: it must not silently switch to the final outreach card.
      await expect.poll(() => penultimate.evaluate((card) => {
        const track = card.parentElement;
        const trackBox = track.getBoundingClientRect();
        const cardBox = card.getBoundingClientRect();
        return Math.abs(cardBox.left + cardBox.width / 2 -
          (trackBox.left + track.clientLeft + track.clientWidth / 2));
      })).toBeLessThan(1);
      await page.waitForTimeout(250);
      await expect(penultimate).toHaveAttribute('aria-current', 'true');
      await expect(dots.nth(-2)).toHaveClass(/is-current/);

      await page.locator('[data-story-step="1"]').click();
      await expect(page.locator('.story__card').last()).toHaveAttribute('aria-current', 'true');
      await page.waitForTimeout(250);
      await page.locator('[data-story-step="-1"]').click();
      await expect(penultimate).toHaveAttribute('aria-current', 'true');
      await expect.poll(() => penultimate.evaluate((card) => {
        const track = card.parentElement;
        const box = track.getBoundingClientRect();
        const cardBox = card.getBoundingClientRect();
        return Math.abs(cardBox.left + cardBox.width / 2 -
          (box.left + track.clientLeft + track.clientWidth / 2));
      })).toBeLessThan(1);
    });
  }

  test('settles on the penultimate card after smooth scrolling on a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/index.html');
    await page.locator('.story__dot').nth(-2).click();

    await expect.poll(() => page.locator('.story__card').nth(-2).evaluate((card) => {
      const track = card.parentElement;
      const box = track.getBoundingClientRect();
      const cardBox = card.getBoundingClientRect();
      return Math.abs(cardBox.left + cardBox.width / 2 -
        (box.left + track.clientLeft + track.clientWidth / 2));
    })).toBeLessThan(1);
    await page.waitForTimeout(300);
    await expect(page.locator('.story__card').nth(-2)).toHaveAttribute('aria-current', 'true');
  });

  test('keeps its height while lazy-loaded portraits enter the viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');

    const track = page.locator('#storyTrack');
    const dots = page.locator('.story__dot');
    const cards = page.locator('.story__card');
    const initialHeight = await track.evaluate((element) => element.getBoundingClientRect().height);

    for (let index = 0; index < await dots.count(); index += 1) {
      await dots.nth(index).click();
      const image = cards.nth(index).locator('.story__image');
      if (await image.count()) {
        await expect.poll(() => image.evaluate(
          (element) => element.complete && element.naturalWidth > 0,
        )).toBe(true);
      }

      const height = await track.evaluate((element) => element.getBoundingClientRect().height);
      expect(
        Math.abs(height - initialHeight),
        `carousel height changed after card ${index + 1} loaded`,
      ).toBeLessThan(1);
    }
  });

  test('reopens on the context card after a reload from another card', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');

    await page.locator('.story__dot').nth(7).click();
    await expect(page.locator('#story-card-7')).toHaveAttribute('aria-current', 'true');

    await page.reload();
    await expect(page.locator('#story-card-context')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.story__card[aria-current="true"]')).toHaveCount(1);
  });

  test('offers working English outreach links on the final card', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const destinations = [
      '/ghostyle-showroom.html', '/docs/understand/', '/lab.html',
      'https://sindacato.nina.watch/en/blog/ghostati-workshop-october-2026/',
      'https://sindacato.nina.watch/en/ghostati/report/',
    ];
    // Test actual navigation without depending on an external service.
    await page.route('https://sindacato.nina.watch/**', (route) => route.fulfill({
      contentType: 'text/html', body: '<h1>External destination</h1>',
    }));

    for (const destination of destinations) {
      await page.goto('/index.html');
      await page.locator('.story__dot').last().click();
      const finalCard = page.locator('.story__card').last();
      await expect(finalCard).toHaveAttribute('aria-current', 'true');
      await expect(finalCard.locator('.story__image')).toHaveCount(0);
      await expect(finalCard.locator('a')).toHaveCount(destinations.length);
      await expect(finalCard).toContainText('Try a Ghostyle');
      await finalCard.locator(`a[href="${destination}"]`).click();
      await expect(page).toHaveURL(destination);
    }
  });

  test('does not intercept an outreach link in a side preview', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');
    const destination = 'https://sindacato.nina.watch/en/blog/ghostati-workshop-october-2026/';
    await page.route(destination, (route) => route.fulfill({
      contentType: 'text/html', body: '<h1>Reporting guidance</h1>',
    }));
    await page.locator('.story__dot').nth(-2).click();
    // A partial preview can expose a link before the card is current.
    // Dispatch directly so this checks event delegation without auto-scrolling
    // the locator into view and changing which card is selected first.
    await page.locator(`.story__outro a[href="${destination}"]`).dispatchEvent('click');
    await expect(page).toHaveURL(destination);
  });

  test('keeps the final card readable and within the viewport on a small screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');
    await page.locator('.story__dot').last().click();
    const finalCard = page.locator('.story__card').last();
    await expect(finalCard).toHaveAttribute('aria-current', 'true');
    expect(await finalCard.locator('.story__outro').evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    )).toBe(true);
    for (const link of await finalCard.locator('a').all()) {
      await expect(link).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('advances by clicking the visible side previews', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/index.html');
      const track = page.locator('#storyTrack');
      const dots = page.locator('.story__dot');
      await track.evaluate(element => element.scrollIntoView({ block: "start" }));
      const box = await track.boundingBox();
      expect(box).not.toBeNull();

      // The carousel opens on the context card. The next card remains
      // visible as a slice at the right edge of the track.
      await expect(dots.nth(0)).toHaveClass(/is-current/);
      await page.mouse.click(box.x + box.width - 4, box.y + 30);
      await expect(dots.nth(1)).toHaveClass(/is-current/);
      await expect(page.locator('#story-card-1 .story__state')).toHaveText('Save a reference image');

      // From the second card on, both neighbours are visible.
      await page.mouse.click(box.x + box.width - 4, box.y + 30);
      await expect(dots.nth(2)).toHaveClass(/is-current/);

      await page.mouse.click(box.x + 4, box.y + 30);
      await expect(dots.nth(1)).toHaveClass(/is-current/);

      await page.mouse.click(box.x + 4, box.y + 30);
      await expect(dots.nth(0)).toHaveClass(/is-current/);
    }
  });

  test('moves with left and right arrow keys before and after interaction', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');
    const track = page.locator('#storyTrack');
    const dots = page.locator('.story__dot');
    const expectCurrentCard = async (index) => {
      const card = page.locator('.story__card').nth(index);
      await expect.poll(() => card.evaluate((element) => {
        const scroller = element.parentElement;
        const trackBox = scroller.getBoundingClientRect();
        const cardBox = element.getBoundingClientRect();
        return Math.abs(cardBox.left + cardBox.width / 2 -
          (trackBox.left + scroller.clientLeft + scroller.clientWidth / 2));
      })).toBeLessThan(1);
      await expect(card).toHaveAttribute('aria-current', 'true');
      await expect(dots.nth(index)).toHaveClass(/is-current/);
    };

    await expect(track).toHaveAttribute('tabindex', '0');
    // The first card rests at the start of the track, not at its centre.
    await expect(page.locator('#story-card-context')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('body')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expectCurrentCard(1);
    await page.keyboard.press('ArrowRight');
    await expectCurrentCard(2);

    await page.keyboard.press('ArrowLeft');
    await expectCurrentCard(1);

    await track.focus();
    await page.keyboard.press('ArrowRight');
    await expectCurrentCard(2);

    // Keyboard navigation must keep working when a control owns the focus.
    const next = page.locator('.story__arrow[data-story-step="1"]');
    await next.focus();
    await page.keyboard.press('ArrowRight');
    await expectCurrentCard(3);

    await dots.nth(5).focus();
    await page.keyboard.press('ArrowLeft');
    await expectCurrentCard(2);
  });

  test('never scrolls the page sideways, at any width', async ({ page }) => {
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/index.html');
      await page.evaluate(() => window.scrollTo(600, 0));
      expect(await page.evaluate(() => window.scrollX), `page slid sideways at ${width}px`).toBe(0);
    }
  });

  test('works without JavaScript: every card stays readable', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/index.html');
    await expect(page.locator('.story__card')).toHaveCount(11);
    await expect(page.locator('.story__outro a')).toHaveCount(5);
    // The controls are built by story.js and stay hidden without it, rather
    // than sitting there doing nothing.
    await expect(page.locator('#storyControls')).toBeHidden();
    await expect(page.locator('.story__track')).toBeVisible();
    await context.close();
  });
});

test.describe('About and the visual styleguide', () => {
  test('keeps six sections and shares the homepage typography without loading camera facts', async ({ page }) => {
    const requests = [];
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    const textStyle = locator => locator.evaluate(element => {
      const { color, fontFamily, fontSize } = getComputedStyle(element);
      return { color, fontFamily, fontSize };
    });
    await page.goto('/index.html');
    await expect(page.locator('#camStage')).toHaveCount(0);
    const heading = await textStyle(page.locator('h1'));
    const body = await textStyle(page.locator('.home-intro p').first());
    // The link in the first screen is the earliest way to the evidence.
    await page.locator('.home-intro a[href="/about.html#abuses"]').click();
    await expect(page).toHaveURL(/about\.html#abuses$/);
    await expect(page.locator('#abuses')).toBeInViewport();
    await expect(page.locator('main section')).toHaveCount(6);
    await expect(page.locator('#camStage, template[id^="camtpl-"]')).toHaveCount(0);
    expect(requests).not.toContain('/data/camera-facts.json');
    expect(requests).not.toContain('/pages-js/camera-stage.js');
    expect(await textStyle(page.locator('h1'))).toEqual(heading);
    expect(await textStyle(page.locator('main p').first())).toEqual(body);
    for (const selector of ['main strong', 'main figcaption', '#abuses a']) {
      await expect(page.locator(selector).first()).toHaveCSS('color', body.color);
    }
    await expect(page.locator('#abuses a').first()).toHaveCSS('text-decoration-line', 'underline');
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });

  test('the camera example shows facts, archive links and a working reset', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const data = page.waitForResponse(response => response.url().endsWith('/data/camera-facts.json'));
    await page.goto('/visual-styleguide.html#camera-demo');
    const facts = await (await data).json();
    const stage = page.locator('#camStage');
    await expect(stage).toBeVisible();
    for (const key of ['dome', 'cube', 'glasses', 'pill', 'street', 'bullet']) {
      const camera = stage.locator(`button[data-key="${key}"]`).first();
      await expect(camera.locator('svg')).toHaveCount(1);
      await camera.press('Enter');
      if (key !== 'bullet') {
        const panel = stage.locator('.cam-half.show');
        await expect(panel).toBeVisible();
        const text = await panel.locator('.cam-fact__text').innerText();
        expect(facts[key].some(fact => text.startsWith(fact.text))).toBe(true);
        await panel.locator('.cam-fact__art').click();
      }
    }
    await expect(stage.locator('#camFinale')).toBeVisible();
    expect(await stage.locator('.btn-final').evaluateAll(links => links.map(link => link.pathname)))
      .toEqual(['/genealogy.html', '/projects/', '/references/']);
    await stage.locator('#camReset').click();
    await expect(stage).toHaveAttribute('data-cleared', '0');
    await expect(stage.locator('.cam-spot').first()).toBeVisible();
  });
});
