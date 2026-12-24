/**
 * @module ghostmaxxing/images
 * @description
 * The start images: copies of the camera frames that the Showroom takes for
 * the reference reading, with the face mesh of each frame. The ranking and
 * the automatic search paint a Ghostyle on these images and measure it, so
 * the person does not have to hold the camera still during a search, and the
 * results of different Ghostyles are taken on the same images.
 *
 * The tool that takes the images saves them with the face (saved-faces/save.js),
 * so the Showroom has them again when it starts with a saved face. They are
 * never sent.
 */
import { paintShare } from './coverage.js';
import { classifyReading, compositeFrame } from './reading.js';

/** Width of a stored image, in pixels. A larger frame is reduced. */
export const IMAGE_WIDTH = 640;

/**
 * Creates the store of start images.
 * @param {object} [options] Options.
 * @param {number} [options.width] Largest width of an image.
 * @param {Document} [options.doc] Document that creates the canvases.
 * @returns {object} Store.
 */
export function createStartImages({ width = IMAGE_WIDTH, doc = globalThis.document } = {}) {
   let images = [];
   return {
      /**
       * Copies the current frame.
       * @param {HTMLVideoElement|HTMLCanvasElement|ImageBitmap} frame Camera frame, or an image of a saved face.
       * @param {?Array<{x: number, y: number}>} mesh Face mesh of the frame, or null when it is not known yet.
       */
      add(frame, mesh) {
         const sourceWidth = frame.videoWidth || frame.width;
         const sourceHeight = frame.videoHeight || frame.height;
         if (!sourceWidth || !sourceHeight) return;
         const scale = Math.min(1, width / sourceWidth);
         const canvas = doc.createElement('canvas');
         canvas.width = Math.round(sourceWidth * scale);
         canvas.height = Math.round(sourceHeight * scale);
         canvas.getContext('2d').drawImage(frame, 0, 0, canvas.width, canvas.height);
         images = [...images, { canvas, mesh: mesh ? mesh.map(({ x, y, z }) => ({ x, y, z })) : null }];
      },
      /**
       * Finds the mesh of the images that have none yet.
       * @param {function(HTMLCanvasElement): ?Array<{x: number, y: number}>} detectMesh Face mesh of an image.
       * @returns {number} Images with a mesh.
       */
      fillMeshes(detectMesh) {
         for (const image of images) {
            if (image.mesh) continue;
            try {
               image.mesh = detectMesh(image.canvas) ?? null;
            } catch {
               image.mesh = null;
            }
         }
         return images.filter(image => image.mesh).length;
      },
      /** Images with a mesh: the ones that a Ghostyle can be painted on. */
      usable: () => images.filter(image => image.mesh),
      /** All the images, without their mesh. */
      canvases: () => images.map(image => image.canvas),
      get size() { return images.length; },
      clear() { images = []; },
   };
}

/**
 * Creates the bench that paints a Ghostyle on the start images and measures it.
 * @param {object} args Tools.
 * @param {function(): Array<{canvas: HTMLCanvasElement, mesh: object[]}>} args.images Usable start images.
 * @param {{ensureLoaded: Function, render: Function}} args.renderer Ghostyle renderer (ghostyle3d-uv-renderer).
 * @param {function(HTMLCanvasElement): Promise<?{descriptor: ArrayLike<number>}>} args.detect Face recognition.
 * @param {function(): ?{descriptor: ArrayLike<number>}} args.baseline Reference reading.
 * @param {Document} [args.doc] Document that creates the canvases.
 * @param {function(): number} [args.now] Clock in milliseconds.
 * @returns {{evaluate: Function, msPerImage: number}} Bench.
 */
export function createBench({ images, renderer, detect, baseline, doc = globalThis.document, now = () => performance.now() }) {
   const layer = doc.createElement('canvas');
   const composite = doc.createElement('canvas');
   // The recognition model reads the pixels of this canvas at each measurement.
   composite.getContext('2d', { willReadFrequently: true });
   let timed = 0;
   let totalMs = 0;
   let estimate = 400;

   return {
      /** Average time to paint and measure one image. Before the first measurement: an estimate. */
      get msPerImage() { return timed ? totalMs / timed : estimate; },
      set msPerImage(value) { if (Number.isFinite(value) && value > 0) estimate = value; },
      /**
       * Paints a Ghostyle on each start image and measures it.
       * @param {object} ghostyle Ghostyle.
       * @returns {Promise<{distances: Array<?number>, coverage: ?number}>} One distance per image, and the mean paint share.
       */
      async evaluate(ghostyle) {
         await renderer.ensureLoaded();
         const reference = baseline()?.descriptor ?? null;
         const distances = [];
         const shares = [];
         for (const image of images()) {
            const started = now();
            const { width, height } = image.canvas;
            if (layer.width !== width) layer.width = width;
            if (layer.height !== height) layer.height = height;
            const context = layer.getContext('2d', { willReadFrequently: true });
            context.clearRect(0, 0, width, height);
            renderer.render(ghostyle, context, image.mesh);
            const share = paintShare(context.getImageData(0, 0, width, height), image.mesh);
            if (Number.isFinite(share)) shares.push(share);
            compositeFrame(image.canvas, [layer], composite);
            const result = await detect(composite);
            distances.push(classifyReading(result?.descriptor ?? null, reference).distance);
            totalMs += now() - started;
            timed += 1;
         }
         return {
            distances,
            coverage: shares.length ? shares.reduce((sum, value) => sum + value, 0) / shares.length : null,
         };
      },
   };
}
