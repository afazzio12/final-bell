// Everything the game remembers lives in this browser's local storage. Nothing is sent anywhere.
import type { Level } from '../engine/ai';
import type { GameState } from '../engine/types';

const PREFIX = 'final-bell/v1/';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // storage full or blocked (private browsing): the game still plays, it just forgets
  }
}

export interface Settings {
  pick: string;
  opp: string;
  level: Level;
  twoP: boolean;
}

export const loadSettings = () => read<Partial<Settings>>('settings', {});
export const saveSettings = (s: Settings) => write('settings', s);

/** a match in progress, saved after every action */
export interface SavedMatch {
  game: GameState;
  /** null for two players */
  level: Level | null;
  savedAt: number;
}

export function loadMatch(): SavedMatch | null {
  const m = read<SavedMatch | null>('match', null);
  // a save from an older version of the rules may not load: ignore anything that does not look right
  if (!m || !m.game || m.game.phase === 'over' || m.game.players?.length !== 2 || !Array.isArray(m.game.market)) return null;
  return m;
}
export const saveMatch = (m: SavedMatch | null) => write('match', m);

export interface Result {
  /** the match's seed, so the same match is never recorded twice */
  id: number;
  at: number;
  level: Level | null;
  /** wrestler names: player 1 (you), then player 2 or the computer */
  names: [string, string];
  winner: 0 | 1;
  /** Health the winner had left */
  left: number;
  /** turns per player, rounded up */
  turns: number;
}

const HISTORY_MAX = 100;

export const loadHistory = () => read<Result[]>('history', []);

export function addResult(r: Result) {
  const all = loadHistory();
  if (all.some((x) => x.id === r.id)) return;
  write('history', [r, ...all].slice(0, HISTORY_MAX));
}

export const clearHistory = () => write('history', null);
