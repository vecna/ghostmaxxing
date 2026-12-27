/**
 * @module join-research/camera
 * @description
 * The camera and the face landmarks of the Join the research page, and the
 * cut of one picture. MediaPipe gives the position of the face and the head
 * angles. This page has no face-recognition model and makes no descriptor.
 */
import { MEDIAPIPE_FACE_LANDMARKER_URL, MEDIAPIPE_TASKS_VISION_URL, MEDIAPIPE_WASM_URL } from '../mediapipe-urls.js';
import { MAX_BYTES, PAD_COLOUR, readCamera } from './frames.js';

/**
 * Open the front camera, without sound.
 * @param {HTMLVideoElement} video
 * @returns {Promise<{stop:function():void}>}
 */
export async function openCamera(video) {
   const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      audio: false,
   });
   const stop = () => {
      stream.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
   };
   try {
      video.srcObject = stream;
      await video.play();
   } catch (error) {
      stop();
      throw error;
   }
   return { stop };
}

let landmarker = null;
let lastTime = 0;

/**
 * Load MediaPipe FaceLandmarker one time. It looks for two faces, because the
 * server refuses a picture with more than one face.
 * @returns {Promise<{read:function(HTMLCanvasElement, number):object}>}
 *   `read` gives the result of `readCamera` for a frame of `copyFrame`.
 */
export async function loadReader() {
   landmarker ||= (async () => {
      const { FaceLandmarker, FilesetResolver } = await import(MEDIAPIPE_TASKS_VISION_URL);
      const files = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      const create = (delegate) => FaceLandmarker.createFromOptions(files, {
         baseOptions: { modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_URL, delegate },
         runningMode: 'VIDEO',
         numFaces: 2,
         outputFacialTransformationMatrixes: true,
      });
      return create('GPU').catch(() => create('CPU'));
   })();
   try {
      const model = await landmarker;
      return {
         read(frame, now) {
            // MediaPipe needs a time that goes up at each call.
            lastTime = Math.max(lastTime + 1, now);
            return readCamera(model.detectForVideo(frame, lastTime), frame.width, frame.height);
         },
      };
   } catch (error) {
      landmarker = null;
      throw error;
   }
}

/**
 * Cut the face from a video frame: a square JPEG with a border
 * around the face. The canvas gives a file with no metadata. The picture is
 * not a mirror image.
 *
 * @param {HTMLCanvasElement} frame A copy of the video frame that gave the plan.
 * @param {object} plan From `cutPlan`.
 * @returns {Promise<?Blob>} null when the browser cannot make a file below the limit of the server.
 */
export async function cutPicture(frame, plan) {
   const canvas = document.createElement('canvas');
   canvas.width = plan.output;
   canvas.height = plan.output;
   const context = canvas.getContext('2d');
   const scale = plan.output / plan.side;
   context.fillStyle = PAD_COLOUR;
   context.fillRect(0, 0, plan.output, plan.output);
   context.imageSmoothingQuality = 'high';
   context.drawImage(frame, plan.crop.x, plan.crop.y, plan.crop.width, plan.crop.height,
      plan.pad.x * scale, plan.pad.y * scale, plan.crop.width * scale, plan.crop.height * scale);
   for (const quality of [0.9, 0.8, 0.65]) {
      const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', quality); });
      if (blob && blob.type === 'image/jpeg' && blob.size <= MAX_BYTES) return blob;
   }
   return null;
}

/** A copy of the present video frame, for a reading and a cut of the same image. */
export function copyFrame(video, canvas = document.createElement('canvas')) {
   canvas.width = video.videoWidth;
   canvas.height = video.videoHeight;
   canvas.getContext('2d').drawImage(video, 0, 0);
   return canvas;
}
