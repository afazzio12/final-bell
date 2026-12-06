import type { CardDef, Wrestler } from './types';

type Design = Omit<CardDef, 'uid' | 'owner'>;

/** Shared moves. Any wrestler can buy and use them. */
export const SHARED_MOVES: Design[] = [
  { name: 'Forearm Shot', cost: ['strike'], healthCost: 0, effects: [{ kind: 'attack', n: 2 }], text: 'Attack for 2.' },
  { name: 'Running Knee', cost: ['strike', 'aerial'], healthCost: 0, effects: [{ kind: 'attack', n: 3 }], text: 'Attack for 3.' },
  { name: 'Snap Suplex', cost: ['grapple', 'grapple'], healthCost: 0, effects: [{ kind: 'attack', n: 4 }], text: 'Attack for 4.' },
  { name: 'All In', cost: [], healthCost: 2, effects: [{ kind: 'attack', n: 3 }], text: 'Attack for 3.' },
  { name: 'Heavy Hands', cost: ['strike'], healthCost: 0, effects: [{ kind: 'boost', n: 2 }], text: 'Your next attack this turn deals +2.' },
  { name: 'Feint', cost: ['aerial'], healthCost: 0, effects: [{ kind: 'weaken', n: 2 }], text: "Your next attack this turn ignores 2 of the defender's Guards." },
  { name: 'Leg Sweep', cost: ['grapple'], healthCost: 0, effects: [{ kind: 'strip', n: 1 }], text: "Knock the top die off your opponent's mat." },
  { name: 'Catch Your Breath', cost: ['guard', 'guard'], healthCost: 0, effects: [{ kind: 'heal', n: 3 }], text: 'Recover 3 Health.' },
  { name: 'Reset', cost: ['guard'], healthCost: 0, effects: [{ kind: 'reroll' }], text: 'Reroll all your unspent dice at no Health cost.' },
  { name: 'Read the Opening', cost: ['heat'], healthCost: 0, effects: [{ kind: 'wild' }], text: 'Turn one of your unspent dice Wild.' },
  { name: 'Flying Elbow', cost: ['aerial', 'aerial'], healthCost: 0, effects: [{ kind: 'attack', n: 4 }], text: 'Attack for 4.' },
  { name: 'Grit', cost: [], healthCost: 1, effects: [{ kind: 'wild' }], text: 'Turn one of your unspent dice Wild.' },
  { name: 'Brace', cost: ['guard'], healthCost: 0, effects: [{ kind: 'guard', n: 2 }], text: 'When you block: add 2 Guards.' },
  { name: 'Reversal', cost: ['grapple', 'guard'], healthCost: 0, effects: [{ kind: 'counter', n: 2 }], text: 'When you block: afterwards the attacker loses 2 Health.' },
];

export function isBlockCard(c: CardDef): boolean {
  return c.effects.some((e) => e.kind === 'guard' || e.kind === 'counter');
}

export function needsDie(c: CardDef): boolean {
  return c.effects.some((e) => e.kind === 'wild');
}

/** The shared moves plus both wrestlers' signatures, unshuffled. */
export function buildDeck(a: Wrestler, b: Wrestler): CardDef[] {
  const deck: CardDef[] = SHARED_MOVES.map((d) => ({ ...d }) as CardDef);
  const owners = a.id === b.id ? [a] : [a, b];
  for (const w of owners) {
    for (const sig of w.signatures) deck.push({ ...sig, owner: w.id } as CardDef);
  }
  deck.forEach((c, i) => (c.uid = `c${i}`));
  return deck;
}
