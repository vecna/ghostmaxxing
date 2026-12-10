#!/usr/bin/env node
/**
 * Write all Ghostmaxxing logo files from one geometry.
 *
 * The mark is a ghost with a band of makeup across one eye. The shapes are the
 * constants below. Do not edit the output files: change a constant and run the
 * script again, or the variants will not agree.
 *
 * node scripts-dev/build-logo.cjs            write all files
 * node scripts-dev/build-logo.cjs --check    compare, write nothing; exit 1 on a difference
 * node scripts-dev/build-logo.cjs --help
 *
 * Writes: the SVG and PNG files in images/logo/, and
 * web-files/apple-touch-icon.png and web-files/favicon.ico.
 * --check compares the SVG files and the path constants of the capture
 * watermark in lab-js/realtime/realtime-gallery.js. It does not compare PNG files.
 * PNG and ICO output needs @napi-rs/canvas (npm ci).
 * Documentation: docs-src/en/maintain.body.html (#build-logo).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'images', 'logo');
const WATERMARK_SOURCE = path.join(ROOT, 'lab-js', 'realtime', 'realtime-gallery.js');

// ---- colours: the same values as styles/tokens.css -------------------------
const COLOUR = {
  orange: '#f26a1b', // --gm-bg
  ink: '#0a0a08', // --gm-ink
  cream: '#fff1cf', // --gm-cream
  green: '#072e26', // --gm-green-deep
  pink: '#ff5f8f', // --gm-pink
  yellow: '#f0c24a', // --gm-yellow
};

// ---- geometry ---------------------------------------------------------------
// All shapes are in a box of 64 units. A path has only M, C and Z commands,
// because flatten() reads no others.
//
// A band is the part of the body between two parallel lines:
//   y = top - SLOPE * x   and   y = bottom - SLOPE * x
const SLOPE = 22 / 64;

/** The full mark. Use it from 24 px. */
const FULL = {
  body: 'M9.5 58 C10.5 47 7.5 39 7.5 29 C7.5 15 17.5 6 30.5 6 C43.5 6 53.5 15 53.5 29 C53.5 39 52.5 48 56.5 58 C51.5 60 48.5 54 44.5 57 C40.5 60 37.5 54 33.5 57 C29.5 60 26.5 54 22.5 57 C18.5 60 14.5 55 9.5 58 Z',
  outline: 4,
  eye: { cx: 20.5, cy: 21, r: 4 },
  bands: [
    { colour: 'pink', top: 37.5, bottom: 51.5 },
    { colour: 'yellow', top: 53.5, bottom: 58.5 },
  ],
};

/** The small cut, for 16 px to 23 px: thicker outline, larger eye, three hem waves, no yellow band. */
const SMALL = {
  body: 'M8.5 56 C9.5 46 7.5 38 7.5 28 C7.5 14.5 18 6.5 31.5 6.5 C45 6.5 55.5 14.5 55.5 28 C55.5 38 54.5 46 56.5 56 C50.5 60 46.5 52 40.5 55.5 C34.5 59 30.5 52 24.5 55.5 C18.5 59 14.5 52 8.5 56 Z',
  outline: 6,
  eye: { cx: 22, cy: 21.5, r: 5.5 },
  bands: [{ colour: 'pink', top: 39, bottom: 55 }],
};

// ---- the word "Ghostmaxxing" as outlines ------------------------------------
// Newsreader 16pt Bold (styles/vendor/fonts/newsreader-latin-700-normal.woff2,
// SIL Open Font License), shaped with HarfBuzz, 1000 units per em, baseline at
// y = 0. An SVG file that a page shows with <img> cannot load the site font,
// so the logotype files contain the outlines.
const WORD = {
  advance: 6704.5,
  capHeight: 670,
  d: 'M697 -94 721 -54V-40Q679 -22 632 -11Q586 1 535 7Q484 13 430 13Q334 13 262 -10Q189 -33 139 -78Q90 -122 64 -186Q40 -250 40 -332Q40 -438 88 -519Q136 -600 229 -644Q321 -690 451 -690Q488 -690 524 -685Q559 -680 604 -670L560 -660L626 -713H654L683 -456L642 -450L542 -623L598 -563Q560 -590 521 -603Q482 -616 434 -616Q378 -616 336 -601Q294 -586 266 -555Q238 -524 223 -478Q209 -432 209 -369Q208 -266 240 -197Q271 -128 326 -94Q381 -60 452 -60Q481 -60 508 -65Q534 -70 557 -80Q580 -90 599 -104L533 -20V-248L454 -278V-306H764V-278L697 -249ZM1109 -26 1162 -48V-286Q1162 -308 1154 -323Q1146 -338 1129 -345Q1113 -352 1087 -352Q1058 -352 1032 -344Q1007 -336 990 -324L972 -348Q1008 -384 1034 -406Q1062 -428 1084 -440Q1106 -452 1127 -456Q1148 -460 1172 -460Q1241 -460 1275 -420Q1308 -379 1308 -296V-51L1372 -26V0H1109ZM1064 0H796V-26L858 -51V-583Q850 -592 840 -601Q828 -610 814 -618Q798 -627 779 -636V-664L993 -718H1014L1005 -607V-50L1064 -26ZM1660 -48Q1687 -48 1707 -63Q1727 -78 1738 -112Q1748 -146 1748 -204Q1748 -268 1738 -312Q1728 -355 1707 -377Q1686 -399 1656 -399Q1628 -399 1608 -384Q1588 -369 1577 -335Q1566 -301 1566 -244Q1566 -178 1576 -135Q1587 -92 1608 -70Q1629 -48 1660 -48ZM1653 13Q1578 13 1525 -16Q1471 -44 1442 -96Q1414 -148 1414 -218Q1414 -290 1445 -344Q1476 -398 1532 -429Q1588 -460 1662 -460Q1736 -460 1790 -431Q1844 -402 1873 -351Q1902 -299 1902 -230Q1902 -158 1870 -103Q1839 -48 1783 -18Q1727 13 1653 13ZM2162 -460Q2202 -460 2232 -454Q2262 -448 2296 -436L2302 -313H2263L2200 -433L2247 -388Q2226 -399 2205 -405Q2184 -410 2166 -410Q2126 -410 2106 -398Q2086 -384 2086 -360Q2086 -342 2096 -330Q2106 -317 2130 -306Q2154 -296 2196 -284Q2228 -275 2252 -262Q2276 -250 2292 -233Q2309 -216 2318 -192Q2326 -170 2326 -140Q2326 -89 2301 -55Q2275 -22 2230 -4Q2184 13 2123 13Q2084 13 2048 7Q2012 2 1984 -10L1968 -140H2006L2080 -10L2008 -54Q2026 -48 2043 -44Q2059 -40 2075 -39Q2091 -38 2106 -38Q2152 -38 2178 -53Q2204 -68 2204 -100Q2204 -116 2198 -126Q2190 -138 2176 -146Q2162 -154 2140 -162Q2118 -170 2087 -179Q2046 -191 2021 -210Q1996 -229 1984 -256Q1973 -282 1973 -316Q1973 -363 1998 -395Q2023 -427 2066 -444Q2108 -460 2162 -460ZM2584 -142Q2584 -112 2604 -97Q2624 -82 2664 -82Q2684 -82 2707 -86Q2730 -90 2758 -98V-62Q2718 -35 2688 -19Q2656 -2 2631 5Q2606 12 2584 12Q2540 12 2507 -2Q2474 -16 2456 -46Q2438 -76 2438 -122V-354L2366 -406V-431Q2382 -440 2399 -450Q2417 -461 2436 -473Q2456 -485 2476 -498Q2495 -510 2513 -522Q2532 -534 2547 -545H2584V-435ZM2524 -374 2525 -447H2740L2732 -374ZM2996 -356V-48L3044 -26V0H2788V-26L2850 -51V-330Q2838 -344 2823 -356Q2807 -367 2782 -379V-402L2947 -460H2966ZM3284 -314V-48L3332 -26V0H3090V-26L3138 -48V-294Q3138 -316 3130 -328Q3122 -342 3107 -348Q3092 -354 3070 -354Q3043 -354 3020 -348Q2996 -340 2981 -328L2964 -353Q2997 -388 3023 -408Q3048 -430 3070 -441Q3091 -452 3111 -456Q3131 -460 3153 -460Q3198 -460 3227 -443Q3256 -426 3270 -393Q3284 -360 3284 -314ZM3572 -304V-51L3635 -26V0H3378V-26L3425 -48V-294Q3425 -316 3418 -328Q3410 -342 3395 -348Q3380 -354 3357 -354Q3330 -354 3307 -348Q3284 -340 3268 -328L3250 -353Q3284 -388 3310 -408Q3336 -430 3357 -441Q3378 -452 3398 -456Q3418 -460 3441 -460Q3508 -460 3540 -420Q3572 -381 3572 -304ZM3956 -280 3957 -232Q3913 -222 3886 -212Q3858 -202 3844 -191Q3829 -180 3824 -166Q3818 -154 3818 -138Q3818 -106 3832 -91Q3846 -76 3871 -76Q3888 -76 3902 -85Q3916 -94 3924 -108Q3932 -122 3932 -138V-328Q3932 -361 3915 -379Q3898 -398 3860 -398Q3844 -398 3827 -395Q3811 -392 3798 -386L3817 -422Q3814 -394 3810 -376Q3806 -358 3802 -347Q3798 -336 3792 -328Q3784 -317 3768 -311Q3753 -305 3734 -305Q3710 -305 3697 -314Q3684 -323 3684 -338Q3684 -360 3703 -381Q3722 -402 3756 -420Q3789 -438 3832 -448Q3874 -458 3920 -458Q3981 -458 4016 -440Q4050 -422 4064 -390Q4078 -358 4078 -314V-98Q4078 -84 4082 -76Q4086 -68 4093 -64Q4100 -60 4112 -60Q4121 -60 4132 -62Q4144 -66 4156 -72V-36Q4128 -14 4098 0Q4067 13 4039 13Q4004 13 3982 0Q3960 -14 3949 -39Q3938 -64 3937 -98L3942 -101Q3932 -62 3913 -37Q3894 -12 3866 1Q3840 13 3806 13Q3748 13 3712 -17Q3677 -46 3677 -106Q3677 -136 3689 -159Q3700 -183 3730 -204Q3760 -224 3815 -243Q3870 -262 3956 -280ZM4648 -50 4698 -27V0H4438V-27L4483 -44L4380 -180L4370 -194L4208 -397L4157 -420V-447H4420V-420L4373 -402L4467 -278L4480 -264ZM4422 -212 4286 -45 4344 -27V0H4154V-27L4209 -46L4378 -240L4422 -248L4544 -402L4488 -420V-447H4673V-420L4620 -400L4464 -220ZM5195 -50 5246 -27V0H4986V-27L5030 -44L4926 -180L4916 -194L4755 -397L4704 -420V-447H4967V-420L4920 -402L5014 -278L5026 -264ZM4968 -212 4833 -45 4890 -27V0H4701V-27L4756 -46L4924 -240L4968 -248L5091 -402L5035 -420V-447H5220V-420L5166 -400L5012 -220ZM5404 -556Q5363 -556 5339 -579Q5316 -602 5316 -638Q5316 -673 5339 -696Q5363 -718 5404 -718Q5444 -718 5468 -696Q5491 -673 5491 -638Q5491 -602 5468 -579Q5444 -556 5404 -556ZM5486 -460 5479 -347V-51L5542 -26V0H5270V-26L5332 -51V-338Q5326 -346 5315 -355Q5304 -364 5291 -372Q5278 -380 5264 -388V-411L5458 -460ZM5795 -356V-48L5847 -26V0H5586V-26L5648 -51V-330Q5637 -344 5621 -356Q5606 -367 5580 -379V-402L5746 -460H5765ZM5899 -26 5952 -48V-286Q5952 -308 5944 -323Q5936 -338 5919 -345Q5902 -352 5877 -352Q5848 -352 5822 -344Q5797 -336 5780 -324L5762 -348Q5798 -384 5824 -406Q5852 -428 5874 -440Q5896 -452 5917 -456Q5938 -460 5961 -460Q6031 -460 6064 -420Q6098 -379 6098 -296V-51L6162 -26V0H5899ZM6413 260Q6354 260 6310 252Q6266 244 6239 230Q6212 216 6198 196Q6185 176 6185 152Q6185 133 6194 117Q6202 100 6225 87Q6247 74 6286 62Q6326 51 6386 42H6432L6432 52Q6378 58 6350 70Q6321 82 6311 97Q6300 112 6300 132Q6300 155 6315 172Q6330 188 6360 198Q6390 206 6436 206Q6484 206 6516 196Q6549 186 6566 170Q6584 152 6584 132Q6584 117 6576 106Q6568 96 6548 88Q6528 81 6492 76Q6456 71 6398 68Q6342 64 6306 53Q6270 43 6251 28Q6232 12 6224 -8Q6217 -27 6218 -48Q6218 -92 6254 -120Q6288 -147 6357 -156L6374 -138Q6344 -134 6332 -125Q6320 -116 6320 -100Q6320 -89 6326 -82Q6331 -74 6347 -68Q6362 -63 6394 -60Q6424 -56 6476 -54Q6532 -51 6572 -42Q6612 -34 6638 -18Q6664 -2 6676 22Q6688 46 6688 80Q6688 132 6657 172Q6625 212 6564 236Q6502 260 6413 260ZM6415 -128Q6350 -128 6303 -149Q6256 -170 6232 -208Q6207 -245 6207 -294Q6207 -346 6233 -383Q6260 -420 6307 -440Q6354 -460 6416 -460Q6468 -460 6506 -446Q6545 -432 6571 -408Q6597 -384 6610 -354Q6624 -325 6624 -294Q6624 -244 6597 -206Q6570 -168 6524 -148Q6477 -128 6415 -128ZM6419 -180Q6448 -180 6465 -205Q6482 -229 6482 -285Q6482 -351 6463 -380Q6444 -409 6412 -409Q6383 -409 6366 -385Q6349 -361 6349 -304Q6349 -238 6368 -210Q6387 -180 6419 -180ZM6486 -418 6476 -452Q6516 -448 6546 -448Q6578 -449 6601 -452Q6625 -456 6644 -459Q6662 -462 6678 -462Q6694 -462 6703 -452Q6712 -443 6712 -421Q6712 -390 6698 -377Q6686 -363 6669 -363Q6654 -363 6639 -373Q6624 -383 6606 -395Q6586 -408 6558 -415Q6530 -422 6486 -418Z',
};

// ---- logotype layout, in units of the mark ----------------------------------
const CLEAR = 16; // clear space: one quarter of the mark height
const FONT_SIZE = 64 * (27 / 40); // the site header: mark 40 px, letters 27 px
const WORD_SCALE = FONT_SIZE / 1000;
const WORD_WIDTH = WORD.advance * WORD_SCALE;
const CAP = WORD.capHeight * WORD_SCALE;
const H_GAP = 12;
const STACK_MARK = 1.75; // the mark is larger above the word
const STACK_GAP = 14;
const PNG_UNIT = 4; // pixels for one unit in the logotype PNG files

/** Colours of each variant. `body: null` gives a transparent body. */
const VARIANTS = {
  onlight: { body: COLOUR.cream, outline: COLOUR.green, eye: COLOUR.green, bands: true, word: COLOUR.ink },
  ondark: { body: COLOUR.cream, outline: COLOUR.cream, eye: COLOUR.green, bands: true, word: COLOUR.cream },
  'mono-ink': { body: null, outline: COLOUR.ink, eye: COLOUR.ink, bands: COLOUR.ink, word: COLOUR.ink },
  'mono-cream': { body: null, outline: COLOUR.cream, eye: COLOUR.cream, bands: COLOUR.cream, word: COLOUR.cream },
};

const LABEL = 'Ghostmaxxing mark: a ghost with a band of makeup across one eye';

// ---- path helpers -----------------------------------------------------------

/** Round to two decimals and drop trailing zeros. */
function num(value) {
  return String(Math.round(value * 100) / 100);
}

/**
 * Change an M/C/Z path into a polygon.
 * @param {string} d Path data with M, C and Z commands only.
 * @param {number} [steps=16] Points for each curve.
 * @returns {Array<[number, number]>} Polygon points.
 */
function flatten(d, steps = 16) {
  const tokens = d.match(/[MCZ]|-?\d*\.?\d+/g);
  const points = [];
  let cursor = null;
  for (let i = 0; i < tokens.length;) {
    const command = tokens[i++];
    if (command === 'M') {
      cursor = [Number(tokens[i++]), Number(tokens[i++])];
      points.push(cursor);
    } else if (command === 'C') {
      const p = [cursor];
      for (let k = 0; k < 3; k++) p.push([Number(tokens[i++]), Number(tokens[i++])]);
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const u = 1 - t;
        points.push([0, 1].map((axis) => u * u * u * p[0][axis] + 3 * u * u * t * p[1][axis]
          + 3 * u * t * t * p[2][axis] + t * t * t * p[3][axis]));
      }
      cursor = p[3];
    } else if (command !== 'Z') {
      throw new Error(`Unsupported path command: ${command}`);
    }
  }
  return points;
}

/** Keep the part of a polygon where `side(point) >= 0` (Sutherland-Hodgman). */
function clip(polygon, side) {
  const out = [];
  polygon.forEach((current, index) => {
    const previous = polygon[(index + polygon.length - 1) % polygon.length];
    const a = side(previous);
    const b = side(current);
    if ((a >= 0) !== (b >= 0)) {
      const t = a / (a - b);
      out.push([previous[0] + t * (current[0] - previous[0]), previous[1] + t * (current[1] - previous[1])]);
    }
    if (b >= 0) out.push(current);
  });
  return out;
}

/** Path data of one band: the body polygon between the two lines of the band. */
function bandPath(shape, band) {
  let polygon = flatten(shape.body);
  polygon = clip(polygon, ([x, y]) => y + SLOPE * x - band.top);
  polygon = clip(polygon, ([x, y]) => band.bottom - y - SLOPE * x);
  return `M${polygon.map(([x, y]) => `${num(x)} ${num(y)}`).join('L')}Z`;
}

// ---- SVG --------------------------------------------------------------------

/** The shapes of one mark, without the <svg> element. */
function markShapes(shape, variantName) {
  const variant = VARIANTS[variantName];
  const parts = [];
  if (variant.body) parts.push(`<path d="${shape.body}" fill="${variant.body}"/>`);
  for (const band of shape.bands) {
    if (variant.bands === true) parts.push(`<path d="${bandPath(shape, band)}" fill="${COLOUR[band.colour]}"/>`);
    else if (band.colour === 'pink') parts.push(`<path d="${bandPath(shape, band)}" fill="${variant.bands}"/>`);
  }
  parts.push(`<path d="${shape.body}" fill="none" stroke="${variant.outline}" stroke-width="${shape.outline}" stroke-linejoin="round"/>`);
  parts.push(`<circle cx="${shape.eye.cx}" cy="${shape.eye.cy}" r="${shape.eye.r}" fill="${variant.eye}"/>`);
  return parts.join('\n  ');
}

/** One mark file. */
function markSvg(shape, variantName) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${LABEL}">\n  ${markShapes(shape, variantName)}\n</svg>\n`;
}

/** The mark on an orange square: Apple touch icon and Android icons. */
function tileSvg(scale) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">\n  <rect width="64" height="64" fill="${COLOUR.orange}"/>\n`
    + `  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">\n  ${markShapes(FULL, 'onlight')}\n  </g>\n</svg>\n`;
}

/** A logotype: the mark and the word, with the clear space inside the file. */
function lockupSvg(layout, variantName) {
  const variant = VARIANTS[variantName];
  let width;
  let height;
  let mark;
  let wordX;
  let baseline;
  if (layout === 'horizontal') {
    width = CLEAR + 64 + H_GAP + WORD_WIDTH + CLEAR;
    height = CLEAR + 64 + CLEAR;
    mark = `translate(${CLEAR} ${CLEAR})`;
    wordX = CLEAR + 64 + H_GAP;
    baseline = CLEAR + 32 + CAP / 2;
  } else {
    const clear = CLEAR * STACK_MARK;
    const side = 64 * STACK_MARK;
    const descender = 260 * WORD_SCALE;
    width = clear + Math.max(side, WORD_WIDTH) + clear;
    height = clear + side + STACK_GAP + CAP + descender + clear;
    mark = `translate(${num((width - side) / 2)} ${num(clear)}) scale(${STACK_MARK})`;
    wordX = (width - WORD_WIDTH) / 2;
    baseline = clear + side + STACK_GAP + CAP;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${num(width)} ${num(height)}" role="img" aria-label="Ghostmaxxing">\n`
    + `  <g transform="${mark}">\n  ${markShapes(FULL, variantName)}\n  </g>\n`
    + `  <path transform="translate(${num(wordX)} ${num(baseline)}) scale(${num(WORD_SCALE * 1000) / 1000})" d="${WORD.d}" fill="${variant.word}"/>\n</svg>\n`;
}

/** All SVG files: path relative to the repository root, and content. */
function svgFiles() {
  const files = new Map();
  const add = (name, content) => files.set(path.join('images', 'logo', name), content);
  add('mark-color.svg', markSvg(FULL, 'onlight'));
  for (const name of Object.keys(VARIANTS)) {
    add(`mark-${name}.svg`, markSvg(FULL, name));
    add(`mark-small-${name}.svg`, markSvg(SMALL, name));
    add(`lockup-horizontal-${name}.svg`, lockupSvg('horizontal', name));
    add(`lockup-stacked-${name}.svg`, lockupSvg('stacked', name));
  }
  add('mark-favicon.svg', markSvg(SMALL, 'onlight'));
  return files;
}

// ---- PNG and ICO ------------------------------------------------------------

/** Draw an SVG file at an exact pixel size. */
async function png(svg, width, height, background) {
  const { createCanvas, loadImage } = require('@napi-rs/canvas');
  const sized = svg.replace('<svg ', `<svg width="${width}" height="${height}" `);
  const image = await loadImage(Buffer.from(sized));
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(image, 0, 0, width, height);
  return canvas.toBuffer('image/png');
}

/** An ICO file that contains PNG images. */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

/** All PNG and ICO files: path relative to the repository root, and content. */
async function rasterFiles(svgs) {
  const files = new Map();
  const logo = (name) => path.join('images', 'logo', name);
  const small = markSvg(SMALL, 'onlight');

  // Tab icons: the small cut on a transparent background.
  const tab = [];
  for (const size of [16, 32, 48]) {
    const data = await png(small, size, size);
    tab.push({ size, data });
    files.set(logo(`favicon-${size}.png`), data);
  }
  files.set(path.join('web-files', 'favicon.ico'), ico(tab));

  // Apple touch icon: no transparency, square corners. iOS makes the corners round.
  const touch = await png(tileSvg(0.7), 180, 180, COLOUR.orange);
  files.set(logo('favicon-180.png'), touch);
  files.set(path.join('web-files', 'apple-touch-icon.png'), touch);

  // Android icons. In the maskable icon the mark stays in the centre circle
  // (radius 40% of the icon), because Android cuts the icon to its own shape.
  files.set(logo('favicon-512.png'), await png(tileSvg(0.8), 512, 512, COLOUR.orange));
  files.set(logo('icon-maskable-512.png'), await png(tileSvg(0.68), 512, 512, COLOUR.orange));

  // Logotypes on a transparent background.
  for (const [file, svg] of svgs) {
    if (!path.basename(file).startsWith('lockup-')) continue;
    const [, , width, height] = svg.match(/viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
    files.set(file.replace(/\.svg$/, '.png'), await png(svg, Math.round(width * PNG_UNIT), Math.round(height * PNG_UNIT)));
  }
  return files;
}

// ---- commands ---------------------------------------------------------------

/** The constants that realtime-gallery.js must contain to draw the same small cut. */
function watermarkConstants() {
  return [
    `const MARK_BODY = '${SMALL.body}';`,
    `const MARK_BAND = '${bandPath(SMALL, SMALL.bands[0])}';`,
    `const MARK_EYE = [${SMALL.eye.cx}, ${SMALL.eye.cy}, ${SMALL.eye.r}];`,
    `const MARK_OUTLINE = ${SMALL.outline};`,
  ];
}

function check() {
  const problems = [];
  for (const [file, content] of svgFiles()) {
    const target = path.join(ROOT, file);
    if (!fs.existsSync(target)) problems.push(`${file}: the file does not exist`);
    else if (fs.readFileSync(target, 'utf8') !== content) problems.push(`${file}: different from the geometry`);
  }
  const source = fs.readFileSync(WATERMARK_SOURCE, 'utf8');
  for (const line of watermarkConstants()) {
    if (!source.includes(line)) problems.push(`lab-js/realtime/realtime-gallery.js: must contain\n    ${line}`);
  }
  if (problems.length) {
    console.error(`Logo check failed:\n  ${problems.join('\n  ')}\nRun: node scripts-dev/build-logo.cjs`);
    process.exit(1);
  }
  console.log('Logo check passed: the SVG files and the capture watermark agree with the geometry.');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log('Usage: node scripts-dev/build-logo.cjs [--check]\n'
      + '  no option   write the SVG, PNG and ICO files in images/logo/ and web-files/\n'
      + '  --check     compare the SVG files and the capture watermark with the geometry; write nothing');
    return;
  }
  if (args.includes('--check')) return check();
  if (args.length) throw new Error(`Unknown option: ${args.join(' ')}. Use --help.`);

  const svgs = svgFiles();
  const rasters = await rasterFiles(svgs);
  fs.mkdirSync(OUT, { recursive: true });
  for (const [file, content] of [...svgs, ...rasters]) fs.writeFileSync(path.join(ROOT, file), content);
  console.log(`Wrote ${svgs.size} SVG files and ${rasters.size} PNG/ICO files.`);
  console.log('The capture watermark must contain these lines (lab-js/realtime/realtime-gallery.js):');
  for (const line of watermarkConstants()) console.log(`  ${line}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { svgFiles, watermarkConstants };
