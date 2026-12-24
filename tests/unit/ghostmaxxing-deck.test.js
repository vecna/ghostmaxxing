import { describe, expect, it } from 'vitest';
import {
   COACH_KEY, LAST_KEY, createDeck, readStored, swipeDecision, writeStored,
} from '../../lab-js/ghostmaxxing/deck.js';

/** In-memory Storage double. `broken` makes every call throw, like a blocked localStorage. */
function memoryStorage(broken = false) {
   const data = new Map();
   return {
      getItem(key) { if (broken) throw new Error('blocked'); return data.has(key) ? data.get(key) : null; },
      setItem(key, value) { if (broken) throw new Error('blocked'); data.set(key, String(value)); },
   };
}

const entry = (id, source = 'default') => ({ id, url: 'https://example.test/' + id + '.json', source });

describe('swipeDecision', () => {
   it('opens "Customize Ghostyle" on a long drag to the right and moves on with a long drag to the left', () => {
      expect(swipeDecision({ dx: 130, dy: 5, width: 400 })).toBe('mine');
      expect(swipeDecision({ dx: -130, dy: -8, width: 400 })).toBe('next');
   });

   it('ignores short, vertical or invalid drags', () => {
      expect(swipeDecision({ dx: 60, dy: 0, width: 400 })).toBeNull();
      expect(swipeDecision({ dx: 150, dy: 200, width: 400 })).toBeNull();
      expect(swipeDecision({ dx: Number.NaN, dy: 0, width: 400 })).toBeNull();
      expect(swipeDecision({ dx: 150, dy: 0, width: 0 })).toBeNull();
   });

   it('accepts a quick flick that is shorter than the distance threshold', () => {
      expect(swipeDecision({ dx: 50, dy: 2, width: 400, durationMs: 60 })).toBe('mine');
      expect(swipeDecision({ dx: -50, dy: 2, width: 400, durationMs: 60 })).toBe('next');
      expect(swipeDecision({ dx: 10, dy: 0, width: 400, durationMs: 5 })).toBeNull();
   });
});

describe('createDeck', () => {
   it('keeps order, skips duplicate ids and reports what is left', () => {
      const deck = createDeck([entry('a'), entry('b')]);
      expect(deck.add([entry('b'), entry('c'), null, { name: 'no id' }])).toBe(1);
      expect(deck.list().map(item => item.id)).toEqual(['a', 'b', 'c']);
      expect(deck.current().id).toBe('a');
      expect(deck.remaining).toBe(2);
   });

   it('advances and wraps to the first entry after the last', () => {
      const deck = createDeck([entry('a'), entry('b')]);
      expect(deck.next()).toMatchObject({ entry: { id: 'b' }, wrapped: false });
      expect(deck.remaining).toBe(0);
      expect(deck.next()).toMatchObject({ entry: { id: 'a' }, wrapped: true });
   });

   it('jumps to a named entry and refuses unknown ids', () => {
      const deck = createDeck([entry('a'), entry('b'), entry('c')]);
      expect(deck.goTo('c').id).toBe('c');
      expect(deck.index).toBe(2);
      expect(deck.goTo('zz')).toBeNull();
      expect(deck.index).toBe(2);
   });

   it('goes back and wraps to the last entry before the first', () => {
      const deck = createDeck([entry('a'), entry('b'), entry('c')]);
      expect(deck.previous().id).toBe('c');
      expect(deck.previous().id).toBe('b');
      expect(deck.index).toBe(1);
   });

   it('puts a new entry after the current one and makes it current', () => {
      const deck = createDeck([entry('a'), entry('b')]);
      expect(deck.insertNext(entry('made', 'session'))).toBe(true);
      expect(deck.list().map(item => item.id)).toEqual(['a', 'made', 'b']);
      expect(deck.current().id).toBe('made');
      expect(deck.insertNext(entry('a'))).toBe(false);
      const empty = createDeck();
      expect(empty.insertNext(entry('x'))).toBe(true);
      expect(empty.current().id).toBe('x');
   });

   it('gives an entry another id in the same position', () => {
      const deck = createDeck([entry('a'), entry('b'), entry('c')]);
      deck.goTo('b');
      expect(deck.rename('b', 'new')).toBe(true);
      expect(deck.list().map(item => item.id)).toEqual(['a', 'new', 'c']);
      expect(deck.current().id).toBe('new');
      expect(deck.has('b')).toBe(false);
      expect(deck.get('new')).toBe(deck.current());
      expect(deck.rename('new', 'a')).toBe(false);
      expect(deck.rename('missing', 'd')).toBe(false);
   });

   it('handles an empty deck', () => {
      const deck = createDeck();
      expect(deck.current()).toBeNull();
      expect(deck.next()).toEqual({ entry: null, wrapped: false });
      expect(deck.previous()).toBeNull();
   });
});

describe('storage helpers', () => {
   it('keeps the last Ghostyle and the coach state, and reads a default for missing or broken data', () => {
      const storage = memoryStorage();
      expect(readStored(storage, LAST_KEY, null)).toBeNull();
      expect(writeStored(storage, LAST_KEY, 'fuzz-1058')).toBe(true);
      expect(readStored(storage, LAST_KEY, null)).toBe('fuzz-1058');
      storage.setItem(COACH_KEY, '{not json');
      expect(readStored(storage, COACH_KEY, false)).toBe(false);
   });

   it('keeps working when storage is blocked', () => {
      const storage = memoryStorage(true);
      expect(readStored(storage, COACH_KEY, false)).toBe(false);
      expect(writeStored(storage, COACH_KEY, true)).toBe(false);
   });
});
