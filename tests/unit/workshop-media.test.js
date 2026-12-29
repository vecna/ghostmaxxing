import { createCanvas } from '@napi-rs/canvas';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
   APPROXIMATE_DETECTOR_OPTIONS,
   DETECTOR_OPTIONS,
   MEDIAPIPE_FACE_LANDMARKER_URL,
   MEDIAPIPE_WASM_URL,
   MODEL_URLS,
} from '../../lab-js/config.js';
import {
   CLIP_DURATION_MS,
   createApproximateDetector,
   createFaceDetector,
   deliverMedia,
   drawCameraLayers,
   drawCameraPart,
   freezeFrame,
   loadFaceMesh,
   openCamera,
   partSize,
   recordClip,
} from '../../lab-js/workshop/media.js';

const vision = vi.hoisted(() => ({
   fileset: { wasm: true },
   FaceLandmarker: { createFromOptions: vi.fn() },
   FilesetResolver: { forVisionTasks: vi.fn() },
}));

// loadFaceMesh imports the vendored MediaPipe bundle at run time. Under jsdom
// its URL in config.js has an http: scheme that Node cannot import, so the
// test gives a path relative to media.js and replaces that module.
vi.mock('../../lab-js/config.js', async importOriginal => ({
   ...await importOriginal(),
   MEDIAPIPE_TASKS_VISION_URL: '../vendor/tasks-vision@0.10.35.js',
}));
vi.mock('../../lab-js/vendor/tasks-vision@0.10.35.js', () => ({
   FaceLandmarker: vision.FaceLandmarker,
   FilesetResolver: vision.FilesetResolver,
}));

/** Records the 2D calls, with the opacity in force at each drawImage. */
function canvasContext() {
   const ctx = { globalAlpha: 1, drawn: [] };
   for (const name of ['save', 'restore', 'translate', 'scale']) ctx[name] = vi.fn();
   ctx.drawImage = vi.fn((source, ...rest) => ctx.drawn.push({ source, alpha: ctx.globalAlpha, rest }));
   return ctx;
}

/**
 * MediaRecorder double. The test calls emit() to hand chunks to the page;
 * stop() delivers the buffered chunks as a browser does.
 */
function fakeRecorder({ supported = [], chunks = [], mimeType = '' } = {}) {
   const instances = [];
   class Recorder {
      static isTypeSupported = vi.fn(type => supported.includes(type));

      constructor(stream, options) {
         Object.assign(this, { stream, options, state: 'inactive', mimeType });
         this.stop = vi.fn(() => {
            this.state = 'inactive';
            for (const data of chunks) this.ondataavailable({ data });
            this.onstop();
         });
         instances.push(this);
      }

      start() {
         this.state = 'recording';
      }
   }
   return { Recorder, instances };
}

describe('workshop face models', () => {
   it('loads the three local 2D models before it returns the detector', async () => {
      const result = { descriptor: new Float32Array(128) };
      const chain = { withFaceLandmarks: vi.fn(() => chain), withFaceDescriptor: vi.fn(async () => result) };
      const api = {
         nets: {
            tinyFaceDetector: { loadFromUri: vi.fn(async () => {}) },
            faceLandmark68Net: { loadFromUri: vi.fn(async () => {}) },
            faceRecognitionNet: { loadFromUri: vi.fn(async () => {}) },
         },
         detectSingleFace: vi.fn(() => chain),
      };

      const detect = await createFaceDetector(api);
      expect(api.nets.tinyFaceDetector.loadFromUri).toHaveBeenCalledWith(MODEL_URLS.tiny);
      expect(api.nets.faceLandmark68Net.loadFromUri).toHaveBeenCalledWith(MODEL_URLS.landmarks);
      expect(api.nets.faceRecognitionNet.loadFromUri).toHaveBeenCalledWith(MODEL_URLS.recognition);

      const frame = document.createElement('canvas');
      expect(await detect(frame)).toBe(result);
      expect(api.detectSingleFace).toHaveBeenCalledWith(frame, DETECTOR_OPTIONS);

      expect(await createApproximateDetector(api)(frame)).toBe(result);
      expect(api.detectSingleFace).toHaveBeenLastCalledWith(frame, APPROXIMATE_DETECTOR_OPTIONS);
      expect(APPROXIMATE_DETECTOR_OPTIONS).not.toBe(DETECTOR_OPTIONS);

      const failure = new Error('missing shard');
      api.nets.faceRecognitionNet.loadFromUri.mockRejectedValueOnce(failure);
      await expect(createFaceDetector(api)).rejects.toBe(failure);
   });

   describe('3D face mesh', () => {
      beforeEach(() => {
         vision.FilesetResolver.forVisionTasks.mockResolvedValue(vision.fileset);
         vision.FaceLandmarker.createFromOptions.mockReset();
      });

      it('starts on the GPU for the camera and returns the topology with the detector', async () => {
         const detector = { detectForVideo: vi.fn() };
         vision.FaceLandmarker.createFromOptions.mockResolvedValue(detector);

         const mesh = await loadFaceMesh();

         expect(vision.FilesetResolver.forVisionTasks).toHaveBeenCalledWith(MEDIAPIPE_WASM_URL);
         expect(vision.FaceLandmarker.createFromOptions).toHaveBeenCalledWith(vision.fileset, {
            baseOptions: { modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_URL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numFaces: 1,
         });
         expect(mesh).toEqual({ detector, topology: vision.FaceLandmarker });
      });

      it('falls back to the CPU and logs a warning when the GPU does not start', async () => {
         const detector = { detectForVideo: vi.fn() };
         const failure = new Error('WebGL unavailable');
         vision.FaceLandmarker.createFromOptions.mockRejectedValueOnce(failure).mockResolvedValueOnce(detector);
         const logger = { warn: vi.fn() };

         const mesh = await loadFaceMesh(logger);

         expect(mesh.detector).toBe(detector);
         expect(vision.FaceLandmarker.createFromOptions.mock.calls[1][1].baseOptions.delegate).toBe('CPU');
         expect(logger.warn).toHaveBeenCalledWith(expect.any(String), failure);
      });

      it('uses the CPU for still photographs and does not retry when it fails', async () => {
         const failure = new Error('no model');
         vision.FaceLandmarker.createFromOptions.mockRejectedValue(failure);
         const logger = { warn: vi.fn() };

         await expect(loadFaceMesh(logger, { runningMode: 'IMAGE', numFaces: 4 })).rejects.toBe(failure);

         expect(vision.FaceLandmarker.createFromOptions).toHaveBeenCalledOnce();
         expect(vision.FaceLandmarker.createFromOptions.mock.calls[0][1]).toMatchObject({
            baseOptions: { delegate: 'CPU' },
            runningMode: 'IMAGE',
            numFaces: 4,
         });
         expect(logger.warn).not.toHaveBeenCalled();
      });
   });
});

describe('workshop camera', () => {
   /** Creates a stream double with two tracks. */
   function stream() {
      const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
      return { tracks, getTracks: () => tracks };
   }

   it('asks for the front camera without audio and plays it in the preview', async () => {
      const camera = stream();
      const devices = { getUserMedia: vi.fn(async () => camera) };
      const video = { play: vi.fn(async () => {}) };

      expect(await openCamera(video, devices)).toBe(camera);

      expect(devices.getUserMedia).toHaveBeenCalledWith({
         video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
         audio: false,
      });
      expect(video.srcObject).toBe(camera);
      expect(video.play).toHaveBeenCalledOnce();
      expect(camera.tracks[0].stop).not.toHaveBeenCalled();
   });

   it('stops the camera when the preview cannot play', async () => {
      const camera = stream();
      const failure = new Error('NotAllowedError');
      const video = { play: vi.fn(async () => { throw failure; }) };

      await expect(openCamera(video, { getUserMedia: async () => camera })).rejects.toBe(failure);

      expect(camera.tracks.map(track => track.stop.mock.calls.length)).toEqual([1, 1]);
   });

   it('freezes the current frame at the camera resolution', () => {
      const ctx = canvasContext();
      const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
      const video = { videoWidth: 1280, videoHeight: 720 };

      const frame = freezeFrame(video);

      expect([frame.width, frame.height]).toEqual([1280, 720]);
      expect(ctx.drawImage).toHaveBeenCalledWith(video, 0, 0);
      getContext.mockRestore();
   });
});

describe('workshop clip recording', () => {
   beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-20T10:00:00Z') }));
   afterEach(() => vi.useRealTimers());

   it('records one second in the first supported format and names the file by its type', async () => {
      const chunk = new Blob(['frame'], { type: 'video/mp4' });
      const { Recorder, instances } = fakeRecorder({
         supported: ['video/mp4', 'video/webm;codecs=vp8'],
         chunks: [new Blob([]), chunk],
         mimeType: 'video/mp4;codecs=avc1',
      });
      const camera = { id: 'camera' };

      const pending = recordClip(camera, { Recorder });
      const [recorder] = instances;
      expect(recorder.options).toEqual({ mimeType: 'video/mp4' });
      expect(recorder.stream).toBe(camera);
      await vi.advanceTimersByTimeAsync(CLIP_DURATION_MS - 1);
      expect(recorder.stop).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      const clip = await pending;

      expect(recorder.stop).toHaveBeenCalledOnce();
      expect(clip).toMatchObject({
         mimeType: 'video/mp4',
         extension: 'mp4',
         filename: `ghostmaxxing-${Date.now()}.mp4`,
         size: chunk.size,
         durationMs: 1000,
         recordedAt: '2026-12-20T10:00:01.000Z',
      });
      expect(clip.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(clip.blob.type).toBe('video/mp4');
   });

   it('lets the browser choose the format when none of the preferred types is supported', async () => {
      const { Recorder, instances } = fakeRecorder({
         chunks: [new Blob(['frame'], { type: 'video/webm;codecs=vp9' })],
      });

      const pending = recordClip({}, { Recorder, durationMs: 250 });
      expect(instances[0].options).toBeUndefined();
      await vi.advanceTimersByTimeAsync(250);
      const clip = await pending;

      expect(clip).toMatchObject({ mimeType: 'video/webm', extension: 'webm', durationMs: 250 });
      expect(clip.filename).toMatch(/\.webm$/);
   });

   it('rejects a recording with no encoded frames', async () => {
      const { Recorder } = fakeRecorder({ chunks: [new Blob([])] });

      const pending = recordClip({}, { Recorder });
      const failure = expect(pending).rejects.toThrow();
      await vi.advanceTimersByTimeAsync(CLIP_DURATION_MS);
      await failure;
   });

   it('reports a recorder error and does not stop the recorder later', async () => {
      const { Recorder, instances } = fakeRecorder();
      const error = new Error('encoder failed');

      const pending = recordClip({}, { Recorder });
      instances[0].onerror({ error });
      await expect(pending).rejects.toBe(error);
      await vi.advanceTimersByTimeAsync(CLIP_DURATION_MS);
      expect(instances[0].stop).not.toHaveBeenCalled();
   });
});

describe('workshop composite', () => {
   it('mirrors the camera and draws each visible layer at its opacity, back to front', () => {
      const ctx = canvasContext();
      const target = { getContext: () => ctx };
      const video = { videoWidth: 640, videoHeight: 480 };
      const mesh = { id: 'mesh', width: 640, height: 480, hidden: false };
      const hidden = { id: 'hidden', width: 640, height: 480, hidden: true };
      const empty = { id: 'empty', width: 0, height: 0, hidden: false };
      const paint = { id: 'paint', width: 320, height: 240, hidden: false };

      drawCameraLayers(video, target, [mesh, hidden, empty, paint], [0.4]);

      expect(ctx.translate).toHaveBeenCalledWith(640, 0);
      expect(ctx.scale).toHaveBeenCalledWith(-1, 1);
      expect(ctx.drawn.map(({ source, alpha, rest }) => [source.id ?? 'video', alpha, ...rest])).toEqual([
         ['video', 1, 0, 0, 640, 480],
         ['mesh', 0.4, 0, 0, 640, 480],
         ['paint', 1, 0, 0, 640, 480],
      ]);
      expect(ctx.save.mock.invocationCallOrder[0]).toBeLessThan(ctx.translate.mock.invocationCallOrder[0]);
      expect(ctx.restore.mock.invocationCallOrder[0]).toBeGreaterThan(ctx.drawImage.mock.invocationCallOrder.at(-1));
   });
});

describe('a part of the camera picture', () => {
   const ground = [6, 31, 26];
   /** A camera of 80 x 40 pixels: red at the left, with a blue corner of 10 x 10 at the bottom right. */
   function camera() {
      const image = createCanvas(80, 40);
      const ctx = image.getContext('2d');
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(0, 0, 80, 40);
      ctx.fillStyle = '#0000ff';
      ctx.fillRect(70, 30, 10, 10);
      return Object.assign(image, { videoWidth: 80, videoHeight: 40 });
   }
   /** The different colours of a canvas. */
   function colours(canvas) {
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const found = new Set();
      for (let i = 0; i < data.length; i += 4) found.add([...data.slice(i, i + 3)].join());
      return [...found].sort();
   }

   it('has the largest even dimensions that the camera allows', () => {
      const video = { videoWidth: 1280, videoHeight: 720 };
      expect(partSize({ x: 0, y: 0, width: 1280, height: 720 }, video)).toEqual({ width: 1280, height: 720 });
      expect(partSize({ x: 9, y: 9, width: 160, height: 133 }, video)).toEqual({ width: 866, height: 720 });
      expect(partSize({ x: 0, y: 700, width: 320, height: 20 }, video)).toEqual({ width: 1280, height: 80 });
   });

   it('has nothing from outside the part, also in the bands around it', () => {
      const video = camera();
      const layer = Object.assign(createCanvas(80, 40), { hidden: false });
      layer.getContext('2d').fillRect(40, 0, 10, 10);
      // The picture is mirrored: the blue corner is at the bottom left. The scale mixes pixels at the edge of the corner.
      const part = { x: 0, y: 32, width: 8, height: 8 };
      const target = createCanvas(40, 40);
      drawCameraPart(video, target, [layer], [1], part);
      expect(colours(target)).toEqual(['0,0,255']);
      drawCameraPart(video, target, [layer], [1], { x: 12, y: 24, width: 8, height: 16 });
      expect(colours(target)).toEqual(['255,0,0', ground.join()]);
      expect([...target.getContext('2d').getImageData(5, 20, 1, 1).data.slice(0, 3)]).toEqual(ground);
      expect([...target.getContext('2d').getImageData(20, 20, 1, 1).data.slice(0, 3)]).toEqual([255, 0, 0]);
      const odd = createCanvas(partSize({ width: 7, height: 8 }, video).width, 40);
      drawCameraPart(video, odd, [layer], [1], { x: 0, y: 32, width: 7, height: 8 });
      expect([odd.width, colours(odd)]).toEqual([36, ['0,0,255']]);
      drawCameraPart(video, target, [layer], [1], null);
      expect(colours(target)).toEqual([ground.join()]);
   });

   it('leaves the space below the picture free for a caption', () => {
      const target = createCanvas(80, 50);
      drawCameraPart(camera(), target, [], [], { x: 0, y: 0, width: 80, height: 40 }, { width: 80, height: 40 });
      expect(target.getContext('2d').getImageData(40, 45, 1, 1).data[3]).toBe(0);
      expect([...target.getContext('2d').getImageData(5, 35, 1, 1).data.slice(0, 3)]).toEqual([0, 0, 255]);
   });
});

describe('workshop file delivery', () => {
   let links;

   /** Browser double: each option adds one API. */
   function browser({ write, share, canShare } = {}) {
      return {
         ...(write && { clipboard: { write } }),
         ...(share && { share }),
         ...(canShare && { canShare }),
      };
   }

   beforeEach(() => {
      vi.useFakeTimers();
      links = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
         links.push({ href: this.href, download: this.download, attached: this.isConnected });
      });
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test/file');
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      vi.stubGlobal('ClipboardItem', class ClipboardItem {
         constructor(items) {
            this.items = items;
         }
      });
   });

   afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
   });

   it('copies the file with its caption, and accepts a PNG that is still encoding', async () => {
      const write = vi.fn(async () => {});
      const png = Promise.resolve(new Blob(['png'], { type: 'image/png' }));

      expect(await deliverMedia(png, 'shot.png', 'image/png', 'Ghostmaxxing', browser({ write }))).toBe('copied');

      const [[item]] = write.mock.calls[0];
      expect(item.items['image/png']).toBe(png);
      expect(item.items['text/plain'].type).toBe('text/plain');
      expect(await item.items['text/plain'].text()).toBe('Ghostmaxxing');
      expect(links).toEqual([]);
   });

   it('shares the file when the clipboard refuses or does not take the format', async () => {
      const blob = new Blob(['clip'], { type: 'video/mp4' });
      const share = vi.fn(async () => {});
      const canShare = vi.fn(() => true);
      const write = vi.fn(async () => { throw new Error('NotAllowedError'); });

      expect(await deliverMedia(blob, 'clip.mp4', 'video/mp4', 'caption', browser({ write, share, canShare }))).toBe('shared');
      const [{ files: [file], text }] = share.mock.calls[0];
      expect([file.name, file.type, file.size, text]).toEqual(['clip.mp4', 'video/mp4', blob.size, 'caption']);

      ClipboardItem.supports = vi.fn(() => false);
      expect(await deliverMedia(blob, 'clip.mp4', 'video/mp4', undefined, browser({ write, share, canShare }))).toBe('shared');
      expect(ClipboardItem.supports).toHaveBeenCalledWith('video/mp4');
      expect(write).toHaveBeenCalledOnce();
      expect(share.mock.calls[1][0]).not.toHaveProperty('text');
   });

   it('reports a cancelled share and downloads after any other share error', async () => {
      const blob = new Blob(['clip'], { type: 'video/webm' });
      const canShare = () => true;
      const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });

      expect(await deliverMedia(blob, 'clip.webm', 'video/webm', '', browser({ share: vi.fn(async () => { throw abort; }), canShare }))).toBe('cancelled');
      expect(links).toEqual([]);

      expect(await deliverMedia(blob, 'clip.webm', 'video/webm', '', browser({ share: vi.fn(async () => { throw new Error('TypeError'); }), canShare }))).toBe('downloaded');
      expect(links).toHaveLength(1);
   });

   it('downloads the file when the browser cannot share it, then releases its URL', async () => {
      const blob = new Blob(['clip'], { type: 'video/webm' });
      const share = vi.fn();

      expect(await deliverMedia(blob, 'clip.webm', 'video/webm', '', browser({ share, canShare: () => false }))).toBe('downloaded');

      expect(share).not.toHaveBeenCalled();
      expect(links).toEqual([{ href: 'blob:test/file', download: 'clip.webm', attached: true }]);
      const [file] = URL.createObjectURL.mock.calls[0];
      expect([file.name, file.type]).toEqual(['clip.webm', 'video/webm']);
      expect(document.querySelector('a[download]')).toBeNull();
      vi.advanceTimersByTime(999);
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test/file');
   });
});
