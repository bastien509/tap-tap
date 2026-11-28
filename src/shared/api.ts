import type { Puzzle } from './engine';

export type LeaderRow = { name: string; cost: number; snoovatar?: string | undefined };

export type MyResult = { cost: number; stars: 1 | 2 | 3; route: number[]; seconds: number; tries?: number };

export type Me = {
  loggedIn: boolean;
  name: string | null;
  snoovatar: string | null;
  streak: number;
  best: number;
  played: number;
  perfect: number;
  title: string;
  result: MyResult | null;
};

export type Stats = {
  plays: number;
  drivers: number;
  hist: Record<string, number>;
  perfectPct: number;
  /** Share of finishers who made it on their first try. */
  firstTryPct: number;
  /** How many times a tap-tap ran out of fuel on this route, all players. */
  stalls: number;
  avgCost: number;
  /** Only after you finish: how many drivers passed each cell. */
  heat: Record<string, number> | null;
  top: LeaderRow[];
  /** Your place among finishers (1 = best), after you finish. */
  rank: number | null;
};

export type StateResponse = {
  puzzle: Puzzle;
  todayKey: string;
  isToday: boolean;
  me: Me;
  stats: Stats;
  channel: string;
};

export type FinishRequest = { route: number[]; seconds: number; tries?: number };

export type FinishResponse = StateResponse & { firstFinish: boolean; streakUp: boolean };

export type LiveMessage = { type: 'finish'; plays: number; cost: number; cells: number[] };

export type ShareResponse = { ok: boolean; message: string };

export type EditorMapInput = {
  w: number;
  h: number;
  grid: string;
  depot: number;
  cap: number;
  riders: { at: number; c: number }[];
  stops: number[];
};

export type EditorSubmitRequest = { title: string; map: EditorMapInput };

export type EditorSubmitResponse = { ok: boolean; message: string; par?: number; postUrl?: string };

export const RIDER_COLORS = ['#D21034', '#1D4ED8', '#F5B700', '#14A05A'] as const;
export const RIDER_NAMES = ['Red', 'Blue', 'Yellow', 'Green'] as const;
export const RIDER_SYMBOLS = ['●', '▲', '■', '◆'] as const;

export function titleFor(perfect: number): string {
  if (perfect >= 30) return 'Road King';
  if (perfect >= 10) return 'Captain';
  if (perfect >= 3) return 'Driver';
  return 'Passenger';
}
