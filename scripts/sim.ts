// Plays AI vs AI matches and prints balance numbers.
//   npm run sim            2000 matches per pairing
//   npm run sim -- 500     500 matches per pairing
//   npm run sim -- 500 tune   also search for Health values that even out win rates
import { chooseAction, LEVELS, W, type Level } from '../src/engine/ai';
import { apply, newGame } from '../src/engine/game';
import { WRESTLERS } from '../src/engine/wrestlers';
import type { Wrestler } from '../src/engine/types';

const N = Number(process.argv[2] ?? 2000);
const TUNE = process.argv[3] === 'tune';

function play(a: Wrestler, b: Wrestler, seed: number, first: 0 | 1, levels: [Level, Level] = ['normal', 'normal']) {
  let s = newGame(a, b, seed, first);
  let steps = 0;
  while (s.phase !== 'over') {
    // the player deciding: the defender while an attack is pending
    const who = s.phase === 'defend' ? 1 - s.active : s.active;
    s = apply({ ...s, log: [] }, chooseAction(s, levels[who]));
    if (++steps > 20000) throw new Error(`Match did not finish: ${a.name} vs ${b.name} seed ${seed}`);
  }
  return { winner: s.winner!, turns: s.turn, first };
}

function round(n: number, verbose: boolean) {
  const wins = WRESTLERS.map(() => 0);
  const games = WRESTLERS.map(() => 0);
  const turns: number[] = [];
  let firstWins = 0;
  let total = 0;
  const lines: string[] = [];
  for (let i = 0; i < WRESTLERS.length; i++) {
    for (let j = i + 1; j < WRESTLERS.length; j++) {
      let aWins = 0;
      for (let k = 0; k < n; k++) {
        const r = play(WRESTLERS[i], WRESTLERS[j], k * 7919 + i * 131 + j * 17 + 13, (k % 2) as 0 | 1);
        if (r.winner === 0) aWins++;
        if (r.winner === r.first) firstWins++;
        turns.push(r.turns / 2);
        total++;
      }
      wins[i] += aWins;
      wins[j] += n - aWins;
      games[i] += n;
      games[j] += n;
      const pct = (aWins / n) * 100;
      if (pct < 42 || pct > 58) lines.push(`  lopsided: ${WRESTLERS[i].name} beats ${WRESTLERS[j].name} ${pct.toFixed(0)}%`);
    }
  }
  const rates = wins.map((w, i) => (w / games[i]) * 100);
  if (verbose) {
    WRESTLERS.forEach((w, i) => console.log(`${w.name.padEnd(16)} Health ${w.maxHealth}  wins ${rates[i].toFixed(1)}%`));
    turns.sort((x, y) => x - y);
    console.log(`first player wins ${((firstWins / total) * 100).toFixed(1)}% | turns per player: median ${turns[Math.floor(turns.length / 2)]}, 10th-90th pct ${turns[Math.floor(turns.length * 0.1)]}-${turns[Math.floor(turns.length * 0.9)]}`);
    console.log(lines.length ? lines.join('\n') : '  no pairing outside 42-58%');
  }
  return rates;
}

// npm run sim -- 40 levels   difficulty levels against each other, 40 matches per pairing and seat
if (process.argv[3] === 'levels') {
  for (const kv of process.argv.slice(4)) {
    const [k, v] = kv.split('=');
    (W as Record<string, number>)[k] = Number(v);
  }
  const versus = (x: Level, y: Level) => {
    let wins = 0;
    let total = 0;
    const t0 = Date.now();
    for (let i = 0; i < WRESTLERS.length; i++) {
      for (let j = 0; j < WRESTLERS.length; j++) {
        if (i === j) continue;
        for (let k = 0; k < N; k++) {
          const r = play(WRESTLERS[i], WRESTLERS[j], k * 7919 + i * 131 + j * 17 + 5, (k % 2) as 0 | 1, [x, y]);
          if (r.winner === 0) wins++;
          total++;
        }
      }
    }
    console.log(`${x} beats ${y}: ${((wins / total) * 100).toFixed(1)}% of ${total} (${((Date.now() - t0) / total).toFixed(0)} ms a match)`);
  };
  const only = process.argv.slice(4).find((x) => x.includes('-'));
  if (only) versus(only.split('-')[0] as Level, only.split('-')[1] as Level);
  else {
    versus('normal', 'easy');
    versus('hard', 'normal');
    versus('hard', 'easy');
  }
  void LEVELS;
  process.exit(0);
}

if (TUNE) {
  for (let pass = 0; pass < 8; pass++) {
    const rates = round(Math.min(N, 200), false);
    let changed = false;
    rates.forEach((r, i) => {
      if (r > 52.5) { WRESTLERS[i].maxHealth -= 1; changed = true; }
      else if (r < 47.5) { WRESTLERS[i].maxHealth += 1; changed = true; }
    });
    if (!changed) break;
  }
  console.log('Suggested Health:', WRESTLERS.map((w) => `${w.id}=${w.maxHealth}`).join(' '));
}
round(N, true);
