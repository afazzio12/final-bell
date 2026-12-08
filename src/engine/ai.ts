import { isBlockCard, needsDie } from './cards';
import {
  apply,
  canBuy,
  canDig,
  canHeal,
  canPlace,
  canStrike,
  canUse,
  costFor,
  digCost,
  blockDice,
  expectedGuards,
  guardOdds,
  HAND_LIMIT,
  nextClimb,
  poolDice,
  spendable,
} from './game';
import type { Action, Effect, GameState, Player } from './types';

type Kind = Effect['kind'];

/** index of a ready, playable held move with this effect, or -1 */
function ready(s: GameState, kind: Kind): number {
  const me = s.players[s.active];
  return me.hand.findIndex((h, i) => canUse(s, i) && h.card.effects.some((e) => e.kind === kind));
}

function effectN(p: Player, hand: number, kind: Kind): number {
  const e = p.hand[hand].card.effects.find((x) => x.kind === kind);
  return e && 'n' in e ? e.n : 0;
}

export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: Level[] = ['easy', 'normal', 'hard'];

/** The computer's next action. One action at a time so the UI can show each step. */
export function chooseAction(s: GameState, level: Level = 'normal'): Action {
  if (level === 'easy') return easyAction(s);
  if (level === 'hard') return hardAction(s);
  return normalAction(s);
}

/** Normal: a sensible rule-of-thumb player. */
function normalAction(s: GameState): Action {
  if (s.phase === 'defend') return chooseBlock(s);
  if (s.phase === 'roll') return { type: 'roll' };

  const me = s.players[s.active];
  const opp = s.players[1 - s.active];
  const w = me.wrestler;
  const top = w.levels.length - 1;

  // best level we could strike from right now
  let best = -1;
  for (let i = 0; i < me.ladder.length; i++) if (canStrike(s, i)) best = i;
  const bestDmg = best >= 0 ? w.levels[best].damage + me.boost : 0;
  // the defender rolls to block, so count on the Guards an average roll would give
  const oppDice = blockDice(opp);
  const oppGuards = Math.max(0, expectedGuards(oppDice.normal, oppDice.power) - me.weaken);
  const net = (dmg: number) => dmg - oppGuards;

  // play boosts before any attack
  const preAttack = (): Action | null => {
    const b = ready(s, 'boost');
    if (b >= 0) return { type: 'use', hand: b };
    const f = ready(s, 'weaken');
    if (f >= 0) return { type: 'use', hand: f };
    return null;
  };

  // 1. A likely kill, or the top level, is always taken.
  if (best >= 0 && (best === top || net(bestDmg) >= opp.health)) {
    return preAttack() ?? { type: 'strike', level: best };
  }

  // Too many dice tied up on moves: let the one holding the most go.
  const locked = me.dice.filter((d) => d.loc === 'card').length;
  // (Also when almost nothing is left to roll: a full mat plus locked moves would stall the turn.)
  if (locked > 2 || (locked > 0 && poolDice(me).length <= 1)) {
    let worst = -1;
    me.hand.forEach((h, i) => {
      if (h.dice.length > 0 && (worst < 0 || h.dice.length > me.hand[worst].dice.length)) worst = i;
    });
    if (worst >= 0) return { type: 'discard', hand: worst };
  }

  // 2. Free value from held moves.
  const healCard = ready(s, 'heal');
  if (healCard >= 0 && me.health + effectN(me, healCard, 'heal') <= w.maxHealth) return { type: 'use', hand: healCard };
  const stripCard = ready(s, 'strip');
  if (stripCard >= 0 && opp.ladder.length >= 3) return { type: 'use', hand: stripCard };

  // 3. Climb.
  const sym = nextClimb(me);
  if (sym) {
    {
      const options = spendable(me).filter((d) => canPlace(s, d.id));
      const pick = options.find((d) => !d.power && d.face === sym) ?? options.find((d) => !d.power) ?? options[0];
      if (pick) return { type: 'place', die: pick.id };
      const wild = ready(s, 'wild');
      const spare = spendable(me).find((d) => !d.power);
      if (wild >= 0 && spare) return { type: 'use', hand: wild, die: spare.id };
    }
  }

  // 4. Attack moves in hand.
  const atk = ready(s, 'attack');
  if (atk >= 0 && (net(effectN(me, atk, 'attack') + me.boost) >= 1 || ready(s, 'boost') >= 0 || ready(s, 'weaken') >= 0)) {
    return preAttack() ?? { type: 'use', hand: atk };
  }

  // 5. Strike from level 3 or higher once no more climbing is possible this turn. Recover instead if hurt.
  const hurt = me.health <= w.maxHealth * 0.35;
  if (hurt && canHeal(s) && bestDmg < opp.health) return { type: 'heal' };
  if (best >= 2 && (net(bestDmg) >= 1 || ready(s, 'boost') >= 0 || ready(s, 'weaken') >= 0)) return preAttack() ?? { type: 'strike', level: best };

  // 6. Set up a move with leftover dice, keeping a few back to block with.
  if (me.hand.length < HAND_LIMIT) {
    for (let slot = 0; slot < s.market.length; slot++) {
      const c = s.market[slot];
      if (!c || !canBuy(s, slot)) continue;
      if (c.healthCost > 0) {
        const lethal = c.effects.some((e) => e.kind === 'attack' && e.n >= opp.health);
        if (lethal) return { type: 'buy', slot };
        continue;
      }
      // dice stay locked on a move until it is used, so never tie up more than 2
      const cost = costFor(me, c).length;
      if (locked + cost <= 2 && poolDice(me).length - cost >= 3) return { type: 'buy', slot };
    }
  }

  // 7. Reroll on a dead roll while healthy.
  const canBuild = sym !== null;
  const unused = spendable(me).length;
  const waitingOnStrike = me.ladder.length >= 3 && best < 2;
  if (canBuild || waitingOnStrike) {
    const reroll = ready(s, 'reroll');
    if (reroll >= 0 && unused >= 2) return { type: 'use', hand: reroll };
    if (canDig(s)) {
      const cost = digCost(s);
      const healthy = me.health - cost >= w.maxHealth * 0.5;
      if (cost === 0 && unused >= 3) return { type: 'dig' };
      if (s.digs === 0 && healthy && (unused >= 5 || (waitingOnStrike && unused >= 2))) return { type: 'dig' };
    }
  }

  return { type: 'end' };
}

/** how a block is likely to go for the defender: chance of surviving it and damage taken on average */
function blockOutlook(s: GameState, pull: number, use: number[], dump: number[]) {
  const def = s.players[1 - s.active];
  const { damage, weaken, min } = s.pending!;
  let bonus = 0;
  for (const i of use) for (const e of def.hand[i].card.effects) if (e.kind === 'guard') bonus += e.n;
  const dice = blockDice(def, pull, dump);
  let survive = 0;
  let taken = 0;
  guardOdds(dice.normal, dice.power).forEach((p, g) => {
    const t = Math.min(damage, Math.max(min, damage - Math.max(0, g - weaken) - bonus));
    taken += p * t;
    if (t < def.health) survive += p;
  });
  return { survive, taken };
}

function chooseBlock(s: GameState): Action {
  const def = s.players[1 - s.active];
  // The block is a roll, so the choices are weighed on their odds, never on the roll to come.
  const use: number[] = [];
  const dump: number[] = [];
  let pull = 0;
  const look = () => blockOutlook(s, pull, use, dump);

  def.hand.forEach((h, i) => {
    if (!h.ready || !isBlockCard(h.card)) return;
    const isCounter = h.card.effects.some((e) => e.kind === 'counter');
    if (isCounter || look().taken >= 1) use.push(i);
  });

  // Only give up mat dice or held moves when the hit is likely to finish us, and the extra dice really help.
  const SAFE = 0.8;
  if (look().survive < SAFE) {
    let best = 0;
    let bestOdds = look().survive;
    for (let k = 1; k <= def.ladder.length; k++) {
      const odds = blockOutlook(s, k, use, dump).survive;
      if (odds > bestOdds + 0.04) {
        best = k;
        bestOdds = odds;
      }
      if (odds >= SAFE) break;
    }
    pull = best;
  }
  if (look().survive < SAFE) {
    def.hand.forEach((h, i) => {
      if (h.dice.length === 0 || use.includes(i)) return;
      const before = look().survive;
      dump.push(i);
      if (look().survive < before + 0.04) dump.pop();
    });
  }
  return { type: 'block', pull, use: [...use], dump: [...dump] };
}

/** for planning ahead: the defender's choice, resolved with an average roll rather than the real one */
function plannedBlock(s: GameState): Action {
  const a = chooseBlock(s);
  if (a.type !== 'block') return a;
  const dice = blockDice(s.players[1 - s.active], a.pull, a.dump);
  return { ...a, assume: Math.round(expectedGuards(dice.normal, dice.power)) };
}

// ---------- Easy ----------

/**
 * Easy: impatient and careless. Climbs when it can, but hits from level 2 as soon as
 * it can go no higher, ignores the dice you have kept back to block, never pays Health to
 * reroll, and never gives up mat dice to block.
 */
function easyAction(s: GameState): Action {
  if (s.phase === 'defend') {
    const def = s.players[1 - s.active];
    const use: number[] = [];
    def.hand.forEach((h, i) => {
      if (h.ready && isBlockCard(h.card)) use.push(i);
    });
    return { type: 'block', pull: 0, use };
  }
  if (s.phase === 'roll') return { type: 'roll' };

  const me = s.players[s.active];
  const w = me.wrestler;
  const locked = me.dice.filter((d) => d.loc === 'card').length;

  const options = spendable(me).filter((d) => canPlace(s, d.id));
  const pick = options.find((d) => !d.power) ?? options[0];
  if (pick) return { type: 'place', die: pick.id };

  const healCard = ready(s, 'heal');
  if (healCard >= 0 && me.health < w.maxHealth) return { type: 'use', hand: healCard };
  if (me.health <= w.maxHealth * 0.3 && canHeal(s)) return { type: 'heal' };

  const atk = ready(s, 'attack');
  if (atk >= 0) return { type: 'use', hand: atk };

  let best = -1;
  for (let i = 0; i < me.ladder.length; i++) if (canStrike(s, i)) best = i;
  if (best >= 1) return { type: 'strike', level: best };

  // a stuck turn: let go of a move that is tying up dice
  if (locked > 0 && poolDice(me).length <= 2) {
    const i = me.hand.findIndex((h) => h.dice.length > 0);
    if (i >= 0) return { type: 'discard', hand: i };
  }
  if (canDig(s) && digCost(s) === 0 && spendable(me).length >= 3) return { type: 'dig' };

  if (me.hand.length === 0 && locked === 0) {
    for (let slot = 0; slot < s.market.length; slot++) {
      const c = s.market[slot];
      if (!c || c.healthCost > 0 || !canBuy(s, slot)) continue;
      if (poolDice(me).length - costFor(me, c).length >= 4) return { type: 'buy', slot };
    }
  }
  return { type: 'end' };
}

// ---------- Hard ----------

/** Weights for judging a position at the end of a turn. Tuned with the simulator. */
export const W = {
  mat: 1,
  oppMat: 1,
  guard: 0.45,
  card: 0.5,
  cardN: 0.2,
  locked: 0.35,
  digMargin: 0.2,
  samples: 6,
  nodes: 500,
};

function matValue(p: Player): number {
  const n = p.ladder.length;
  if (n === 0) return 0;
  return 0.25 * n + 0.5 * p.wrestler.levels[n - 1].damage;
}

/** how good the position is for player `who`, judged as their turn ends */
function evaluate(s: GameState, who: number): number {
  if (s.phase === 'over') return s.winner === who ? 1000 : -1000;
  const me = s.players[who];
  const opp = s.players[1 - who];
  let v = me.health - opp.health;
  v += W.mat * matValue(me) - W.oppMat * matValue(opp);
  // dice kept back to block with only matter up to what the opponent could hit for next turn
  const reach = opp.wrestler.levels[Math.min(opp.wrestler.levels.length - 1, opp.ladder.length + 1)].damage;
  const mine = blockDice(me);
  v += W.guard * Math.min(expectedGuards(mine.normal, mine.power), reach);
  for (const h of me.hand) {
    v += W.card + W.cardN * h.card.effects.reduce((n, e) => n + ('n' in e ? e.n : 0), 0) - W.locked * h.dice.length;
  }
  v -= 0.5 * W.card * opp.hand.length;
  return v;
}

function signature(s: GameState): string {
  const pl = (p: Player) =>
    `${p.health}/${p.boost}/${p.weaken}/${p.freeDigs}/${p.dice.map((d) => `${d.loc[0]}${d.used ? 1 : 0}${d.face}`).join(',')}/${p.ladder.join('')}/${p.hand.map((h) => h.card.uid + (h.ready ? 'r' : '')).join(',')}`;
  return `${s.seed}|${s.turn}|${s.active}${s.phase}|${s.digs}|${pl(s.players[0])}|${pl(s.players[1])}|${s.market.map((c) => c?.uid ?? '-').join(',')}`;
}

/** every sensible action with a known result (no rerolls) */
function candidates(s: GameState): Action[] {
  const me = s.players[s.active];
  const out: Action[] = [];
  const seen = new Set<string>();
  for (const d of spendable(me)) {
    if (!canPlace(s, d.id)) continue;
    const k = `${d.power}${d.face}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ type: 'place', die: d.id });
  }
  for (let i = me.ladder.length - 1; i >= 0; i--) if (canStrike(s, i)) out.push({ type: 'strike', level: i });
  if (canHeal(s)) out.push({ type: 'heal' });
  me.hand.forEach((h, i) => {
    if (h.dice.length > 0) out.push({ type: 'discard', hand: i });
    if (!canUse(s, i) || h.card.effects.some((e) => e.kind === 'reroll')) return;
    if (!needsDie(h.card)) return void out.push({ type: 'use', hand: i });
    const faces = new Set<string>();
    for (const d of spendable(me)) {
      if (d.power || faces.has(d.face)) continue;
      faces.add(d.face);
      out.push({ type: 'use', hand: i, die: d.id });
    }
  });
  for (let slot = 0; slot < s.market.length; slot++) if (canBuy(s, slot)) out.push({ type: 'buy', slot });
  return out;
}

interface Found {
  value: number;
  /** the best line from here: position signature and the action to take in it */
  line: [string, Action][];
}

/** Best the active player can do this turn without rerolling, by trying every line of play. */
function search(root: GameState): Found {
  const who = root.active;
  const memo = new Map<string, Found>();
  let budget = W.nodes;
  const endNow = (s: GameState, sig: string): Found => ({
    value: evaluate(apply(s, { type: 'end' }), who),
    line: [[sig, { type: 'end' }]],
  });
  const go = (s: GameState): Found => {
    if (s.phase === 'over') return { value: evaluate(s, who), line: [] };
    if (s.phase === 'defend') return go(apply(s, plannedBlock(s)));
    const sig = signature(s);
    const hit = memo.get(sig);
    if (hit) return hit;
    let best = endNow(s, sig);
    if (budget > 0) {
      for (const a of candidates(s)) {
        if (budget-- <= 0) break;
        let from = s;
        // Unlocking the Super die rolls it. Guess the result rather than peeking at the real one.
        if (a.type === 'place') {
          const me = s.players[s.active];
          if (me.ladder.length + 1 === me.wrestler.powerRung && me.dice[me.dice.length - 1].loc === 'aside') {
            from = { ...s, seed: (s.seed ^ 0x5bd1e995) | 0 };
          }
        }
        const r = go(apply(from, a));
        if (r.value > best.value) best = { value: r.value, line: [[sig, a], ...r.line] };
      }
    }
    memo.set(sig, best);
    return best;
  };
  return go({ ...root, log: [] });
}

/** the plan for the turn in progress, so each step does not start the search again */
let plan = new Map<string, Action>();
let planValue = 0;

/**
 * Hard: looks at every line of play for the turn and picks the best, keeps dice
 * back to block with when you are threatening, and weighs up rerolls by trying sample rolls.
 */
function hardAction(s: GameState): Action {
  if (s.phase === 'defend') return chooseBlock(s);
  if (s.phase === 'roll') return { type: 'roll' };

  const sig = signature(s);
  let next = plan.get(sig);
  let fresh = false;
  if (!next) {
    const found = search(s);
    plan = new Map(found.line);
    planValue = found.value;
    next = found.line[0][1];
    fresh = true;
  }
  // Rerolls are a gamble: take one when the average result beats the sure thing.
  if (fresh || next.type === 'end') {
    const me = s.players[s.active];
    const gambles: Action[] = [];
    if (canDig(s) && spendable(me).length >= 2) gambles.push({ type: 'dig' });
    const reroll = ready(s, 'reroll');
    if (reroll >= 0 && spendable(me).length >= 2) gambles.push({ type: 'use', hand: reroll });
    let bestGamble: Action | null = null;
    let bestValue = planValue + W.digMargin;
    for (const g of gambles) {
      let total = 0;
      for (let k = 0; k < W.samples; k++) {
        const rolled = apply({ ...s, log: [], seed: (s.seed ^ Math.imul(0x9e3779b9, k + 1)) | 0 }, g);
        total += search(rolled).value;
      }
      const avg = total / W.samples;
      if (avg > bestValue) {
        bestValue = avg;
        bestGamble = g;
      }
    }
    if (bestGamble) {
      plan = new Map();
      return bestGamble;
    }
  }
  return next;
}
