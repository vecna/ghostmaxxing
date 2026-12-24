/**
 * @module saved-faces/save
 * @description
 * Saves the clean reading that a tool takes at its start as a face, with the
 * camera images that the reading comes from. The next tool, and the next
 * start of the same tool, compare with this face.
 */
import { APP_VERSION } from '../version.mjs';
import { saveFaceImages } from '../face-images.js';

/**
 * Saves a clean reading and puts it in use.
 * @param {object} archive Face archive.
 * @param {object} taken What the tool took.
 * @param {string} taken.tool Tool: a value of `source.tool`.
 * @param {{descriptor: number[], capturedAt: number, samples: number, noiseFloor: number}} taken.reading Clean reading.
 * @param {string} [taken.thumbnail] JPEG data URL.
 * @param {HTMLCanvasElement[]} [taken.images] Start images.
 * @param {object} [taken.realtime] Calibration of the Makeup Inspector.
 * @returns {Promise<module:face-archive~SavedFace>} The saved face. It is rejected if the browser cannot
 *   save the face. A failure of the images is only a warning: the face works without them.
 */
export async function saveReading(archive, { tool, reading, thumbnail, images = [], realtime }) {
   const face = await archive.save({
      descriptor: reading.descriptor,
      savedAt: new Date(reading.capturedAt).toISOString(),
      thumbnail,
      source: {
         tool,
         version: APP_VERSION,
         input: 'camera',
         saved: 'automatic',
         frames: reading.samples,
         spread: reading.noiseFloor,
      },
      realtime,
   });
   try {
      if (images.length) await saveFaceImages(face.id, images);
   } catch (error) {
      console.warn('Could not save the start images of face #' + face.id, error);
   }
   return face;
}
