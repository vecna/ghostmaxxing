/**
 * @module ghostyle-player/view
 * @description
 * Zoom of the camera picture in the Editor, for work on a small part of the
 * face. The wheel and a pinch zoom at the pointer. A drag moves the enlarged
 * picture. The zoom is a CSS transform of the element that contains the camera
 * and its layers: the pixels of the layers do not change, so the reading, an
 * image and a video always have the whole picture.
 */

export const MAX_ZOOM = 8;
/** Zoom of one press of a button. */
const STEP = 1.5;
/** Movement, in screen pixels, after which a press is a drag and not a click. */
const DRAG_PX = 4;
/** Pixels in one line of a wheel that counts lines. */
const LINE_PX = 33;

/**
 * Part of the picture on the screen. `x` and `y` are the place of the left and
 * top edge of the picture, in widths and heights of the frame.
 * @typedef {{scale: number, x: number, y: number}} View
 */

/** The whole picture. @type {View} */
export const WHOLE = Object.freeze({ scale: 1, x: 0, y: 0 });

/** Keeps the zoom in its range, and the frame full. */
function limited({ scale, x, y }) {
   const inside = value => Math.min(0, Math.max(1 - scale, value));
   return { scale, x: inside(x), y: inside(y) };
}

/**
 * Changes the zoom. The part of the picture at one place stays at that place.
 * @param {View} view View before the change.
 * @param {number} zoom New zoom. The result is from 1 to `MAX_ZOOM`.
 * @param {{x: number, y: number}} at Place in the frame, from 0 to 1.
 * @returns {View} New view.
 */
export function zoomAt(view, zoom, at) {
   const scale = Math.min(MAX_ZOOM, Math.max(1, zoom));
   const ratio = scale / view.scale;
   return limited({ scale, x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio });
}

/**
 * Moves the picture.
 * @param {View} view View before the change.
 * @param {number} dx Movement to the right, in widths of the frame.
 * @param {number} dy Movement down, in heights of the frame.
 * @returns {View} New view.
 */
export function moveBy(view, dx, dy) {
   return limited({ ...view, x: view.x + dx, y: view.y + dy });
}

/**
 * Adds the zoom to the camera picture.
 * @param {HTMLElement} picture Element with the camera and its layers. It fills its parent, the frame.
 * @param {object} options Callbacks.
 * @param {function(): boolean} options.drawing Tells if a drag draws. Then only Shift and a drag move the picture.
 * @param {function(): void} options.interrupt Called when a second finger starts a pinch.
 * @param {function(View): void} options.changed Called with each new view.
 * @returns {{zoomBy: function(number): void, reset: function(): void, scale: number}} Operations.
 */
export function createView(picture, { drawing, interrupt, changed }) {
   const frame = picture.parentElement;
   /** Pointers that are down, by id, with their last place. */
   const pointers = new Map();
   let view = WHOLE;
   /** The pointer that can move the picture. */
   let dragged = null;
   /** A drag or a pinch since the first pointer came down: the click at its end does nothing. */
   let moved = false;

   function show(next) {
      view = next;
      picture.style.transform = view.scale === 1 ? '' : `translate(${view.x * 100}%, ${view.y * 100}%) scale(${view.scale})`;
      picture.toggleAttribute('data-zoomed', view.scale > 1);
      changed(view);
   }

   /** Place of a pointer in the frame, from 0 to 1. */
   function place({ clientX, clientY }) {
      const bounds = frame.getBoundingClientRect();
      return { x: (clientX - bounds.left) / bounds.width, y: (clientY - bounds.top) / bounds.height };
   }

   /** Centre of the first two pointers and their distance in screen pixels. */
   function pinch() {
      const [a, b] = [...pointers.values()];
      return {
         centre: place({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }),
         distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
      };
   }

   picture.addEventListener('pointerdown', event => {
      if (event.isPrimary) {
         pointers.clear();
         moved = false;
      }
      if (event.button !== 0) return;
      pointers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
      if (pointers.size === 2) {
         moved = true;
         dragged = null;
         interrupt();
      } else if (pointers.size === 1 && (event.shiftKey || !drawing())) {
         dragged = event.pointerId;
      }
   });
   picture.addEventListener('pointermove', event => {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      // The button came up outside the picture.
      if (!event.buttons) return release(event);
      const { clientX, clientY } = event;
      if (pointers.size === 2) {
         const before = pinch();
         pointers.set(event.pointerId, { clientX, clientY });
         const after = pinch();
         const next = zoomAt(view, view.scale * after.distance / before.distance, before.centre);
         show(moveBy(next, after.centre.x - before.centre.x, after.centre.y - before.centre.y));
         return;
      }
      if (dragged !== event.pointerId) return;
      if (!moved) {
         if (Math.hypot(clientX - last.clientX, clientY - last.clientY) < DRAG_PX) return;
         moved = true;
         picture.setPointerCapture(event.pointerId);
         picture.toggleAttribute('data-dragged', true);
      }
      const from = place(last);
      const to = place(event);
      pointers.set(event.pointerId, { clientX, clientY });
      show(moveBy(view, to.x - from.x, to.y - from.y));
   });
   function release(event) {
      pointers.delete(event.pointerId);
      if (dragged !== event.pointerId) return;
      dragged = null;
      picture.toggleAttribute('data-dragged', false);
   }
   picture.addEventListener('pointerup', release);
   picture.addEventListener('pointercancel', release);
   // The browser sends a click after a drag. It is not for the picture.
   picture.addEventListener('click', event => {
      if (moved) event.stopImmediatePropagation();
   }, true);
   picture.addEventListener('wheel', event => {
      event.preventDefault();
      const pixels = event.deltaY * (event.deltaMode ? LINE_PX : 1);
      // A pinch on a trackpad is a wheel with Ctrl, in small steps.
      show(zoomAt(view, view.scale * Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002)), place(event)));
   }, { passive: false });

   return {
      /**
       * Changes the zoom at the centre of the frame.
       * @param {number} steps Presses of a button, less than 0 for a smaller picture.
       */
      zoomBy: steps => show(zoomAt(view, view.scale * STEP ** steps, { x: 0.5, y: 0.5 })),
      /** Shows the whole picture. */
      reset: () => show(WHOLE),
      get scale() { return view.scale; },
   };
}
