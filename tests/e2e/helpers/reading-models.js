import { readFileSync } from 'node:fs';

const atlas = JSON.parse(readFileSync('data/face_canonical_uv.json', 'utf8'));

/** The mocked face: the UV map as a photograph, scaled into the frame. */
export const FACE = { offset: 0.1, scale: 0.8 };

/**
 * Replaces the models with controlled observations. A frame taken from the
 * camera gets `gxRaw`, a composited canvas gets `gxComposite`, as the first
 * descriptor value. `null` means no face.
 */
export async function mockModels(page) {
   await page.addInitScript(() => {
      window.gxRaw = 0;
      window.gxComposite = 0.3;
      window.gxCameraRequests = 0;
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = constraints => {
         window.gxCameraRequests += 1;
         return original(constraints);
      };
   });
   await page.route('/lab-js/vendor/face-api.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `
         const net = { loadFromUri: async () => {} };
         function observe(frame) {
            const composite = frame instanceof HTMLCanvasElement;
            const value = !composite ? window.gxRaw : window.gxCompositeFn ? window.gxCompositeFn(frame) : window.gxComposite;
            if (value === null) return null;
            const width = frame.videoWidth || frame.width;
            const height = frame.videoHeight || frame.height;
            const positions = Array.from({ length: 68 }, (_, index) => ({
               x: width * (0.4 + 0.003 * index), y: height * 0.5,
            }));
            positions[36] = { x: width * 0.42, y: height * 0.45 };
            positions[45] = { x: width * 0.58, y: height * 0.45 };
            positions[30] = { x: width * 0.5, y: height * 0.52 };
            const descriptor = new Float32Array(128);
            descriptor[0] = value;
            return {
               descriptor,
               landmarks: { positions },
               detection: { score: 0.99, box: { x: width * 0.3, y: height * 0.2, width: width * 0.4, height: height * 0.6 } },
            };
         }
         window.faceapi = {
            TinyFaceDetectorOptions: class { constructor(options = {}) { Object.assign(this, options); } },
            nets: { tinyFaceDetector: net, faceLandmark68Net: net, faceRecognitionNet: net },
            // With gxOnlyApproximate, only the detection with the score threshold of 0.1 finds the face.
            detectSingleFace: (frame, options) => ({
               withFaceLandmarks: () => {
                  const found = () => (window.gxOnlyApproximate && !(options?.scoreThreshold < 0.5) ? undefined : observe(frame));
                  const result = Promise.resolve(found());
                  result.withFaceDescriptor = async () => {
                     if (window.gxAutoMeasureGate && window.gstmxxTool?.getState().job === 'auto') {
                        await window.gxAutoMeasureGate;
                     }
                     return found();
                  };
                  return result;
               },
            }),
         };
      `,
   }));
   const mesh = atlas.uv.map(([u, v]) => ({ x: FACE.offset + FACE.scale * u, y: FACE.offset + FACE.scale * (1 - v), z: 0 }));
   await page.route('/lab-js/vendor/tasks-vision@0.10.35.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `
         const MESH = ${JSON.stringify(mesh)};
         export class FilesetResolver { static async forVisionTasks() { return {}; } }
         export class FaceLandmarker {
            static async createFromOptions() {
               await window.gxMeshLoadGate;
               let lastTimestamp = -Infinity;
               return { detectForVideo: (frame, timestamp) => {
                  const micros = Math.trunc(timestamp * 1000);
                  if (micros <= lastTimestamp) throw new Error('Packet timestamp mismatch');
                  lastTimestamp = micros;
                  return { faceLandmarks: window.gxRaw === null ? [] : [MESH.map(point => ({ ...point }))] };
               } };
            }
         }
      `,
   }));
}
