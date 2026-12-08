import { buildDeck, isBlockCard, needsDie } from './cards';
import type { Action, CardDef, Die, Face, GameState, LogEntry, Player, Sym, Wrestler } from './types';

export const ACTION_FACES: Face[] = ['guard', 'guard', 'strike', 'grapple', 'aerial', 'heat'];
export const POWER_FACES: Face[] = ['strike2', 'grapple2', 'aerial2', 'guard2', 'wild', 'wild'];
export const ACTION_DICE = 6;
export const POWER_ID = 6;
export const HAND_LIMIT = 3;
export const MARKET_SIZE = 3;

/** mulberry32: small seeded generator so matches are reproducible */
function rand(s: GameState): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function rollDie(s: GameState, d: Die) {
  const faces = d.power ? POWER_FACES : ACTION_FACES;
  d.face = faces[Math.floor(rand(s) * faces.length)];
}

function shuffle<T>(s: GameState, xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

export function matches(face: Face, sym: Sym): boolean {
  return face === sym || face === `${sym}2` || face === 'wild';
}

export function guardValue(face: Face): number {
  if (face === 'guard2') return 2;
  if (face === 'guard' || face === 'wild') return 1;
  return 0;
}

function newPlayer(w: Wrestler): Player {
  const dice: Die[] = [];
  for (let i = 0; i < ACTION_DICE; i++) {
    dice.push({ id: i, power: false, face: 'guard', loc: 'pool', used: false });
  }
  dice.push({ id: POWER_ID, power: true, face: 'wild', loc: 'aside', used: false });
  return { wrestler: w, health: w.maxHealth, dice, ladder: [], hand: [], freeDigs: w.trait?.kind === 'freeDig' ? 1 : 0, rolled: false, boost: 0, weaken: 0 };
}

export function newGame(a: Wrestler, b: Wrestler, seed: number, first: 0 | 1 = 0): GameState {
  const second = (1 - first) as 0 | 1;
  const players: [Player, Player] = [newPlayer(a), newPlayer(b)];
  players[second].freeDigs += 1;
  const s: GameState = {
    players,
    active: first,
    phase: 'roll',
    digs: 0,
    pending: null,
    lastBlock: null,
    winner: null,
    turn: 1,
    seed: seed | 0,
    deck: [],
    market: [],
    discard: [],
    log: [{ who: first, text: `${players[first].wrestler.name} wins the toss and goes first.`, kind: 'turn' }],
  };
  // The player going second rolls an opening hand so they have dice to block with on turn one.
  for (const d of players[second].dice) if (d.loc === 'pool') rollDie(s, d);
  players[second].rolled = true;
  s.deck = shuffle(s, buildDeck(a, b));
  for (let i = 0; i < MARKET_SIZE; i++) s.market.push(draw(s));
  return s;
}

function draw(s: GameState): CardDef | null {
  if (s.deck.length === 0 && s.discard.length > 0) {
    s.deck = shuffle(s, s.discard);
    s.discard = [];
  }
  return s.deck.pop() ?? null;
}

// ---------- queries (used by the UI and the AI) ----------

export function spendable(p: Player): Die[] {
  return p.dice.filter((d) => d.loc === 'pool' && !d.used);
}

/** Guards showing on this player's unspent free dice */
export function guardsShowing(p: Player): number {
  return spendable(p).reduce((n, d) => n + guardValue(d.face), 0);
}

/** the dice a defender would roll to block: unspent free dice, plus any pulled off the mat or freed from thrown-away moves */
export function blockDice(p: Player, pull = 0, dump: number[] = []): { normal: number; power: number } {
  const ids = new Set(spendable(p).map((d) => d.id));
  for (const id of p.ladder.slice(Math.max(0, p.ladder.length - pull))) ids.add(id);
  for (const i of dump) for (const id of p.hand[i]?.dice ?? []) ids.add(id);
  let power = 0;
  for (const id of ids) if (p.dice[id].power) power++;
  return { normal: ids.size - power, power };
}

/** chance of rolling exactly 0, 1, 2... Guards on that many ordinary dice and Super dice */
export function guardOdds(normal: number, power = 0): number[] {
  let dist = [1];
  const add = (die: number[]) => {
    const next = new Array(dist.length + die.length - 1).fill(0);
    dist.forEach((p, i) => die.forEach((q, j) => (next[i + j] += p * q)));
    dist = next;
  };
  const one = [0, 0, 0];
  for (const f of ACTION_FACES) one[guardValue(f)] += 1 / ACTION_FACES.length;
  const big = [0, 0, 0];
  for (const f of POWER_FACES) big[guardValue(f)] += 1 / POWER_FACES.length;
  for (let i = 0; i < normal; i++) add(one);
  for (let i = 0; i < power; i++) add(big);
  return dist;
}

/** Guards a block roll gives on average */
export function expectedGuards(normal: number, power = 0): number {
  return guardOdds(normal, power).reduce((n, p, g) => n + p * g, 0);
}

export function poolDice(p: Player): Die[] {
  return p.dice.filter((d) => d.loc === 'pool');
}

export function nextClimb(p: Player): Sym | null {
  return p.wrestler.levels[p.ladder.length]?.climb ?? null;
}

export function canPlace(s: GameState, dieId: number): boolean {
  if (s.phase !== 'spend') return false;
  const p = s.players[s.active];
  const d = p.dice[dieId];
  const sym = nextClimb(p);
  return !!d && !!sym && d.loc === 'pool' && !d.used && matches(d.face, sym);
}

/** an unspent die showing the symbol, preferring an ordinary die over the Super die */
export function dieFor(p: Player, sym: Sym): Die | null {
  const options = spendable(p).filter((d) => matches(d.face, sym));
  return options.find((d) => !d.power && d.face === sym) ?? options.find((d) => !d.power) ?? options[0] ?? null;
}

/** level is a 0-based index. You can strike from any level you have reached. */
export function canStrike(s: GameState, level: number): boolean {
  if (s.phase !== 'spend') return false;
  const p = s.players[s.active];
  const lv = p.wrestler.levels[level];
  return !!lv && level < p.ladder.length && dieFor(p, lv.strike) !== null;
}

export function canHeal(s: GameState): boolean {
  if (s.phase !== 'spend') return false;
  const p = s.players[s.active];
  const h = p.wrestler.heal;
  return p.ladder.length >= h.level && p.health < p.wrestler.maxHealth && dieFor(p, h.sym) !== null;
}

export function digCost(s: GameState): number {
  return s.players[s.active].freeDigs > 0 ? 0 : s.digs + 1;
}

export function canDig(s: GameState): boolean {
  if (s.phase !== 'spend') return false;
  const p = s.players[s.active];
  return spendable(p).length > 0 && p.health > digCost(s);
}

/** what this player pays in dice: owners pay only the first symbol of their signature */
export function costFor(p: Player, c: CardDef): Sym[] {
  return c.owner === p.wrestler.id ? c.cost.slice(0, 1) : c.cost;
}

/** ids of unspent dice that would pay a dice cost, or null if it cannot be paid */
export function payment(p: Player, cost: Sym[]): number[] | null {
  const avail = spendable(p);
  const used = new Set<number>();
  let need = [...cost];
  need = need.filter((sym) => {
    const d = avail.find((x) => !used.has(x.id) && !x.power && x.face === sym);
    if (d) used.add(d.id);
    return !d;
  });
  const pw = avail.find((d) => d.power);
  if (pw && need.length > 0) {
    if (pw.face === 'wild') {
      need.shift();
      used.add(pw.id);
    } else {
      const sym = pw.face.slice(0, -1);
      let cap = 2;
      const before = need.length;
      need = need.filter((x) => {
        if (x === sym && cap > 0) {
          cap--;
          return false;
        }
        return true;
      });
      if (need.length < before) used.add(pw.id);
    }
  }
  return need.length > 0 ? null : [...used];
}

export function canBuy(s: GameState, slot: number): boolean {
  if (s.phase !== 'spend') return false;
  const p = s.players[s.active];
  const c = s.market[slot];
  if (!c || p.hand.length >= HAND_LIMIT) return false;
  if (c.healthCost > 0) return p.health > c.healthCost;
  return payment(p, costFor(p, c)) !== null;
}

export function canScout(s: GameState): boolean {
  return s.phase === 'spend' && s.players[s.active].health > 1 && s.market.some((c) => c);
}

/** can the active player play this held move right now (on their own turn)? */
export function canUse(s: GameState, hand: number): boolean {
  if (s.phase !== 'spend') return false;
  const p = s.players[s.active];
  const h = p.hand[hand];
  if (!h || !h.ready || isBlockCard(h.card)) return false;
  if (needsDie(h.card) && spendable(p).length === 0) return false;
  return true;
}

// ---------- reducer ----------

function log(s: GameState, who: 0 | 1 | null, text: string, kind: LogEntry['kind'] = 'info') {
  s.log.push({ who, text, kind });
}

function faceName(f: Face): string {
  if (f === 'wild') return 'Wild';
  if (f.endsWith('2')) return `Double ${cap(f.slice(0, -1))}`;
  return cap(f);
}
function cap(x: string) {
  return x[0].toUpperCase() + x.slice(1);
}

/** fromMat: a strike from the mat, which is what wrestler traits apply to */
function startAttack(s: GameState, base: number, fromMat = false): number {
  const me = s.players[s.active];
  const trait = fromMat ? me.wrestler.trait?.kind : undefined;
  const damage = base + me.boost;
  s.pending = { damage, weaken: me.weaken + (trait === 'pierce' ? 1 : 0), min: trait === 'chip' ? 1 : 0 };
  me.boost = 0;
  me.weaken = 0;
  s.phase = 'defend';
  return damage;
}

/** clear the climb column after a strike or recovery from the mat */
function clearMat(p: Player) {
  for (const id of p.ladder) {
    p.dice[id].loc = 'pool';
    p.dice[id].used = true;
  }
  p.ladder = [];
  const power = p.dice[POWER_ID];
  if (power.loc === 'pool') {
    power.loc = 'aside';
    power.used = false;
  }
}

function strip(p: Player, n: number): number {
  let removed = 0;
  while (removed < n && p.ladder.length > 0) {
    const id = p.ladder.pop()!;
    p.dice[id].loc = 'pool';
    // knocked loose: out of play (it does not block) until its owner next rolls
    p.dice[id].used = true;
    removed++;
  }
  const power = p.dice[POWER_ID];
  if (p.ladder.length < p.wrestler.powerRung && power.loc === 'pool') power.loc = 'aside';
  return removed;
}

export function apply(prev: GameState, a: Action): GameState {
  const s: GameState = structuredClone(prev);
  const me = s.players[s.active];
  const oppIdx = (1 - s.active) as 0 | 1;
  const opp = s.players[oppIdx];
  const name = me.wrestler.name;

  switch (a.type) {
    case 'roll': {
      if (s.phase !== 'roll') throw new Error('Not time to roll');
      // Moves set up last turn are now ready. Their dice stay locked on them until the move is used.
      for (const h of me.hand) h.ready = true;
      const power = me.dice[POWER_ID];
      if (power.loc === 'pool' && me.ladder.length < me.wrestler.powerRung) power.loc = 'aside';
      for (const d of me.dice) {
        if (d.loc === 'pool') {
          d.used = false;
          rollDie(s, d);
        }
      }
      me.rolled = true;
      s.lastBlock = null;
      s.phase = 'spend';
      return s;
    }

    case 'dig': {
      if (!canDig(s)) throw new Error('Cannot Dig Deep');
      const cost = digCost(s);
      if (cost === 0) me.freeDigs -= 1;
      else {
        s.digs += 1;
        me.health -= cost;
      }
      for (const d of spendable(me)) rollDie(s, d);
      log(s, s.active, cost === 0 ? `${name} digs deep (free).` : `${name} digs deep for ${cost} Health.`);
      return s;
    }

    case 'place': {
      if (!canPlace(s, a.die)) throw new Error('Cannot place that die');
      const d = me.dice[a.die];
      d.loc = 'ladder';
      me.ladder.push(d.id);
      const power = me.dice[POWER_ID];
      if (me.ladder.length >= me.wrestler.powerRung && power.loc === 'aside') {
        power.loc = 'pool';
        power.used = false;
        rollDie(s, power);
        log(s, s.active, `${name} unlocks the Super die: ${faceName(power.face)}.`);
      }
      return s;
    }

    case 'strike': {
      if (!canStrike(s, a.level)) throw new Error('Cannot strike from that level');
      const lv = me.wrestler.levels[a.level];
      dieFor(me, lv.strike)!.used = true;
      clearMat(me);
      const dmg = startAttack(s, lv.damage, true);
      log(s, s.active, `${name} strikes from level ${a.level + 1} for ${dmg}.`, 'hit');
      if (me.wrestler.trait?.kind === 'strip' && opp.ladder.length > 0) {
        strip(opp, 1);
        log(s, oppIdx, `${me.wrestler.trait.name}: ${opp.wrestler.name} loses the top die from the mat.`);
      }
      return s;
    }

    case 'heal': {
      if (!canHeal(s)) throw new Error('Cannot recover');
      const h = me.wrestler.heal;
      dieFor(me, h.sym)!.used = true;
      clearMat(me);
      const before = me.health;
      me.health = Math.min(me.wrestler.maxHealth, me.health + h.amount);
      log(s, s.active, `${name} clears the mat and recovers ${me.health - before} Health.`, 'heal');
      return s;
    }

    case 'buy': {
      if (!canBuy(s, a.slot)) throw new Error('Cannot take that move');
      const c = s.market[a.slot]!;
      s.market[a.slot] = null;
      if (c.healthCost > 0) {
        me.health -= c.healthCost;
        me.hand.push({ card: c, dice: [], ready: true });
        log(s, s.active, `${name} pays ${c.healthCost} Health for ${c.name}.`, 'card');
      } else {
        const ids = payment(me, costFor(me, c))!;
        for (const id of ids) me.dice[id].loc = 'card';
        me.hand.push({ card: c, dice: ids, ready: false });
        log(s, s.active, `${name} sets up ${c.name}.`, 'card');
      }
      return s;
    }

    case 'scout': {
      if (!canScout(s)) throw new Error('Cannot scout');
      me.health -= 1;
      for (const c of s.market) if (c) s.discard.push(c);
      s.market = [];
      for (let i = 0; i < MARKET_SIZE; i++) s.market.push(draw(s));
      log(s, s.active, `${name} pays 1 Health for three new moves.`, 'card');
      return s;
    }

    case 'discard': {
      if (s.phase !== 'spend') throw new Error('Cannot discard now');
      const h = me.hand[a.hand];
      if (!h) throw new Error('No such move');
      for (const id of h.dice) {
        me.dice[id].loc = 'pool';
        me.dice[id].used = true;
      }
      me.hand.splice(a.hand, 1);
      s.discard.push(h.card);
      log(s, s.active, `${name} discards ${h.card.name}.`, 'card');
      return s;
    }

    case 'use': {
      if (!canUse(s, a.hand)) throw new Error('Cannot use that move');
      const h = me.hand[a.hand];
      const c = h.card;
      if (needsDie(c)) {
        const d = a.die === undefined ? undefined : me.dice[a.die];
        if (!d || d.loc !== 'pool' || d.used) throw new Error('Pick an unspent die');
      }
      // the dice locked on the move come back, spent for this turn
      for (const id of h.dice) {
        me.dice[id].loc = 'pool';
        me.dice[id].used = true;
      }
      me.hand.splice(a.hand, 1);
      s.discard.push(c);
      log(s, s.active, `${name} uses ${c.name}.`, 'card');
      let attack: number | null = null;
      for (const e of c.effects) {
        switch (e.kind) {
          case 'attack':
            attack = e.n;
            break;
          case 'heal': {
            const before = me.health;
            me.health = Math.min(me.wrestler.maxHealth, me.health + e.n);
            log(s, s.active, `${name} recovers ${me.health - before} Health.`, 'heal');
            break;
          }
          case 'strip': {
            const n = strip(opp, e.n);
            log(s, oppIdx, `${opp.wrestler.name} loses ${n} ${n === 1 ? 'die' : 'dice'} from the mat.`);
            break;
          }
          case 'boost':
            me.boost += e.n;
            break;
          case 'weaken':
            me.weaken += e.n;
            break;
          case 'reroll':
            for (const d of spendable(me)) rollDie(s, d);
            break;
          case 'wild':
            me.dice[a.die!].face = 'wild';
            break;
          case 'guard':
          case 'counter':
            break;
        }
      }
      if (attack !== null) {
        const dmg = startAttack(s, attack);
        log(s, s.active, `${name} attacks for ${dmg}.`, 'hit');
      }
      return s;
    }

    case 'block': {
      if (s.phase !== 'defend' || !s.pending) throw new Error('Nothing to block');
      const dump = new Set((a.dump ?? []).filter((i) => opp.hand[i]));
      const use = new Set((a.use ?? []).filter((i) => opp.hand[i]?.ready && isBlockCard(opp.hand[i].card) && !dump.has(i)));
      let bonus = 0;
      let counter = 0;
      for (const i of [...new Set([...dump, ...use])].sort((x, y) => y - x)) {
        const h = opp.hand[i];
        if (use.has(i)) {
          for (const e of h.card.effects) {
            if (e.kind === 'guard') bonus += e.n;
            if (e.kind === 'counter') counter += e.n;
          }
          log(s, oppIdx, `${opp.wrestler.name} uses ${h.card.name}.`, 'card');
        } else {
          log(s, oppIdx, `${opp.wrestler.name} throws away ${h.card.name} to defend.`, 'card');
        }
        // either way the dice locked on the move are freed and count towards this block
        for (const id of h.dice) {
          opp.dice[id].loc = 'pool';
          opp.dice[id].used = false;
        }
        opp.hand.splice(i, 1);
        s.discard.push(h.card);
      }
      const pull = Math.max(0, Math.min(a.pull, opp.ladder.length));
      for (let i = 0; i < pull; i++) {
        const id = opp.ladder.pop()!;
        opp.dice[id].loc = 'pool';
        opp.dice[id].used = false;
      }
      if (pull > 0) log(s, oppIdx, `${opp.wrestler.name} pulls ${pull} ${pull === 1 ? 'die' : 'dice'} off the mat to defend.`);
      // The defender rolls every unspent free die, including the ones just pulled or freed: each Guard blocks 1.
      const rolling = spendable(opp);
      if (a.assume === undefined) {
        for (const d of rolling) rollDie(s, d);
        opp.rolled = true;
      }
      const guards = a.assume ?? guardsShowing(opp);
      log(s, oppIdx, `${opp.wrestler.name} rolls ${rolling.length} ${rolling.length === 1 ? 'die' : 'dice'} to block: ${guards} ${guards === 1 ? 'Guard' : 'Guards'}.`);
      const blocked = Math.max(0, guards - s.pending.weaken) + bonus;
      const power = opp.dice[POWER_ID];
      if (opp.ladder.length < opp.wrestler.powerRung && power.loc === 'pool') power.loc = 'aside';
      const damage = s.pending.damage;
      const taken = Math.min(damage, Math.max(s.pending.min, damage - blocked));
      opp.health = Math.max(0, opp.health - taken);
      s.lastBlock = { defender: oppIdx, damage, blocked: damage - taken, taken, dice: rolling.length, guards };
      if (taken === 0 && damage > 0 && opp.wrestler.trait?.kind === 'counter') counter += 1;
      log(
        s,
        oppIdx,
        taken === 0
          ? `${opp.wrestler.name} blocks all ${damage}.`
          : `${opp.wrestler.name} blocks ${damage - taken} and takes ${taken}.`,
        taken === 0 ? 'block' : 'hit',
      );
      s.pending = null;
      if (opp.health <= 0) {
        s.winner = s.active;
        s.phase = 'over';
        log(s, s.active, `${opp.wrestler.name} is knocked out. ${name} wins!`, 'end');
        return s;
      }
      if (counter > 0) {
        me.health = Math.max(0, me.health - counter);
        log(s, s.active, `${name} is caught on the counter and loses ${counter} Health.`, 'hit');
        if (me.health <= 0) {
          s.winner = oppIdx;
          s.phase = 'over';
          log(s, oppIdx, `${name} is knocked out. ${opp.wrestler.name} wins!`, 'end');
          return s;
        }
      }
      s.phase = 'spend';
      return s;
    }

    case 'end': {
      if (s.phase !== 'spend') throw new Error('Cannot end turn now');
      for (let i = 0; i < MARKET_SIZE; i++) if (!s.market[i]) s.market[i] = draw(s);
      me.boost = 0;
      me.weaken = 0;
      s.active = oppIdx;
      s.phase = 'roll';
      s.digs = 0;
      s.turn += 1;
      return s;
    }
  }
}
