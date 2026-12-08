import { describe, expect, it } from 'vitest';
import { chooseAction } from './ai';
import { blankBuild, HEALTH_RANGE, healthFor, isTested, playKey, problems, randomBuild, sparring, toWrestler, withTest, type Build } from './creator';
import { apply, newGame } from './game';
import { WRESTLERS } from './wrestlers';

const named = (): Build => ({ ...blankBuild('custom-test'), name: 'Test Dummy' });

describe('wrestler creator', () => {
  it('accepts the starting build once it has a name', () => {
    expect(problems(blankBuild('custom-test'))).toContain('Give your wrestler a name.');
    expect(problems(named())).toEqual([]);
  });

  it('rejects damage outside the allowed range, Guard strikes above level 1, and repeated signature effects', () => {
    expect(problems({ ...named(), damage: [1, 2, 4, 6, 11] }).length).toBe(1);
    expect(problems({ ...named(), strike: ['guard', 'guard', 'grapple', 'aerial', 'heat'] }).length).toBe(1);
    const b = named();
    b.signatures[1].template = b.signatures[0].template;
    expect(problems(b).some((p) => p.includes('three different'))).toBe(true);
  });

  it('turns a build into a wrestler the engine can use', () => {
    const w = toWrestler({ ...named(), trait: 'earlySuper' });
    expect(w.levels.length).toBe(5);
    expect(w.levels[0].strike).toBe('guard');
    expect(w.powerRung).toBe(3);
    expect(w.signatures.length).toBe(3);
    expect(w.maxHealth).toBeGreaterThanOrEqual(HEALTH_RANGE[0]);
    expect(w.maxHealth).toBeLessThanOrEqual(HEALTH_RANGE[1]);
  });

  it('keeps a test result only while the choices that affect play are unchanged', () => {
    const tested = withTest(named(), 21.4);
    expect(isTested(tested)).toBe(true);
    expect(healthFor(tested)).toBe(21);
    expect(isTested({ ...tested, name: 'New Name', color: 2 })).toBe(true);
    expect(isTested({ ...tested, damage: [1, 2, 4, 6, 10] })).toBe(false);
    expect(playKey(tested)).toBe(playKey(named()));
  });

  it('charges more Health for a stronger mat in the estimate', () => {
    const weak = healthFor({ ...named(), damage: [1, 2, 3, 5, 8] });
    const strong = healthFor({ ...named(), damage: [2, 3, 5, 7, 10], trait: 'earlySuper' });
    expect(weak).toBeGreaterThan(strong);
  });

  it('runs a sparring test that reports progress and returns a Health', () => {
    const run = sparring(named(), 1);
    let last = 0;
    let step = run.next();
    while (!step.done) {
      expect(step.value).toBeGreaterThan(last);
      last = step.value;
      step = run.next();
    }
    expect(last).toBe(1);
    expect(Number.isFinite(step.value)).toBe(true);
  });

  it('plays full matches with random custom builds against the starters', () => {
    let a = 7;
    const rnd = () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 12; i++) {
      const b = randomBuild(`custom-r${i}`, rnd);
      expect(problems(b)).toEqual([]);
      let s = newGame(toWrestler(b), WRESTLERS[i % 8], i + 1, (i % 2) as 0 | 1);
      let steps = 0;
      while (s.phase !== 'over') {
        s = apply({ ...s, log: [] }, chooseAction(s));
        expect(++steps).toBeLessThan(5000);
        const cards = s.deck.length + s.discard.length + s.market.filter(Boolean).length + s.players[0].hand.length + s.players[1].hand.length;
        expect(cards).toBe(20);
      }
    }
  });
});
