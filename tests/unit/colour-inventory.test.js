import { describe, expect, test } from 'vitest';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const inventory = require('../../scripts-dev/colour-inventory.cjs');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const record = () => ({ literals: {}, written: {}, keywords: {}, otherFunctions: {}, defines: {}, uses: {} });

function tableData(html, name) {
  const start = html.indexOf(`<!-- ${name}:start`);
  const end = html.indexOf(`<!-- ${name}:end -->`, start);
  if (start < 0 || end < 0) throw new Error(`Missing ${name} section`);
  const page = new DOMParser().parseFromString(html.slice(start, end), 'text/html');
  return [...page.querySelectorAll('table')].map(table =>
    [...table.querySelectorAll('tr')].map(row =>
      [...row.children].map(cell => ({
        tag: cell.tagName,
        number: /^\d+$/.test(cell.textContent.trim()) ? Number(cell.textContent.trim()) : null,
        codes: [...cell.querySelectorAll('code')].map(code => code.textContent),
        images: [...cell.querySelectorAll('img')].map(image => image.getAttribute('src')),
        colours: [...cell.querySelectorAll('.sg-chip i')].map(chip => chip.style.background),
      })),
    ),
  );
}

describe('colour inventory: reading', () => {
  test('writes each form of a colour as one value', () => {
    expect(inventory.normaliseHex('#FFF')).toBe('#ffffff');
    expect(inventory.normaliseHex('#000b')).toBe('#000000bb');
    expect(inventory.normaliseHex('#F26A1BFF')).toBe('#f26a1b');
    expect(inventory.normaliseFunction('rgb', '242, 106, 27')).toBe('#f26a1b');
    expect(inventory.normaliseFunction('rgba', '10, 10, 8, 0.26')).toBe('#0a0a0842');
    expect(inventory.normaliseFunction('rgb', '255 241 207 / 40%')).toBe('#fff1cf66');
    expect(inventory.normaliseFunction('hsl', '0, 100%, 50%')).toBe('#ff0000');
    expect(inventory.normaliseFunction('rgb', 'r, g, b')).toBeNull();
  });

  test('reads declarations of CSS, not selectors or comments', () => {
    const out = record();
    inventory.scanCss(out, `/* the old orange was #fd5503 */
      #add .x { color: #abc; background: rgba(0, 0, 0, .5); border-color: var(--gm-ink); font: 700 1rem red-hat; }
      .y { --local: white; fill: currentColor; }`);
    expect(Object.keys(out.literals).sort()).toEqual(['#00000080', '#aabbcc', '#ffffff']);
    expect(out.uses).toEqual({ '--gm-ink': 1 });
    expect(out.defines).toEqual({ '--local': 'white' });
    expect(out.keywords).toEqual({ currentcolor: 1 });
  });

  test('reads style elements, style attributes and colour attributes of markup', () => {
    const out = record();
    inventory.scanMarkup(out, `<a href="/page.html#face">x</a><!-- #123456 -->
      <style>p { color: #0a0a08 }</style>
      <rect fill="#F0C24A" style="stroke: #072e26"/>&#9731;`);
    expect(Object.keys(out.literals).sort()).toEqual(['#072e26', '#0a0a08', '#f0c24a']);
  });

  test('reads strings of JavaScript, not comments or selectors', () => {
    const out = record();
    inventory.scanJs(out, `// #111111 is not a use
      const el = document.querySelector('#face');
      ctx.fillStyle = '#86e2b2'; ctx.strokeStyle = "rgba(255, 241, 207, 0.12)"; ctx.fillStyle = 'white';
      el.style.setProperty('--reading', 1);`);
    expect(Object.keys(out.literals).sort()).toEqual(['#86e2b2', '#fff1cf1f', '#ffffff']);
    expect(out.defines).toEqual({ '--reading': '(set by JavaScript)' });
  });

  test('measures the difference between two colours', () => {
    expect(inventory.distance('#072e26', '#072e26')).toBe(0);
    expect(inventory.distance('#072e26', '#0a2b23')).toBeLessThan(2);
    expect(inventory.distance('#000000', '#ffffff')).toBeGreaterThan(99);
  });
});

describe('colour inventory: repository', () => {
  const built = inventory.build();

  test('compares table data without depending on explanatory words', () => {
    const section = (label, count, file) => `<!-- colour-inventory:start -->
      <table><tr><th>${label}</th><td>${count}</td><td><code>${file}</code></td></tr></table>
      <!-- colour-inventory:end -->`;
    const original = tableData(section('Files', 2, 'styles/a.css'), 'colour-inventory');
    expect(tableData(section('Sources', 2, 'styles/a.css'), 'colour-inventory')).toEqual(original);
    expect(tableData(section('Files', 3, 'styles/a.css'), 'colour-inventory')).not.toEqual(original);
    expect(tableData(section('Files', 2, 'styles/b.css'), 'colour-inventory')).not.toEqual(original);
  });

  test('the inventory and styleguide contain the current colour and illustration data', () => {
    const json = fs.readFileSync(path.join(ROOT, 'styles/colour-inventory.json'), 'utf8');
    const saved = JSON.parse(json);
    const actual = JSON.parse(JSON.stringify(built));
    delete saved.about;
    delete actual.about;
    delete saved.scannedFiles;
    delete actual.scannedFiles;
    expect(saved, 'run: npm run colours:inventory').toEqual(actual);
    const guide = fs.readFileSync(path.join(ROOT, 'visual-styleguide.html'), 'utf8');
    expect(tableData(guide, 'colour-inventory')).toEqual(tableData(inventory.renderColours(built), 'colour-inventory'));
    expect(tableData(guide, 'illustration-census')).toEqual(tableData(inventory.renderIllustrations(built), 'illustration-census'));
  });

  test('each tool has its files, and each custom property of a tool has a definition', () => {
    const tools = built.groups.filter(group => group.kind === 'tool');
    expect(tools.map(group => group.name)).toEqual(['Makeup Lab', 'Makeup Inspector', 'Video Analyser',
      'Ghostyle Showroom', 'Ghostyle Editor', 'Ghostyle Transfer', 'Ghostyle Projector', 'Saved Faces', 'Ghostyle Fuzzer', 'Browser extension']);
    for (const tool of tools) {
      expect(tool.totals.files, tool.name).toBeGreaterThan(0);
      expect(tool.notDefinedForThisGroup, tool.name).toEqual([]);
      expect(tool.notDefinedInTheRepository, tool.name).toEqual([]);
    }
  });

  test('tokens.css is the only file in styles/ that defines a --gm-* token', () => {
    for (const group of built.groups) {
      for (const [file, data] of Object.entries(group.files)) {
        if (!file.startsWith('styles/')) continue;
        expect(Object.keys(data.defines).filter(name => name.startsWith('--gm-')), file).toEqual([]);
      }
    }
  });
});
