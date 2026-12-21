import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUvRenderer } from '../../lab-js/ghostyle3d-uv-renderer.js';
import { paintableTriangles } from '../../lab-js/face-paint-mesh.mjs';
import { GHOSTYLE_FORMAT, GHOSTYLE_MESH, TEXTURE_SIZE } from '../../lab-js/ghostyle-format.mjs';

const ATLAS = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/face_canonical_uv.json'), 'utf8'));
/** Landmarks at the UV position of each vertex: the texture maps onto the frame by a scale only. */
const LANDMARKS = ATLAS.uv.map(([u, v]) => ({ x: u, y: v }));
const GHOSTYLE = {
  format: GHOSTYLE_FORMAT, id: 'two-shapes', mesh: GHOSTYLE_MESH, description: 'Test',
  shapes: [{ points: [2, 8, 10], fill: '#c0306a' }, { points: [1, 4], stroke: 'blue' }],
};

/** Frame context that records the warping calls. */
function frameContext(width = 2048, height = 1024) {
  return {
    canvas: { width, height },
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
    closePath: vi.fn(), clip: vi.fn(), setTransform: vi.fn(), drawImage: vi.fn(),
  };
}

function makeCanvasContext() {
  return {
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
    clip: vi.fn(),
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    getImageData: vi.fn(() => {
      const data = new Uint8ClampedArray(4 * 16);
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      return { data };
    }),
    createImageData: vi.fn((w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })),
    putImageData: vi.fn(),
    globalCompositeOperation: 'source-over',
    lineWidth: 0,
    lineCap: '',
    lineJoin: ''
  };
}

function makeCanvas(context = makeCanvasContext()) {
  return {
    width: 0,
    height: 0,
    style: {},
    getContext: vi.fn(() => context),
    __ctx: context
  };
}

describe('ghostyle3d-uv-renderer', () => {
  let originalCreateElement;
  let originalFetch;
  let originalConsoleError;
  let originalConsoleWarn;

  beforeEach(() => {
    vi.clearAllMocks();
    originalCreateElement = document.createElement.bind(document);
    originalFetch = global.fetch;
    originalConsoleError = console.error;
    originalConsoleWarn = console.warn;
  });

  afterEach(() => {
    document.createElement = originalCreateElement;
    global.fetch = originalFetch;
    console.error = originalConsoleError;
    console.warn = originalConsoleWarn;
  });

  it('throws an error if uvPath is missing', () => {
    expect(() => createUvRenderer()).toThrow('[uv-renderer] uvPath obbligatorio');
    expect(() => createUvRenderer({})).toThrow('[uv-renderer] uvPath obbligatorio');
  });

  it('loads UV data once and logs success, then skips the second request', async () => {
    const renderer = createUvRenderer({
      uvPath: 'data/face_canonical_uv.json',
      log: vi.fn()
    });

    const payload = { uv: [[0, 0], [1, 0], [0, 1]], triangles: [] };
    global.fetch = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      json: vi.fn(() => Promise.resolve(payload))
    }));

    await renderer.ensureLoaded();
    await renderer.ensureLoaded();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(renderer).toHaveProperty('render');
  });

  it('logs and recovers when UV loading fails', async () => {
    const log = vi.fn();
    const renderer = createUvRenderer({ uvPath: 'data/face_canonical_uv.json', log });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    global.fetch = vi.fn(() => Promise.resolve({
      ok: false,
      status: 500,
      json: vi.fn()
    }));

    await renderer.ensureLoaded();
    await renderer.ensureLoaded();

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith('Errore caricamento UV map: HTTP 500');
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('shares concurrent UV loads and retries after JSON parsing errors', async () => {
    let resolveJson;
    const payload = { uv: [[0, 0]], triangles: [] };
    global.fetch = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      json: () => new Promise(resolve => { resolveJson = resolve; }),
    }));
    const renderer = createUvRenderer({ uvPath: 'https://example.test/uv.json' });
    const first = renderer.ensureLoaded();
    const second = renderer.ensureLoaded();
    expect(global.fetch).toHaveBeenCalledOnce();
    await Promise.resolve();
    resolveJson(payload);
    await Promise.all([first, second]);

    let calls = 0;
    global.fetch = vi.fn(async () => ({
      ok: true, status: 200,
      json: async () => { calls++; if (calls === 1) throw new Error('bad json'); return payload; },
    }));
    const retry = createUvRenderer({ uvPath: 'https://example.test/retry.json' });
    await retry.ensureLoaded();
    await retry.ensureLoaded();
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('resolves relative paths with an opaque document base and without window', async () => {
    const originalBase = Object.getOwnPropertyDescriptor(document, 'baseURI');
    Object.defineProperty(document, 'baseURI', { configurable: true, value: 'about:blank' });
    global.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ uv: [], triangles: [] }) }));
    const withWindow = createUvRenderer({ uvPath: 'assets/uv.json' });
    await withWindow.ensureLoaded();
    expect(global.fetch.mock.calls[0][0]).toContain('/assets/uv.json');

    vi.stubGlobal('window', undefined);
    global.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ uv: [], triangles: [] }) }));
    const withoutWindow = createUvRenderer({ uvPath: 'assets/uv.json' });
    await withoutWindow.ensureLoaded();
    expect(global.fetch).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
    if (originalBase) Object.defineProperty(document, 'baseURI', originalBase);
    else delete document.baseURI;
  });

  describe('painting a Ghostyle', () => {
    let textures;

    beforeEach(() => {
      textures = [];
      const create = document.createElement.bind(document);
      document.createElement = vi.fn((tag) => {
        if (tag !== 'canvas') return create(tag);
        const context = { ...makeCanvasContext(), arc: vi.fn(), setLineDash: vi.fn() };
        const canvas = makeCanvas(context);
        context.canvas = canvas;
        textures.push(canvas);
        return canvas;
      });
    });

    it('paints the texture one time for each Ghostyle and colour mode, at the fixed size', () => {
      const renderer = createUvRenderer({ atlas: ATLAS });
      const frame = frameContext();
      renderer.render(GHOSTYLE, frame, LANDMARKS);
      renderer.render(GHOSTYLE, frame, LANDMARKS);
      expect(textures).toHaveLength(1);
      expect([textures[0].width, textures[0].height]).toEqual([TEXTURE_SIZE, TEXTURE_SIZE]);
      expect(textures[0].__ctx.fill).toHaveBeenCalledOnce();
      expect(textures[0].__ctx.stroke).toHaveBeenCalledOnce();
      expect(renderer.texture(GHOSTYLE)).toBe(textures[0]);

      renderer.render({ ...GHOSTYLE }, frame, LANDMARKS);
      expect(textures).toHaveLength(2);
    });

    it('inverts the colours of the painted pixels and keeps their opacity', () => {
      const renderer = createUvRenderer({ atlas: ATLAS });
      const normal = renderer.texture(GHOSTYLE);
      const ctx = { ...makeCanvasContext(), arc: vi.fn(), setLineDash: vi.fn() };
      const pixels = new Uint8ClampedArray([10, 20, 30, 255, 0, 0, 0, 0, 200, 100, 0, 128]);
      ctx.getImageData = vi.fn(() => ({ data: pixels }));
      document.createElement = vi.fn(() => {
        const canvas = makeCanvas(ctx);
        ctx.canvas = canvas;
        return canvas;
      });
      const inverted = renderer.texture(GHOSTYLE, { invert: true });
      expect(inverted).not.toBe(normal);
      expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
      expect(Array.from(ctx.putImageData.mock.calls[0][0].data)).toEqual([245, 235, 225, 255, 0, 0, 0, 0, 55, 155, 255, 128]);
      expect(renderer.texture(GHOSTYLE, { invert: true })).toBe(inverted);
      expect(renderer.texture(GHOSTYLE)).toBe(normal);
    });

    it('maps each paintable triangle onto the frame and keeps the eyes and the mouth clear', () => {
      const renderer = createUvRenderer({ atlas: ATLAS });
      const frame = frameContext(2048, 1024);
      renderer.render(GHOSTYLE, frame, LANDMARKS);

      const paintable = paintableTriangles(ATLAS.triangles);
      expect(paintable.length).toBeLessThan(ATLAS.triangles.length);
      expect(frame.drawImage).toHaveBeenCalledTimes(paintable.length);
      expect(frame.clip.mock.calls.filter(([rule]) => rule === 'evenodd')).toHaveLength(3);
      // The landmarks are the UV map, so each triangle maps by the same scale.
      const [a, b, c, d, e, f] = frame.setTransform.mock.calls[0];
      expect(a).toBeCloseTo(2048 / TEXTURE_SIZE, 6);
      expect(d).toBeCloseTo(1024 / TEXTURE_SIZE, 6);
      for (const value of [b, c, e, f]) expect(value).toBeCloseTo(0, 6);
      expect(frame.save.mock.calls.length).toBe(frame.restore.mock.calls.length);
    });

    it('skips a triangle with a missing landmark and a frame without the eye and mouth landmarks', () => {
      const renderer = createUvRenderer({ atlas: ATLAS });
      const missing = LANDMARKS.slice();
      missing[1] = null;
      const frame = frameContext();
      renderer.render(GHOSTYLE, frame, missing);
      const withVertex = paintableTriangles(ATLAS.triangles).filter(triangle => triangle.includes(1)).length;
      expect(withVertex).toBeGreaterThan(0);
      expect(frame.drawImage).toHaveBeenCalledTimes(paintableTriangles(ATLAS.triangles).length - withVertex);

      const empty = frameContext();
      renderer.render(GHOSTYLE, empty, LANDMARKS.slice(0, 100));
      renderer.render(GHOSTYLE, empty, null);
      renderer.render({ id: 'no-shapes' }, empty, LANDMARKS);
      renderer.render(null, empty, LANDMARKS);
      expect(empty.drawImage).not.toHaveBeenCalled();
    });

    it('starts loading the atlas on the first frame and paints nothing before it is loaded', () => {
      global.fetch = vi.fn(() => new Promise(() => {}));
      const renderer = createUvRenderer({ uvPath: 'https://example.test/uv.json' });
      const frame = frameContext();
      expect(renderer.atlas()).toBeNull();
      expect(renderer.texture(GHOSTYLE)).toBeNull();
      renderer.render(GHOSTYLE, frame, LANDMARKS);
      expect(global.fetch).toHaveBeenCalledOnce();
      expect(frame.drawImage).not.toHaveBeenCalled();
      expect(createUvRenderer({ atlas: ATLAS }).atlas()).toBe(ATLAS);
    });

    it('logs a Ghostyle that cannot be painted and keeps its empty texture', () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const renderer = createUvRenderer({ atlas: ATLAS });
      const broken = { ...GHOSTYLE, shapes: [{ points: [9999, 1, 2], fill: 'red' }] };
      const frame = frameContext();
      renderer.render(broken, frame, LANDMARKS);
      expect(consoleSpy).toHaveBeenCalledOnce();
      expect(frame.drawImage).toHaveBeenCalled();
      renderer.render(broken, frame, LANDMARKS);
      expect(consoleSpy).toHaveBeenCalledOnce();
      consoleSpy.mockRestore();
    });
  });
});
