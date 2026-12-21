/** @module ghostmaxxing/share */
import { ID_PATTERN } from '../ghostyle-format.mjs';

/**
 * Builds the link that reopens one Ghostyle.
 * @param {string} id Ghostyle identifier.
 * @param {Location} [locationLike] Page location.
 * @returns {string} Absolute URL.
 */
export function shareUrl(id, locationLike = globalThis.location) {
   const url = new URL(locationLike.pathname, locationLike.origin);
   url.searchParams.set('ghostyle', id);
   return url.href;
}

/**
 * Reads the Ghostyle requested by a share link.
 * @param {Location} [locationLike] Page location.
 * @returns {{id: ?string}} Requested id, when valid.
 */
export function readShareLink(locationLike = globalThis.location) {
   const id = new URLSearchParams(locationLike.search).get('ghostyle');
   return { id: id && ID_PATTERN.test(id) ? id : null };
}

/**
 * Puts text on the clipboard. Tries the Clipboard API, then the older
 * selection command, and reports when neither worked so the caller can show
 * the text for manual copying.
 * @param {string} value Text to copy.
 * @param {object} [environment] Browser objects or test doubles.
 * @param {Navigator} [environment.browser] Navigator.
 * @param {Document} [environment.doc] Document.
 * @returns {Promise<'copied'|'manual'>} Outcome.
 */
export async function copyText(value, { browser = globalThis.navigator, doc = globalThis.document } = {}) {
   try {
      if (browser?.clipboard?.writeText) {
         await browser.clipboard.writeText(value);
         return 'copied';
      }
   } catch {
      // Permission refused or insecure context: try the selection command.
   }
   try {
      const field = doc.createElement('textarea');
      field.value = value;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      doc.body.append(field);
      field.select();
      const copied = doc.execCommand('copy');
      field.remove();
      if (copied) return 'copied';
   } catch {
      // Report manual copy below.
   }
   return 'manual';
}
