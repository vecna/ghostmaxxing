/**
 * @module ghostyle-player/main
 * @description
 * Entry point of the Ghostyle Editor: a person makes a Ghostyle on the live
 * camera and sends it for a review. There are three ways to change a Ghostyle:
 * the brush with its eraser, the colour buttons and the JSON text. The first
 * change of a Ghostyle that the Editor did not make gives a new Ghostyle
 * (`draft.js`). The reading and the makeup guide are in `assist.js`. For fine
 * work the picture can be enlarged (`view.js`) and held, and the 3D points
 * give their numbers (`pointer.js`).
 */
import { initI18n, t } from '../i18n.js';
import { initUploadConsentFlow } from '../upload-consent.js';
import { createGhostyleApi } from '../ghostmaxxing/api.js';
import { publishGhostyle } from '../ghostmaxxing/publish.js';
import { drawFaceCheck } from '../face-check-canvas.mjs';
import { hasPaint, parseGhostyle, stringifyGhostyle, validateGhostyle } from '../ghostyle-format.mjs';
import { readableGhostyleId } from '../ghostyle-id.mjs';
import { loadFaceMesh, openCamera, partSize, recordClip } from '../workshop/media.js';
import { copySnapshot } from '../workshop/snapshot.js';
import { createAssist } from './assist.js';
import { createBrush } from './brush.js';
import { loadCatalog, loadSource } from './catalog.js';
import { changedColours, listColours, replaceColours } from './colours.js';
import { forkGhostyle, isDraft, isSameGhostyle, updateGhostyle } from './draft.js';
import { createSourceHighlight, downloadGhostyle, formatJson } from './editor.js';
import { createPointer } from './pointer.js';
import { createPreview, loadLandmarks2d } from './preview.js';
import { createSubmitDialog } from './submit.js';
import { MAX_ZOOM, createView } from './view.js';

const CATALOG = new URL('../../ghostyles.json', import.meta.url);
const CAPTURE_MS = 2000;
/** Number of problems that the Editor lists after a failed check. */
const SHOWN_ERRORS = 3;

/**
 * Starts the Editor.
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
   const picture = byId('player-picture');
   const holdButton = byId('hold-picture');
   const toolButtons = { brush: byId('toggle-brush'), erase: byId('toggle-erase') };
   const colourBox = byId('ghostyle-colours');
   const colourList = byId('ghostyle-colour-list');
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
   const api = createGhostyleApi();
   /** Reads a custom property of the page. */
   const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
   /** Reads the CSS colours of a Ghostyle. */
   const paint = document.createElement('canvas').getContext('2d');
   /** Ghostyles by id. `own` marks one that is not in the list of the site, `sent` one that waits for a review. */
   const entries = new Map();
   /** The choice without a Ghostyle: a person can draw on it too. */
   const blank = {};
   /** The entry that the brush strokes belong to. The other entries keep theirs in `strokes`. */
   let drawn = blank;
   let active = null;
   /** What a drag on the picture does: `brush`, `erase`, or null to move the picture. */
   let tool = null;
   let held = false;
   let detection = null;
   let meshPoints = null;
   let faceMesh = null;
   let detect2d = null;
   let stream = null;
   let recordingCanvas = null;
   let lastFrame = -1;
   let renderedBrush = -1;
   let brushPreview = null;
   /** Colours that the person selects now, before the colour picker closes. */
   let colourPreview = null;
   let generation = 0;
   let sampleTimer;
   let animation;
   let noticeTimer;
   let selection = 0;

   const preview = createPreview(layers);
   void preview.renderer.ensureLoaded();
   const brush = createBrush(layers.brush, {
      settings: () => {
         const size = toolSize();
         if (tool === 'brush') return { size, color: byId('brush-color').value, opacity: Number(byId('brush-opacity').value) };
         if (allShapes().some(hasPaint)) return { size, erase: true };
         notice(t('player_erase_nothing'));
         return null;
      },
      getAtlas: () => preview.renderer.atlas(),
      unavailable: () => notice(t('no_face_in_frame_status')),
      changed: count => {
         for (const action of brushActions) action.disabled = !count;
         showBrushTools();
         showColours();
         assist.changed();
      },
   });
   const assist = createAssist({ root: player, video, layer: layers.uv, notice, live: showLive, logger });
   const view = createView(picture, {
      drawing: () => Boolean(tool),
      interrupt: brush.cancel,
      changed: ({ scale }) => {
         byId('zoom-reset').textContent = Math.round(scale * 100) + '%';
         byId('zoom-reset').disabled = byId('zoom-out').disabled = scale === 1;
         byId('zoom-in').disabled = scale === MAX_ZOOM;
      },
   });
   const pointer = createPointer({
      picture,
      layer: layers.brush,
      ring: byId('tool-ring'),
      point: byId('mesh-point'),
      getAtlas: () => preview.renderer.atlas(),
      look: () => ({ size: tool && toolSize(), mesh: tool || layers.mesh.hidden ? null : meshPoints }),
      picked: copyPoint,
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
         tool,
         held,
         zoom: view.scale,
         meshPoint: pointer.vertex,
         ...assist.state(),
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

   /** The entry that the list of Ghostyles shows. */
   const current = () => entries.get(selector.value);

   /** Makes a Ghostyle the one on the camera. */
   function activate(entry, ghostyle) {
      active = ghostyle ? { id: entry.id, ghostyle } : null;
      player.dataset.activeGhostyle = active?.id ?? '';
      renderEffects();
      showColours();
      assist.changed();
   }

   /** Writes the first problems of a failed check. */
   function describeError(error) {
      const more = (error.errors ?? []).slice(1, SHOWN_ERRORS);
      return [error.message, ...more].join('\n');
   }

   /** Writes a text in the JSON editor. Without a text the editor is empty and disabled. */
   function showSource(text) {
      editor.value = text ?? '';
      highlight.update();
      for (const control of [editor, indent, download, reload]) control.disabled = text == null;
   }

   /** Tells if the JSON text has changes that are not on the camera. */
   const hasPendingText = () => editor.value !== (current()?.appliedText ?? '');

   /** Shows an entry with its text, or with its draft in memory. */
   function showEntry(entry) {
      showSource(entry?.text);
      if (!entry) {
         activate(null, null);
         report('');
         return;
      }
      if (!entry.ghostyle && !entry.error) {
         try {
            entry.ghostyle = parseGhostyle(entry.appliedText);
         } catch (error) {
            entry.error = describeError(error);
         }
      }
      activate(entry, entry.ghostyle ?? null);
      report(entry.error ?? (hasPendingText() ? t('player_pending') : ''), Boolean(entry.error));
   }

   /** Shows the brush strokes of an entry. Those of the entry before wait until the person selects it again. */
   function showStrokes(entry) {
      if (entry === drawn) return;
      drawn.strokes = brush.replace(entry.strokes ?? []);
      drawn = entry;
   }

   /** Selects an entry. A Ghostyle of the list loads the first time. */
   async function selectGhostyle(id) {
      const token = ++selection;
      const entry = entries.get(id);
      showStrokes(entry ?? blank);
      if (entry && entry.text == null) {
         showSource(null);
         try {
            // A file from another tool can have very long lines.
            entry.appliedText = entry.text = formatJson(await loadSource(entry.url));
         } catch (error) {
            if (token === selection) report(error.message, true);
            return;
         }
         if (token !== selection) return;
      }
      showEntry(entry);
      editor.scrollTop = 0;
   }

   /** Puts a Ghostyle that the Editor made or changed in the list, and shows it. */
   function keep(ghostyle) {
      const { id } = ghostyle;
      const { scrollTop } = editor;
      if (!entries.has(id)) {
         entries.set(id, { id, own: true });
         selector.add(new Option(id, id));
      }
      const text = stringifyGhostyle(ghostyle);
      Object.assign(entries.get(id), { ghostyle, text, appliedText: text, error: null });
      // A new Ghostyle continues the work: it takes the strokes that are not in the JSON text.
      if (drawn !== entries.get(id)) drawn.strokes = [];
      drawn = entries.get(id);
      selection += 1;
      selector.value = id;
      showEntry(entries.get(id));
      editor.scrollTop = scrollTop;
   }

   /** Gives an entry another id: in the list, in its file and in the Ghostyles made from it. */
   function rename(entry, id) {
      const old = entry.id;
      entries.delete(old);
      entries.set(id, entry);
      const option = [...selector.options].find(item => item.value === old);
      option.value = option.textContent = id;
      for (const item of entries.values()) {
         const { ghostyle } = item;
         if (item === entry) item.ghostyle = { ...ghostyle, id };
         else if (item.own && ghostyle.generator.parent === old) item.ghostyle = { ...ghostyle, generator: { ...ghostyle.generator, parent: id } };
         else continue;
         item.text = item.appliedText = stringifyGhostyle(item.ghostyle);
      }
      entry.id = id;
      if (current() === entry) showEntry(entry);
      return entry.ghostyle;
   }

   /** The Ghostyle that a change of the shapes gives: the same one if it is a draft, else a new one. */
   function withShapes(shapes, method) {
      const base = active?.ghostyle ?? null;
      if (isDraft(current())) return updateGhostyle(base, shapes, method);
      return forkGhostyle(base, { shapes }, { id: newId(method), method });
   }

   function newId(method) {
      return readableGhostyleId(method === 'brush' ? 'brush' : 'editor', id => entries.has(id));
   }

   /** Reports the problems of a Ghostyle that a change made. */
   function isValid(ghostyle) {
      const check = validateGhostyle(ghostyle);
      if (!check.ok) report(check.errors.slice(0, SHOWN_ERRORS).join('\n'), true);
      return check.ok;
   }

   /**
    * Checks and applies the JSON text. An invalid text leaves the previous Ghostyle on the camera.
    * @returns {boolean} Whether the text is on the camera.
    */
   function applySource() {
      const entry = current();
      if (!entry) return true;
      const before = entry.ghostyle ?? null;
      let ghostyle;
      let colours;
      try {
         ghostyle = parseGhostyle(editor.value);
         colours = before ? changedColours(before, ghostyle, paint) : new Map();
         if (ghostyle.id !== entry.id && entries.has(ghostyle.id)) throw new Error(t('player_id_in_use', { name: ghostyle.id }));
      } catch (error) {
         entry.error = describeError(error);
         report(entry.error, true);
         return false;
      }
      const shapes = replaceColours(ghostyle.shapes, colours, paint);
      const renamed = ghostyle.id !== entry.id;
      const method = colours.size ? 'colours' : 'json';
      const sameShapes = isSameGhostyle(shapes, before?.shapes);
      if (isDraft(entry) || (entry.own && !entry.sent && sameShapes)) {
         // A new id or a new author is not a change of the pattern.
         if (renamed) rename(entry, ghostyle.id);
         keep(sameShapes ? ghostyle : updateGhostyle(ghostyle, shapes, method));
      } else if (!renamed && sameShapes) {
         report(t(isSameGhostyle(before, ghostyle) ? 'player_applied' : 'player_same_shapes'));
         return true;
      } else {
         // The text can be a file from another tool: it keeps its own origin.
         const imported = renamed && !colours.size && !isSameGhostyle(ghostyle.generator, before?.generator);
         // The changes are in the new Ghostyle. The one of the list has its first text again.
         entry.text = entry.appliedText;
         entry.error = null;
         keep(imported ? ghostyle : forkGhostyle(before, { ...ghostyle, shapes }, { id: renamed ? ghostyle.id : newId(method), method }));
      }
      report(entry === current() ? t('player_applied') : t('player_new', { name: active.id }));
      return true;
   }

   // --- Colours ------------------------------------------------------------

   /** Shows one button for each colour of the shapes and of the brush strokes. */
   function showColours() {
      const colours = listColours(allShapes(), paint);
      const focused = [...colourList.children].indexOf(document.activeElement);
      colourBox.hidden = !colours.length;
      colourList.replaceChildren(...colours.map((colour, i) => {
         const input = document.createElement('input');
         input.type = 'color';
         input.value = colour;
         input.setAttribute('aria-label', t('player_colour_label', { n: i + 1, colour }));
         input.title = colour;
         // The camera shows each colour while the picker is open. The text changes when it closes.
         input.addEventListener('input', () => {
            colourPreview = new Map([[colour, input.value]]);
            renderEffects();
         });
         input.addEventListener('change', () => changeColour(colour, input.value));
         return input;
      }));
      colourList.children[focused]?.focus();
   }

   /** Changes a colour in the shapes and in the brush strokes. */
   function changeColour(from, to) {
      colourPreview = null;
      const changes = new Map([[from, to]]);
      // The text can have changes that are not on the camera.
      if (from === to || (hasPendingText() && !applySource())) {
         renderEffects();
         showColours();
         return;
      }
      if (listColours(brush.shapes(), paint).includes(from)) brush.edit(strokes => replaceColours(strokes, changes, paint));
      const shapes = active?.ghostyle?.shapes ?? [];
      if (!listColours(shapes, paint).includes(from)) return;
      const fresh = !isDraft(current());
      keep(withShapes(replaceColours(shapes, changes, paint), 'colours'));
      report(fresh ? t('player_new', { name: active.id }) : t('player_applied'));
   }

   /** The shapes on the camera: those of the Ghostyle, then the brush strokes. */
   const allShapes = () => [...(active?.ghostyle?.shapes ?? []), ...brush.shapes()];

   /** The Ghostyle on the camera, with the brush strokes and the colour that the person selects now. */
   function previewGhostyle() {
      const strokes = brush.shapes();
      const base = active?.ghostyle;
      if (!strokes.length && !colourPreview) return base ?? null;
      if (!brushPreview || brushPreview.base !== base || brushPreview.version !== brush.version || brushPreview.colours !== colourPreview) {
         const shapes = allShapes();
         brushPreview = {
            base,
            version: brush.version,
            colours: colourPreview,
            ghostyle: { shapes: colourPreview ? replaceColours(shapes, colourPreview, paint) : shapes },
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

   /** Samples 2D and 3D layout data once per new camera frame. A held picture has no new frame, only new paint. */
   async function sample() {
      const run = generation;
      const ready = video.readyState >= 2 && !document.hidden;
      if (ready && video.currentTime !== lastFrame) {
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
         await assist.frame(meshPoints, Boolean(meshPoints || detection));
      } else if (ready && held) {
         await assist.frame(meshPoints, Boolean(meshPoints || detection));
      }
      if (run === generation) sampleTimer = setTimeout(sample, 90);
   }

   /** Shows a brush stroke as it grows and supplies composed frames while recording. */
   function animate() {
      brush.update(meshPoints);
      if (brush.version !== renderedBrush) renderEffects();
      pointer.update();
      if (recordingCanvas && video.readyState >= 2) drawClip(recordingCanvas);
      animation = requestAnimationFrame(animate);
   }

   /** Stops the camera picture for fine work, or lets it follow the face again. */
   function setHold(next) {
      // The clean reading needs the moving face.
      if (held === next || (next && ['loading', 'baseline'].includes(player.dataset.reading))) return;
      held = next;
      holdButton.setAttribute('aria-pressed', String(held));
      if (held) {
         video.pause();
         notice(t('projector_holding'));
      } else {
         video.play().catch(error => logger.warn('Could not start the camera picture again', error));
      }
   }

   /** Shows the whole picture of the moving face. */
   function showLive() {
      setHold(false);
      view.reset();
   }

   /** Copies the number of a mesh point, for the JSON text. */
   async function copyPoint(vertex) {
      try {
         await navigator.clipboard.writeText(String(vertex));
         notice(t('player_point_copied', { n: vertex }));
      } catch (error) {
         logger.warn('Could not copy the number of a mesh point', error);
         notice(t('player_point_not_copied', { n: vertex }));
      }
   }

   /** The part of the camera picture that the person sees. Without one, a message tells how to see it. */
   function seenPart() {
      const part = view.part(video);
      if (!part) notice(t('player_out_of_frame'));
      return part;
   }

   /**
    * Draws one picture of the video: what the frame shows now, so nothing that
    * the zoom hides, and the result of the reading. In makeup mode the reading
    * is the real face, so the Ghostyle is not in the video.
    */
   function drawClip(canvas) {
      const state = assist.state();
      preview.capture(video, canvas, view.part(video), state.makeup);
      if (state.reading === 'on') drawFaceCheck(canvas.getContext('2d'), state, byId('gx-reading-state').textContent, token);
   }

   /** Queues a two-second recording of the composited camera for copy and review. */
   async function record() {
      if (!stream || recordingCanvas || video.readyState < 2) return;
      const part = seenPart();
      if (!part) return;
      setHold(false);
      const canvas = Object.assign(document.createElement('canvas'), partSize(part, video));
      let capture;
      recordButton.disabled = true;
      recordButton.dataset.recording = '';
      const ghostyleId = active?.id ?? null;
      try {
         drawClip(canvas);
         capture = canvas.captureStream(24);
         recordingCanvas = canvas;
         const clip = { ...await recordClip(capture, { durationMs: CAPTURE_MS }), ghostyleId };
         events.dispatchEvent(new CustomEvent('clipRecorded', { detail: clip }));
         notice(t(assist.state().reading === 'on' ? 'lab_clip_ready' : 'player_clip_no_reading'));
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
      const part = seenPart();
      if (!part) return;
      try {
         const name = active && !active.faulted ? active.ghostyle.id : null;
         const detail = name ? t('player_snapshot_ghostyle', { name }) : '';
         const outcome = await copySnapshot(video, Object.values(layers), detail, preview.opacities(), part);
         if (outcome !== 'cancelled') notice(t('lab_snapshot_' + outcome));
      } catch (error) {
         logger.warn('Could not deliver Ghostyle Editor snapshot', error);
         notice(t('lab_snapshot_error'));
      }
   }

   /** Width of the brush and of the eraser, in camera pixels. */
   const toolSize = () => Number(byId('brush-size').value);

   /** Selects the brush, the eraser or, with null, no tool. */
   function setTool(next) {
      brush.finish();
      tool = next;
      for (const [name, button] of Object.entries(toolButtons)) button.setAttribute('aria-pressed', String(name === tool));
      layers.brush.toggleAttribute('data-painting', Boolean(tool));
      showBrushTools();
   }

   /** The brush tools: the settings of the tool that is on, and the actions while there are strokes. */
   function showBrushTools() {
      byId('brush-settings').hidden = !tool;
      for (const setting of [byId('brush-color'), byId('brush-opacity')]) setting.parentElement.hidden = tool === 'erase';
      byId('brush-actions').hidden = !tool && !brush.shapes().length;
   }

   /** The Ghostyle on the camera with the brush strokes in it, or null when it has no paint or is not valid. */
   function withStrokes() {
      const shapes = allShapes();
      if (!shapes.some(hasPaint)) {
         notice(t('player_upload_nothing'));
         return null;
      }
      const ghostyle = withShapes(shapes, 'brush');
      return isValid(ghostyle) ? ghostyle : null;
   }

   /** Writes the brush strokes in the JSON text, and shows it. */
   function bake() {
      if (!brush.shapes().length) return;
      if (!desktopEditor.matches) {
         notice(t('player_desktop_code'));
         return;
      }
      if (hasPendingText() && !applySource()) return;
      const ghostyle = withStrokes();
      if (!ghostyle) return;
      brush.clear();
      setEditorVisible(true);
      keep(ghostyle);
   }

   // --- Upload -------------------------------------------------------------

   /** The Ghostyle that the dialog shows. New brush strokes are in the list only after the person sends them. */
   let toSend = null;
   const submitDialog = createSubmitDialog(byId('ghostyle-upload'), {
      getAtlas: () => preview.renderer.atlas(),
      logger,
      send: async () => {
         if (entries.get(toSend.id)?.ghostyle !== toSend) {
            brush.clear();
            keep(toSend);
         }
         const entry = entries.get(toSend.id);
         try {
            const sent = await publishGhostyle(entry.ghostyle, {
               submit: api.submit,
               rename: id => rename(entry, id),
               taken: id => entries.has(id),
            });
            entry.sent = true;
            return sent;
         } finally {
            // The id is a different one if the backend refused the first.
            toSend = entry.ghostyle;
         }
      },
   });

   /** Opens the dialog for the Ghostyle on the camera. It must be a new one. */
   function openUpload() {
      if (hasPendingText() && !applySource()) {
         notice(t('player_upload_invalid'));
         return;
      }
      const entry = current();
      if (brush.shapes().length) {
         toSend = withStrokes();
         if (!toSend) return;
      } else if (entry?.own && !entry.sent) {
         toSend = entry.ghostyle;
      } else {
         notice(t(entry?.sent ? 'player_upload_again' : 'player_upload_nothing'));
         return;
      }
      submitDialog.open(toSend);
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
            if (run === generation) {
               faceMesh = mesh;
               assist.setTopology(mesh.topology);
            } else {
               mesh.detector.close?.();
            }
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
         holdButton.disabled = false;
         assist.setCamera(true);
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
   for (const [name, button] of Object.entries(toolButtons)) {
      button.addEventListener('click', () => setTool(tool === name ? null : name));
   }
   // The JSON text keeps the focus and its cursor: the person can paste the number of a point at once.
   picture.addEventListener('mousedown', event => {
      if (!tool && !layers.mesh.hidden) event.preventDefault();
   });
   byId('zoom-out').addEventListener('click', () => view.zoomBy(-1));
   byId('zoom-in').addEventListener('click', () => view.zoomBy(1));
   byId('zoom-reset').addEventListener('click', view.reset);
   holdButton.addEventListener('click', () => setHold(!held));
   /**
    * Space holds the picture, as in Ghostyle Projector. It does not press the
    * button that has the focus: Enter does.
    */
   function onSpace(event) {
      if (event.code !== 'Space' || holdButton.disabled) return;
      if (event.target.closest('textarea, select') || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      if (event.type === 'keydown' && !event.repeat) setHold(!held);
   }
   for (const type of ['keydown', 'keyup']) document.addEventListener(type, onSpace);
   byId('brush-undo').addEventListener('click', brush.undo);
   byId('brush-clear').addEventListener('click', brush.clear);
   byId('brush-bake').addEventListener('click', bake);
   for (const button of document.querySelectorAll('[data-overlay]')) {
      const layer = button.dataset.overlay === '2d' ? layers.points : layers.mesh;
      button.addEventListener('click', () => {
         layer.hidden = !layer.hidden;
         button.setAttribute('aria-pressed', String(!layer.hidden));
         picture.toggleAttribute('data-points', !layers.mesh.hidden);
         if (video.videoWidth) preview.annotate(video, detection, meshPoints);
         if (layer === layers.mesh && !layer.hidden && !tool) notice(t('player_point_hint'));
      });
   }
   recordButton.addEventListener('click', record);
   copyButton.addEventListener('click', copy);
   byId('upload-ghostyle').addEventListener('click', openUpload);
   const videoDialog = byId('gm-screen-upload');
   const uploadVideo = byId('gm-nav-upload');
   const discardVideo = byId('discard-video');
   const receipts = byId('open-receipts');
   for (const button of [uploadVideo, receipts]) button.addEventListener('click', () => videoDialog.showModal());
   videoDialog.querySelector('[data-close-panel]').addEventListener('click', () => videoDialog.close());
   // A recorded clip replaces the Record button: the person sends the clip or discards it.
   events.addEventListener('uploadQueueChanged', ({ detail }) => {
      const hasClip = detail.count > 0;
      recordButton.hidden = hasClip;
      uploadVideo.hidden = discardVideo.hidden = !hasClip;
      receipts.hidden = !detail.receipts;
   });
   const clips = initUploadConsentFlow({ events, channel: 'ghostyles', log: message => logger.info(message) });
   discardVideo.addEventListener('click', clips.discard);
   window.addEventListener('pagehide', () => {
      generation++;
      clearTimeout(sampleTimer);
      cancelAnimationFrame(animation);
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      recordButton.disabled = true;
      copyButton.disabled = true;
      setHold(false);
      holdButton.disabled = true;
      detection = null;
      meshPoints = null;
      assist.setCamera(false);
      assist.stop();
   });
   window.addEventListener('pageshow', event => { if (event.persisted) void connect(); });
   void startCatalog();
   void connect();
}

initGhostylePlayer();
