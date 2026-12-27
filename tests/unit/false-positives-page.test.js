import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as figures from '../../scripts-dev/false-positives/figures.mjs';
import {
   MIN_PUBLIC_CELL, MIN_PUBLIC_IDENTITIES, POSE_DEAD_ZONE, TURN_BINS, analyse, assertPublicResults, publicResults,
} from '../../scripts-dev/false-positives/stats.mjs';
import page from '../../scripts-dev/false-positives/page.cjs';

const rules = { minIdentities: MIN_PUBLIC_IDENTITIES, minCell: MIN_PUBLIC_CELL, deadZone: POSE_DEAD_ZONE, turnBins: TURN_BINS };

function descriptor(identity, turn = 0, paint = 0) {
   const d = new Array(8).fill(0);
   d[identity % 8] = 1 + Math.floor(identity / 8);
   d[(identity + 3) % 8] += turn / 200;
   d[7] += paint;
   return d;
}

/** A small synthetic face set: the page shows its pictures. */
function synthetic() {
   const poses = [{ key: 'front', yaw: 0, pitch: 0 }, { key: 'left', yaw: -20, pitch: 0 }, { key: 'right', yaw: 20, pitch: 0 }];
   const dataset = { version: '0.1', synthetic: true, poses, identities: ['001', '002', '003', '004'].map((id) => ({ id, images: Object.fromEntries(poses.map((p) => [p.key, `faces/${id}/${p.key}.jpg`])) })) };
   const images = dataset.identities.flatMap((identity, i) => poses.map((pose) => ({
      identity: identity.id, pose: pose.key, headPose: { yaw: pose.yaw, pitch: pose.pitch, roll: 0 },
      clean: { detection: 'ok', score: 0.9, descriptor: descriptor(i, Math.abs(pose.yaw)) },
      ghostyles: { paint: { detection: 'ok', score: 0.8, descriptor: descriptor(i, Math.abs(pose.yaw), 0.4) } },
   })));
   const measurements = { tool: 'test 0.1', date: '2026-12-19', environment: {}, ghostyles: [{ id: 'paint', name: 'Test paint', file: 'ghostyles/paint.js' }], compositesFor: ['001'], images };
   return { dataset, results: analyse(dataset, measurements, { tool: 'test' }) };
}

/** An export of real persons, and the two files that the analysis makes from it. */
function realPersons(count = 12) {
   const angles = [[0.4, -0.9], [-22, 1], [19, -3], [2, 14], [-1, -15], [-17, 12], [16, 11], [-15, -12], [14, -13]];
   const identities = [];
   const images = [];
   for (let i = 0; i < count; i += 1) {
      const id = String(i + 1).padStart(3, '0');
      const frames = (i === 1 ? angles.slice(0, 1) : angles).map(([yaw, pitch], k) => ({ file: `faces/${id}/frame-0${k}.jpg`, yaw, pitch, roll: 0, anchor: k === 0 }));
      identities.push({ id, faceSetId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, linkedResultId: null, frames });
      frames.forEach((frame, k) => images.push({
         identity: id, pose: `frame-0${k}`, headPose: { yaw: frame.yaw, pitch: frame.pitch, roll: 0 },
         clean: { detection: 'ok', score: 0.9, descriptor: descriptor(i, Math.hypot(frame.yaw, frame.pitch)) },
         ghostyles: { paint: k === 2 ? { detection: 'lost', score: null, descriptor: null } : { detection: 'ok', score: 0.8, descriptor: descriptor(i, Math.hypot(frame.yaw, frame.pitch), 0.5) } },
      }));
   }
   const dataset = { version: 'v0.2', format: 2, synthetic: false, exportedAt: '2026-12-20T10:00:00.000Z', identities };
   const measurements = { tool: 'test 0.2', date: '2026-12-20', environment: { backend: 'webgl' }, ghostyles: [{ id: 'paint', name: 'Test paint', file: 'ghostyles/paint.js' }], compositesFor: [], images };
   return analyse(dataset, measurements, { tool: 'test' });
}

const build = (real) => {
   const { dataset, results } = synthetic();
   return page.buildPage({ dataset, results, figures, datasetUrl: '/api/research/false-positives/v0.1', datasetPath: '../gstmxx-backend/storage/research/false-positives/v0.1', real, rules });
};
const section = (html, id) => { const start = html.indexOf(`<section id="${id}">`); return html.slice(start, html.indexOf('</section>', start)); };
const pictures = (html) => [...html.matchAll(/<img [^>]*src="([^"]+)"/g)].map((m) => m[1]);

describe('false-positives method page', () => {
   it('tells a volunteer what happens to the pictures, also when there is no result with real persons', () => {
      const html = build(null);
      expect(html).toContain(`research · version ${JSON.parse(readFileSync('package.json', 'utf8')).version}`);
      const take = section(html, 'take-part');
      // The numbers are promises to the person: the age, the pictures, the days, and the limits of the results.
      for (const value of [18, 9, 30, MIN_PUBLIC_IDENTITIES, MIN_PUBLIC_CELL]) {
         expect(take).toMatch(new RegExp(`\\b${value}\\b`));
      }
      expect(take).toContain('href="/data-protection.html#face-sets"');
      expect(take).toContain('href="/docs/guides/localfuzzer.html#face-set"');
      // No table and no figure for real persons before there is a result.
      expect(section(html, 'real')).not.toMatch(/<table|<svg/);
      expect(html).toMatch(/<div class="fp-status">\s*<p><strong>/);
   });

   it('can be listed by a search engine: no noindex, one JSON-LD block, and a place in the sitemap', () => {
      const html = build(null);
      const url = 'https://ghostmaxxing.vecna.eu/research-false-positives.html';
      for (const source of [html, readFileSync('research-false-positives.html', 'utf8')]) expect(source).not.toMatch(/name="robots"/);
      expect(html).toContain(`<link rel="canonical" href="${url}" />`);
      const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
      expect(blocks).toHaveLength(1);
      expect(JSON.parse(blocks[0][1])).toMatchObject({ url, name: html.match(/<title>([^<]*)</)[1] });
      expect(readFileSync('web-files/sitemap.xml', 'utf8')).toContain(`<loc>${url}</loc>`);
   });

   it('tells the Ghostyles apart by the line, with colours that are all tokens', () => {
      const bins = [1, 2, 3];
      const series = figures.GHOSTYLE_DASHES.map((dash, k) => ({ name: `paint ${k}`, colour: figures.COLOURS.ghostyle, dash, bins }));
      const svg = figures.distanceHistogram(series, { min: 0, max: 1.2, step: 0.4 }, { label: 'test' });
      // One line in the figure and one in the legend. The solid line has no attribute.
      expect(new Set(figures.GHOSTYLE_DASHES).size).toBe(3);
      for (const dash of figures.GHOSTYLE_DASHES.slice(1)) expect(svg.split(`stroke-dasharray="${dash}"`)).toHaveLength(3);
      expect(svg).not.toContain('stroke-dasharray="none"');
      expect(svg).not.toMatch(/#[0-9a-f]{6}/i);
   });

   it('links only to parts of the page that are there', () => {
      for (const html of [build(null), build({ results: publicResults(realPersons()), url: null })]) {
         const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
         const missing = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]).filter((id) => !ids.has(id));
         expect(missing).toEqual([]);
      }
   });

   it('shows the numbers of real persons and no picture of them', () => {
      const without = build(null);
      const html = build({ results: publicResults(realPersons()), url: '/data/false-positives/results.public.json' });
      const real = section(html, 'real');
      expect(real).toMatch(/\b12\b[^<]*\b100\b/);
      expect(real).toContain('id="real-compare"');
      expect(real).toContain('<table');
      expect(real).toContain('href="/data/false-positives/results.public.json"');
      expect(real).not.toContain('<img');
      // The page has the same pictures with and without the real persons: the generated faces only.
      expect(pictures(html).sort()).toEqual(pictures(without).sort());
      expect(pictures(html).filter((src) => !src.startsWith('/images/')).every((src) => src.startsWith('/api/research/false-positives/v0.1/'))).toBe(true);
      for (const secret of ['frame-0', '00000000-0000-4000', 'faceSetId', 'nearestTemplateId']) expect(html).not.toContain(secret);
      expect(html).toMatch(/<div class="fp-status">\s*<p><strong>[^<]*\b12\b/);
      // No map of the real persons unless the public file has it.
      const withMap = section(build({ results: publicResults(realPersons(), { map: true }), url: null }), 'real');
      const figuresIn = (part) => part.split('<svg').length - 1;
      expect(figuresIn(withMap)).toBe(figuresIn(real) + 1);
      expect(withMap).not.toContain('href="/data/');
   });

   it('shows only the size of a group that is too small', () => {
      const few = publicResults(realPersons());
      // No probe has a head turn of 30 degrees or more.
      const real = section(build({ results: few, url: null }), 'real');
      expect(real).toMatch(/30 degrees or more<\/th><td>0<\/td><td>not shown/);
   });

   it('takes the real persons from a public results file only', () => {
      const full = realPersons();
      expect(assertPublicResults(publicResults(full)).public).toBe(true);
      expect(() => assertPublicResults(full)).toThrow(/Use results\.public\.json, not results\.json/);
      expect(() => assertPublicResults({ ...full, public: true })).toThrow(/perIdentity/);
      expect(() => assertPublicResults({ ...publicResults(full), map: full.map })).toThrow(/names of pictures/);
      expect(() => assertPublicResults({ ...publicResults(full), note: 'faces/001/frame-00.jpg' })).toThrow(/names of pictures or of identities/);
      expect(() => assertPublicResults({ ...publicResults(full), counts: { ...full.counts, enrolled: 4 } })).toThrow(/fewer than 10/);
      expect(() => assertPublicResults({ ...synthetic().results, public: true })).toThrow(/real persons/);
      expect(() => assertPublicResults(null)).toThrow();
   });
});
