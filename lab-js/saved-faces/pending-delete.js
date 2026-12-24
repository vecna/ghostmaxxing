/**
 * @module saved-faces/pending-delete
 * @description
 * The deletion of a face with one second to stop it. A quick double click on
 * the face in use starts it. A click anywhere in that second cancels it.
 */

/** Time to cancel a deletion. The bar in saved-faces.css has the same time. */
export const DELETE_AFTER_MS = 1000;
/** Longest time between the two clicks of a double click. */
export const DOUBLE_CLICK_MS = 400;

/**
 * Creates the timer of one deletion. Only one deletion waits at a time.
 * @param {object} actions What to do.
 * @param {function(number): void} actions.changed Called when a deletion starts or stops waiting.
 * @param {function(number): void} actions.cancelled Called when the person cancels the deletion of a face.
 * @param {function(number): void} actions.remove Deletes a face.
 * @returns {{start: function(number): void, cancel: function(): boolean, id: ?number}} Timer.
 */
export function createPendingDelete({ changed, cancelled, remove }) {
   let id = null;
   let timer;
   return {
      /** The face that waits, or null. */
      get id() { return id; },
      start(face) {
         if (id !== null) return;
         id = face;
         timer = setTimeout(() => {
            id = null;
            remove(face);
         }, DELETE_AFTER_MS);
         changed(face);
      },
      /** Stops the deletion. It returns false when no face waits. */
      cancel() {
         if (id === null) return false;
         const face = id;
         clearTimeout(timer);
         id = null;
         changed(face);
         cancelled(face);
         return true;
      },
   };
}

/**
 * Finds the double clicks on the face in use. The first click on another face
 * only puts it in use, so a double click there does not delete it.
 * @returns {function(number, boolean, number): boolean} Takes the face, if it was in use before the
 *   click, and the time in milliseconds. Returns true for the second click of a double click.
 */
export function createDoubleClick() {
   let last = null;
   return (id, inUse, at) => {
      const second = Boolean(last && inUse && last.inUse && last.id === id && at - last.at <= DOUBLE_CLICK_MS);
      last = second ? null : { id, inUse, at };
      return second;
   };
}
