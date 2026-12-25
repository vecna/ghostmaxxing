/**
 * @module ghostmaxxing/meter
 * @description
 * The meter of Ghostyle Showroom and Ghostyle Editor: the distance on the bar,
 * the word for the result, the paint share, the face check and the marks of
 * the directions. The style is in styles/reading-meter.css.
 */
import { t } from '../i18n.js';
import { updateFaceCheck } from '../face-check.mjs';
import { MATCH_THRESHOLD } from './reading.js';

const LABELS = {
   matched: 'lab_match_recognised',
   near: 'lab_match_near',
   far: 'lab_match_far',
   absent: 'gx_state_lost',
   noface: 'no_face_in_frame_status',
   empty: 'gx_state_empty',
   waiting: 'measuring_status',
   busy: 'gx_state_busy',
   person: 'faces_question_state',
};

/**
 * Connects the meter to the elements of a page.
 * @param {HTMLElement} root Element with the class `gm-status`. It gets `data-status`, for the border of the camera.
 * @returns {object} The meter.
 */
export function createMeter(root) {
   const byId = id => root.querySelector('#' + id);
   const reading = byId('gx-reading');
   const value = byId('gx-reading-value');
   const state = byId('gx-reading-state');
   const paint = byId('gx-paint');
   const mark = byId('gx-face-check');
   const directions = byId('gx-directions');
   const last = { status: 'empty', distance: null, detection: null, coverage: null };

   byId('gx-threshold').textContent = MATCH_THRESHOLD.toFixed(2);
   reading.style.setProperty('--threshold', String(MATCH_THRESHOLD));

   const meter = {
      /** What the meter shows now: `status`, `distance`, `detection` and `coverage`. */
      last,
      /**
       * Writes a reading.
       * @param {string} status matched, near, far, absent, noface, empty, waiting, busy or person.
       * @param {?number} [distance] Distance, for a status that has one.
       * @param {?string} [detection] The try that found the face.
       */
      show(status, distance = null, detection = null) {
         last.status = status;
         last.distance = Number.isFinite(distance) ? distance : null;
         reading.dataset.status = status;
         root.dataset.status = status;
         reading.style.setProperty('--reading', String(Math.max(0, Math.min(1, last.distance ?? 0))));
         value.textContent = last.distance === null ? '—' : last.distance.toFixed(2);
         state.dataset.i18n = LABELS[status];
         state.textContent = t(LABELS[status]);
         last.detection = updateFaceCheck(mark, { status, detection, distance: last.distance }, t, state.textContent).detection;
      },
      /**
       * Writes the paint share.
       * @param {?number} share Part of the face with paint, from 0 to 1.
       */
      showPaint(share) {
         last.coverage = Number.isFinite(share) ? share : null;
         paint.textContent = last.coverage === null ? '—' : Math.round(last.coverage * 100) + '%';
      },
      /**
       * Colours the directions in which the Ghostyle was seen, and marks the current one.
       * @param {?Object<string, {status: string}>} live Worst reading of each direction, or null to hide the marks.
       * @param {?string} current Direction of the head now.
       */
      showDirections(live, current) {
         directions.hidden = !live;
         for (const item of directions.children) {
            const { direction } = item.dataset;
            if (live?.[direction]) item.dataset.status = live[direction].status;
            else delete item.dataset.status;
            item.toggleAttribute('data-current', direction === current);
         }
      },
   };
   meter.show('empty');
   meter.showPaint(null);
   return meter;
}
