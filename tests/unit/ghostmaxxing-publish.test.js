import { describe, expect, it, vi } from 'vitest';
import { PUBLISH_RETRIES, publishGhostyle } from '../../lab-js/ghostmaxxing/publish.js';

const failure = code => Object.assign(new Error(code), { code });

/** A page with one Ghostyle, and a server that refuses the first `refusals` requests. */
function setup(refusals, code = 'id_in_use') {
   const ghostyle = { id: 'showroom-quiet-falcon-42' };
   const sent = [];
   const submit = vi.fn(async value => {
      sent.push(value.id);
      if (sent.length <= refusals) throw failure(code);
   });
   const rename = vi.fn(id => { ghostyle.id = id; return ghostyle; });
   return { ghostyle, sent, submit, rename };
}

describe('publication of a Ghostyle', () => {
   it('sends a Ghostyle with a free id one time', async () => {
      const { ghostyle, submit, rename } = setup(0);
      expect(await publishGhostyle(ghostyle, { submit, rename })).toEqual({ id: 'showroom-quiet-falcon-42', renamed: false });
      expect(submit).toHaveBeenCalledOnce();
      expect(rename).not.toHaveBeenCalled();
   });

   it('changes the number when the id is in use, and does not try an id of the page or an id that was refused', async () => {
      const { ghostyle, sent, submit, rename } = setup(3);
      const taken = vi.fn(id => Number(id.slice(-2)) < 50);
      const result = await publishGhostyle(ghostyle, { submit, rename, taken });
      expect(result).toEqual({ id: ghostyle.id, renamed: true });
      expect(sent).toHaveLength(4);
      expect(new Set(sent).size).toBe(4);
      for (const id of sent.slice(1)) {
         expect(id).toMatch(/^showroom-quiet-falcon-\d{2}$/);
         expect(Number(id.slice(-2))).toBeGreaterThanOrEqual(50);
      }
   });

   it('stops after the limit', async () => {
      const { ghostyle, submit, rename } = setup(100);
      await expect(publishGhostyle(ghostyle, { submit, rename })).rejects.toMatchObject({ code: 'id_in_use' });
      expect(submit).toHaveBeenCalledTimes(PUBLISH_RETRIES + 1);
      expect(rename).toHaveBeenCalledTimes(PUBLISH_RETRIES);
   });

   it('keeps the id when the problem is not the id', async () => {
      const { ghostyle, submit, rename } = setup(1, 'rate_limited');
      await expect(publishGhostyle(ghostyle, { submit, rename })).rejects.toMatchObject({ code: 'rate_limited' });
      expect(submit).toHaveBeenCalledOnce();
      expect(ghostyle.id).toBe('showroom-quiet-falcon-42');
   });
});
