import { describe, expect, it } from 'vitest';
import { chooseAction } from '../engine/ai';
import { apply, newGame } from '../engine/game';
import { WRESTLERS } from '../engine/wrestlers';
import { calloutsFor } from './callouts';

describe('comic callouts', () => {
  it('names every strike, block, reroll and knockout across full matches', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      let s = newGame(WRESTLERS[seed % 8], WRESTLERS[(seed + 3) % 8], seed * 37, (seed % 2) as 0 | 1);
      while (s.phase !== 'over') {
        const a = chooseAction(s);
        const next = apply({ ...s, log: [] }, a);
        const c = calloutsFor(s, a, next);
        for (const x of Object.values(c)) {
          seen.add(x.big);
          expect(x.big.length).toBeGreaterThan(2);
          expect(x.sub ?? '').not.toContain('undefined');
          expect(x.sub ?? '').not.toContain('NaN');
        }
        if (a.type === 'strike') expect(c[s.active]?.big).toBe('Strike!');
        if (a.type === 'dig') expect(c[s.active]?.big).toBe('Dig Deep!');
        if (a.type === 'block' && next.phase !== 'over') expect(c[(1 - s.active) as 0 | 1]).toBeDefined();
        if (a.type === 'end' || a.type === 'roll' || a.type === 'buy' || a.type === 'discard') expect(Object.keys(c).length).toBe(0);
        if (next.phase === 'over') {
          const loser = (1 - next.winner!) as 0 | 1;
          expect(c[loser]).toMatchObject({ big: 'K.O.!', stay: true });
        }
        s = next;
      }
    }
    for (const word of ['Strike!', 'Blocked!', 'Shut down!', 'Ouch!', 'Dig Deep!', 'Super die!', 'Second wind!', 'Knocked loose!', 'K.O.!']) {
      expect(seen.has(word), word).toBe(true);
    }
  });
});
