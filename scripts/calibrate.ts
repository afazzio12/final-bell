// Finds the fair Health of random custom builds, to fit the creator's point costs.
//   npx tsx scripts/calibrate.ts <worker> <builds> [matches] [check]
// Prints one JSON line per build. With "check", uses the creator's own Health and reports the win rate.
import { chooseAction } from '../src/engine/ai';
import { healthFor, rawHealth, randomBuild, sparring, toWrestler, withTest, type Build } from '../src/engine/creator';
import { apply, newGame } from '../src/engine/game';
import { WRESTLERS } from '../src/engine/wrestlers';
import type { Wrestler } from '../src/engine/types';

const worker = Number(process.argv[2] ?? 0);
const builds = Number(process.argv[3] ?? 10);
const N = Number(process.argv[4] ?? 120);
const CHECK = process.argv[5] === 'check';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function winRate(w: Wrestler, salt: number): number {
  let wins = 0;
  let total = 0;
  WRESTLERS.forEach((opp, j) => {
    for (let k = 0; k < N; k++) {
      let s = newGame(w, opp, k * 7919 + j * 131 + salt * 17 + 3, (k % 2) as 0 | 1);
      while (s.phase !== 'over') s = apply({ ...s, log: [] }, chooseAction(s));
      if (s.winner === 0) wins++;
      total++;
    }
  });
  return wins / total;
}

const rnd = rng((CHECK ? 5000 : 0) + worker * 1000 + 7);
for (let i = 0; i < builds; i++) {
  const b: Build = randomBuild(`w${worker}b${i}`, rnd);
  const base = toWrestler(b);
  if (CHECK) {
    // the creator's own sparring test, then an independent, larger run with different matches
    const run = sparring(b);
    let step = run.next();
    while (!step.done) step = run.next();
    const tested = withTest(b, step.value);
    const w = toWrestler(tested);
    console.log(JSON.stringify({ estimate: +rawHealth(b).toFixed(1), fair: +step.value.toFixed(1), health: healthFor(tested), win: +winRate(w, i + 50).toFixed(3) }));
    continue;
  }
  const lo = 18;
  const hi = 26;
  const a = winRate({ ...base, maxHealth: lo }, i);
  const c = winRate({ ...base, maxHealth: hi }, i);
  // straight line through the two results, read off where it crosses 50%
  const fair = c === a ? (lo + hi) / 2 : lo + ((0.5 - a) * (hi - lo)) / (c - a);
  console.log(JSON.stringify({ fair, a, c, b }));
}
