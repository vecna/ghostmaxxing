/**
 * @module saved-faces/text
 * @description
 * The words about the saved faces that more than one tool shows.
 */
import { t } from '../i18n.js';
import { isKept } from '../face-archive.js';

/** The tool names do not change with the language (tutorials/brand-voice.md). */
const TOOL_NAMES = {
   'makeup-lab': 'Makeup Lab',
   'makeup-inspector': 'Makeup Inspector',
   'ghostyle-showroom': 'Ghostyle Showroom',
   'ghostyle-editor': 'Ghostyle Editor',
   'ghostyle-transfer': 'Ghostyle Transfer',
};

/**
 * The name of the tool that saved a face.
 * @param {module:face-archive~SavedFace} face Face.
 * @returns {string} Name, or an empty string for a face without a source.
 */
export const toolName = face => TOOL_NAMES[face.source?.tool] ?? '';

/**
 * A number of hours as words.
 * @param {number} hours Hours.
 * @returns {string} Words.
 */
export const hoursText = hours => t(hours === 1 ? 'faces_hour' : 'faces_hours', { hours });

/**
 * The full hours until a face is deleted, or null when it has no time limit.
 * @param {module:face-archive~SavedFace} face Face.
 * @param {number} [now] Time in milliseconds.
 * @returns {?number} Hours, 1 or more.
 */
export function hoursLeft(face, now = Date.now()) {
   if (isKept(face) || !Number.isFinite(face.expiresAt)) return null;
   return Math.max(1, Math.ceil((face.expiresAt - now) / 3600000));
}

/**
 * The sentence that says where the data is and when it is deleted.
 * @param {?number} hours Hours until the data is deleted, or null for no limit.
 * @returns {string} Sentence.
 */
export function storageText(hours) {
   return hours === null ? t('faces_storage_kept') : t('faces_storage', { time: hoursText(hours) });
}

/**
 * The same sentence for the face that a tool takes at its start: the face in use, or a new one.
 * @param {{faces: object[], activeId: ?number, hours: ?number}} archive Result of `read()`.
 * @returns {string} Sentence.
 */
export function startStorageText({ faces, activeId, hours }) {
   const face = faces.find(item => item.id === activeId);
   return storageText(face ? hoursLeft(face) : hours);
}
