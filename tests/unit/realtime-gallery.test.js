import { crc32 } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildZip,
  createGallery,
  formatCaptureMeasurement,
  watermark,
} from '../../lab-js/realtime/realtime-gallery.js';

const T1 = new Date(2026, 0, 2, 3, 4, 5).getTime();
const T2 = new Date(2026, 0, 2, 3, 4, 9).getTime();

/**
 * In-memory IndexedDB with the calls that the gallery uses. Requests answer on
 * a later task, as in a browser, and a write in a read-only transaction fails.
 */
function fakeIndexedDB() {
  const databases = new Map();

  /** Resolves a request on a later task. */
  function answer(work) {
    const request = {};
    setTimeout(() => {
      try {
        request.result = work();
        request.onsuccess?.();
      } catch (error) {
        request.error = error;
        request.onerror?.();
      }
    });
    return request;
  }

  /** Creates an empty database. */
  function database() {
    const stores = new Map();
    return {
      version: 0,
      stores,
      objectStoreNames: { contains: (name) => stores.has(name) },
      createObjectStore(name, { keyPath }) {
        const store = { keyPath, indexes: [], records: new Map() };
        stores.set(name, store);
        return { createIndex: (index, path) => store.indexes.push([index, path]) };
      },
      transaction(name, mode) {
        const store = stores.get(name);
        const write = (work) => answer(() => {
          if (mode !== 'readwrite') throw new Error('ReadOnlyError');
          return work();
        });
        return {
          objectStore: () => ({
            count: () => answer(() => store.records.size),
            get: (id) => answer(() => store.records.get(id)),
            getAll: () => answer(() => [...store.records.values()]),
            put: (record) => write(() => store.records.set(record[store.keyPath], record) && record.id),
            delete: (id) => write(() => store.records.delete(id) && undefined),
            clear: () => write(() => store.records.clear()),
          }),
        };
      },
    };
  }

  return {
    databases,
    /** Captures held in the gallery store. */
    records: () => databases.get('gstmxx-realtime').stores.get('captures').records,
    open(name, version) {
      const request = {};
      setTimeout(() => {
        let db = databases.get(name);
        if (!db) {
          db = database();
          databases.set(name, db);
        }
        request.result = db;
        if (db.version < version) {
          db.version = version;
          request.onupgradeneeded?.();
        }
        request.onsuccess?.();
      });
      return request;
    },
  };
}

/** Records the 2D calls made on the canvases that the gallery creates. */
function canvasContext() {
  const ctx = { font: '' };
  for (const name of ['drawImage', 'fillRect', 'fillText', 'save', 'restore', 'translate', 'scale', 'fill', 'stroke', 'beginPath', 'arc']) {
    ctx[name] = vi.fn();
  }
  ctx.measureText = vi.fn(() => ({ width: 10 }));
  return ctx;
}

/** Reads a store-only ZIP archive and checks that its two directories agree. */
async function readZip(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const decoder = new TextDecoder();
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const total = view.getUint16(end + 10, true);
  expect(view.getUint16(end + 8, true)).toBe(total);
  let at = view.getUint32(end + 16, true);
  expect(at + view.getUint32(end + 12, true)).toBe(end);

  const files = [];
  for (let i = 0; i < total; i += 1) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const nameLength = view.getUint16(at + 28, true);
    const size = view.getUint32(at + 24, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(view.getUint16(local + 8, true)).toBe(0);
    expect(view.getUint32(local + 14, true)).toBe(view.getUint32(at + 16, true));
    expect(view.getUint32(local + 18, true)).toBe(size);
    expect(view.getUint16(local + 26, true)).toBe(nameLength);
    expect(decoder.decode(bytes.subarray(local + 30, local + 30 + nameLength))).toBe(name);
    const start = local + 30 + nameLength;
    files.push({
      name,
      data: bytes.slice(start, start + size),
      crc: view.getUint32(at + 16, true),
      time: view.getUint16(at + 12, true),
      date: view.getUint16(at + 14, true),
    });
    at += 46 + nameLength;
  }
  return files;
}

describe('realtime capture labels', () => {
  it('reports a distance at or below the threshold as a continuing match', () => {
    expect(formatCaptureMeasurement({ distance: 0.156, threshold: 0.6 }))
      .toBe('distance 0.156/0.60 · still match');
    expect(formatCaptureMeasurement({ distance: 0.6, threshold: 0.6 }))
      .toBe('distance 0.600/0.60 · still match');
  });

  it('reports a distance above the threshold as a different person', () => {
    expect(formatCaptureMeasurement({ distance: 0.601, threshold: 0.6 }))
      .toBe('distance 0.601/0.60 · different person');
  });

  it('cites 0.60 when no threshold is stored and never reports a match without a distance', () => {
    expect(formatCaptureMeasurement({ distance: 0.3 }))
      .toBe('distance 0.300/0.60 · still match');
    expect(formatCaptureMeasurement({ threshold: 0.6 }))
      .toBe('distance —/0.60 · different person');
  });
});

describe('realtime capture watermark', () => {
  let ctx;

  beforeEach(() => {
    ctx = canvasContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx);
    vi.stubGlobal('Path2D', class Path2D {
      constructor(d) {
        this.d = d;
      }
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('adds a footer under the frame with the mark and the measurement', () => {
    const source = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
    ctx.measureText.mockImplementation(() => ({ width: parseInt(ctx.font, 10) * 60 }));
    const meta = { distance: 0.42, threshold: 0.6 };

    const marked = watermark(source, meta);

    expect([marked.width, marked.height]).toEqual([640, 510]);
    expect(ctx.drawImage).toHaveBeenCalledWith(source, 0, 0);
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 480, 640, 30);
    expect(ctx.translate).toHaveBeenCalledWith(12, 482.5);
    expect(ctx.fillText).toHaveBeenCalledWith(formatCaptureMeasurement(meta), 49, 495, 579);
    expect(ctx.font).toMatch(/^9px /);
  });

  it('keeps a footer of 26 px and text of 8 px on a small frame', () => {
    const source = Object.assign(document.createElement('canvas'), { width: 100, height: 100 });
    ctx.measureText.mockImplementation(() => ({ width: 1000 }));

    const marked = watermark(source, { distance: 0.9, threshold: 0.6 });

    expect(marked.height).toBe(126);
    expect(ctx.font).toMatch(/^8px /);
    expect(ctx.fillText).toHaveBeenCalledWith('distance 0.900/0.60 · different person', 48, 113, 40);
  });
});

describe('realtime capture archive', () => {
  it('stores each file uncompressed with its name, checksum and local time', async () => {
    const date = new Date(2024, 4, 17, 13, 45, 31);
    const first = new TextEncoder().encode('hello');
    const second = Uint8Array.from({ length: 256 }, (_, i) => i);

    const zip = buildZip([
      { name: 'a.jpg', bytes: first, date },
      { name: 'b.jpg', bytes: second, date },
    ]);

    expect(zip.type).toBe('application/zip');
    const files = await readZip(zip);
    expect(files.map(({ name }) => name)).toEqual(['a.jpg', 'b.jpg']);
    expect(Array.from(files[0].data)).toEqual(Array.from(first));
    expect(Array.from(files[1].data)).toEqual(Array.from(second));
    expect(files[0].crc).toBe(0x3610a686);
    expect(files[1].crc).toBe(crc32(second));
    // DOS fields: 13:45:30 (2 s resolution) and 2024-05-17.
    expect(files[0]).toMatchObject({
      time: (13 << 11) | (45 << 5) | 15,
      date: (44 << 9) | (5 << 5) | 17,
    });
  });
});

describe('realtime capture gallery', () => {
  let idb;
  let urls;
  let downloads;
  let frame;

  /** Creates the gallery with its viewer elements and callbacks. */
  function mountGallery() {
    const elements = {
      viewerEl: Object.assign(document.createElement('div'), { hidden: true }),
      imageEl: document.createElement('img'),
      metaEl: document.createElement('p'),
      countEl: document.createElement('span'),
    };
    const callbacks = { onCountChange: vi.fn(), onDelete: vi.fn(), onStatus: vi.fn() };
    return { gallery: createGallery({ ...elements, ...callbacks }), ...elements, ...callbacks };
  }

  beforeEach(() => {
    idb = fakeIndexedDB();
    vi.stubGlobal('indexedDB', idb);
    vi.stubGlobal('Path2D', class Path2D {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => canvasContext());
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function toBlob(callback, type) {
      callback(new Blob([`${type} ${this.width}x${this.height}`], { type }));
    });
    urls = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      urls.push(blob);
      return `blob:test/${urls.length}`;
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    downloads = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      downloads.push({ name: this.download, href: this.href, attached: this.isConnected });
    });
    frame = Object.assign(document.createElement('canvas'), { width: 64, height: 48 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete navigator.clipboard;
  });

  it('refuses to save before it opens the device store', async () => {
    const { gallery } = mountGallery();
    await expect(gallery.save(frame, { t: T1, distance: 0.4, threshold: 0.6 }))
      .rejects.toThrow('Gallery not ready');
  });

  it('saves a watermarked JPEG with its measurement and keeps it for the next visit', async () => {
    const { gallery, countEl, onCountChange } = mountGallery();
    await gallery.init();
    expect(countEl.textContent).toBe('0');

    const id = await gallery.save(frame, { t: T1, distance: 0.4, noiseFloor: 0.05, threshold: 0.6 });

    expect(id).toMatch(new RegExp(`^cap_${T1}_[a-z0-9]{1,5}$`));
    const encode = HTMLCanvasElement.prototype.toBlob.mock;
    expect(encode.calls[0].slice(1)).toEqual(['image/jpeg', 0.85]);
    expect(encode.contexts[0].height).toBeGreaterThan(frame.height);
    expect(idb.records().get(id)).toMatchObject({
      id, t: T1, distance: 0.4, noiseFloor: 0.05, threshold: 0.6, kind: 'manual',
    });
    expect(idb.records().get(id).blob.type).toBe('image/jpeg');
    expect(idb.databases.get('gstmxx-realtime').stores.get('captures').indexes).toEqual([['t', 't']]);
    expect(onCountChange.mock.calls).toEqual([[0], [1]]);
    expect([countEl.textContent, gallery.size()]).toEqual(['1', 1]);

    const next = mountGallery();
    await next.gallery.init();
    expect(next.countEl.textContent).toBe('1');
  });

  it('opens a capture over the video and releases its image when it closes', async () => {
    const { gallery, viewerEl, imageEl, metaEl } = mountGallery();
    await gallery.init();
    const near = await gallery.save(frame, { t: T1, distance: 0.4, threshold: 0.6 });
    const far = await gallery.save(frame, { t: T2, distance: 0.7, threshold: 0.6, kind: 'spike' });
    expect(idb.records().get(far).kind).toBe('spike');

    await gallery.open(near);
    expect(gallery.isOpen()).toBe(true);
    expect(imageEl.getAttribute('src')).toBe('blob:test/1');
    expect(urls[0]).toBe(idb.records().get(near).blob);
    const resultWords = () => metaEl.textContent.split('·').at(-1).trim();
    const nearResult = resultWords();
    expect(metaEl.textContent).toContain('0.400/0.60');

    await gallery.open(far);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test/1');
    expect(metaEl.textContent).toContain('0.700/0.60');
    expect(resultWords()).not.toBe(nearResult);

    gallery.close();
    expect(viewerEl.hidden).toBe(true);
    expect(imageEl.hasAttribute('src')).toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenLastCalledWith('blob:test/2');

    await gallery.open('cap_missing');
    expect(gallery.isOpen()).toBe(false);
  });

  it('downloads the open capture with its local time in the file name', async () => {
    const { gallery } = mountGallery();
    await gallery.init();
    const id = await gallery.save(frame, { t: T1, distance: 0.4, threshold: 0.6 });
    await gallery.downloadOpen();
    expect(downloads).toEqual([]);

    await gallery.open(id);
    await gallery.downloadOpen();
    expect(downloads).toEqual([
      { name: 'ghostmaxxing_2026-01-02_030405.jpg', href: 'blob:test/2', attached: true },
    ]);
    expect(urls[1]).toBe(idb.records().get(id).blob);
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('copies the open capture as PNG and downloads it when the clipboard refuses', async () => {
    const write = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { write }, configurable: true });
    vi.stubGlobal('ClipboardItem', class ClipboardItem {
      constructor(items) {
        this.items = items;
      }
    });
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 64, height: 74 })));
    const { gallery, onStatus } = mountGallery();
    await gallery.init();
    await gallery.open(await gallery.save(frame, { t: T1, distance: 0.4, threshold: 0.6 }));

    await gallery.copyOpen();
    const [[item]] = write.mock.calls[0];
    expect(item.items['image/png'].type).toBe('image/png');
    expect(await item.items['image/png'].text()).toBe('image/png 64x74');
    expect(onStatus).toHaveBeenLastCalledWith('Capture copied to the clipboard.');
    expect(downloads).toEqual([]);

    write.mockRejectedValueOnce(new Error('NotAllowedError'));
    await gallery.copyOpen();
    expect(downloads.map(({ name }) => name)).toEqual(['ghostmaxxing_2026-01-02_030405.jpg']);
    expect(onStatus).toHaveBeenLastCalledWith('Clipboard unavailable — downloaded instead.');
  });

  it('deletes one capture or all captures from the device', async () => {
    const { gallery, countEl, onDelete, onStatus } = mountGallery();
    await gallery.init();
    const first = await gallery.save(frame, { t: T1, distance: 0.4, threshold: 0.6 });
    const second = await gallery.save(frame, { t: T2, distance: 0.5, threshold: 0.6 });

    await gallery.open(second);
    await gallery.deleteOpen();
    expect([...idb.records().keys()]).toEqual([first]);
    expect([countEl.textContent, gallery.isOpen()]).toEqual(['1', false]);
    expect(onDelete).toHaveBeenLastCalledWith(second);
    expect(onStatus).toHaveBeenLastCalledWith('Capture deleted.');

    await gallery.deleteAll();
    expect(idb.records().size).toBe(0);
    expect(countEl.textContent).toBe('0');
    expect(onDelete).toHaveBeenLastCalledWith(null);
    expect(onStatus).toHaveBeenLastCalledWith('All captures deleted from this device.');
  });

  it('exports all captures in time order as one ZIP file', async () => {
    const { gallery, onStatus } = mountGallery();
    await gallery.init();
    await gallery.downloadAll();
    expect(onStatus).not.toHaveBeenCalled();

    const later = await gallery.save(frame, { t: T2, distance: 0.7, threshold: 0.6 });
    await gallery.save(frame, { t: T1, distance: 0.4, threshold: 0.6 });
    await gallery.downloadAll();

    expect(onStatus.mock.calls).toEqual([['Building archive…'], ['Exported 2 captures.']]);
    expect(downloads).toHaveLength(1);
    expect(downloads[0].name).toMatch(/^ghostmaxxing_captures_\d{4}-\d{2}-\d{2}_\d{6}\.zip$/);
    const files = await readZip(urls.at(-1));
    expect(files.map(({ name }) => name)).toEqual([
      'ghostmaxxing_2026-01-02_030405_d0.400.jpg',
      'ghostmaxxing_2026-01-02_030409_d0.700.jpg',
    ]);
    expect(new TextDecoder().decode(files[0].data)).toMatch(/^image\/jpeg /);
    expect(files[1].time).toBe((3 << 11) | (4 << 5) | 4);

    await gallery.open(later);
    await gallery.deleteOpen();
    await gallery.downloadAll();
    expect(onStatus).toHaveBeenLastCalledWith('Exported 1 capture.');
  });
});
