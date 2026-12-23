/**
 * @module ghostyle-format
 * @description
 * The Ghostyle file format: a JSON document that lists shapes on the
 * MediaPipe face mesh. This module checks a Ghostyle, converts its points to
 * UV coordinates and paints it on a UV texture. It has no side effects and
 * runs in the browser and in Node.js.
 *
 * A point is a mesh vertex index (0 to 467), or `[index, dx, dy]`: the vertex
 * moved by `dx` and `dy` thousandths of the UV map. The axes are those of the
 * UV map seen as a photograph of the face: `dx` goes to the right of the
 * photograph (the left side of the person), `dy` goes up (to the forehead).
 *
 * The keys of a shape are names of the Canvas 2D API: `fill`, `stroke`,
 * `globalAlpha`, `lineWidth`, `createLinearGradient` and others. Lengths are
 * in thousandths of the UV map, angles in degrees.
 *
 * A Ghostyle has no name and no free text description. `generator` tells
 * where it comes from: the tool that made it (`tool`), and for a Ghostyle
 * made from another one, the id of that Ghostyle (`parent`) and how it was
 * changed (`method`).
 */

/** Value of the `format` field. */
export const GHOSTYLE_FORMAT = 'ghostyle/1';

/** Value of the `mesh` field: the topology that the point indices refer to. */
export const GHOSTYLE_MESH = 'mediapipe-face-468';

/** Number of mesh vertices that a point can refer to. The iris (468 to 477) is excluded. */
export const MESH_POINT_COUNT = 468;

/** Side of the square UV texture, in pixels. */
export const TEXTURE_SIZE = 1024;

/** Units in one side of the UV map. Offsets and lengths are in these units. */
export const MAP_UNITS = 1000;

/** File extension of a Ghostyle. */
export const GHOSTYLE_EXTENSION = '.json';

/** Size limits. A file above a limit is refused before it is painted. */
export const LIMITS = Object.freeze({
   bytes: 256 * 1024,
   shapes: 500,
   points: 20000,
   pathsPerShape: 1000,
   colorStops: 16,
   authorLength: 200,
   generatorName: 40,
   offset: 1000,
   length: 200,
   dashSegments: 16,
});

/** Pattern of a Ghostyle id: lower case letters, digits and hyphens, 3 to 64 characters. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const TOP_KEYS = new Set(['format', 'id', 'mesh', 'author', 'created', 'generator', 'measured', 'shapes']);

/** Pattern of `generator.tool` and `generator.method`: lower case letters, digits and hyphens. */
export const GENERATOR_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** The `globalCompositeOperation` of an eraser: the shape removes the paint of the shapes before it. */
export const ERASE = 'destination-out';

/** Values of `globalCompositeOperation` that a shape can use. */
export const COMPOSITE_OPERATIONS = Object.freeze([
   'source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
   'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity', ERASE,
]);

/**
 * Tells if a shape puts paint on the face. An eraser does not, and its colour has no effect.
 * @param {object} shape Shape of a Ghostyle.
 * @returns {boolean} False for an eraser.
 */
export function hasPaint(shape) {
   return shape.globalCompositeOperation !== ERASE;
}

const ENUMS = {
   fillRule: ['nonzero', 'evenodd'],
   lineCap: ['butt', 'round', 'square'],
   lineJoin: ['miter', 'round', 'bevel'],
   globalCompositeOperation: COMPOSITE_OPERATIONS,
};

/** Keys of a shape, in the order that the documentation lists them. */
export const SHAPE_KEYS = Object.freeze([
   'points', 'paths', 'fill', 'stroke', 'fillRule', 'closePath', 'globalAlpha', 'globalCompositeOperation',
   'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'setLineDash', 'lineDashOffset',
   'shadowBlur', 'shadowColor', 'shadowOffsetX', 'shadowOffsetY',
]);
const SHAPE_KEY_SET = new Set(SHAPE_KEYS);

/** Gradient constructors and the arguments that each one takes. */
export const GRADIENTS = Object.freeze({
   createLinearGradient: ['point', 'point'],
   createRadialGradient: ['point', 'length', 'point', 'length'],
   createConicGradient: ['angle', 'point'],
});

const NAMED_COLORS = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue '
   + 'blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue '
   + 'darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid '
   + 'darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink '
   + 'deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold '
   + 'goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush '
   + 'lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey '
   + 'lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime '
   + 'limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen '
   + 'mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin '
   + 'navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise '
   + 'palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue '
   + 'saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow '
   + 'springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen '
   + 'transparent').split(' '));

const NUMBER = '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[+-]?\\d+)?';
const PERCENT = `${NUMBER}%`;
const ALPHA = `(?:${NUMBER}|${PERCENT})`;
const HUE = `${NUMBER}(?:deg|rad|grad|turn)?`;
const RGB_LEGACY = new RegExp(`^rgba?\\(\\s*(?:(?:${NUMBER}\\s*,\\s*${NUMBER}\\s*,\\s*${NUMBER})|(?:${PERCENT}\\s*,\\s*${PERCENT}\\s*,\\s*${PERCENT}))(?:\\s*,\\s*${ALPHA})?\\s*\\)$`, 'i');
const RGB_MODERN = new RegExp(`^rgba?\\(\\s*(?:${NUMBER}|${PERCENT})\\s+(?:${NUMBER}|${PERCENT})\\s+(?:${NUMBER}|${PERCENT})(?:\\s*\\/\\s*${ALPHA})?\\s*\\)$`, 'i');
const HSL_LEGACY = new RegExp(`^hsla?\\(\\s*${HUE}\\s*,\\s*${PERCENT}\\s*,\\s*${PERCENT}(?:\\s*,\\s*${ALPHA})?\\s*\\)$`, 'i');
const HSL_MODERN = new RegExp(`^hsla?\\(\\s*${HUE}\\s+${PERCENT}\\s+${PERCENT}(?:\\s*\\/\\s*${ALPHA})?\\s*\\)$`, 'i');
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * Tells if a value is a CSS colour that every browser paints the same way:
 * a hex colour, `rgb()`, `rgba()`, `hsl()`, `hsla()`, a named colour or
 * `transparent`.
 *
 * @param {*} value - Value to check.
 * @returns {boolean} `true` for a supported CSS colour.
 */
export function isCssColor(value) {
   if (typeof value !== 'string' || value.length > 64) return false;
   const text = value.trim();
   return HEX.test(text) || NAMED_COLORS.has(text.toLowerCase())
      || RGB_LEGACY.test(text) || RGB_MODERN.test(text) || HSL_LEGACY.test(text) || HSL_MODERN.test(text);
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isFiniteNumber = value => typeof value === 'number' && Number.isFinite(value);

/**
 * Tells if a value is a valid point: a vertex index, or `[index, dx, dy]`.
 *
 * @param {*} point - Value to check.
 * @returns {boolean} `true` for a valid point.
 */
export function isPoint(point) {
   if (Number.isInteger(point)) return point >= 0 && point < MESH_POINT_COUNT;
   return Array.isArray(point) && point.length === 3
      && Number.isInteger(point[0]) && point[0] >= 0 && point[0] < MESH_POINT_COUNT
      && isFiniteNumber(point[1]) && Math.abs(point[1]) <= LIMITS.offset
      && isFiniteNumber(point[2]) && Math.abs(point[2]) <= LIMITS.offset;
}

function checkLength(value, where, errors, { min = 0, max = LIMITS.length } = {}) {
   if (!isFiniteNumber(value) || value < min || value > max) {
      errors.push(`${where}: must be a number from ${min} to ${max} thousandths of the UV map`);
   }
}

function checkPaint(value, where, errors) {
   if (typeof value === 'string') {
      if (!isCssColor(value)) errors.push(`${where}: "${value}" is not a supported CSS colour`);
      return;
   }
   if (!isObject(value)) {
      errors.push(`${where}: must be a CSS colour or a gradient`);
      return;
   }
   const constructors = Object.keys(value).filter(key => key in GRADIENTS);
   const unknown = Object.keys(value).filter(key => !(key in GRADIENTS) && key !== 'addColorStop');
   if (unknown.length) errors.push(`${where}: unknown key ${unknown.map(key => `"${key}"`).join(', ')}`);
   if (constructors.length !== 1) {
      errors.push(`${where}: must have one of ${Object.keys(GRADIENTS).join(', ')}`);
   } else {
      const name = constructors[0];
      const types = GRADIENTS[name];
      const args = value[name];
      if (!Array.isArray(args) || args.length !== types.length) {
         errors.push(`${where}.${name}: must be a list of ${types.length} values (${types.join(', ')})`);
      } else {
         types.forEach((type, i) => {
            const at = `${where}.${name}[${i}]`;
            if (type === 'point' && !isPoint(args[i])) errors.push(`${at}: not a valid point`);
            if (type === 'length') checkLength(args[i], at, errors, { max: MAP_UNITS });
            if (type === 'angle' && !isFiniteNumber(args[i])) errors.push(`${at}: must be an angle in degrees`);
         });
      }
   }
   const stops = value.addColorStop;
   if (!Array.isArray(stops) || stops.length < 1 || stops.length > LIMITS.colorStops) {
      errors.push(`${where}.addColorStop: must be a list of 1 to ${LIMITS.colorStops} [offset, colour] pairs`);
      return;
   }
   stops.forEach((stop, i) => {
      const at = `${where}.addColorStop[${i}]`;
      if (!Array.isArray(stop) || stop.length !== 2) {
         errors.push(`${at}: must be [offset, colour]`);
         return;
      }
      if (!isFiniteNumber(stop[0]) || stop[0] < 0 || stop[0] > 1) errors.push(`${at}: offset must be from 0 to 1`);
      if (!isCssColor(stop[1])) errors.push(`${at}: "${stop[1]}" is not a supported CSS colour`);
   });
}

function checkShape(shape, where, errors, counter) {
   if (!isObject(shape)) {
      errors.push(`${where}: must be an object`);
      return;
   }
   for (const key of Object.keys(shape)) {
      if (!SHAPE_KEY_SET.has(key)) errors.push(`${where}: unknown key "${key}"`);
   }
   const hasPoints = 'points' in shape;
   const hasPaths = 'paths' in shape;
   if (hasPoints === hasPaths) {
      errors.push(`${where}: must have "points" or "paths", not both`);
   }
   const paths = hasPaths ? shape.paths : [shape.points];
   const pathsWhere = hasPaths ? `${where}.paths` : `${where}.points`;
   if (hasPaths && (!Array.isArray(paths) || paths.length < 1 || paths.length > LIMITS.pathsPerShape)) {
      errors.push(`${pathsWhere}: must be a list of 1 to ${LIMITS.pathsPerShape} lists of points`);
   } else if (hasPoints || hasPaths) {
      const minimum = 'fill' in shape ? 3 : 1;
      paths.forEach((path, p) => {
         const at = hasPaths ? `${pathsWhere}[${p}]` : pathsWhere;
         if (!Array.isArray(path) || path.length < minimum) {
            errors.push(`${at}: must be a list of at least ${minimum} points`);
            return;
         }
         counter.points += path.length;
         path.forEach((point, i) => {
            if (!isPoint(point)) errors.push(`${at}[${i}]: not a valid point (index 0 to ${MESH_POINT_COUNT - 1}, or [index, dx, dy])`);
         });
      });
   }
   if (!('fill' in shape) && !('stroke' in shape)) errors.push(`${where}: must have "fill", "stroke" or both`);
   if ('fill' in shape) checkPaint(shape.fill, `${where}.fill`, errors);
   if ('stroke' in shape) checkPaint(shape.stroke, `${where}.stroke`, errors);
   for (const [key, values] of Object.entries(ENUMS)) {
      if (key in shape && !values.includes(shape[key])) errors.push(`${where}.${key}: must be one of ${values.join(', ')}`);
   }
   if ('closePath' in shape && typeof shape.closePath !== 'boolean') errors.push(`${where}.closePath: must be true or false`);
   if ('globalAlpha' in shape && (!isFiniteNumber(shape.globalAlpha) || shape.globalAlpha < 0 || shape.globalAlpha > 1)) {
      errors.push(`${where}.globalAlpha: must be a number from 0 to 1`);
   }
   if ('lineWidth' in shape) checkLength(shape.lineWidth, `${where}.lineWidth`, errors, { min: 0.1 });
   if ('miterLimit' in shape && (!isFiniteNumber(shape.miterLimit) || shape.miterLimit < 1 || shape.miterLimit > 100)) {
      errors.push(`${where}.miterLimit: must be a number from 1 to 100`);
   }
   if ('setLineDash' in shape) {
      const dash = shape.setLineDash;
      if (!Array.isArray(dash) || dash.length > LIMITS.dashSegments) {
         errors.push(`${where}.setLineDash: must be a list of at most ${LIMITS.dashSegments} lengths`);
      } else {
         dash.forEach((length, i) => checkLength(length, `${where}.setLineDash[${i}]`, errors));
      }
   }
   if ('lineDashOffset' in shape) checkLength(shape.lineDashOffset, `${where}.lineDashOffset`, errors, { min: -LIMITS.length });
   if ('shadowBlur' in shape) checkLength(shape.shadowBlur, `${where}.shadowBlur`, errors);
   if ('shadowOffsetX' in shape) checkLength(shape.shadowOffsetX, `${where}.shadowOffsetX`, errors, { min: -LIMITS.length });
   if ('shadowOffsetY' in shape) checkLength(shape.shadowOffsetY, `${where}.shadowOffsetY`, errors, { min: -LIMITS.length });
   if ('shadowColor' in shape && !isCssColor(shape.shadowColor)) errors.push(`${where}.shadowColor: "${shape.shadowColor}" is not a supported CSS colour`);
}

/** Checks `generator`: the tool that made the Ghostyle, and its parent and method if it has them. */
function checkGenerator(generator, errors) {
   const name = `1 to ${LIMITS.generatorName} lower case letters, digits or hyphens`;
   if (!isObject(generator)) {
      errors.push('generator: must be an object with the "tool" that made the Ghostyle');
      return;
   }
   if (typeof generator.tool !== 'string' || !GENERATOR_NAME_PATTERN.test(generator.tool)) {
      errors.push(`generator.tool: must have ${name}`);
   }
   if ('parent' in generator && (typeof generator.parent !== 'string' || !ID_PATTERN.test(generator.parent))) {
      errors.push('generator.parent: must be the id of a Ghostyle');
   }
   if ('method' in generator && (typeof generator.method !== 'string' || !GENERATOR_NAME_PATTERN.test(generator.method))) {
      errors.push(`generator.method: must have ${name}`);
   }
}

/**
 * Checks a Ghostyle against the format. The check is the same in the
 * browser, in Node.js and in the validation script.
 *
 * @param {*} ghostyle - Parsed JSON value.
 * @returns {{ ok: boolean, errors: string[] }} The result, with one message for each problem.
 */
export function validateGhostyle(ghostyle) {
   const errors = [];
   if (!isObject(ghostyle)) return { ok: false, errors: ['The Ghostyle must be a JSON object'] };
   for (const key of Object.keys(ghostyle)) {
      if (!TOP_KEYS.has(key)) errors.push(`unknown key "${key}"`);
   }
   if (ghostyle.format !== GHOSTYLE_FORMAT) errors.push(`format: must be "${GHOSTYLE_FORMAT}"`);
   if (typeof ghostyle.id !== 'string' || !ID_PATTERN.test(ghostyle.id)) {
      errors.push('id: must have 3 to 64 lower case letters, digits or hyphens, and start and end with a letter or a digit');
   }
   if (ghostyle.mesh !== GHOSTYLE_MESH) errors.push(`mesh: must be "${GHOSTYLE_MESH}"`);
   if ('author' in ghostyle && (typeof ghostyle.author !== 'string' || !ghostyle.author.trim()
      || ghostyle.author.length > LIMITS.authorLength)) {
      errors.push(`author: must be a text of 1 to ${LIMITS.authorLength} characters`);
   }
   if ('created' in ghostyle && (typeof ghostyle.created !== 'string' || !DATE_PATTERN.test(ghostyle.created)
      || Number.isNaN(Date.parse(ghostyle.created)))) {
      errors.push('created: must be a date as YYYY-MM-DD');
   }
   checkGenerator(ghostyle.generator, errors);
   if ('measured' in ghostyle && !isObject(ghostyle.measured)) errors.push('measured: must be an object');
   if (!Array.isArray(ghostyle.shapes) || ghostyle.shapes.length < 1 || ghostyle.shapes.length > LIMITS.shapes) {
      errors.push(`shapes: must be a list of 1 to ${LIMITS.shapes} shapes`);
   } else {
      const counter = { points: 0 };
      ghostyle.shapes.forEach((shape, i) => checkShape(shape, `shapes[${i}]`, errors, counter));
      if (counter.points > LIMITS.points) errors.push(`shapes: ${counter.points} points, the limit is ${LIMITS.points}`);
   }
   return { ok: errors.length === 0, errors };
}

/**
 * Parses and checks the text of a Ghostyle file.
 *
 * @param {string} text - Content of a `.json` Ghostyle file.
 * @returns {object} The Ghostyle.
 * @throws {Error} When the text is too large, is not JSON or does not agree with the format.
 *   The `errors` property of the error lists each problem.
 */
export function parseGhostyle(text) {
   const bytes = typeof TextEncoder === 'function' ? new TextEncoder().encode(text).length : text.length;
   if (bytes > LIMITS.bytes) throw Object.assign(new Error(`The Ghostyle has ${bytes} bytes, the limit is ${LIMITS.bytes}`), { errors: [] });
   let ghostyle;
   try {
      ghostyle = JSON.parse(text);
   } catch (error) {
      throw Object.assign(new Error(`The Ghostyle is not valid JSON: ${error.message}`), { errors: [] });
   }
   const { ok, errors } = validateGhostyle(ghostyle);
   if (!ok) throw Object.assign(new Error(`The Ghostyle has ${errors.length} error(s): ${errors[0]}`), { errors });
   return ghostyle;
}

/** Longest line of a Ghostyle file, in characters. Only a text that is longer makes a longer line. */
export const LINE_WIDTH = 72;

/** Writes a JSON value on one line, with a space after each comma. */
function writeInline(value) {
   if (Array.isArray(value)) return `[${value.map(writeInline).join(', ')}]`;
   if (!isObject(value)) return JSON.stringify(value) ?? 'null';
   const fields = Object.keys(value).filter(key => value[key] !== undefined)
      .map(key => `${JSON.stringify(key)}: ${writeInline(value[key])}`);
   return fields.length ? `{ ${fields.join(', ')} }` : '{}';
}

/** Tells if a value is a text, a number or a list of them, such as a point or a colour stop. */
const isSimple = value => (Array.isArray(value) ? value.every(item => item === null || typeof item !== 'object')
   : value === null || typeof value !== 'object');

/** Writes a JSON value after `used` characters of its line. The lines that follow start with `indent`. */
function writeValue(value, indent, used) {
   const inline = writeInline(value);
   // One character is for the comma after the value.
   const fits = (text, start) => start + text.length < LINE_WIDTH;
   if (value === null || typeof value !== 'object' || fits(inline, used)) return inline;
   const inner = `${indent}  `;
   if (!Array.isArray(value)) {
      const fields = Object.keys(value).filter(key => value[key] !== undefined).map(key => {
         const name = `${inner}${JSON.stringify(key)}: `;
         return name + writeValue(value[key], inner, name.length);
      });
      return `{\n${fields.join(',\n')}\n${indent}}`;
   }
   const items = value.map(writeInline);
   if (!value.every(isSimple) || !items.every(item => fits(item, inner.length))) {
      return `[\n${value.map(item => inner + writeValue(item, inner, inner.length)).join(',\n')}\n${indent}]`;
   }
   // A list of points or of numbers: as many on each line as the line can have.
   const lines = [];
   let line = inner + items[0];
   for (const item of items.slice(1)) {
      if (fits(item, line.length + 2)) {
         line += `, ${item}`;
      } else {
         lines.push(line);
         line = inner + item;
      }
   }
   return `[\n${[...lines, line].join(',\n')}\n${indent}]`;
}

/**
 * Writes a JSON value as text that a person can read and edit: a short value
 * is on one line, and a long one has lines of at most `LINE_WIDTH` characters.
 *
 * @param {*} value - A JSON value.
 * @returns {string} JSON text that ends with a new line.
 */
export function stringifyJson(value) {
   return `${writeValue(value, '', 0)}\n`;
}

/**
 * Writes a Ghostyle as the text of a file.
 *
 * @param {object} ghostyle - A valid Ghostyle.
 * @returns {string} JSON text that ends with a new line.
 */
export function stringifyGhostyle(ghostyle) {
   return stringifyJson(ghostyle);
}

/**
 * Converts a point to UV coordinates.
 *
 * @param {number|number[]} point - Vertex index, or `[index, dx, dy]`.
 * @param {number[][]} uv - UV coordinates of the mesh vertices (`face_canonical_uv.json`).
 * @returns {number[]} `[u, v]`, as fractions of the UV map.
 */
export function resolvePoint(point, uv) {
   if (Number.isInteger(point)) return [uv[point][0], uv[point][1]];
   const [index, dx, dy] = point;
   return [uv[index][0] + dx / MAP_UNITS, uv[index][1] + dy / MAP_UNITS];
}

/**
 * Expresses a UV position as the nearest mesh vertex and an offset.
 *
 * @param {number} u - Horizontal UV coordinate (0 to 1).
 * @param {number} v - Vertical UV coordinate (0 to 1).
 * @param {number[][]} uv - UV coordinates of the mesh vertices.
 * @param {number} [decimals=1] - Decimals of the offset, in thousandths of the map.
 * @returns {number|number[]} The vertex index when the offset rounds to zero, otherwise `[index, dx, dy]`.
 */
export function nearestPoint(u, v, uv, decimals = 1) {
   let best = 0;
   let bestDistance = Infinity;
   for (let i = 0; i < MESH_POINT_COUNT; i += 1) {
      const du = uv[i][0] - u;
      const dv = uv[i][1] - v;
      const distance = du * du + dv * dv;
      if (distance < bestDistance) {
         bestDistance = distance;
         best = i;
      }
   }
   const scale = 10 ** decimals;
   const round = value => Math.round(value * MAP_UNITS * scale) / scale || 0;
   const dx = round(u - uv[best][0]);
   const dy = round(v - uv[best][1]);
   return dx === 0 && dy === 0 ? best : [best, dx, dy];
}

function toPixels(point, uv, size) {
   const [u, v] = resolvePoint(point, uv);
   return [u * size, v * size];
}

function makePaint(ctx, paint, uv, size) {
   if (typeof paint === 'string') return paint;
   const length = value => value * size / MAP_UNITS;
   let gradient = null;
   if (paint.createLinearGradient) {
      const [a, b] = paint.createLinearGradient;
      gradient = ctx.createLinearGradient(...toPixels(a, uv, size), ...toPixels(b, uv, size));
   } else if (paint.createRadialGradient) {
      const [a, ra, b, rb] = paint.createRadialGradient;
      gradient = ctx.createRadialGradient(...toPixels(a, uv, size), length(ra), ...toPixels(b, uv, size), length(rb));
   } else if (paint.createConicGradient && typeof ctx.createConicGradient === 'function') {
      const [angle, centre] = paint.createConicGradient;
      gradient = ctx.createConicGradient(angle * Math.PI / 180, ...toPixels(centre, uv, size));
   }
   if (!gradient) return paint.addColorStop[0][1];
   for (const [offset, colour] of paint.addColorStop) gradient.addColorStop(offset, colour);
   return gradient;
}

function paintShape(ctx, shape, uv, size) {
   const length = value => value * size / MAP_UNITS;
   ctx.save();
   if ('globalAlpha' in shape) ctx.globalAlpha = shape.globalAlpha;
   if (shape.globalCompositeOperation) ctx.globalCompositeOperation = shape.globalCompositeOperation;
   ctx.lineWidth = length(shape.lineWidth ?? 1);
   if (shape.lineCap) ctx.lineCap = shape.lineCap;
   if (shape.lineJoin) ctx.lineJoin = shape.lineJoin;
   if (shape.miterLimit) ctx.miterLimit = shape.miterLimit;
   if (shape.setLineDash) ctx.setLineDash(shape.setLineDash.map(length));
   if (shape.lineDashOffset) ctx.lineDashOffset = length(shape.lineDashOffset);
   if (shape.shadowBlur) ctx.shadowBlur = length(shape.shadowBlur);
   if (shape.shadowColor) ctx.shadowColor = shape.shadowColor;
   if (shape.shadowOffsetX) ctx.shadowOffsetX = length(shape.shadowOffsetX);
   if (shape.shadowOffsetY) ctx.shadowOffsetY = length(shape.shadowOffsetY);

   const paths = shape.paths ?? [shape.points];
   ctx.beginPath();
   for (const path of paths) {
      path.forEach((point, i) => {
         const [x, y] = toPixels(point, uv, size);
         if (i === 0) ctx.moveTo(x, y);
         else ctx.lineTo(x, y);
      });
      if (shape.closePath) ctx.closePath();
   }
   if (shape.fill) {
      ctx.fillStyle = makePaint(ctx, shape.fill, uv, size);
      ctx.fill(shape.fillRule ?? 'nonzero');
   }
   if (shape.stroke) {
      const style = makePaint(ctx, shape.stroke, uv, size);
      const dots = paths.filter(path => path.length === 1);
      if (dots.length < paths.length) {
         ctx.strokeStyle = style;
         ctx.stroke();
      }
      // A stroke of one point is a dot, as wide as the line.
      for (const [point] of dots) {
         const [x, y] = toPixels(point, uv, size);
         ctx.beginPath();
         ctx.arc(x, y, ctx.lineWidth / 2, 0, Math.PI * 2);
         ctx.fillStyle = style;
         ctx.fill();
      }
   }
   ctx.restore();
}

/**
 * Paints the shapes of a Ghostyle on a UV texture, in the order of the file.
 * The texture pixel `(u * size, v * size)` is the UV coordinate `(u, v)`.
 * An eraser removes all that is on the canvas, so paint on a clear canvas. A
 * background goes under the paint after that, with `destination-over`.
 *
 * @param {CanvasRenderingContext2D} ctx - Context of the texture canvas.
 * @param {object} ghostyle - A valid Ghostyle.
 * @param {number[][]} uv - UV coordinates of the mesh vertices.
 * @param {number} [size] - Side of the texture in pixels. The default is the canvas width.
 */
export function paintGhostyle(ctx, ghostyle, uv, size = ctx.canvas.width) {
   for (const shape of ghostyle.shapes) paintShape(ctx, shape, uv, size);
}
