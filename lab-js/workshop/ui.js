/** @module workshop/ui */
import { APP_VERSION } from '../config.js';
import { faceCheckLabelKey, updateFaceCheck } from '../face-check.mjs';
import { t } from '../i18n.js';
import { HISTORY_MS, MATCH_THRESHOLD } from './recognition.js';

const labels = {
   matched: 'lab_match_recognised',
   near: 'lab_match_near',
   far: 'lab_match_far',
   absent: 'gx_state_lost',
   noface: 'no_face_in_frame_status',
   partial: 'lab_standard_none',
   empty: 'save_your_face_status',
   waiting: 'measuring_status',
};

/**
 * Formats the current valid Lab reading for an exported still image.
 * @param {?object} reading Unexpired recognition sample from the timeline.
 * @returns {string} Localized caption, or empty when no comparison is available.
 */
export function recognitionCaption(reading) {
   if (!Number.isFinite(reading?.distance)) return '';
   const face = reading.id == null ? '' : ' · #' + reading.id;
   return t(labels[reading.status]) + face + ' · ' + t('lab_snapshot_measurement', {
      distance: reading.distance.toFixed(3),
      threshold: MATCH_THRESHOLD.toFixed(2),
   });
}

/**
 * Connects the Workshop's DOM to its actions and renders already-computed values.
 * @param {Document} doc Workshop document.
 * @param {object} actions Commands dispatched by the controls.
 * @returns {object} Draw and status operations for the browser entry point.
 */
export function createWorkshopUi(doc, actions) {
   const byId = id => doc.getElementById(id);
   const bar = byId('readout');
   const faceNumber = byId('gm-face');
   const number = byId('gm-num');
   const status = byId('gm-state');
   const check = byId('lab-check');
   const words = byId('lab-check-words');
   const mark = byId('lab-face-check');
   const timeline = byId('gm-history');
   const toast = byId('gm-toast');
   const overlayButtons = [...doc.querySelectorAll('[data-overlay]')];
   const aboutButtons = [...doc.querySelectorAll('[data-about]')];
   const aboutPanels = [...doc.querySelectorAll('[data-about-panel]')];
   const segmentNodes = new Map();
   const missNodes = new Map();
   let toastTimer;

   byId('gm-thr').textContent = '/ ' + MATCH_THRESHOLD.toFixed(2);
   byId('gm-version').textContent = 'v' + APP_VERSION;
   byId('saveBtn').addEventListener('click', actions.save);
   byId('recordBtn').addEventListener('click', actions.record);
   byId('copySnapshotBtn').addEventListener('click', actions.copy);

   for (const button of doc.querySelectorAll('[data-open-panel]')) {
      const panel = byId(button.dataset.openPanel);
      button.addEventListener('click', () => panel.showModal());
   }
   for (const button of doc.querySelectorAll('[data-close-panel]')) {
      button.addEventListener('click', () => button.closest('dialog').close());
   }
   for (const button of aboutButtons) {
      button.addEventListener('click', () => {
         for (const item of aboutButtons) item.setAttribute('aria-pressed', String(item === button));
         for (const panel of aboutPanels) panel.hidden = panel.id !== button.getAttribute('aria-controls');
      });
   }
   for (const button of overlayButtons) {
      button.addEventListener('click', () => {
         actions.overlay(button.dataset.overlay, button.getAttribute('aria-pressed') !== 'true');
      });
   }

   /**
    * Positions the intervals of one track of the history. The elements are reused
    * as they scroll so their titles remain inspectable.
    * @param {Map<number, HTMLElement>} nodes Elements of the track, by the start of the interval.
    * @param {object[]} intervals Visible intervals.
    * @param {number} now Monotonic animation time in milliseconds.
    * @param {function(object): HTMLElement} create Makes the element of a new interval.
    * @param {function(object): string} describe The words of an interval.
    */
   function renderTrack(nodes, intervals, now, create, describe) {
      const visible = new Set();
      for (const interval of intervals) {
         const key = interval.startedAt;
         visible.add(key);
         let node = nodes.get(key);
         if (!node) {
            node = create(interval);
            node.setAttribute('role', 'img');
            timeline.append(node);
            nodes.set(key, node);
         }
         const name = describe(interval);
         node.title = name;
         node.setAttribute('aria-label', name);
         node.style.left = ((interval.from - now + HISTORY_MS) / HISTORY_MS * 100) + '%';
         node.style.width = ((interval.to - interval.from) / HISTORY_MS * 100) + '%';
      }
      for (const [key, node] of nodes) {
         if (visible.has(key)) continue;
         node.remove();
         nodes.delete(key);
      }
   }

   /** Makes a segment: the verdict as a colour, and the number of the face. */
   function createSegment(segment) {
      const node = doc.createElement('span');
      node.className = 'match-segment gm-status';
      node.dataset.status = segment.status;
      const id = doc.createElement('span');
      id.textContent = segment.id == null ? '' : '#' + segment.id;
      node.append(id);
      return node;
   }

   /** Makes the stripes on the top edge: the standard detection found no face. */
   function createMiss() {
      const node = doc.createElement('span');
      node.className = 'match-miss';
      return node;
   }

   /**
    * Writes the current reading, the face check and the history.
    * @param {module:workshop/recognition~RecognitionView} view Recognition view model.
    * @param {number} now Monotonic animation time in milliseconds.
    * @param {boolean} hasFaces Whether the archive has any references.
    */
   function renderRecognition({ reading, segments, misses }, now, hasFaces) {
      const state = reading?.status ?? (hasFaces ? 'waiting' : 'empty');
      const who = reading?.id == null ? '—' : '#' + reading.id;
      const label = t(labels[state]) + (who === '—' ? '' : ' · ' + who);
      bar.dataset.status = state;
      bar.title = label;
      faceNumber.textContent = who;
      number.textContent = reading?.distance?.toFixed(3) ?? '—';
      if (Number.isFinite(reading?.distance)) number.dataset.distance = String(reading.distance);
      else delete number.dataset.distance;
      if (status.textContent !== label) status.textContent = label;

      if (reading) check.hidden = false;
      check.dataset.status = state;
      words.textContent = t(labels[state]);
      updateFaceCheck(mark, { status: state, detection: reading?.detection, distance: reading?.distance }, t, words.textContent);

      // Without a saved face there is no matching, thus there is no history.
      renderTrack(segmentNodes, hasFaces ? segments.filter(({ status: verdict }) => verdict !== 'empty') : [], now, createSegment,
         segment => t(labels[segment.status]) + (segment.id == null ? '' : ' · #' + segment.id));
      renderTrack(missNodes, hasFaces ? misses : [], now, createMiss,
         miss => t(faceCheckLabelKey(miss.detection)));
   }

   /**
    * Shows a transient operation result.
    * @param {string} message Localized result.
    */
   function notify(message) {
      toast.replaceChildren(message);
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
   }

   timeline.addEventListener('click', event => {
      const interval = event.target.closest('.match-segment, .match-miss');
      if (interval) notify(interval.title);
   });

   return { renderRecognition, notify };
}
