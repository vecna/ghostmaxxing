/**
 * @module ghostmaxxing/results
 * @description
 * The results of this session, for the ranking of the Showroom.
 *
 * Each Ghostyle has two kinds of result:
 *
 *   - `images`: the Ghostyle painted on the start images and measured. The
 *     images are the same for each Ghostyle, so these results can be
 *     compared. The ranking uses them first;
 *   - `live`: the readings on the camera, with the direction of the head.
 *     For each direction the worst reading is kept.
 *
 * The results stay in memory: they are about the face of the person and they
 * are lost when the page closes. Nothing is saved or sent.
 */
import { DIRECTIONS } from './pose.js';
import { STATUS_RANK, scoreResults, statusOf } from './search.js';

/**
 * Orders two rows of the ranking: the best result first, then the least paint.
 * @param {object} a Row.
 * @param {object} b Row.
 * @returns {number} Sort order.
 */
export function compareRows(a, b) {
   const level = row => STATUS_RANK[row.worst] ?? -1;
   return (b.measuredOnImages - a.measuredOnImages)
      || (level(b) - level(a))
      || ((b.images?.escaped ?? 0) - (a.images?.escaped ?? 0))
      || ((a.coverage ?? 1) - (b.coverage ?? 1))
      || ((b.images?.median ?? b.liveWorst ?? 0) - (a.images?.median ?? a.liveWorst ?? 0))
      || a.id.localeCompare(b.id);
}

/**
 * Creates the results of a session.
 * @returns {object} Results.
 */
export function createResults() {
   const rows = new Map();

   function row(id) {
      if (!rows.has(id)) rows.set(id, { id, images: null, coverage: null, live: {} });
      return rows.get(id);
   }

   /** The worst status and distance of a row, from the start images or else from the camera. */
   function summary(entry) {
      const live = Object.values(entry.live);
      const liveWorst = live.length ? Math.min(...live.map(item => item.distance ?? Infinity)) : null;
      const worst = entry.images?.worst ?? (live.length ? statusOf(Number.isFinite(liveWorst) ? liveWorst : null) : null);
      return {
         id: entry.id,
         images: entry.images,
         coverage: entry.coverage,
         directions: DIRECTIONS.filter(direction => entry.live[direction]),
         live: { ...entry.live },
         liveWorst: Number.isFinite(liveWorst) ? liveWorst : null,
         worst,
         measuredOnImages: entry.images ? 1 : 0,
      };
   }

   return {
      /**
       * Adds a reading of the camera.
       * @param {string} id Ghostyle id.
       * @param {?string} direction One of DIRECTIONS, or null.
       * @param {?number} distance Distance, or null when no face was found.
       * @param {?number} coverage Paint share in this frame.
       */
      addLive(id, direction, distance, coverage = null) {
         const entry = row(id);
         if (Number.isFinite(coverage) && !entry.images) entry.coverage = coverage;
         if (!direction) return;
         const previous = entry.live[direction];
         const value = Number.isFinite(distance) ? distance : null;
         // Keep the worst reading of each direction: the smallest distance.
         if (!previous || (value ?? Infinity) < (previous.distance ?? Infinity)) {
            entry.live[direction] = { distance: value, status: statusOf(value) };
         }
      },
      /**
       * Sets the result on the start images.
       * @param {string} id Ghostyle id.
       * @param {Array<?number>} distances One distance per start image.
       * @param {?number} coverage Mean paint share on the start images.
       */
      setImages(id, distances, coverage) {
         const entry = row(id);
         entry.images = scoreResults(distances);
         if (Number.isFinite(coverage)) entry.coverage = coverage;
      },
      /**
       * Moves the results of a Ghostyle to its new id.
       * @param {string} id Old id.
       * @param {string} newId New id.
       */
      rename(id, newId) {
         const entry = rows.get(id);
         if (!entry) return;
         rows.delete(id);
         entry.id = newId;
         rows.set(newId, entry);
      },
      has: id => rows.has(id),
      hasImages: id => Boolean(rows.get(id)?.images),
      get: id => (rows.has(id) ? summary(rows.get(id)) : null),
      /** Rows in the order of the ranking. */
      ranking: () => [...rows.values()].map(summary).filter(item => item.worst).sort(compareRows),
      clear: () => rows.clear(),
   };
}
