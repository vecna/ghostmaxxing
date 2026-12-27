import { test, expect } from '@playwright/test';

// Homepage story, shared About layout, camera example in the styleguide and
// the table of contents of the content pages.
//
// The things worth protecting here are the ones that would silently stop
// working: the principle must be the heading, before the tools, the carousel must open
// on the second card (the first test of a pattern), the page must never
// scroll sideways underneath it, and a card must not be reachable only by
// JavaScript.

test.describe('Ghostmaxxing homepage story', () => {
  test('explains the two weak points with the face check, between the story and the case', async ({ page }) => {
    await page.goto('/index.html');
    const section = page.locator('.home-checks');
    expect(await page.evaluate(() => {
      const order = [...document.querySelectorAll('main > section')].map(node => node.className.split(' ')[0]);
      return order.indexOf('home-checks') - order.indexOf('story');
    })).toBe(1);
    expect(await section.evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(255, 241, 207)');
    const box = await section.boundingBox();
    expect(box.width).toBe(await page.evaluate(() => document.documentElement.clientWidth));

    const mark = page.locator('#checksMark');
    const say = page.locator('#checksSay');
    await expect(mark).toHaveAttribute('data-detection', 'standard');
    await expect(mark).toHaveAttribute('data-status', 'matched');
    // The sentence and the description of the mark follow the choice.
    const choose = value => section.locator('label', { has: page.locator(`input[value="${value}"]`) }).click();
    const description = await mark.getAttribute('aria-label');
    const sentences = [await say.innerText()];
    const newSentence = async () => {
      await expect.poll(async () => sentences.includes(await say.innerText())).toBe(false);
      sentences.push(await say.innerText());
    };
    expect(await mark.locator('.gm-check__result').evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(255, 139, 130)');

    // The matching: the circle takes the colour of the choice.
    await choose('far');
    await expect(mark).toHaveAttribute('data-status', 'far');
    await newSentence();
    expect(await mark.locator('.gm-check__result').evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(134, 226, 178)');

    // The detection: the second try, with the keyboard.
    await section.locator('input[value="standard"]').focus();
    await page.keyboard.press('ArrowDown');
    await expect(mark).toHaveAttribute('data-detection', 'approximate');
    await expect(mark).not.toHaveAttribute('aria-label', description);
    await newSentence();

    // No face: no distance, thus the matching is off and the circle is empty.
    await choose('none');
    await expect(mark).toHaveAttribute('data-detection', 'none');
    await expect(mark).not.toHaveAttribute('data-status');
    await expect(page.locator('#checksResult')).toHaveJSProperty('disabled', true);
    await expect(page.locator('#checksResult input').first()).toBeDisabled();
    await newSentence();
    expect(await mark.locator('.gm-check__result').evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    expect(await mark.locator('.gm-check__pass').first().evaluate(node => getComputedStyle(node).backgroundImage)).toContain('repeating-linear-gradient');

    await choose('standard');
    await expect(page.locator('#checksResult input').first()).toBeEnabled();
    await expect(mark).toHaveAttribute('data-status', 'far');
    // The section gives the thresholds and no measured distance.
    expect((await section.innerText()).match(/\d\.\d+/g).every(number => ['0.60', '0.65', '0.05'].includes(number))).toBe(true);
    await expect(section.locator('a[href="/docs/understand/#limits"]')).toBeVisible();

    await page.setViewportSize({ width: 390, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await expect(mark).toBeVisible();
  });

  test('offers the three primary tools, Confidential Disclosure and the questions', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('header > .gm-site-cta')).toHaveAttribute('href', '/ghostyle-showroom.html');
    const rows = page.locator('.home-row');
    await expect(rows).toHaveCount(3);
    for (const [index, path] of ['/ghostyle-showroom.html', '/lab.html', '/docs/guides/localfuzzer.html'].entries()) {
      await expect(rows.nth(index).locator(`a[href="${path}"]`)).toBeVisible();
    }
    for (const address of [
      'https://raccontaci.nina.watch/#/submission?context=9c38a82e-5575-4083-8de5-f7cc132350d4',
      'https://sindacato.nina.watch/en/ghostati/report/',
    ]) {
      const link = page.locator(`.home-report a[href="${address}"]`);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /noreferrer/);
    }
    for (const link of await page.locator('.editorial-links a, .home-actions a').all()) {
      await expect(link).toHaveCSS('text-decoration-line', 'underline');
    }
    await expect(page.locator('#story-card-9 a[href="/research-false-positives.html"]')).toHaveCount(1);
    await expect(page.locator('.story__meter--lost .story__meter-reading')).toHaveCount(0);
  });

  test('states the principle first and keeps the sources on their own page', async ({ page }) => {
    await page.goto('/index.html');

    // The first screen: the principle, with no link.
    const intro = page.locator('.home-intro');
    // It is the heading of the page.
    const principle = intro.locator('h1');
    await expect(principle).toBeVisible();
    await expect(principle.locator('a')).toHaveCount(0);
    await expect(page.locator('main a[href^="/about.html"]')).toHaveCount(0);

    // Each claim about the hostile public space has a source on the page
    // about the problems of face recognition.
    const anchors = ['police', 'camera-glasses', 'lobbying'];
    for (const anchor of anchors) {
      await expect(page.locator(`.home-case a[href="/face-recognition-problems.html#${anchor}"]`)).toHaveCount(1);
    }
    await page.locator('.home-case a[href="/face-recognition-problems.html#police"]').click();
    await expect(page).toHaveURL(/face-recognition-problems\.html#police$/);
    for (const anchor of anchors) {
      await expect(page.locator(`#${anchor}`)).toBeVisible();
      await expect(page.locator(`#${anchor} li a`).first()).toBeVisible();
    }
  });

  test('gives the same painted part of the face in the strip and in the cards', async ({ page }) => {
    await page.goto('/index.html');
    const strip = page.locator('.home-comparison');
    const shares = (await strip.locator('figcaption span').allInnerTexts()).map(caption => caption.match(/\d+%/)[0]);
    expect(shares).toHaveLength(2);
    // The cards with the same pictures give the same numbers.
    await expect(page.locator('#story-card-5 .story__text')).toContainText(shares[0]);
    await expect(page.locator('#story-card-6 .story__text')).toContainText(shares[1]);
  });

  test('gives each question of the FAQ its own icon', async ({ page }) => {
    await page.goto('/index.html');
    const faq = page.locator('.home-faq');
    const icons = await faq.locator('summary img').evaluateAll((images) => images.map((image) => image.getAttribute('src')));
    expect(icons.length).toBeGreaterThan(0);
    await expect(faq.locator('details')).toHaveCount(icons.length);
    expect(new Set(icons).size).toBe(icons.length);
    await expect.poll(() => faq.locator('summary img').evaluateAll(
      (images) => images.every((image) => image.complete && image.naturalWidth > 0),
    )).toBe(true);
    const first = faq.locator('details').first();
    await first.locator('summary').click();
    await expect(first.locator('p')).toBeVisible();
    await expect(first.locator('a[href="/ghostyle-showroom.html"]')).toBeVisible();
  });

  test('offers the workshop row with or without a photograph', async ({ page }) => {
    await page.goto('/index.html');
    const row = page.locator('.home-workshop');
    await expect(row.locator('a[href="https://sindacato.nina.watch/en/blog/how-to-run-a-ghostati-workshop/"]')).toBeVisible();
    // A photograph is optional. If the figure is enabled, the file must exist.
    for (const image of await row.locator('img').all()) {
      await expect.poll(() => image.evaluate((element) => element.complete && element.naturalWidth > 0)).toBe(true);
      expect(await image.getAttribute('alt')).toBeTruthy();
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
    await expect(strip.locator('figcaption')).toHaveCount(3);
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

  test('opens on the second card and keeps every card in the document', async ({ page }) => {
    await page.goto('/index.html');

    const cards = page.locator('.story__card');
    await expect(cards).toHaveCount(10);
    await expect(page.locator('#story-card-context')).toHaveCount(0);

    // Card 2 is the one that carries the proposition for a reader who never
    // swipes, so landing on it is a behaviour, not a detail.
    const current = page.locator('.story__dot.is-current');
    await expect(current).toHaveCount(1);
    await expect(page.locator('.story__dot')).toHaveCount(10);
    const index = await page.locator('.story__dot').evaluateAll(
      (dots) => dots.findIndex((dot) => dot.classList.contains('is-current')),
    );
    expect(index).toBe(1);
    await expect(page.locator('#story-card-2')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.story__card[aria-current="true"]')).toHaveCount(1);

    // Check the physical scroll position as well as the controls: story-card-2
    // must actually occupy the centre, with story-card-1 behind it.
    await expect.poll(() => page.locator('#storyTrack').evaluate((track) => {
      const midpoint = track.getBoundingClientRect().left + track.clientWidth / 2;
      return Array.from(track.querySelectorAll('.story__card')).reduce((nearest, card) => {
        const box = card.getBoundingClientRect();
        const gap = Math.abs(box.left + box.width / 2 - midpoint);
        return gap < nearest.gap ? { id: card.id, gap } : nearest;
      }, { id: '', gap: Infinity }).id;
    })).toBe('story-card-2');

    // Every caption is real text, not baked into the image.
    for (const caption of await page.locator('.story__caption').all()) await expect(caption).not.toBeEmpty();
  });

  test('advances with the dots and the arrows', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');
    const dots = page.locator('.story__dot');

    await page.locator('.story__arrow[data-story-step="1"]').click();
    await expect(dots.nth(2)).toHaveClass(/is-current/);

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

  test('reopens on story-card-2 after a reload from another card', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');

    await page.locator('.story__dot').nth(6).click();
    await expect(page.locator('#story-card-7')).toHaveAttribute('aria-current', 'true');

    await page.reload();
    await expect(page.locator('#story-card-2')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.story__card[aria-current="true"]')).toHaveCount(1);
  });

  test('offers working links on the final card that the page has nowhere else', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const destinations = [
      '/ghostyle-player.html', '/docs/develop/ghostyle-authoring.html',
      '/docs/understand/', '/gallery.html',
    ];
    await page.goto('/index.html');
    // The header, the tool rows, the workshop row and the report section
    // already have the other links. The final card does not repeat them.
    for (const destination of destinations) {
      await expect(page.locator(`main a[href="${destination}"]`)).toHaveCount(1);
    }

    for (const destination of destinations) {
      await page.goto('/index.html');
      await page.locator('.story__dot').last().click();
      const finalCard = page.locator('.story__card').last();
      await expect(finalCard).toHaveAttribute('aria-current', 'true');
      await expect(finalCard.locator('.story__image')).toHaveCount(0);
      await expect(finalCard.locator('a')).toHaveCount(destinations.length);
      await finalCard.locator(`a[href="${destination}"]`).click();
      await expect(page).toHaveURL(destination);
    }
  });

  test('does not intercept an outreach link in a side preview', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');
    const destination = '/gallery.html';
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

      // The carousel opens on card 2. Its neighbouring cards remain visible
      // as narrow slices at the left and right edges of the track.
      await expect(dots.nth(1)).toHaveClass(/is-current/);
      await page.mouse.click(box.x + 4, box.y + 30);
      await expect(dots.nth(0)).toHaveClass(/is-current/);

      await page.mouse.click(box.x + box.width - 4, box.y + 30);
      await expect(dots.nth(1)).toHaveClass(/is-current/);

      await page.mouse.click(box.x + box.width - 4, box.y + 30);
      await expect(dots.nth(2)).toHaveClass(/is-current/);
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
    await expectCurrentCard(1);
    await expect(page.locator('body')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expectCurrentCard(2);
    await page.keyboard.press('ArrowRight');
    await expectCurrentCard(3);

    await page.keyboard.press('ArrowLeft');
    await expectCurrentCard(2);

    await track.focus();
    await page.keyboard.press('ArrowRight');
    await expectCurrentCard(3);

    // Keyboard navigation must keep working when a control owns the focus.
    const next = page.locator('.story__arrow[data-story-step="1"]');
    await next.focus();
    await page.keyboard.press('ArrowRight');
    await expectCurrentCard(4);

    await dots.nth(5).focus();
    await page.keyboard.press('ArrowLeft');
    await expectCurrentCard(3);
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
    await expect(page.locator('.story__card')).toHaveCount(10);
    await expect(page.locator('.story__outro a')).toHaveCount(4);
    // The controls are built by story.js and stay hidden without it, rather
    // than sitting there doing nothing.
    await expect(page.locator('#storyControls')).toBeHidden();
    await expect(page.locator('.story__track')).toBeVisible();
    await context.close();
  });
});

test.describe('About and the visual styleguide', () => {
  test('About shares the homepage typography and does not load the camera facts', async ({ page }) => {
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
    await page.goto('/about.html');
    // About describes the project. The sources about face recognition are on
    // their own page, and About links to it.
    await expect(page.locator('#abuses, #camera-glasses, #lobbying')).toHaveCount(0);
    await expect(page.locator('main a[href="/face-recognition-problems.html"]').first()).toBeVisible();
    await expect(page.locator('#camStage, template[id^="camtpl-"]')).toHaveCount(0);
    expect(requests).not.toContain('/data/camera-facts.json');
    expect(requests).not.toContain('/pages-js/camera-stage.js');
    expect(await textStyle(page.locator('h1'))).toEqual(heading);
    expect(await textStyle(page.locator('main p').first())).toEqual(body);
    for (const selector of ['main strong', 'main figcaption', '#who a']) {
      await expect(page.locator(selector).first()).toHaveCSS('color', body.color);
    }
    await expect(page.locator('#who a').first()).toHaveCSS('text-decoration-line', 'underline');
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });

  test('About has the Confidential Disclosure node on a cream band', async ({ page }) => {
    await page.goto('/index.html');
    const button = locator => locator.evaluate(element => {
      const { backgroundColor, color, padding, borderRadius } = getComputedStyle(element);
      return { backgroundColor, color, padding, borderRadius };
    });
    const homepageButton = await button(page.locator('.home-report-link'));
    await page.goto('/about.html');
    const node = page.locator('#confidential-disclosure');
    await expect(node).toHaveCSS('background-color', 'rgb(255, 241, 207)');
    expect(await button(node.locator('.home-report-link'))).toEqual(homepageButton);
    await expect(node.locator('a[href="https://sindacato.nina.watch/en/ghostati/report/"]')).toBeVisible();
    // The letter is a small picture beside the text, or above it on a phone.
    for (const [width, share] of [[1280, 0.3], [390, 0.4]]) {
      await page.setViewportSize({ width, height: 800 });
      expect((await node.locator('svg').boundingBox()).width).toBeLessThan(width * share);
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

test.describe('Table of contents on the content pages', () => {
  for (const path of ['/data-protection.html', '/face-recognition-problems.html']) {
    test(`${path} has its contents in the right column`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(path);
      const aside = page.locator('.content-page__aside');
      const targets = await aside.locator('nav a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
      expect(targets.length).toBeGreaterThanOrEqual(4);
      // Each entry goes to a section of this page, in the order of the page.
      const sections = await page.locator('.content-page__body section[id]').evaluateAll(
        (elements) => elements.map((element) => `#${element.id}`),
      );
      expect(targets).toEqual(sections);
      const article = await page.locator('.content-page__body').boundingBox();
      const box = await aside.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(article.x + article.width);
      await aside.locator('nav a').last().click();
      await expect(page.locator(targets[targets.length - 1])).toBeInViewport();
      for (const width of [320, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
    });
  }

  test('problems page links to related resources', async ({ page }) => {
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/face-recognition-problems.html');
      const cards = page.locator('#related-resources .resource-card');
      await expect(cards).toHaveCount(2);
      for (const [index, path] of ['/projects/', '/references/'].entries()) {
        await expect(cards.nth(index)).toBeVisible();
        await expect(cards.nth(index)).toHaveAttribute('href', path);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    for (const path of ['/projects/', '/references/']) {
      await page.goto('/face-recognition-problems.html');
      await page.locator(`#related-resources a[href="${path}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
    }
  });
});
