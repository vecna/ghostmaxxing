/**
 * The Ghostyle files that a maintenance script measures, from the ids of the
 * command line. `false-positives.cjs` and `ghostyle-fuzz.cjs` use it.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const CONTROLS = path.join(__dirname, 'false-positives', 'controls');

/**
 * `all` is each Ghostyle of ghostyles.json. `controls` is each pattern of
 * scripts-dev/false-positives/controls/: they are not in the gallery, because
 * they are there to check the measurement.
 *
 * @param {string[]} ids
 * @returns {{id: string, name: string, file: string, url: string}[]} `file` is relative to the repository.
 */
function resolveGhostyles(ids) {
   const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'ghostyles.json'), 'utf8')).map(({ id, url }) => ({ id, file: url }));
   const controls = fs.readdirSync(CONTROLS).filter((name) => name.endsWith('.json')).sort()
      .map((name) => ({ id: name.slice(0, -5), file: path.relative(ROOT, path.join(CONTROLS, name)).split(path.sep).join('/') }));
   const groups = { all: list, controls };
   const chosen = ids.flatMap((id) => {
      if (Object.hasOwn(groups, id)) return groups[id];
      const entry = [...list, ...controls].find((g) => g.id === id);
      if (!entry) throw new Error(`Ghostyle ${id} is not in ghostyles.json and is not a control`);
      return [entry];
   });
   const unique = new Map(chosen.map((entry) => [entry.id, entry]));
   return [...unique.values()].map(({ id, file }) => ({ id, name: id, file, url: `/${file}` }));
}

module.exports = { resolveGhostyles };
