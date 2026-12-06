// Plays AI vs AI matches and prints balance numbers. Run with: npm run sim
import { chooseAction } from '../src/engine/ai';
import { apply, newGame } from '../src/engine/game';
import { WRESTLERS } from '../src/engine/wrestlers';
import type { Wrestler } from '../src/engine/types';

const N = Number(process.argv[2] ?? 2000);

function play(a: Wrestler, b: Wrestler, seed: number, first: 0 | 1) {
  let s = newGame(a, b, seed, first);
  let steps = 0;
  while (s.phase !== 'over') {
    s = apply({ ...s, log: [] }, chooseAction(s));
    if (++steps > 20000) throw new Error('Match did not finish');
  }
  return { winner: s.winner!, turns: s.turn, first };
}

function median(xs: number[]) {
  const v = [...xs].sort((x, y) => x - y);
  return v[Math.floor(v.length / 2)];
}

for (let i = 0; i < WRESTLERS.length; i++) {
  for (let j = i; j < WRESTLERS.length; j++) {
    const a = WRESTLERS[i];
    const b = WRESTLERS[j];
    let aWins = 0;
    let firstWins = 0;
    const turns: number[] = [];
    for (let n = 0; n < N; n++) {
      const r = play(a, b, n * 7919 + 13, (n % 2) as 0 | 1);
      if (r.winner === 0) aWins++;
      if (r.winner === r.first) firstWins++;
      turns.push(r.turns / 2);
    }
    const v = [...turns].sort((x, y) => x - y);
    console.log(
      `${a.name} vs ${b.name}: ${a.name} wins ${((aWins / N) * 100).toFixed(1)}% | first player wins ${((firstWins / N) * 100).toFixed(1)}% | turns per player: median ${median(turns)}, 10th-90th pct ${v[Math.floor(N * 0.1)]}-${v[Math.floor(N * 0.9)]}`,
    );
  }
}
