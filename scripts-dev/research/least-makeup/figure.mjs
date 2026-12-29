/**
 * @module research/least-makeup/figure
 * @description
 * One picture with the complete patterns and the least patterns on the first
 * face of the measurement. The face is generated: the picture says so.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { getEngine } from '../../recognition-models/engines.mjs';
import { faceUrl, openHarness } from './browser.mjs';

const CELL = 240;
const TEXT = 46;

export async function writeFigure({ design, runs, folder, dataset }) {
   const engines = Object.keys(runs);
   const face = Object.values(runs[engines[0]].cells)[0][0].face;
   const harness = await openHarness({ dataset, ghostyles: design.ghostyles.map((id) => ({ id, url: `/ghostyles/${id}.json`, ...design.candidates[id] })) });
   const canvas = createCanvas(CELL * (1 + engines.length), (CELL + TEXT) * design.ghostyles.length + TEXT);
   const ctx = canvas.getContext('2d');
   ctx.fillStyle = 'white';
   ctx.fillRect(0, 0, canvas.width, canvas.height);
   const text = (value, x, y, font = '14px sans-serif') => { ctx.font = font; ctx.fillStyle = 'black'; ctx.fillText(value, x + 6, y, CELL - 12); };
   const put = async (id, row, x, y) => {
      const url = await harness.call('picture', { ghostyle: id, pattern: { parts: row.parts, scale: row.scale }, pose: design.poses[0] });
      ctx.drawImage(await loadImage(Buffer.from(url.split(',')[1], 'base64')), 60, 60, 392, 392, x, y, CELL, CELL);
   };
   try {
      await harness.call('loadFace', { poses: Object.fromEntries(design.poses.map((pose) => [pose, faceUrl(face, pose)])) });
      text(`AI Gen: generated face ${face}`, 0, 28, 'bold 14px sans-serif');
      for (const [i, engine] of engines.entries()) text(`Least pattern, ${getEngine(engine).id}`, CELL * (i + 1), 28, 'bold 14px sans-serif');
      for (const [r, id] of design.ghostyles.entries()) {
         const y = TEXT + r * (CELL + TEXT);
         const cells = engines.map((engine) => runs[engine].cells[id].find((cell) => cell.face === face));
         const row = runs[engines[0]].rows.find((item) => item.face === face && item.ghostyle === id && item.scale === 1 && item.parts.length === design.candidates[id].groups.length);
         await put(id, row, 0, y);
         text(id, 0, y + CELL + 17, 'bold 14px sans-serif');
         text(`${row.parts.length} parts, ${Math.round(row.coverage * 100)}% painted`, 0, y + CELL + 36);
         for (const [i, cell] of cells.entries()) {
            const x = CELL * (i + 1);
            if (cell.state !== 'measured') { text(cell.state, x, y + CELL / 2); continue; }
            const least = cell.smaller.path.at(-1);
            await put(id, least, x, y);
            text(`${least.parts.length} of ${row.parts.length} parts, size ${least.scale}`, x, y + CELL + 17);
            text(`${Math.round(least.coverage * 100)}% painted`, x, y + CELL + 36);
         }
      }
   } finally { await harness.close(); }
   const file = path.join(folder, 'figures', 'least-patterns.webp');
   fs.mkdirSync(path.dirname(file), { recursive: true });
   fs.writeFileSync(file, canvas.toBuffer('image/webp', 82));
   process.stdout.write(`${file}: ${canvas.width} x ${canvas.height}\n`);
}
