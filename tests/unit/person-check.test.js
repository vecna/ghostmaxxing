import { describe, expect, it, vi } from 'vitest';
import { setLocale, t } from '../../lab-js/i18n.js';
import { createPersonCheck } from '../../lab-js/saved-faces/person-check.js';
import { createFaceQuestion } from '../../lab-js/saved-faces/question.js';

/** A detection at a known distance from the zero descriptor. */
function seen(distance, good = true) {
   const descriptor = new Float32Array(128);
   descriptor[0] = distance;
   return { descriptor, good };
}
const gate = result => (result?.good ? '' : 'gx_hint_yaw');
const zero = new Float32Array(128);

/** Offers a frame when the check asks for one, each 250 ms, with a person in the frame. */
function run(check, start, frames) {
   frames.forEach((frame, index) => {
      const now = start + index * 250;
      if (check.due(now, true)) check.offer(frame, now);
   });
   return check.state;
}

function started(options) {
   const check = createPersonCheck(gate, options);
   check.begin(zero, 0);
   return check;
}

describe('the check of the person', () => {
   it('needs three good frames, and takes their median', () => {
      const check = started();
      expect(run(check, 0, [seen(0.8), seen(0.8)])).toBe('checking');
      expect(check.hint).toBe('');
      expect(run(check, 500, [seen(0.8, false), null])).toBe('checking');
      expect(check.hint).toBe('gx_hint_yaw');
      expect(run(check, 1000, [seen(0.8)])).toBe('different');
      expect(run(started(), 0, [seen(0.8), seen(0.4), seen(0.5)])).toBe('same');
      expect(run(started(), 0, [seen(0.8), seen(0.4), seen(0.7)])).toBe('different');
   });

   it('does not take two frames of the same moment', () => {
      const check = started();
      expect(check.due(0, true)).toBe(true);
      check.offer(seen(0.8), 0);
      expect(check.due(60, true)).toBe(false);
      expect(check.due(200, true)).toBe(true);
   });

   it('stops the results while the answer is not known, but not for a long time', () => {
      const check = started();
      expect(check.blocks(0)).toBe(true);
      expect(check.blocks(3999)).toBe(true);
      expect(check.blocks(4000)).toBe(false);
      run(check, 5000, [seen(0.8), seen(0.8), seen(0.8)]);
      expect(check.blocks(60000)).toBe(true);
      run(check, 6000, [seen(0.3), seen(0.3)]);
      expect(check.state).toBe('same');
      expect(check.blocks(6300)).toBe(false);
   });

   it('looks again after an empty frame, and at intervals', () => {
      const check = started();
      run(check, 0, [seen(0.3), seen(0.3), seen(0.3)]);
      expect(check.due(1000, true)).toBe(false);
      // A short absence, as when a person turns the head.
      check.due(1100, false);
      expect(check.due(2000, true)).toBe(false);
      expect(check.state).toBe('same');
      check.due(3000, false);
      expect(check.due(4500, true)).toBe(true);
      expect(check.state).toBe('checking');
      run(check, 4500, [seen(0.3), seen(0.3), seen(0.3)]);
      expect(check.due(14000, true)).toBe(false);
      expect(check.due(15100, true)).toBe(true);
      // A frame that is not good gives no answer. The check tries again soon.
      expect(check.offer(seen(0.8, false), 15100)).toBe('same');
      expect(check.due(15500, true)).toBe(false);
      expect(check.due(16100, true)).toBe(true);
      // One far frame is not an answer.
      expect(check.offer(seen(0.8), 16100)).toBe('checking');
      expect(run(check, 16400, [seen(0.8), seen(0.8)])).toBe('different');
   });

   it('believes a person who says "It is me", until nobody is there for a longer time', () => {
      const check = started();
      run(check, 0, [seen(0.8), seen(0.8), seen(0.8)]);
      check.trust();
      expect(check.blocks(1000)).toBe(false);
      expect(check.due(60000, true)).toBe(false);
      check.due(61000, false);
      expect(check.due(75000, true)).toBe(false);
      check.due(80000, false);
      expect(check.due(95000, true)).toBe(true);
      expect(check.state).toBe('checking');
   });

   it('ends after the first answer, for a tool where makeup changes the face later', () => {
      const same = started({ once: true });
      expect(run(same, 0, [seen(0.3), seen(0.3), seen(0.3)])).toBe('off');
      expect(same.due(60000, true)).toBe(false);
      const trusted = started({ once: true });
      expect(run(trusted, 0, [seen(0.8), seen(0.8), seen(0.8)])).toBe('different');
      trusted.trust();
      expect(trusted.state).toBe('off');
   });

   it('does nothing without a face in use, and knows the person of a new face', () => {
      const check = createPersonCheck(gate);
      check.trust();
      expect([check.state, check.due(0, true), check.blocks(0)]).toEqual(['off', false, false]);
      check.taken(zero, 0);
      expect([check.state, check.due(300, true), check.blocks(0)]).toEqual(['same', false, false]);
   });
});

describe('the question about the face', () => {
   it('shows the face, runs one answer and follows the language', () => {
      setLocale('en');
      const host = document.createElement('div');
      const question = createFaceQuestion(host);
      const box = host.firstElementChild;
      expect(box.hidden).toBe(true);
      const answers = [vi.fn(), vi.fn()];
      question.ask({
         face: { id: 3, thumbnail: 'data:image/jpeg;base64,AA' }, message: 'faces_question', params: { id: 3 },
         answers: [{ label: 'faces_new', run: answers[0] }, { label: 'faces_question_use', params: { id: 3 }, run: answers[1] }],
      });
      expect(box.hidden).toBe(false);
      expect(box.querySelector('img').src).toContain('data:image/jpeg');
      expect(box.querySelector('[role="status"]').textContent).toBe(t('faces_question', { id: 3 }));
      setLocale('it');
      const [first, second] = box.querySelectorAll('button');
      expect([first.textContent, second.textContent]).toEqual([t('faces_new'), t('faces_question_use', { id: 3 })]);
      second.click();
      expect(answers[1]).toHaveBeenCalledOnce();
      expect(answers[0]).not.toHaveBeenCalled();
      expect([box.hidden, question.open]).toEqual([true, false]);
      setLocale('en');
   });
});
