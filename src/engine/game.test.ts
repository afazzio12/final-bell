import { describe, expect, it } from 'vitest';
import { chooseAction } from './ai';
import { apply, canBuy, canDig, canHeal, canPlace, canStrike, canUse, costFor, expectedGuards, guardOdds, guardValue, matches, newGame, payment, POWER_ID } from './game';
import type { CardDef, Face, GameState, Wrestler } from './types';
import { WRESTLERS } from './wrestlers';

const get = (id: string) => WRESTLERS.find((w) => w.id === id)!;

/** the same wrestler with no trait, so engine tests are not affected by trait rules */
function plain(w: Wrestler): Wrestler {
  const n = { ...w };
  delete n.trait;
  return n;
}

// hero (player 0) is Hangman and foe (player 1) is Moxley, both without traits
const hero = plain(get('hangman'));
const foe = plain(get('moxley'));
const N = WRESTLERS.length;

/** start a game in the spend phase with player 0's dice set to known faces */
function setup(faces: Face[]): GameState {
  const s = apply(newGame(hero, foe, 1, 0), { type: 'roll' });
  faces.forEach((f, i) => (s.players[0].dice[i].face = f));
  return s;
}

/** put player 0 back in the spend phase of their next turn with known faces */
function nextTurn(s: GameState, faces: Face[]): GameState {
  s = apply(s, { type: 'end' });
  s = apply(s, { type: 'roll' });
  s = apply(s, { type: 'end' });
  s = apply(s, { type: 'roll' });
  faces.forEach((f, i) => {
    if (s.players[0].dice[i].loc === 'pool') s.players[0].dice[i].face = f;
  });
  return s;
}

function card(partial: Partial<CardDef>): CardDef {
  return { uid: 'test', name: 'Test Move', cost: [], healthCost: 0, effects: [], text: '', ...partial };
}

describe('dice faces', () => {
  it('matches doubles and wilds', () => {
    expect(matches('strike', 'strike')).toBe(true);
    expect(matches('strike2', 'strike')).toBe(true);
    expect(matches('wild', 'heat')).toBe(true);
    expect(matches('grapple', 'strike')).toBe(false);
  });
  it('counts Guards', () => {
    expect(guardValue('guard')).toBe(1);
    expect(guardValue('guard2')).toBe(2);
    expect(guardValue('wild')).toBe(1);
    expect(guardValue('heat')).toBe(0);
  });
});

describe('climbing the mat', () => {
  // hero climbs with: strike, grapple, aerial, strike, strike
  it('only accepts the next level symbol, bottom to top', () => {
    let s = setup(['grapple', 'strike', 'aerial', 'guard', 'heat', 'heat']);
    expect(canPlace(s, 0)).toBe(false);
    expect(canPlace(s, 1)).toBe(true);
    s = apply(s, { type: 'place', die: 1 });
    expect(s.players[0].ladder).toEqual([1]);
    expect(canPlace(s, 0)).toBe(true);
    expect(() => apply(s, { type: 'place', die: 2 })).toThrow();
  });

  it('has no limit on dice placed per turn', () => {
    let s = setup(['strike', 'grapple', 'aerial', 'strike', 'heat', 'heat']);
    for (const die of [0, 1, 2, 3]) s = apply(s, { type: 'place', die });
    expect(s.players[0].ladder.length).toBe(4);
    expect(s.players[0].dice[POWER_ID].loc).toBe('pool');
  });

  it('unlocks the Super die at level 4', () => {
    let s = setup(['strike', 'grapple', 'aerial', 'strike', 'heat', 'heat']);
    for (const die of [0, 1, 2]) s = apply(s, { type: 'place', die });
    expect(s.players[0].dice[POWER_ID].loc).toBe('aside');
    s = nextTurn(s, ['strike', 'strike', 'strike', 'strike', 'strike', 'strike']);
    s = apply(s, { type: 'place', die: 3 });
    expect(s.players[0].dice[POWER_ID].loc).toBe('pool');
  });
});

describe('striking from the mat', () => {
  // hero strikes with: guard (1), strike (2), aerial (4), grapple (7), heat (10)
  it('needs a reached level and that level strike symbol', () => {
    let s = setup(['strike', 'grapple', 'aerial', 'aerial', 'aerial', 'aerial']);
    expect(canStrike(s, 0)).toBe(false); // nothing climbed yet
    s = apply(s, { type: 'place', die: 0 });
    s = apply(s, { type: 'place', die: 1 });
    expect(canStrike(s, 0)).toBe(false); // level 1 strikes with Guard
    expect(canStrike(s, 1)).toBe(false); // level 2 strikes with Strike
    s.players[0].dice[5].face = 'strike';
    expect(canStrike(s, 1)).toBe(true);
    expect(canStrike(s, 2)).toBe(false); // level 3 not reached
  });

  it('clears the mat and waits for a block', () => {
    let s = setup(['strike', 'grapple', 'strike', 'aerial', 'aerial', 'aerial']);
    s = apply(s, { type: 'place', die: 0 });
    s = apply(s, { type: 'place', die: 1 });
    s = apply(s, { type: 'strike', level: 1 });
    expect(s.phase).toBe('defend');
    expect(s.pending?.damage).toBe(hero.levels[1].damage);
    expect(s.players[0].ladder).toEqual([]);
    const before = s.players[1].health;
    s = apply(s, { type: 'block', pull: 0 });
    expect(s.phase).toBe('spend');
    expect(s.lastBlock!.blocked + s.lastBlock!.taken).toBe(hero.levels[1].damage);
    expect(s.players[1].health).toBe(before - s.lastBlock!.taken);
  });

  it('recovering needs level 3 and never exceeds starting Health', () => {
    let s = setup(['strike', 'grapple', 'aerial', 'heat', 'aerial', 'aerial']);
    s.players[0].health = hero.maxHealth - 1;
    s = apply(s, { type: 'place', die: 0 });
    s = apply(s, { type: 'place', die: 1 });
    expect(canHeal(s)).toBe(false);
    s = apply(s, { type: 'place', die: 2 });
    expect(canHeal(s)).toBe(true);
    s = apply(s, { type: 'heal' });
    expect(s.players[0].health).toBe(hero.maxHealth);
    expect(s.players[0].ladder).toEqual([]);
  });
});

describe('Dig Deep', () => {
  it('costs 1, then 2, and the second player gets one free', () => {
    let s = setup(['heat', 'heat', 'heat', 'heat', 'heat', 'heat']);
    const h = s.players[0].health;
    s = apply(s, { type: 'dig' });
    expect(s.players[0].health).toBe(h - 1);
    s = apply(s, { type: 'dig' });
    expect(s.players[0].health).toBe(h - 3);
    s = apply(s, { type: 'end' });
    s = apply(s, { type: 'roll' });
    const h2 = s.players[1].health;
    s = apply(s, { type: 'dig' });
    expect(s.players[1].health).toBe(h2);
    s = apply(s, { type: 'dig' });
    expect(s.players[1].health).toBe(h2 - 1);
  });

  it('cannot take you to 0', () => {
    const s = setup(['heat', 'heat', 'heat', 'heat', 'heat', 'heat']);
    s.players[0].health = 1;
    expect(canDig(s)).toBe(false);
  });
});

describe('moves', () => {
  it('deals a 20-card deck with 3 on offer', () => {
    const s = newGame(hero, foe, 5, 0);
    expect(s.market.filter(Boolean).length).toBe(3);
    expect(s.deck.length + 3).toBe(20);
    expect(new Set([...s.deck, ...s.market].map((c) => c!.uid)).size).toBe(20);
  });

  it('keeps dice locked on a move until it is used', () => {
    let s = setup(['strike', 'heat', 'heat', 'heat', 'heat', 'heat']);
    s.market[0] = card({ cost: ['strike'], effects: [{ kind: 'attack', n: 2 }] });
    expect(canBuy(s, 0)).toBe(true);
    s = apply(s, { type: 'buy', slot: 0 });
    expect(s.players[0].dice[0].loc).toBe('card');
    expect(s.players[0].hand[0].ready).toBe(false);
    expect(canUse(s, 0)).toBe(false);
    s = nextTurn(s, []);
    expect(s.players[0].dice[0].loc).toBe('card'); // ready, but the die is still locked
    expect(canUse(s, 0)).toBe(true);
    s = apply(s, { type: 'use', hand: 0 });
    expect(s.players[0].dice[0].loc).toBe('pool');
    expect(s.players[0].dice[0].used).toBe(true);
    expect(s.pending?.damage).toBe(2);
    expect(s.players[0].hand.length).toBe(0);
  });

  it('refills the market at end of turn', () => {
    let s = setup(['strike', 'heat', 'heat', 'heat', 'heat', 'heat']);
    s.market[0] = card({ cost: ['strike'] });
    s = apply(s, { type: 'buy', slot: 0 });
    expect(s.market[0]).toBeNull();
    s = apply(s, { type: 'end' });
    expect(s.market.filter(Boolean).length).toBe(3);
  });

  it('Health-cost moves are ready at once', () => {
    let s = setup(['heat', 'heat', 'heat', 'heat', 'heat', 'heat']);
    s.market[0] = card({ healthCost: 2, effects: [{ kind: 'attack', n: 3 }] });
    const h = s.players[0].health;
    s = apply(s, { type: 'buy', slot: 0 });
    expect(s.players[0].health).toBe(h - 2);
    expect(canUse(s, 0)).toBe(true);
  });

  it('owners pay one die for their signature, others pay both', () => {
    const s = setup(['grapple', 'heat', 'heat', 'heat', 'heat', 'heat']);
    const sig = card({ cost: ['grapple', 'strike'], owner: hero.id });
    expect(costFor(s.players[0], sig)).toEqual(['grapple']);
    expect(costFor(s.players[1], sig)).toEqual(['grapple', 'strike']);
    expect(payment(s.players[0], costFor(s.players[0], sig))).toEqual([0]);
  });

  it('holds at most 3 moves', () => {
    let s = setup(['strike', 'strike', 'strike', 'strike', 'heat', 'heat']);
    for (let i = 0; i < 3; i++) {
      s.market[0] = card({ uid: `t${i}`, cost: ['strike'] });
      s = apply(s, { type: 'buy', slot: 0 });
    }
    s.market[0] = card({ uid: 't3', cost: ['strike'] });
    expect(canBuy(s, 0)).toBe(false);
    s = apply(s, { type: 'discard', hand: 0 });
    expect(s.players[0].hand.length).toBe(2);
    expect(s.players[0].dice[0].used).toBe(true); // the freed die is spent for this turn
    expect(canBuy(s, 0)).toBe(true); // room again, paid with the fourth Strike die
  });

  it('boost adds to the next attack', () => {
    let s = setup(['strike', 'grapple', 'strike', 'aerial', 'aerial', 'aerial']);
    s.players[0].hand.push({ card: card({ effects: [{ kind: 'boost', n: 2 }] }), dice: [], ready: true });
    s = apply(s, { type: 'use', hand: 0 });
    s = apply(s, { type: 'place', die: 0 });
    s = apply(s, { type: 'place', die: 1 });
    s = apply(s, { type: 'strike', level: 1 });
    expect(s.pending?.damage).toBe(hero.levels[1].damage + 2);
  });

  it('block moves add Guards and counters hurt the attacker', () => {
    let s = setup(['strike', 'grapple', 'strike', 'aerial', 'aerial', 'aerial']);
    s.players[1].hand.push({ card: card({ effects: [{ kind: 'guard', n: 9 }, { kind: 'counter', n: 2 }] }), dice: [], ready: true });
    s = apply(s, { type: 'place', die: 0 });
    s = apply(s, { type: 'place', die: 1 });
    s = apply(s, { type: 'strike', level: 1 });
    const mine = s.players[0].health;
    const theirs = s.players[1].health;
    s = apply(s, { type: 'block', pull: 0, use: [0] });
    expect(s.players[1].health).toBe(theirs);
    expect(s.players[0].health).toBe(mine - 2);
    expect(s.players[1].hand.length).toBe(0);
  });
});

describe('defence', () => {
  it('rolls the unspent free dice to block: each Guard stops 1, and spent dice are not rolled', () => {
    let s = setup(['strike', 'grapple', 'aerial', 'grapple', 'aerial', 'aerial']);
    const def = s.players[1];
    (['guard', 'guard', 'heat', 'heat', 'heat', 'heat'] as Face[]).forEach((f, i) => (def.dice[i].face = f));
    def.dice[2].used = true; // a spent die
    for (const die of [0, 1, 2]) s = apply(s, { type: 'place', die });
    s = apply(s, { type: 'strike', level: 2 }); // hero level 3: Aerial, 4 damage
    const before = s.players[1].health;
    s = apply(s, { type: 'block', pull: 0 });
    const b = s.lastBlock!;
    expect(b.dice).toBe(5);
    const showing = s.players[1].dice.filter((d) => d.loc === 'pool' && !d.used).reduce((n, d) => n + guardValue(d.face), 0);
    expect(b.guards).toBe(showing);
    expect(b.taken).toBe(Math.max(0, hero.levels[2].damage - b.guards));
    expect(s.players[1].health).toBe(before - b.taken);
    expect(s.players[1].dice[2].face).toBe('heat');
  });

  it('the block roll is fair: about one Guard for every three dice', () => {
    let guards = 0;
    for (let seed = 1; seed <= 400; seed++) {
      let s = apply(newGame(hero, foe, seed, 0), { type: 'roll' });
      (['strike', 'grapple', 'strike', 'heat', 'heat', 'heat'] as Face[]).forEach((f, i) => (s.players[0].dice[i].face = f));
      s = apply(s, { type: 'place', die: 0 });
      s = apply(s, { type: 'place', die: 1 });
      s = apply(s, { type: 'strike', level: 1 });
      guards += apply(s, { type: 'block', pull: 0 }).lastBlock!.guards;
    }
    expect(guards / 400).toBeGreaterThan(1.8);
    expect(guards / 400).toBeLessThan(2.2);
    expect(expectedGuards(6)).toBeCloseTo(2);
    expect(guardOdds(3, 1).reduce((n, p) => n + p, 0)).toBeCloseTo(1);
  });

  it('the player going second starts with rolled dice to block with', () => {
    const s = newGame(hero, foe, 9, 0);
    expect(s.players[1].rolled).toBe(true);
    expect(s.players[0].rolled).toBe(false);
  });

  it('pulled mat dice join the block and stay off the mat', () => {
    let s = setup(['strike', 'grapple', 'strike', 'aerial', 'aerial', 'aerial']);
    const def = s.players[1];
    [0, 1, 2].forEach((id) => {
      def.dice[id].loc = 'ladder';
      def.ladder.push(id);
    });
    s = apply(s, { type: 'place', die: 0 });
    s = apply(s, { type: 'place', die: 1 });
    s = apply(s, { type: 'strike', level: 1 });
    s = apply(s, { type: 'block', pull: 2 });
    expect(s.lastBlock!.dice).toBe(5); // three free dice and the two pulled
    expect(s.players[1].ladder).toEqual([0]);
    expect(s.players[1].dice[2].loc).toBe('pool');
  });

  it('throwing away a locked move frees its dice', () => {
    let s = setup(['strike', 'grapple', 'strike', 'aerial', 'aerial', 'aerial']);
    const def = s.players[1];
    def.dice[0].loc = 'card';
    def.hand.push({ card: card({ cost: ['strike'] }), dice: [0], ready: false });
    s = apply(s, { type: 'place', die: 0 });
    s = apply(s, { type: 'place', die: 1 });
    s = apply(s, { type: 'strike', level: 1 });
    s = apply(s, { type: 'block', pull: 0, dump: [0] });
    expect(s.players[1].dice[0].loc).toBe('pool');
    expect(s.players[1].hand.length).toBe(0);
  });
});

describe('traits', () => {
  /** attacker climbs two levels and strikes from level 2 against a defender showing only Guards */
  function strikeAt(attacker: Wrestler, defender: Wrestler) {
    let s = apply(newGame(attacker, defender, 3, 0), { type: 'roll' });
    const faces: Face[] = [attacker.levels[0].climb, attacker.levels[1].climb, attacker.levels[1].strike, 'heat', 'heat', 'heat'];
    faces.forEach((f, i) => (s.players[0].dice[i].face = f));
    s.players[1].dice.forEach((d) => {
      if (!d.power) d.face = 'guard';
    });
    s = apply(s, { type: 'place', die: 0 });
    s = apply(s, { type: 'place', die: 1 });
    return apply(s, { type: 'strike', level: 1 });
  }

  it('chip: a fully blocked mat strike still deals 1', () => {
    const s = apply(strikeAt(get('moxley'), hero), { type: 'block', pull: 0, assume: 6 });
    expect(s.lastBlock!.taken).toBe(1);
  });

  it('pierce: mat strikes ignore one Guard', () => {
    expect(strikeAt(get('swerve'), hero).pending!.weaken).toBe(1);
  });

  it('strip: a mat strike knocks the top die off the defender mat', () => {
    const atk = get('joe');
    let s = apply(newGame(atk, hero, 3, 0), { type: 'roll' });
    const faces: Face[] = [atk.levels[0].climb, atk.levels[1].climb, atk.levels[1].strike, 'heat', 'heat', 'heat'];
    faces.forEach((f, i) => (s.players[0].dice[i].face = f));
    const def = s.players[1];
    [0, 1].forEach((id) => {
      def.dice[id].loc = 'ladder';
      def.ladder.push(id);
    });
    s = apply(s, { type: 'place', die: 0 });
    s = apply(s, { type: 'place', die: 1 });
    s = apply(s, { type: 'strike', level: 1 });
    expect(s.players[1].ladder).toEqual([0]);
    expect(s.players[1].dice[1].used).toBe(true); // the loose die does not block
  });

  it('counter: a clean block costs the attacker 1 Health', () => {
    let s = strikeAt(foe, get('mjf'));
    const before = s.players[0].health;
    s = apply(s, { type: 'block', pull: 0, assume: 6 });
    expect(s.lastBlock!.taken).toBe(0);
    expect(s.players[0].health).toBe(before - 1);
  });

  it('freeDig and earlySuper are set up from the wrestler data', () => {
    expect(newGame(get('hangman'), foe, 1, 0).players[0].freeDigs).toBe(1);
    expect(newGame(foe, get('hangman'), 1, 0).players[1].freeDigs).toBe(2);
    expect(get('darby').powerRung).toBe(3);
  });

  it('every wrestler has 5 levels, 3 signatures and a climbable mat', () => {
    for (const w of WRESTLERS) {
      expect(w.levels.length).toBe(5);
      expect(w.signatures.length).toBe(3);
      expect(w.heal.level).toBeLessThanOrEqual(5);
    }
    expect(new Set(WRESTLERS.map((w) => w.id)).size).toBe(WRESTLERS.length);
  });
});

describe('full matches', () => {
  it('AI vs AI always finishes with a winner and never loses a die or a card', () => {
    for (let seed = 1; seed <= 64; seed++) {
      const a = WRESTLERS[seed % N];
      const b = WRESTLERS[(seed * 3 + 1) % N === seed % N ? (seed + 1) % N : (seed * 3 + 1) % N];
      let s = newGame(a, b, seed, (seed % 2) as 0 | 1);
      let steps = 0;
      while (s.phase !== 'over') {
        s = apply(s, chooseAction(s));
        expect(++steps).toBeLessThan(5000);
        const cards = s.deck.length + s.discard.length + s.market.filter(Boolean).length + s.players[0].hand.length + s.players[1].hand.length;
        expect(cards).toBe(20);
      }
      expect(s.winner).not.toBeNull();
      expect(s.players[1 - s.winner!].health).toBe(0);
    }
  });

  it('easy and hard opponents play legal matches to a finish', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let s = newGame(WRESTLERS[seed % N], WRESTLERS[(seed + 3) % N], seed * 101, (seed % 2) as 0 | 1);
      let steps = 0;
      while (s.phase !== 'over') {
        const who = s.phase === 'defend' ? 1 - s.active : s.active;
        s = apply({ ...s, log: [] }, chooseAction(s, who === 0 ? 'hard' : 'easy'));
        expect(++steps).toBeLessThan(5000);
      }
      expect(s.winner).not.toBeNull();
    }
  }, 60000);

  it('the hard opponent does not change the game it is thinking about', () => {
    let s = apply(newGame(hero, foe, 11, 0), { type: 'roll' });
    const before = JSON.stringify(s);
    chooseAction(s, 'hard');
    expect(JSON.stringify(s)).toBe(before);
    s = apply(s, chooseAction(s, 'hard'));
    expect(s.players.length).toBe(2);
  });

  it('is reproducible from a seed', () => {
    const run = () => {
      let s = newGame(hero, foe, 42, 0);
      while (s.phase !== 'over') s = apply(s, chooseAction(s));
      return s.log.map((l) => l.text).join('|');
    };
    expect(run()).toBe(run());
  });
});
