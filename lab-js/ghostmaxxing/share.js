/** @module ghostmaxxing/share */
import { ID_PATTERN } from '../ghostyle-format.mjs';

/**
 * Reads the Ghostyle requested by a share link.
 * @param {Location} [locationLike] Page location.
 * @returns {{id: ?string}} Requested id, when valid.
 */
export function readShareLink(locationLike = globalThis.location) {
   const id = new URLSearchParams(locationLike.search).get('ghostyle');
   return { id: id && ID_PATTERN.test(id) ? id : null };
}
