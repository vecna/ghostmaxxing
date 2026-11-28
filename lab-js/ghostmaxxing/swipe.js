/** @module ghostmaxxing/swipe */
import { swipeDecision } from './deck.js';

const EXIT_MS = 220;

/**
 * Lets a card be dragged left or right with mouse, touch or pen. The card
 * follows the pointer, and a finished drag is judged by swipeDecision.
 * @param {HTMLElement} card Element that moves.
 * @param {object} handlers Callbacks.
 * @param {Function} handlers.decide Called with 'save' or 'next' after the card has left.
 * @param {Function} [handlers.enabled] Returns false while swiping is not allowed.
 * @returns {{fling: Function}} `fling(decision)` plays the same exit for buttons and keys.
 */
export function bindSwipe(card, { decide, enabled = () => true }) {
   let drag = null;
   let busy = false;

   /** Positions the card and exposes the drag direction to the CSS. */
   function place(dx) {
      const width = card.clientWidth || 1;
      card.style.transform = dx ? `translateX(${dx}px) rotate(${(dx / width) * 9}deg)` : '';
      const pull = Math.max(-1, Math.min(1, dx / (width * 0.28)));
      card.style.setProperty('--gx-pull', pull.toFixed(3));
      if (!dx) delete card.dataset.pull;
      else card.dataset.pull = dx > 0 ? 'save' : 'next';
   }

   /** Slides the card out, reports the decision and brings the card back. */
   function fling(decision) {
      if (busy || !enabled()) return;
      busy = true;
      const width = card.clientWidth || 1;
      const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      card.dataset.leaving = '';
      place((decision === 'save' ? 1 : -1) * (reduced ? width * 0.28 : width * 1.15));
      setTimeout(() => {
         delete card.dataset.leaving;
         card.dataset.entering = '';
         place(0);
         decide(decision);
         requestAnimationFrame(() => requestAnimationFrame(() => { delete card.dataset.entering; }));
         busy = false;
      }, reduced ? 90 : EXIT_MS);
   }

   card.addEventListener('pointerdown', event => {
      if (busy || !enabled() || (event.pointerType === 'mouse' && event.button !== 0)) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, moved: false };
   });
   card.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved) {
         if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
         if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
         drag.moved = true;
         card.dataset.dragging = '';
         try { card.setPointerCapture(drag.id); } catch { /* The pointer may already be gone. */ }
      }
      place(dx);
   });
   const finish = event => {
      if (!drag || event.pointerId !== drag.id) return;
      const current = drag;
      drag = null;
      delete card.dataset.dragging;
      if (!current.moved) return;
      const decision = event.type === 'pointercancel' ? null : swipeDecision({
         dx: event.clientX - current.x,
         dy: event.clientY - current.y,
         width: card.clientWidth,
         durationMs: event.timeStamp - current.at,
      });
      if (decision) fling(decision);
      else place(0);
   };
   card.addEventListener('pointerup', finish);
   card.addEventListener('pointercancel', finish);

   return { fling };
}
