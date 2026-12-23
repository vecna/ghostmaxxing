/**
 * @module ghostyle-player/draft
 * @description
 * What a change in the Editor does to a Ghostyle. A Ghostyle of the list, a
 * file from another tool and a Ghostyle that was sent for a review do not
 * change: the first change makes a new Ghostyle with its own id, and
 * `generator.parent` has the id of the first one. The next changes are made in
 * the new Ghostyle.
 *
 * `generator`, `measured` and `author` tell facts about one file. The new
 * Ghostyle does not copy them: a measurement of another file is not a
 * measurement of this one.
 */
import { GHOSTYLE_FORMAT, GHOSTYLE_MESH } from '../ghostyle-format.mjs';

const TOOL = 'ghostyle-editor';
/** Changes that the Editor can make, as `generator.method` writes them. */
export const METHODS = Object.freeze(['brush', 'colours', 'json']);

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Tells if two Ghostyles have the same content. The layout of the text does not count.
 * @param {?object} a Ghostyle.
 * @param {?object} b Ghostyle.
 * @returns {boolean} Same content.
 */
export function isSameGhostyle(a, b) {
   return equal(a, b);
}

/** Adds a change to `generator.method`, such as `brush-colours`. */
function addMethod(method, added) {
   const names = [...String(method ?? '').split('-'), added];
   return METHODS.filter(name => names.includes(name)).join('-');
}

/**
 * Makes a new Ghostyle from a changed one.
 * @param {?object} base The Ghostyle before the change, or null for a drawing without a Ghostyle.
 * @param {object} changed The Ghostyle after the change, or only its `shapes`.
 * @param {object} details Details of the new Ghostyle.
 * @param {string} details.id New id.
 * @param {string} details.method One of METHODS.
 * @param {string} [details.created] Date as YYYY-MM-DD. The default is today.
 * @returns {object} A Ghostyle.
 */
export function forkGhostyle(base, changed, { id, method, created = today() }) {
   /** A field that the person wrote. A field that comes from the base is not one. */
   const written = key => (changed[key] !== undefined && !equal(changed[key], base?.[key]) ? { [key]: changed[key] } : {});
   return {
      format: GHOSTYLE_FORMAT,
      id,
      mesh: GHOSTYLE_MESH,
      ...written('author'),
      created,
      generator: { tool: TOOL, method, ...(base && { parent: base.id }) },
      shapes: changed.shapes,
   };
}

/**
 * Puts new shapes in a Ghostyle that the Editor made.
 * @param {object} ghostyle A Ghostyle made by the Editor.
 * @param {object[]} shapes New shapes.
 * @param {string} method One of METHODS.
 * @returns {object} The Ghostyle with the same id.
 */
export function updateGhostyle(ghostyle, shapes, method) {
   const generator = { ...ghostyle.generator, method: addMethod(ghostyle.generator.method, method) };
   return { ...ghostyle, generator, shapes };
}

/**
 * Tells if a change stays in this Ghostyle, or makes a new one.
 * @param {?object} entry Entry of the Editor.
 * @returns {boolean} True for a Ghostyle that the Editor made and that was not sent.
 */
export function isDraft(entry) {
   return Boolean(entry?.own && !entry.sent && entry.ghostyle?.generator.tool === TOOL);
}
