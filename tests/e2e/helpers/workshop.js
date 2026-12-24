/**
 * Replaces model inference with controlled frame observations for Workshop UI tests.
 * The browser still drives the camera and application loops. The test sets:
 *   workshopDescriptor       first value of the descriptor, or null when the two detections find no face
 *   workshopOnlyApproximate  true when only the detection with the score threshold of 0.1 finds the face
 *   workshopPerson           false when MediaPipe sees no face
 *   workshopMeshGate         a promise that holds the load of MediaPipe. If it rejects, the load fails
 *   workshopMeshLate         true when MediaPipe finds the face only at the second call for a frame
 */
export async function mockWorkshopDetector(page) {
   await page.addInitScript(() => {
      window.workshopDescriptor = 0;
      window.workshopPerson = true;
   });
   await page.route('/lab-js/vendor/tasks-vision@0.10.35.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `
         export class FilesetResolver { static async forVisionTasks() { return {}; } }
         export class FaceLandmarker {
            static async createFromOptions() {
               await window.workshopMeshGate;
               let last = -Infinity;
               let calls = 0;
               return { close() {}, detectForVideo: (video, time) => {
                  if (Math.trunc(time * 1000) <= last) throw new Error('Packet timestamp mismatch');
                  last = Math.trunc(time * 1000);
                  calls += 1;
                  const seen = window.workshopPerson && !(window.workshopMeshLate && calls % 2);
                  return { faceLandmarks: seen ? [Array.from({ length: 478 }, (_, index) => ({ x: 0.4 + index * 0.0002, y: 0.5 }))] : [] };
               } };
            }
         }
      `,
   }));
   await page.route('/lab-js/vendor/face-api.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `
         const net = { loadFromUri: async () => {} };
         window.faceapi = {
            TinyFaceDetectorOptions: class { constructor(options = {}) { Object.assign(this, options); } },
            nets: { tinyFaceDetector: net, faceLandmark68Net: net, faceRecognitionNet: net },
            detectSingleFace: (frame, { scoreThreshold }) => ({
               withFaceLandmarks: () => ({
                  withFaceDescriptor: async () => {
                     if (window.workshopDescriptor === null) return null;
                     if (window.workshopOnlyApproximate && scoreThreshold >= 0.5) return null;
                     const width = frame.videoWidth || frame.width;
                     const height = frame.videoHeight || frame.height;
                     const positions = Array.from({ length: 68 }, (_, index) => ({
                        x: width * (0.45 + 0.001 * index),
                        y: height * 0.5,
                     }));
                     const descriptor = new Float32Array(128);
                     descriptor[0] = window.workshopDescriptor;
                     return { descriptor, landmarks: { positions }, detection: {
                        box: { x: width / 4, y: height / 4, width: width / 2, height: height / 2 },
                     } };
                  },
               }),
            }),
         };
      `,
   }));
}

/** Collect browser ClipboardItem payloads without changing the system clipboard. */
export async function captureClipboardImages(page) {
   await page.addInitScript(() => {
      window.copiedImages = [];
      Object.defineProperty(navigator, 'clipboard', { value: {
         async write([item]) {
            const image = await item.getType('image/png');
            const text = await (await item.getType('text/plain')).text();
            const bitmap = await createImageBitmap(image);
            const canvas = document.createElement('canvas');
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const context = canvas.getContext('2d');
            context.drawImage(bitmap, 0, 0);
            bitmap.close();
            const videoHeight = document.getElementById('video').videoHeight;
            window.copiedImages.push({
               text,
               height: canvas.height,
               videoHeight,
               framePixel: [...context.getImageData(0, 0, 1, 1).data],
               footerPixel: [...context.getImageData(0, videoHeight, 1, 1).data],
               // A test can name one more point of the frame to read, as [x, y].
               samplePixel: window.copySamplePoint ? [...context.getImageData(...window.copySamplePoint, 1, 1).data] : null,
            });
         },
      }});
   });
}
