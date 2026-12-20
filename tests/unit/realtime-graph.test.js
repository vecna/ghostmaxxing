import { afterEach, describe, expect, it, vi } from 'vitest';

import { createGraph, formatDuration } from '../../lab-js/realtime/realtime-graph.js';

const QUALITY_STATES = ['valid', 'outside-guide', 'lighting', 'no-face'];

/** Records the 2D calls of the graph canvas. */
function canvasContext() {
  const ctx = { measureText: vi.fn(() => ({ width: 40 })) };
  for (const name of [
    'setTransform', 'clearRect', 'fillRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'fill',
    'arc', 'closePath', 'setLineDash', 'save', 'restore', 'rect', 'clip', 'fillText',
  ]) {
    ctx[name] = vi.fn();
  }
  return ctx;
}

/**
 * Creates a graph in a 260 x 300 scroll view: 60 s at 2 samples per second,
 * so one sample is 2.5 px high. jsdom has no layout, so the scroll extent
 * follows the spacer and scrollTop is clamped as in a browser.
 */
function mountGraph({ width = 260, height = 300 } = {}) {
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class ResizeObserver {
    constructor(callback) {
      this.callback = callback;
    }

    observe() {
      this.callback();
    }

    disconnect() {
      disconnect();
    }
  });

  const view = { width, height };
  const ctx = canvasContext();
  const scroll = document.createElement('div');
  const spacer = document.createElement('div');
  scroll.getBoundingClientRect = vi.fn(() => ({ width: view.width, height: view.height }));
  let scrollTop = 0;
  Object.defineProperties(scroll, {
    clientHeight: { get: () => view.height },
    scrollHeight: { get: () => Math.max(view.height, parseFloat(spacer.style.height) || 0) },
    scrollTop: {
      get: () => scrollTop,
      set: (value) => {
        scrollTop = Math.max(0, Math.min(value, scroll.scrollHeight - view.height));
      },
    },
  });
  const canvas = document.createElement('canvas');
  canvas.getContext = vi.fn(() => ctx);
  canvas.getBoundingClientRect = vi.fn(() => ({ left: 0, top: 0, width: view.width, height: view.height }));
  // realtime.html starts the "Jump to now" button hidden.
  const follow = Object.assign(document.createElement('button'), { hidden: true });
  const onMarkerClick = vi.fn();

  const graph = createGraph({
    scrollEl: scroll,
    spacerEl: spacer,
    canvasEl: canvas,
    followEl: follow,
    windowSeconds: 60,
    samplesPerSecond: 2,
    maxDistance: 1.25,
    threshold: 0.6,
    onMarkerClick,
  });

  return {
    graph,
    ctx,
    view,
    scroll,
    spacer,
    canvas,
    follow,
    onMarkerClick,
    disconnect,
    /** Scrolls the view as the operator does, after the frame that ends a programmatic scroll. */
    async scrollTo(y) {
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
      scroll.scrollTop = y;
      scroll.dispatchEvent(new Event('scroll'));
    },
    /** Sends a click or a pointer move to a canvas position. */
    pointer(type, x, y) {
      const Event = type === 'click' ? MouseEvent : PointerEvent;
      canvas.dispatchEvent(new Event(type, { clientX: x, clientY: y }));
    },
    /** Texts drawn on the canvas. */
    labels: () => ctx.fillText.mock.calls.map(([label]) => String(label)),
  };
}

describe('realtime timeline durations', () => {
  it.each([
    [0, '0s'],
    [-500, '0s'],
    [1499, '1s'],
    [4000, '4s'],
    [492000, '8m 12s'],
    [3900000, '1h 5m'],
  ])('formats %s ms as %s', (ms, label) => {
    expect(formatDuration(ms)).toBe(label);
  });
});

describe('realtime timeline', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('counts phase events separately and does not render them as absence gaps', () => {
    const { graph, labels, disconnect } = mountGraph();

    graph.pushSample(1000, 0.1, 'applying');
    graph.addEvent(2000, 'measuring', 'step one');
    graph.pushSample(3000, 0.2, 'measuring', 'outside-guide');
    graph.pushSample(3500, null, 'measuring', 'no-face');
    graph.beginGap(4000, 'pose/light excluded');
    graph.beginGap(4500, 'pose/light excluded');
    graph.endGap(5000);

    const beforeFilter = graph.stats();
    expect(beforeFilter).toMatchObject({
      samples: 3,
      visibleSamples: 3,
      gaps: 1,
      events: 1,
      following: true,
      quality: { valid: 1, 'outside-guide': 1, lighting: 0, 'no-face': 1 },
    });
    graph.setQualityVisible('outside-guide', false);
    const afterFilter = graph.stats();
    expect(afterFilter.qualityVisible['outside-guide']).toBe(false);
    expect(afterFilter.visibleSamples).toBe(2);
    expect(afterFilter.virtualHeight).toBeLessThan(beforeFilter.virtualHeight);
    expect(labels()).toContain('step one');
    expect(labels().some((label) => label.startsWith('step one ·'))).toBe(false);

    graph.destroy();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it('gives each sample the same height, so one view always shows 60 seconds', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { graph, ctx, view, canvas, spacer, scroll } = mountGraph();
    expect(spacer.style.height).toBe('300px');
    expect([canvas.width, canvas.height]).toEqual([520, 600]);
    expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);

    for (let i = 0; i < 120; i += 1) graph.pushSample(i * 500, 0.3);
    expect(graph.stats().virtualHeight).toBe(300);
    for (let i = 120; i < 200; i += 1) graph.pushSample(i * 500, 0.3);
    expect(spacer.style.height).toBe('500px');
    expect(scroll.scrollTop).toBe(200);

    graph.beginGap(100000);
    graph.addEvent(101000, 'measuring', 'step two');
    expect(graph.stats().virtualHeight).toBe(500 + 30 + 24);

    view.height = 600;
    graph.resize();
    expect(graph.stats().virtualHeight).toBe(200 * 5 + 30 + 24);
    expect(canvas.style.height).toBe('600px');
  });

  it('labels each absence block with its reason and its true duration', () => {
    vi.spyOn(Date, 'now').mockReturnValue(30000);
    const { graph, labels } = mountGraph();

    graph.beginGap(1000, 'no face');
    graph.beginGap(3000, 'no face');
    graph.beginGap(9000, 'pose/light excluded');
    graph.endGap(21000);
    expect(graph.stats().gaps).toBe(2);

    graph.beginGap(23000, 'no face');
    graph.pushSample(24000, 0.3);
    graph.beginGap(25000, 'no face');
    expect(graph.stats().gaps).toBe(4);

    expect(labels()).toEqual(expect.arrayContaining([
      'no face · 8s',
      'pose/light excluded · 12s',
      'no face · 5s',
    ]));

    graph.addEvent(31000, 'applying', 'step three');
    graph.beginGap(31000, 'no face');
    expect(graph.stats().gaps).toBe(5);
    expect(labels()).toContain('no face · 6s');
  });

  it('stops following when the operator scrolls back and returns with Jump to now', async () => {
    const { graph, scroll, follow, scrollTo } = mountGraph();
    for (let i = 0; i < 200; i += 1) graph.pushSample(i * 500, 0.3);
    // The scroll event of the graph's own jump, in the same frame, keeps following.
    scroll.scrollTop = 50;
    scroll.dispatchEvent(new Event('scroll'));
    expect(graph.stats().following).toBe(true);
    expect(follow.hidden).toBe(true);

    await scrollTo(50);
    expect(graph.stats().following).toBe(false);
    expect(follow.hidden).toBe(false);
    graph.pushSample(100000, 0.3);
    expect(scroll.scrollTop).toBe(50);

    follow.click();
    expect(graph.stats().following).toBe(true);
    expect(follow.hidden).toBe(true);
    expect(scroll.scrollTop).toBe(scroll.scrollHeight - 300);

    await scrollTo(scroll.scrollHeight - 300 - 8);
    expect(graph.stats().following).toBe(true);
  });

  it('opens a saved capture from its marker in the right gutter', () => {
    const { graph, ctx, canvas, onMarkerClick, pointer } = mountGraph();
    graph.pushSample(1000, 0.3);
    graph.pushSample(1500, 0.3);
    graph.pushSample(2000, 0.3, 'ready', 'outside-guide');
    graph.beginGap(2500);
    graph.markLatestCapture('cap_1');

    // The third sample spans 5 to 7.5 px; the gutter marker is centred at x 248.
    expect(ctx.arc).toHaveBeenCalledWith(248, 6.25, 7, 0, Math.PI * 2);
    pointer('click', 100, 6.25);
    pointer('click', 248, 30);
    expect(onMarkerClick).not.toHaveBeenCalled();
    pointer('click', 248, 6.25);
    expect(onMarkerClick).toHaveBeenCalledWith('cap_1');
    pointer('pointermove', 248, 6.25);
    expect(canvas.classList.contains('is-clickable')).toBe(true);
    pointer('pointermove', 100, 6.25);
    expect(canvas.classList.contains('is-clickable')).toBe(false);

    graph.setQualityVisible('outside-guide', false);
    pointer('click', 248, 6.25);
    graph.setQualityVisible('outside-guide', true);
    graph.clearCapture('cap_1');
    ctx.arc.mockClear();
    graph.draw();
    pointer('click', 248, 6.25);
    expect(onMarkerClick).toHaveBeenCalledOnce();
    expect(ctx.arc).not.toHaveBeenCalled();
  });

  it('draws the noise floor as a dashed line only while it is measured', () => {
    const { graph, ctx } = mountGraph();
    graph.setNoiseFloor(0.25);
    // 0.25 of 1.25 on a plot that starts at x 6 and is 230 px wide.
    expect(ctx.setLineDash).toHaveBeenCalledWith([3, 3]);
    expect(ctx.moveTo).toHaveBeenCalledWith(52.5, 0);

    ctx.setLineDash.mockClear();
    graph.setNoiseFloor(null);
    expect(ctx.setLineDash).not.toHaveBeenCalledWith([3, 3]);
  });

  it('marks a distance beyond the axis with an arrow at the plot edge', () => {
    const { graph, ctx } = mountGraph();
    graph.pushSample(1000, 1.6);
    expect(ctx.moveTo).toHaveBeenCalledWith(236, 1.25 - 3.5);
    expect(ctx.lineTo).toHaveBeenCalledWith(241, 1.25);
    expect(ctx.closePath).toHaveBeenCalled();
  });

  it('writes the clock time every 10 seconds of samples', () => {
    const { graph, labels } = mountGraph();
    const start = new Date(2026, 0, 2, 3, 4, 5).getTime();
    for (let i = 0; i <= 40; i += 1) graph.pushSample(start + i * 500, 0.3);
    expect(labels().filter((label) => /^\d\d:\d\d:\d\d$/.test(label)))
      .toEqual(expect.arrayContaining(['03:04:05', '03:04:15', '03:04:25']));
    expect(new Set(labels().filter((label) => /^\d\d:\d\d:\d\d$/.test(label))).size).toBe(3);
  });

  it('resets to an empty timeline at the live edge', async () => {
    const { graph, follow, spacer, scrollTo } = mountGraph();
    for (let i = 0; i < 200; i += 1) graph.pushSample(i * 500, 0.3);
    graph.addEvent(100000, 'applying', 'step one');
    graph.beginGap(101000, 'no face');
    await scrollTo(0);
    expect(follow.hidden).toBe(false);

    graph.reset();
    expect(graph.stats()).toMatchObject({
      samples: 0, gaps: 0, events: 0, virtualHeight: 0, following: true,
    });
    expect(follow.hidden).toBe(true);
    expect(spacer.style.height).toBe('300px');

    graph.beginGap(102000, 'no face');
    expect(graph.stats().gaps).toBe(1);
    graph.setQualityVisible('blurred', false);
    expect(Object.keys(graph.stats().qualityVisible)).toEqual(QUALITY_STATES);
  });
});
