/**
 * @module join-research/receipts
 * @description
 * The receipts of the face sets that this browser sent. A receipt has the
 * identifier and the delete token of a face set: the person needs the two to
 * withdraw the consent. It has no picture. The browser storage keeps the
 * receipts, and a private link or a text file takes one out of the browser.
 */

export const RECEIPTS_KEY = 'ghostmaxxing-face-receipts-v1';
const HASH = '#receipt=';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{8,256}$/;

const isReceipt = (item) => Boolean(item) && UUID.test(item.faceSetId) && TOKEN.test(item.deleteToken);

/** The receipts of this browser, the newest one first. */
export function loadReceipts(storage = globalThis.localStorage) {
   try {
      const list = JSON.parse(storage.getItem(RECEIPTS_KEY));
      return Array.isArray(list) ? list.filter(isReceipt) : [];
   } catch {
      return [];
   }
}

/**
 * Keep one receipt. A receipt with the same identifier is replaced.
 * @returns {boolean} false when the browser storage does not work: the person must save the receipt.
 */
export function keepReceipt(receipt, storage = globalThis.localStorage) {
   const list = loadReceipts(storage);
   const index = list.findIndex((item) => item.faceSetId === receipt.faceSetId);
   if (index < 0) list.unshift(receipt); else list[index] = { ...list[index], ...receipt };
   try {
      storage.setItem(RECEIPTS_KEY, JSON.stringify(list));
      return true;
   } catch {
      return false;
   }
}

/** Remove one receipt from this browser. The pictures on the server stay. */
export function forgetReceipt(faceSetId, storage = globalThis.localStorage) {
   try {
      storage.setItem(RECEIPTS_KEY, JSON.stringify(loadReceipts(storage).filter((item) => item.faceSetId !== faceSetId)));
   } catch { /* The storage does not work, thus it has no receipt. */ }
}

/**
 * The private link of a receipt. The token is after `#`: a browser does not
 * send that part of an address to a server.
 */
export function receiptLink(receipt, page = globalThis.location) {
   return `${page.origin}${page.pathname}${HASH}${encodeURIComponent(`${receipt.faceSetId}.${receipt.deleteToken}`)}`;
}

/** The receipt of a private link, or null. */
export function receiptFromHash(hash) {
   if (!String(hash).startsWith(HASH)) return null;
   let text;
   try { text = decodeURIComponent(String(hash).slice(HASH.length)); } catch { return null; }
   const dot = text.indexOf('.');
   const receipt = { faceSetId: text.slice(0, dot).toLowerCase(), deleteToken: text.slice(dot + 1) };
   return isReceipt(receipt) ? receipt : null;
}
