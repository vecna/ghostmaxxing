/**
 * Addresses and timing of the Ghostmaxxing research extension.
 *
 * The extension talks to one origin. `npm run extension:zip -- --origin <url>`
 * makes a development package for another origin: it replaces SITE_ORIGIN here
 * and the host permission in manifest.json.
 */

export const SITE_ORIGIN = 'https://ghostmaxxing.vecna.eu';

/** The same route that the Ghostyle Fuzzer uses for a face set. */
export const FACE_SETS_URL = `${SITE_ORIGIN}/api/face-sets`;

/** The page that explains the research. The popup links to it. */
export const RESEARCH_URL = `${SITE_ORIGIN}/research-false-positives.html`;

/**
 * The MediaPipe face model. It is data, not code, and it is not in the
 * package: the popup downloads it one time and keeps it in the browser cache.
 */
export const MODEL_URL = `${SITE_ORIGIN}/lab-js/vendor/face_landmarker.task`;

/** Chrome permits two captures of the visible tab per second. */
export const CAPTURE_INTERVAL_MS = 700;
