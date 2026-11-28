/** @module ghostmaxxing/share */
import { hexToRgb, rgbToHex } from './colour.js';

/**
 * Builds the link that reopens one Ghostyle, with the colour override if any.
 * @param {string} id Ghostyle identifier.
 * @param {?string} colour Hex colour override, or null for the Ghostyle's own colours.
 * @param {Location} [locationLike] Page location.
 * @returns {string} Absolute URL.
 */
export function shareUrl(id, colour, locationLike = globalThis.location) {
   const url = new URL(locationLike.pathname, locationLike.origin);
   url.searchParams.set('ghostyle', id);
   const rgb = colour ? hexToRgb(colour) : null;
   if (rgb) url.searchParams.set('colour', rgbToHex(rgb).slice(1));
   return url.href;
}

/**
 * Reads the Ghostyle and colour requested by a share link.
 * @param {Location} [locationLike] Page location.
 * @returns {{id: ?string, colour: ?string}} Requested id and hex colour, when valid.
 */
export function readShareLink(locationLike = globalThis.location) {
   const query = new URLSearchParams(locationLike.search);
   const id = query.get('ghostyle');
   const rgb = hexToRgb(query.get('colour'));
   return {
      id: id && /^[a-z0-9][a-z0-9-]{0,63}$/.test(id) ? id : null,
      colour: rgb ? rgbToHex(rgb) : null,
   };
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
