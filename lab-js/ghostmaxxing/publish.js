/**
 * @module ghostmaxxing/publish
 * @description
 * Sends a Ghostyle of this session to the review queue, for the Showroom, the
 * Editor and Ghostyle Transfer. The backend refuses an id that another Ghostyle has. The Ghostyle
 * then gets another number, and the tool sends it again.
 */
import { renumberGhostyleId } from '../ghostyle-id.mjs';

/** Times that a Ghostyle is sent again with another number. The backend accepts 10 requests in one hour. */
export const PUBLISH_RETRIES = 5;

/**
 * Sends a Ghostyle until its id is free.
 *
 * `rename` runs before the Ghostyle is sent again, not after. If the answer
 * is then lost, the person sends the same file with the same id, and the
 * backend recognises it.
 * @param {object} ghostyle Ghostyle to send.
 * @param {object} actions Functions of the page.
 * @param {function(object): Promise<*>} actions.submit Sends a Ghostyle. It fails with the code `id_in_use` when the id is not free.
 * @param {function(string): object} actions.rename Gives the Ghostyle a new id and returns the Ghostyle.
 * @param {function(string): boolean} [actions.taken] Tells if the page has a Ghostyle with this id.
 * @returns {Promise<{id: string, renamed: boolean}>} The id that the backend accepted.
 */
export async function publishGhostyle(ghostyle, { submit, rename, taken = () => false }) {
   const first = ghostyle.id;
   const refused = new Set();
   let current = ghostyle;
   for (let retry = 0; ; retry += 1) {
      try {
         await submit(current);
         return { id: current.id, renamed: current.id !== first };
      } catch (error) {
         if (error.code !== 'id_in_use' || retry >= PUBLISH_RETRIES) throw error;
         refused.add(current.id);
         current = rename(renumberGhostyleId(current.id, id => refused.has(id) || taken(id)));
      }
   }
}
