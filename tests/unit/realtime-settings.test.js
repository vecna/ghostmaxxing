import { describe, expect, it } from 'vitest';
import { createFaceArchive } from '../../lab-js/face-archive.js';
import { clearBaseline, loadBaseline, saveBaseline } from '../../lab-js/realtime/realtime-settings.js';

const descriptor = Array.from({ length: 128 }, (_, index) => index / 128);
const conditions = {
  rollDegrees: 0,
  yawOffset: 0.01,
  boxWidthRatio: 0.4,
  centerXRatio: 0.5,
  centerYRatio: 0.5,
  luma: 0.6,
};
const guide = {
  aspectRatio: 4 / 3,
  box: { x: 0.2, y: 0.1, width: 0.5, height: 0.7 },
  landmarks: Array.from({ length: 68 }, (_, index) => ({ x: index / 100, y: index / 200 })),
};
const calibration = { conditions, guide, noiseFloor: 0.01, capturedAt: 1234, sourceKind: 'camera' };
const baseline = { descriptor, samples: 5, ...calibration };

/** Supplies an isolated storage implementation for both sides of the archive. */
function testArchives() {
  const entries = new Map();
  const storage = { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) };
  return { storage, realtime: createFaceArchive({ storage }), lab: createFaceArchive({ storage }) };
}

describe('realtime baseline persistence', () => {
  it('restores the camera calibration and shares the face and its source with the other tools', async () => {
    const { realtime, lab } = testArchives();
    await saveBaseline(baseline, realtime);

    expect(loadBaseline(realtime)).toMatchObject({ descriptor, archiveId: 0, ...calibration });
    expect(lab.active()).toMatchObject({
      id: 0,
      descriptor,
      source: { tool: 'makeup-inspector', input: 'camera', saved: 'automatic', frames: 5, spread: 0.01 },
    });

    await lab.remove(0);
    expect(loadBaseline(realtime)).toBeNull();
    expect(realtime.read().nextId).toBe(1);
  });

  it('ignores previous formats and does not save a video baseline', async () => {
    const { storage, realtime, lab } = testArchives();
    storage.setItem('gstmxx.realtime.baseline', JSON.stringify({ ...baseline, format: 3 }));
    storage.setItem('local-face-lab-db-v1', JSON.stringify({ faces: [{ id: 0, descriptor }], nextId: 1 }));
    expect(loadBaseline(realtime)).toBeNull();
    expect(lab.read().faces).toEqual([]);

    expect(await saveBaseline({ ...baseline, sourceKind: 'video' }, realtime)).toBeNull();
    expect(lab.read().faces).toEqual([]);
  });

  it('uses a face without a complete calibration, but without its pose guide', async () => {
    const { realtime, lab } = testArchives();
    await saveBaseline({ ...baseline, conditions: undefined }, realtime);
    expect(loadBaseline(realtime)).toMatchObject({ descriptor, noiseFloor: 0.01, conditions: null, guide: null });

    // A face from the Showroom has the spread of its reading, a face from the Lab has none.
    await lab.save({
      descriptor,
      savedAt: '2026-12-24T10:00:00Z',
      source: { tool: 'ghostyle-showroom', spread: 0.2 },
    });
    expect(loadBaseline(realtime)).toEqual({
      descriptor,
      archiveId: 1,
      tool: 'Ghostyle Showroom',
      capturedAt: Date.parse('2026-12-24T10:00:00Z'),
      noiseFloor: 0.2,
      conditions: null,
      guide: null,
    });
    await lab.save({ descriptor, savedAt: '2026-12-24T10:00:00Z', source: { tool: 'makeup-lab', frames: 1 } });
    expect(loadBaseline(realtime)).toMatchObject({ archiveId: 2, noiseFloor: null });
  });

  it('follows the face that the person puts in use', async () => {
    const { realtime, lab } = testArchives();
    const first = await saveBaseline(baseline, realtime);
    await saveBaseline(baseline, realtime);
    expect(loadBaseline(realtime).archiveId).toBe(1);
    await lab.use(first.id);
    expect(loadBaseline(realtime).archiveId).toBe(first.id);
    await lab.use(null);
    expect(loadBaseline(realtime)).toBeNull();
    expect(lab.read().faces).toHaveLength(2);
  });

  it('keeps the faces of other sessions and deletes only the face of the baseline on a reset', async () => {
    const { realtime, lab } = testArchives();
    const first = await saveBaseline(baseline, realtime);
    const second = await saveBaseline(baseline, realtime);
    expect(second.id).toBe(first.id + 1);
    await clearBaseline(second.id, realtime);
    expect(loadBaseline(realtime)).toBeNull();
    expect(lab.read().faces.map(face => face.id)).toEqual([first.id]);
    await clearBaseline(null, realtime);
    expect(lab.read().faces).toHaveLength(1);
  });
});
