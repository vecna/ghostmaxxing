/**
 * @module local-db
 * @description
 * One table of images in IndexedDB. `localStorage` has a limit of about 5 MB
 * for the full site and no binary data, so the images are here.
 */

/**
 * Opens a database with one table, and makes it the first time.
 * @param {string} name Name of the database.
 * @param {string} table Name of the table. Its key is `id`.
 * @param {string[]} [indexes] Fields with an index.
 * @returns {Promise<IDBDatabase>} Open database handle.
 */
export function openDb(name, table, indexes = []) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(table, { keyPath: 'id' });
      for (const field of indexes) store.createIndex(field, field);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Runs one request against the table.
 * @param {IDBDatabase} db Open database.
 * @param {string} table Name of the table.
 * @param {IDBTransactionMode} mode Transaction mode.
 * @param {function(IDBObjectStore): IDBRequest} work Callback issuing the request.
 * @returns {Promise<*>} Request result.
 */
export function run(db, table, mode, work) {
  return new Promise((resolve, reject) => {
    const request = work(db.transaction(table, mode).objectStore(table));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
