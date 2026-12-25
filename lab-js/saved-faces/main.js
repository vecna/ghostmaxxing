/**
 * @module saved-faces/main
 * @description
 * Entry point of Saved Faces: the faces that the tools saved in this browser.
 * A click on a face puts it in use, and the open tools follow at once. A quick
 * double click on the face in use deletes it after one second, and a click in
 * that second cancels the deletion (pending-delete.js).
 *
 * The page also has the time limit of the data and the captures of the Makeup
 * Inspector, so that one page can delete all the images of a face.
 */
import { createFaceArchive, isKept, onFaceArchiveChange } from '../face-archive.js';
import { countFaceImages } from '../face-images.js';
import { getLocale, initI18n, t } from '../i18n.js';
import { clearCaptures, countCaptures, limitCaptures } from '../realtime/realtime-gallery.js';
import { guardDestructive } from '../realtime/realtime-settings.js';
import { keepClean } from './cleanup.js';
import { downloadFace } from './face-file.js';
import { createDoubleClick, createPendingDelete } from './pending-delete.js';
import { hoursLeft, hoursText, storageText, toolName } from './text.js';

/** The time limits that a person can select, in hours. */
const HOURS = [1, 4, 8, 24, 72, 168];

/** Starts the page. */
export function initSavedFaces(archive = createFaceArchive()) {
   initI18n();
   const byId = id => document.getElementById(id);
   const grid = byId('faces-grid');
   const state = byId('faces-state');
   const hours = byId('faces-hours');
   const details = byId('faces-details');
   const name = byId('faces-name');
   const keep = byId('faces-keep');
   const isSecondClick = createDoubleClick();
   let imageCounts = new Map();
   /** The face that the details show. */
   let shown = null;

   /** Runs a change of the archive and says when the browser refuses it. */
   async function change(work) {
      try {
         await work();
      } catch (error) {
         console.warn('Could not change the saved faces', error);
         state.textContent = t('lab_face_storage_error');
      }
   }

   const pending = createPendingDelete({
      changed: id => {
         if (pending.id !== null) state.textContent = t('faces_deleting', { id }) + '. ' + t('faces_deleting_cancel') + '.';
         render();
      },
      cancelled: id => { state.textContent = t('faces_not_deleted', { id }); },
      remove: id => void change(async () => {
         await archive.remove(id);
         state.textContent = t('faces_deleted', { id });
      }),
   });

   /** Makes an element with a class and a text. */
   function make(tag, className, text = '') {
      const element = document.createElement(tag);
      element.className = className;
      element.textContent = text;
      return element;
   }

   /** The time that a face has left, as words. */
   function timeText(face) {
      const left = hoursLeft(face);
      return left === null ? t('faces_kept') : t('faces_left', { time: hoursText(left) });
   }

   /** One face of the grid. */
   function faceCard(face, inUse) {
      const card = make('button', 'faces-card');
      card.type = 'button';
      card.dataset.face = face.id;
      card.setAttribute('aria-pressed', String(inUse));
      const picture = face.thumbnail ? make('img', 'faces-card__picture') : make('span', 'faces-card__picture');
      if (face.thumbnail) {
         picture.src = face.thumbnail;
         picture.alt = '';
      }
      const title = make('strong', 'faces-card__title', '#' + face.id);
      if (face.name) title.append(' ', make('span', 'faces-card__name', face.name));
      card.append(picture, title, make('small', '', toolName(face)), make('small', '', timeText(face)));
      if (inUse) card.append(make('span', 'faces-card__use', t('faces_in_use')));
      if (pending.id === face.id) {
         const waiting = make('span', 'faces-card__deleting');
         waiting.append(
            make('strong', '', t('faces_deleting', { id: face.id })),
            make('span', 'faces-card__bar'),
            make('small', '', t('faces_deleting_cancel')),
         );
         card.append(waiting);
      }
      return card;
   }

   /** The first place of the grid: no face is in use, and the next tool takes a new one. */
   function newCard(inUse) {
      const card = make('button', 'faces-card faces-card--new');
      card.type = 'button';
      card.dataset.face = '';
      card.setAttribute('aria-pressed', String(inUse));
      card.append(make('strong', 'faces-card__title', t('faces_new')), make('small', '', t('faces_new_text')));
      return card;
   }

   /** Writes the source of the face in use and the values that a person can change. */
   function renderDetails(face) {
      details.hidden = !face;
      if (!face) return;
      byId('faces-details-title').textContent = t('faces_face', { id: face.id });
      if (document.activeElement !== name || shown !== face.id) name.value = face.name ?? '';
      shown = face.id;
      keep.checked = isKept(face);
      const { source } = face;
      const saved = Date.parse(face.savedAt);
      const date = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeStyle: 'short' });
      const unknown = t('faces_unknown');
      const images = imageCounts.get(face.id) ?? 0;
      const facts = [
         ['faces_saved_at', Number.isFinite(saved) ? date.format(saved) : unknown],
         ['faces_source_tool', source ? toolName(face) + ' ' + source.version : unknown],
         ['faces_source_how', source ? t(source.saved === 'manual' ? 'faces_source_manual' : 'faces_source_automatic') : unknown],
         ['faces_source_input', source ? t(source.input === 'photo' ? 'faces_source_photo' : 'faces_source_camera') : unknown],
      ];
      if (Number.isFinite(source?.spread)) {
         facts.push(['faces_source_reading', t('faces_source_frames', { frames: source.frames, spread: source.spread.toFixed(3) })]);
      }
      facts.push(['faces_start_images', String(images)]);
      byId('faces-facts').replaceChildren(...facts.flatMap(([label, value]) => [make('dt', '', t(label)), make('dd', '', value)]));
   }

   /** Draws the page from the archive. The focus stays on the same face. */
   function render() {
      const { faces, activeId, hours: limit } = archive.read();
      const focused = document.activeElement?.closest?.('.faces-card')?.dataset.face;
      grid.replaceChildren(newCard(activeId === null),
         ...faces.slice().reverse().map(face => faceCard(face, face.id === activeId)));
      if (focused !== undefined) {
         (grid.querySelector('[data-face="' + focused + '"]') ?? grid.firstElementChild).focus({ preventScroll: true });
      }
      const hint = byId('faces-hint');
      hint.dataset.i18n = faces.length ? 'faces_hint' : 'faces_hint_empty';
      hint.textContent = t(hint.dataset.i18n);
      byId('faces-delete-all').hidden = !faces.length && byId('faces-captures').hidden;
      byId('faces-storage').textContent = storageText(limit);
      hours.value = String(limit);
      renderDetails(faces.find(face => face.id === activeId) ?? null);
   }

   /** Says which face is in use. */
   function sayActive() {
      const { activeId } = archive.read();
      state.textContent = activeId === null ? t('faces_state_none') : t('faces_state_used', { id: activeId });
   }

   /** Counts the images that are not in the archive record. */
   async function countImages() {
      try {
         imageCounts = await countFaceImages();
         const captures = await countCaptures();
         byId('faces-captures').hidden = !captures;
         byId('faces-captures-count').textContent = t('faces_captures_count', { count: captures });
      } catch (error) {
         console.warn('Could not count the saved images', error);
      }
      render();
   }

   for (const value of [...HOURS, null]) {
      hours.append(new Option(value === null ? t('faces_limit_never') : hoursText(value), String(value)));
   }
   hours.addEventListener('change', () => void change(async () => {
      await archive.setHours(hours.value === 'null' ? null : Number(hours.value));
      await limitCaptures(archive.expiresAt());
   }));

   // The click that cancels a deletion does nothing else.
   document.addEventListener('click', event => {
      if (!pending.cancel()) return;
      event.preventDefault();
      event.stopPropagation();
   }, true);
   grid.addEventListener('click', event => {
      const card = event.target.closest('.faces-card');
      if (!card) return;
      const id = card.dataset.face === '' ? null : Number(card.dataset.face);
      const inUse = archive.read().activeId === id;
      // `detail` is 0 for a click from the keyboard: the Delete key does that work there.
      if (id !== null && event.detail && isSecondClick(id, inUse, event.timeStamp)) {
         pending.start(id);
      } else if (!inUse) {
         void change(async () => {
            await archive.use(id);
            sayActive();
         });
      }
   });
   document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
         pending.cancel();
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
         const card = event.target.closest?.('.faces-card[aria-pressed="true"]');
         if (card && card.dataset.face !== '') pending.start(Number(card.dataset.face));
      }
   });

   name.addEventListener('change', () => void change(() => archive.rename(shown, name.value)));
   keep.addEventListener('change', () => void change(() => archive.keep(shown, keep.checked)));
   byId('faces-download').addEventListener('click', () => {
      const face = archive.active();
      if (face) downloadFace(face);
   });
   byId('faces-delete').addEventListener('click', () => {
      const face = archive.active();
      if (face) pending.start(face.id);
   });
   guardDestructive(byId('faces-captures-delete'), t('faces_captures_delete'), t('faces_confirm'), () => void change(async () => {
      await clearCaptures();
      await countImages();
   })).reset();
   guardDestructive(byId('faces-delete-all'), t('faces_delete_all'), t('faces_confirm'), () => void change(async () => {
      await clearCaptures();
      await archive.clear();
      sayActive();
   })).reset();

   onFaceArchiveChange(() => void countImages());
   keepClean(archive);
   // The times on the faces change while the page is open.
   setInterval(() => { if (pending.id === null) render(); }, 60000);
   sayActive();
   void countImages();
}

initSavedFaces();
