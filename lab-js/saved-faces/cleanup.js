/**
 * @module saved-faces/cleanup
 * @description
 * Deletes the data that is past its time: faces, their start images and the
 * captures of the Makeup Inspector. Each tool and Saved Faces run it when they
 * open, after each change of the archive and one time each minute.
 */
import { onFaceArchiveChange } from '../face-archive.js';
import { pruneFaceImages } from '../face-images.js';
import { purgeCaptures } from '../realtime/realtime-gallery.js';

const INTERVAL_MS = 60000;

/**
 * Deletes the old data one time.
 * @param {object} archive Face archive.
 * @returns {Promise<void>}
 */
export async function cleanUp(archive) {
   const steps = [
      () => archive.purge(),
      () => pruneFaceImages(() => archive.read().faces.map(face => face.id)),
      () => purgeCaptures(),
   ];
   for (const step of steps) {
      try {
         await step();
      } catch (error) {
         console.warn('Could not delete old data of the saved faces', error);
      }
   }
}

/**
 * Deletes the old data now and while the page is open.
 * @param {object} archive Face archive.
 * @returns {void}
 */
export function keepClean(archive) {
   const run = () => void cleanUp(archive);
   onFaceArchiveChange(run);
   setInterval(run, INTERVAL_MS);
   run();
}
