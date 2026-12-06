import type { Wrestler } from './types';

export const WRESTLERS: Wrestler[] = [
  {
    id: 'havel',
    name: 'Tomas Havel',
    style: 'All-rounder',
    blurb: 'Does everything well. A varied mat that rarely stalls.',
    maxHealth: 24,
    levels: [
      { climb: 'strike', strike: 'guard', damage: 1 },
      { climb: 'grapple', strike: 'strike', damage: 2 },
      { climb: 'aerial', strike: 'grapple', damage: 4 },
      { climb: 'guard', strike: 'aerial', damage: 6 },
      { climb: 'strike', strike: 'heat', damage: 9 },
    ],
    heal: { level: 3, sym: 'heat', amount: 3 },
    powerRung: 4,
    color: '#1f6feb',
    accent: '#9cc4ff',
    signatures: [
      { name: 'Textbook Suplex', cost: ['grapple', 'strike'], healthCost: 0, effects: [{ kind: 'attack', n: 5 }], text: 'Attack for 5.' },
      {
        name: 'Ring General',
        cost: ['guard', 'heat'],
        healthCost: 0,
        effects: [{ kind: 'heal', n: 2 }, { kind: 'reroll' }],
        text: 'Recover 2 Health, then reroll all your unspent dice for free.',
      },
      { name: 'Clean Break', cost: ['aerial', 'guard'], healthCost: 0, effects: [{ kind: 'guard', n: 3 }], text: 'When you block: add 3 Guards.' },
    ],
  },
  {
    id: 'brannigan',
    name: 'Cole Brannigan',
    style: 'Powerhouse',
    blurb: 'Slow to build, hits hardest. More Health and a heavier top level.',
    maxHealth: 23,
    levels: [
      { climb: 'grapple', strike: 'guard', damage: 1 },
      { climb: 'grapple', strike: 'strike', damage: 2 },
      { climb: 'strike', strike: 'grapple', damage: 4 },
      { climb: 'guard', strike: 'strike', damage: 7 },
      { climb: 'grapple', strike: 'heat', damage: 10 },
    ],
    heal: { level: 3, sym: 'heat', amount: 3 },
    powerRung: 4,
    color: '#c8372d',
    accent: '#ffb1a8',
    signatures: [
      { name: 'Freight Train', cost: ['strike', 'grapple'], healthCost: 0, effects: [{ kind: 'attack', n: 6 }], text: 'Attack for 6.' },
      {
        name: 'Iron Grip',
        cost: ['grapple', 'heat'],
        healthCost: 0,
        effects: [{ kind: 'strip', n: 2 }],
        text: "Knock the top 2 dice off your opponent's mat.",
      },
      { name: 'Big Finish', cost: ['strike', 'heat'], healthCost: 0, effects: [{ kind: 'boost', n: 3 }], text: 'Your next attack this turn deals +3.' },
    ],
  },
];

export function getWrestler(id: string): Wrestler {
  const w = WRESTLERS.find((x) => x.id === id);
  if (!w) throw new Error(`Unknown wrestler ${id}`);
  return w;
}
