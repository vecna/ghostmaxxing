import { describe, expect, it } from 'vitest';
import {
   COACH_KEY, SAVED_KEY, createDeck, createSavedStore, readStored, swipeDecision, writeStored,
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
   it('saves on a long drag to the right and moves on with a long drag to the left', () => {
      expect(swipeDecision({ dx: 130, dy: 5, width: 400 })).toBe('save');
      expect(swipeDecision({ dx: -130, dy: -8, width: 400 })).toBe('next');
   });

   it('ignores short, vertical or invalid drags', () => {
      expect(swipeDecision({ dx: 60, dy: 0, width: 400 })).toBeNull();
      expect(swipeDecision({ dx: 150, dy: 200, width: 400 })).toBeNull();
      expect(swipeDecision({ dx: Number.NaN, dy: 0, width: 400 })).toBeNull();
      expect(swipeDecision({ dx: 150, dy: 0, width: 0 })).toBeNull();
   });

   it('accepts a quick flick that is shorter than the distance threshold', () => {
      expect(swipeDecision({ dx: 50, dy: 2, width: 400, durationMs: 60 })).toBe('save');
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

   it('handles an empty deck', () => {
      const deck = createDeck();
      expect(deck.current()).toBeNull();
      expect(deck.next()).toEqual({ entry: null, wrapped: false });
   });
});

describe('saved store and storage helpers', () => {
   it('persists saved Ghostyles with the three stored fields only', () => {
      const storage = memoryStorage();
      const saved = createSavedStore(storage);
      expect(saved.add({ ...entry('a', 'api'), ghostyle: { shapes: [] }, description: 'x' })).toBe(true);
      expect(saved.add(entry('a'))).toBe(false);
      expect(JSON.parse(storage.getItem(SAVED_KEY))).toEqual([
         { id: 'a', url: 'https://example.test/a.json', source: 'api' },
      ]);
      expect(createSavedStore(storage).has('a')).toBe(true);
   });

   it('removes entries', () => {
      const storage = memoryStorage();
      const saved = createSavedStore(storage);
      saved.add(entry('a'));
      saved.add(entry('b'));
      expect(saved.remove('a')).toBe(true);
      expect(saved.remove('a')).toBe(false);
      expect(saved.list().map(item => item.id)).toEqual(['b']);
   });

   it('drops malformed stored data and the entries of the JavaScript format', () => {
      const storage = memoryStorage();
      storage.setItem(SAVED_KEY, JSON.stringify([
         { id: 'ok', url: 'ghostyles/ok.json', name: 'Old name' }, { id: 'old', url: 'ghostyles/old.js' },
         { id: 'query', url: 'https://example.test/a.js?x=.json' }, { id: 5, url: 'u.json' }, null, 'text',
      ]));
      expect(createSavedStore(storage).list()).toEqual([{ id: 'ok', url: 'ghostyles/ok.json', source: 'default' }]);
      storage.setItem(SAVED_KEY, '{not json');
      expect(createSavedStore(storage).list()).toEqual([]);
   });

   it('keeps working when storage is blocked', () => {
      const storage = memoryStorage(true);
      const saved = createSavedStore(storage);
      expect(saved.add(entry('a'))).toBe(true);
      expect(saved.has('a')).toBe(true);
      expect(readStored(storage, COACH_KEY, false)).toBe(false);
      expect(writeStored(storage, COACH_KEY, true)).toBe(false);
   });
});
