// Works out which comic-style callouts an action deserves, by comparing the match before and after it.
import { POWER_ID } from '../engine/game';
import type { Action, Effect, GameState } from '../engine/types';
import { faceLabel } from './Dice';

export type CalloutColor = 'attack' | 'block' | 'reroll' | 'recover' | 'signature' | 'move' | 'ko' | 'super' | 'loss';

export interface Callout {
  shape: 'burst' | 'slab';
  color: CalloutColor;
  /** small line above the main word */
  top?: string;
  big: string;
  sub?: string;
  /** stays on screen (the knockout) */
  stay?: boolean;
}

/** a callout per player index, for the boards it should appear over */
export type Callouts = Partial<Record<0 | 1, Callout>>;

function effectLine(effects: Effect[]): string {
  return effects
    .map((e) => {
      switch (e.kind) {
        case 'attack':
          return `Attack for ${e.n}`;
        case 'heal':
          return `+${e.n} Health`;
        case 'strip':
          return `Knocks off ${e.n}`;
        case 'boost':
          return `Next attack +${e.n}`;
        case 'weaken':
          return `Ignores ${e.n} Guards`;
        case 'reroll':
          return 'Reroll';
        case 'wild':
          return 'One die Wild';
        case 'guard':
          return `+${e.n} Guards`;
        case 'counter':
          return `Attacker −${e.n}`;
      }
    })
    .join(' · ');
}

export function calloutsFor(before: GameState, a: Action, after: GameState): Callouts {
  const out: Callouts = {};
  const me = before.active;
  const opp = (1 - me) as 0 | 1;
  const lostDice = before.players[opp].ladder.length - after.players[opp].ladder.length;

  switch (a.type) {
    case 'strike':
      out[me] = { shape: 'burst', color: 'attack', big: 'Strike!', sub: `${after.pending?.damage ?? 0} damage` };
      if (lostDice > 0) out[opp] = { shape: 'slab', color: 'loss', big: 'Knocked loose!', sub: `−${lostDice} ${lostDice === 1 ? 'die' : 'dice'} off the mat` };
      break;
    case 'dig': {
      const paid = before.players[me].health - after.players[me].health;
      out[me] = { shape: 'burst', color: 'reroll', big: 'Dig Deep!', sub: paid > 0 ? `−${paid} Health · reroll` : 'Free reroll' };
      break;
    }
    case 'heal': {
      const gained = after.players[me].health - before.players[me].health;
      out[me] = { shape: 'slab', color: 'recover', big: 'Second wind!', sub: `+${gained} Health` };
      break;
    }
    case 'place': {
      const was = before.players[me].dice[POWER_ID];
      const now = after.players[me].dice[POWER_ID];
      if (was.loc === 'aside' && now.loc === 'pool') out[me] = { shape: 'burst', color: 'super', big: 'Super die!', sub: `Rolled ${faceLabel(now.face)}` };
      break;
    }
    case 'use': {
      const card = before.players[me].hand[a.hand]?.card;
      if (!card) break;
      const sig = !!card.owner;
      out[me] = { shape: 'slab', color: sig ? 'signature' : 'move', top: sig ? '★ Signature move ★' : undefined, big: `${card.name}!`, sub: effectLine(card.effects) };
      if (lostDice > 0) out[opp] = { shape: 'slab', color: 'loss', big: 'Knocked loose!', sub: `−${lostDice} ${lostDice === 1 ? 'die' : 'dice'} off the mat` };
      break;
    }
    case 'block': {
      const b = after.lastBlock;
      if (!b) break;
      const countered = before.players[me].health - after.players[me].health;
      const rolled = `Rolled ${b.guards} ${b.guards === 1 ? 'Guard' : 'Guards'}`;
      if (b.taken === 0 && b.damage > 0) out[opp] = { shape: 'slab', color: 'block', big: 'Shut down!', sub: `${rolled} · all ${b.damage} blocked` };
      else if (b.blocked > 0) out[opp] = { shape: 'slab', color: 'block', big: 'Blocked!', sub: `${rolled} · took ${b.taken}` };
      else out[opp] = { shape: 'burst', color: 'attack', big: 'Ouch!', sub: `${b.dice > 0 ? 'No Guards' : 'No dice to roll'} · took ${b.taken}` };
      if (countered > 0) out[me] = { shape: 'burst', color: 'loss', big: 'Countered!', sub: `−${countered} Health` };
      break;
    }
    default:
      break;
  }

  if (after.phase === 'over' && after.winner !== null) {
    const loser = (1 - after.winner) as 0 | 1;
    out[loser] = { shape: 'burst', color: 'ko', big: 'K.O.!', stay: true };
  }
  return out;
}
