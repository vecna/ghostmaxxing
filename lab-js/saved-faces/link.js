/**
 * @module saved-faces/link
 * @description
 * The link to Saved Faces in the bar of each tool. It shows how many faces
 * the browser has. In a tool that compares with one face, it shows the number
 * of the face in use too. The link opens a new window, so the tool goes on.
 *
 *     <a class="tool-bar__faces" href="/saved-faces.html" target="ghostmaxxing-saved-faces" data-faces="one">
 *
 * `data-faces` is `one` for a tool that compares with one face, `all` for the others.
 */
import { createFaceArchive, onFaceArchiveChange } from '../face-archive.js';
import { t } from '../i18n.js';
import { keepClean } from './cleanup.js';
import { startStorageText, storageText } from './text.js';

/**
 * Writes the state of the archive on the link.
 * @param {HTMLAnchorElement} link Link of the bar.
 * @param {{faces: object[], activeId: ?number, hours: ?number}} state Result of `read()`.
 * @returns {void}
 */
export function showFaces(link, state) {
   const count = state.faces.length;
   const number = document.createElement('b');
   const rest = document.createElement('small');
   if (link.dataset.faces === 'one' && count) {
      const word = document.createElement('span');
      word.textContent = t('faces_link_face') + ' ';
      number.textContent = state.activeId === null ? '—' : '#' + state.activeId;
      rest.textContent = t('faces_link_of', { count });
      link.replaceChildren(word, number, ' ', rest);
   } else {
      number.textContent = String(count);
      rest.textContent = t(count === 1 ? 'faces_link_count_one' : 'faces_link_count');
      link.replaceChildren(number, ' ', rest);
   }
   const storage = link.dataset.faces === 'one' ? startStorageText(state) : storageText(state.hours);
   link.title = t('faces_link_title') + ' ' + storage;
}

const link = document.querySelector('.tool-bar__faces');
if (link) {
   const archive = createFaceArchive();
   const render = () => showFaces(link, archive.read());
   onFaceArchiveChange(render);
   window.addEventListener('i18n:localeChanged', render);
   render();
   keepClean(archive);
}
