// Custom wrestlers. A player describes a wrestler as a Build; the rules here turn it into a Wrestler.
// Health is not chosen. It is set by a sparring test: the build plays the eight starters in
// simulated matches and gets the Health at which it wins about half of them.
import { chooseAction } from './ai';
import { apply, newGame } from './game';
import { WRESTLERS } from './wrestlers';
import type { CardDef, Effect, Sym, Trait, Wrestler } from './types';

export type TraitKind = Trait['kind'];
type Design = Omit<CardDef, 'uid' | 'owner'>;

export interface SignaturePick {
  /** id of a SIGNATURE_TEMPLATES entry */
  template: string;
  name: string;
  /** the two dice it costs. The owner pays only the first. */
  cost: [Sym, Sym];
}

export interface Build {
  id: string;
  name: string;
  style: string;
  /** index into PALETTE */
  color: number;
  /** climb symbol per level, bottom to top */
  climb: Sym[];
  /** strike symbol per level. Level 1 is always Guard. */
  strike: Sym[];
  damage: number[];
  healAmount: number;
  trait: TraitKind | null;
  signatures: SignaturePick[];
  /** set by the sparring test, with the choices it was measured for */
  tested?: { key: string; health: number };
}

export const LEVELS = 5;
export const CLIMB_SYMBOLS: Sym[] = ['strike', 'grapple', 'aerial', 'guard', 'heat'];
/** Guard is on two faces of every die, so it is only allowed as the level 1 strike */
export const STRIKE_SYMBOLS: Sym[] = ['strike', 'grapple', 'aerial', 'heat'];
/** lowest and highest damage allowed per level */
export const DAMAGE_RANGE: [number, number][] = [
  [1, 2],
  [2, 3],
  [3, 5],
  [5, 7],
  [8, 10],
];
export const HEAL_RANGE: [number, number] = [2, 3];
export const HEALTH_RANGE: [number, number] = [14, 30];
export const NAME_MAX = 22;

export const PALETTE: { color: string; accent: string; name: string }[] = [
  { color: '#1f6feb', accent: '#9cc4ff', name: 'Blue' },
  { color: '#c8372d', accent: '#ffb1a8', name: 'Red' },
  { color: '#0e9f8e', accent: '#8fe6da', name: 'Teal' },
  { color: '#b5651d', accent: '#f3c79a', name: 'Tan' },
  { color: '#8a3ffc', accent: '#d4bbff', name: 'Purple' },
  { color: '#d6336c', accent: '#ffb3cc', name: 'Pink' },
  { color: '#5c7c2f', accent: '#cfe6a8', name: 'Green' },
  { color: '#6b7280', accent: '#d5dae3', name: 'Steel' },
  { color: '#c98a00', accent: '#ffe08a', name: 'Gold' },
  { color: '#3b8ea5', accent: '#a9dcea', name: 'Sky' },
];

export const TRAITS: { kind: TraitKind; name: string; text: string }[] = [
  { kind: 'chip', name: 'Heavy Hitter', text: 'Strikes from the mat always deal at least 1 damage.' },
  { kind: 'pierce', name: 'Sharp Shooter', text: "Strikes from the mat ignore 1 of the defender's Guards." },
  { kind: 'strip', name: 'Grinder', text: "A strike from the mat knocks the top die off the opponent's mat." },
  { kind: 'counter', name: 'Counter Puncher', text: 'Blocking all the damage from an attack costs the attacker 1 Health.' },
  { kind: 'freeDig', name: 'Quick Thinker', text: 'Starts the match with a free Dig Deep.' },
  { kind: 'earlySuper', name: 'Fast Starter', text: 'Unlocks the Super die at level 3.' },
];

export const SIGNATURE_TEMPLATES: { id: string; label: string; effects: Effect[]; text: string }[] = [
  { id: 'attack5', label: 'Attack for 5', effects: [{ kind: 'attack', n: 5 }], text: 'Attack for 5.' },
  { id: 'attack6', label: 'Attack for 6', effects: [{ kind: 'attack', n: 6 }], text: 'Attack for 6.' },
  {
    id: 'stripAttack',
    label: 'Knock off 1 die, attack for 4',
    effects: [{ kind: 'strip', n: 1 }, { kind: 'attack', n: 4 }],
    text: "Knock the top die off your opponent's mat, then attack for 4.",
  },
  { id: 'boost3', label: 'Next attack +3', effects: [{ kind: 'boost', n: 3 }], text: 'Your next attack this turn deals +3.' },
  { id: 'weaken3', label: 'Next attack ignores 3 Guards', effects: [{ kind: 'weaken', n: 3 }], text: "Your next attack this turn ignores 3 of the defender's Guards." },
  { id: 'strip2', label: 'Knock off 2 dice', effects: [{ kind: 'strip', n: 2 }], text: "Knock the top 2 dice off your opponent's mat." },
  { id: 'healReroll', label: 'Recover 2, free reroll', effects: [{ kind: 'heal', n: 2 }, { kind: 'reroll' }], text: 'Recover 2 Health, then reroll all your unspent dice for free.' },
  { id: 'guard3', label: 'Block: +3 Guards', effects: [{ kind: 'guard', n: 3 }], text: 'When you block: add 3 Guards.' },
  { id: 'counter3', label: 'Block: attacker loses 3', effects: [{ kind: 'counter', n: 3 }], text: 'When you block: afterwards the attacker loses 3 Health.' },
  {
    id: 'guardCounter',
    label: 'Block: +2 Guards, attacker loses 1',
    effects: [{ kind: 'guard', n: 2 }, { kind: 'counter', n: 1 }],
    text: 'When you block: add 2 Guards, and afterwards the attacker loses 1 Health.',
  },
];

/**
 * Roughly what each choice costs in Health, for the live estimate while editing. Fitted to
 * simulator results for random builds (scripts/calibrate.ts). The sparring test gives the real number.
 */
export const COST = {
  base: 48.5,
  /** per point of damage at each level. Levels 1 and 2 barely matter. */
  damage: [0, 0, 1.7, 1.1, 1.25],
  heal: 0.5,
  trait: { chip: 0.6, pierce: 1.8, strip: 2, counter: 0.3, freeDig: 0.3, earlySuper: 2.5 } as Record<TraitKind, number>,
  /** Guard is on two faces of every die, so a Guard climb is easy to make */
  guardClimb: 2.25,
  /** needing the same symbol again is harder to roll, so it gives Health back */
  repeatClimb: -1.5,
  attack6: 1.1,
};

export interface Line {
  label: string;
  cost: number;
}

/** the estimated Health cost of every choice, for showing the sums */
export function costLines(b: Build): Line[] {
  const lines: Line[] = [];
  const dmg = b.damage.reduce((n, d, i) => n + d * COST.damage[i], 0);
  lines.push({ label: `Strike damage (${b.damage.join(', ')})`, cost: dmg });
  if (b.healAmount > HEAL_RANGE[0]) lines.push({ label: `Recovers ${b.healAmount}`, cost: (b.healAmount - HEAL_RANGE[0]) * COST.heal });
  if (b.trait) lines.push({ label: `Trait: ${TRAITS.find((t) => t.kind === b.trait)!.name}`, cost: COST.trait[b.trait] });
  const guards = b.climb.filter((s) => s === 'guard').length;
  if (guards > 0) lines.push({ label: `Guard climbs (${guards}): easy to roll`, cost: guards * COST.guardClimb });
  const others = b.climb.filter((s) => s !== 'guard');
  const repeats = others.length - new Set(others).size;
  if (repeats > 0) lines.push({ label: `Repeated climb symbols (${repeats}): harder to roll`, cost: repeats * COST.repeatClimb });
  if (b.signatures.some((s) => s.template === 'attack6')) lines.push({ label: 'Signature: Attack for 6', cost: COST.attack6 });
  return lines;
}

/** the estimate before it is held inside the allowed range */
export function rawHealth(b: Build): number {
  return COST.base - costLines(b).reduce((n, l) => n + l.cost, 0);
}

const clampHealth = (n: number) => Math.max(HEALTH_RANGE[0], Math.min(HEALTH_RANGE[1], Math.round(n)));

/** everything about a build that changes how it plays. Names and colour are left out. */
export function playKey(b: Build): string {
  return JSON.stringify([b.climb, b.strike, b.damage, b.healAmount, b.trait, b.signatures.map((s) => [s.template, s.cost])]);
}

/** true when the sparring test has been run for the build as it stands */
export function isTested(b: Build): boolean {
  return !!b.tested && b.tested.key === playKey(b) && Number.isInteger(b.tested.health);
}

/** the tested Health, or the estimate if the build has changed since its test */
export function healthFor(b: Build): number {
  return clampHealth(isTested(b) ? b.tested!.health : rawHealth(b));
}

/** matches against each starter at each of the two trial Healths */
export const SPAR_MATCHES = 60;
const TRIAL: [number, number] = [18, 26];
/** below this the build is too strong to balance with Health alone */
export const TOO_STRONG = HEALTH_RANGE[0] - 0.5;

/**
 * The sparring test, one simulated match per step so a screen can show progress.
 * Yields progress from 0 to 1 and returns the fair Health, not rounded or held in range.
 */
export function* sparring(b: Build, matches = SPAR_MATCHES): Generator<number, number> {
  const base = toWrestler(b);
  const total = TRIAL.length * WRESTLERS.length * matches;
  let done = 0;
  const rate: number[] = [];
  for (const health of TRIAL) {
    const w = { ...base, maxHealth: health };
    let wins = 0;
    for (let j = 0; j < WRESTLERS.length; j++) {
      for (let k = 0; k < matches; k++) {
        let s = newGame(w, WRESTLERS[j], k * 7919 + j * 131 + health * 17 + 1, (k % 2) as 0 | 1);
        while (s.phase !== 'over') s = apply({ ...s, log: [] }, chooseAction(s));
        if (s.winner === 0) wins++;
        yield ++done / total;
      }
    }
    rate.push(wins / (WRESTLERS.length * matches));
  }
  // win rate against Health is close to a straight line on a log-odds scale: read off where it crosses evens
  const odds = (p: number) => Math.log(Math.max(0.03, Math.min(0.97, p)) / (1 - Math.max(0.03, Math.min(0.97, p))));
  const [lo, hi] = rate.map(odds);
  if (hi - lo < 0.2) return rawHealth(b);
  return TRIAL[0] + ((0 - lo) * (TRIAL[1] - TRIAL[0])) / (hi - lo);
}

/** runs the whole sparring test at once and returns the build with its result stored */
export function withTest(b: Build, fair?: number): Build {
  let value = fair;
  if (value === undefined) {
    const run = sparring(b);
    let step = run.next();
    while (!step.done) step = run.next();
    value = step.value;
  }
  return { ...b, tested: { key: playKey(b), health: clampHealth(value) } };
}

/** reasons this build cannot be saved, in plain words. Empty when it is fine. */
export function problems(b: Build): string[] {
  const out: string[] = [];
  const name = b.name.trim();
  if (name.length < 2) out.push('Give your wrestler a name.');
  if (name.length > NAME_MAX) out.push(`Keep the name to ${NAME_MAX} letters.`);
  if (b.climb.length !== LEVELS || b.strike.length !== LEVELS || b.damage.length !== LEVELS) out.push('The mat needs 5 levels.');
  else {
    b.climb.forEach((s, i) => {
      if (!CLIMB_SYMBOLS.includes(s)) out.push(`Level ${i + 1}: pick a climb symbol.`);
    });
    b.strike.forEach((s, i) => {
      if (i === 0 ? s !== 'guard' : !STRIKE_SYMBOLS.includes(s)) out.push(`Level ${i + 1}: pick a strike symbol.`);
    });
    b.damage.forEach((d, i) => {
      const [lo, hi] = DAMAGE_RANGE[i];
      if (!Number.isInteger(d) || d < lo || d > hi) out.push(`Level ${i + 1} damage must be ${lo} to ${hi}.`);
    });
  }
  if (!Number.isInteger(b.healAmount) || b.healAmount < HEAL_RANGE[0] || b.healAmount > HEAL_RANGE[1]) out.push('Recovery must be 2 or 3.');
  if (b.trait !== null && !TRAITS.some((t) => t.kind === b.trait)) out.push('Pick a trait from the list.');
  if (!PALETTE[b.color]) out.push('Pick a colour.');
  if (b.signatures.length !== 3) out.push('Pick 3 signature moves.');
  else {
    const seen = new Set<string>();
    b.signatures.forEach((s, i) => {
      if (!SIGNATURE_TEMPLATES.some((t) => t.id === s.template)) out.push(`Signature ${i + 1}: pick what it does.`);
      else if (seen.has(s.template)) out.push(`Signature ${i + 1} does the same as another one. Pick three different effects.`);
      seen.add(s.template);
      if (s.name.trim().length < 2) out.push(`Signature ${i + 1} needs a name.`);
      if (s.name.trim().length > NAME_MAX) out.push(`Signature ${i + 1}: keep the name to ${NAME_MAX} letters.`);
      if (s.cost.length !== 2 || s.cost.some((c) => !CLIMB_SYMBOLS.includes(c))) out.push(`Signature ${i + 1}: pick the two dice it costs.`);
    });
  }
  return out;
}

export function toWrestler(b: Build): Wrestler {
  const p = PALETTE[b.color] ?? PALETTE[0];
  const t = TRAITS.find((x) => x.kind === b.trait);
  const signatures: Design[] = b.signatures.map((s) => {
    const tpl = SIGNATURE_TEMPLATES.find((x) => x.id === s.template)!;
    return { name: s.name.trim(), cost: [...s.cost], healthCost: 0, effects: tpl.effects.map((e) => ({ ...e })), text: tpl.text };
  });
  return {
    id: b.id,
    name: b.name.trim(),
    style: b.style.trim() || 'Custom',
    blurb: t ? t.text : 'A custom wrestler.',
    maxHealth: healthFor(b),
    levels: b.climb.map((climb, i) => ({ climb, strike: b.strike[i], damage: b.damage[i] })),
    heal: { level: 3, sym: 'heat', amount: b.healAmount },
    powerRung: b.trait === 'earlySuper' ? 3 : 4,
    color: p.color,
    accent: p.accent,
    signatures: signatures as Wrestler['signatures'],
    ...(t ? { trait: { kind: t.kind, name: t.name, text: t.text } } : {}),
  };
}

/** a sensible starting point for the creator screen */
export function blankBuild(id: string): Build {
  return {
    id,
    name: '',
    style: '',
    color: 7,
    climb: ['strike', 'grapple', 'aerial', 'guard', 'strike'],
    strike: ['guard', 'strike', 'grapple', 'aerial', 'heat'],
    damage: [1, 2, 4, 6, 9],
    healAmount: 3,
    trait: null,
    signatures: [
      { template: 'attack5', name: 'Signature Slam', cost: ['grapple', 'strike'] },
      { template: 'boost3', name: 'Second Wind', cost: ['strike', 'heat'] },
      { template: 'guard3', name: 'Cover Up', cost: ['guard', 'aerial'] },
    ],
  };
}

/** a random legal build, for calibrating and testing */
export function randomBuild(id: string, rnd: () => number): Build {
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const between = ([lo, hi]: [number, number]) => lo + Math.floor(rnd() * (hi - lo + 1));
  const templates = [...SIGNATURE_TEMPLATES].sort(() => rnd() - 0.5).slice(0, 3);
  return {
    id,
    name: `Test ${id}`,
    style: 'Custom',
    color: Math.floor(rnd() * PALETTE.length),
    climb: Array.from({ length: LEVELS }, () => pick(CLIMB_SYMBOLS)),
    strike: Array.from({ length: LEVELS }, (_, i) => (i === 0 ? 'guard' : pick(STRIKE_SYMBOLS))),
    damage: DAMAGE_RANGE.map(between),
    healAmount: between(HEAL_RANGE),
    trait: rnd() < 0.25 ? null : pick(TRAITS).kind,
    signatures: templates.map((t, i) => ({ template: t.id, name: `Move ${i + 1}`, cost: [pick(CLIMB_SYMBOLS), pick(CLIMB_SYMBOLS)] as [Sym, Sym] })),
  };
}
