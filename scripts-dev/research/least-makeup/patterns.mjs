/**
 * @module research/least-makeup/patterns
 * @description
 * The reduced patterns as Ghostyle files, in `patterns/`. They are not in the
 * gallery. For each Ghostyle and model, the file has the parts that the guided
 * removal keeps on the largest number of faces. It is one example of a least
 * pattern, and not a pattern for each face: `results/results.json` has the
 * parts and the size for each face.
 */

import fs from 'node:fs';
import path from 'node:path';
import { GHOSTYLE_FORMAT, GHOSTYLE_MESH, parseGhostyle, stringifyGhostyle } from '../../../lab-js/ghostyle-format.mjs';
import { patternShapes, splitShapes } from './core.mjs';

/** The set of parts that is the least pattern of the most faces. If two are equal, the one with fewer parts, then the first in order. */
export function commonLeast(cells) {
   const sets = new Map();
   for (const cell of cells) {
      if (cell.state !== 'measured') continue;
      const { parts } = cell.guided.path.at(-1);
      const entry = sets.get(parts.join('.')) ?? { parts, faces: [] };
      entry.faces.push(cell.face);
      sets.set(parts.join('.'), entry);
   }
   return [...sets.values()].sort((a, b) => b.faces.length - a.faces.length || a.parts.length - b.parts.length || (a.parts.join() < b.parts.join() ? -1 : 1))[0] ?? null;
}

export function writePatterns({ design, runs, folder, root }) {
   const target = path.join(folder, 'patterns');
   fs.rmSync(target, { recursive: true, force: true });
   fs.mkdirSync(target, { recursive: true });
   const { uv } = JSON.parse(fs.readFileSync(path.join(root, 'data/face_canonical_uv.json'), 'utf8'));
   for (const [engine, { head, cells }] of Object.entries(runs)) {
      for (const [id, list] of Object.entries(cells)) {
         const common = commonLeast(list);
         if (!common) continue;
         const { groups, split } = design.candidates[id];
         const source = splitShapes(parseGhostyle(fs.readFileSync(path.join(root, 'ghostyles', `${id}.json`), 'utf8')), split);
         const ghostyle = {
            format: GHOSTYLE_FORMAT, id: `least-${id}-${engine}`, mesh: GHOSTYLE_MESH, created: head.date,
            generator: { tool: 'least-makeup', method: 'guided-removal', parent: id },
            measured: { engine, threshold: head.threshold, poses: design.poses, keeps: common.parts.map((part) => groups[part].name), leastOnFaces: common.faces.length, completeWorksOnFaces: list.filter((cell) => cell.state === 'measured').length, faces: list.length },
            shapes: patternShapes(source, groups, { parts: common.parts, scale: 1 }, uv),
         };
         const text = stringifyGhostyle(ghostyle);
         parseGhostyle(text);
         fs.writeFileSync(path.join(target, `${ghostyle.id}.json`), text);
         process.stdout.write(`${ghostyle.id}: ${ghostyle.measured.keeps.join(', ')} (${common.faces.length} faces)\n`);
      }
   }
}
