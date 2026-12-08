// Everything the game remembers lives in this browser's local storage. Nothing is sent anywhere.
import type { Level } from '../engine/ai';
import { isTested, problems, type Build } from '../engine/creator';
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

/** custom wrestlers, kept as the choices made so Health can be worked out again if the costs change */
export function loadCustoms(): Build[] {
  const all = read<Build[]>('customs', []);
  return Array.isArray(all) ? all.filter(usable) : [];
}
export const saveCustoms = (all: Build[]) => write('customs', all);

function usable(b: Build): boolean {
  try {
    return typeof b?.id === 'string' && b.id.startsWith('custom-') && problems(b).length === 0 && isTested(b);
  } catch {
    return false;
  }
}

// ---------- backup file ----------

interface Backup {
  app: 'final-bell';
  version: 1;
  customs: Build[];
  history: Result[];
}

export function exportData(): string {
  const data: Backup = { app: 'final-bell', version: 1, customs: loadCustoms(), history: loadHistory() };
  return JSON.stringify(data, null, 2);
}

/** Adds what the file holds to what is already here. Returns counts, or null if the file is not a backup. */
export function importData(text: string): { wrestlers: number; results: number } | null {
  let data: Backup;
  try {
    data = JSON.parse(text) as Backup;
  } catch {
    return null;
  }
  if (!data || data.app !== 'final-bell' || !Array.isArray(data.customs) || !Array.isArray(data.history)) return null;
  const customs = loadCustoms();
  const fresh = data.customs.filter((b) => usable(b) && !customs.some((c) => c.id === b.id));
  saveCustoms([...customs, ...fresh].slice(0, CUSTOM_MAX));
  const history = loadHistory();
  const results = data.history.filter(
    (r) => r && typeof r.id === 'number' && typeof r.at === 'number' && Array.isArray(r.names) && r.names.length === 2 && r.names.every((n) => typeof n === 'string') && typeof r.left === 'number' && typeof r.turns === 'number' && (r.level === null || ['easy', 'normal', 'hard'].includes(r.level)) && (r.winner === 0 || r.winner === 1) && !history.some((h) => h.id === r.id),
  );
  write('history', [...history, ...results].sort((x, y) => y.at - x.at).slice(0, HISTORY_MAX));
  return { wrestlers: Math.min(fresh.length, CUSTOM_MAX - customs.length), results: results.length };
}

export const CUSTOM_MAX = 24;
