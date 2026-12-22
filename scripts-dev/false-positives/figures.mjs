/**
 * @module false-positives/figures
 * @description
 * The figures of the false-positive page, as SVG text. Pure functions: each
 * one takes numbers from results.json and returns one `<svg>` element.
 *
 * The colours are fixed for each thing, on the cream surface of the page:
 * own distance, other distance, and ink for the Ghostyles. The line tells one
 * Ghostyle from the other: solid, dashed, dotted, in the order of
 * results.ghostyles. The colours are the tokens of styles/tokens.css. "No face
 * found" has the no-face stripes. Text uses the text colours of the site, not
 * the colour of a series.
 */

import { noFaceSvgPattern } from '../../lab-js/no-face.mjs';

export const COLOURS = {
   surface: 'var(--gm-cream)',
   text: 'var(--gm-text)',
   muted: 'var(--gm-muted)',
   grid: 'var(--gm-border)',
   own: 'var(--gm-green-soft)',
   other: 'var(--gm-bg-deep)',
   ghostyle: 'var(--gm-ink)',
   noMatch: 'var(--gm-tool-faint)',
   /** In a figure. In the page, the token --gm-no-face-fine. */
   noFace: 'url(#fp-no-face)',
};

/** The line of each Ghostyle, as `stroke-dasharray`: solid, dashed, dotted. */
export const GHOSTYLE_DASHES = ['none', '7 4', '2 3.5'];

const W = 720;

export function escapeXml(text) {
   return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const n = (v, digits = 1) => Number(v.toFixed(digits));
export const percent = (v, digits = 1) => (v === null || v === undefined ? 'n/a' : `${(v * 100).toFixed(digits)} %`);

function svg(height, label, body) {
   return `<svg class="fp-figure" viewBox="0 0 ${W} ${height}" role="img" aria-label="${escapeXml(label)}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

function text(x, y, content, { anchor = 'start', cls = 'fp-t', extra = '' } = {}) {
   return `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" class="${cls}"${extra}>${escapeXml(content)}</text>`;
}

const dashed = (dash) => (dash && dash !== 'none' ? ` stroke-dasharray="${dash}"` : '');

/** A square for each item. An item with a `dash` has a sample of its line. */
function legend(items, x, y) {
   let cursor = x;
   return items.map((item) => {
      if (item.dash) {
         const line = `<line x1="${n(cursor)}" x2="${n(cursor + 22)}" y1="${y - 3}" y2="${y - 3}" stroke="${item.colour}" stroke-width="2"${dashed(item.dash)}/>${text(cursor + 28, y + 1, item.name, { cls: 'fp-t fp-legend' })}`;
         cursor += 36 + item.name.length * 6.2;
         return line;
      }
      const part = `<rect x="${cursor}" y="${y - 9}" width="12" height="12" rx="2" fill="${item.colour}"${item.opacity ? ` fill-opacity="${item.opacity}"` : ''}/>${text(cursor + 18, y + 1, item.name, { cls: 'fp-t fp-legend' })}`;
      cursor += 30 + item.name.length * 6.6;
      return part;
   }).join('');
}

/** Dashed reference line for a threshold, with its label at the top. */
function thresholdLine(x, top, bottom, label) {
   return `<line x1="${n(x)}" x2="${n(x)}" y1="${top}" y2="${bottom}" stroke="${COLOURS.muted}" stroke-width="1.5" stroke-dasharray="6 4"/>${text(x + 5, top + 10, label, { cls: 'fp-t fp-small' })}`;
}

/**
 * Distance histograms on one axis. Each series is shown as a share of its own
 * total, because the series have very different sizes.
 *
 * @param {{name: string, colour: string, dash?: string, bins: number[]}[]} series
 * @param {{min: number, max: number, step: number}} spec
 * @param {{label: string, threshold: number, xMax: number, height: number, thresholdLabel: string}} options
 */
export function distanceHistogram(series, spec, { label, threshold = 0.6, xMax = 1.2, height = 280, thresholdLabel = 'match threshold 0.60' }) {
   const m = { l: 52, r: 16, t: 34, b: 44 };
   const pw = W - m.l - m.r;
   const ph = height - m.t - m.b;
   const count = Math.round((xMax - spec.min) / spec.step);
   const shares = series.map((s) => {
      const total = s.bins.reduce((a, b) => a + b, 0) || 1;
      return s.bins.slice(0, count).map((b) => b / total);
   });
   const top = Math.max(0.05, ...shares.flat());
   const yMax = Math.ceil(top * 20) / 20;
   const x = (v) => m.l + ((v - spec.min) / (xMax - spec.min)) * pw;
   const y = (v) => m.t + ph - (v / yMax) * ph;
   let body = '';
   for (let k = 0; k <= 4; k += 1) {
      const v = (yMax / 4) * k;
      body += `<line x1="${m.l}" x2="${W - m.r}" y1="${n(y(v))}" y2="${n(y(v))}" stroke="${COLOURS.grid}" stroke-width="1"/>${text(m.l - 8, y(v) + 4, `${n(v * 100, 1)} %`, { anchor: 'end', cls: 'fp-t fp-small' })}`;
   }
   for (let v = 0; v <= xMax + 1e-9; v += 0.2) body += text(x(v), height - m.b + 18, v.toFixed(1), { anchor: 'middle', cls: 'fp-t fp-small' });
   body += text(m.l + pw / 2, height - 6, 'distance between two descriptors', { anchor: 'middle', cls: 'fp-t fp-small' });
   shares.forEach((list, s) => {
      let d = `M${n(x(spec.min))} ${n(y(0))}`;
      list.forEach((v, i) => { d += ` L${n(x(spec.min + i * spec.step))} ${n(y(v))} L${n(x(spec.min + (i + 1) * spec.step))} ${n(y(v))}`; });
      d += ` L${n(x(spec.min + list.length * spec.step))} ${n(y(0))}`;
      body += `<path d="${d} Z" fill="${series[s].colour}" fill-opacity="0.12"/><path d="${d}" fill="none" stroke="${series[s].colour}" stroke-width="2" stroke-linejoin="round"${dashed(series[s].dash)}/>`;
   });
   body += thresholdLine(x(threshold), m.t - 6, m.t + ph, thresholdLabel);
   body += legend(series.map((s) => ({ name: s.name, colour: s.colour, dash: s.dash })), m.l, 14);
   return svg(height, label, body);
}

/**
 * One horizontal bar for each row, split into the four results of a search.
 *
 * @param {{name: string, share: {correct: number, wrongPerson: number, noMatch: number, noFace: number}}[]} rows
 */
export function outcomeBars(rows, { label }) {
   const parts = [
      { key: 'correct', name: 'correct person', colour: COLOURS.own },
      { key: 'wrongPerson', name: 'wrong person', colour: COLOURS.other },
      { key: 'noMatch', name: 'no match', colour: COLOURS.noMatch },
      { key: 'noFace', name: 'no face found', colour: COLOURS.noFace },
   ];
   const m = { l: 230, r: 16, t: 36 };
   const rowH = 38;
   const pw = W - m.l - m.r;
   const height = m.t + rows.length * rowH + 26;
   let body = `<defs>${noFaceSvgPattern('fp-no-face', 4)}</defs>${legend(parts, m.l, 14)}`;
   rows.forEach((row, r) => {
      const y0 = m.t + r * rowH;
      body += text(m.l - 12, y0 + 16, row.name, { anchor: 'end' });
      let cursor = m.l;
      for (const part of parts) {
         const share = row.share[part.key] || 0;
         const w = share * pw;
         if (w > 0) {
            body += `<rect x="${n(cursor + 1)}" y="${y0}" width="${n(Math.max(0.5, w - 2))}" height="24" rx="2" fill="${part.colour}"><title>${escapeXml(`${row.name}: ${part.name} ${percent(share)}`)}</title></rect>`;
            if (w > 52) body += text(cursor + w / 2, y0 + 16, percent(share), { anchor: 'middle', cls: `fp-t fp-small ${{ correct: 'fp-on-dark', noFace: 'fp-on-stripes' }[part.key] || 'fp-on-mid'}` });
         }
         cursor += w;
      }
   });
   [0, 0.25, 0.5, 0.75, 1].forEach((v) => { body += text(m.l + v * pw, height - 6, `${v * 100} %`, { anchor: v === 0 ? 'start' : v === 1 ? 'end' : 'middle', cls: 'fp-t fp-small' }); });
   return svg(height, label, body);
}

/**
 * The poses as a 3 × 3 grid of tiles, in the place where the person looks.
 * The fill is one hue: a darker tile is a larger distance.
 *
 * @param {Record<string, {value: ?number, note: string}>} cells Keys are pose keys; `front` is the centre.
 */
export function poseGrid(cells, { label, caption, max }) {
   const layout = [['up-left', 'up', 'up-right'], ['left', 'front', 'right'], ['down-left', 'down', 'down-right']];
   const size = 96;
   const gap = 4;
   const x0 = (W - 3 * size - 2 * gap) / 2;
   const height = 3 * size + 2 * gap + 34;
   let body = '';
   layout.forEach((row, r) => row.forEach((key, c) => {
      const cell = cells[key];
      const x = x0 + c * (size + gap);
      const y = r * (size + gap);
      const share = cell && cell.value !== null ? Math.min(1, cell.value / max) : 0;
      const dark = share > 0.55;
      body += `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="4" fill="${COLOURS.own}" fill-opacity="${n(0.08 + share * 0.85, 2)}"><title>${escapeXml(`${key}: ${cell ? cell.note : 'no value'}`)}</title></rect>`;
      body += text(x + size / 2, y + size / 2 + 2, cell && cell.value !== null ? cell.value.toFixed(2) : '0', { anchor: 'middle', cls: `fp-t fp-tile ${dark ? 'fp-on-dark' : ''}` });
      body += text(x + size / 2, y + size / 2 + 22, key === 'front' ? 'template' : key, { anchor: 'middle', cls: `fp-t fp-small ${dark ? 'fp-on-dark' : ''}` });
   }));
   body += text(W / 2, height - 8, caption, { anchor: 'middle', cls: 'fp-t fp-small' });
   return svg(height, label, body);
}

/**
 * Probability of one false match or more in one search, for each gallery size.
 *
 * @param {{name: string, values: {size: number, value: ?number}[], dashed: boolean}[]} lines Ordered from the highest threshold.
 */
export function gallerySizeChart(lines, { label }) {
   const m = { l: 52, r: 150, t: 16, b: 44 };
   const height = 300;
   const pw = W - m.l - m.r;
   const ph = height - m.t - m.b;
   const sizes = lines[0].values.map((v) => v.size);
   const lx = (size) => m.l + ((Math.log10(size) - Math.log10(sizes[0])) / (Math.log10(sizes[sizes.length - 1]) - Math.log10(sizes[0]))) * pw;
   const y = (v) => m.t + ph - v * ph;
   let body = '';
   [0, 0.25, 0.5, 0.75, 1].forEach((v) => { body += `<line x1="${m.l}" x2="${m.l + pw}" y1="${n(y(v))}" y2="${n(y(v))}" stroke="${COLOURS.grid}" stroke-width="1"/>${text(m.l - 8, y(v) + 4, `${v * 100} %`, { anchor: 'end', cls: 'fp-t fp-small' })}`; });
   sizes.forEach((size) => { body += text(lx(size), height - m.b + 18, size.toLocaleString('en-GB'), { anchor: 'middle', cls: 'fp-t fp-small' }); });
   body += text(m.l + pw / 2, height - 6, 'number of persons in the gallery', { anchor: 'middle', cls: 'fp-t fp-small' });
   const usedY = [];
   lines.forEach((line, k) => {
      const points = line.values.filter((v) => v.value !== null);
      if (!points.length) return;
      const opacity = 1 - k * (0.6 / Math.max(1, lines.length - 1));
      const d = points.map((p, i) => `${i ? 'L' : 'M'}${n(lx(p.size))} ${n(y(p.value))}`).join(' ');
      body += `<path d="${d}" fill="none" stroke="${COLOURS.other}" stroke-opacity="${n(opacity, 2)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${line.dashed ? ' stroke-dasharray="2 5"' : ''}/>`;
      points.forEach((p) => { body += `<circle cx="${n(lx(p.size))}" cy="${n(y(p.value))}" r="4" fill="${COLOURS.other}" fill-opacity="${n(opacity, 2)}" stroke="${COLOURS.surface}" stroke-width="2"><title>${escapeXml(`${line.name}, ${p.size.toLocaleString('en-GB')} persons: ${percent(p.value)}`)}</title></circle>`; });
      const last = points[points.length - 1];
      let ly = y(last.value) + 4;
      while (usedY.some((u) => Math.abs(u - ly) < 14)) ly += 14;
      usedY.push(ly);
      body += text(m.l + pw + 10, ly, line.name, { cls: 'fp-t fp-small' });
   });
   return svg(height, label, body);
}

/**
 * Map of the descriptors on the first two principal components.
 *
 * @param {{front: number[], poses: number[][]}[]} identities Clean points of each identity.
 * @param {{from: number[], to: number[]}[]} arrows Clean probe → the same probe with a Ghostyle.
 */
export function descriptorMap(identities, arrows, { label, arrowColour, arrowName }) {
   const height = 460;
   const m = 18;
   const all = identities.flatMap((i) => [i.front, ...i.poses]).concat(arrows.flatMap((a) => [a.from, a.to])).filter(Boolean);
   const xs = all.map((p) => p[0]);
   const ys = all.map((p) => p[1]);
   const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
   const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
   const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
   // One scale for the two axes: a distance on the picture has the same meaning in each direction.
   const scale = Math.min(W - 2 * m, height - 2 * m - 20) / span;
   const px = (p) => W / 2 + (p[0] - cx) * scale;
   const py = (p) => (height + 20) / 2 - (p[1] - cy) * scale;
   let body = '';
   for (const identity of identities) {
      if (!identity.front) continue;
      for (const pose of identity.poses) if (pose) body += `<line x1="${n(px(identity.front))}" y1="${n(py(identity.front))}" x2="${n(px(pose))}" y2="${n(py(pose))}" stroke="${COLOURS.own}" stroke-opacity="0.45" stroke-width="1"/>`;
   }
   for (const arrow of arrows) body += `<line x1="${n(px(arrow.from))}" y1="${n(py(arrow.from))}" x2="${n(px(arrow.to))}" y2="${n(py(arrow.to))}" stroke="${arrowColour}" stroke-opacity="0.55" stroke-width="1.2"/><circle cx="${n(px(arrow.to))}" cy="${n(py(arrow.to))}" r="2.2" fill="${arrowColour}"/>`;
   for (const identity of identities) if (identity.front) body += `<circle cx="${n(px(identity.front))}" cy="${n(py(identity.front))}" r="3" fill="${COLOURS.own}" stroke="${COLOURS.surface}" stroke-width="1"/>`;
   const items = [{ name: 'clean face: the template and its poses', colour: COLOURS.own }];
   if (arrows.length) items.push({ name: arrowName, colour: arrowColour });
   body += legend(items, m, 14);
   const bar = 0.2 * scale;
   body += `<line x1="${W - m - bar}" x2="${W - m}" y1="${height - 12}" y2="${height - 12}" stroke="${COLOURS.text}" stroke-width="2"/>${text(W - m, height - 18, 'distance 0.20 on this plane', { anchor: 'end', cls: 'fp-t fp-small' })}`;
   return svg(height, label, body);
}
