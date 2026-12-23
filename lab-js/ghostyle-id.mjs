/**
 * @module ghostyle-id
 * @description
 * Ids for the Ghostyles that a tool makes: the origin, two English words and
 * a number, such as `showroom-quiet-falcon-42`. The origin tells the tool. The
 * words and the number are random, and they tell nothing about the shapes or
 * about the Ghostyle that this one comes from: `generator` records that.
 *
 * The id is the name of the file, here and in the backend, thus it is unique.
 * This module has 128 x 256 x 88 ids for each origin, so two equal ids are
 * probable after some thousands of Ghostyles. The backend refuses an id that
 * is in use, and the Showroom or the Editor then takes another number
 * (`ghostmaxxing/publish.js`).
 *
 * The words are short and common. They are in groups of 128 and 256. Before
 * you add or replace a word, make sure that it:
 *
 *   - has 3 to 8 letters, and is easy for a person who learns English;
 *   - is not offensive in English, Italian or Portuguese;
 *   - is not a first name, a nationality, a religion or a part of the body;
 *   - is not a colour of skin, and does not judge a face or a person;
 *   - does not sound like a result (`safe`, `hidden`) or a word of the project
 *     (`clean`, `mask`);
 *   - does not differ by one letter only from another word of its group.
 *
 * This module is not in `ghostyle-format.mjs`, because the backend has a copy
 * of that file and does not make ids. It runs in the browser and in Node.js.
 */

/** First word of an id. */
export const ADJECTIVES = Object.freeze((
   'active alert ample annual artistic awake blue bold brave breezy brief bright busy calm careful casual'
   + ' central cheerful classic cloudy coastal cosmic creative crisp cubic curious daily dancing daring direct'
   + ' distant dotted double dynamic eager early electric famous festive flexible floating floral flying foggy'
   + ' formal fresh friendly frozen gentle graceful green handy happy helpful historic honest hopeful humble icy'
   + ' indoor inner instant joyful jumping level lively loyal lunar magic magnetic mild modern modest moving'
   + ' musical nearby neat noisy novel organic outdoor outer peaceful playful poetic polite popular portable prompt'
   + ' purple quick quiet rainy rapid regular relaxed rising rocky rural sailing scenic seasonal serene sharp'
   + ' silent simple sincere singing snowy solar solid sonic spiral steady steep stormy subtle sudden swift tidy'
   + ' turning useful vast vivid vocal weekly windy wooden'
).split(' '));

/** Second word of an id. */
export const NOUNS = Object.freeze((
   'airport album anchor apple backpack badge bakery balcony bamboo banjo barley barrel basin basket bench'
   + ' bicycle blanket blossom boat book bottle bowl branch breeze brick broccoli bubble bucket building button'
   + ' cabbage cabin cabinet cactus calendar candle canvas canyon car carpet carrot castle cello cereal cheese'
   + ' chess cinema clock cloth cloud coast comet compass concert cottage cube cup cupboard cushion delta desk'
   + ' dinner dolphin door dove drum earth elevator engine falcon farm feather festival field flight floor flute'
   + ' football forecast forest fridge frost fruit galaxy garage garden garlic gate giraffe glove guitar hat'
   + ' highway hill horizon hotel house iceberg island jacket jelly kettle key keyboard kitchen kite koala ladder'
   + ' lagoon lake lamp lawn leaf lemon lesson letter library luggage lunch magazine mailbox mango map maple marble'
   + ' market menu metal meteor monument moon motor mountain museum napkin nest notebook oak oasis ocean onion'
   + ' opera orbit orchid oven paddle palace pancake paper parade parcel park path pebble pencil penguin pepper'
   + ' piano picnic pillow pizza plant plate plum pocket poem pond postcard puzzle pyramid rabbit radio reef ribbon'
   + ' ring river road robot rock roof salad salt sand scooter seal season shed shelf ship shirt skate sketch sky'
   + ' snow sofa song sparrow spice spoon stadium stage stamp star station statue stone story stream studio subway'
   + ' sunrise sunset sweater table taxi tennis tent thunder ticket tile tomato tower toy tractor train tram tree'
   + ' trip truck tulip tundra turtle umbrella valley vase village violin volcano wagon wallet walnut wardrobe'
   + ' water wave weekend wheat wheel whistle wind window winter wire yard yogurt zebra zipper'
).split(' '));

/** Last part of an id: 10 to 99, without 69 and 88, which have an offensive meaning. */
export const NUMBERS = Object.freeze(
   Array.from({ length: 90 }, (_, i) => i + 10).filter(number => number !== 69 && number !== 88),
);

/** Ids that a function tries before it reports a problem. */
const MAX_TRIES = 1000;

/** Takes one item. Each item has the same probability. */
function pick(list) {
   const limit = Math.floor(2 ** 32 / list.length) * list.length;
   const value = new Uint32Array(1);
   do globalThis.crypto.getRandomValues(value); while (value[0] >= limit);
   return list[value[0] % list.length];
}

/** Makes ids until one is free. */
function firstFree(make, taken) {
   for (let i = 0; i < MAX_TRIES; i += 1) {
      const id = make();
      if (!taken(id)) return id;
   }
   throw new Error('No free Ghostyle id');
}

/**
 * Makes an id for a new Ghostyle.
 *
 * @param {string} origin - Start of the id: `showroom`, `brush`, `editor` or `transfer`.
 * @param {function(string): boolean} [taken] - Tells if an id is in use.
 * @returns {string} The origin, two words and a number, with hyphens.
 */
export function readableGhostyleId(origin, taken = () => false) {
   return firstFree(() => `${origin}-${pick(ADJECTIVES)}-${pick(NOUNS)}-${pick(NUMBERS)}`, taken);
}

/**
 * Changes the number of an id that is in use. The origin and the words stay,
 * so a person can still recognise the Ghostyle.
 *
 * @param {string} id - Id from `readableGhostyleId`.
 * @param {function(string): boolean} [taken] - Tells if an id is in use.
 * @returns {string} An id with another number.
 */
export function renumberGhostyleId(id, taken = () => false) {
   const words = id.replace(/-\d+$/, '');
   return firstFree(() => `${words}-${pick(NUMBERS)}`, candidate => candidate === id || taken(candidate));
}
