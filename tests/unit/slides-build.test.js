import { describe, expect, test, vi } from 'vitest';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const {
  readFrontMatter,
  resolveIncludes,
  addGrounds,
  findMissingFiles,
  renderDeck,
} = require('../../scripts-dev/slides-build.cjs');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SLIDES = path.join(ROOT, 'slides');

/** The names of the decks: each Markdown file of slides/ that is not the folder description. */
function decks() {
  return fs
    .readdirSync(SLIDES)
    .filter((file) => file.endsWith('.md') && file !== 'FOLDER-DESCRIPTION.md')
    .map((file) => file.slice(0, -3));
}

describe('slides-build', () => {
  test('reads the front matter and keeps the Markdown after it', () => {
    const { meta, body } = readFrontMatter('---\ntitle: A deck\ndescription: One sentence\n---\n\n## First slide\n');
    expect(meta).toEqual({ title: 'A deck', description: 'One sentence' });
    expect(body).toBe('\n## First slide\n');
  });

  test('a file without front matter has no metadata', () => {
    expect(readFrontMatter('## First slide\n')).toEqual({ meta: {}, body: '## First slide\n' });
  });

  test('a slide with a ground class gets the colour of the ground', () => {
    expect(addGrounds('<!-- .slide: class="deep dark" -->')).toBe(
      '<!-- .slide: class="deep dark" data-background-color="#072e26" -->'
    );
    expect(addGrounds('<!-- .slide: class="cream" data-section="Why" -->')).toContain('data-background-color="#fff1cf"');
  });

  test('a slide without a ground class, or with its own colour, does not change', () => {
    for (const comment of [
      '<!-- .slide: class="statement" -->',
      '<!-- .slide: data-section="Why" -->',
      '<!-- .slide: class="dark" data-background-color="#000000" -->',
    ]) {
      expect(addGrounds(comment)).toBe(comment);
    }
  });

  test('an include puts the file in the Markdown, without empty lines and comments', () => {
    const figure = fs.readdirSync(path.join(SLIDES, '40c3', 'figures')).find((file) => file.endsWith('.svg'));
    const text = resolveIncludes(`before\n<!-- include: 40c3/figures/${figure} -->\nafter`, 'test.md');
    expect(text).toMatch(/^before\n<svg[\s\S]*<\/svg>\nafter$/);
    expect(text).not.toMatch(/\n\s*\n/);
    expect(text).not.toContain('<!--');
  });

  test('an include outside slides/, or of a file that does not exist, is an error', () => {
    expect(() => resolveIncludes('<!-- include: ../package.json -->', 'test.md')).toThrow(/not in slides/);
    expect(() => resolveIncludes('<!-- include: 40c3/figures/no-such-file.svg -->', 'test.md')).toThrow(/does not exist/);
  });

  test('finds a local picture that does not exist, and ignores a link to a site', () => {
    const missing = findMissingFiles(
      '<img src="40c3/no-such-picture.jpg" alt=""> ![x](40c3/no-such-photo.png) <img src="https://example.org/a.png" alt="">'
    );
    expect(missing).toEqual(['40c3/no-such-picture.jpg', '40c3/no-such-photo.png']);
  });

  test.each(decks())('the deck %s names only files that exist', (name) => {
    const { slides, missing } = renderDeck(name);
    expect(missing).toEqual([]);
    expect(slides).toBeGreaterThan(1);
  });

  test.each([
    '## First & <second>\n\nNote:\nSpeaker notes\n',
    '## Changed text\n\nNote:\nChanged notes\n',
    '## Changed text without notes\n',
  ])('the builder embeds Markdown as text, including optional notes', (body) => {
    const sourceFile = path.join(SLIDES, 'test-deck.md');
    const readFile = fs.readFileSync;
    const spy = vi.spyOn(fs, 'readFileSync').mockImplementation((file, ...args) =>
      file === sourceFile ? `---\ntitle: Test\ndescription: Test deck\n---\n${body}` : readFile(file, ...args)
    );
    try {
      const { html } = renderDeck('test-deck');
      const document = new JSDOM(html).window.document;
      expect(document.querySelector('section[data-markdown] textarea[data-template]')?.value.trim()).toBe(body.trim());
    } finally {
      spy.mockRestore();
    }
  });

  test.each(decks())('the generated and built pages of %s have the slide structure and local resources', (name) => {
    const pages = [renderDeck(name).html, fs.readFileSync(path.join(SLIDES, `${name}.html`), 'utf8')];
    for (const html of pages) {
      const document = new JSDOM(html).window.document;
      expect(document.documentElement.lang).toBeTruthy();
      expect(document.title.trim()).toBeTruthy();
      expect(document.querySelector('meta[name="description"]')?.content.trim()).toBeTruthy();
      const section = document.querySelector('.reveal > .slides > section[data-markdown]');
      expect(section).not.toBeNull();
      expect(section.getAttribute('data-separator')).toBe('^\\r?\\n---\\r?\\n$');
      expect(section.getAttribute('data-separator-vertical')).toBe('^\\r?\\n--\\r?\\n$');
      expect(section.getAttribute('data-separator-notes')).toBe('^Note:');
      const markdown = section.querySelector('textarea[data-template]')?.value;
      expect(markdown?.trim()).toBeTruthy();
      expect(findMissingFiles(markdown)).toEqual([]);
      for (const id of ['gmPagerNumber', 'gmPagerTotal', 'gmPagerSection', 'gmPagerMore']) {
        expect(document.getElementById(id)).not.toBeNull();
      }
      for (const src of ['vendor/reveal/reveal.js', 'vendor/reveal/markdown.js', 'vendor/reveal/notes.js', 'slides.js']) {
        expect(document.querySelector(`script[src="${src}"]`)).not.toBeNull();
      }
      for (const href of ['vendor/reveal/reset.css', 'vendor/reveal/reveal.css', 'slides.css']) {
        expect(document.querySelector(`link[rel="stylesheet"][href="${href}"]`)).not.toBeNull();
      }
      for (const element of document.querySelectorAll('script[src], link[rel="stylesheet"][href], link[rel="icon"][href], img[src]')) {
        const ref = element.getAttribute('src') || element.getAttribute('href');
        expect(fs.existsSync(path.resolve(SLIDES, ref.split(/[?#]/)[0]))).toBe(true);
      }
    }
  });

  test.each(decks())('the built page of %s loads no file from a third party', (name) => {
    const html = fs.readFileSync(path.join(SLIDES, `${name}.html`), 'utf8');
    const head = html.slice(0, html.indexOf('<textarea'));
    const tail = html.slice(html.indexOf('</textarea>'));
    for (const part of [head, tail]) {
      expect(part).not.toMatch(/<(?:script|link|img)[^>]*(?:src|href)="https?:\/\/(?!ghostmaxxing\.vecna\.eu)/);
    }
    const markdown = html.slice(html.indexOf('<textarea'), html.indexOf('</textarea>'));
    expect(markdown).not.toMatch(/src="https?:/);
    expect(markdown).not.toMatch(/url\(\s*["']?https?:/);
  });

  test.each(decks())('each link of %s opens a new tab, and a local link has its file', (name) => {
    const markdown = fs.readFileSync(path.join(SLIDES, `${name}.md`), 'utf8');
    const links = [...markdown.matchAll(/<a\b([^>]*)>/g)].map((match) => match[1]);
    const documentationPages = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs-src', 'en', 'pages.json'), 'utf8')).map((page) => page.output);
    for (const attributes of links) {
      // The speaker must not lose the deck with one click on a link.
      expect(attributes).toContain('target="_blank"');
      expect(attributes).toContain('rel="noopener noreferrer"');
      const href = /href="([^"]+)"/.exec(attributes)?.[1] ?? '';
      expect(href).not.toBe('');
      if (/^https?:/.test(href)) continue;
      // A page of the documentation is a built file (npm run docs:functional):
      // the list of the pages says if it exists.
      const target = path.relative(ROOT, path.join(SLIDES, href.split('#')[0])).split(path.sep).join('/');
      if (target.startsWith('docs/')) {
        expect(documentationPages).toContain(target);
      } else {
        expect(fs.existsSync(path.join(ROOT, target))).toBe(true);
      }
    }
  });
});
