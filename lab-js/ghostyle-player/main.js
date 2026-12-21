/**
 * @module ghostyle-player/main
 * @description
 * Entry point of the Ghostyle Editor: shows a Ghostyle on the live camera,
 * with its JSON text beside the picture and a brush that adds shapes.
 */
import { initI18n, t } from '../i18n.js';
import { initUploadConsentFlow } from '../upload-consent.js';
import {
   GHOSTYLE_FORMAT, GHOSTYLE_MESH, parseGhostyle, randomGhostyleId, stringifyGhostyle, validateGhostyle,
} from '../ghostyle-format.mjs';
import { loadFaceMesh, openCamera, recordClip } from '../workshop/media.js';
import { copySnapshot } from '../workshop/snapshot.js';
import { createBrush } from './brush.js';
import { loadCatalog, loadSource } from './catalog.js';
import { createSourceHighlight, downloadGhostyle, formatJson } from './editor.js';
import { createPreview, loadLandmarks2d } from './preview.js';

const CATALOG = new URL('../../ghostyles.json', import.meta.url);
const CAPTURE_MS = 2000;
/** Number of problems that the Editor lists after a failed check. */
const SHOWN_ERRORS = 3;

/**
 * Starts the Editor with the list, the JSON text, the geometry preview and the brush.
 * @param {Console} [logger] Diagnostic logger.
 * @returns {void}
 */
export function initGhostylePlayer(logger = console) {
   initI18n();
   const byId = id => document.getElementById(id);
   const video = byId('video');
   const selector = byId('ghostyle-select');
   const editor = byId('ghostyle-source');
   const reload = byId('reload-source');
   const indent = byId('indent-source');
   const download = byId('download-source');
   const highlight = createSourceHighlight(editor, byId('source-highlight'));
   const status = byId('player-status');
   const editorStatus = byId('player-editor-status');
   const player = byId('player');
   const sourcePanel = byId('player-source-panel');
   const showCode = byId('toggle-source');
   const desktopEditor = matchMedia('(min-width: 851px) and (pointer: fine)');
   const brushToggle = byId('toggle-brush');
   const recordButton = byId('recordBtn');
   const copyButton = byId('copySnapshotBtn');
   const layers = {
      uv: byId('ghostyle-3d'),
      mesh: byId('landmarks-3d'),
      points: byId('landmarks-2d'),
      brush: byId('brush-layer'),
   };
   const brushActions = [byId('brush-undo'), byId('brush-clear'), byId('brush-bake')];
   const events = new EventTarget();
   const entries = new Map();
   let active = null;
   let detection = null;
   let meshPoints = null;
   let faceMesh = null;
   let detect2d = null;
   let stream = null;
   let recordingCanvas = null;
   let lastFrame = -1;
   let renderedBrush = -1;
   let brushPreview = null;
   let generation = 0;
   let sampleTimer;
   let animation;
   let noticeTimer;
   let selection = 0;

   const preview = createPreview(layers);
   void preview.renderer.ensureLoaded();
   const brush = createBrush(layers.brush, {
      settings: () => ({
         color: byId('brush-color').value,
         size: Number(byId('brush-size').value),
         opacity: Number(byId('brush-opacity').value),
      }),
      getAtlas: () => preview.renderer.atlas(),
      unavailable: () => notice(t('no_face_in_frame_status')),
      changed: count => { for (const action of brushActions) action.disabled = !count; },
   });

   /** Read-only state for diagnostics, browser tests and scripts-dev/lab-capture.cjs. */
   window.gstmxxTool = {
      getActiveEffect: () => active?.id ?? null,
      getLastResult: () => detection,
      get lastLandmarks3d() { return meshPoints; },
      getState: () => ({
         ghostyle: active?.id ?? null,
         brushStrokes: brush.shapes().length,
         hasMesh: Boolean(meshPoints),
      }),
   };

   /** Shows camera and clip feedback above the live picture. */
   function notice(message, persistent = false) {
      status.textContent = message;
      clearTimeout(noticeTimer);
      if (!persistent) noticeTimer = setTimeout(() => { status.textContent = ''; }, 3200);
   }

   /** Reports editor status and keeps errors visible even when the editor is closed. */
   function report(message, error = false) {
      editorStatus.textContent = message;
      editorStatus.toggleAttribute('data-error', error);
      if (error && sourcePanel.hidden) notice(message);
   }

   /** Opens or closes the scrolling source pane while keeping camera geometry aligned. */
   function setEditorVisible(open) {
      sourcePanel.hidden = !open;
      player.toggleAttribute('data-source-open', open);
      showCode.setAttribute('aria-expanded', String(open));
      const label = open ? 'player_hide_code' : 'player_show_code';
      showCode.dataset.i18n = label;
      showCode.textContent = t(label);
      if (open) highlight.update();
   }

   /** Makes a Ghostyle the one on the camera. */
   function activate(entry, ghostyle) {
      active = ghostyle ? { id: entry.id, ghostyle } : null;
      player.dataset.activeGhostyle = active?.id ?? '';
      renderEffects();
   }

   /** Writes the first problems of a failed check. */
   function describeError(error) {
      const more = (error.errors ?? []).slice(1, SHOWN_ERRORS);
      return [error.message, ...more].join('\n');
   }

   /** Loads the named entry with its original text or its draft in memory. */
   async function selectGhostyle(id) {
      const token = ++selection;
      const entry = entries.get(id);
      editor.disabled = true;
      editor.value = '';
      highlight.update();
      reload.disabled = true;
      indent.disabled = true;
      download.disabled = true;
      if (!entry) {
         activate(null, null);
         report('');
         return;
      }
      try {
         if (entry.text == null) entry.appliedText = entry.text = await loadSource(entry.url);
         if (token !== selection) return;
         editor.value = entry.text;
         editor.scrollTop = 0;
         editor.scrollLeft = 0;
         highlight.update();
         editor.disabled = false;
         indent.disabled = false;
         download.disabled = false;
         if (!entry.ghostyle && !entry.error) {
            try {
               entry.ghostyle = parseGhostyle(entry.appliedText);
            } catch (error) {
               entry.error = describeError(error);
            }
         }
         activate(entry, entry.ghostyle ?? null);
         const message = entry.error ?? (entry.text !== entry.appliedText ? t('player_pending') : '');
         report(message, Boolean(entry.error));
      } catch (error) {
         if (token === selection) report(error.message, true);
      } finally {
         if (token === selection) reload.disabled = editor.disabled;
      }
   }

   /** Checks and applies the current draft. An invalid draft leaves the previous Ghostyle on the camera. */
   function applySource() {
      const entry = entries.get(selector.value);
      if (!entry) return;
      const text = editor.value;
      try {
         const ghostyle = parseGhostyle(text);
         entry.ghostyle = ghostyle;
         entry.appliedText = text;
         entry.error = null;
         activate(entry, ghostyle);
         report(t('player_applied'));
      } catch (error) {
         entry.error = describeError(error);
         report(entry.error, true);
      }
   }

   /** The Ghostyle on the camera with the brush strokes added. */
   function previewGhostyle() {
      const strokes = brush.shapes();
      if (!strokes.length) return active?.ghostyle ?? null;
      if (!brushPreview || brushPreview.base !== active?.ghostyle || brushPreview.version !== brush.version) {
         brushPreview = {
            base: active?.ghostyle,
            version: brush.version,
            ghostyle: { shapes: [...(active?.ghostyle?.shapes ?? []), ...strokes] },
         };
      }
      return brushPreview.ghostyle;
   }

   /** Redraws the Ghostyle layer. A failure clears the layer and keeps the brush and geometry. */
   function renderEffects() {
      if (!video.videoWidth) return;
      renderedBrush = brush.version;
      try {
         preview.render(video, active?.faulted ? null : previewGhostyle(), meshPoints);
      } catch (error) {
         logger.warn('Ghostyle draw failed', error);
         if (active) active.faulted = true;
         report(error.message, true);
         preview.render(video, null, null);
      }
   }

   /** Samples 2D and 3D layout data once per new camera frame. */
   async function sample() {
      const run = generation;
      if (video.readyState >= 2 && video.currentTime !== lastFrame && !document.hidden) {
         lastFrame = video.currentTime;
         try {
            meshPoints = faceMesh?.detector.detectForVideo(video, performance.now()).faceLandmarks[0] ?? null;
         } catch (error) {
            logger.warn('Ghostyle Editor mesh tracking failed', error);
            meshPoints = null;
            faceMesh?.detector.close?.();
            faceMesh = null;
            notice(t('lab_mesh_error'));
         }
         try {
            const result = detect2d ? await detect2d(video) : null;
            if (run !== generation) return;
            detection = result;
         } catch (error) {
            logger.warn('Ghostyle Editor landmark tracking failed', error);
            detection = null;
         }
         preview.annotate(video, detection, meshPoints);
         renderEffects();
      }
      if (run === generation) sampleTimer = setTimeout(sample, 90);
   }

   /** Shows a brush stroke as it grows and supplies composed frames while recording. */
   function animate() {
      brush.update(meshPoints);
      if (brush.version !== renderedBrush) renderEffects();
      if (recordingCanvas && video.readyState >= 2) preview.capture(video, recordingCanvas);
      animation = requestAnimationFrame(animate);
   }

   /** Queues a two-second recording of the composited camera for copy and review. */
   async function record() {
      if (!stream || recordingCanvas || video.readyState < 2) return;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      let capture;
      recordButton.disabled = true;
      recordButton.dataset.recording = '';
      const ghostyleId = active?.id ?? null;
      try {
         preview.capture(video, canvas);
         capture = canvas.captureStream(24);
         recordingCanvas = canvas;
         const clip = { ...await recordClip(capture, { durationMs: CAPTURE_MS }), ghostyleId };
         events.dispatchEvent(new CustomEvent('clipRecorded', { detail: clip }));
         notice(t('lab_clip_ready'));
      } catch (error) {
         logger.warn('Ghostyle Editor recording failed', error);
         notice(t('lab_clip_error'));
      } finally {
         capture?.getTracks().forEach(track => track.stop());
         recordingCanvas = null;
         recordButton.disabled = !stream;
         delete recordButton.dataset.recording;
      }
   }

   /** Copies the current camera preview with the selected Ghostyle name, if rendered. */
   async function copy() {
      if (!stream || video.readyState < 2) return;
      try {
         const name = active && !active.faulted ? active.ghostyle.id : null;
         const detail = name ? t('player_snapshot_ghostyle', { name }) : '';
         const outcome = await copySnapshot(video, Object.values(layers), detail);
         if (outcome !== 'cancelled') notice(t('lab_snapshot_' + outcome));
      } catch (error) {
         logger.warn('Could not deliver Ghostyle Editor snapshot', error);
         notice(t('lab_snapshot_error'));
      }
   }

   /**
    * Writes the brush strokes in a new Ghostyle: the shapes of the Ghostyle on
    * the camera, then the strokes. The new Ghostyle has its own id.
    */
   function bake() {
      const strokes = brush.shapes();
      if (!strokes.length) return;
      if (!desktopEditor.matches) {
         notice(t('player_desktop_code'));
         return;
      }
      const base = active?.ghostyle ?? null;
      const ghostyle = {
         format: GHOSTYLE_FORMAT,
         id: randomGhostyleId('brush'),
         mesh: GHOSTYLE_MESH,
         description: base ? `Brush drawing over ${base.id}, from the Ghostyle Editor.` : 'Brush drawing from the Ghostyle Editor.',
         created: new Date().toISOString().slice(0, 10),
         generator: { tool: 'ghostyle-editor', ...(base && { base: base.id }) },
         shapes: [...(base?.shapes ?? []), ...strokes],
      };
      const check = validateGhostyle(ghostyle);
      if (!check.ok) {
         report(check.errors.slice(0, SHOWN_ERRORS).join('\n'), true);
         return;
      }
      const text = stringifyGhostyle(ghostyle);
      entries.set(ghostyle.id, { id: ghostyle.id, text, appliedText: text, ghostyle });
      selector.add(new Option(ghostyle.id, ghostyle.id));
      selector.value = ghostyle.id;
      brush.clear();
      setEditorVisible(true);
      void selectGhostyle(ghostyle.id);
   }

   /** Loads the named Ghostyles before opening the default preview. */
   async function startCatalog() {
      try {
         const catalog = await loadCatalog(CATALOG);
         for (const entry of catalog) {
            entries.set(entry.id, entry);
            selector.add(new Option(entry.id, entry.id));
         }
         selector.disabled = false;
         selector.value = catalog[0]?.id ?? '';
         await selectGhostyle(selector.value);
      } catch (error) {
         logger.warn('Could not load the Ghostyle catalog', error);
         report(error.message, true);
      }
   }

   /** Opens the webcam and starts the two independent landmark pipelines. */
   async function connect() {
      const run = ++generation;
      if (!detect2d) {
         loadLandmarks2d(globalThis.faceapi).then(detector => {
            if (run === generation) detect2d = detector;
         }).catch(error => {
            logger.warn('Ghostyle Editor 2D tracking unavailable', error);
            if (run === generation) notice(t('player_tracking_error'));
         });
      }
      if (!faceMesh) {
         loadFaceMesh(logger).then(mesh => {
            if (run === generation) faceMesh = mesh;
            else mesh.detector.close?.();
         }).catch(error => {
            logger.warn('Ghostyle Editor 3D tracking unavailable', error);
            if (run === generation) notice(t('lab_mesh_error'));
         });
      }
      try {
         const nextStream = await openCamera(video);
         if (run !== generation) {
            nextStream.getTracks().forEach(track => track.stop());
            return;
         }
         stream = nextStream;
         recordButton.disabled = false;
         copyButton.disabled = false;
         if (status.textContent === t('placeholder_loading_webcam')) notice('');
         lastFrame = -1;
         void sample();
         animate();
      } catch (error) {
         logger.warn('Could not open the Ghostyle Editor camera', error);
         if (run === generation) notice(t('lab_camera_error'), true);
      }
   }

   showCode.addEventListener('click', () => {
      if (desktopEditor.matches) setEditorVisible(sourcePanel.hidden);
      else notice(t('player_desktop_code'));
   });
   desktopEditor.addEventListener('change', event => {
      if (!event.matches) setEditorVisible(false);
   });
   setEditorVisible(desktopEditor.matches);
   selector.addEventListener('change', () => void selectGhostyle(selector.value));
   editor.addEventListener('input', () => {
      const entry = entries.get(selector.value);
      if (!entry) return;
      entry.text = editor.value;
      entry.error = null;
      report(t('player_pending'));
   });
   reload.addEventListener('click', applySource);
   indent.addEventListener('click', () => {
      const source = editor.value;
      const formatted = formatJson(source);
      if (formatted === source) return;
      editor.setRangeText(formatted, 0, source.length, 'preserve');
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      editor.focus({ preventScroll: true });
   });
   download.addEventListener('click', () => {
      let id = selector.value;
      try {
         id = JSON.parse(editor.value).id || id;
      } catch {
         // A draft that is not JSON keeps the name of its entry.
      }
      downloadGhostyle(editor.value, String(id));
   });
   brushToggle.addEventListener('click', () => {
      const enabled = brushToggle.getAttribute('aria-pressed') !== 'true';
      brushToggle.setAttribute('aria-pressed', String(enabled));
      layers.brush.toggleAttribute('data-painting', enabled);
      if (!enabled) brush.finish();
   });
   byId('brush-undo').addEventListener('click', brush.undo);
   byId('brush-clear').addEventListener('click', brush.clear);
   byId('brush-bake').addEventListener('click', bake);
   for (const button of document.querySelectorAll('[data-overlay]')) {
      const layer = button.dataset.overlay === '2d' ? layers.points : layers.mesh;
      button.addEventListener('click', () => {
         layer.hidden = !layer.hidden;
         button.setAttribute('aria-pressed', String(!layer.hidden));
         if (video.videoWidth) preview.annotate(video, detection, meshPoints);
      });
   }
   recordButton.addEventListener('click', record);
   copyButton.addEventListener('click', copy);
   const upload = byId('gm-screen-upload');
   byId('gm-nav-upload').addEventListener('click', () => upload.showModal());
   upload.querySelector('[data-close-panel]').addEventListener('click', () => upload.close());
   events.addEventListener('uploadQueueChanged', event => {
      const badge = byId('gm-upload-badge');
      badge.hidden = !event.detail.count;
      badge.textContent = event.detail.count;
   });
   initUploadConsentFlow({ events, channel: 'ghostyles', log: message => logger.info(message) });
   window.addEventListener('pagehide', () => {
      generation++;
      clearTimeout(sampleTimer);
      cancelAnimationFrame(animation);
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      recordButton.disabled = true;
      copyButton.disabled = true;
      detection = null;
      meshPoints = null;
   });
   window.addEventListener('pageshow', event => { if (event.persisted) void connect(); });
   void startCatalog();
   void connect();
}

initGhostylePlayer();
