#!/usr/bin/env node
'use strict';

/**
 * @module slides-build
 * @description
 * Build a slide deck: slides/<name>.md becomes slides/<name>.html.
 *
 * The page uses the copy of reveal.js in slides/vendor/reveal/. It makes no
 * request to a third party. The Markdown is put in the page as text, and the
 * Markdown plugin of reveal.js changes it into slides in the browser.
 *
 * Usage:
 *   node scripts-dev/slides-build.cjs            build each slides/*.md
 *   node scripts-dev/slides-build.cjs 40c3       build slides/40c3.md
 *   node scripts-dev/slides-build.cjs --check    fail if a built page is old
 *
 * The format of the Markdown file is in slides/FOLDER-DESCRIPTION.md.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SLIDES_DIR = path.join(ROOT, 'slides');
const TEMPLATE = path.join(SLIDES_DIR, 'template.html');

/** The ground of a slide, from the class of the slide. The values are tokens of styles/tokens.css. */
const GROUNDS = {
   dark: '#072e26',
   night: '#061f1a',
   cream: '#fff1cf',
   ink: '#0a0a08',
};

/**
 * Reads the front matter: lines "key: value" between two lines of "---" at
 * the start of the file.
 * @param {string} source Text of the Markdown file.
 * @returns {{meta: Object<string, string>, body: string}}
 */
function readFrontMatter(source) {
   const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(source);
   if (!match) return { meta: {}, body: source };
   const meta = {};
   for (const line of match[1].split(/\r?\n/)) {
      const pair = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
      if (pair) meta[pair[1]] = pair[2].trim();
   }
   return { meta, body: source.slice(match[0].length) };
}

/**
 * Replaces each line "<!-- include: path -->" with the text of the file.
 * The path is relative to slides/. Blank lines are removed, because a blank
 * line ends an HTML block in Markdown.
 * @param {string} body Markdown text.
 * @param {string} deckFile Name of the deck, for the error message.
 * @returns {string}
 */
function resolveIncludes(body, deckFile) {
   return body.replace(/^[ \t]*<!--\s*include:\s*(\S+)\s*-->[ \t]*$/gm, (line, relPath) => {
      const file = path.resolve(SLIDES_DIR, relPath);
      if (!file.startsWith(SLIDES_DIR + path.sep)) {
         throw new Error(`${deckFile}: the include "${relPath}" is not in slides/.`);
      }
      if (!fs.existsSync(file)) throw new Error(`${deckFile}: the include "${relPath}" does not exist.`);
      return fs
         .readFileSync(file, 'utf8')
         .replace(/<\?xml[^>]*\?>/g, '')
         .replace(/<!--[\s\S]*?-->/g, '')
         .split(/\r?\n/)
         .filter((textLine) => textLine.trim() !== '')
         .join('\n');
   });
}

/**
 * Adds the ground colour to each slide that has a class of GROUNDS:
 * "<!-- .slide: class="dark" -->" gets data-background-color.
 * @param {string} body Markdown text.
 * @returns {string}
 */
function addGrounds(body) {
   return body.replace(/<!--\s*\.slide:([^>]*?)-->/g, (comment, attributes) => {
      if (/data-background-color=/.test(attributes)) return comment;
      const classMatch = /class="([^"]*)"/.exec(attributes);
      if (!classMatch) return comment;
      const ground = classMatch[1].split(/\s+/).find((name) => GROUNDS[name]);
      if (!ground) return comment;
      return `<!-- .slide:${attributes.replace(/\s+$/, '')} data-background-color="${GROUNDS[ground]}" -->`;
   });
}

/**
 * Lists the local files that the deck names in src="" and in ![](), and
 * that do not exist.
 * @param {string} body Markdown text, after the includes.
 * @returns {string[]}
 */
function findMissingFiles(body) {
   const missing = new Set();
   const patterns = [/\bsrc="([^"]+)"/g, /!\[[^\]]*\]\(([^)\s]+)/g, /\bposter="([^"]+)"/g];
   for (const pattern of patterns) {
      for (const match of body.matchAll(pattern)) {
         const ref = match[1];
         if (/^(https?:|data:|#)/.test(ref)) continue;
         const file = path.resolve(SLIDES_DIR, ref.split(/[?#]/)[0]);
         if (!fs.existsSync(file)) missing.add(ref);
      }
   }
   return [...missing];
}

function escapeHtml(text) {
   return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Builds the text of the HTML page of one deck.
 * @param {string} name Name of the deck: slides/<name>.md.
 * @returns {{html: string, slides: number, missing: string[]}}
 */
function renderDeck(name) {
   const sourceFile = path.join(SLIDES_DIR, `${name}.md`);
   const { meta, body } = readFrontMatter(fs.readFileSync(sourceFile, 'utf8'));
   for (const key of ['title', 'description']) {
      if (!meta[key]) throw new Error(`${name}.md: the front matter has no "${key}".`);
   }
   const markdown = addGrounds(resolveIncludes(body, `${name}.md`));
   const missing = findMissingFiles(markdown);
   const slides = markdown.split(/^\r?\n---\r?\n|^\r?\n--\r?\n/m).length;

   const values = {
      TITLE: escapeHtml(meta.title),
      DESCRIPTION: escapeHtml(meta.description),
      LANG: escapeHtml(meta.lang || 'en'),
      CANONICAL: escapeHtml(meta.canonical || `https://ghostmaxxing.vecna.eu/slides/${name}.html`),
      FOOTER: escapeHtml(meta.footer || meta.title),
      // A textarea has no elements inside: only "&" and "<" need an escape.
      MARKDOWN: markdown.replace(/&/g, '&amp;').replace(/</g, '&lt;'),
   };
   const html = fs
      .readFileSync(TEMPLATE, 'utf8')
      .replace(/\{\{(\w+)\}\}/g, (token, key) => (key in values ? values[key] : token));
   return { html, slides, missing };
}

function listDecks() {
   return fs
      .readdirSync(SLIDES_DIR)
      .filter((file) => file.endsWith('.md') && file !== 'FOLDER-DESCRIPTION.md')
      .map((file) => file.slice(0, -3))
      .sort();
}

function main() {
   const args = process.argv.slice(2);
   const check = args.includes('--check');
   const names = args.filter((arg) => !arg.startsWith('--'));
   const decks = names.length ? names : listDecks();
   let failed = false;

   for (const name of decks) {
      const { html, slides, missing } = renderDeck(name);
      const target = path.join(SLIDES_DIR, `${name}.html`);
      for (const ref of missing) {
         process.stderr.write(`[slides] ${name}.md names a file that does not exist: ${ref}\n`);
         failed = true;
      }
      if (check) {
         const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
         if (current !== html) {
            process.stderr.write(`[slides] slides/${name}.html is old. Run: npm run slides\n`);
            failed = true;
         }
         continue;
      }
      fs.writeFileSync(target, html, 'utf8');
      process.stdout.write(`[slides] slides/${name}.html: ${slides} slides\n`);
   }
   if (failed) process.exit(1);
}

if (require.main === module) main();

module.exports = { readFrontMatter, resolveIncludes, addGrounds, findMissingFiles, renderDeck };
