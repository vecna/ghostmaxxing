/**
 * @module join-research/api
 * @description
 * The requests of the Join the research page to the Ghostmaxxing server:
 * the consent text, the pictures, the state of a face set and its deletion.
 * `sendFaceSet` is the only function that sends pictures, and the page calls
 * it only after consent. The contract is in `gstmxx-backend`,
 * `tutorials/face-sets.md`.
 */
import { backendUrl } from '../backend-url.js';
import { CONSENT_VERSION, buildManifest, frameFile } from './frames.js';

const PATH = '/api/face-sets';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** An answer that is not a success. `status` is 0 when the server did not answer. */
export class FaceSetError extends Error {
   constructor(message, status = 0, body = {}) {
      super(message);
      this.name = 'FaceSetError';
      this.status = status;
      this.dropped = Array.isArray(body.dropped) ? body.dropped : [];
   }
}

async function call(path, options, request) {
   let response;
   try {
      response = await request(backendUrl(`${PATH}${path}`), { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', ...options });
   } catch (error) {
      throw new FaceSetError(error.message, 0);
   }
   const body = await response.json().catch(() => null);
   if (!response.ok || !body || body.ok !== true) {
      throw new FaceSetError((body && body.message) || `${response.status} ${response.statusText}`.trim(), response.status, body || {});
   }
   return body;
}

/**
 * Get the consent text.
 * @param {Function} [request] Browser fetch or a test double.
 * @returns {Promise<{supported:boolean, text:string[], pendingDays:number}>}
 *   `supported` is false when the server has a different version of the text:
 *   the page must not send then.
 */
export async function getConsent(request = fetch) {
   const body = await call('/consent', {}, request);
   const text = Array.isArray(body.text) ? body.text.filter((line) => typeof line === 'string' && line) : [];
   if (!text.length) throw new FaceSetError('no consent text', 0);
   return { supported: body.consentVersion === CONSENT_VERSION, text, pendingDays: Number(body.limits && body.limits.pendingDays) || null };
}

/**
 * Send the pictures. Call it only after consent.
 * @param {{frames:Array<{key:string, yaw:number, pitch:number, roll:?number, blob:Blob}>, version:string, consent:boolean}} input
 *   Frames in the order of `orderForSend`.
 * @param {Function} [request] Browser fetch or a test double.
 * @returns {Promise<{faceSetId:string, deleteToken:string, status:string, sent:number, accepted:number, dropped:object[], pendingDays:?number, sentAt:string}>}
 */
export async function sendFaceSet({ frames, version, consent }, request = fetch) {
   const form = new FormData();
   form.set('manifest', JSON.stringify(buildManifest({ frames, version, consent })));
   frames.forEach((frame, index) => form.append('frames', frame.blob, frameFile(index)));
   const body = await call('', { method: 'POST', body: form }, request);
   if (!UUID.test(body.faceSetId) || typeof body.deleteToken !== 'string' || !body.deleteToken) throw new FaceSetError('no receipt in the answer', 0);
   return {
      faceSetId: body.faceSetId,
      deleteToken: body.deleteToken,
      status: String(body.status || 'pending'),
      sent: frames.length,
      accepted: Number(body.accepted) || 0,
      dropped: Array.isArray(body.dropped) ? body.dropped.map((item) => String(item && item.reason)) : [],
      pendingDays: Number(body.pendingDays) || null,
      sentAt: new Date().toISOString(),
   };
}

const owner = (receipt) => ({ headers: { 'X-Delete-Token': receipt.deleteToken } });

/** The state of a face set, for the person who has the receipt. */
export async function readFaceSet(receipt, request = fetch) {
   const body = await call(`/${encodeURIComponent(receipt.faceSetId)}`, owner(receipt), request);
   return { status: String(body.status), frames: Number(body.frames) || 0, createdAt: body.createdAt || null };
}

/**
 * Withdraw the consent: the server deletes the pictures.
 * @returns {Promise<void>} It also succeeds when the pictures were already removed (410).
 */
export async function deleteFaceSet(receipt, request = fetch) {
   try {
      await call(`/${encodeURIComponent(receipt.faceSetId)}`, { method: 'DELETE', ...owner(receipt) }, request);
   } catch (error) {
      if (error.status !== 410) throw error;
   }
}
