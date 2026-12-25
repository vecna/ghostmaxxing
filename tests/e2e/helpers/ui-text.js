import { messages } from '../../../lab-js/i18n.js';

// A test says which message is on the screen, and not its words. The words are
// in lab-js/i18n.js: a person can change them there, and the tests still pass.

/** The English text of a message, with its values. */
export function uiText(key, values = {}) {
   if (!messages[key]) throw new Error(`lab-js/i18n.js has no message "${key}"`);
   return messages[key].en.replace(/\{(\w+)\}/g, (all, name) => (name in values ? String(values[name]) : all));
}

/** The same, as a pattern. A value that the test does not know can be any text. */
export function uiTextLike(key, values = {}) {
   const escape = part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
   return new RegExp(uiText(key, values).split(/\{\w+\}/).map(escape).join('.+'));
}

/** The sentence that says where the data is, and that it is deleted after some hours. */
export function storageText(hours) {
   return uiText('faces_storage', { time: uiText(hours === 1 ? 'faces_hour' : 'faces_hours', { hours }) });
}
