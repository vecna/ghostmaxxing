import { describe, expect, test } from 'vitest';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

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

  test.each(decks())('the deck %s names only files that exist, and its built page is current', (name) => {
    const { html, slides, missing } = renderDeck(name);
    expect(missing).toEqual([]);
    expect(slides).toBeGreaterThan(1);
    expect(fs.readFileSync(path.join(SLIDES, `${name}.html`), 'utf8')).toBe(html);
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
