/**
 * @module face-images
 * @description
 * The start images of the saved faces, in IndexedDB. Ghostyle Showroom paints
 * a Ghostyle on these images for the ranking and for "Make it yours", so it
 * needs them when it starts with a saved face.
 *
 * The images are PNG: a JPEG file changes the descriptor of the face by
 * about 0.05, as much as the margin of a result near the match threshold.
 */
import { openDb, run } from './local-db.js';

const DB_NAME = 'gstmxx-start-images';
const TABLE = 'faces';

let opening = null;

/** The open database. After a failure the next call tries again. */
function open() {
   opening ??= openDb(DB_NAME, TABLE).catch(error => {
      opening = null;
      throw error;
   });
   return opening;
}

const toPng = canvas => new Promise((resolve, reject) => {
   canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), 'image/png');
});

/**
 * Saves the start images of a face.
 * @param {number} id Number of the face.
 * @param {HTMLCanvasElement[]} canvases Images.
 * @returns {Promise<void>}
 */
export async function saveFaceImages(id, canvases) {
   const images = await Promise.all(canvases.map(toPng));
   await run(await open(), TABLE, 'readwrite', table => table.put({ id, images }));
}

/**
 * Reads the start images of a face.
 * @param {number} id Number of the face.
 * @returns {Promise<ImageBitmap[]>} Images, or an empty list when the face has none.
 */
export async function loadFaceImages(id) {
   const record = await run(await open(), TABLE, 'readonly', table => table.get(id));
   return Promise.all((record?.images ?? []).map(blob => createImageBitmap(blob)));
}

/**
 * Counts the start images of each face.
 * @returns {Promise<Map<number, number>>} Number of images for the number of a face.
 */
export async function countFaceImages() {
   const records = await run(await open(), TABLE, 'readonly', table => table.getAll());
   return new Map(records.map(record => [record.id, record.images.length]));
}

/**
 * Deletes the images of the faces that are not in the archive any more.
 * @param {function(): number[]} saved Reads the numbers of the faces in the archive. It is called
 *   after the images are listed: a tool saves a face before its images, so the images of a new
 *   face are never deleted.
 * @returns {Promise<void>}
 */
export async function pruneFaceImages(saved) {
   const db = await open();
   const stored = await run(db, TABLE, 'readonly', table => table.getAllKeys());
   const ids = saved();
   for (const id of stored) if (!ids.includes(id)) await run(db, TABLE, 'readwrite', table => table.delete(id));
}
