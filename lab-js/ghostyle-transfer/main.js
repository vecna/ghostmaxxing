/**
 * @module ghostyle-transfer/main
 * @description Wires the page of Ghostyle Transfer: the two source photos,
 * the preview on a face, the view without a face, the list of colours, the
 * download and the upload for a review. The photos stay in the browser: the
 * upload sends the Ghostyle file only.
 */
import { APP_VERSION } from '../version.mjs';
import { createFaceArchive, onFaceArchiveChange } from '../face-archive.js';
import { isFaceDescriptor } from '../face-descriptor.js';
import { captureThumbnail } from '../face-thumbnails.js';
import { createUvRenderer } from '../ghostyle3d-uv-renderer.js';
import { stringifyGhostyle, validateGhostyle } from '../ghostyle-format.mjs';
import { createGhostyleApi } from '../ghostmaxxing/api.js';
import { publishGhostyle } from '../ghostmaxxing/publish.js';
import { downloadGhostyle } from '../ghostyle-player/editor.js';
import { createSubmitDialog } from '../ghostyle-player/submit.js';
import { initI18n, t } from '../i18n.js';
import { createNewFaceButton } from '../saved-faces/new-face.js';
import { createFaceDetector, loadFaceMesh } from '../workshop/media.js';
import { classifyRecognition } from '../workshop/recognition.js';
import { drawFlatGhostyle } from './flat.js';
import { traceGhostyle } from './polygons.js';
import { findPaint } from './regions.js';
import { compareFaces } from './uv-diff.js';

const MAX_IMAGE_EDGE = 1600;
// Two photos have the same framing only if their shapes agree within this share.
const SAME_SHAPE = 0.02;
const atlasUrl = new URL('../../data/face_canonical_uv.json', import.meta.url);

/**
 * Shares an in-flight resource load among inputs while allowing a failed
 * load to be retried when the user selects another file.
 * @param {function(): Promise<*>} load Resource loader.
 * @returns {function(): Promise<*>} Cached resource getter.
 */
function lazy(load) {
   let pending;
   return () => pending ??= load().catch(error => {
      pending = undefined;
      throw error;
   });
}

/**
 * Decodes a local photo into the same pixel coordinate system for display,
 * both model calls and Lab thumbnails. Bounding large images limits canvas
 * and model memory on phones without reducing the canonical output size.
 * @param {File} file User-selected image.
 * @returns {Promise<HTMLCanvasElement>} Still frame.
 */
async function readFrame(file) {
   const url = URL.createObjectURL(file);
   const image = new Image();
   try {
      image.src = url;
      await image.decode();
      const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas;
   } finally {
      URL.revokeObjectURL(url);
   }
}

/**
 * Copies a source into a display canvas with matching geometry, keeping
 * MediaPipe's normalized landmarks aligned with the Ghostyle renderer.
 * @param {HTMLCanvasElement} canvas Display canvas.
 * @param {?HTMLCanvasElement} frame Frame to display or null to clear it.
 * @returns {?CanvasRenderingContext2D} Context for optional overlay drawing.
 */
function drawFrame(canvas, frame) {
   canvas.hidden = !frame;
   if (!frame) {
      canvas.width = canvas.height = 0;
      return null;
   }
   canvas.width = frame.width;
   canvas.height = frame.height;
   const ctx = canvas.getContext('2d');
   ctx.drawImage(frame, 0, 0);
   return ctx;
}

/**
 * Initializes the still-photo workflow. Mesh geometry drives the transfer.
 * Face-api uses Lab's descriptor and archive for optional reference matching,
 * so a missing descriptor on a painted face cannot block UV extraction.
 * @returns {void}
 */
function initTransfer() {
   initI18n();
   const byId = id => document.getElementById(id);
   const slots = {};
   for (const role of ['clean', 'painted', 'target']) {
      slots[role] = {
         input: byId(role + '-file'),
         image: byId(role + '-image'),
         message: byId(role + '-message'),
         match: byId(role + '-match'),
         current: null,
      };
   }
   const archive = createFaceArchive();
   const meshModel = lazy(() => loadFaceMesh(console, { runningMode: 'IMAGE', numFaces: 2 }));
   const faceModel = lazy(() => createFaceDetector(window.faceapi));
   const loadAtlas = lazy(async () => {
      const response = await fetch(atlasUrl);
      if (!response.ok) throw new Error('Could not load face UV atlas (HTTP ' + response.status + ')');
      return response.json();
   });
   const preview = byId('transfer-preview');
   const flat = byId('transfer-flat');
   const flatGround = byId('transfer-flat-ground');
   const palette = byId('transfer-palette');
   const restore = byId('restore-transfer-colours');
   const removed = new Set();
   const sensitivity = byId('transfer-sensitivity');
   const sensitivityValue = byId('transfer-sensitivity-value');
   const download = byId('download-transfer');
   const upload = byId('upload-transfer');
   const api = createGhostyleApi();
   const save = byId('save-transfer-face');
   // The "+" in the bar does the same work as this button.
   const newFaceButton = createNewFaceButton(() => void saveReference());
   const saveStatus = byId('transfer-save-status');
   const removeTarget = byId('clear-transfer-target');
   const status = byId('transfer-status');
   let renderer;
   let atlas;
   let diff;
   let paint;
   /** The Ghostyle on the page and its file text. `sent` marks one that waits for a review. */
   let result;
   /** The result in the upload dialog. */
   let offered;
   let generation = 0;
   let redraw = 0;
   let saving = false;

   /**
    * Updates an accessible status region and marks failures for visual scanning.
    * @param {HTMLElement} element Status region.
    * @param {?string} key Translation key, or null to clear.
    * @param {object} [params] Substitution values.
    * @param {boolean|'attention'} [error=false] True for a failure. `'attention'` for a result that the person must check.
    */
   function report(element, key, params = {}, error = false) {
      element.textContent = key ? t(key, params) : '';
      element.toggleAttribute('data-error', error === true);
      element.toggleAttribute('data-attention', error === 'attention');
   }

   /** Reflects fresh archive contents in both readings, including edits made from Lab. */
   function refreshMatches() {
      const { faces } = archive.read();
      for (const role of ['clean', 'painted']) {
         const { current, match } = slots[role];
         if (!current?.recognitionDone) {
            match.textContent = '';
            continue;
         }
         if (!current.recognition?.descriptor) {
            report(match, 'transfer_reference_unavailable');
            continue;
         }
         const reading = classifyRecognition({ descriptor: current.recognition.descriptor, faces });
         report(match, 'transfer_reference_' + reading.status, {
            id: reading.id,
            distance: reading.distance?.toFixed(2),
         });
      }
      const clean = slots.clean.current;
      save.disabled = saving || !clean?.mesh || !isFaceDescriptor(clean?.recognition?.descriptor);
      newFaceButton.setEnabled(!save.disabled);
   }

   /** Reads a colour of the tool palette from the stylesheet. */
   const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

   /** Paints the current Ghostyle on the selected preview face and on the flat face shape. */
   function renderPreview() {
      const clean = slots.clean.current;
      const target = slots.target.current;
      const selected = target?.frame ? target : clean;
      const frame = selected?.frame ?? null;
      const ctx = drawFrame(preview, frame);
      if (ctx && result && selected.mesh) renderer.render(result.ghostyle, ctx, selected.mesh);

      flat.hidden = !atlas;
      if (!atlas) return;
      const light = flatGround.getAttribute('aria-pressed') === 'true';
      drawFlatGhostyle(flat.getContext('2d'), result?.ghostyle ?? null, atlas.uv, {
         ground: token('--gm-tool-ground'),
         face: token(light ? '--gm-tool-text' : '--gm-tool-panel-raised'),
         line: token('--gm-tool-line'),
      });
   }

   /**
    * Shows one chip for each colour that the tool found. A pressed chip is
    * a colour in the Ghostyle. The share is the part of the paint area
    * that has the colour.
    */
   function renderPalette() {
      const colours = paint?.colours ?? [];
      const total = colours.reduce((sum, colour) => sum + colour.area, 0);
      const focused = document.activeElement?.dataset?.colour;
      palette.replaceChildren(...colours.map(({ index, hex, area }) => {
         const chip = document.createElement('button');
         const share = Math.max(1, Math.round(100 * area / total));
         chip.type = 'button';
         chip.className = 'transfer-chip';
         chip.dataset.colour = String(index);
         chip.setAttribute('aria-pressed', String(!removed.has(index)));
         chip.setAttribute('aria-label', t('transfer_colour_label', { hex, share }));
         chip.style.setProperty('--transfer-colour', hex);
         const text = document.createElement('span');
         text.textContent = hex + ' ' + share + '%';
         chip.append(document.createElement('i'), text);
         return chip;
      }));
      if (focused) palette.querySelector('[data-colour="' + focused + '"]')?.focus();
      restore.hidden = !colours.some(({ index }) => removed.has(index));
   }

   /** Clears stale downloads as soon as the photo pair, the threshold or the colours change. */
   function invalidateResult() {
      generation += 1;
      cancelAnimationFrame(redraw);
      result = null;
      download.disabled = upload.disabled = true;
      return generation;
   }

   /**
    * Traces the colours that are not removed and builds the Ghostyle
    * offered for download.
    */
   function buildGhostyle() {
      invalidateResult();
      renderPalette();
      if (!paint?.colours.length) {
         renderPreview();
         report(status, 'transfer_no_pattern');
         return;
      }
      try {
         const { ghostyle, polygons } = traceGhostyle(paint, atlas.uv, { removed });
         if (!polygons.length) {
            renderPreview();
            report(status, 'transfer_all_removed');
            return;
         }
         const check = validateGhostyle(ghostyle);
         if (!check.ok) throw new Error(check.errors.join('; '));
         result = { ghostyle, text: stringifyGhostyle(ghostyle) };
         renderPreview();
         report(status, 'transfer_ready', {
            colours: new Set(polygons.map(polygon => polygon.index)).size,
            count: polygons.length,
         });
         download.disabled = upload.disabled = false;
      } catch (error) {
         result = null;
         renderPreview();
         console.warn('Could not build Ghostyle', error);
         report(status, 'transfer_extract_error', {}, true);
      }
   }

   /**
    * Finds the paint again in the cached UV samples, at the sensitivity of
    * the slider. A colour that the person removed stays removed if the tool
    * finds it again.
    */
   function schedulePaint() {
      const revision = invalidateResult();
      if (!diff) {
         paint = null;
         renderPalette();
         renderPreview();
         return;
      }
      report(status, 'transfer_extracting');
      redraw = requestAnimationFrame(() => {
         if (revision !== generation) return;
         paint = findPaint(diff, Number(sensitivity.value));
         buildGhostyle();
      });
   }

   /**
    * Gives the mesh to use for the painted photo. Strong makeup can stop
    * the detection of the face. The tool then uses the face position of
    * the clean photo, which is correct only if the two photos have the same
    * framing. The tool does this only if the photos have the same shape.
    * @returns {{mesh: ?Array, fallback: boolean}} The mesh, and whether it is from the clean photo.
    */
   function paintedMesh() {
      const clean = slots.clean.current;
      const painted = slots.painted.current;
      if (painted?.mesh) return { mesh: painted.mesh, fallback: false };
      if (!painted?.noFace || !clean?.mesh || !painted.frame) return { mesh: null, fallback: false };
      const shape = frame => frame.width / frame.height;
      const same = Math.abs(shape(clean.frame) / shape(painted.frame) - 1) <= SAME_SHAPE;
      return { mesh: same ? clean.mesh : null, fallback: same };
   }

   /**
    * Rebuilds the expensive UV comparison only when the source pair changes.
    * Matching in the reference archive is deliberately independent of this step.
    */
   async function comparePair() {
      diff = null;
      sensitivity.disabled = true;
      const revision = invalidateResult();
      paint = null;
      removed.clear();
      renderPalette();
      renderPreview();
      const clean = slots.clean.current;
      const painted = slots.painted.current;
      const { mesh, fallback } = paintedMesh();
      if (painted?.noFace) {
         report(painted.slot.message, fallback ? 'transfer_same_position' : 'transfer_no_face', {}, fallback ? 'attention' : true);
      }
      if (!clean || !painted) {
         report(status, 'transfer_start');
         return;
      }
      if (!clean.mesh || !mesh) {
         report(status, clean.error || painted.error && !fallback ? 'transfer_check_photos' : 'transfer_reading_pair');
         return;
      }

      report(status, 'transfer_extracting');
      try {
         atlas = await loadAtlas();
         if (revision !== generation) return;
         renderer ??= createUvRenderer({ atlas });
         const readPixels = (frame, landmarks) => ({
            pixels: frame.getContext('2d').getImageData(0, 0, frame.width, frame.height),
            mesh: landmarks,
         });
         diff = compareFaces(readPixels(clean.frame, clean.mesh), readPixels(painted.frame, mesh), atlas);
         if (!diff.coverage) {
            diff = null;
            report(status, 'transfer_no_coverage', {}, true);
            return;
         }
         sensitivity.disabled = false;
         schedulePaint();
      } catch (error) {
         if (revision !== generation) return;
         console.warn('Could not compare the source photos', error);
         report(status, 'transfer_extract_error', {}, true);
      }
   }

   /**
    * Computes a Lab-compatible descriptor after the mesh has confirmed a
    * single face. It may finish after transfer or after the file is replaced.
    * @param {object} slot Photo controls and current selection.
    * @param {object} current Selection captured when recognition began.
    */
   async function recognize(slot, current) {
      try {
         const detect = await faceModel();
         if (slot.current === current) current.recognition = await detect(current.frame);
      } catch (error) {
         console.warn('Could not read a Lab face descriptor', error);
      }
      if (slot.current !== current) return;
      current.recognitionDone = true;
      refreshMatches();
   }

   /**
    * Replaces one photo and ignores stale decode or model results if another
    * file is selected before they finish. The target affects preview only.
    * @param {'clean'|'painted'|'target'} role Role of the selected photo.
    * @param {File|undefined} file Browser-selected file.
    */
   async function replacePhoto(role, file) {
      const slot = slots[role];
      const current = file ? { slot } : null;
      slot.current = current;
      report(slot.message, file ? 'transfer_reading_photo' : null);
      if (slot.image) drawFrame(slot.image, null);
      if (role === 'clean') report(saveStatus, null);
      if (role === 'target') {
         removeTarget.hidden = !file;
         renderPreview();
      } else {
         refreshMatches();
         void comparePair();
      }
      if (!file) return;

      try {
         const frame = await readFrame(file);
         if (slot.current !== current) return;
         current.frame = frame;
         if (slot.image) drawFrame(slot.image, frame);
         if (role === 'target') renderPreview();
      } catch (error) {
         if (slot.current !== current) return;
         console.warn('Could not decode the selected photo', error);
         current.error = true;
         slot.input.value = '';
         report(slot.message, 'transfer_bad_photo', {}, true);
      }

      if (current.frame) {
         try {
            const { detector } = await meshModel();
            if (slot.current !== current) return;
            const meshes = detector.detect(current.frame).faceLandmarks;
            current.mesh = meshes.length === 1 ? meshes[0] : null;
            current.error = !current.mesh;
            current.noFace = meshes.length === 0;
            report(slot.message, current.mesh ? null : meshes.length ? 'transfer_many_faces' : 'transfer_no_face', {}, current.error);
         } catch (error) {
            if (slot.current !== current) return;
            console.warn('Could not detect face geometry', error);
            current.error = true;
            slot.input.value = '';
            report(slot.message, 'transfer_mesh_error', {}, true);
         }
      }

      if (role === 'target') {
         renderPreview();
      } else {
         void comparePair();
         if (current.mesh) void recognize(slot, current);
      }
   }

   /**
    * Stores the clean reference only after an explicit action. The archive gives
    * it a number and puts it in use.
    */
   async function saveReference() {
      const current = slots.clean.current;
      const recognition = current?.recognition;
      if (saving || !current?.mesh || !isFaceDescriptor(recognition?.descriptor)) return;
      saving = true;
      refreshMatches();
      try {
         const thumbnail = await captureThumbnail(current.frame, recognition.detection?.box).catch(() => null);
         const face = await archive.save({
            descriptor: recognition.descriptor,
            savedAt: new Date().toISOString(),
            thumbnail,
            source: { tool: 'ghostyle-transfer', version: APP_VERSION, input: 'photo', saved: 'manual', frames: 1 },
         });
         if (slots.clean.current === current) report(saveStatus, 'lab_face_saved', { id: face.id });
      } catch (error) {
         console.warn('Could not save the Transfer reference', error);
         if (slots.clean.current === current) report(saveStatus, 'lab_face_storage_error', {}, true);
      } finally {
         saving = false;
         refreshMatches();
      }
   }

   const submitDialog = createSubmitDialog(byId('ghostyle-upload'), {
      getAtlas: () => atlas,
      logger: console,
      send: async () => {
         const sending = offered;
         const sent = await publishGhostyle(sending.ghostyle, {
            submit: api.submit,
            // The file to download has the same id as the one that the server gets.
            rename: id => {
               sending.ghostyle = { ...sending.ghostyle, id };
               sending.text = stringifyGhostyle(sending.ghostyle);
               return sending.ghostyle;
            },
         });
         sending.sent = true;
         return sent;
      },
   });

   for (const [role, { input }] of Object.entries(slots)) {
      input.addEventListener('change', () => replacePhoto(role, input.files[0]));
   }
   removeTarget.addEventListener('click', () => {
      slots.target.input.value = '';
      void replacePhoto('target');
   });
   sensitivity.addEventListener('input', () => {
      sensitivityValue.value = sensitivity.value;
      schedulePaint();
   });
   palette.addEventListener('click', event => {
      const chip = event.target.closest('.transfer-chip');
      if (!chip) return;
      const index = Number(chip.dataset.colour);
      if (!removed.delete(index)) removed.add(index);
      buildGhostyle();
   });
   restore.addEventListener('click', () => {
      removed.clear();
      buildGhostyle();
      palette.querySelector('.transfer-chip')?.focus();
   });
   flatGround.addEventListener('click', () => {
      flatGround.setAttribute('aria-pressed', String(flatGround.getAttribute('aria-pressed') !== 'true'));
      renderPreview();
   });
   download.addEventListener('click', () => {
      if (result) downloadGhostyle(result.text, result.ghostyle.id);
   });
   upload.addEventListener('click', () => {
      if (!result) return;
      if (result.sent) {
         report(status, 'player_upload_again');
         return;
      }
      offered = result;
      submitDialog.open(result.ghostyle);
   });
   save.addEventListener('click', saveReference);
   onFaceArchiveChange(refreshMatches);
   // The flat face shape is on the page before the first photo.
   loadAtlas().then(data => {
      atlas ??= data;
      renderPreview();
   }).catch(error => console.warn('Could not load the face UV atlas', error));
}

initTransfer();
