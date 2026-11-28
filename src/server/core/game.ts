import { checkRoute, generateDaily, stars, validateMap, type Puzzle } from '../../shared/engine';
import {
  titleFor,
  type EditorMapInput,
  type FinishRequest,
  type FinishResponse,
  type LeaderRow,
  type Me,
  type MyResult,
  type StateResponse,
  type Stats,
} from '../../shared/api';
import type { Kv } from './store';

export type Ident = { userId: string; name: string };

export type Deps = {
  kv: Kv;
  now: () => Date;
  ident: () => Promise<Ident | null>;
  snoovatar: (name: string) => Promise<string | undefined>;
  broadcast: (channel: string, msg: unknown) => Promise<void>;
  setFlair: (name: string, text: string) => Promise<void>;
};

export const LAUNCH_KEY = '2026-11-28';
const DAY = 86_400_000;
const KEEP = 60 * 60 * 24 * 120; // keep daily data 120 days

export const dayKey = (d: Date): string => d.toISOString().slice(0, 10);
export const addDays = (key: string, n: number): string => dayKey(new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY));
export const puzzleNum = (key: string): number => Math.max(1, Math.round((Date.parse(`${key}T00:00:00Z`) - Date.parse(`${LAUNCH_KEY}T00:00:00Z`)) / DAY) + 1);
export const isDayKey = (k: unknown): k is string => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(Date.parse(`${k}T00:00:00Z`));
export const isCommunityKey = (k: unknown): k is string => typeof k === 'string' && /^c-[a-z0-9]{6,16}$/.test(k);
export const channelFor = (key: string): string => `taptap_${key.replace(/[^a-z0-9_-]/gi, '_')}`;

/** Which puzzle a post shows. Unknown or future keys fall back to today. */
export function resolveKey(postKey: unknown, now: Date): string {
  const today = dayKey(now);
  if (isCommunityKey(postKey)) return postKey;
  if (isDayKey(postKey) && postKey <= today) return postKey;
  return today;
}

export async function getPuzzle(kv: Kv, key: string): Promise<Puzzle | null> {
  const cached = await kv.get(`pz:${key}`);
  if (cached) return JSON.parse(cached) as Puzzle;
  if (!isDayKey(key)) return null;
  // A Sunday can be replaced by the community map the players voted for.
  const chosen = await kv.get(`sunday:${key}`);
  let p: Puzzle | null = null;
  if (chosen) {
    const c = await kv.get(`pz:${chosen}`);
    if (c) p = { ...(JSON.parse(c) as Puzzle), key, num: puzzleNum(key) };
  }
  if (!p) p = generateDaily(key, puzzleNum(key));
  await kv.set(`pz:${key}`, JSON.stringify(p));
  return p;
}

type UserRow = { name: string; streak: number; best: number; last: string; played: number; perfect: number };

async function readUser(kv: Kv, userId: string): Promise<UserRow> {
  const h = await kv.hGetAll(`u:${userId}`);
  return {
    name: h.name ?? '',
    streak: Number(h.streak ?? 0),
    best: Number(h.best ?? 0),
    last: h.last ?? '',
    played: Number(h.played ?? 0),
    perfect: Number(h.perfect ?? 0),
  };
}

async function topRows(deps: Deps, key: string): Promise<LeaderRow[]> {
  const rows = await deps.kv.zRangeAsc(`d:${key}:lb`, 0, 9);
  return Promise.all(
    rows.map(async (r, i) => ({
      name: r.member,
      cost: Math.floor(r.score / 100_000),
      snoovatar: i < 3 ? await cachedSnoo(deps, r.member) : undefined,
    }))
  );
}

async function cachedSnoo(deps: Deps, name: string): Promise<string | undefined> {
  const hit = await deps.kv.hGet('snoo', name);
  if (hit !== undefined) return hit || undefined;
  let url: string | undefined;
  try {
    url = await deps.snoovatar(name);
  } catch {
    url = undefined;
  }
  await deps.kv.hSet('snoo', { [name]: url ?? '' });
  return url;
}

export async function buildState(deps: Deps, key: string, puzzle: Puzzle, who: Ident | null): Promise<StateResponse> {
  const kv = deps.kv;
  const today = dayKey(deps.now());
  let me: Me = { loggedIn: false, name: null, snoovatar: null, streak: 0, best: 0, played: 0, perfect: 0, title: titleFor(0), result: null };
  if (who) {
    const u = await readUser(kv, who.userId);
    const raw = await kv.hGet(`d:${key}:res`, who.userId);
    // A streak only survives if the last finished day is today or yesterday.
    const alive = u.last === today || u.last === addDays(today, -1);
    me = {
      loggedIn: true,
      name: who.name,
      snoovatar: (await cachedSnoo(deps, who.name)) ?? null,
      streak: alive ? u.streak : 0,
      best: u.best,
      played: u.played,
      perfect: u.perfect,
      title: titleFor(u.perfect),
      result: raw ? (JSON.parse(raw) as MyResult) : null,
    };
  }
  const [histRaw, plays, drivers, firstTry, stallsRaw] = await Promise.all([
    kv.hGetAll(`d:${key}:hist`),
    kv.get(`d:${key}:plays`),
    kv.get(`d:${key}:drivers`),
    kv.get(`d:${key}:firsttry`),
    kv.get(`d:${key}:stalls`),
  ]);
  const hist: Record<string, number> = {};
  for (const [k, v] of Object.entries(histRaw)) hist[k] = Number(v);
  const nPlays = Number(plays ?? 0);
  const perfect = Object.entries(hist).reduce((s, [c, n]) => (Number(c) <= puzzle.par ? s + n : s), 0);
  let heat: Record<string, number> | null = null;
  let rank: number | null = null;
  if (me.result) {
    const h = await kv.hGetAll(`d:${key}:heat`);
    heat = {};
    for (const [k, v] of Object.entries(h)) heat[k] = Number(v);
    if (who) {
      const r = await kv.zRank(`d:${key}:lb`, who.name);
      rank = r === undefined ? null : r + 1;
    }
  }
  const stats: Stats = {
    plays: nPlays,
    drivers: Math.max(Number(drivers ?? 0), nPlays),
    hist,
    perfectPct: nPlays ? Math.round((perfect / nPlays) * 100) : 0,
    firstTryPct: nPlays ? Math.round((Number(firstTry ?? 0) / nPlays) * 100) : 0,
    stalls: Number(stallsRaw ?? 0),
    avgCost: nPlays ? Math.round((Object.entries(hist).reduce((s, [c, n]) => s + Number(c) * n, 0) / nPlays) * 10) / 10 : 0,
    heat,
    top: await topRows(deps, key),
    rank,
  };
  return { puzzle, todayKey: today, isToday: key === today, me, stats, channel: channelFor(key) };
}

/** A tap-tap ran out of fuel. Counted for the whole community (max 30 per player per day). */
export async function markStall(deps: Deps, key: string, who: Ident | null): Promise<number> {
  if (who) {
    const n = await deps.kv.hIncrBy(`d:${key}:stallby`, who.userId, 1);
    await deps.kv.expire(`d:${key}:stallby`, KEEP);
    if (n > 30) return Number((await deps.kv.get(`d:${key}:stalls`)) ?? 0);
  }
  const total = await deps.kv.incrBy(`d:${key}:stalls`, 1);
  await deps.kv.expire(`d:${key}:stalls`, KEEP);
  return total;
}

/** Counts a driver the first time they open a puzzle. */
export async function markDriver(deps: Deps, key: string, who: Ident | null): Promise<void> {
  if (!who) return;
  const first = await deps.kv.hIncrBy(`d:${key}:seen`, who.userId, 1);
  if (first === 1) {
    await deps.kv.incrBy(`d:${key}:drivers`, 1);
    await deps.kv.expire(`d:${key}:seen`, KEEP);
  }
}

export class GameError extends Error {
  constructor(
    public status: 400 | 401 | 404,
    message: string
  ) {
    super(message);
  }
}

export async function finish(deps: Deps, key: string, puzzle: Puzzle, body: FinishRequest): Promise<FinishResponse> {
  const route = Array.isArray(body?.route) ? body.route : [];
  const check = checkRoute(puzzle, route);
  if (!check.ok || !check.done) throw new GameError(400, 'That route does not bring everyone home.');
  const who = await deps.ident();
  const kv = deps.kv;
  let firstFinish = false;
  let streakUp = false;
  if (who) {
    // Only the first finished route counts, so practice runs never change the board.
    const n = await kv.hIncrBy(`d:${key}:claim`, who.userId, 1);
    if (n === 1) {
      firstFinish = true;
      const seconds = Math.max(0, Math.min(99_999, Math.round(Number(body.seconds) || 0)));
      const st = stars(check.cost, puzzle.par);
      const trimmed = trimRoute(puzzle, route);
      const tries = Math.max(1, Math.min(99, Math.round(Number(body.tries) || 1)));
      const result: MyResult = { cost: check.cost, stars: st, route: trimmed, seconds, tries };
      const cells = [...new Set([puzzle.depot, ...trimmed])];
      await Promise.all([
        kv.hSet(`d:${key}:res`, { [who.userId]: JSON.stringify(result) }),
        kv.hIncrBy(`d:${key}:hist`, String(check.cost), 1),
        kv.zAdd(`d:${key}:lb`, who.name, check.cost * 100_000 + seconds),
        ...cells.map((c) => kv.hIncrBy(`d:${key}:heat`, String(c), 1)),
        tries === 1 ? kv.incrBy(`d:${key}:firsttry`, 1) : Promise.resolve(0),
      ]);
      const plays = await kv.incrBy(`d:${key}:plays`, 1);
      for (const k of ['claim', 'res', 'hist', 'lb', 'heat', 'plays', 'drivers', 'firsttry']) await kv.expire(`d:${key}:${k}`, KEEP);
      // Streaks and titles come from playing the day's own puzzle on that day.
      const u = await readUser(kv, who.userId);
      const today = dayKey(deps.now());
      const upd: Record<string, string> = { name: who.name, played: String(u.played + 1) };
      if (st === 3) upd.perfect = String(u.perfect + 1);
      let streak = u.streak;
      if (key === today && u.last !== today) {
        streak = u.last === addDays(today, -1) ? u.streak + 1 : 1;
        streakUp = true;
        upd.streak = String(streak);
        upd.last = today;
        upd.best = String(Math.max(u.best, streak));
      }
      await kv.hSet(`u:${who.userId}`, upd);
      const perfect = u.perfect + (st === 3 ? 1 : 0);
      try {
        await deps.setFlair(who.name, `🚌 ${titleFor(perfect)}${streak > 1 ? ` · ${streak}-day streak` : ''}`);
      } catch (e) {
        console.error('flair failed', e);
      }
      try {
        await deps.broadcast(channelFor(key), { type: 'finish', plays, cost: check.cost, cells });
      } catch (e) {
        console.error('broadcast failed', e);
      }
    }
  }
  const state = await buildState(deps, key, puzzle, who);
  if (!who) {
    // Logged-out players still see how they did, without saving anything.
    const st = stars(check.cost, puzzle.par);
    state.me.result = { cost: check.cost, stars: st, route: trimRoute(puzzle, route), seconds: 0 };
    const h = await kv.hGetAll(`d:${key}:heat`);
    state.stats.heat = Object.fromEntries(Object.entries(h).map(([k, v]) => [k, Number(v)]));
  }
  return { ...state, firstFinish, streakUp };
}

/** Cuts the route at the moment everyone is home. */
function trimRoute(p: Puzzle, route: number[]): number[] {
  const c = checkRoute(p, route);
  if (!c.done) return route;
  for (let i = 1; i <= route.length; i++) {
    const part = route.slice(0, i);
    if (checkRoute(p, part).done) return part;
  }
  return route;
}

export function shareText(p: Puzzle, r: MyResult, streak: number, title: string): string {
  const starRow = '⭐'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
  const colours = ['🟥', '🟦', '🟨', '🟩'].slice(0, p.stops.length).join('');
  const label = p.theme === 'community' ? `Community route “${p.title ?? 'Untitled'}”` : `Tap-Tap #${p.num}`;
  const lines = [
    `🚌 ${label} — ${r.cost} moves (par ${p.par}) ${starRow}`,
    `${colours} everyone home${r.tries && r.tries > 1 ? ` · ⛽ ${r.tries} tries` : ' · ⛽ first try'}${streak > 1 ? ` · 🔥 ${streak}-day streak` : ''} · ${title}`,
  ];
  return lines.join('\n\n');
}

// ---------------------------------------------------------------- community maps

export async function saveCommunityMap(deps: Deps, title: string, map: EditorMapInput, who: Ident): Promise<{ id: string; puzzle: Puzzle }> {
  const clean = String(title ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 40);
  if (clean.length < 3) throw new GameError(400, 'Give your route a name (3 to 40 letters).');
  const v = validateMap(map);
  if (!v.ok) throw new GameError(400, v.reason);
  // One map per player per day keeps the feed clean.
  const today = dayKey(deps.now());
  const n = await deps.kv.hIncrBy(`maps:${today}`, who.userId, 1);
  await deps.kv.expire(`maps:${today}`, 60 * 60 * 48);
  if (n > 1) throw new GameError(400, 'You already shared a route today. Come back tomorrow!');
  const id = `c-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
  const puzzle: Puzzle = {
    v: 1,
    key: id,
    num: 0,
    theme: 'community',
    w: map.w,
    h: map.h,
    grid: map.grid,
    depot: map.depot,
    cap: map.cap,
    riders: map.riders.map((r) => ({ at: r.at, c: r.c })),
    stops: map.stops.slice(),
    par: v.par,
    author: who.name,
    title: clean,
  };
  await deps.kv.set(`pz:${id}`, JSON.stringify(puzzle));
  return { id, puzzle };
}
