import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
   DETECTION,
   createFaceCheck,
   detectInTwoPasses,
   faceCheckLabelKey,
   faceCheckState,
   updateFaceCheck,
} from '../../lab-js/face-check.mjs';
import { messages } from '../../lab-js/i18n.js';

const css = readFileSync('styles/face-check.css', 'utf8');

describe('the two detections', () => {
   it('do the approximate detection only when the standard detection finds no face', async () => {
      const face = { descriptor: [1] };
      const standard = vi.fn(async () => face);
      const approximate = vi.fn(async () => ({ descriptor: [2] }));
      expect(await detectInTwoPasses(standard, approximate, 'frame')).toEqual({ result: face, detection: 'standard' });
      expect(approximate).not.toHaveBeenCalled();

      standard.mockResolvedValue(undefined);
      const second = await detectInTwoPasses(standard, approximate, 'frame');
      expect(second.detection).toBe('approximate');
      expect(second.result.descriptor).toEqual([2]);
      expect(approximate).toHaveBeenCalledWith('frame');

      approximate.mockResolvedValue(null);
      expect(await detectInTwoPasses(standard, approximate, 'frame')).toEqual({ result: null, detection: 'none' });
   });

   it('ask the second model only after the standard detection, and do not search an empty frame', async () => {
      const face = { descriptor: [1] };
      const standard = vi.fn(async () => face);
      const approximate = vi.fn(async () => face);
      const seesFace = vi.fn(() => false);
      expect((await detectInTwoPasses(standard, approximate, 'frame', seesFace)).detection).toBe('standard');
      expect(seesFace).not.toHaveBeenCalled();

      standard.mockResolvedValue(undefined);
      expect(await detectInTwoPasses(standard, approximate, 'frame', seesFace)).toEqual({ result: null, detection: 'no-subject' });
      seesFace.mockReturnValue(null);
      expect(await detectInTwoPasses(standard, approximate, 'frame', seesFace)).toEqual({ result: null, detection: 'standard-none' });
      expect(approximate).not.toHaveBeenCalled();

      seesFace.mockReturnValue(true);
      expect(await detectInTwoPasses(standard, approximate, 'frame', seesFace)).toEqual({ result: face, detection: 'approximate' });
   });
});

describe('the state of the face check', () => {
   it('has a result only after a detection found a face', () => {
      expect(faceCheckState({ status: 'matched', detection: 'standard' })).toEqual({ detection: 'standard', status: 'matched' });
      expect(faceCheckState({ status: 'far', detection: 'approximate' })).toEqual({ detection: 'approximate', status: 'far' });
      expect(faceCheckState({ status: 'near' })).toEqual({ detection: 'standard', status: 'near' });
      expect(faceCheckState({ status: 'absent', detection: 'approximate' })).toEqual({ detection: 'none', status: null });
      expect(faceCheckState({ status: 'noface' })).toEqual({ detection: 'no-subject', status: null });
      expect(faceCheckState({ status: 'partial' })).toEqual({ detection: 'standard-none', status: null });
      // A face without a saved face to compare with.
      expect(faceCheckState({ status: 'empty', detection: 'approximate' })).toEqual({ detection: 'approximate', status: null });
      for (const status of ['empty', 'waiting', 'busy']) {
         expect(faceCheckState({ status })).toEqual({ detection: null, status: null });
      }
   });

   it('has a sentence in the three languages for each state', () => {
      const keys = [...Object.values(DETECTION), null].map(faceCheckLabelKey);
      expect(new Set(keys).size).toBe(6);
      for (const key of keys) {
         for (const locale of ['en', 'it', 'pt']) expect(messages[key][locale]).toBeTruthy();
      }
   });

   it('writes the attributes, the distance and the words on the mark', () => {
      const mark = createFaceCheck(document, 'large');
      expect(mark.className).toBe('gm-check gm-check--large');
      expect([...mark.children].map(node => node.className)).toEqual(
         ['gm-check__pass', 'gm-check__pass', 'gm-check__link', 'gm-check__result']);
      const t = key => messages[key].en;

      updateFaceCheck(mark, { status: 'far', detection: 'approximate', distance: 0.714 }, t, 'No match');
      expect(mark.dataset.detection).toBe('approximate');
      expect(mark.dataset.status).toBe('far');
      expect(mark.querySelector('.gm-check__result').textContent).toBe('0.71');
      expect(mark.getAttribute('aria-label')).toBe(
         'Standard detection: no face found. Approximate detection: face found. No match 0.71.');

      updateFaceCheck(mark, { status: 'absent', detection: 'approximate', distance: null }, t, 'No face found');
      expect(mark.dataset.detection).toBe('none');
      expect(mark.dataset.status).toBeUndefined();
      expect(mark.querySelector('.gm-check__result').textContent).toBe('');
      expect(mark.getAttribute('aria-label')).toBe(messages.face_check_none.en);

      updateFaceCheck(mark, { status: 'waiting' }, t);
      expect(mark.dataset.detection).toBeUndefined();
      expect(mark.title).toBe('No measurement yet.');
   });
});

describe('the style of the face check', () => {
   it('keeps the result colours in the circle and the stripes in the squares', () => {
      const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(rule => rule.trim()).filter(Boolean);
      for (const rule of rules) {
         const [selector, body = ''] = rule.split('{');
         if (/__pass/.test(selector)) expect(body).not.toMatch(/--gm-tool-(red|yellow|green)|--result/);
         if (/__result/.test(selector)) expect(body).not.toMatch(/no-face|--stripes/);
      }
      expect(css).toMatch(/\.gm-check\[data-detection="none"\] \.gm-check__pass \{\s*background: var\(--stripes\)/);
   });

   it('defines the result colours one time, and no colour of its own', () => {
      for (const [status, colour] of [['matched', 'red'], ['near', 'yellow'], ['far', 'green']]) {
         expect(css).toContain(`.gm-status[data-status="${status}"] { --gm-status: var(--gm-tool-${colour}); }`);
         expect(css).toContain(`.gm-result[data-status="${status}"] { background: var(--gm-tool-${colour}); }`);
      }
      expect(css.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi)).toBeNull();
      for (const file of ['styles/ghostmaxxing.css', 'styles/workshop.css']) {
         expect(readFileSync(file, 'utf8')).not.toMatch(/data-status="(matched|near|far)"\]\s*\{[^}]*--gm-tool-(red|yellow|green)/);
      }
      expect(readFileSync('styles/styles.css', 'utf8')).toContain('@import url("./face-check.css");');
   });
});
