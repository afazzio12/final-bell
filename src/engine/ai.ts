import { isBlockCard } from './cards';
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
  guardsShowing,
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

/**
 * Normal AI: a rule-of-thumb player. Returns one action at a time so the UI
 * can show each step.
 */
export function chooseAction(s: GameState): Action {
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
  // the defender's Guards are face up, so damage can be worked out before attacking
  const oppGuards = Math.max(0, guardsShowing(opp) - me.weaken);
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

function chooseBlock(s: GameState): Action {
  const defIdx = 1 - s.active;
  const def = s.players[defIdx];
  // Blocking is not a roll, so every option can be checked exactly.
  const outcome = (a: Action) => {
    const r = apply({ ...s, log: [] }, a);
    return { taken: r.lastBlock?.taken ?? 0, out: r.players[defIdx].health <= 0 };
  };
  const use: number[] = [];
  const dump: number[] = [];
  let pull = 0;
  const act = (): Action => ({ type: 'block', pull, use: [...use], dump: [...dump] });

  def.hand.forEach((h, i) => {
    if (!h.ready || !isBlockCard(h.card)) return;
    const isCounter = h.card.effects.some((e) => e.kind === 'counter');
    if (isCounter || outcome(act()).taken > 0) use.push(i);
  });

  // Only give up mat dice or held moves to survive.
  while (outcome(act()).out && pull < def.ladder.length) pull++;
  if (outcome(act()).out) {
    def.hand.forEach((h, i) => {
      if (h.dice.length > 0 && !use.includes(i)) dump.push(i);
    });
  }
  if (outcome(act()).out) {
    // nothing saves us: keep the mat and moves as they are
    pull = 0;
    dump.length = 0;
  }
  return act();
}
