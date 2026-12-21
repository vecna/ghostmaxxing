/** @module ghostmaxxing/deck */

export const SAVED_KEY = 'ghostmaxxing-saved-ghostyles';
export const COACH_KEY = 'ghostmaxxing-swipe-coach-seen';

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
 * @property {'default'|'api'} source Bundled with the site, or received from the API.
 */

/**
 * Decides what a finished drag means.
 * @param {object} drag Measured gesture.
 * @param {number} drag.dx Horizontal travel in pixels, positive to the right.
 * @param {number} drag.dy Vertical travel in pixels.
 * @param {number} drag.width Card width in pixels.
 * @param {number} [drag.durationMs] Gesture duration, for flicks.
 * @returns {'save'|'next'|null} Right saves, left moves on, anything else is ignored.
 */
export function swipeDecision({ dx, dy, width, durationMs = Infinity }) {
   if (!Number.isFinite(dx) || !Number.isFinite(dy) || !(width > 0)) return null;
   const travel = Math.abs(dx);
   if (travel <= Math.abs(dy)) return null;
   const speed = durationMs > 0 ? travel / durationMs : 0;
   const far = travel >= width * SWIPE_DISTANCE_RATIO;
   const flick = speed >= SWIPE_FLICK_SPEED && travel >= SWIPE_FLICK_MIN;
   if (!far && !flick) return null;
   return dx > 0 ? 'save' : 'next';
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

/** Tells if a URL points to a JSON file. */
function isJsonUrl(value) {
   try {
      return new URL(value, 'https://localhost/').pathname.endsWith('.json');
   } catch {
      return false;
   }
}

/**
 * Keeps the Ghostyles saved with a right swipe. Only id, url and source are
 * stored, in this browser. An entry that does not point to a `.json` file is
 * dropped: it comes from the format before the JSON files.
 * @param {Storage} storage localStorage or a test double.
 * @returns {object} Saved-list operations.
 */
export function createSavedStore(storage) {
   const stored = readStored(storage, SAVED_KEY, []);
   let saved = (Array.isArray(stored) ? stored : [])
      .filter(item => item && typeof item.id === 'string' && typeof item.url === 'string'
         && isJsonUrl(item.url))
      .map(item => ({
         id: item.id,
         url: item.url,
         source: item.source === 'api' ? 'api' : 'default',
      }));

   return {
      list: () => saved.slice(),
      has: id => saved.some(item => item.id === id),
      /** Saves an entry once and returns whether the list changed. */
      add(entry) {
         if (!entry?.id || saved.some(item => item.id === entry.id)) return false;
         saved = [...saved, { id: entry.id, url: entry.url, source: entry.source }];
         writeStored(storage, SAVED_KEY, saved);
         return true;
      },
      /** Removes an entry and returns whether the list changed. */
      remove(id) {
         const kept = saved.filter(item => item.id !== id);
         if (kept.length === saved.length) return false;
         saved = kept;
         writeStored(storage, SAVED_KEY, saved);
         return true;
      },
   };
}
