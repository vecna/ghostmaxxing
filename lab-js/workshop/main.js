/** @module workshop/main */
import { APP_VERSION } from '../version.mjs';
import { createFaceArchive, onFaceArchiveChange } from '../face-archive.js';
import { detectInTwoPasses } from '../face-check.mjs';
import { captureThumbnail } from '../face-thumbnails.js';
import { applyI18n, initI18n, setupLocaleSelect, t } from '../i18n.js';
import { createNewFaceButton } from '../saved-faces/new-face.js';
import { storageText } from '../saved-faces/text.js';
import { initUploadConsentFlow } from '../upload-consent.js';
import { createApproximateDetector, createFaceDetector, freezeFrame, loadFaceMesh, openCamera, recordClip } from './media.js';
import { paintLandmarks } from './overlays.js';
import { appendReading, readDetections, recognitionView } from './recognition.js';
import { copySnapshot } from './snapshot.js';
import { createWorkshopUi, recognitionCaption } from './ui.js';

const SAMPLE_INTERVAL_MS = 120;
const RENDER_INTERVAL_MS = 80;

/**
 * Starts the Makeup Lab, joining camera, archive, recognition and view.
 * @param {object} [dependencies] Optional local dependencies for deterministic fixtures.
 * @param {object} [dependencies.archive] Face archive.
 * @param {Performance} [dependencies.clock] Monotonic sampling clock.
 * @param {Console} [dependencies.logger] Diagnostic logging without biometric records.
 */
export function initWorkshop({
   archive = createFaceArchive(),
   clock = performance,
   logger = console,
} = {}) {
   initI18n();

   const video = document.getElementById('video');
   const placeholder = document.getElementById('placeholder');
   const saveButton = document.getElementById('saveBtn');
   const recordButton = document.getElementById('recordBtn');
   const copyButton = document.getElementById('copySnapshotBtn');
   const overlayButtons = [...document.querySelectorAll('[data-overlay]')];
   const canvases = {
      '2d': document.getElementById('landmarks-2d'),
      '3d': document.getElementById('landmarks-3d'),
   };
   const events = new EventTarget();
   const ui = createWorkshopUi(document, { save, record, copy, overlay: setOverlay });
   // The "+" in the bar does the same work as Save.
   const newFaceButton = createNewFaceButton(() => void save());

   let faces = [];
   let history = null;
   let stream = null;
   let detect = null;
   let detectApproximate = null;
   let pendingDetection = null;
   let last2d = null;
   let mesh = null;
   let meshLoading = null;
   let meshTime = 0;
   let lastFrame = -1;
   let saving = false;
   let recording = false;
   let sampleTimer;
   let renderTimer;
   let sourceEpoch = 0;

   /** Enables or disables the two buttons that save a face. */
   function setSave(enabled) {
      saveButton.disabled = !enabled;
      newFaceButton.setEnabled(enabled);
   }

   /** Renders the current result and scrolls the timeline at a fixed time scale. */
   function renderReading() {
      const now = clock.now();
      ui.renderRecognition(recognitionView(history, now), now, faces.length > 0);
   }

   /** Reads workshop references after a change of the archive, from this window or another. */
   function refreshFaces() {
      const hadFaces = faces.length > 0;
      faces = archive.read().faces;
      if (!faces.length || !hadFaces) history = null;
      renderReading();
   }

   /** Adds one timestamped match decision to the workshop history. */
   function publishSample(found, at) {
      history = appendReading(history, readDetections({ ...found, faces }), at);
      renderReading();
   }

   /**
    * Finds the MediaPipe points of the current frame.
    * @returns {?object[]} Points of the first face, or null for no face.
    */
   function detectMesh() {
      // MediaPipe refuses a time that does not increase.
      meshTime = Math.max(clock.now(), meshTime + 1);
      return mesh.detectForVideo(video, meshTime).faceLandmarks[0] ?? null;
   }

   /** Closes MediaPipe after an error. The lab continues with the standard detection. */
   function dropMesh(error) {
      logger.warn('Workshop MediaPipe failed', error);
      mesh?.close?.();
      mesh = null;
      setOverlay('3d', false);
      ui.notify(t('lab_mediapipe_error'));
   }

   /**
    * Loads MediaPipe one time. It draws the 3D mesh, and it tells if there is a
    * face when the standard detection finds none. The first call is slow, thus
    * the lab does it now and not on the first face that the detector misses.
    * @returns {Promise<void>} End of the load, also after an error.
    */
   function loadMesh() {
      if (mesh) return Promise.resolve();
      meshLoading ??= loadFaceMesh(logger).then(({ detector }) => {
         mesh = detector;
         if (video.readyState >= 2) detectMesh();
      }).catch(dropMesh).finally(() => { meshLoading = null; });
      return meshLoading;
   }

   /** Samples a new camera frame, scheduling another pass after current inference. */
   async function sample() {
      const epoch = sourceEpoch;
      if (video.readyState >= 2 && lastFrame !== video.currentTime && detect && !saving && !document.hidden) {
         lastFrame = video.currentTime;
         let points = null;
         if (mesh && !canvases['3d'].hidden) {
            try {
               points = detectMesh();
               paintLandmarks(canvases['3d'], points, video, true);
            } catch (error) {
               dropMesh(error);
            }
         }
         /** Tells if MediaPipe sees a face. Null while it loads, or after an error. */
         const seesFace = () => {
            if (!mesh) return null;
            try {
               // MediaPipe looks first where the last face was. After a movement,
               // the first answer can be no face: the second one is reliable.
               return Boolean(points ?? detectMesh() ?? detectMesh());
            } catch (error) {
               dropMesh(error);
               return null;
            }
         };
         try {
            pendingDetection = detectInTwoPasses(detect, detectApproximate, video, seesFace);
            const found = await pendingDetection;
            if (epoch !== sourceEpoch) return;
            last2d = found.result?.landmarks?.positions;
            if (!canvases['2d'].hidden) paintLandmarks(canvases['2d'], last2d, video);
            publishSample(found, clock.now());
         } catch (error) {
            logger.warn('Workshop face recognition failed', error);
         } finally {
            pendingDetection = null;
         }
      }
      if (epoch === sourceEpoch) sampleTimer = setTimeout(sample, SAMPLE_INTERVAL_MS);
   }

   /**
    * Saves a frozen camera frame as one numbered Workshop reference. It does only
    * the standard detection: a face from the approximate one is not a reference.
    */
   async function save() {
      if (saving || !detect || video.readyState < 2) return;
      const epoch = sourceEpoch;
      saving = true;
      setSave(false);
      try {
         const frame = freezeFrame(video);
         await pendingDetection?.catch(() => null);
         if (epoch !== sourceEpoch) return;
         const result = await detect(frame);
         if (epoch !== sourceEpoch) return;
         if (!result?.descriptor) {
            ui.notify(t('lab_save_no_face'));
            return;
         }
         const thumbnail = await captureThumbnail(frame, result.detection?.box).catch(() => null);
         const face = await archive.save({
            descriptor: result.descriptor,
            savedAt: new Date().toISOString(),
            thumbnail,
            source: { tool: 'makeup-lab', version: APP_VERSION, input: 'camera', saved: 'manual', frames: 1 },
         });
         ui.notify(t('lab_face_saved', { id: face.id }) + '. ' + storageText(archive.read().hours));
      } catch (error) {
         logger.warn('Could not save Workshop face', error);
         ui.notify(t('lab_face_storage_error'));
      } finally {
         saving = false;
         if (epoch === sourceEpoch) setSave(Boolean(stream));
      }
   }

   /** Applies one overlay checkbox independently. After an error, 3D loads MediaPipe again. */
   function setOverlay(layer, enabled) {
      const button = overlayButtons.find(item => item.dataset.overlay === layer);
      const canvas = canvases[layer];
      canvas.hidden = !enabled;
      button.setAttribute('aria-pressed', String(enabled));
      if (!enabled) {
         paintLandmarks(canvas, null, video);
         return;
      }
      if (layer === '2d') {
         paintLandmarks(canvas, last2d, video);
         return;
      }
      void loadMesh();
   }

   /** Queues a completed local recording for copy and optional upload. */
   async function record() {
      if (!stream || recording) return;
      recording = true;
      recordButton.disabled = true;
      recordButton.dataset.recording = '';
      try {
         const clip = await recordClip(stream);
         events.dispatchEvent(new CustomEvent('clipRecorded', { detail: clip }));
         ui.notify(t('lab_clip_ready'));
      } catch (error) {
         logger.warn('Could not record Workshop clip', error);
         ui.notify(t('lab_clip_error'));
      } finally {
         recording = false;
         delete recordButton.dataset.recording;
         recordButton.disabled = !stream;
      }
   }

   /** Copies the live frame with the currently available recognition verdict. */
   async function copy() {
      if (!stream || video.readyState < 2) return;
      try {
         const { reading } = recognitionView(history, clock.now());
         const outcome = await copySnapshot(video, [canvases['3d'], canvases['2d']], recognitionCaption(reading));
         if (outcome !== 'cancelled') ui.notify(t('lab_snapshot_' + outcome));
      } catch (error) {
         logger.warn('Could not deliver Workshop snapshot', error);
         ui.notify(t('lab_snapshot_error'));
      }
   }

   /** Reconnects the camera and starts frame sampling once recognition is ready. */
   async function connect() {
      const epoch = ++sourceEpoch;
      placeholder.hidden = false;
      placeholder.textContent = t('placeholder_loading_webcam');
      const detection = detect ? Promise.resolve(detect) : createFaceDetector(globalThis.faceapi);
      const camera = openCamera(video).then(nextStream => {
         if (epoch !== sourceEpoch) {
            nextStream.getTracks().forEach(track => track.stop());
            return;
         }
         stream = nextStream;
         recordButton.disabled = false;
         copyButton.disabled = false;
      });
      const [cameraResult, detectorResult] = await Promise.allSettled([camera, detection]);
      if (epoch !== sourceEpoch) return;
      if (cameraResult.status === 'rejected') {
         logger.warn('Could not start Workshop camera', cameraResult.reason);
         placeholder.textContent = t('lab_camera_error');
         return;
      }
      if (detectorResult.status === 'rejected') {
         logger.warn('Could not load Workshop recognition', detectorResult.reason);
         placeholder.textContent = t('lab_model_error');
         return;
      }
      detect = detectorResult.value;
      detectApproximate = createApproximateDetector(globalThis.faceapi);
      placeholder.hidden = true;
      setSave(true);
      lastFrame = -1;
      clearTimeout(sampleTimer);
      clearInterval(renderTimer);
      renderTimer = setInterval(renderReading, RENDER_INTERVAL_MS);
      void sample();
      void loadMesh();
   }

   setupLocaleSelect(document.getElementById('localeSelect'), () => {
      applyI18n();
      refreshFaces();
   });
   events.addEventListener('uploadQueueChanged', event => {
      const badge = document.getElementById('gm-upload-badge');
      badge.hidden = !event.detail.count;
      badge.textContent = event.detail.count;
   });
   initUploadConsentFlow({ events, channel: 'makeup', showGhostyle: false, log: message => logger.info(message) });
   onFaceArchiveChange(refreshFaces);
   window.addEventListener('pagehide', () => {
      sourceEpoch++;
      clearTimeout(sampleTimer);
      clearInterval(renderTimer);
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      setSave(false);
      recordButton.disabled = true;
      copyButton.disabled = true;
      last2d = null;
      history = null;
   });
   window.addEventListener('pageshow', event => { if (event.persisted) void connect(); });
   refreshFaces();
   void connect();
}

initWorkshop();
