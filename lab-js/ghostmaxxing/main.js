/**
 * @module ghostmaxxing/main
 * @description
 * Entry point of Ghostyle Showroom: try virtual makeup on the live camera,
 * see what fits your face, and customize it.
 *
 * Sequence:
 *   1. invite    the person is asked to start without makeup and to look at
 *                the centre point. Nothing runs until they start the camera;
 *   2. baseline  a clean descriptor of the face is collected for about two
 *                seconds with Realtime's quality gate and collector. The
 *                accepted frames are kept as the start images (images.js),
 *                with their face mesh. The Showroom saves the descriptor and
 *                the images as a new face in this browser (Saved Faces) and
 *                sends nothing. If a saved face is in use, this step is not
 *                necessary: the Showroom compares with that face. The "+" in
 *                the bar does this step again, for a new face;
 *   3. deck      the bundled Ghostyles (ghostyles.json) are shown first, then
 *                the ones from the list API (api.js). Swipe left: the next
 *                Ghostyle. Swipe right: "Customize Ghostyle", the automatic search
 *                (search.js) that makes a new Ghostyle from this one.
 *
 * The meter at the top is the distance between the baseline and the face AS
 * THE RECOGNITION MODEL SEES IT: the camera frame with the Ghostyle drawn on
 * it, measured like the fuzzer does (normal detector first, a score-0.1 retry
 * second).
 *
 * Before a reading, the Showroom makes sure that the person in front of the
 * camera is the person of the face in use (saved-faces/person-check.js).
 *
 * The ranking (results.js) paints each Ghostyle on the start images and
 * measures it, so that the results of different Ghostyles are taken on the
 * same images. Only one such job runs at a time, and the live reading pauses
 * while it runs.
 */
import { initI18n, t } from '../i18n.js';
import { DETECTOR_OPTIONS } from '../config.js';
import { createFaceArchive, onFaceArchiveChange } from '../face-archive.js';
import { loadFaceImages } from '../face-images.js';
import { captureThumbnail } from '../face-thumbnails.js';
import { ID_PATTERN, stringifyGhostyle, validateGhostyle } from '../ghostyle-format.mjs';
import { renumberGhostyleId } from '../ghostyle-id.mjs';
import { createApproximateDetector, createFaceDetector, loadFaceMesh, openCamera } from '../workshop/media.js';
import { detectInTwoPasses } from '../face-check.mjs';
import { createNewFaceButton } from '../saved-faces/new-face.js';
import { createPersonCheck } from '../saved-faces/person-check.js';
import { createFaceQuestion } from '../saved-faces/question.js';
import { saveReading } from '../saved-faces/save.js';
import { startStorageText } from '../saved-faces/text.js';
import { copySnapshot } from '../workshop/snapshot.js';
import { loadCatalog, loadGhostyle } from '../ghostyle-player/catalog.js';
import { createPreview } from '../ghostyle-player/preview.js';
import { createGhostyleApi, fetchRemoteGhostyle } from './api.js';
import { createFaceBaseline, createFaceGate } from './baseline.js';
import { createPaintMeter } from './coverage.js';
import { COACH_KEY, LAST_KEY, createDeck, readStored, writeStored } from './deck.js';
import { createBench, createStartImages } from './images.js';
import { createMeter } from './meter.js';
import { directionOf, headPose, meanPose } from './pose.js';
import { compositeFrame, createReadingSmoother, classifyReading, statusForDistance, MATCH_THRESHOLD } from './reading.js';
import { publishGhostyle } from './publish.js';
import { createResults } from './results.js';
import { deriveGhostyle, estimateMs, runSearch } from './search.js';
import { readShareLink } from './share.js';
import { bindSwipe } from './swipe.js';

const CATALOG = new URL('../../ghostyles.json', import.meta.url);

const BASELINE_SKIP_AFTER_MS = 9000;

const TICK_MS = 60;
const MEASURE_MS = 450;
const PREFETCH_REMAINING = 2;
/** Time on the screen after which a Ghostyle is measured on the start images. */
const AUTO_MEASURE_MS = 1500;
/** Painting and measuring a start image costs a little more than one detection. */
const BENCH_OVERHEAD = 1.25;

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
   const layers = { uv: byId('ghostyle-3d') };
   const overlayLayers = [layers.uv];
   const noticeBox = byId('gx-notice');
   const hint = byId('gx-invite-hint');
   const startButton = byId('gx-start');
   const skipButton = byId('gx-skip-baseline');
   const keepFaceButton = byId('gx-keep-face');
   const progressRing = byId('gx-target-progress');
   const meter = createMeter(root);
   const checkBox = byId('gx-check');
   const previousButton = byId('gx-previous');
   const nextButton = byId('gx-next');
   const copyButton = byId('gx-copy');
   const publishButton = byId('gx-publish');
   const rankingAllButton = byId('gx-ranking-all');
   const coach = byId('gx-coach');
   const rankingButton = byId('gx-open-ranking');
   const mineButton = byId('gx-open-mine');
   const deckButtons = [...document.querySelectorAll('.gx-dock button, .gx-choose button')];
   const sheetOpeners = [...document.querySelectorAll('.gx-dock button[aria-controls], .gx-choose button[aria-controls]')];
   const sheets = [...document.querySelectorAll('.gx-sheet, .gx-panel')];
   const mine = {
      panel: byId('gx-panel-mine'),
      unavailable: byId('gx-mine-unavailable'),
      form: byId('gx-mine-form'),
      tests: byId('gx-tests'),
      estimate: byId('gx-estimate'),
      start: byId('gx-mine-start'),
      run: byId('gx-mine-run'),
      progress: byId('gx-mine-progress'),
      status: byId('gx-mine-status'),
      stop: byId('gx-mine-stop'),
      result: byId('gx-mine-result'),
      summary: byId('gx-mine-summary'),
      keep: byId('gx-mine-keep'),
      discard: byId('gx-mine-discard'),
   };

   const archive = createFaceArchive();
   const deck = createDeck();
   const api = createGhostyleApi();
   const link = readShareLink();
   const smoother = createReadingSmoother();
   const results = createResults();
   const startImages = createStartImages();
   const collector = createFaceBaseline(video);
   const person = createPersonCheck(createFaceGate(video));
   const question = createFaceQuestion(document.querySelector('.gx-stage'));
   const newFaceButton = createNewFaceButton(() => takeNewFace());
   const preview = createPreview(layers);
   const measureCanvas = document.createElement('canvas');
   // The recognition model reads the pixels of this canvas at each measurement.
   measureCanvas.getContext('2d', { willReadFrequently: true });
   const currentPaintShare = createPaintMeter(layers.uv);

   let phase = 'invite';
   let stream = null;
   let detectFull = null;
   let detectApproximate = null;
   /** The standard detection, then the approximate detection if the first finds no face. */
   const detectFace = frame => detectInTwoPasses(detectFull, detectApproximate, frame);
   /** The try that found the face in the last frame with a face. */
   let lastDetection = null;
   let detectLandmarks = null;
   let faceMesh = null;
   /** The loading of the mesh model. One for the page, also when the camera starts again. */
   let meshLoading = null;
   let lastMeshTimestamp = -1;
   let baseline = null;
   /** Number of the saved face that `baseline` comes from, or null. During a new reading: the face that is in use. */
   let faceId = null;
   /** True when the person asked for a new face, and the camera is not ready yet. */
   let wantsNewFace = false;
   /** True while a new face is saved: its number is not known yet. */
   let savingFace = false;
   let active = null;
   let detection = null;
   let meshPoints = null;
   let generation = 0;
   let selection = 0;
   let timer;
   let noticeTimer;
   // A message that stays until the person moves to another Ghostyle.
   let noticeKept = false;
   let skipTimer;
   let lastFrame = -1;
   let lastMeasure = 0;
   let lastDirection = null;
   let shownAt = 0;
   let apiFailed = false;
   let apiNoticeShown = false;
   let referencePose = { yaw: 0, pitch: 0 };
   let detectTimes = [];
   let acceptedFrames = 0;
   /** The running job on the start images: `auto`, `ranking` or `search`. */
   let job = null;
   /** A search result shown on the camera until it is kept or discarded. */
   let searchPreview = null;
   let pendingSearch = null;
   const turnHintShown = new Set();
   const published = new Set();
   /** True while a Ghostyle is sent. Its id can change. */
   let publishing = false;

   const bench = createBench({
      images: () => startImages.usable(),
      renderer: preview.renderer,
      detect: async frame => (await detectFace(frame)).result,
      baseline: () => baseline,
   });

   /** Read-only state for diagnostics and browser tests. */
   window.gstmxxTool = {
      getState: () => ({
         phase,
         hasBaseline: Boolean(baseline),
         face: faceId,
         ghostyle: active?.id ?? null,
         deckSize: deck.size,
         index: deck.index,
         status: meter.last.status,
         detection: meter.last.detection,
         distance: meter.last.distance,
         coverage: meter.last.coverage,
         direction: lastDirection,
         directions: active ? results.get(active.id)?.directions ?? [] : [],
         startImages: startImages.usable().length,
         job: job?.kind ?? null,
         ranking: results.ranking().map(row => row.id),
         published: [...published],
         apiExhausted: api.exhausted,
         apiFailed,
      }),
   };

   /** Moves the page to another step of the sequence. */
   function setPhase(next) {
      phase = next;
      root.dataset.phase = next;
      newFaceButton.setEnabled(next === 'invite' || next === 'deck');
   }

   /** Shows a short message over the camera. A persistent message stays until the person moves to another Ghostyle. */
   function notice(message, persistent = false) {
      noticeBox.textContent = message;
      noticeKept = persistent && Boolean(message);
      clearTimeout(noticeTimer);
      if (!persistent && message) noticeTimer = setTimeout(() => { noticeBox.textContent = ''; }, 3600);
   }

   /** A duration as words: seconds below two minutes, minutes above. */
   function duration(ms) {
      const seconds = Math.max(1, Math.round(ms / 1000));
      return seconds < 120 ? t('gx_time_seconds', { n: seconds }) : t('gx_time_minutes', { n: Math.round(seconds / 60) });
   }

   /** Writes a reading on the meter. The face check is hidden without a baseline. */
   function showReading(status, distance = null, found = null) {
      checkBox.hidden = !baseline;
      meter.show(status, distance, found);
   }

   // --- 1. Invite and baseline ------------------------------------------------

   /** Says what the start does, with the face in use or without, and where the data goes. */
   function showInvite() {
      const saved = wantsNewFace || phase === 'baseline' ? null : archive.active();
      byId('gx-invite-title').textContent = saved ? t('gx_invite_saved', { id: saved.id }) : t('gx_invite_title');
      byId('gx-invite-storage').textContent = startStorageText(archive.read());
      // The point to look at is only for a clean reading.
      root.toggleAttribute('data-saved-face', Boolean(saved));
   }

   /**
    * Shows the ways out of a clean reading: to go on with the face in use. Without
    * one, to go on without a reading, but only when the reading does not succeed.
    * This one is also for the first detection of the model, after the camera is on.
    */
   function showWayOut(late = false) {
      const saved = phase === 'baseline' ? archive.active() : null;
      keepFaceButton.hidden = !saved;
      if (saved) keepFaceButton.textContent = t('faces_new_cancel', { id: saved.id });
      const waiting = phase === 'baseline' || (phase === 'loading' && Boolean(stream));
      skipButton.hidden = !waiting || Boolean(saved) || !late;
   }

   /** Shows the late way out after a time on the clock: the model can stop without an error. */
   function waitForWayOut() {
      clearTimeout(skipTimer);
      skipTimer = setTimeout(() => showWayOut(true), BASELINE_SKIP_AFTER_MS);
   }

   /** Loads the face mesh model. Without it, the deck works with the 2D landmarks. */
   function loadMesh() {
      meshLoading ??= loadFaceMesh(logger).then(mesh => {
         faceMesh = mesh;
      }).catch(error => {
         logger.warn('Ghostmaxxing 3D tracking unavailable', error);
         meshLoading = null;
         if (stream) notice(t('lab_mesh_error'));
      });
   }

   /** Opens the camera and loads the models after the person has asked for it. */
   async function start(newFace = false) {
      const run = ++generation;
      wantsNewFace = newFace;
      startButton.disabled = true;
      setPhase('loading');
      showInvite();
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
         detectApproximate = createApproximateDetector(api2d);
         detectLandmarks = frame => api2d.detectSingleFace(frame, DETECTOR_OPTIONS).withFaceLandmarks();
      } catch (error) {
         logger.warn('Could not start the Ghostmaxxing camera or models', error);
         if (run !== generation) return;
         stream?.getTracks().forEach(track => track.stop());
         stream = null;
         wantsNewFace = false;
         setPhase('invite');
         showInvite();
         hint.textContent = t('lab_camera_error');
         startButton.disabled = false;
         return;
      }
      loadMesh();
      waitForWayOut();
      // The first inference compiles the models and can take seconds. Run it
      // before the collector starts, so that time is not counted as capture.
      try {
         await detectFull(video);
      } catch (error) {
         logger.warn('Ghostmaxxing model warm-up failed', error);
      }
      if (run !== generation) return;
      const saved = archive.active();
      if (saved && !wantsNewFace) await compareWith(saved, run);
      else beginBaseline(run);
   }

   /** Takes a clean reading of a new face. The face in use stays in use until the reading is complete. */
   function takeNewFace() {
      if (phase === 'invite') {
         void start(true);
      } else if (phase === 'deck') {
         dismissCoach();
         stopJob();
         openSheet(null);
         notice('');
         beginBaseline(++generation);
      }
   }

   /** Stops the work on the start images and drops its result. */
   function stopJob() {
      if (job) {
         job.stop = true;
         job.cancelled = true;
      }
      discardSearch();
   }

   /** Forgets the results of the face before. */
   function forgetResults() {
      stopJob();
      results.clear();
      turnHintShown.clear();
      smoother.reset();
   }

   /** Compares with a saved face in place of a new clean reading. */
   async function compareWith(face, run) {
      // A clean reading that is not complete is not necessary any more.
      collector.cancel();
      wantsNewFace = false;
      // The results stay when a new reading is stopped, and the face is the same.
      if (face.id !== faceId) forgetResults();
      faceId = face.id;
      baseline = { descriptor: face.descriptor };
      question.close();
      person.begin(face.descriptor, performance.now());
      startImages.clear();
      referencePose = { yaw: 0, pitch: 0 };
      try {
         const images = await loadFaceImages(face.id);
         if (run !== generation || faceId !== face.id) return;
         for (const image of images) startImages.add(image, null);
      } catch (error) {
         logger.warn('Could not read the start images of face #' + face.id, error);
      }
      if (run !== generation || faceId !== face.id) return;
      notice(t('faces_used', { id: face.id }));
      if (phase === 'deck') {
         showReading('waiting');
         showDirections();
         showAvailability();
         updateRankingButton();
         openSheet(null);
      } else {
         await enterDeck(run);
      }
   }

   /** Saves the clean reading as the face in use, for the next start and for the other tools. */
   async function saveFace(reading, box) {
      savingFace = true;
      try {
         const thumbnail = await captureThumbnail(video, box).catch(() => null);
         const face = await saveReading(archive, {
            tool: 'ghostyle-showroom', reading, thumbnail, images: startImages.canvases(),
         });
         if (baseline === reading) faceId = face.id;
      } catch (error) {
         logger.warn('Could not save the clean reading', error);
         notice(t('lab_face_storage_error'));
      }
      savingFace = false;
      followArchive();
   }

   /** Follows a change of the face in use, from Saved Faces or from a different tool. */
   function followArchive() {
      if (savingFace) return;
      const saved = archive.active();
      if (phase === 'invite' || phase === 'loading') {
         showInvite();
      } else if (phase === 'baseline' && !saved) {
         // The face in use was deleted. The new reading goes on.
         faceId = null;
         showWayOut();
      } else if (saved && saved.id !== faceId) {
         clearTimeout(skipTimer);
         void compareWith(saved, generation);
      } else if (!saved && faceId !== null) {
         // Deleted, or the person asked for a new face. The camera stops: a new
         // face is taken only after the person starts it.
         release();
         backToInvite();
      }
   }

   /** Starts collecting the clean descriptor and the start images. */
   function beginBaseline(run) {
      wantsNewFace = false;
      faceId = archive.active()?.id ?? null;
      baseline = null;
      person.stop();
      question.close();
      clearTimeout(timer);
      setPhase('baseline');
      setControls(false);
      showReading('empty');
      showDirections();
      showInvite();
      showWayOut();
      hint.textContent = t('gx_hint_hold');
      setProgress(0);
      startImages.clear();
      acceptedFrames = 0;
      detectTimes = [];
      collector.start();
      waitForWayOut();
      void baselineTick(run);
   }

   /** Fills the ring around the centre point. */
   function setProgress(share) {
      const filled = Math.max(0, Math.min(100, share * 100));
      progressRing.setAttribute('stroke-dasharray', filled + ' ' + (100 - filled));
   }

   /**
    * Tracks a frame using the same clock for start images and the live camera.
    * MediaPipe needs a strictly increasing timestamp, even with a rounded clock.
    */
   function detectMesh(frame) {
      if (!faceMesh) return null;
      lastMeshTimestamp = Math.max(performance.now(), lastMeshTimestamp + 1);
      return faceMesh.detector.detectForVideo(frame, lastMeshTimestamp).faceLandmarks[0] ?? null;
   }

   /** The face mesh of a start image, or null while the mesh model is not ready. */
   function meshOf(frame) {
      try {
         return detectMesh(frame);
      } catch (error) {
         logger.warn('Ghostmaxxing mesh tracking failed', error);
         return null;
      }
   }

   /** Offers one camera frame to the baseline collector. */
   async function baselineTick(run) {
      if (run !== generation || phase !== 'baseline') return;
      if (video.readyState >= 2 && video.currentTime !== lastFrame && !document.hidden) {
         lastFrame = video.currentTime;
         let result = null;
         const started = performance.now();
         try {
            result = await detectFull(video);
         } catch (error) {
            logger.warn('Ghostmaxxing baseline detection failed', error);
         }
         detectTimes.push(performance.now() - started);
         if (run !== generation || phase !== 'baseline') return;
         const progress = collector.offer(result);
         // An accepted frame is also a start image.
         if (progress.accepted > acceptedFrames) startImages.add(video, meshOf(video));
         acceptedFrames = progress.accepted;
         setProgress(progress.share);
         hint.textContent = t(progress.hint);
         if (progress.status === 'done') {
            forgetResults();
            baseline = progress.baseline;
            person.taken(baseline.descriptor, performance.now());
            void saveFace(baseline, result.detection.box);
            void enterDeck(run);
            return;
         }
         if (progress.status === 'failed') {
            showWayOut(true);
            setProgress(0);
            startImages.clear();
            acceptedFrames = 0;
            collector.start();
         }
      }
      timer = setTimeout(() => void baselineTick(run), TICK_MS);
   }

   // --- 2. Deck ------------------------------------------------------------

   /** Enables or disables the buttons that need a Ghostyle on the camera. */
   function setControls(enabled) {
      for (const button of deckButtons) button.disabled = !enabled;
   }

   /**
    * Shows as muted what the face in use has no data for. A muted button stays
    * active: it says the reason.
    */
   function showAvailability() {
      rankingButton.setAttribute('aria-disabled', String(!baseline));
      mineButton.setAttribute('aria-disabled', String(!baseline || !startImages.size));
   }

   /** Why "Customize Ghostyle" cannot start now. */
   function mineReason() {
      if (startImages.size) return t('gx_mine_wait');
      return faceId === null ? t('gx_mine_no_images') : t('gx_mine_face_no_images', { id: faceId });
   }

   /** Reads the bundled Ghostyles and goes to the one of the link, or to the last one. */
   async function loadDeck() {
      try {
         const catalog = await loadCatalog(CATALOG);
         deck.add(catalog.map(entry => ({ ...entry, source: 'default' })));
      } catch (error) {
         logger.warn('Could not load the bundled Ghostyles', error);
         notice(t('gx_catalog_error'), true);
      }
      const wanted = link.id ?? readStored(localStorage, LAST_KEY, null);
      if (wanted) await open(wanted, { quiet: !link.id, show: false });
   }

   /** Shows the bundled Ghostyles, then asks the API for more. */
   async function enterDeck(run) {
      clearTimeout(skipTimer);
      collector.cancel();
      setPhase('deck');
      smoother.reset();
      showReading(baseline ? 'waiting' : 'empty');
      if (detectTimes.length) {
         const sorted = [...detectTimes].sort((a, b) => a - b);
         bench.msPerImage = sorted[Math.floor(sorted.length / 2)] * BENCH_OVERHEAD;
      }
      setControls(true);
      showAvailability();
      // After a new face, the Ghostyle on the camera stays.
      if (!deck.size) await loadDeck();
      if (run !== generation) return;
      void showEntry(deck.current());
      void fetchMore();
      if (!readStored(localStorage, COACH_KEY, false)) {
         coach.hidden = false;
         byId('gx-coach-close').focus({ preventScroll: true });
      }
      lastFrame = -1;
      void deckTick(run);
   }

   /**
    * Makes a Ghostyle current by id: from the deck, or from the list API.
    * @param {string} id Ghostyle id.
    * @param {{quiet: boolean, show: boolean}} [options] `quiet` gives no message when it is not
    *   found; `show` false only moves the deck.
    * @returns {Promise<boolean>} Found.
    */
   async function open(id, { quiet = false, show = true } = {}) {
      let entry = deck.goTo(id);
      if (!entry) {
         try {
            const remote = await api.byId(id);
            if (remote) {
               deck.add([remote]);
               entry = deck.goTo(remote.id);
            }
         } catch (error) {
            logger.info('The Ghostyle could not be found in the list', error);
         }
      }
      if (!entry) {
         if (!quiet) notice(t('gx_link_missing'));
         return false;
      }
      if (show) await showEntry(entry);
      return true;
   }

   /** Loads one more page from the API. A failure leaves the bundled Ghostyles in use. */
   async function fetchMore() {
      if (api.exhausted || apiFailed) return 0;
      try {
         const added = deck.add(await api.nextPage());
         showPosition();
         updateRankingButton();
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

   /** Reads and checks the Ghostyle of a deck entry. Entries from the API go through the checks in api.js. */
   async function loadEntry(entry) {
      if (entry.ghostyle) return entry.ghostyle;
      const loaded = entry.source === 'api'
         ? await fetchRemoteGhostyle(entry, { origins: api.origins })
         : await loadGhostyle(entry.url, entry.id);
      entry.ghostyle = loaded.ghostyle;
      entry.text = loaded.text;
      return entry.ghostyle;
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
         const ghostyle = await loadEntry(entry);
         if (token !== selection) return;
         active = { id: entry.id, ghostyle };
         root.dataset.activeGhostyle = entry.id;
         writeStored(localStorage, LAST_KEY, entry.id);
         shownAt = performance.now();
         smoother.reset();
         if (baseline) showReading('waiting');
         showPosition();
         showDirections();
         if (!byId('gx-sheet-info').hidden) renderInfo();
         if (!byId('gx-sheet-ranking').hidden) renderRanking();
         renderOverlay();
      } catch (error) {
         logger.warn('Ghostyle could not be loaded: ' + entry.id, error);
         if (token !== selection) return;
         notice(t('gx_load_error', { name: entry.id }));
         if (skipped < deck.size - 1) void showEntry(deck.next().entry, skipped + 1);
      }
   }

   /** Writes the id and position of the current Ghostyle, and what the dock can do with it. */
   function showPosition() {
      const entry = deck.current();
      byId('gx-name').textContent = entry?.id ?? '';
      byId('gx-count').textContent = deck.size ? (deck.index + 1) + ' / ' + deck.size : '';
      const own = entry?.source === 'session';
      publishButton.disabled = !own || publishing || published.has(entry.id);
      publishButton.title = own ? '' : t('gx_publish_only_new');
   }

   /** Moves to the next Ghostyle, and asks the API for more near the end. */
   async function goNext() {
      if (!deck.current()) return;
      dismissCoach();
      if (noticeKept) notice('');
      if (!deck.remaining && !api.exhausted && !apiFailed) await fetchMore();
      const { entry: following, wrapped } = deck.next();
      if (wrapped && deck.size > 1) {
         notice(t('gx_deck_restart'));
         apiFailed = false;
      }
      if (deck.remaining <= PREFETCH_REMAINING) void fetchMore();
      void showEntry(following);
   }

   /** Moves to the Ghostyle before. */
   function goPrevious() {
      if (!deck.current()) return;
      dismissCoach();
      if (noticeKept) notice('');
      void showEntry(deck.previous());
   }

   /** What the camera shows: a search result while it waits for a decision, else the active Ghostyle. */
   function shownGhostyle() {
      if (searchPreview) return searchPreview;
      return active?.faulted ? null : active?.ghostyle ?? null;
   }

   /** Draws the Ghostyle on the camera. */
   function renderOverlay() {
      if (!video.videoWidth) return;
      try {
         preview.render(video, shownGhostyle(), meshPoints);
      } catch (error) {
         logger.warn('Ghostyle draw failed', error);
         if (active) active.faulted = true;
         notice(t('gx_draw_error'));
         preview.render(video, null, null);
      }
   }

   /** Colours the directions in which the active Ghostyle was seen, and marks the current one. */
   function showDirections() {
      const live = active ? results.get(active.id)?.live ?? {} : null;
      meter.showDirections(baseline ? live : null, lastDirection);
   }

   /** Looks at the camera without the Ghostyle: a different person must answer before the results go on. */
   async function checkPerson(run, present) {
      if (!person.due(performance.now(), present)) return;
      let result = null;
      try {
         result = await detectFull(video);
      } catch (error) {
         logger.warn('Ghostmaxxing person check failed', error);
      }
      if (run !== generation || phase !== 'deck') return;
      const different = person.offer(result, performance.now()) === 'different';
      if (!different) {
         question.close();
      } else if (!question.open) {
         question.ask({
            face: archive.active(),
            message: 'faces_question',
            params: { id: faceId },
            answers: [
               { label: 'faces_new', run: takeNewFace },
               { label: 'faces_question_me', run: person.trust },
            ],
         });
      }
   }

   /** Measures the distance from the baseline and updates the meter, the directions and the ranking. */
   async function measure(run) {
      if (!baseline) return;
      if (job) {
         showReading('busy');
         return;
      }
      const present = Boolean(meshPoints || detection);
      await checkPerson(run, present);
      if (run !== generation || phase !== 'deck' || job) return;
      if (present && person.blocks(performance.now())) {
         smoother.reset();
         showReading(person.state === 'different' ? 'person' : 'waiting');
         return;
      }
      const shown = shownGhostyle();
      let result = null;
      try {
         const frame = compositeFrame(video, shown ? overlayLayers : [], measureCanvas);
         const found = await detectFace(frame);
         // The approximate detection counts only where the face geometry shows a face:
         // with a score threshold of 0.1 it can find a face in an empty frame.
         if (found.detection === 'standard' || present) {
            result = found.result;
            if (result) lastDetection = found.detection;
         }
      } catch (error) {
         logger.warn('Ghostmaxxing measurement failed', error);
         return;
      }
      if (run !== generation || phase !== 'deck' || job) return;
      if (!result && !present) {
         smoother.reset();
         showReading('noface');
         return;
      }
      const sample = classifyReading(result?.descriptor ?? null, baseline.descriptor);
      const distance = smoother.push(sample.distance);
      const status = statusForDistance(distance, true);
      if (status === 'far' && person.state === 'checking') {
         // Not a good result while the person can be a different one.
         showReading('waiting');
         const hint = person.hint && t(person.hint);
         if (hint && !noticeKept && noticeBox.textContent !== hint) notice(hint);
         return;
      }
      showReading(status, distance, lastDetection);
      if (!active || searchPreview) return;
      results.addLive(active.id, lastDirection, distance, meter.last.coverage);
      showDirections();
      const seen = results.get(active.id)?.directions.length ?? 0;
      if ((status === 'far' || status === 'absent') && seen < 3 && !noticeKept && !turnHintShown.has(active.id)) {
         turnHintShown.add(active.id);
         notice(t('gx_hint_turn'));
      }
   }

   /** Fills the mesh of the start images once the mesh model is ready, and the reference pose. */
   function prepareStartImages() {
      if (!faceMesh || !startImages.size || startImages.usable().length === startImages.size) return;
      startImages.fillMeshes(meshOf);
      referencePose = meanPose(startImages.usable().map(image => image.mesh));
   }

   /** One pass of the live loop: geometry, overlay, and the reading at its own pace. */
   async function deckTick(run) {
      if (run !== generation || phase !== 'deck') return;
      if (video.readyState >= 2 && video.currentTime !== lastFrame && !document.hidden) {
         lastFrame = video.currentTime;
         const now = performance.now();
         prepareStartImages();
         try {
            meshPoints = detectMesh(video);
         } catch (error) {
            logger.warn('Ghostmaxxing mesh tracking failed', error);
            meshPoints = null;
            faceMesh?.detector.close?.();
            faceMesh = null;
            meshLoading = null;
            notice(t('lab_mesh_error'));
         }
         // Without the mesh, the 2D landmarks tell whether a face is in the frame.
         if (!faceMesh) {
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
         lastDirection = directionOf(headPose(meshPoints), referencePose);
         renderOverlay();
         refreshMineAvailability();
         if (now - lastMeasure >= MEASURE_MS) {
            lastMeasure = now;
            meter.showPaint(currentPaintShare(meshPoints));
            await measure(run);
            maybeMeasureOnImages(now);
         }
      }
      if (run === generation) timer = setTimeout(() => void deckTick(run), TICK_MS);
   }

   // --- 3. Start images: ranking and search ----------------------------------

   /** True when the start images can be used: a baseline, images with a mesh, and the atlas. */
   function imagesReady() {
      return Boolean(baseline && startImages.usable().length && preview.renderer.atlas());
   }

   /** Measures the active Ghostyle on the start images after it has been on the screen for a while. */
   function maybeMeasureOnImages(now) {
      if (job || !active || searchPreview || !imagesReady() || person.blocks(now)) return;
      if (now - shownAt < AUTO_MEASURE_MS || results.hasImages(active.id)) return;
      const { id, ghostyle } = active;
      job = { kind: 'auto', stop: false };
      refreshMineAvailability();
      const current = job;
      void bench.evaluate(ghostyle).then(measured => {
         if (current.cancelled) return;
         results.setImages(id, measured.distances, measured.coverage);
         if (!byId('gx-sheet-ranking').hidden) renderRanking();
      }).catch(error => {
         logger.warn('Ghostyle could not be measured on the start images: ' + id, error);
      }).finally(() => {
         job = null;
         smoother.reset();
         updateRankingButton();
         refreshMineAvailability();
      });
   }

   /** Ghostyles of the deck that have no result on the start images yet. */
   function unmeasured() {
      return deck.list().filter(entry => !results.hasImages(entry.id));
   }

   /** Writes the button that measures all the Ghostyles of the deck. */
   function updateRankingButton() {
      if (job?.kind === 'ranking') {
         rankingAllButton.textContent = t('gx_ranking_stop');
         rankingAllButton.disabled = false;
         return;
      }
      const count = unmeasured().length;
      const time = duration(estimateMs({ tests: count - 1, images: startImages.usable().length, msPerImage: bench.msPerImage }));
      rankingAllButton.textContent = count || !imagesReady() ? t('gx_ranking_all', { count, time }) : t('gx_ranking_done');
      rankingAllButton.disabled = Boolean(job) || !count || !imagesReady();
   }

   /** Measures each Ghostyle of the deck on the start images, or stops that job. */
   async function measureAll() {
      if (job?.kind === 'ranking') {
         job.stop = true;
         return;
      }
      if (job || !imagesReady()) return;
      const todo = unmeasured();
      const progress = byId('gx-ranking-progress');
      job = { kind: 'ranking', stop: false };
      const current = job;
      progress.hidden = false;
      progress.max = todo.length;
      progress.value = 0;
      updateRankingButton();
      refreshMineAvailability();
      for (const entry of todo) {
         if (job.stop) break;
         try {
            const measured = await bench.evaluate(await loadEntry(entry));
            if (current.cancelled) break;
            results.setImages(entry.id, measured.distances, measured.coverage);
         } catch (error) {
            logger.warn('Ghostyle could not be measured on the start images: ' + entry.id, error);
         }
         progress.value += 1;
         renderRanking();
      }
      job = null;
      progress.hidden = true;
      smoother.reset();
      updateRankingButton();
      refreshMineAvailability();
      renderRanking();
   }

   /** Writes the ranking of this session. */
   function renderRanking() {
      const list = byId('gx-ranking-list');
      const rows = results.ranking();
      byId('gx-ranking-empty').hidden = rows.length > 0;
      byId('gx-ranking-empty').textContent = t(baseline ? 'gx_ranking_empty' : 'gx_ranking_no_baseline');
      list.replaceChildren(...rows.map(row => {
         const item = document.createElement('li');
         item.toggleAttribute('data-current', row.id === active?.id);
         const button = document.createElement('button');
         button.type = 'button';
         const swatch = document.createElement('span');
         swatch.className = 'gx-rank__swatch gm-result';
         swatch.dataset.status = row.worst;
         const name = document.createElement('span');
         name.className = 'gx-rank__id';
         name.textContent = row.id;
         const paint = document.createElement('span');
         paint.className = 'gx-rank__paint';
         paint.textContent = Number.isFinite(row.coverage) ? t('gx_ranking_paint', { share: Math.round(row.coverage * 100) }) : '';
         const detail = document.createElement('span');
         detail.className = 'gx-rank__detail';
         detail.textContent = row.images
            ? t('gx_ranking_images', { escaped: Math.round(row.images.escaped * row.images.statuses.length), total: row.images.statuses.length })
            : t('gx_ranking_live', { count: row.directions.length });
         button.append(swatch, name, paint, detail);
         button.addEventListener('click', () => {
            openSheet(null);
            void open(row.id);
         });
         item.append(button);
         return item;
      }));
      updateRankingButton();
   }

   /** Shows the "Customize Ghostyle" panel in the state that fits the active Ghostyle. */
   function prepareMine() {
      const ready = imagesReady() && active;
      mine.unavailable.hidden = Boolean(ready);
      mine.unavailable.textContent = ready ? '' : mineReason();
      if (job?.kind === 'search') return;
      mine.form.hidden = pendingSearch !== null;
      mine.result.hidden = pendingSearch === null;
      mine.run.hidden = true;
      mine.start.disabled = !ready || Boolean(job);
      updateEstimate();
   }

   /** Keeps the open search form in sync with the local models and measurement jobs. */
   function refreshMineAvailability() {
      if (mine.panel.hidden || job?.kind === 'search') return;
      const disabled = !imagesReady() || !active || Boolean(job);
      if (mine.start.disabled !== disabled) prepareMine();
   }

   /** Writes the size and the time of the search that the slider sets. */
   function updateEstimate() {
      const tests = Number(mine.tests.value);
      const images = startImages.usable().length;
      mine.estimate.value = t('gx_mine_estimate', {
         tests, images, time: duration(estimateMs({ tests, images, msPerImage: bench.msPerImage })),
      });
   }

   /** Runs the search that the panel sets, on the active Ghostyle. */
   async function startSearch() {
      if (job || !active || !imagesReady()) return;
      const method = mine.panel.querySelector('input[name="gx-method"]:checked')?.value ?? 'less-paint';
      const tests = Number(mine.tests.value);
      const parent = active.ghostyle;
      const seed = Math.floor(Math.random() * 2 ** 31);
      job = { kind: 'search', stop: false };
      const current = job;
      mine.form.hidden = true;
      mine.result.hidden = true;
      mine.run.hidden = false;
      mine.progress.max = tests;
      mine.progress.value = 0;
      mine.status.textContent = t('gx_mine_progress', { tested: 0, tests, kept: 0 });
      showReading('busy');
      let search = null;
      try {
         search = await runSearch({
            ghostyle: parent,
            method,
            tests,
            seed,
            uv: preview.renderer.atlas().uv,
            evaluate: bench.evaluate,
            stopped: () => current.stop,
            onProgress: progress => {
               mine.progress.value = progress.tested;
               mine.status.textContent = t('gx_mine_progress', { tested: progress.tested, tests, kept: progress.accepted });
               if (progress.kept) searchPreview = { ...parent, shapes: progress.best.shapes };
            },
         });
      } catch (error) {
         logger.warn('The search failed', error);
         notice(t('gx_mine_error'));
      }
      job = null;
      smoother.reset();
      mine.run.hidden = true;
      if (!search || current.cancelled) {
         searchPreview = null;
         prepareMine();
         return;
      }
      if (!results.hasImages(parent.id)) results.setImages(parent.id, search.original.distances, search.original.coverage);
      if (search.reason !== 'improved') {
         searchPreview = null;
         pendingSearch = null;
         prepareMine();
         notice(t(search.reason === 'no-effect' ? 'gx_mine_no_effect' : 'gx_mine_none', { tests: search.tested }), true);
         mine.unavailable.hidden = false;
         mine.unavailable.textContent = noticeBox.textContent;
         return;
      }
      const made = deriveGhostyle(parent, search, { seed, images: startImages.usable().length });
      if (!validateGhostyle(made).ok) {
         searchPreview = null;
         prepareMine();
         notice(t('gx_mine_error'));
         return;
      }
      pendingSearch = { search, made };
      searchPreview = made;
      const images = search.best.score.statuses.length;
      const escaped = score => Math.round(score.escaped * images);
      mine.summary.textContent = search.method === 'less-paint'
         ? t('gx_mine_better_less', {
            before: Math.round((search.original.coverage ?? 0) * 100),
            after: Math.round((search.best.coverage ?? 0) * 100),
         })
         : t('gx_mine_better_colours', { before: escaped(search.original.score), after: escaped(search.best.score), images });
      prepareMine();
   }

   /** Adds the result of the search to the deck, after the Ghostyle it comes from. */
   function keepSearch() {
      if (!pendingSearch) return;
      const { search, made } = pendingSearch;
      pendingSearch = null;
      searchPreview = null;
      if (deck.has(made.id)) made.id = renumberGhostyleId(made.id, deck.has);
      const entry = { id: made.id, url: null, source: 'session', ghostyle: made, text: stringifyGhostyle(made) };
      deck.insertNext(entry);
      results.setImages(made.id, search.best.distances, search.best.coverage);
      openSheet(null);
      notice(t('gx_mine_kept', { name: made.id }), true);
      void showEntry(entry);
   }

   /** Drops the result of the search. */
   function discardSearch() {
      pendingSearch = null;
      searchPreview = null;
      prepareMine();
      renderOverlay();
   }

   // --- 4. Dock and sheets ---------------------------------------------------

   /** Opens one sheet or panel, or closes all of them. Closing the panel stops its search. */
   function openSheet(id) {
      if (id === 'gx-panel-mine' && mineButton.getAttribute('aria-disabled') === 'true') {
         notice(mineReason());
         return;
      }
      if (id === 'gx-sheet-ranking' && rankingButton.getAttribute('aria-disabled') === 'true') {
         notice(t('gx_ranking_no_baseline'));
         return;
      }
      if (id !== 'gx-panel-mine' && job?.kind === 'search') job.stop = true;
      for (const sheet of sheets) sheet.hidden = sheet.id !== id;
      for (const button of sheetOpeners) {
         button.setAttribute('aria-expanded', String(button.getAttribute('aria-controls') === id));
      }
      if (id === 'gx-panel-mine') prepareMine();
      if (id === 'gx-sheet-ranking') renderRanking();
      if (id === 'gx-sheet-info') renderInfo();
      if (id) byId(id).querySelector('[data-close-sheet]')?.focus({ preventScroll: true });
   }

   /** Fills the info sheet from the Ghostyle file and its list entry. */
   function renderInfo() {
      const entry = deck.current();
      if (!entry) return;
      byId('gx-info-title').textContent = entry.id;
      const ghostyle = entry.ghostyle;
      const generator = ghostyle?.generator ?? entry.generator ?? {};
      const measured = ghostyle?.measured ?? entry.measured;
      const sources = { default: 'gx_info_source_default', api: 'gx_info_source_api', session: 'gx_info_source_session' };
      const facts = [
         ['gx_info_tool', generator.tool],
         ['gx_info_parent', generator.parent],
         ['gx_info_method', generator.method],
         ['gx_info_author', ghostyle?.author ?? entry.author],
         ['gx_info_created', ghostyle?.created ?? entry.created],
         ['gx_info_source', t(sources[entry.source] ?? 'gx_info_source_default')],
      ];
      if (Number.isFinite(measured?.escape_rate)) {
         facts.push(['gx_info_measured', t(measured.tool === 'ghostyle-showroom' ? 'gx_info_measured_showroom' : 'gx_info_measured_value', {
            rate: Math.round(measured.escape_rate * 100),
            threshold: (measured.threshold ?? MATCH_THRESHOLD).toFixed(2),
         })]);
      }
      byId('gx-info-facts').replaceChildren(...facts.filter(([, value]) => value).flatMap(([label, value]) => {
         const term = document.createElement('dt');
         term.textContent = t(label);
         const detail = document.createElement('dd');
         detail.textContent = value;
         return [term, detail];
      }));
      byId('gx-download').disabled = !ghostyle;
   }

   /** Downloads the JSON file of the current Ghostyle. */
   function download() {
      const entry = deck.current();
      if (!entry?.ghostyle) return;
      const blob = new Blob([entry.text ?? stringifyGhostyle(entry.ghostyle)], { type: 'application/json' });
      const anchor = document.createElement('a');
      anchor.href = URL.createObjectURL(blob);
      anchor.download = entry.id + '.json';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
   }

   /**
    * Gives a Ghostyle of this session another id: in its file, in the results
    * and in the Ghostyles that were made from it.
    * @param {object} entry Deck entry.
    * @param {string} id New id.
    * @returns {object} The Ghostyle with its new id.
    */
   function renameEntry(entry, id) {
      const old = entry.id;
      deck.rename(old, id);
      results.rename(old, id);
      entry.ghostyle.id = id;
      entry.text = stringifyGhostyle(entry.ghostyle);
      for (const child of deck.list()) {
         if (child.source !== 'session' || child.ghostyle.generator.parent !== old) continue;
         child.ghostyle.generator.parent = id;
         child.text = stringifyGhostyle(child.ghostyle);
      }
      if (pendingSearch?.made.generator.parent === old) pendingSearch.made.generator.parent = id;
      if (active?.id === old) {
         active.id = id;
         root.dataset.activeGhostyle = id;
         writeStored(localStorage, LAST_KEY, id);
      }
      showPosition();
      if (!byId('gx-sheet-info').hidden) renderInfo();
      if (!byId('gx-sheet-ranking').hidden) renderRanking();
      return entry.ghostyle;
   }

   /** Sends a Ghostyle made in this session for a review. If its id is in use, the Ghostyle gets another number. */
   async function publish() {
      const entry = deck.current();
      if (entry?.source !== 'session' || publishing || published.has(entry.id)) return;
      publishing = true;
      publishButton.disabled = true;
      notice(t('gx_publish_sending'), true);
      try {
         const sent = await publishGhostyle(entry.ghostyle, {
            submit: api.submit,
            rename: id => renameEntry(entry, id),
            taken: deck.has,
         });
         published.add(entry.id);
         notice(t(sent.renamed ? 'gx_publish_renamed' : 'gx_publish_sent', { name: sent.id }), true);
      } catch (error) {
         logger.warn('The Ghostyle could not be sent', error);
         notice(t(error.code === 'id_in_use' ? 'gx_publish_in_use' : 'gx_publish_error'), true);
      }
      publishing = false;
      showPosition();
   }

   /** Copies the camera and the visible Ghostyle with a credit and the id of the Ghostyle. */
   async function copy() {
      if (!active || !video.videoWidth || !video.videoHeight) {
         notice(t('lab_snapshot_error'));
         return;
      }
      try {
         const outcome = await copySnapshot(video, overlayLayers, t('player_snapshot_ghostyle', { name: active.id }));
         if (outcome !== 'cancelled') notice(t(outcome === 'copied' ? 'gx_copied' : 'lab_snapshot_' + outcome));
      } catch (error) {
         logger.warn('Could not deliver Ghostmaxxing snapshot', error);
         notice(t('lab_snapshot_error'));
      }
   }

   /** Opens the Ghostyle whose id the person typed. */
   async function find(event) {
      event.preventDefault();
      const input = byId('gx-find-id');
      const status = byId('gx-find-status');
      const id = input.value.trim().toLowerCase();
      if (!ID_PATTERN.test(id)) {
         status.textContent = t('gx_find_invalid');
         return;
      }
      status.textContent = t('measuring_status');
      if (await open(id, { quiet: true })) {
         status.textContent = '';
         input.value = '';
         openSheet(null);
      } else {
         status.textContent = t('gx_find_missing');
      }
   }

   /** Closes the first-run explanation and remembers that it was seen. */
   function dismissCoach() {
      if (coach.hidden) return;
      coach.hidden = true;
      writeStored(localStorage, COACH_KEY, true);
   }

   // --- Wiring ---------------------------------------------------------------

   const swipe = bindSwipe(card, {
      decide: decision => {
         if (decision === 'mine') {
            dismissCoach();
            openSheet('gx-panel-mine');
         } else if (decision === 'previous') {
            goPrevious();
         } else {
            void goNext();
         }
      },
      enabled: () => phase === 'deck' && deck.size > 0 && job?.kind !== 'search' && !pendingSearch,
   });
   startButton.addEventListener('click', () => void start());
   skipButton.addEventListener('click', () => {
      if (phase !== 'baseline' && phase !== 'loading') return;
      wantsNewFace = false;
      forgetResults();
      startImages.clear();
      // A new number, so that a detection that ends late does not start the reading.
      void enterDeck(++generation);
   });
   keepFaceButton.addEventListener('click', () => {
      const saved = archive.active();
      if (phase === 'baseline' && saved) void compareWith(saved, ++generation);
   });
   nextButton.addEventListener('click', () => swipe.fling('next'));
   previousButton.addEventListener('click', () => swipe.fling('previous'));
   byId('gx-coach-close').addEventListener('click', dismissCoach);
   for (const button of sheetOpeners) {
      const target = button.getAttribute('aria-controls');
      button.addEventListener('click', () => {
         const opening = button.getAttribute('aria-expanded') !== 'true';
         openSheet(opening ? target : null);
      });
   }
   for (const button of document.querySelectorAll('[data-close-sheet]')) {
      button.addEventListener('click', () => openSheet(null));
   }
   copyButton.addEventListener('click', () => void copy());
   publishButton.addEventListener('click', () => void publish());
   rankingAllButton.addEventListener('click', () => void measureAll());
   byId('gx-download').addEventListener('click', download);
   byId('gx-find-form').addEventListener('submit', event => void find(event));
   mine.tests.addEventListener('input', updateEstimate);
   mine.start.addEventListener('click', () => void startSearch());
   mine.stop.addEventListener('click', () => { if (job?.kind === 'search') job.stop = true; });
   mine.keep.addEventListener('click', keepSearch);
   mine.discard.addEventListener('click', discardSearch);
   document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
         if (!coach.hidden) dismissCoach();
         else openSheet(null);
         return;
      }
      if (phase !== 'deck' || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest?.('.gx-sheet:not([hidden]), .gx-panel:not([hidden]), input, textarea, select')) return;
      if (event.key === 'ArrowRight') swipe.fling('next');
      else if (event.key === 'ArrowLeft') swipe.fling('previous');
      else return;
      event.preventDefault();
   });
   /** Stops the camera and all the work. */
   function release() {
      generation += 1;
      if (job) {
         job.stop = true;
         job.cancelled = true;
      }
      clearTimeout(timer);
      clearTimeout(skipTimer);
      collector.cancel();
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      detection = null;
      meshPoints = null;
      person.stop();
      question.close();
      startImages.clear();
   }

   /** Goes back to the first step, without a face. */
   function backToInvite() {
      baseline = null;
      faceId = null;
      wantsNewFace = false;
      forgetResults();
      openSheet(null);
      video.srcObject = null;
      setControls(false);
      setPhase('invite');
      showReading('empty');
      showDirections();
      notice('');
      hint.textContent = '';
      setProgress(0);
      startButton.disabled = false;
      showWayOut();
      showInvite();
   }

   window.addEventListener('pagehide', release);
   window.addEventListener('pageshow', event => {
      // The camera was released when the page was put aside. Ask again.
      if (event.persisted) backToInvite();
   });
   onFaceArchiveChange(followArchive);
   newFaceButton.setEnabled(true);
   showInvite();
}

initGhostmaxxing();
