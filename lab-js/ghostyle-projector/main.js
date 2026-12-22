/**
 * @module ghostyle-projector/main
 * @description Wires the page of the Ghostyle Projector prototype. A webcam
 * on the projector finds the face. The page calibrates the projector
 * against the webcam, then projects the points of the face mesh on the
 * face. The camera image stays in the browser.
 */
import { initI18n, t } from '../i18n.js';
import { loadFaceMesh } from '../workshop/media.js';
import { findSpot, gridPoints } from './calibration.js';
import { NO_LIGHT, drawGuide } from './draw.js';
import { applyHomography, fitRobust } from './homography.js';

// Size of the projector image of the simulation, in pixels.
const SIMULATED_SIZE = [1280, 720];
// The simulation puts the projector image in the middle of the camera
// image, smaller and turned by 2 degrees. A real projector and a real
// webcam do not agree either.
const SIMULATED_SHARE = 0.62;
const SIMULATED_TURN = 2 * Math.PI / 180;
// Full white gives the dot with the most contrast for the webcam.
const DOT_LIGHT = '#ffffff';
// The webcam must find a dot at the same place, within this distance in
// camera pixels, against the dark frame before it and the one after it.
const SAME_SPOT = 1.5;
// The simulation makes the camera image darker by this share, as a webcam
// does in a room with low light. A white wall then has room to get lighter.
const SIMULATED_DARK = 0.45;
// A calibration with a larger mean error than this, in projector pixels, gets a warning.
const GOOD_ERROR = 4;

/**
 * Starts the page: reads the controls, opens the camera and the projector
 * window when the person asks, and runs the picture loop.
 */
function initProjector() {
   initI18n();
   const byId = id => document.getElementById(id);
   const video = byId('projector-video');
   const view = byId('projector-view');
   const cameras = byId('projector-camera');
   const startCamera = byId('start-projector-camera');
   const openOutput = byId('open-projector-window');
   const simulate = byId('simulate-projector');
   const calibrate = byId('calibrate-projector');
   const delay = byId('projector-delay');
   const calibrationResult = byId('projector-calibration-result');
   const showPoints = byId('projector-points');
   const showContours = byId('projector-contours');
   const holdButton = byId('projector-hold');
   const status = byId('projector-status');
   const scratch = document.createElement('canvas');
   const simulated = byId('projector-simulated');
   const simulatedPanel = byId('projector-simulated-panel');
   [simulated.width, simulated.height] = SIMULATED_SIZE;

   let stream = null;
   let detector = null;
   let detectorError = false;
   let popup = null;
   /** The canvas that the projector shows: in the projector window, or the simulated one. */
   let output = null;
   /** `{matrix, camera: [w, h], projector: [w, h]}` after a calibration. */
   let calibration = null;
   let calibrating = false;
   let hold = false;
   let landmarks = null;
   let lastStatus = '';

   /**
    * Shows a message.
    * @param {HTMLElement} element Target.
    * @param {string} key Translation key, or an empty string for no message.
    * @param {object} [params] Values for the message.
    * @param {boolean|'attention'} [error=false] True for a failure. `'attention'` for a result to check.
    */
   function report(element, key, params = {}, error = false) {
      element.textContent = key ? t(key, params) : '';
      element.toggleAttribute('data-error', error === true);
      element.toggleAttribute('data-attention', error === 'attention');
   }

   /** Reads a colour of the tool palette from the stylesheet. */
   const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

   /** Shows the next thing to do, or the state of the projection. */
   function refreshStatus() {
      let key = hold ? 'projector_holding' : 'projector_following';
      let error = false;
      if (calibrating) return;
      if (!stream) key = 'projector_need_camera';
      else if (detectorError) [key, error] = ['projector_model_error', true];
      else if (!detector) key = 'projector_loading';
      else if (!output) key = 'projector_need_output';
      else if (!calibration) key = 'projector_need_calibration';
      else if (!landmarks && !hold) key = 'projector_no_face';
      if (key + error === lastStatus) return;
      lastStatus = key + error;
      report(status, key, {}, error);
      // "No face found" has the yellow and black stripes in all the tools.
      status.toggleAttribute('data-no-face', key === 'projector_no_face');
   }

   /** Enables each control only when its step is possible. */
   function refreshControls() {
      calibrate.disabled = calibrating || !stream || !output;
      openOutput.disabled = calibrating;
      simulate.disabled = calibrating;
      cameras.disabled = calibrating || cameras.options.length < 2;
      holdButton.setAttribute('aria-pressed', String(hold));
      simulatedPanel.hidden = output !== simulated;
      refreshStatus();
   }

   /**
    * Gives the transform of the simulation, from projector pixels to camera
    * pixels, as the six numbers of a canvas transform.
    * @returns {number[]} `[a, b, c, d, e, f]`.
    */
   function simulatedTransform() {
      const scale = SIMULATED_SHARE * video.videoWidth / simulated.width;
      const a = scale * Math.cos(SIMULATED_TURN);
      const b = scale * Math.sin(SIMULATED_TURN);
      const cx = simulated.width / 2;
      const cy = simulated.height / 2;
      return [a, b, -b, a, video.videoWidth / 2 - a * cx + b * cy, video.videoHeight / 2 - b * cx - a * cy];
   }

   /**
    * Paints what the webcam sees. In the simulation, the function adds the
    * light of the simulated projector to the camera frame.
    * @param {HTMLCanvasElement} canvas Target, which takes the size of the camera frame.
    * @returns {CanvasRenderingContext2D} Context of the target.
    */
   function paintCameraView(canvas) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
         canvas.width = video.videoWidth;
         canvas.height = video.videoHeight;
      }
      const ctx = canvas.getContext('2d', { willReadFrequently: canvas === scratch });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(video, 0, 0);
      if (output === simulated) {
         ctx.globalAlpha = SIMULATED_DARK;
         ctx.fillStyle = NO_LIGHT;
         ctx.fillRect(0, 0, canvas.width, canvas.height);
         ctx.globalAlpha = 1;
         ctx.globalCompositeOperation = 'lighter';
         ctx.setTransform(...simulatedTransform());
         ctx.drawImage(simulated, 0, 0);
         ctx.setTransform(1, 0, 0, 1, 0, 0);
         ctx.globalCompositeOperation = 'source-over';
      }
      return ctx;
   }

   /** Removes a calibration that is for a different camera or projector size. */
   function checkCalibration() {
      if (!calibration || calibrating) return;
      const same = output && calibration.projector[0] === output.width && calibration.projector[1] === output.height
         && calibration.camera[0] === video.videoWidth && calibration.camera[1] === video.videoHeight;
      if (same) return;
      calibration = null;
      report(calibrationResult, 'projector_calibration_lost', {}, 'attention');
      refreshControls();
   }

   /** Runs for each frame of the screen: finds the face, paints the projector and the camera view. */
   function frame() {
      requestAnimationFrame(frame);
      if (!stream || !video.videoWidth) return;
      checkCalibration();
      if (!calibrating) {
         if (detector && !hold) {
            try {
               landmarks = detector.detectForVideo(video, performance.now()).faceLandmarks[0] ?? null;
            } catch (error) {
               console.warn('Could not read the face mesh of this frame', error);
            }
         }
         if (output) {
            const mesh = calibration && landmarks
               ? landmarks.map(point => applyHomography(calibration.matrix, point.x * video.videoWidth, point.y * video.videoHeight))
               : null;
            drawGuide(output.getContext('2d'), mesh, {
               points: showPoints.checked,
               contours: showContours.checked,
               hold: hold && Boolean(calibration),
               light: token('--gm-tool-green'),
            });
         }
         refreshStatus();
      }
      paintCameraView(view);
      view.hidden = false;
   }

   /**
    * Opens the camera that the person selected, and loads the face model
    * the first time.
    * @param {string} [deviceId] Camera to open. The default is the choice of the browser.
    */
   async function openCamera(deviceId) {
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      landmarks = null;
      refreshControls();
      try {
         const next = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, ...(deviceId ? { deviceId: { exact: deviceId } } : {}) },
            audio: false,
         });
         video.srcObject = next;
         await video.play();
         stream = next;
      } catch (error) {
         console.warn('Could not start the camera', error);
         lastStatus = '';
         status.removeAttribute('data-no-face');
         report(status, 'projector_camera_error', {}, true);
         return;
      }
      const current = stream.getVideoTracks()[0]?.getSettings().deviceId;
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter(device => device.kind === 'videoinput');
      cameras.replaceChildren(...devices.map((device, i) => {
         const option = new Option(device.label || t('projector_camera_number', { number: i + 1 }), device.deviceId);
         option.selected = device.deviceId === current;
         return option;
      }));
      refreshControls();
      if (detector || detectorError) return;
      try {
         ({ detector } = await loadFaceMesh());
      } catch (error) {
         console.warn('Could not load the face model', error);
         detectorError = true;
      }
      refreshControls();
   }

   /** Changes between a held picture and a picture that follows the face. */
   function toggleHold() {
      hold = !hold;
      refreshControls();
   }

   /**
    * Handles the Space key in the page and in the projector window. Space
    * does not press the button that has the focus: a person with paint on
    * the hands must not start a calibration by mistake.
    * @param {KeyboardEvent} event Key event.
    */
   function onKey(event) {
      if (event.code !== 'Space' || event.target?.matches?.('input[type="number"], select, textarea')) return;
      event.preventDefault();
      if (event.type === 'keydown' && !event.repeat) toggleHold();
   }

   /** Gives the projector canvas the size of its window, in device pixels. */
   function sizePopupCanvas() {
      if (!popup || popup.closed || output === simulated || !output) return;
      const ratio = popup.devicePixelRatio || 1;
      output.width = Math.max(1, Math.round(popup.innerWidth * ratio));
      output.height = Math.max(1, Math.round(popup.innerHeight * ratio));
   }

   /**
    * Opens the window for the projector. The window is black. It has one
    * canvas and a note that goes away in full screen.
    */
   function openProjectorWindow() {
      popup = window.open('', 'ghostmaxxing-projector', 'popup,width=960,height=540');
      if (!popup) {
         lastStatus = '';
         report(status, 'projector_popup_blocked', {}, true);
         return;
      }
      const doc = popup.document;
      doc.title = 'Ghostyle Projector';
      doc.documentElement.lang = document.documentElement.lang;
      const canvas = doc.createElement('canvas');
      const note = doc.createElement('p');
      note.textContent = t('projector_window_note');
      Object.assign(doc.body.style, { margin: '0', overflow: 'hidden', background: NO_LIGHT, cursor: 'none' });
      Object.assign(canvas.style, { display: 'block', width: '100vw', height: '100vh' });
      Object.assign(note.style, {
         position: 'fixed', left: '0', right: '0', top: '40%', margin: '0', textAlign: 'center',
         font: '16px sans-serif', color: token('--gm-tool-muted'),
      });
      doc.body.replaceChildren(canvas, note);
      simulate.checked = false;
      output = canvas;
      sizePopupCanvas();
      popup.addEventListener('resize', sizePopupCanvas);
      doc.addEventListener('fullscreenchange', () => { note.hidden = Boolean(doc.fullscreenElement); });
      doc.addEventListener('keydown', event => {
         if (event.code === 'KeyF') doc.documentElement.requestFullscreen?.().catch(() => {});
         onKey(event);
      });
      doc.addEventListener('keyup', onKey);
      popup.addEventListener('pagehide', () => {
         if (output === canvas) output = null;
         popup = null;
         refreshControls();
      });
      refreshControls();
   }

   /**
    * Waits for the projector and the webcam to show a new picture, then
    * reads what the webcam sees.
    * @returns {Promise<ImageData>} Pixels of the camera view.
    */
   async function grabFrame() {
      const wait = Math.max(0, Number(delay.value) || 0);
      await new Promise(resolve => setTimeout(resolve, wait));
      await new Promise(resolve => {
         if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => resolve());
         else requestAnimationFrame(() => resolve());
      });
      const ctx = paintCameraView(scratch);
      return ctx.getImageData(0, 0, scratch.width, scratch.height);
   }

   /**
    * Shows the dots one at a time, finds each of them with the webcam, and
    * fits the homography from camera pixels to projector pixels.
    */
   async function runCalibration() {
      if (calibrating || !output || !stream) return;
      calibrating = true;
      calibration = null;
      refreshControls();
      const target = output;
      const ctx = target.getContext('2d');
      const size = [target.width, target.height];
      const dots = gridPoints(...size);
      const radius = Math.max(4, size[1] * 0.014);
      const blank = () => {
         ctx.setTransform(1, 0, 0, 1, 0, 0);
         ctx.fillStyle = NO_LIGHT;
         ctx.fillRect(0, 0, ...size);
      };
      const pairs = [];
      try {
         blank();
         let off = await grabFrame();
         for (const [i, [x, y]] of dots.entries()) {
            report(status, 'projector_calibrating', { number: i + 1, total: dots.length });
            ctx.fillStyle = DOT_LIGHT;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, 2 * Math.PI);
            ctx.fill();
            const on = await grabFrame();
            blank();
            const after = await grabFrame();
            if (output !== target || target.width !== size[0] || target.height !== size[1]) throw new Error('The projector changed');
            // The dot must come with the light and go with it, at the same
            // place. A movement in front of the webcam does not go back.
            const spots = [off, after].map(dark => (
               on.width === dark.width && on.height === dark.height ? findSpot(on.data, dark.data, on.width, on.height) : null
            ));
            if (spots[0] && spots[1] && Math.hypot(spots[0].x - spots[1].x, spots[0].y - spots[1].y) <= SAME_SPOT) {
               pairs.push({ from: [(spots[0].x + spots[1].x) / 2, (spots[0].y + spots[1].y) / 2], to: [x, y] });
            }
            off = after;
         }
         blank();
         const fit = pairs.length >= 4 ? fitRobust(pairs) : null;
         if (fit) {
            calibration = { matrix: fit.matrix, camera: [video.videoWidth, video.videoHeight], projector: size };
            report(calibrationResult, 'projector_calibrated', {
               found: fit.used, total: dots.length, error: fit.error.toFixed(1),
            }, fit.error > GOOD_ERROR || fit.used < dots.length / 2 ? 'attention' : false);
         } else {
            report(calibrationResult, 'projector_calibration_failed', { found: pairs.length, total: dots.length }, true);
         }
      } catch (error) {
         console.warn('The calibration stopped', error);
         report(calibrationResult, 'projector_calibration_stopped', {}, true);
      }
      calibrating = false;
      lastStatus = '';
      refreshControls();
   }

   startCamera.addEventListener('click', () => openCamera(cameras.value || undefined));
   cameras.addEventListener('change', () => openCamera(cameras.value));
   openOutput.addEventListener('click', openProjectorWindow);
   simulate.addEventListener('change', () => {
      if (simulate.checked) {
         popup?.close();
         output = simulated;
      } else if (output === simulated) {
         output = null;
      }
      refreshControls();
   });
   calibrate.addEventListener('click', runCalibration);
   holdButton.addEventListener('click', toggleHold);
   document.addEventListener('keydown', onKey);
   document.addEventListener('keyup', onKey);
   window.addEventListener('pagehide', () => popup?.close());
   refreshControls();
   requestAnimationFrame(frame);
}

initProjector();
