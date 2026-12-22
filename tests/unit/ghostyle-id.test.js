import { describe, expect, it } from 'vitest';
import { ID_PATTERN } from '../../lab-js/ghostyle-format.mjs';
import { ADJECTIVES, NOUNS, NUMBERS, readableGhostyleId, renumberGhostyleId } from '../../lab-js/ghostyle-id.mjs';

/** Tells if one letter changed, added or removed makes the other word. */
function oneLetterApart(a, b) {
   if (a.length === b.length) return [...a].filter((letter, i) => letter !== b[i]).length === 1;
   const [short, long] = a.length < b.length ? [a, b] : [b, a];
   return long.length - short.length === 1 && [...long].some((_, i) => long.slice(0, i) + long.slice(i + 1) === short);
}

describe('words of the Ghostyle ids', () => {
   it('has 128 adjectives, 256 nouns and 88 numbers, each one time', () => {
      expect(ADJECTIVES).toHaveLength(128);
      expect(NOUNS).toHaveLength(256);
      expect(new Set([...ADJECTIVES, ...NOUNS]).size).toBe(384);
      expect(NUMBERS).toHaveLength(88);
      expect([NUMBERS[0], NUMBERS.at(-1)]).toEqual([10, 99]);
      expect(NUMBERS).not.toContain(69);
      expect(NUMBERS).not.toContain(88);
   });

   it('has words of 3 to 8 letters that a person does not mistake for another one', () => {
      for (const words of [ADJECTIVES, NOUNS]) {
         for (const word of words) expect(word).toMatch(/^[a-z]{3,8}$/);
         const near = words.flatMap((a, i) => words.slice(i + 1).filter(b => oneLetterApart(a, b)).map(b => `${a}/${b}`));
         expect(near).toEqual([]);
      }
   });

   it('has no colour of skin, no judgement of a face, no result and no word of the project', () => {
      const refused = ['black', 'white', 'yellow', 'brown', 'pink', 'olive', 'pale', 'dark', 'ugly', 'pretty', 'fat',
         'old', 'safe', 'hidden', 'secret', 'perfect', 'clean', 'mask', 'match', 'atlas', 'seed', 'ghost', 'chair', 'mushroom'];
      expect([...ADJECTIVES, ...NOUNS].filter(word => refused.includes(word))).toEqual([]);
   });
});

describe('ids of new Ghostyles', () => {
   it('has the origin, two words of the list and a number, and agrees with the format', () => {
      for (const origin of ['showroom', 'brush', 'transfer']) {
         for (let i = 0; i < 200; i += 1) {
            const id = readableGhostyleId(origin);
            const [start, adjective, noun, number, ...rest] = id.split('-');
            expect(start).toBe(origin);
            expect(ADJECTIVES).toContain(adjective);
            expect(NOUNS).toContain(noun);
            expect(NUMBERS).toContain(Number(number));
            expect(rest).toEqual([]);
            expect(ID_PATTERN.test(id)).toBe(true);
         }
      }
   });

   it('uses each word of the list', () => {
      const words = new Set(Array.from({ length: 12000 }, () => readableGhostyleId('brush').split('-').slice(1, 3)).flat());
      expect(words.size).toBe(384);
   });

   it('does not give an id that is in use', () => {
      const seen = [];
      const id = readableGhostyleId('brush', candidate => seen.push(candidate) < 4);
      expect(seen).toHaveLength(4);
      expect(id).toBe(seen[3]);
      expect(() => readableGhostyleId('brush', () => true)).toThrow('No free Ghostyle id');
   });

   it('changes the number only, and never gives the same id again', () => {
      const id = 'showroom-quiet-falcon-42';
      for (let i = 0; i < 300; i += 1) {
         const next = renumberGhostyleId(id);
         expect(next).toMatch(/^showroom-quiet-falcon-\d{2}$/);
         expect(next).not.toBe(id);
      }
      expect(renumberGhostyleId(id, candidate => candidate !== 'showroom-quiet-falcon-17')).toBe('showroom-quiet-falcon-17');
   });
});
