/**
 * @module ghostyle-player/assist
 * @description
 * The help for makeup in the Editor. It answers three questions while a
 * person draws: how much of the face has paint, if the recognition model still
 * matches the face, and in which directions of the head.
 *
 * The parts come from Ghostyle Showroom, so the two tools give the same
 * reading: the clean reading (`baseline.js`), the two detections and the
 * threshold (`face-check.mjs`, `reading.js`), the paint share (`coverage.js`),
 * the directions (`pose.js`) and the makeup guide (`occlusion.js`).
 *
 * The recognition model loads only when the person starts the reading. If a
 * saved face is in use, the reading compares with it. Without one, the Editor
 * takes a clean reading and saves it as a face in this browser (Saved Faces).
 * The "+" in the bar takes a clean reading of a new face. Nothing is sent.
 *
 * Before a reading, the Editor makes sure that the person in front of the
 * camera is the person of the face in use (`saved-faces/person-check.js`). Not
 * in Makeup mode: real makeup can also give a large distance.
 */
import { createFaceArchive, onFaceArchiveChange } from '../face-archive.js';
import { captureThumbnail } from '../face-thumbnails.js';
import { t } from '../i18n.js';
import { detectInTwoPasses } from '../face-check.mjs';
import { createNewFaceButton } from '../saved-faces/new-face.js';
import { createPersonCheck } from '../saved-faces/person-check.js';
import { createFaceQuestion } from '../saved-faces/question.js';
import { saveReading } from '../saved-faces/save.js';
import { startStorageText, storageText } from '../saved-faces/text.js';
import { createApproximateDetector, createFaceDetector } from '../workshop/media.js';
import { createFaceBaseline, createFaceGate } from '../ghostmaxxing/baseline.js';
import { createPaintMeter } from '../ghostmaxxing/coverage.js';
import { createStartImages } from '../ghostmaxxing/images.js';
import { createMeter } from '../ghostmaxxing/meter.js';
import { createMakeupGuide } from '../ghostmaxxing/occlusion.js';
import { directionOf, headPose, meanPose } from '../ghostmaxxing/pose.js';
import { classifyReading, compositeFrame, createReadingSmoother, statusForDistance } from '../ghostmaxxing/reading.js';
import { createResults } from '../ghostmaxxing/results.js';

const MEASURE_MS = 450;
/** Directions with a result after which the Editor does not ask for more. */
const ENOUGH_DIRECTIONS = 3;
/** The one row of `createResults`: the Ghostyle on the camera. */
const SHOWN = 'shown';

/**
 * Creates the help for makeup.
 * @param {object} page Parts of the page.
 * @param {HTMLElement} page.root Element that contains the meter. It gets `data-reading`, `data-makeup` and `data-guide`.
 * @param {HTMLVideoElement} page.video Camera.
 * @param {HTMLCanvasElement} page.layer Ghostyle layer, with the camera dimensions.
 * @param {function(string): void} page.notice Shows a short message over the camera.
 * @param {function(): void} page.live Called before a step that needs the moving face and the whole picture.
 * @param {Console} page.logger Diagnostic logger.
 * @returns {object} Operations of the help.
 */
export function createAssist({ root, video, layer, notice, live, logger }) {
   const byId = id => root.querySelector('#' + id);
   const measureButton = byId('player-measure');
   const makeupButton = byId('player-makeup');
   const hint = byId('player-target-hint');
   const ring = byId('gx-target-progress');
   const meter = createMeter(root);
   const paintShare = createPaintMeter(layer);
   const collector = createFaceBaseline(video);
   const person = createPersonCheck(createFaceGate(video));
   const question = createFaceQuestion(root.querySelector('.player-camera'));
   const newFaceButton = createNewFaceButton(() => void start(true));
   const guide = createMakeupGuide(video);
   const smoother = createReadingSmoother();
   const results = createResults();
   const archive = createFaceArchive();
   const startImages = createStartImages();
   const canvas = document.createElement('canvas');
   // The recognition model reads the pixels of this canvas at each measurement.
   canvas.getContext('2d', { willReadFrequently: true });

   let detect = null;
   /** The clean reading or the saved face to compare with, or null before the first one. */
   let baseline = null;
   /** Number of the saved face that `baseline` comes from, or null. */
   let faceId = null;
   /** True while a new face is saved: its number is not known yet. */
   let savingFace = false;
   /** `off`, `loading`, `baseline` while the clean reading is taken, `on`. */
   let phase = 'off';
   let cameraReady = false;
   let run = 0;
   let makeup = false;
   let meshes = [];
   let accepted = 0;
   let reference = { yaw: 0, pitch: 0 };
   let direction = null;
   let lastFound = null;
   let lastMeasure = 0;
   let turnHintShown = false;
   /** Changes with each Ghostyle and each mode, so that a late measurement is not used. */
   let subject = 0;

   function setPhase(next) {
      phase = next;
      root.dataset.reading = next;
      const label = next === 'off' ? 'player_measure' : 'player_measure_cancel';
      measureButton.dataset.i18n = label;
      measureButton.textContent = t(label);
      // While the reading is on, the "+" in the bar takes a new face.
      measureButton.hidden = next === 'on';
      showNewFace();
      byId('player-target').hidden = next !== 'loading' && next !== 'baseline';
      byId('gx-check').hidden = next !== 'on';
   }

   /** The "+" is off without a camera, and while a reading starts. */
   function showNewFace() {
      newFaceButton.setEnabled(cameraReady && (phase === 'off' || phase === 'on'));
   }

   function setProgress(share) {
      const filled = Math.max(0, Math.min(100, share * 100));
      ring.setAttribute('stroke-dasharray', filled + ' ' + (100 - filled));
   }

   function showDirections() {
      const live = phase === 'on' && !makeup ? results.get(SHOWN)?.live ?? {} : null;
      meter.showDirections(live, direction);
   }

   /** Forgets the readings of the Ghostyle that was on the camera. */
   function restart() {
      subject += 1;
      smoother.reset();
      results.clear();
      if (phase === 'on') meter.show('waiting');
      showDirections();
   }

   function collect() {
      collector.start();
      startImages.clear();
      meshes = [];
      accepted = 0;
      setProgress(0);
   }

   /** Compares with a saved face. */
   function compareWith(face) {
      collector.cancel();
      baseline = { descriptor: face.descriptor };
      faceId = face.id;
      question.close();
      person.begin(face.descriptor, performance.now());
      reference = { yaw: 0, pitch: 0 };
      turnHintShown = false;
      setPhase('on');
      restart();
      notice(t('faces_used', { id: face.id }));
   }

   /** Saves the clean reading as the face in use, for the other tools and for the next start. */
   async function saveFace(reading, box) {
      savingFace = true;
      try {
         const thumbnail = await captureThumbnail(video, box).catch(() => null);
         const face = await saveReading(archive, {
            tool: 'ghostyle-editor', reading, thumbnail, images: startImages.canvases(),
         });
         if (baseline === reading) faceId = face.id;
      } catch (error) {
         logger.warn('Could not save the clean reading', error);
         notice(t('lab_face_storage_error'));
      }
      startImages.clear();
      savingFace = false;
      followArchive();
   }

   /** Says over the camera what the start does, with the face in use or without, and where the data goes. */
   function showTarget(useSaved) {
      const saved = useSaved ? archive.active() : null;
      byId('player-target-title').textContent = saved ? t('faces_used', { id: saved.id }) : t('gx_invite_title');
      byId('player-target-storage').textContent = saved ? startStorageText(archive.read()) : storageText(archive.read().hours);
   }

   /** Ends the reading. */
   function stop() {
      run += 1;
      collector.cancel();
      baseline = null;
      faceId = null;
      person.stop();
      question.close();
      setPhase('off');
      meter.show('empty');
      restart();
   }

   /** Follows a change of the face in use, from Saved Faces or from a different tool. */
   function followArchive() {
      if (savingFace || phase === 'off' || phase === 'loading') return;
      const saved = archive.active();
      if (saved && saved.id !== faceId) {
         run += 1;
         compareWith(saved);
      } else if (!saved && faceId !== null) {
         if (phase === 'on') {
            stop();
         } else {
            // Deleted while a new face is taken. The new reading goes on.
            baseline = null;
            faceId = null;
         }
      }
   }

   /**
    * Loads the recognition model, then compares with the face in use, or takes a
    * clean reading. A click during these steps stops them.
    * @param {boolean} [newFace] Takes a clean reading also with a face in use.
    */
   async function start(newFace = false) {
      const token = ++run;
      if (phase === 'loading' || phase === 'baseline') {
         collector.cancel();
         setPhase(baseline ? 'on' : 'off');
         restart();
         return;
      }
      live();
      question.close();
      showTarget(!newFace);
      setPhase('loading');
      setProgress(0);
      hint.textContent = t('player_measure_loading');
      try {
         if (!detect) {
            const standard = await createFaceDetector(globalThis.faceapi);
            const approximate = createApproximateDetector(globalThis.faceapi);
            // The first detection compiles the model and can take seconds. It is not a part of the reading.
            await standard(video);
            detect = { standard, approximate };
         }
      } catch (error) {
         logger.warn('Ghostyle Editor recognition model unavailable', error);
         if (token !== run) return;
         setPhase(baseline ? 'on' : 'off');
         notice(t('player_measure_error'));
         return;
      }
      if (token !== run) return;
      const saved = newFace ? null : archive.active();
      if (saved) {
         compareWith(saved);
         return;
      }
      // To follow a change of the face in use during the reading.
      faceId = archive.active()?.id ?? null;
      showTarget(false);
      hint.textContent = t('gx_hint_hold');
      collect();
      setPhase('baseline');
   }

   /** Offers one camera frame to the clean reading. */
   async function takeBaseline(mesh) {
      const token = run;
      const result = await detect.standard(video);
      if (token !== run || phase !== 'baseline') return;
      const progress = collector.offer(result);
      if (progress.accepted > accepted) {
         meshes.push(mesh);
         startImages.add(video, null);
      }
      accepted = progress.accepted;
      hint.textContent = t(progress.hint);
      setProgress(progress.share);
      if (progress.status === 'failed') collect();
      if (progress.status !== 'done') return;
      baseline = progress.baseline;
      faceId = null;
      person.taken(baseline.descriptor, performance.now());
      void saveFace(baseline, result.detection.box);
      reference = meanPose(meshes);
      turnHintShown = false;
      setPhase('on');
      restart();
   }

   /** Looks at the camera without the Ghostyle: a different person must answer before the results go on. */
   async function checkPerson(present) {
      if (!person.due(performance.now(), present)) return;
      const token = run;
      const result = await detect.standard(video);
      if (token !== run || phase !== 'on') return;
      const different = person.offer(result, performance.now()) === 'different';
      if (!different) {
         question.close();
      } else if (!question.open) {
         question.ask({
            face: archive.active(),
            message: 'faces_question',
            params: { id: faceId },
            answers: [
               { label: 'faces_new', run: () => void start(true) },
               { label: 'faces_question_me', run: person.trust },
            ],
         });
      }
   }

   /** Measures the distance from the clean reading, on the camera frame with the Ghostyle. */
   async function measure(present) {
      const measured = subject;
      if (!makeup) {
         await checkPerson(present);
         if (measured !== subject || phase !== 'on') return;
         if (present && person.blocks(performance.now())) {
            smoother.reset();
            meter.show(person.state === 'different' ? 'person' : 'waiting');
            return;
         }
      }
      // In makeup mode the Ghostyle is only a guide: the reading is the real face.
      const found = await detectInTwoPasses(detect.standard, detect.approximate,
         makeup ? video : compositeFrame(video, [layer], canvas));
      if (measured !== subject || phase !== 'on') return;
      // The approximate detection can find a face in an empty frame. It counts only where the mesh shows a face.
      const result = found.detection === 'standard' || present ? found.result : null;
      if (result) lastFound = found.detection;
      if (!result && !present) {
         smoother.reset();
         meter.show('noface');
         return;
      }
      const distance = smoother.push(classifyReading(result?.descriptor ?? null, baseline.descriptor).distance);
      const status = statusForDistance(distance, true);
      if (status === 'far' && !makeup && person.state === 'checking') {
         // Not a good result while the person can be a different one.
         meter.show('waiting');
         if (person.hint) notice(t(person.hint));
         return;
      }
      meter.show(status, distance, lastFound);
      if (makeup) return;
      results.addLive(SHOWN, direction, distance, meter.last.coverage);
      showDirections();
      const seen = results.get(SHOWN).directions.length;
      if ((status === 'far' || status === 'absent') && seen < ENOUGH_DIRECTIONS && !turnHintShown) {
         turnHintShown = true;
         notice(t('gx_hint_turn'));
      }
   }

   function setMakeup(enabled) {
      if (enabled) live();
      makeup = enabled;
      // With real makeup, the check cannot tell if the person is a different one.
      person.trust();
      question.close();
      makeupButton.setAttribute('aria-pressed', String(enabled));
      root.toggleAttribute('data-makeup', enabled);
      byId('gx-mode').hidden = !enabled;
      guide.reset();
      delete root.dataset.guide;
      restart();
      notice(t(enabled ? 'gx_makeup_on' : 'gx_makeup_off'));
   }

   measureButton.addEventListener('click', () => void start(false));
   makeupButton.addEventListener('click', () => setMakeup(!makeup));
   onFaceArchiveChange(followArchive);
   setPhase('off');

   return {
      /** The mesh model is ready: the makeup guide can choose its points. */
      setTopology: guide.setTopology,
      /** Another Ghostyle, or a changed one, is on the camera. */
      changed: restart,
      /** The camera is on: the person can start the reading. */
      setCamera(ready) {
         cameraReady = ready;
         showNewFace();
         measureButton.disabled = !ready;
         makeupButton.disabled = !ready;
      },
      /**
       * Takes one camera frame. The Ghostyle layer must have the paint of this frame.
       * @param {?object[]} mesh MediaPipe landmarks, or null when no face is found.
       * @param {boolean} present Whether the geometry shows a face.
       * @returns {Promise<void>} Ends after the measurement.
       */
      async frame(mesh, present) {
         const now = performance.now();
         direction = directionOf(headPose(mesh), reference);
         if (makeup) root.dataset.guide = guide.update(mesh, now) ? 'visible' : 'hidden';
         try {
            if (phase === 'baseline') {
               await takeBaseline(mesh);
            } else if (now - lastMeasure >= MEASURE_MS) {
               lastMeasure = now;
               meter.showPaint(paintShare(mesh));
               if (phase === 'on') await measure(present);
            }
         } catch (error) {
            logger.warn('Ghostyle Editor reading failed', error);
         }
      },
      /** Forgets the clean reading, when the page closes. */
      stop,
      /** Read-only state for diagnostics and browser tests. */
      state: () => ({
         reading: phase, face: faceId, makeup, direction, ...meter.last, directions: results.get(SHOWN)?.directions ?? [],
      }),
   };
}
