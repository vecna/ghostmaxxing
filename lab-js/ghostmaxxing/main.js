/**
 * @module ghostmaxxing/main
 * @description
 * Entry point of the Ghostmaxxing tool: try Ghostyles on the live camera, one
 * at a time. Swipe right saves the current Ghostyle, swipe left shows the next.
 *
 * Sequence:
 *   1. invite    the person is asked to look at the centre point. Nothing runs
 *                until they start the camera;
 *   2. baseline  a clean descriptor of the face is collected for about two
 *                seconds with Realtime's quality gate and collector. It stays
 *                in memory and is never stored or sent;
 *   3. deck      the bundled Ghostyles (ghostyles.json) are shown first, then
 *                the ones from the list API (api.js).
 *
 * The reading at the top is the distance between that baseline and the face AS
 * THE RECOGNITION MODEL SEES IT: the camera frame with the Ghostyle drawn on it,
 * measured like the fuzzer does (normal detector first, a score-0.1 retry
 * second). In makeup mode the Ghostyle is only a guide for real makeup, so the
 * reading is taken from the camera frame alone.
 */
import { initI18n, t } from '../i18n.js';
import * as drawing from '../utils.js';
import { DETECTOR_OPTIONS } from '../config.js';
import { createFaceDetector, loadFaceMesh, openCamera } from '../workshop/media.js';
import { copySnapshot } from '../workshop/snapshot.js';
import { compileSource, ghostyleDefaults, loadCatalog, loadSource } from '../ghostyle-player/catalog.js';
import { createPreview } from '../ghostyle-player/preview.js';
import { createBaselineCollector, createQualityGate } from '../realtime/realtime-capture.js';
import { allowedModuleUrl, createGhostyleApi, fetchRemoteSource, parseGhostyleHeader } from './api.js';
import { buildColourRamp, faceRegion, hexToRgb, hueFromPoint, recolourLayer, rgbToHsl, wheelColour } from './colour.js';
import { COACH_KEY, createDeck, createSavedStore, readStored, writeStored } from './deck.js';
import {
   blendReference, createGuideFade, estimateOcclusion, sampleFace, samplePoints, unstablePoints, SAMPLE_WIDTH,
} from './occlusion.js';
import { compositeFrame, createReadingSmoother, classifyReading, statusForDistance, MATCH_THRESHOLD } from './reading.js';
import { readShareLink } from './share.js';
import { bindSwipe } from './swipe.js';

const CATALOG = new URL('../../ghostyles.json', import.meta.url);
/** The authoring template is in the catalog for the Player. It is not a look to try on. */
const HIDDEN_DEFAULTS = ['00-template'];

const BASELINE_TARGET_SAMPLES = 5;
const BASELINE_MIN_MS = 2000;
const BASELINE_TIMEOUT_MS = 20000;
const BASELINE_MAX_SPREAD = 0.25;
const BASELINE_SKIP_AFTER_MS = 9000;
/**
 * Looser than Realtime's gate. Realtime compares a session against its
 * baseline for an hour. Here the person only needs to be roughly centred.
 */
const BASELINE_GATE = {
   minScore: 0.6,
   minBoxWidthRatio: 0.14,
   maxRollDegrees: 15,
   maxYawOffset: 0.25,
   minLuma: 0.1,
   maxLuma: 0.92,
   maxClippedRatio: 0.12,
};
const GATE_HINTS = {
   detection: 'gx_hint_detection',
   confidence: 'gx_hint_detection',
   landmarks: 'gx_hint_detection',
   scale: 'gx_hint_scale',
   framing: 'gx_hint_framing',
   roll: 'gx_hint_roll',
   yaw: 'gx_hint_yaw',
   underexposed: 'gx_hint_dark',
   overexposed: 'gx_hint_bright',
};

const TICK_MS = 60;
const MEASURE_MS = 450;
const PREFETCH_REMAINING = 2;
const STATE_LABELS = {
   matched: 'lab_match_recognised',
   near: 'lab_match_near',
   far: 'lab_match_far',
   absent: 'gx_state_lost',
   noface: 'no_face_in_frame_status',
   empty: 'gx_state_empty',
   waiting: 'measuring_status',
};

/**
 * Starts the tool on the current page.
 * @param {Console} [logger] Diagnostic logger.
 * @returns {void}
 */
export function initGhostmaxxing(logger = console) {
   initI18n();
   const byId = id => document.getElementById(id);
   const root = byId('gx');
   const video = byId('video');
   const card = byId('gx-card');
   const layers = { uv: byId('ghostyle-3d'), effect: byId('ghostyle-2d') };
   const overlayLayers = [layers.uv, layers.effect];
   const noticeBox = byId('gx-notice');
   const hint = byId('gx-invite-hint');
   const startButton = byId('gx-start');
   const skipButton = byId('gx-skip-baseline');
   const progressRing = byId('gx-target-progress');
   const reading = byId('gx-reading');
   const readingValue = byId('gx-reading-value');
   const readingState = byId('gx-reading-state');
   const nextButton = byId('gx-next');
   const saveButton = byId('gx-save');
   const makeupButton = byId('gx-makeup');
   const copyButton = byId('gx-copy');
   const coach = byId('gx-coach');
   const wheel = byId('gx-wheel');
   const dockButtons = [...document.querySelectorAll('.gx-dock button')];
   const sheets = [...document.querySelectorAll('.gx-sheet')];
   const events = new EventTarget();

   const deck = createDeck();
   const saved = createSavedStore(localStorage);
   const api = createGhostyleApi();
   const link = readShareLink();
   const smoother = createReadingSmoother();
   const fade = createGuideFade();
   const gate = createQualityGate(video, BASELINE_GATE);
   const collector = createBaselineCollector({
      targetSamples: BASELINE_TARGET_SAMPLES,
      minDurationMs: BASELINE_MIN_MS,
      timeoutMs: BASELINE_TIMEOUT_MS,
      maxSpread: BASELINE_MAX_SPREAD,
   });
   const preview = createPreview(layers, () => faceMesh?.topology);
   const measureCanvas = document.createElement('canvas');
   const sampleCanvas = document.createElement('canvas');

   let phase = 'invite';
   let stream = null;
   let detectFull = null;
   let detectWeak = null;
   let detectLandmarks = null;
   let faceMesh = null;
   let baseline = null;
   let active = null;
   let detection = null;
   let meshPoints = null;
   let makeup = false;
   let colour = link.colour;
   let ramp = colour ? buildColourRamp(hexToRgb(colour)) : null;
   let generation = 0;
   let selection = 0;
   let timer;
   let noticeTimer;
   let skipTimer;
   let lastFrame = -1;
   let lastMeasure = 0;
   let lastStatus = 'empty';
   let lastDistance = null;
   let apiFailed = false;
   let apiNoticeShown = false;
   let occlusion = { reference: null, fraction: 0, at: 0, indices: null };

   window.gstmxx = {
      ...drawing,
      log: (message, source) => logger.info(source ? '[' + source + '] ' + message : message),
      events,
      getActiveEffect: () => active?.id ?? null,
      getLastResult: () => detection,
      get lastLandmarks3d() { return meshPoints; },
      get FaceLandmarker() { return faceMesh?.topology; },
   };
   /** Read-only state for diagnostics and browser tests. */
   window.gstmxxTool = {
      getState: () => ({
         phase,
         hasBaseline: Boolean(baseline),
         ghostyle: active?.id ?? null,
         deckSize: deck.size,
         index: deck.index,
         saved: saved.list().map(item => item.id),
         makeup,
         colour,
         status: lastStatus,
         distance: lastDistance,
         occlusion: occlusion.fraction,
         guideVisible: card.dataset.guide !== 'hidden',
         apiExhausted: api.exhausted,
         apiFailed,
      }),
   };

   /** Moves the page to another step of the sequence. */
   function setPhase(next) {
      phase = next;
      root.dataset.phase = next;
   }

   /** Shows a short message over the camera. */
   function notice(message, persistent = false) {
      noticeBox.textContent = message;
      clearTimeout(noticeTimer);
      if (!persistent && message) noticeTimer = setTimeout(() => { noticeBox.textContent = ''; }, 3200);
   }

   /** Writes the box at the top: colour by status, distance, and a word for the status. */
   function showReading(status, distance = null) {
      lastStatus = status;
      lastDistance = Number.isFinite(distance) ? distance : null;
      reading.dataset.status = status;
      readingValue.textContent = lastDistance === null ? '—' : lastDistance.toFixed(2);
      const label = status === 'absent' && makeup ? 'gx_state_lost_makeup' : STATE_LABELS[status];
      readingState.dataset.i18n = label;
      readingState.textContent = t(label);
   }

   // --- 1. Invite and baseline ------------------------------------------------

   /** Opens the camera and loads the models after the person has asked for it. */
   async function start() {
      const run = ++generation;
      startButton.disabled = true;
      setPhase('loading');
      hint.textContent = t('placeholder_loading_webcam');
      try {
         const [nextStream, detector] = await Promise.all([
            openCamera(video),
            detectFull ?? createFaceDetector(globalThis.faceapi),
         ]);
         if (run !== generation) {
            nextStream.getTracks().forEach(track => track.stop());
            return;
         }
         stream = nextStream;
         detectFull = detector;
         const api2d = globalThis.faceapi;
         const weak = new api2d.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.1 });
         detectWeak = frame => api2d.detectSingleFace(frame, weak).withFaceLandmarks().withFaceDescriptor();
         detectLandmarks = frame => api2d.detectSingleFace(frame, DETECTOR_OPTIONS).withFaceLandmarks();
      } catch (error) {
         logger.warn('Could not start the Ghostmaxxing camera or models', error);
         if (run !== generation) return;
         stream?.getTracks().forEach(track => track.stop());
         stream = null;
         setPhase('invite');
         hint.textContent = t('lab_camera_error');
         startButton.disabled = false;
         return;
      }
      if (!faceMesh) {
         loadFaceMesh(logger).then(mesh => {
            if (run === generation) {
               faceMesh = mesh;
               occlusion.indices = samplePoints(unstablePoints(mesh.topology));
            } else {
               mesh.detector.close?.();
            }
         }).catch(error => {
            logger.warn('Ghostmaxxing 3D tracking unavailable', error);
            if (run === generation) notice(t('lab_mesh_error'));
         });
      }
      // The first inference compiles the models and can take seconds. Run it
      // before the collector starts, so that time is not counted as capture.
      try {
         await detectFull(video);
      } catch (error) {
         logger.warn('Ghostmaxxing model warm-up failed', error);
      }
      if (run !== generation) return;
      beginBaseline(run);
   }

   /** Starts collecting the clean descriptor. */
   function beginBaseline(run) {
      setPhase('baseline');
      hint.textContent = t('gx_hint_hold');
      setProgress(0);
      collector.start();
      clearTimeout(skipTimer);
      skipTimer = setTimeout(() => { if (phase === 'baseline') skipButton.hidden = false; }, BASELINE_SKIP_AFTER_MS);
      void baselineTick(run);
   }

   /** Fills the ring around the centre point. */
   function setProgress(share) {
      const filled = Math.max(0, Math.min(100, share * 100));
      progressRing.setAttribute('stroke-dasharray', filled + ' ' + (100 - filled));
   }

   /** Offers one camera frame to the baseline collector. */
   async function baselineTick(run) {
      if (run !== generation || phase !== 'baseline') return;
      if (video.readyState >= 2 && video.currentTime !== lastFrame && !document.hidden) {
         lastFrame = video.currentTime;
         let result = null;
         try {
            result = await detectFull(video);
         } catch (error) {
            logger.warn('Ghostmaxxing baseline detection failed', error);
         }
         if (run !== generation || phase !== 'baseline') return;
         const verdict = gate.evaluate(result);
         const progress = collector.offer(verdict, result?.descriptor ?? []);
         setProgress(progress.accepted / progress.target);
         if (progress.status === 'done') {
            baseline = progress.baseline;
            void enterDeck(run);
            return;
         }
         if (progress.status === 'failed') {
            hint.textContent = t('gx_hint_retry');
            skipButton.hidden = false;
            setProgress(0);
            collector.start();
         } else if (progress.status === 'blocked') {
            hint.textContent = t(GATE_HINTS[verdict.code] ?? 'gx_hint_detection');
         } else {
            hint.textContent = t('gx_hint_hold');
         }
      }
      timer = setTimeout(() => void baselineTick(run), TICK_MS);
   }

   // --- 2. Deck ------------------------------------------------------------

   /** Shows the bundled Ghostyles, then asks the API for more. */
   async function enterDeck(run) {
      clearTimeout(skipTimer);
      collector.cancel();
      setPhase('deck');
      smoother.reset();
      showReading(baseline ? 'waiting' : 'empty');
      for (const button of [...dockButtons, nextButton, saveButton]) button.disabled = false;
      try {
         const catalog = await loadCatalog(CATALOG);
         deck.add(catalog
            .filter(entry => !HIDDEN_DEFAULTS.includes(entry.id))
            .map(entry => ({ ...entry, source: 'default' })));
      } catch (error) {
         logger.warn('Could not load the bundled Ghostyles', error);
         notice(t('gx_catalog_error'), true);
      }
      if (run !== generation) return;
      if (link.id && !deck.goTo(link.id)) {
         try {
            const entry = await api.byId(link.id);
            if (entry) {
               deck.add([entry]);
               deck.goTo(entry.id);
            } else {
               notice(t('gx_link_missing'));
            }
         } catch (error) {
            logger.info('The linked Ghostyle could not be loaded', error);
            notice(t('gx_link_missing'));
         }
         if (run !== generation) return;
      }
      void showEntry(deck.current());
      void fetchMore();
      renderSaved();
      if (!readStored(localStorage, COACH_KEY, false)) {
         coach.hidden = false;
         byId('gx-coach-close').focus({ preventScroll: true });
      }
      lastFrame = -1;
      void deckTick(run);
   }

   /** Loads one more page from the API. A failure leaves the bundled Ghostyles in use. */
   async function fetchMore() {
      if (api.exhausted || apiFailed) return 0;
      try {
         const added = deck.add(await api.nextPage());
         showPosition();
         return added;
      } catch (error) {
         apiFailed = true;
         logger.info('Ghostyle list API unavailable', error);
         if (!apiNoticeShown) {
            apiNoticeShown = true;
            notice(t('gx_api_unavailable'));
         }
         return 0;
      }
   }

   /** Imports the module of a deck entry. Entries from the API go through the checks in api.js. */
   async function loadModule(entry) {
      if (entry.module) return entry.module;
      if (entry.source === 'api') {
         entry.sourceText = await fetchRemoteSource(entry, { origins: api.origins });
         entry.module = await compileSource(entry.sourceText);
      } else {
         entry.module = await import(entry.url);
      }
      return entry.module;
   }

   /** Makes an entry the active Ghostyle. An entry that cannot load is skipped. */
   async function showEntry(entry, skipped = 0) {
      const token = ++selection;
      if (!entry) {
         active = null;
         showPosition();
         return;
      }
      try {
         const module = await loadModule(entry);
         const values = ghostyleDefaults(module);
         if (token !== selection) return;
         if (module !== active?.module) await module.onInit?.();
         if (token !== selection) return;
         const previous = active;
         if (previous && previous.module !== module) {
            try { previous.module.onClear?.(layers.effect.getContext('2d')); } catch (error) { logger.warn(error); }
         }
         active = { id: entry.id, module, values };
         root.dataset.activeGhostyle = entry.id;
         events.dispatchEvent(new CustomEvent('effectChanged', {
            detail: { activeEffect: entry.id, previous: previous?.id ?? null },
         }));
         smoother.reset();
         if (baseline) showReading('waiting');
         showPosition();
         if (!byId('gx-sheet-info').hidden) void renderInfo();
         renderOverlay();
      } catch (error) {
         logger.warn('Ghostyle could not be loaded: ' + entry.id, error);
         if (token !== selection) return;
         notice(t('gx_load_error', { name: entry.name }));
         if (skipped < deck.size - 1) void showEntry(deck.next().entry, skipped + 1);
      }
   }

   /** Writes the name and position of the current Ghostyle. */
   function showPosition() {
      const entry = deck.current();
      byId('gx-name').textContent = entry?.name ?? '';
      byId('gx-count').textContent = deck.size ? (deck.index + 1) + ' / ' + deck.size : '';
      root.toggleAttribute('data-current-saved', Boolean(entry && saved.has(entry.id)));
   }

   /** Applies a swipe: right saves, both directions move to the next Ghostyle. */
   async function choose(decision) {
      const entry = deck.current();
      if (!entry) return;
      dismissCoach();
      if (decision === 'save' && saved.add(entry)) {
         notice(t('gx_saved_notice', { name: entry.name }));
         renderSaved();
      }
      if (!deck.remaining && !api.exhausted && !apiFailed) await fetchMore();
      const { entry: following, wrapped } = deck.next();
      if (wrapped && deck.size > 1) {
         notice(t('gx_deck_restart'));
         apiFailed = false;
      }
      if (deck.remaining <= PREFETCH_REMAINING) void fetchMore();
      void showEntry(following);
   }

   /** Draws the active Ghostyle on its two layers and applies the colour override. */
   function renderOverlay() {
      if (!video.videoWidth) return;
      try {
         preview.render(video, active?.faulted ? null : active, detection, meshPoints);
         if (ramp && active && !active.faulted) {
            const region = faceRegion(meshPoints, video.videoWidth, video.videoHeight, 0.35);
            for (const layer of overlayLayers) recolourLayer(layer, ramp, region);
         }
      } catch (error) {
         logger.warn('Ghostyle draw failed', error);
         if (active) active.faulted = true;
         notice(t('gx_draw_error'));
         preview.render(video, null, null, null);
      }
   }

   /** Updates the makeup guide: it fades while part of the face is covered. */
   function updateGuide(now) {
      if (!makeup) return;
      let current = null;
      if (meshPoints && occlusion.indices) {
         const width = SAMPLE_WIDTH;
         const height = Math.max(1, Math.round(width * video.videoHeight / video.videoWidth));
         if (sampleCanvas.width !== width) sampleCanvas.width = width;
         if (sampleCanvas.height !== height) sampleCanvas.height = height;
         const context = sampleCanvas.getContext('2d', { willReadFrequently: true });
         context.drawImage(video, 0, 0, width, height);
         current = sampleFace(context.getImageData(0, 0, width, height), meshPoints, occlusion.indices);
      }
      occlusion.fraction = estimateOcclusion(occlusion.reference, current).fraction;
      card.dataset.guide = fade.update(occlusion.fraction) ? 'visible' : 'hidden';
      if (current) {
         occlusion.reference = blendReference(occlusion.reference, current, occlusion.at ? now - occlusion.at : 0);
         occlusion.at = now;
      }
   }

   /** Measures the distance from the baseline and updates the box at the top. */
   async function measure(run) {
      if (!baseline) return;
      const present = Boolean(meshPoints || detection);
      let result = null;
      try {
         if (makeup) {
            result = await detectFull(video);
         } else {
            compositeFrame(video, active && !active.faulted ? overlayLayers : [], measureCanvas);
            result = await detectFull(measureCanvas) ?? await detectWeak(measureCanvas);
         }
      } catch (error) {
         logger.warn('Ghostmaxxing measurement failed', error);
         return;
      }
      if (run !== generation || phase !== 'deck') return;
      if (!result && !present) {
         smoother.reset();
         showReading('noface');
         return;
      }
      const sample = classifyReading(result?.descriptor ?? null, baseline.descriptor);
      const distance = smoother.push(sample.distance);
      showReading(statusForDistance(distance, true), distance);
   }

   /** One pass of the live loop: geometry, overlay, guide, and the reading at its own pace. */
   async function deckTick(run) {
      if (run !== generation || phase !== 'deck') return;
      if (video.readyState >= 2 && video.currentTime !== lastFrame && !document.hidden) {
         lastFrame = video.currentTime;
         const now = performance.now();
         try {
            meshPoints = faceMesh?.detector.detectForVideo(video, now).faceLandmarks[0] ?? null;
         } catch (error) {
            logger.warn('Ghostmaxxing mesh tracking failed', error);
            meshPoints = null;
            faceMesh?.detector.close?.();
            faceMesh = null;
            notice(t('lab_mesh_error'));
         }
         // 2D landmarks are needed by onDraw Ghostyles, and to know whether a
         // face is in the frame when the mesh is unavailable.
         if (active?.module.onDraw || !faceMesh) {
            try {
               detection = await detectLandmarks(video);
            } catch (error) {
               logger.warn('Ghostmaxxing landmark tracking failed', error);
               detection = null;
            }
            if (run !== generation) return;
         } else {
            detection = null;
         }
         renderOverlay();
         updateGuide(now);
         if (now - lastMeasure >= MEASURE_MS) {
            lastMeasure = now;
            await measure(run);
         }
      }
      if (run === generation) timer = setTimeout(() => void deckTick(run), TICK_MS);
   }

   // --- 3. Dock: saved, makeup, info, colours, copy ---------------------------

   /** Opens one sheet above the dock, or closes all of them. */
   function openSheet(id) {
      for (const sheet of sheets) sheet.hidden = sheet.id !== id;
      for (const button of dockButtons) {
         if (button.hasAttribute('aria-controls')) {
            button.setAttribute('aria-expanded', String(button.getAttribute('aria-controls') === id));
         }
      }
      if (id) byId(id).querySelector('[data-close-sheet]')?.focus({ preventScroll: true });
   }

   /** Lists the saved Ghostyles with open and remove actions. */
   function renderSaved() {
      const list = byId('gx-saved-list');
      const items = saved.list();
      const count = byId('gx-saved-count');
      count.hidden = !items.length;
      count.textContent = items.length;
      byId('gx-saved-empty').hidden = Boolean(items.length);
      list.replaceChildren(...items.map(item => {
         const row = document.createElement('li');
         const open = document.createElement('button');
         open.type = 'button';
         open.className = 'gx-saved-open';
         open.textContent = item.name;
         open.addEventListener('click', () => openSaved(item));
         const remove = document.createElement('button');
         remove.type = 'button';
         remove.textContent = t('gx_saved_remove');
         remove.setAttribute('aria-label', t('gx_saved_remove_named', { name: item.name }));
         remove.addEventListener('click', () => {
            saved.remove(item.id);
            renderSaved();
         });
         row.append(open, remove);
         return row;
      }));
      showPosition();
   }

   /** Shows a saved Ghostyle. One that is not in the deck yet is checked again before it is added. */
   function openSaved(item) {
      if (!deck.has(item.id)) {
         const url = allowedModuleUrl(item.url, location.href, api.origins);
         if (!url) {
            notice(t('gx_load_error', { name: item.name }));
            return;
         }
         deck.add([{ id: item.id, name: item.name, url, source: item.source }]);
      }
      openSheet(null);
      void showEntry(deck.goTo(item.id));
   }

   /** Fills the info sheet from the list entry or from the header of the module source. */
   async function renderInfo() {
      const entry = deck.current();
      if (!entry) return;
      byId('gx-info-title').textContent = entry.name;
      if (!entry.header) {
         try {
            entry.header = parseGhostyleHeader(entry.sourceText ?? await loadSource(entry.url));
         } catch (error) {
            logger.info('Ghostyle header unavailable', error);
            entry.header = {};
         }
      }
      if (entry !== deck.current()) return;
      const header = entry.header;
      byId('gx-info-description').textContent = entry.description ?? header.description ?? '';
      const facts = [
         ['gx_info_author', entry.author ?? header.author],
         ['gx_info_version', entry.version ?? header.version],
         ['gx_info_released', entry.release_date ?? header.release_date],
         ['gx_info_licence', entry.licence ?? header.license ?? header.licence],
         ['gx_info_source', t(entry.source === 'api' ? 'gx_info_source_api' : 'gx_info_source_default')],
      ];
      if (Number.isFinite(entry.measured?.escape_rate)) {
         facts.push(['gx_info_measured', t('gx_info_measured_value', {
            rate: Math.round(entry.measured.escape_rate * 100),
            threshold: (entry.measured.threshold ?? MATCH_THRESHOLD).toFixed(2),
         })]);
      }
      byId('gx-info-facts').replaceChildren(...facts.filter(([, value]) => value).flatMap(([label, value]) => {
         const term = document.createElement('dt');
         term.textContent = t(label);
         const detail = document.createElement('dd');
         detail.textContent = value;
         return [term, detail];
      }));
   }

   /** Sets or clears the colour override and redraws. */
   function setColour(next) {
      colour = next;
      ramp = colour ? buildColourRamp(hexToRgb(colour)) : null;
      const knob = byId('gx-wheel-knob');
      const state = byId('gx-colours-state');
      knob.hidden = !colour;
      byId('gx-colours-reset').disabled = !colour;
      byId('gx-wheel-centre').style.background = colour ?? '';
      root.toggleAttribute('data-colour-override', Boolean(colour));
      state.dataset.i18n = colour ? 'gx_colours_custom_state' : 'gx_colours_default_state';
      state.textContent = t(state.dataset.i18n);
      if (colour) {
         const hue = Math.round(rgbToHsl(hexToRgb(colour))[0]) % 360;
         wheel.setAttribute('aria-valuenow', String(hue));
         knob.style.setProperty('--gx-hue', hue + 'deg');
      }
      smoother.reset();
      renderOverlay();
   }

   /** Reads the hue under a pointer on the wheel. */
   function pickHue(event) {
      const box = wheel.getBoundingClientRect();
      setColour(wheelColour(hueFromPoint(event.clientX, event.clientY, box.left + box.width / 2, box.top + box.height / 2)));
   }

   /** Switches between trying Ghostyles on screen and using one as a guide for real makeup. */
   function setMakeup(enabled) {
      makeup = enabled;
      makeupButton.setAttribute('aria-pressed', String(enabled));
      root.toggleAttribute('data-makeup', enabled);
      byId('gx-mode').hidden = !enabled;
      occlusion = { ...occlusion, reference: null, fraction: 0, at: 0 };
      fade.reset();
      if (enabled) card.dataset.guide = 'visible';
      else delete card.dataset.guide;
      smoother.reset();
      if (baseline) showReading('waiting');
      notice(t(enabled ? 'gx_makeup_on' : 'gx_makeup_off'));
   }

   /** Copies the camera and its visible Ghostyle layers with a credit and name. */
   async function copy() {
      const entry = active && deck.get(active.id);
      if (!entry || !video.videoWidth || !video.videoHeight) {
         notice(t('lab_snapshot_error'));
         return;
      }
      try {
         const opacities = overlayLayers.map(layer => Number(getComputedStyle(layer).opacity));
         const outcome = await copySnapshot(video, overlayLayers, t('player_snapshot_ghostyle', { name: entry.name }), opacities);
         if (outcome !== 'cancelled') notice(t(outcome === 'copied' ? 'gx_copied' : 'lab_snapshot_' + outcome));
      } catch (error) {
         logger.warn('Could not deliver Ghostmaxxing snapshot', error);
         notice(t('lab_snapshot_error'));
      }
   }

   /** Closes the first-run explanation and remembers that it was seen. */
   function dismissCoach() {
      if (coach.hidden) return;
      coach.hidden = true;
      writeStored(localStorage, COACH_KEY, true);
   }

   // --- Wiring ---------------------------------------------------------------

   const swipe = bindSwipe(card, { decide: decision => void choose(decision), enabled: () => phase === 'deck' && deck.size > 0 });
   startButton.addEventListener('click', () => void start());
   skipButton.addEventListener('click', () => {
      if (phase !== 'baseline') return;
      baseline = null;
      void enterDeck(generation);
   });
   nextButton.addEventListener('click', () => swipe.fling('next'));
   saveButton.addEventListener('click', () => swipe.fling('save'));
   byId('gx-coach-close').addEventListener('click', dismissCoach);
   for (const button of dockButtons) {
      const target = button.getAttribute('aria-controls');
      if (!target) continue;
      button.addEventListener('click', () => {
         const opening = button.getAttribute('aria-expanded') !== 'true';
         openSheet(opening ? target : null);
         if (opening && target === 'gx-sheet-info') void renderInfo();
      });
   }
   for (const button of document.querySelectorAll('[data-close-sheet]')) {
      button.addEventListener('click', () => openSheet(null));
   }
   makeupButton.addEventListener('click', () => setMakeup(!makeup));
   copyButton.addEventListener('click', () => void copy());
   byId('gx-colours-reset').addEventListener('click', () => setColour(null));
   wheel.addEventListener('pointerdown', event => {
      wheel.setPointerCapture(event.pointerId);
      pickHue(event);
   });
   wheel.addEventListener('pointermove', event => {
      if (wheel.hasPointerCapture(event.pointerId)) pickHue(event);
   });
   wheel.addEventListener('keydown', event => {
      const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[event.key];
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      const hue = colour ? rgbToHsl(hexToRgb(colour))[0] : 0;
      setColour(wheelColour(Math.round(hue + step + 360) % 360));
   });
   document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
         if (!coach.hidden) dismissCoach();
         else openSheet(null);
         return;
      }
      if (phase !== 'deck' || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest?.('.gx-sheet, input, textarea, select')) return;
      if (event.key === 'ArrowRight') swipe.fling('save');
      else if (event.key === 'ArrowLeft') swipe.fling('next');
      else return;
      event.preventDefault();
   });
   window.addEventListener('pagehide', () => {
      generation += 1;
      clearTimeout(timer);
      clearTimeout(skipTimer);
      collector.cancel();
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      detection = null;
      meshPoints = null;
   });
   window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      // The camera was released when the page was put aside. Ask again.
      baseline = null;
      setPhase('invite');
      hint.textContent = '';
      startButton.disabled = false;
      skipButton.hidden = true;
   });

   byId('gx-threshold').textContent = MATCH_THRESHOLD.toFixed(2);
   if (colour) setColour(colour);
   showReading('empty');
}

initGhostmaxxing();
