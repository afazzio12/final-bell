export type Sym = 'guard' | 'strike' | 'grapple' | 'aerial' | 'heat';
export type Face = Sym | 'guard2' | 'strike2' | 'grapple2' | 'aerial2' | 'wild';

export interface Die {
  id: number;
  /** the Super die */
  power: boolean;
  face: Face;
  /** pool = free dice, ladder = climb column of the mat, aside = locked Super die, card = locked on a move */
  loc: 'pool' | 'ladder' | 'aside' | 'card';
  /** spent this turn: cannot be spent again or used to block until its owner next rolls */
  used: boolean;
}

/** One level of the mat: the symbol needed to climb to it, and the symbol that strikes from it. */
export interface Level {
  climb: Sym;
  strike: Sym;
  damage: number;
}

export type Effect =
  | { kind: 'attack'; n: number }
  | { kind: 'heal'; n: number }
  /** remove n dice from the top of the opponent's climb column */
  | { kind: 'strip'; n: number }
  /** block only: add n Guards */
  | { kind: 'guard'; n: number }
  /** block only: attacker loses n Health after the block */
  | { kind: 'counter'; n: number }
  /** your next attack this turn ignores n of the defender's Guards */
  | { kind: 'weaken'; n: number }
  /** your next attack this turn deals +n */
  | { kind: 'boost'; n: number }
  | { kind: 'reroll' }
  /** turn one unspent die Wild */
  | { kind: 'wild' };

export interface CardDef {
  uid: string;
  name: string;
  /** dice cost; empty when the card costs Health */
  cost: Sym[];
  healthCost: number;
  effects: Effect[];
  text: string;
  /** wrestler id for signature moves */
  owner?: string;
}

export interface Held {
  card: CardDef;
  /** dice locked on the card until the move is used or discarded */
  dice: number[];
  ready: boolean;
}

/**
 * A wrestler's passive ability.
 * chip: mat strikes always deal at least 1.  strip: mat strikes knock the top die off the opponent's mat.
 * pierce: mat strikes ignore 1 Guard.  counter: blocking an attack completely costs the attacker 1 Health.
 * freeDig: starts with a free Dig Deep.  earlySuper: Super die unlocks a level early (set by powerRung).
 */
export interface Trait {
  kind: 'chip' | 'strip' | 'pierce' | 'counter' | 'freeDig' | 'earlySuper';
  name: string;
  text: string;
}

export interface Wrestler {
  id: string;
  name: string;
  style: string;
  blurb: string;
  maxHealth: number;
  /** bottom to top */
  levels: Level[];
  heal: { level: number; sym: Sym; amount: number };
  /** climb dice needed to unlock the Super die */
  powerRung: number;
  color: string;
  accent: string;
  signatures: Omit<CardDef, 'uid' | 'owner'>[];
  trait?: Trait;
}

export interface Player {
  wrestler: Wrestler;
  health: number;
  dice: Die[];
  /** die ids in the climb column, bottom to top */
  ladder: number[];
  hand: Held[];
  freeDigs: number;
  /** false until this player's dice have been rolled for the first time */
  rolled: boolean;
  /** bonuses for the next attack this turn */
  boost: number;
  weaken: number;
}

export type Phase = 'roll' | 'spend' | 'defend' | 'over';

export interface LogEntry {
  who: 0 | 1 | null;
  text: string;
  kind: 'info' | 'hit' | 'block' | 'heal' | 'turn' | 'end' | 'card';
}

export interface BlockResult {
  defender: 0 | 1;
  damage: number;
  blocked: number;
  taken: number;
  /** dice the defender rolled, and the Guards that came up on them */
  dice: number;
  guards: number;
}

export interface GameState {
  players: [Player, Player];
  active: 0 | 1;
  phase: Phase;
  /** paid Dig Deeps taken this turn */
  digs: number;
  /** min = damage that cannot be blocked */
  pending: { damage: number; weaken: number; min: number } | null;
  lastBlock: BlockResult | null;
  winner: 0 | 1 | null;
  /** counts every player turn, starting at 1 */
  turn: number;
  seed: number;
  deck: CardDef[];
  market: (CardDef | null)[];
  discard: CardDef[];
  log: LogEntry[];
}

export type Action =
  | { type: 'roll' }
  | { type: 'dig' }
  | { type: 'place'; die: number }
  /** level is a 0-based index into wrestler.levels */
  | { type: 'strike'; level: number }
  | { type: 'heal' }
  | { type: 'buy'; slot: number }
  | { type: 'scout' }
  | { type: 'use'; hand: number; die?: number }
  | { type: 'discard'; hand: number }
  /**
   * pull = dice to take off the top of the defender's climb column,
   * dump = held moves to discard so their locked dice join the roll,
   * use = ready block moves to play,
   * assume = for planning ahead only: count this many Guards instead of rolling
   */
  | { type: 'block'; pull: number; dump?: number[]; use?: number[]; assume?: number }
  | { type: 'end' };
