/**
 * @module ghostyle-player/editor
 * @description
 * Text helpers of the Ghostyle Editor: colours for the JSON text, a
 * formatter and the download of a Ghostyle file.
 */
import { stringifyJson } from '../ghostyle-format.mjs';

const TOKEN = /("(?:[^"\\\n]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g;

/**
 * Finds the parts of a JSON text that the editor shows in colour. The text
 * does not need to be complete or valid.
 * @param {string} source Current editor draft.
 * @returns {Array.<{start: number, end: number, style: string}>} Tokens in text order.
 *   `keyword` is an object key or a literal, `string` a text value, `number` a number.
 */
export function readJson(source) {
   const tokens = [];
   for (const match of source.matchAll(TOKEN)) {
      const [whole, text, colon, number, literal] = match;
      if (text !== undefined) {
         tokens.push({ start: match.index, end: match.index + text.length, style: colon ? 'keyword' : 'string' });
      } else if (number !== undefined) {
         tokens.push({ start: match.index, end: match.index + whole.length, style: 'number' });
      } else if (literal !== undefined) {
         tokens.push({ start: match.index, end: match.index + whole.length, style: 'keyword' });
      }
   }
   return tokens;
}

/**
 * Formats a JSON draft: short values on one line, and lines of a readable
 * length. Text that is not JSON does not change.
 * @param {string} source JSON draft.
 * @returns {string} Formatted draft.
 */
export function formatJson(source) {
   try {
      return stringifyJson(JSON.parse(source));
   } catch {
      return source;
   }
}

/**
 * Mirrors the editable textarea with a decorative, scroll-synced token layer.
 * The two wrap a long line at the same place: the layer has the width of the
 * text in the control, without its scroll bar.
 * @param {HTMLTextAreaElement} input Native editable control.
 * @param {HTMLElement} code Highlighted layer excluded from the accessibility tree.
 * @returns {{update:Function}} Updates highlighting after programmatic edits.
 */
export function createSourceHighlight(input, code) {
   /** Aligns rendered token positions with the textarea. */
   function syncScroll() {
      code.style.transform = 'translateY(' + -input.scrollTop + 'px)';
   }

   /** Gives the layer the width of the text in the textarea. */
   function syncWidth() {
      const { paddingLeft, paddingRight } = getComputedStyle(input);
      code.style.width = input.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) + 'px';
      syncScroll();
   }

   /** Rebuilds the decorative token spans using plain text nodes. */
   function update() {
      const source = input.value;
      const content = document.createDocumentFragment();
      let past = 0;
      for (const token of readJson(source)) {
         content.append(source.slice(past, token.start));
         const span = document.createElement('span');
         span.className = 'source-' + token.style;
         span.textContent = source.slice(token.start, token.end);
         content.append(span);
         past = token.end;
      }
      content.append(source.slice(past));
      if (source.endsWith('\n')) content.append('\n');
      code.replaceChildren(content);
      // A text that needs a scroll bar has less space.
      syncWidth();
   }

   input.addEventListener('scroll', syncScroll);
   input.addEventListener('input', update);
   if (globalThis.ResizeObserver) new ResizeObserver(syncWidth).observe(input);
   return { update };
}

/**
 * Downloads a Ghostyle file.
 * @param {string} text Current draft, including changes that are not applied.
 * @param {string} id Ghostyle id. The file name is the id with `.json`.
 * @returns {void}
 */
export function downloadGhostyle(text, id) {
   const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
   const link = document.createElement('a');
   link.href = url;
   link.download = id.replace(/[^a-z0-9_-]/gi, '_') + '.json';
   document.body.append(link);
   link.click();
   link.remove();
   setTimeout(() => URL.revokeObjectURL(url), 1000);
}
