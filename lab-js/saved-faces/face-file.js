/**
 * @module saved-faces/face-file
 * @description
 * The file of a saved face: the descriptor, and the source that says how to
 * read it. The file has no image.
 */
import { FACE_DESCRIPTOR_MODEL } from '../face-archive.js';
import { MATCH_THRESHOLD } from '../workshop/recognition.js';

/**
 * Makes the content of the file.
 * @param {module:face-archive~SavedFace} face Saved face.
 * @returns {object} Content for JSON.
 */
export function faceFile(face) {
   return {
      format: 'ghostmaxxing-face/1',
      id: face.id,
      name: face.name ?? null,
      savedAt: face.savedAt ?? null,
      source: face.source ?? null,
      model: FACE_DESCRIPTOR_MODEL,
      matchThreshold: MATCH_THRESHOLD,
      descriptor: face.descriptor,
   };
}

/**
 * Downloads the file.
 * @param {module:face-archive~SavedFace} face Saved face.
 * @returns {void}
 */
export function downloadFace(face) {
   const url = URL.createObjectURL(new Blob([JSON.stringify(faceFile(face), null, 2) + '\n'], { type: 'application/json' }));
   const anchor = document.createElement('a');
   anchor.href = url;
   anchor.download = 'ghostmaxxing-face-' + face.id + '.json';
   anchor.click();
   setTimeout(() => URL.revokeObjectURL(url), 1000);
}
