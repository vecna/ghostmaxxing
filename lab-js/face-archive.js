/**
 * @module face-archive
 * @description
 * The faces that the tools save in this browser, in one record of
 * `localStorage`. All the tools read the same record, so a person can go from
 * one tool to another with the same face. The page Saved Faces shows and
 * changes it.
 *
 * A face has a number that never changes and is never used again, a
 * descriptor, and a `source` that says where it comes from. One face can be
 * **in use** (`activeId`): the tools that compare with one face take this one.
 *
 * Each new face has a time when it is deleted (`expiresAt`), unless the person
 * keeps it. A face that is past its time is not read any more, and `purge`
 * removes it. The start images of a face are in face-images.js.
 */
import { isFaceDescriptor } from './face-descriptor.js';

export const FACE_ARCHIVE_KEY = 'gstmxx.faces.v1';
export const FACE_DESCRIPTOR_MODEL = 'face-api-128d-v1';
/** Hours until a new face is deleted, if the person does not choose. */
export const DEFAULT_HOURS = 24;
/** Largest number of characters of a name. */
export const NAME_LENGTH = 40;

const HOUR_MS = 3600000;
const CHANGE_EVENT = 'gstmxx:faces';

/**
 * Where a face comes from.
 * @typedef {object} FaceSource
 * @property {string} tool Tool that saved it: `makeup-lab`, `makeup-inspector`, `ghostyle-showroom`,
 *   `ghostyle-editor` or `ghostyle-transfer`.
 * @property {string} version Version of the tools.
 * @property {string} input `camera` or `photo`.
 * @property {string} saved `automatic` when a tool saved it at its start, `manual` when a person did.
 * @property {number} frames Images that the descriptor was selected from.
 * @property {number} [spread] Largest distance between the descriptor and those of the other images.
 */

/**
 * A saved face.
 * @typedef {object} SavedFace
 * @property {number} id Number of the face.
 * @property {number[]} descriptor The 128 numbers of face-api.
 * @property {string} savedAt ISO date.
 * @property {string} [name] Name that the person gave.
 * @property {string} [thumbnail] JPEG data URL.
 * @property {FaceSource} [source] Missing in a face that a tool saved before this field existed.
 * @property {object} [realtime] Calibration of the Makeup Inspector.
 * @property {boolean} [kept] False when the face has a time limit.
 * @property {?number} [expiresAt] Time in milliseconds when the face is deleted, or null.
 */

/** Tells the modules of this page that the archive changed. The other windows get a `storage` event. */
function announce() {
   globalThis.window?.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Calls a function after each change of the archive, in this window or in another.
 * @param {function(): void} listener Reads the archive again.
 * @returns {function(): void} Stops the calls.
 */
export function onFaceArchiveChange(listener) {
   const stored = event => { if (event.key === FACE_ARCHIVE_KEY || event.key === null) listener(); };
   window.addEventListener('storage', stored);
   window.addEventListener(CHANGE_EVENT, listener);
   return () => {
      window.removeEventListener('storage', stored);
      window.removeEventListener(CHANGE_EVENT, listener);
   };
}

/**
 * True when a face has no time limit. A face saved before the time limit existed has none.
 * @param {SavedFace} face Face.
 * @returns {boolean} Kept.
 */
export const isKept = face => face.kept !== false;

/**
 * Opens the archive. Mutations read the latest record inside a Web Lock that
 * all the windows share, when the browser provides it.
 * @param {object} [options] Browser dependencies or test substitutes.
 * @param {Storage} [options.storage] Storage implementation.
 * @param {LockManager|null} [options.locks] Lock manager for concurrent writes.
 * @param {Console} [options.logger] Diagnostic logger.
 * @param {function(): number} [options.now] Clock in milliseconds.
 * @returns {object} Operations on the saved faces.
 */
export function createFaceArchive({
   storage,
   locks = globalThis.navigator?.locks,
   logger = console,
   now = Date.now,
} = {}) {
   const expired = face => !isKept(face) && Number.isFinite(face.expiresAt) && face.expiresAt <= now();

   /** Reads all the valid faces, also the ones that are past their time. */
   function readAll() {
      const empty = { nextId: 0, activeId: null, hours: DEFAULT_HOURS, faces: [] };
      try {
         const data = JSON.parse((storage ?? globalThis.localStorage).getItem(FACE_ARCHIVE_KEY));
         if (data?.model !== FACE_DESCRIPTOR_MODEL || !Array.isArray(data.faces)) return empty;
         const faces = data.faces.filter(face => Number.isSafeInteger(face?.id)
            && face.id >= 0 && isFaceDescriptor(face.descriptor));
         const nextId = faces.reduce((next, face) => Math.max(next, face.id + 1), 0);
         return {
            faces,
            nextId: Math.max(Number.isSafeInteger(data.nextId) ? data.nextId : 0, nextId),
            // In an older record only the Makeup Inspector had a face in use.
            activeId: (data.activeId === undefined ? data.activeRealtimeId : data.activeId) ?? null,
            hours: data.hours === null || data.hours > 0 ? data.hours : DEFAULT_HOURS,
         };
      } catch (error) {
         logger.warn('Could not read local face archive', error);
         return empty;
      }
   }

   /**
    * Reads the archive.
    * @returns {{faces: SavedFace[], activeId: ?number, hours: ?number, nextId: number}} The faces that are
    *   not past their time, the number of the face in use, and the hours until a new face is deleted
    *   (null: never).
    */
   function read() {
      const data = readAll();
      data.faces = data.faces.filter(face => !expired(face));
      if (!data.faces.some(face => face.id === data.activeId)) data.activeId = null;
      return data;
   }

   /**
    * Commits one change to the archive as a single storage write.
    * @param {function(object): *} change Updates the fresh archive and returns the result.
    * @returns {Promise<*>} The committed result, or a rejection if storage fails.
    */
   async function update(change) {
      const commit = () => {
         const data = read();
         const result = change(data);
         (storage ?? globalThis.localStorage).setItem(FACE_ARCHIVE_KEY, JSON.stringify({
            model: FACE_DESCRIPTOR_MODEL,
            ...data,
         }));
         return result;
      };
      const result = await (locks ? locks.request(FACE_ARCHIVE_KEY, commit) : commit());
      announce();
      return result;
   }

   /** The end of the time of a face that is saved now, or null when faces have no time limit. */
   const limit = hours => (hours === null ? null : now() + hours * HOUR_MS);

   /** Changes one face, if it is still there. */
   const change = (id, edit) => update(data => {
      const face = data.faces.find(item => item.id === id);
      if (face) edit(face, data);
   });

   return {
      read,

      /** The face in use, or null. */
      active() {
         const { faces, activeId } = read();
         return faces.find(face => face.id === activeId) ?? null;
      },

      /** The time when an image saved now is deleted, or null. */
      expiresAt: () => limit(read().hours),

      /**
       * Adds a face under the next number and puts it in use.
       * @param {object} face Face descriptor, ISO capture date, optional JPEG, source and calibration.
       * @returns {Promise<SavedFace>} Saved face including its number.
       */
      async save({ descriptor, savedAt, thumbnail, source, realtime }) {
         if (!isFaceDescriptor(descriptor)) throw new TypeError('Invalid face descriptor');
         const vector = Array.from(descriptor);
         return update(data => {
            const face = { id: data.nextId++, descriptor: vector, savedAt, kept: false, expiresAt: limit(data.hours) };
            if (thumbnail) face.thumbnail = thumbnail;
            if (source) face.source = source;
            if (realtime) face.realtime = realtime;
            data.faces.push(face);
            data.activeId = face.id;
            return face;
         });
      },

      /**
       * Puts a face in use.
       * @param {?number} id Number of the face. With null, no face is in use and the next tool takes a new one.
       * @returns {Promise<void>}
       */
      use: id => update(data => {
         if (id === null || data.faces.some(face => face.id === id)) data.activeId = id;
      }),

      /**
       * Gives a name to a face. The number does not change.
       * @param {number} id Number of the face.
       * @param {string} name Name. An empty name removes it.
       * @returns {Promise<void>}
       */
      rename: (id, name) => change(id, face => {
         const text = name.trim().slice(0, NAME_LENGTH);
         if (text) face.name = text;
         else delete face.name;
      }),

      /**
       * Keeps a face until the person deletes it, or gives it a time limit that starts now.
       * @param {number} id Number of the face.
       * @param {boolean} kept Keep it.
       * @returns {Promise<void>}
       */
      keep: (id, kept) => change(id, (face, data) => {
         face.kept = kept;
         face.expiresAt = kept ? null : limit(data.hours);
      }),

      /**
       * Changes the time limit of the new faces, and of the saved faces that are not kept.
       * The time starts now, so that no face is deleted at once.
       * @param {?number} hours Hours, or null for no limit.
       * @returns {Promise<void>}
       */
      setHours: hours => update(data => {
         data.hours = hours;
         for (const face of data.faces) if (!isKept(face)) face.expiresAt = limit(hours);
      }),

      /**
       * Deletes a face. If it was in use, no face is in use.
       * @param {number} id Number of the face.
       * @returns {Promise<void>}
       */
      remove: id => update(data => {
         data.faces = data.faces.filter(face => face.id !== id);
         if (data.activeId === id) data.activeId = null;
      }),

      /** Deletes all the faces. Their numbers are not used again. */
      clear: () => update(data => {
         data.faces = [];
         data.activeId = null;
      }),

      /**
       * Deletes the faces that are past their time.
       * @returns {Promise<boolean>} True when it deleted a face.
       */
      async purge() {
         if (!readAll().faces.some(expired)) return false;
         await update(() => {});
         return true;
      },
   };
}
