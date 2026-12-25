/**
 * @module ghostyle-player/submit
 * @description
 * The dialog that sends a Ghostyle for a review, in the Editor and in Ghostyle
 * Transfer. It shows what the server
 * gets before the person sends it: the pattern without a face, the id, the
 * origin and the size of the file. The file has no picture and no face data.
 *
 * The backend keeps the Ghostyle in its review queue. When a reviewer accepts
 * it, the Ghostyle is in the public list and `@ghostyles` announces it on the
 * Fediverse.
 */
import { t } from '../i18n.js';
import { stringifyGhostyle } from '../ghostyle-format.mjs';
import { drawFlatGhostyle } from '../ghostyle-transfer/flat.js';

/**
 * Connects the dialog.
 * @param {HTMLDialogElement} dialog Dialog of the page.
 * @param {object} options Functions of the page.
 * @param {function(): ?object} options.getAtlas Returns the UV map, or null before it is loaded.
 * @param {function(): Promise<{id: string, renamed: boolean}>} options.send Sends the Ghostyle and returns the id
 *   that the backend accepted.
 * @param {Console} options.logger Diagnostic logger.
 * @returns {{open: function(object): void}} The dialog.
 */
export function createSubmitDialog(dialog, { getAtlas, send, logger }) {
   const byId = id => dialog.querySelector('#' + id);
   const preview = byId('ghostyle-upload-preview');
   const facts = byId('ghostyle-upload-facts');
   const sendButton = byId('ghostyle-upload-send');
   const status = byId('ghostyle-upload-status');
   const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
   let shown = null;

   function setStatus(message, kind = '') {
      status.textContent = message;
      status.dataset.kind = kind;
   }

   /** Writes the id, the origin and the size of the Ghostyle. */
   function describe(ghostyle) {
      const size = new TextEncoder().encode(stringifyGhostyle(ghostyle)).length;
      const rows = [
         [t('player_upload_id'), ghostyle.id],
         [t('gx_info_parent'), ghostyle.generator.parent],
         [t('gx_info_author'), ghostyle.author],
         [t('player_upload_shapes'), String(ghostyle.shapes.length)],
         [t('player_upload_size'), Math.max(1, Math.round(size / 1024)) + ' KB'],
      ];
      facts.replaceChildren(...rows.filter(([, value]) => value).flatMap(([name, value]) => {
         const term = document.createElement('dt');
         term.textContent = name;
         const detail = document.createElement('dd');
         detail.textContent = value;
         return [term, detail];
      }));
   }

   sendButton.addEventListener('click', async () => {
      const ghostyle = shown;
      sendButton.disabled = true;
      setStatus(t('gx_publish_sending'), 'working');
      try {
         const { id, renamed } = await send();
         if (shown !== ghostyle) return;
         describe({ ...ghostyle, id });
         sendButton.hidden = true;
         setStatus(t(renamed ? 'gx_publish_renamed' : 'player_upload_sent', { name: id }), 'ok');
      } catch (error) {
         logger.warn('The Ghostyle could not be sent', error);
         if (shown !== ghostyle) return;
         sendButton.disabled = false;
         setStatus(t('gx_publish_error'), 'error');
      }
   });
   for (const button of dialog.querySelectorAll('[data-close-panel]')) button.addEventListener('click', () => dialog.close());

   return {
      /**
       * Shows a Ghostyle before the person sends it.
       * @param {object} ghostyle Ghostyle to send.
       */
      open(ghostyle) {
         shown = ghostyle;
         const atlas = getAtlas();
         preview.hidden = !atlas;
         if (atlas) {
            drawFlatGhostyle(preview.getContext('2d'), ghostyle, atlas.uv, {
               ground: token('--gm-tool-ground'), face: token('--gm-tool-panel-raised'), line: token('--gm-tool-line'),
            });
         }
         describe(ghostyle);
         setStatus('');
         sendButton.hidden = false;
         sendButton.disabled = false;
         dialog.showModal();
      },
   };
}
