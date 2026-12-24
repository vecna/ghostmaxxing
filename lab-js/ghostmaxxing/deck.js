/** @module ghostmaxxing/deck */

export const COACH_KEY = 'ghostmaxxing-swipe-coach-seen';
/** The id of the last Ghostyle on the screen, to open the Showroom there again. */
export const LAST_KEY = 'ghostmaxxing-showroom-last';

/** Share of the card width a drag must cover to count as a swipe. */
export const SWIPE_DISTANCE_RATIO = 0.28;
/** Horizontal speed, in pixels per millisecond, that counts as a flick. */
export const SWIPE_FLICK_SPEED = 0.55;
/** Shortest drag, in pixels, a flick must still cover. */
export const SWIPE_FLICK_MIN = 24;

/**
 * One Ghostyle in the deck.
 * @typedef {object} DeckEntry
 * @property {string} id Stable identifier, also shown as the name and used in the share link.
 * @property {string} url Absolute URL of the Ghostyle JSON file.
 * @property {'default'|'api'|'session'} source Bundled with the site, received from the API, or made
 *   in this session by the automatic search.
 * @property {object} [ghostyle] The checked Ghostyle, once it is loaded.
 */

/**
 * Decides what a finished drag means.
 * @param {object} drag Measured gesture.
 * @param {number} drag.dx Horizontal travel in pixels, positive to the right.
 * @param {number} drag.dy Vertical travel in pixels.
 * @param {number} drag.width Card width in pixels.
 * @param {number} [drag.durationMs] Gesture duration, for flicks.
 * @returns {'mine'|'next'|null} Left moves on to the next Ghostyle, like a page of a book; right
 *   opens "Customize Ghostyle"; anything else is ignored.
 */
export function swipeDecision({ dx, dy, width, durationMs = Infinity }) {
   if (!Number.isFinite(dx) || !Number.isFinite(dy) || !(width > 0)) return null;
   const travel = Math.abs(dx);
   if (travel <= Math.abs(dy)) return null;
   const speed = durationMs > 0 ? travel / durationMs : 0;
   const far = travel >= width * SWIPE_DISTANCE_RATIO;
   const flick = speed >= SWIPE_FLICK_SPEED && travel >= SWIPE_FLICK_MIN;
   if (!far && !flick) return null;
   return dx > 0 ? 'mine' : 'next';
}

/**
 * Keeps the ordered list of Ghostyles and the current position.
 * @param {DeckEntry[]} [initial] Entries to start with.
 * @returns {object} Deck operations.
 */
export function createDeck(initial = []) {
   const entries = [];
   const byId = new Map();
   let index = 0;

   /** Appends entries whose id is not in the deck yet and returns how many were added. */
   function add(list) {
      let added = 0;
      for (const entry of list) {
         if (!entry?.id || byId.has(entry.id)) continue;
         byId.set(entry.id, entry);
         entries.push(entry);
         added += 1;
      }
      return added;
   }
   add(initial);

   return {
      add,
      get size() { return entries.length; },
      get index() { return index; },
      /** Entries left after the current one. */
      get remaining() { return Math.max(0, entries.length - 1 - index); },
      has: id => byId.has(id),
      get: id => byId.get(id) ?? null,
      list: () => entries.slice(),
      current: () => entries[index] ?? null,
      /**
       * Moves to the following entry and wraps to the first after the last.
       * @returns {{entry: ?DeckEntry, wrapped: boolean}} New current entry.
       */
      next() {
         if (!entries.length) return { entry: null, wrapped: false };
         const wrapped = index >= entries.length - 1;
         index = wrapped ? 0 : index + 1;
         return { entry: entries[index], wrapped };
      },
      /**
       * Moves to the entry before the current one and wraps to the last before the first.
       * @returns {?DeckEntry} New current entry.
       */
      previous() {
         if (!entries.length) return null;
         index = index > 0 ? index - 1 : entries.length - 1;
         return entries[index];
      },
      /**
       * Puts an entry just after the current one and makes it current.
       * @param {DeckEntry} entry New entry. Its id must not be in the deck.
       * @returns {boolean} Whether it was added.
       */
      insertNext(entry) {
         if (!entry?.id || byId.has(entry.id)) return false;
         byId.set(entry.id, entry);
         const position = entries.length ? index + 1 : 0;
         entries.splice(position, 0, entry);
         index = position;
         return true;
      },
      /**
       * Gives an entry another id. Its position stays the same.
       * @param {string} id Id of the entry.
       * @param {string} newId New id. It must not be in the deck.
       * @returns {boolean} Whether the id changed.
       */
      rename(id, newId) {
         const entry = byId.get(id);
         if (!entry || !newId || byId.has(newId)) return false;
         byId.delete(id);
         entry.id = newId;
         byId.set(newId, entry);
         return true;
      },
      /**
       * Makes a named entry current.
       * @param {string} id Entry identifier.
       * @returns {?DeckEntry} The entry, or null when it is not in the deck.
       */
      goTo(id) {
         const position = entries.findIndex(entry => entry.id === id);
         if (position < 0) return null;
         index = position;
         return entries[index];
      },
   };
}

/**
 * Reads a JSON value from browser storage. Storage can be blocked or empty.
 * @param {Storage} storage localStorage or a test double.
 * @param {string} key Storage key.
 * @param {*} fallback Value returned when nothing usable is stored.
 * @returns {*} Parsed value or the fallback.
 */
export function readStored(storage, key, fallback) {
   try {
      const raw = storage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
   } catch {
      return fallback;
   }
}

/**
 * Writes a JSON value to browser storage and reports whether it was kept.
 * @param {Storage} storage localStorage or a test double.
 * @param {string} key Storage key.
 * @param {*} value Serializable value.
 * @returns {boolean} False when storage refused the write.
 */
export function writeStored(storage, key, value) {
   try {
      storage.setItem(key, JSON.stringify(value));
      return true;
   } catch {
      return false;
   }
}
