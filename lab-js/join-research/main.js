/**
 * @module join-research/main
 * @description
 * The Join the research page (`/join-research.html`): a person gives pictures
 * of the face to the research on collisions, with the camera of a phone or a
 * computer. The page has four views: the start, the camera, the review with
 * the consent, and the receipt.
 *
 * The pictures stay in the memory of the page until the person sends them.
 * The browser storage keeps the receipts only.
 */
import { applyI18n, getLocale, i18n, messages, setupLocaleSelect, t } from '../i18n.js';
import { APP_VERSION } from '../version.mjs';
import { deleteFaceSet, getConsent, readFaceSet, sendFaceSet } from './api.js';
import { copyFrame, cutPicture, loadReader, openCamera } from './camera.js';
import { POSES, createGuide, orderForSend } from './frames.js';
import { forgetReceipt, keepReceipt, loadReceipts, receiptFromHash, receiptLink } from './receipts.js';

const $ = (id) => document.getElementById(id);
const ENDED = ['deleted', 'rejected', 'expired'];

/** An element with properties, attributes and children. */
function h(tag, props = {}, ...children) {
   const node = document.createElement(tag);
   for (const [name, value] of Object.entries(props)) {
      if (name === 'class') node.className = value;
      else if (name === 'dataset') Object.assign(node.dataset, value);
      else if (name in node) node[name] = value;
      else node.setAttribute(name, value);
   }
   node.append(...children.filter((child) => child !== null && child !== undefined));
   return node;
}

const poseText = (kind, key) => t(`join_${kind}_${key.replace('-', '_')}`);

const state = {
   view: 'start',
   busy: false,
   consent: null,
   camera: null,
   guide: null,
   /** Pictures of this person: `{key, yaw, pitch, roll, blob, url, picked}`. */
   pictures: [],
   receipts: loadReceipts(),
   /** The receipt with an open question: `{id, action: 'withdraw'|'forget'}`. */
   question: null,
   /** Messages of the receipts, by identifier. */
   notes: new Map(),
};

/** Messages of the page, as a key with its parameters: a change of the language writes them again. */
const said = new Map();
function say(id, key = null, params = {}) {
   said.set(id, key ? [key, params] : null);
   const text = key ? t(key, params) : '';
   if ($(id).textContent !== text) $(id).textContent = text;
}

function show(view) {
   state.view = view;
   for (const name of ['start', 'camera', 'review', 'done']) $(`join-${name}`).hidden = name !== view;
   $('join-receipts').hidden = !state.receipts.length || !['start', 'done'].includes(view);
   $('join-next-person').hidden = view !== 'done';
   render();
   const title = view === 'start' ? null : $(`join-${view}`).querySelector('h2');
   if (title) {
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: 'start' });
   }
}

/* --- The camera ----------------------------------------------------------- */

function forgetPictures() {
   state.pictures.forEach((picture) => URL.revokeObjectURL(picture.url));
   state.pictures = [];
   // The elements also hold the decoded pictures.
   $('join-pictures').replaceChildren();
   renderPoses();
}

function cameraProblem(error) {
   if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return ['join_error_denied'];
   if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') return ['join_error_no_camera'];
   return ['join_error_camera', { message: error.message }];
}

async function start() {
   if (state.busy) return;
   state.busy = true;
   $('join-open').disabled = true;
   $('join-again').disabled = true;
   const status = state.view === 'review' ? 'join-send-status' : 'join-start-status';
   let step = 'consent';
   try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say(status, 'join_error_no_camera_api'); return; }
      // The consent text comes first: without it the person cannot send, thus no camera is necessary.
      say(status, 'join_status_consent');
      state.consent = await getConsent();
      if (!state.consent.supported) { say(status, 'join_error_consent_new'); return; }
      step = 'camera';
      say(status, 'join_status_camera');
      state.camera = await openCamera($('join-video'));
      step = 'model';
      say(status, 'join_status_model');
      const reader = await loadReader();
      say(status);
      forgetPictures();
      state.guide = createGuide();
      show('camera');
      watch(state.camera, reader);
   } catch (error) {
      closeCamera();
      if (step === 'consent') say(status, 'join_error_consent');
      else if (step === 'model') say(status, 'join_error_model');
      else say(status, ...cameraProblem(error));
   } finally {
      state.busy = false;
      $('join-open').disabled = false;
      $('join-again').disabled = false;
   }
}

function closeCamera() {
   if (state.camera) state.camera.stop();
   state.camera = null;
}

/** Read the camera until it closes. Each reading and each cut come from the same frame. */
async function watch(camera, reader) {
   const video = $('join-video');
   const frame = document.createElement('canvas');
   let time = -1;
   while (state.camera === camera) {
      await new Promise(requestAnimationFrame);
      if (state.camera !== camera || video.readyState < 2 || video.currentTime === time) continue;
      time = video.currentTime;
      copyFrame(video, frame);
      const now = performance.now();
      const reading = reader.read(frame, now);
      const answer = state.guide.read(reading, now);
      if (answer.take) {
         const blob = await cutPicture(frame, reading.plan);
         if (state.camera !== camera) return;
         if (blob) {
            state.guide.took(answer.take, reading.pose);
            state.pictures.push({ key: answer.take, ...reading.pose, blob, url: URL.createObjectURL(blob), picked: true });
            renderPoses();
            if (state.guide.done) { finishCamera(); return; }
            answer.next = state.guide.next();
         }
      }
      renderGuide(answer);
   }
}

function finishCamera() {
   closeCamera();
   state.pictures = orderForSend(state.pictures);
   $('join-agree').checked = false;
   say('join-send-status');
   show('review');
}

function renderGuide({ problem, next, current }) {
   const box = $('join-camera-frame');
   box.classList.toggle('gm-no-face-frame', problem === 'no-face');
   const pose = POSES.find((item) => item.key === next);
   const arrow = $('join-arrow');
   // The preview is a mirror: a turn to the left of the person goes to the left of the screen.
   arrow.toggleAttribute('hidden', Boolean(problem) || !pose || pose.key === 'front');
   if (pose) arrow.style.setProperty('--join-turn', `${Math.atan2(pose.row - 2, pose.column - 2)}rad`);
   if (problem) say('join-instruction', `join_problem_${problem.replace('-', '_')}`);
   else if (next && current === next) say('join-instruction', 'join_hold');
   else if (next) say('join-instruction', `join_look_${next.replace('-', '_')}`);
   for (const cell of $('join-poses').children) cell.toggleAttribute('data-next', cell.dataset.pose === next);
}

/** The nine poses as a 3 x 3 grid, in the places where the person sees them in the mirror. */
function renderPoses() {
   const list = $('join-poses');
   list.replaceChildren(...[...POSES].sort((a, b) => a.row - b.row || a.column - b.column).map((pose) => {
      const picture = state.pictures.find((item) => item.key === pose.key);
      return h('li', { class: 'join-pose', dataset: { pose: pose.key } },
         picture ? h('img', { src: picture.url, alt: '' }) : null,
         h('span', { class: 'join-pose__name' }, `${poseText('pose', pose.key)}: ${t(picture ? 'join_pose_taken' : 'join_pose_missing')}`));
   }));
   $('join-count').textContent = t('join_count', { count: state.pictures.length, total: POSES.length });
   $('join-continue').disabled = !state.pictures.length;
}

/* --- The review and the consent ------------------------------------------- */

/** The consent text of the server in the language of the page, or null when the page has no translation of this text. */
function translatedConsent() {
   if (getLocale() === 'en') return null;
   const keys = state.consent.text.map((_, index) => `join_consent_${index + 1}`);
   const known = keys.every((key, index) => messages[key] && i18n(key, 'en') === state.consent.text[index]);
   return known ? keys.map((key) => t(key)) : null;
}

const lines = (list, lang) => h('ul', { class: 'join-consent', lang }, ...list.map((line) => h('li', {}, line)));

function renderReview() {
   if (!state.pictures.length || !state.consent) return;
   $('join-pictures').replaceChildren(...state.pictures.map((picture) => {
      const name = poseText('pose', picture.key);
      const tick = h('input', { type: 'checkbox', checked: picture.picked, disabled: picture.key === 'front' });
      tick.addEventListener('change', () => { picture.picked = tick.checked; renderSend(); });
      return h('li', {}, h('label', { class: 'join-picture' },
         h('img', { src: picture.url, alt: t('join_picture_alt', { pose: name }) }), h('span', {}, tick, ` ${name}`)));
   }));
   const translation = translatedConsent();
   $('join-consent-text').replaceChildren(...(translation
      ? [lines(translation, getLocale()), h('details', {}, h('summary', {}, t('join_consent_original')), lines(state.consent.text, 'en'))]
      : [lines(state.consent.text, 'en')]));
   renderSend();
}

function renderSend() {
   const picked = state.pictures.filter((picture) => picture.picked).length;
   $('join-send').textContent = t('join_send', { count: picked });
   for (const [index, item] of [...$('join-pictures').children].entries()) item.toggleAttribute('data-off', !state.pictures[index].picked);
}

function sendProblem(error) {
   if (error.status === 429) return ['join_error_limit'];
   if (error.status === 503) return ['join_error_check'];
   if (error.status === 422) return ['join_error_no_face'];
   if (error.status === 0) return ['join_error_answer'];
   return ['join_error_other', { message: error.message }];
}

async function send() {
   if (state.busy) return;
   if (!$('join-agree').checked) { say('join-send-status', 'join_error_agree'); $('join-agree').focus(); return; }
   const controls = $('join-review').querySelectorAll('button, input');
   const off = [...controls].filter((control) => control.disabled);
   state.busy = true;
   controls.forEach((control) => { control.disabled = true; });
   say('join-send-status', 'join_sending');
   try {
      const receipt = await sendFaceSet({ frames: state.pictures.filter((picture) => picture.picked), version: APP_VERSION, consent: true });
      // The receipt first: it is the only way to delete the pictures.
      const kept = keepReceipt(receipt);
      state.receipts = [receipt, ...state.receipts.filter((item) => item.faceSetId !== receipt.faceSetId)];
      forgetPictures();
      $('join-agree').checked = false;
      say('join-send-status');
      say('join-done-status', kept ? null : 'join_done_storage');
      show('done');
   } catch (error) {
      say('join-send-status', ...sendProblem(error));
   } finally {
      state.busy = false;
      controls.forEach((control) => { control.disabled = off.includes(control); });
   }
}

/* --- The receipts ---------------------------------------------------------- */

const code = (receipt) => receipt.faceSetId.slice(0, 8);
const when = (time) => new Date(time).toLocaleString(getLocale(), { dateStyle: 'medium', timeStyle: 'short' });

function stateText(receipt) {
   if (receipt.status === 'pending') return receipt.pendingDays ? t('join_state_pending_days', { days: receipt.pendingDays }) : t('join_state_pending');
   if (['approved', ...ENDED].includes(receipt.status)) return t(`join_state_${receipt.status}`);
   return t('join_state_unknown');
}

function note(receipt, key, params) {
   if (key) state.notes.set(receipt.faceSetId, [key, params]); else state.notes.delete(receipt.faceSetId);
   renderReceipts();
   // The cards are written again at each change: a screen reader reads this element, which stays.
   $('join-receipt-live').textContent = key ? t(key, params) : stateText(receipt);
}

function update(receipt, change) {
   Object.assign(receipt, change);
   keepReceipt(receipt);
}

const refused = (error) => (error.status === 403 || error.status === 404);

async function check(receipt) {
   note(receipt, 'join_checking');
   try {
      const answer = await readFaceSet(receipt);
      update(receipt, { status: answer.status, accepted: receipt.accepted ?? answer.frames, sentAt: receipt.sentAt || answer.createdAt });
      note(receipt, null);
   } catch (error) {
      note(receipt, ...(refused(error) ? ['join_error_receipt'] : ['join_error_state', { message: error.message }]));
   }
}

async function withdraw(receipt) {
   state.question = null;
   note(receipt, 'join_deleting');
   try {
      await deleteFaceSet(receipt);
      update(receipt, { status: 'deleted' });
      note(receipt, null);
   } catch (error) {
      note(receipt, ...(refused(error) ? ['join_error_receipt'] : ['join_error_delete', { message: error.message }]));
   }
}

function forget(receipt) {
   state.question = null;
   forgetReceipt(receipt.faceSetId);
   state.receipts = state.receipts.filter((item) => item !== receipt);
   state.notes.delete(receipt.faceSetId);
   $('join-receipts').hidden = !state.receipts.length;
   renderReceipts();
}

function saveReceipt(receipt) {
   const text = t('join_file_text', {
      date: receipt.sentAt ? when(receipt.sentAt) : '-', id: receipt.faceSetId, token: receipt.deleteToken, link: receiptLink(receipt),
   });
   const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
   h('a', { href: url, download: `ghostmaxxing-receipt-${code(receipt)}.txt` }).click();
   setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function copyLink(receipt) {
   try {
      await navigator.clipboard.writeText(receiptLink(receipt));
      note(receipt, 'join_copied');
   } catch {
      note(receipt, 'join_copy_failed');
   }
}

function button(key, action, look = 'join-button') {
   const node = h('button', { type: 'button', class: look }, t(key));
   node.addEventListener('click', action);
   return node;
}

function ask(receipt, action) {
   state.question = action ? { id: receipt.faceSetId, action } : null;
   renderReceipts();
   (document.querySelector('.join-receipt__question button:last-child') || $('join-receipts').querySelector('h2')).focus();
}

function receiptCard(receipt) {
   const ended = ENDED.includes(receipt.status);
   const question = state.question && state.question.id === receipt.faceSetId ? state.question.action : null;
   const message = state.notes.get(receipt.faceSetId);
   const dropped = (receipt.dropped || []).map((reason) => t(`join_drop_${reason === 'no-face' ? 'no_face' : reason === 'more-than-one-face' ? 'more_faces' : 'unreadable'}`));
   return h('article', { class: 'join-receipt', dataset: { status: receipt.status || 'unknown' } },
      h('h3', {}, t('join_receipt_name', { code: code(receipt) })),
      receipt.sentAt && receipt.sent ? h('p', {}, t('join_receipt_sent', { date: when(receipt.sentAt), sent: receipt.sent, accepted: receipt.accepted }),
         dropped.length ? ` ${t('join_receipt_dropped', { reasons: dropped.join(', ') })}` : null) : null,
      h('p', { class: 'join-receipt__state' }, stateText(receipt)),
      ended ? null : h('div', { class: 'join-actions' },
         // After sending, this is the next action of the person: the pink button.
         button('join_save_receipt', () => saveReceipt(receipt), state.view === 'done' && receipt === state.receipts[0] ? 'gm-site-cta join-cta' : undefined),
         button('join_copy_link', () => copyLink(receipt)),
         button('join_check', () => check(receipt))),
      question ? h('div', { class: 'join-receipt__question' },
         h('p', {}, t(`join_${question}_question`)),
         h('div', { class: 'join-actions' },
            button(`join_${question}_yes`, () => (question === 'withdraw' ? withdraw(receipt) : forget(receipt))),
            button('join_cancel', () => ask(receipt, null))))
         : h('div', { class: 'join-actions' },
            ended ? null : button('join_withdraw', () => ask(receipt, 'withdraw')),
            button('join_forget', () => (ended ? forget(receipt) : ask(receipt, 'forget')))),
      message ? h('p', { class: 'join-receipt__note' }, t(...message)) : null);
}

function renderReceipts() {
   $('join-receipt-list').replaceChildren(...state.receipts.map(receiptCard));
}

/** Open the receipt of a private link. The link goes out of the address bar. */
function openLink() {
   if (!location.hash.startsWith('#receipt=')) return;
   const found = receiptFromHash(location.hash);
   history.replaceState(null, '', location.pathname + location.search);
   if (!found) { say('join-link-status', 'join_link_wrong'); return; }
   say('join-link-status');
   let receipt = state.receipts.find((item) => item.faceSetId === found.faceSetId);
   if (!receipt) {
      receipt = found;
      keepReceipt(receipt);
      state.receipts.unshift(receipt);
   }
   if (!['start', 'done'].includes(state.view)) return;
   show(state.view);
   $('join-receipts').scrollIntoView({ block: 'start' });
   check(receipt);
}

/* --- The page -------------------------------------------------------------- */

function render() {
   applyI18n($('join'));
   for (const [id, message] of said) $(id).textContent = message ? t(...message) : '';
   renderPoses();
   renderReview();
   renderReceipts();
}

$('join-open').addEventListener('click', start);
$('join-again').addEventListener('click', start);
$('join-next').addEventListener('click', () => { say('join-done-status'); show('start'); window.scrollTo(0, 0); });
$('join-continue').addEventListener('click', finishCamera);
$('join-close').addEventListener('click', () => { closeCamera(); forgetPictures(); show('start'); });
$('join-stop').addEventListener('click', () => { forgetPictures(); show('start'); });
$('join-send').addEventListener('click', send);
setupLocaleSelect($('join-locale'), render);
window.addEventListener('hashchange', openLink);
window.addEventListener('pagehide', closeCamera);
window.addEventListener('pageshow', (event) => { if (event.persisted && state.view === 'camera') { forgetPictures(); show('start'); } });
show('start');
openLink();
$('join-open').disabled = false;
