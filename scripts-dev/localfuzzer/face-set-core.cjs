/**
 * The face set that a participant can give to the research on false positives.
 *
 * This is the second, separate invitation of the Ghostyle Fuzzer. The first
 * one (feedback-core.cjs) publishes numbers and never a face. This one sends
 * up to 9 pictures of the face in the video to the Ghostmaxxing backend, which
 * keeps them private.
 *
 * Pure helpers, no file and no network: which poses of the atlas to send, how
 * to cut each picture, the manifest, and what the page may know of a receipt.
 * The backend applies its own rules again (gstmxx-backend, lib/face-sets.js).
 */

/** The consent text version that this code knows. The text itself comes from the backend. */
const CONSENT_VERSION = 'faces-2026-12-v1';
const MAX_FRAMES = 9;
/** Side of a sent picture in pixels, at most. A smaller cut is not made larger. */
const OUTPUT_SIDE = 512;
/** The backend refuses a picture below this side. */
const MIN_SIDE = 160;
const MAX_BYTES = 400 * 1024;
/**
 * The face box takes this share of the side of the cut. The rest is the border
 * around the face. The research measures the pictures with the face detector
 * of the lab (TinyFaceDetector, input 416): it loses a face that fills the
 * picture. With 0.6 it lost 3 of 7 poses of the test video, with 0.45 none.
 */
const FACE_SHARE = 0.45;
/** Two poses nearer than this, in degrees, are the same pose for the research. */
const MIN_POSE_GAP = 6;
/** Colour of the border where the cut goes out of the video frame. */
const PAD_COLOUR = '0x808080';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FRAME_FILE = /^frame-\d{2}\.jpg$/;

const finite = (value) => (Number.isFinite(value) ? value : null);
const round = (value, digits = 2) => (Number.isFinite(value) ? Math.round(value * 10 ** digits) / 10 ** digits : null);

/**
 * The square cut around the face of one imprint.
 *
 * The cut can go out of the video frame when the face is near an edge or
 * fills the frame. Then `pad` says where the part of the frame goes in the
 * square, and the rest of the square is grey.
 *
 * @param {{width:number, height:number, box:{x:number,y:number,width:number,height:number}}} imprint
 * @returns {?{side:number, crop:{x:number,y:number,width:number,height:number}, pad:{x:number,y:number}, output:number}}
 *   null when the imprint has no usable face box or the face is too small.
 */
function cutPlan(imprint) {
   const box = imprint && imprint.box;
   const W = Math.floor(imprint && imprint.width);
   const H = Math.floor(imprint && imprint.height);
   if (!box || ![box.x, box.y, box.width, box.height, W, H].every(Number.isFinite) || box.width <= 0 || box.height <= 0 || W <= 0 || H <= 0) return null;
   const side = Math.ceil(Math.max(box.width, box.height) / FACE_SHARE);
   if (side < MIN_SIDE) return null;
   const left = Math.round(box.x + box.width / 2 - side / 2);
   const top = Math.round(box.y + box.height / 2 - side / 2);
   const x0 = Math.max(0, left);
   const y0 = Math.max(0, top);
   const x1 = Math.min(W, left + side);
   const y1 = Math.min(H, top + side);
   if (x1 - x0 < 2 || y1 - y0 < 2) return null;
   return {
      side,
      crop: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
      pad: { x: x0 - left, y: y0 - top },
      output: Math.min(OUTPUT_SIDE, side),
   };
}

/**
 * Choose the pictures of a face set from a pose atlas: the frontal anchor,
 * then the poses that are most different from the ones already chosen.
 *
 * A video with few poses gives few pictures. One picture is a valid face set.
 *
 * @param {{anchorId:number, imprints:object[]}} atlas pose-atlas.json of ghostyle-fuzz.cjs
 * @param {{max?:number}} [options]
 * @returns {Array<{file:string, imprintId:number, framePath:string, yaw:number, pitch:number, roll:?number, anchor:boolean, plan:object}>}
 */
function selectFrames(atlas, { max = MAX_FRAMES } = {}) {
   const imprints = Array.isArray(atlas && atlas.imprints) ? atlas.imprints : [];
   const usable = imprints
      .filter((imp) => imp && typeof imp.framePath === 'string' && /^frames\/imprint-\d{4}\.png$/.test(imp.framePath) && Number.isFinite(imp.yaw) && Number.isFinite(imp.pitch))
      .map((imp) => ({ imp, plan: cutPlan(imp) }))
      .filter((item) => item.plan);
   const anchor = usable.find((item) => item.imp.id === atlas.anchorId);
   if (!anchor) return [];
   const chosen = [anchor];
   const rest = usable.filter((item) => item !== anchor);
   const limit = Math.max(1, Math.min(MAX_FRAMES, Math.floor(max) || MAX_FRAMES));
   const gap = (a, b) => Math.hypot(a.imp.yaw - b.imp.yaw, a.imp.pitch - b.imp.pitch);
   while (chosen.length < limit && rest.length) {
      let best = -1; let bestGap = -1;
      rest.forEach((item, index) => {
         const nearest = Math.min(...chosen.map((other) => gap(item, other)));
         const sharper = best >= 0 && nearest === bestGap && (item.imp.sharpness || 0) > (rest[best].imp.sharpness || 0);
         if (nearest > bestGap || sharper) { best = index; bestGap = nearest; }
      });
      if (bestGap < MIN_POSE_GAP) break;
      chosen.push(rest.splice(best, 1)[0]);
   }
   return chosen.map(({ imp, plan }, index) => ({
      file: `frame-${String(index).padStart(2, '0')}.jpg`,
      imprintId: imp.id,
      framePath: imp.framePath,
      yaw: round(imp.yaw),
      pitch: round(imp.pitch),
      roll: round(imp.roll),
      anchor: index === 0,
      plan,
   }));
}

/**
 * The ffmpeg arguments that cut one picture. The output is a JPEG with no
 * metadata: the frame of the video has none, and ffmpeg is told to add none.
 *
 * @param {string} source PNG frame of the atlas
 * @param {object} plan from cutPlan
 * @param {string} target JPEG file
 * @param {number} [quality=3] ffmpeg -q:v, 2 (best) to 31
 */
function ffmpegArgs(source, plan, target, quality = 3) {
   const { crop, pad, side, output } = plan;
   const filters = [`crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`];
   if (crop.width !== side || crop.height !== side) filters.push(`pad=${side}:${side}:${pad.x}:${pad.y}:color=${PAD_COLOUR}`);
   if (output !== side) filters.push(`scale=${output}:${output}:flags=lanczos`);
   return ['-v', 'error', '-y', '-i', source, '-vf', filters.join(','), '-frames:v', '1', '-map_metadata', '-1', '-bitexact', '-pix_fmt', 'yuvj420p', '-q:v', String(quality), '-f', 'image2', '-update', '1', target];
}

/**
 * The manifest that goes to the backend with the pictures.
 * It has the file name and the head angles of each picture, and nothing else
 * about the video: no file name, no label, no time, no descriptor.
 *
 * @param {{frames:object[], version:string, job:object, fuzzerResultId?:?string}} input
 */
function buildManifest({ frames, version, job, fuzzerResultId = null }) {
   if (!Array.isArray(frames) || !frames.length) throw new Error('select one picture or more');
   if (frames.length > MAX_FRAMES) throw new Error(`a face set has ${MAX_FRAMES} pictures at most`);
   if (frames.filter((frame) => frame.anchor).length !== 1) throw new Error('the frontal picture is necessary');
   if (frames.some((frame) => !FRAME_FILE.test(frame.file))) throw new Error('unexpected picture name');
   if (fuzzerResultId !== null && !UUID.test(String(fuzzerResultId))) throw new Error('the public result ID is not valid');
   const atlas = (job && job.plan && job.plan.atlas) || {};
   return {
      schemaVersion: '1',
      consentVersion: CONSENT_VERSION,
      consent: true,
      app: { name: 'ghostmaxxing-localfuzzer', version: String(version || '') },
      method: { geometryVersion: finite(job && job.geometryVersion), atlas: { sampleFps: finite(atlas.sampleFps), bin: finite(atlas.bin) } },
      fuzzerResultId: fuzzerResultId === null ? null : String(fuzzerResultId).toLowerCase(),
      frames: frames.map((frame) => ({ file: frame.file, yaw: frame.yaw, pitch: frame.pitch, roll: frame.roll, anchor: frame.anchor === true })),
   };
}

/**
 * Check the consent answer of the backend before the page shows it.
 * @returns {{consentVersion:string, text:string[], researchUrl:string, limits:object, supported:boolean}}
 */
function readConsent(data) {
   if (!data || typeof data.consentVersion !== 'string' || !Array.isArray(data.text) || !data.text.length || data.text.length > 30 || data.text.some((line) => typeof line !== 'string' || line.length > 600)) {
      throw new Error('the research server did not give a consent text');
   }
   let researchUrl;
   try { researchUrl = new URL(data.researchUrl); } catch { throw new Error('the research server did not give the link to the research'); }
   if (!['http:', 'https:'].includes(researchUrl.protocol)) throw new Error('the link to the research is not a web address');
   const limits = data.limits || {};
   return {
      consentVersion: data.consentVersion,
      text: data.text.slice(),
      researchUrl: researchUrl.href,
      limits: { maxFrames: finite(limits.maxFrames), pendingDays: finite(limits.pendingDays) },
      supported: data.consentVersion === CONSENT_VERSION,
   };
}

/** What the page may know of a saved receipt: all but the delete token. */
function publicReceipt(receipt) {
   if (!receipt) return null;
   const { deleteToken, ...rest } = receipt;
   return { ...rest, canDelete: Boolean(deleteToken) };
}

/** A receipt whose pictures can still be on the server. */
const isLive = (receipt) => Boolean(receipt && receipt.deleteToken && !['deleted', 'rejected', 'expired'].includes(receipt.status));

module.exports = {
   CONSENT_VERSION, MAX_FRAMES, OUTPUT_SIDE, MIN_SIDE, MAX_BYTES, FACE_SHARE, MIN_POSE_GAP, UUID, FRAME_FILE,
   cutPlan, selectFrames, ffmpegArgs, buildManifest, readConsent, publicReceipt, isLive,
};
