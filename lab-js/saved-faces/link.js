/**
 * @module saved-faces/link
 * @description
 * The link to Saved Faces in the bar of each tool. It shows how many faces
 * the browser has. In a tool that compares with one face, it shows the picture
 * and the number of the face in use too: a person sees at once if it is the
 * face of a different person. The link opens a new window, so the tool goes on.
 *
 *     <a class="tool-bar__faces" href="/saved-faces.html" target="ghostmaxxing-saved-faces" data-faces="one">
 *
 * `data-faces` is `one` for a tool that compares with one face, `all` for a
 * tool that compares with all of them, `none` for a tool that does not use the
 * saved faces: the link is muted. A tool that changes it calls `drawFacesLink`.
 */
import { createFaceArchive, onFaceArchiveChange } from '../face-archive.js';
import { t } from '../i18n.js';
import { keepClean } from './cleanup.js';
import { startStorageText, storageText } from './text.js';

/** The corners of a scan, and a drawn face. */
const CORNERS = 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16';
const FACE = 'M12 7a4.2 5 0 1 0 0 10a4.2 5 0 1 0 0-10M10.4 11.2h.01M13.6 11.2h.01M10.7 14.2c.8.6 1.8.6 2.6 0';

/**
 * The icon of the link: the corners, with the picture of a face or a drawn face.
 * @param {string} [thumbnail] JPEG data URL of the face in use.
 * @returns {HTMLElement} Icon.
 */
function icon(thumbnail) {
   const box = document.createElement('i');
   box.className = 'tool-bar__scan';
   if (thumbnail) box.append(Object.assign(document.createElement('img'), { src: thumbnail, alt: '' }));
   const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
   drawing.setAttribute('viewBox', '0 0 24 24');
   drawing.setAttribute('aria-hidden', 'true');
   const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
   path.setAttribute('d', thumbnail ? CORNERS : CORNERS + FACE);
   drawing.append(path);
   box.append(drawing);
   return box;
}

/**
 * A word that only a screen reader says. The icon is there for the eyes.
 * @param {string} key Key in lab-js/i18n.js.
 * @returns {HTMLElement} Word.
 */
function word(key) {
   const element = document.createElement('span');
   element.textContent = t(key);
   return element;
}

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
      const face = state.faces.find(item => item.id === state.activeId);
      number.textContent = face ? '#' + face.id : '—';
      rest.textContent = t('faces_link_of', { count });
      link.replaceChildren(icon(face?.thumbnail), word('faces_link_face'), ' ', number, ' ', rest);
   } else {
      number.textContent = String(count);
      link.replaceChildren(icon(), number, ' ', word(count === 1 ? 'faces_link_count_one' : 'faces_link_count'));
   }
   const words = [
      t('faces_link_title'),
      link.dataset.faces === 'one' ? startStorageText(state) : storageText(state.hours),
   ];
   if (link.dataset.faces === 'none') words.unshift(t('faces_link_none'));
   link.title = words.join(' ');
}

const link = document.querySelector('.tool-bar__faces');
const archive = createFaceArchive();

/** Writes the link of the page again. */
export function drawFacesLink() {
   if (link) showFaces(link, archive.read());
}

if (link) {
   onFaceArchiveChange(drawFacesLink);
   window.addEventListener('i18n:localeChanged', drawFacesLink);
   drawFacesLink();
   keepClean(archive);
}
