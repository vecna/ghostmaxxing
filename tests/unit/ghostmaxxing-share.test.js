import { describe, expect, it } from 'vitest';
import { readShareLink } from '../../lab-js/ghostmaxxing/share.js';

describe('share link', () => {
   it('reads a link back and ignores anything that is not an id', () => {
      expect(readShareLink({ search: '?ghostyle=fuzz-six-thin-lines-1058&colour=00e5ff' })).toEqual({ id: 'fuzz-six-thin-lines-1058' });
      expect(readShareLink({ search: '?ghostyle=<script>' })).toEqual({ id: null });
      expect(readShareLink({ search: '?ghostyle=ab' })).toEqual({ id: null });
      expect(readShareLink({ search: '' })).toEqual({ id: null });
   });
});
