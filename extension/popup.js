/**
 * Popup of the Ghostmaxxing research extension.
 *
 * While the popup is open, it captures the visible tab at an interval, finds
 * the faces with MediaPipe and shows them. The person selects up to 8
 * pictures of one actor, writes the actor and the film, and sends the set to
 * the Ghostmaxxing server: the same route that the Ghostyle Fuzzer uses.
 *
 * Nothing leaves the browser before the person selects Send. The captured
 * image of the tab is used for the detection and is not stored. A video with
 * DRM is black in a capture, thus it gives no face.
 */

import { FACE_SETS_URL, RESEARCH_URL, MODEL_URL, CAPTURE_INTERVAL_MS } from './config.js';
import { createDetector } from './lib/detector.js';
import {
   MAX_FRAMES, MAX_CANDIDATES, MAX_BYTES, PAD_COLOUR,
   readFaces, sortFaces, placeWaiting, orderForSend, buildManifest, cleanLabel, dataUrlBytes,
} from './lib/frames.js';

const api = globalThis.browser || globalThis.chrome;
const STORE_KEY = 'ghostmaxxing-research-v1';

const el = {
   status: document.getElementById('status'),
   found: document.getElementById('found'),
   kept: document.getElementById('kept'),
   count: document.getElementById('count'),
   form: document.getElementById('form'),
   actor: document.getElementById('actor'),
   title: document.getElementById('title'),
   send: document.getElementById('send'),
   research: document.getElementById('research'),
   forget: document.getElementById('forget'),
};

/** A new face does not take a click in this time: the person can see what changed. */
const CLICK_GUARD_MS = 400;

/**
 * `kept` holds the selected pictures: { url, yaw, pitch, roll }.
 * `found` holds the 4 slots of the faces that wait: null, or a picture with
 * the place of the face in the capture (`box`) and the time (`since`).
 * `last` is the receipt of the last set that the server accepted.
 */
const state = { kept: [], found: Array(MAX_CANDIDATES).fill(null), last: null, detector: null, busy: false, sending: false, note: null };

// ---------------------------------------------------------------------------
// What stays in the browser between two openings of the popup
// ---------------------------------------------------------------------------

function restore() {
   try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      const pictures = (list) => (Array.isArray(list) ? list : []).filter((item) => item && typeof item.url === 'string' && item.url.startsWith('data:image/jpeg;base64,') && Number.isFinite(item.yaw) && Number.isFinite(item.pitch));
      state.kept = pictures(saved.kept).slice(0, MAX_FRAMES);
      state.last = saved.last && typeof saved.last.faceSetId === 'string' && typeof saved.last.deleteToken === 'string' ? saved.last : null;
      el.actor.value = cleanLabel(saved.actor);
      el.title.value = cleanLabel(saved.title);
   } catch {
      state.kept = [];
   }
}

function persist() {
   try {
      const kept = state.kept.map(({ url, yaw, pitch, roll }) => ({ url, yaw, pitch, roll }));
      localStorage.setItem(STORE_KEY, JSON.stringify({ kept, last: state.last, actor: el.actor.value, title: el.title.value }));
   } catch {
      // The storage is full or not available: the popup works without it.
   }
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

function say(text, isError = false, isNoFace = false) {
   el.status.textContent = text;
   el.status.classList.toggle('is-error', isError);
   el.status.classList.toggle('is-no-face', isNoFace);
}

const angle = (value) => `${value > 0 ? '+' : ''}${Math.round(value)}°`;

function tile(picture, { label, tag, onSelect }) {
   const item = document.createElement('li');
   if (!picture) return item;
   item.className = 'is-filled';
   const button = document.createElement('button');
   button.type = 'button';
   button.setAttribute('aria-label', label);
   button.addEventListener('click', onSelect);
   const image = document.createElement('img');
   image.src = picture.url;
   image.alt = '';
   button.append(image);
   const caption = document.createElement('span');
   caption.className = tag ? 'tag tag--front' : 'tag';
   caption.textContent = tag || `yaw ${angle(picture.yaw)}`;
   item.append(button, caption);
   return item;
}

function render() {
   const frontal = state.kept.length ? orderForSend(state.kept)[0] : null;
   el.found.replaceChildren(...Array.from({ length: MAX_CANDIDATES }, (_, index) => {
      const picture = state.found[index];
      return tile(picture, { label: picture ? `Keep this face, yaw ${angle(picture.yaw)}` : '', onSelect: () => keep(picture) });
   }));
   el.kept.replaceChildren(...Array.from({ length: MAX_FRAMES }, (_, index) => {
      const picture = state.kept[index];
      const isFront = picture && frontal && picture.url === frontal.url;
      return tile(picture, { label: picture ? `Remove this picture, yaw ${angle(picture.yaw)}` : '', tag: isFront ? 'front' : '', onSelect: () => remove(picture) });
   }));
   el.count.textContent = `${state.kept.length} of ${MAX_FRAMES} pictures`;
   el.send.disabled = state.sending || !state.kept.length || !cleanLabel(el.actor.value) || !cleanLabel(el.title.value);
   el.send.textContent = state.sending ? 'Sending' : 'Send';
   el.forget.hidden = !state.last;
}

function keep(picture) {
   if (Date.now() - picture.since < CLICK_GUARD_MS) return;
   if (state.kept.length >= MAX_FRAMES) { say(`${MAX_FRAMES} pictures is the limit. Remove one to add another.`); return; }
   state.found = state.found.map((item) => (item === picture ? null : item));
   state.kept.push(picture);
   state.note = null;
   persist();
   render();
   say(state.kept.length >= MAX_FRAMES ? `${MAX_FRAMES} pictures. Write the actor and the film, then send.` : 'Kept. Select only the faces of the same actor.');
}

function remove(picture) {
   state.kept = state.kept.filter((item) => item !== picture);
   persist();
   render();
   say('Removed.');
}

// ---------------------------------------------------------------------------
// Capture and detection
// ---------------------------------------------------------------------------

/** The captured tab as an image that MediaPipe and a canvas can read. */
async function captureTab() {
   const url = await api.tabs.captureVisibleTab({ format: 'jpeg', quality: 95 });
   const image = new Image();
   image.src = url;
   await image.decode();
   return createImageBitmap(image);
}

/** Cut one face from the captured image: a square JPEG with a grey border. */
function cut(bitmap, face) {
   const { plan, box } = face;
   const canvas = document.createElement('canvas');
   canvas.width = plan.output;
   canvas.height = plan.output;
   const context = canvas.getContext('2d');
   const scale = plan.output / plan.side;
   context.fillStyle = PAD_COLOUR;
   context.fillRect(0, 0, plan.output, plan.output);
   context.imageSmoothingQuality = 'high';
   context.drawImage(bitmap, plan.crop.x, plan.crop.y, plan.crop.width, plan.crop.height,
      plan.pad.x * scale, plan.pad.y * scale, plan.crop.width * scale, plan.crop.height * scale);
   for (const quality of [0.9, 0.8, 0.65]) {
      const url = canvas.toDataURL('image/jpeg', quality);
      if (dataUrlBytes(url).length <= MAX_BYTES) return { url, ...face.pose, box };
   }
   return null;
}

async function look() {
   if (state.busy || state.sending || !state.detector || state.kept.length >= MAX_FRAMES) return;
   state.busy = true;
   try {
      const bitmap = await captureTab();
      const faces = readFaces(state.detector.detect(bitmap), bitmap.width, bitmap.height);
      const sorted = sortFaces(faces, { kept: state.kept, waiting: state.found });
      const pictures = sorted.fresh.map((face) => cut(bitmap, face)).filter(Boolean);
      bitmap.close();
      if (pictures.length) {
         const before = state.found;
         state.found = placeWaiting(state.found, pictures, Date.now());
         if (state.found.some((item, index) => item !== before[index])) render();
      }
      if (state.note) return;
      if (state.found.some(Boolean)) say('Select a face to keep it. Keep the faces of one actor only.');
      else if (!faces.length) say('No face in this tab now. Play the film.', false, true);
      else if (sorted.small === faces.length) say('The face is too small. Make the video larger.');
      else if (sorted.crowded) say('Two faces are too near. Wait for a picture with one face.');
      else say('You have this head position. Wait for the actor to turn.');
   } catch (error) {
      say(/permission|activeTab|all_urls|cannot be (captured|edited)/i.test(String(error && error.message))
         ? 'The browser does not permit a capture of this page.'
         : `Capture failed: ${error && error.message ? error.message : 'unknown error'}`, true);
   } finally {
      state.busy = false;
   }
}

// ---------------------------------------------------------------------------
// The server
// ---------------------------------------------------------------------------

async function send(event) {
   event.preventDefault();
   if (state.sending) return;
   let frames; let manifest;
   try {
      frames = orderForSend(state.kept);
      manifest = buildManifest({ frames, version: api.runtime.getManifest().version, actor: el.actor.value, title: el.title.value });
   } catch (error) {
      say(error.message, true);
      return;
   }
   state.sending = true;
   render();
   say('Sending the pictures.');
   try {
      const form = new FormData();
      form.append('manifest', JSON.stringify(manifest));
      for (const frame of frames) form.append('frames', new Blob([dataUrlBytes(frame.url)], { type: 'image/jpeg' }), frame.file);
      const response = await fetch(FACE_SETS_URL, { method: 'POST', body: form, credentials: 'omit' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.message || `The server answered ${response.status}.`);
      state.last = { faceSetId: data.faceSetId, deleteToken: data.deleteToken, actor: manifest.label.actor, title: manifest.label.title };
      state.kept = [];
      state.found = Array(MAX_CANDIDATES).fill(null);
      el.actor.value = '';
      const dropped = Array.isArray(data.dropped) ? data.dropped.length : 0;
      state.note = dropped
         ? `Sent. The server kept ${data.accepted} of ${frames.length} pictures: it needs one face in each.`
         : `Sent: ${data.accepted} pictures of ${manifest.label.actor}. A reviewer accepts or rejects the set.`;
      say(state.note);
   } catch (error) {
      say(error instanceof TypeError ? 'The server did not answer. The pictures are still here.' : error.message, true);
   } finally {
      state.sending = false;
      persist();
      render();
   }
}

async function forget() {
   if (!state.last) return;
   const { faceSetId, deleteToken, actor } = state.last;
   try {
      const response = await fetch(`${FACE_SETS_URL}/${encodeURIComponent(faceSetId)}`, { method: 'DELETE', headers: { 'X-Delete-Token': deleteToken }, credentials: 'omit' });
      if (!response.ok && response.status !== 404) throw new Error(`The server answered ${response.status}.`);
      state.last = null;
      state.note = `The server deleted the set of ${actor}.`;
      say(state.note);
   } catch (error) {
      say(error instanceof TypeError ? 'The server did not answer. Nothing was deleted.' : error.message, true);
   }
   persist();
   render();
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function start() {
   el.research.href = RESEARCH_URL;
   restore();
   render();
   el.form.addEventListener('submit', send);
   el.forget.addEventListener('click', forget);
   for (const input of [el.actor, el.title]) input.addEventListener('input', () => { persist(); render(); });
   try {
      state.detector = await createDetector({ modelUrl: MODEL_URL });
   } catch (error) {
      say(error && error.message ? error.message : 'The face model did not start.', true);
      return;
   }
   if (!state.note) say('Play the film in this tab. The faces appear here.');
   await look();
   setInterval(look, CAPTURE_INTERVAL_MS);
}

start();
