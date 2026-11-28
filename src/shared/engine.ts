// Tap-Tap puzzle engine. Shared by the client (play) and the server
// (daily generation and route checking), so both always agree.
//
// Rules
// - The city is a w*h grid. Road cells can be driven on, other cells cannot.
// - The tap-tap starts at the garage (depot) with empty seats.
// - Each move goes to a neighbouring road cell. Mud costs 2, roads cost 1.
// - One-way cells (^ > v <) can only be entered and left in their arrow direction.
// - Entering a cell: riders whose stop is here get off, then waiting riders
//   here get on while there are free seats (riders on board stay until their stop).
// - The route is done when every rider is home and the tap-tap is back at the garage.

export type Rider = { at: number; c: number };

export type Puzzle = {
  v: 1;
  key: string;
  num: number;
  theme: ThemeId;
  w: number;
  h: number;
  grid: string;
  depot: number;
  cap: number;
  riders: Rider[];
  stops: number[];
  par: number;
  author?: string | undefined;
  title?: string | undefined;
};

export type ThemeId = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun' | 'community';

export type ThemeConfig = {
  name: string;
  blurb: string;
  w: number;
  h: number;
  cap: number;
  riders: number;
  colors: number;
  oneway: number;
  mud: number;
  density: number;
  minPar: number;
  maxPar: number;
};

export const THEMES: Record<Exclude<ThemeId, 'community'>, ThemeConfig> = {
  mon: { name: 'Morning Run', blurb: 'An easy start to the week.', w: 6, h: 6, cap: 2, riders: 3, colors: 2, oneway: 0, mud: 0, density: 0.3, minPar: 10, maxPar: 20 },
  tue: { name: 'Market Day', blurb: 'Stalls block the streets. Plan around them.', w: 6, h: 6, cap: 2, riders: 4, colors: 3, oneway: 0, mud: 0, density: 0.34, minPar: 12, maxPar: 24 },
  wed: { name: 'One-Way Wednesday', blurb: 'Arrows mean one way only.', w: 7, h: 7, cap: 2, riders: 4, colors: 3, oneway: 5, mud: 0, density: 0.32, minPar: 14, maxPar: 28 },
  thu: { name: 'Rainy Season', blurb: 'Mud costs two moves.', w: 7, h: 7, cap: 3, riders: 5, colors: 3, oneway: 0, mud: 7, density: 0.3, minPar: 16, maxPar: 32 },
  fri: { name: 'Carnival Night', blurb: 'Four colours, two seats, a busy city.', w: 7, h: 7, cap: 2, riders: 5, colors: 4, oneway: 3, mud: 3, density: 0.32, minPar: 18, maxPar: 36 },
  sat: { name: 'Big Haul', blurb: 'Six riders. Every move counts.', w: 7, h: 7, cap: 3, riders: 6, colors: 4, oneway: 3, mud: 4, density: 0.3, minPar: 20, maxPar: 40 },
  sun: { name: 'Grand Tour', blurb: 'The hardest route of the week.', w: 7, h: 7, cap: 3, riders: 7, colors: 4, oneway: 4, mud: 4, density: 0.3, minPar: 22, maxPar: 44 },
};

export const THEME_ORDER: Exclude<ThemeId, 'community'>[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;
export const ARROWS = '^>v<';
const BLOCKS = '#TM';

export const isRoad = (ch: string | undefined): boolean => ch !== undefined && ch !== '' && !BLOCKS.includes(ch);
export const costOf = (ch: string | undefined): number => (ch === '~' ? 2 : 1);

/** Direction 0..3 from a to b if they are neighbours, else -1. */
export function dirBetween(w: number, a: number, b: number): number {
  const ax = a % w, ay = Math.floor(a / w), bx = b % w, by = Math.floor(b / w);
  for (let d = 0; d < 4; d++) if (ax + DX[d]! === bx && ay + DY[d]! === by) return d;
  return -1;
}

export function neighbour(p: { w: number; h: number }, at: number, d: number): number {
  const x = (at % p.w) + DX[d]!, y = Math.floor(at / p.w) + DY[d]!;
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return -1;
  return y * p.w + x;
}

/** Can the tap-tap drive from `from` one step in direction d? Returns the target cell or -1. */
export function stepTo(p: Pick<Puzzle, 'w' | 'h' | 'grid'>, from: number, d: number): number {
  const to = neighbour(p, from, d);
  if (to < 0) return -1;
  const a = p.grid[from], b = p.grid[to];
  if (!isRoad(b)) return -1;
  const ai = ARROWS.indexOf(a ?? ''), bi = ARROWS.indexOf(b ?? '');
  if (ai >= 0 && ai !== d) return -1;
  if (bi >= 0 && bi !== d) return -1;
  return to;
}

// ---------------------------------------------------------------- playing

/** Rider state: 0 waiting, 1 on board, 2 home. */
export type PlayState = { pos: number; riders: number[]; cost: number; steps: number };

export type StepEvent = { off: number[]; on: number[]; full: number[] };

export function startState(p: Puzzle): PlayState {
  return { pos: p.depot, riders: p.riders.map(() => 0), cost: 0, steps: 0 };
}

export function onBoard(s: PlayState): number {
  let n = 0;
  for (const r of s.riders) if (r === 1) n++;
  return n;
}

/** Apply one move. Returns null when the move is not allowed. */
export function applyMove(p: Puzzle, s: PlayState, to: number): { state: PlayState; ev: StepEvent } | null {
  const d = dirBetween(p.w, s.pos, to);
  if (d < 0 || stepTo(p, s.pos, d) !== to) return null;
  const riders = s.riders.slice();
  const ev: StepEvent = { off: [], on: [], full: [] };
  for (let i = 0; i < riders.length; i++) {
    if (riders[i] === 1 && p.stops[p.riders[i]!.c] === to) {
      riders[i] = 2;
      ev.off.push(i);
    }
  }
  let seats = p.cap;
  for (const r of riders) if (r === 1) seats--;
  for (let i = 0; i < riders.length; i++) {
    if (riders[i] === 0 && p.riders[i]!.at === to) {
      if (seats > 0) {
        riders[i] = 1;
        seats--;
        ev.on.push(i);
      } else ev.full.push(i);
    }
  }
  return {
    state: { pos: to, riders, cost: s.cost + costOf(p.grid[to]), steps: s.steps + 1 },
    ev,
  };
}

export function isDone(p: Puzzle, s: PlayState): boolean {
  return s.pos === p.depot && s.riders.every((r) => r === 2);
}

/**
 * Fuel in the tank. Par always fits, with a little room for mistakes;
 * use it all before everyone is home and the tap-tap stalls (you lose that try).
 */
export function fuelFor(par: number): number {
  return par + Math.max(4, Math.ceil(par * 0.3));
}

/** True when the tank is empty and the route is not finished. */
export function isStalled(p: Puzzle, s: PlayState): boolean {
  return !isDone(p, s) && s.cost >= fuelFor(p.par);
}

export type RouteCheck = { ok: boolean; done: boolean; cost: number; reason?: string };

/** Replays a full route (list of cells after the garage). Used by the server. */
export function checkRoute(p: Puzzle, route: number[]): RouteCheck {
  if (!Array.isArray(route) || route.length > 400) return { ok: false, done: false, cost: 0, reason: 'bad route' };
  let s = startState(p);
  for (const cell of route) {
    if (!Number.isInteger(cell)) return { ok: false, done: false, cost: 0, reason: 'bad cell' };
    if (isStalled(p, s)) return { ok: false, done: false, cost: s.cost, reason: 'out of fuel' };
    const r = applyMove(p, s, cell);
    if (!r) return { ok: false, done: false, cost: s.cost, reason: 'illegal move' };
    s = r.state;
    if (isDone(p, s)) break;
  }
  if (s.cost > fuelFor(p.par)) return { ok: false, done: false, cost: s.cost, reason: 'out of fuel' };
  return { ok: true, done: isDone(p, s), cost: s.cost };
}

export function stars(cost: number, par: number): 1 | 2 | 3 {
  if (cost <= par) return 3;
  if (cost <= par + 3) return 2;
  return 1;
}

// ---------------------------------------------------------------- solving

class MinHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, val: number) {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const pi = (i - 1) >> 1;
      if (k[pi]! <= key) break;
      k[i] = k[pi]!;
      v[i] = v[pi]!;
      i = pi;
    }
    k[i] = key;
    v[i] = val;
  }
  pop(): [number, number] {
    const k = this.k, v = this.v;
    const topK = k[0]!, topV = v[0]!;
    const lk = k.pop()!, lv = v.pop()!;
    if (k.length) {
      let i = 0;
      const n = k.length;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && k[r]! < k[l]! ? r : l;
        if (k[c]! >= lk) break;
        k[i] = k[c]!;
        v[i] = v[c]!;
        i = c;
      }
      k[i] = lk;
      v[i] = lv;
    }
    return [topK, topV];
  }
}

export type Solution = { par: number; path: number[] } | null;

/** Cheapest complete route (Dijkstra over position + rider states). */
export function solve(p: Puzzle, capOverride?: number): Solution {
  const q: Puzzle = capOverride ? { ...p, cap: capOverride } : p;
  const n = q.w * q.h;
  const R = q.riders.length;
  const pow: number[] = [1];
  for (let i = 1; i <= R; i++) pow.push(pow[i - 1]! * 3);
  const goalCode = pow[R]! - 1; // all riders = 2 -> sum 2*3^i = 3^R - 1
  const enc = (pos: number, code: number) => code * n + pos;
  const dist = new Map<number, number>();
  const prev = new Map<number, number>();
  const heap = new MinHeap();
  const start = enc(q.depot, 0);
  dist.set(start, 0);
  heap.push(0, start);
  const decodeRiders = (code: number) => {
    const out: number[] = [];
    for (let i = 0; i < R; i++) out.push(Math.floor(code / pow[i]!) % 3);
    return out;
  };
  while (heap.size) {
    const [d, key] = heap.pop();
    if (d > (dist.get(key) ?? Infinity)) continue;
    const pos = key % n, code = Math.floor(key / n);
    if (pos === q.depot && code === goalCode) {
      const path: number[] = [];
      let k = key;
      while (k !== start) {
        path.push(k % n);
        k = prev.get(k)!;
      }
      path.reverse();
      return { par: d, path };
    }
    const s: PlayState = { pos, riders: decodeRiders(code), cost: d, steps: 0 };
    for (let dir = 0; dir < 4; dir++) {
      const to = stepTo(q, pos, dir);
      if (to < 0) continue;
      const r = applyMove(q, s, to)!;
      let c2 = 0;
      for (let i = 0; i < R; i++) c2 += r.state.riders[i]! * pow[i]!;
      const k2 = enc(to, c2);
      const nd = r.state.cost;
      if (nd < (dist.get(k2) ?? Infinity)) {
        dist.set(k2, nd);
        prev.set(k2, key);
        heap.push(nd, k2);
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------- daily generation

export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** All road cells reachable from `from` (forward) — or that can reach it (reverse). */
export function reach(p: Pick<Puzzle, 'w' | 'h' | 'grid'>, from: number, reverse = false): Set<number> {
  const seen = new Set<number>([from]);
  const stack = [from];
  while (stack.length) {
    const at = stack.pop()!;
    for (let d = 0; d < 4; d++) {
      let nxt: number;
      if (!reverse) nxt = stepTo(p, at, d);
      else {
        const cand = neighbour(p, at, d);
        nxt = cand >= 0 && stepTo(p, cand, (d + 2) % 4) === at ? cand : -1;
      }
      if (nxt >= 0 && !seen.has(nxt)) {
        seen.add(nxt);
        stack.push(nxt);
      }
    }
  }
  return seen;
}

export function roadCells(p: Pick<Puzzle, 'grid'>): number[] {
  const out: number[] = [];
  for (let i = 0; i < p.grid.length; i++) if (isRoad(p.grid[i])) out.push(i);
  return out;
}

/** Every road can be reached from the garage and can get back to it. */
export function stronglyConnected(p: Pick<Puzzle, 'w' | 'h' | 'grid' | 'depot'>): boolean {
  const roads = roadCells(p);
  const f = reach(p, p.depot), b = reach(p, p.depot, true);
  return roads.every((c) => f.has(c) && b.has(c));
}

function pick<T>(r: () => number, arr: T[]): T {
  return arr[Math.floor(r() * arr.length)]!;
}

function shuffle<T>(r: () => number, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

function buildCandidate(r: () => number, cfg: ThemeConfig, theme: ThemeId): Omit<Puzzle, 'key' | 'num' | 'par'> | null {
  const { w, h } = cfg;
  const n = w * h;
  const g: string[] = new Array<string>(n).fill('.');
  const depot = pick(r, [0, w - 1, n - w, n - 1, Math.floor(w / 2), n - 1 - Math.floor(w / 2)]);
  const asP = () => ({ w, h, grid: g.join(''), depot });
  // Buildings: small rectangles, kept only if the city stays connected.
  const target = Math.round(n * cfg.density);
  let blocked = 0;
  for (let tries = 0; tries < 300 && blocked < target; tries++) {
    const bw = r() < 0.5 ? 1 : 2, bh = r() < 0.5 ? 1 : 2;
    const x0 = Math.floor(r() * (w - bw + 1)), y0 = Math.floor(r() * (h - bh + 1));
    const cells: number[] = [];
    for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) cells.push(y * w + x);
    if (cells.some((c) => g[c] !== '.' || c === depot)) continue;
    const kind = theme === 'tue' && r() < 0.6 ? 'M' : r() < 0.15 ? 'T' : '#';
    for (const c of cells) g[c] = kind;
    if (!stronglyConnected(asP())) {
      for (const c of cells) g[c] = '.';
      continue;
    }
    blocked += cells.length;
  }
  // One-way streets on straight corridor cells.
  const corridor = shuffle(
    r,
    roadCells(asP()).filter((c) => {
      if (c === depot) return false;
      const P = asP();
      const up = isRoad(P.grid[neighbour(P, c, 0)] ?? ''), dn = isRoad(P.grid[neighbour(P, c, 2)] ?? '');
      const lf = isRoad(P.grid[neighbour(P, c, 3)] ?? ''), rt = isRoad(P.grid[neighbour(P, c, 1)] ?? '');
      return (up && dn && !lf && !rt) || (lf && rt && !up && !dn);
    })
  );
  let ow = 0;
  for (const c of corridor) {
    if (ow >= cfg.oneway) break;
    const P = asP();
    const vertical = isRoad(P.grid[neighbour(P, c, 0)] ?? '');
    const d = vertical ? (r() < 0.5 ? 0 : 2) : r() < 0.5 ? 1 : 3;
    g[c] = ARROWS[d]!;
    if (!stronglyConnected(asP())) {
      g[c] = ARROWS[(d + 2) % 4]!;
      if (!stronglyConnected(asP())) {
        g[c] = '.';
        continue;
      }
    }
    ow++;
  }
  if (ow < cfg.oneway) return null;
  // Mud.
  const plain = shuffle(r, roadCells(asP()).filter((c) => c !== depot && g[c] === '.'));
  for (let i = 0; i < cfg.mud && i < plain.length; i++) g[plain[i]!] = '~';
  // Stops and riders on plain road cells (not the garage, never on the same cell).
  const free = shuffle(r, roadCells(asP()).filter((c) => c !== depot && !ARROWS.includes(g[c]!)));
  if (free.length < cfg.colors + cfg.riders) return null;
  const stops = free.slice(0, cfg.colors);
  const riderCells = free.slice(cfg.colors, cfg.colors + cfg.riders);
  const colors: number[] = [];
  for (let i = 0; i < cfg.riders; i++) colors.push(i < cfg.colors ? i : Math.floor(r() * cfg.colors));
  shuffle(r, colors);
  const riders = riderCells.map((at, i) => ({ at, c: colors[i]! }));
  return { v: 1, theme, w, h, grid: g.join(''), depot, cap: cfg.cap, riders, stops };
}

export function themeForDate(key: string): Exclude<ThemeId, 'community'> {
  const d = new Date(`${key}T12:00:00Z`);
  return THEME_ORDER[d.getUTCDay()]!;
}

/**
 * The puzzle for one day. Deterministic: the same key always gives the same city.
 * Picks, among a few solvable candidates, the one where the seat limit matters most.
 */
export function generateDaily(key: string, num: number, themeOverride?: Exclude<ThemeId, 'community'>): Puzzle {
  const theme = themeOverride ?? themeForDate(key);
  const cfg = THEMES[theme];
  const r = rng(hashString(`taptap:${key}:${theme}`));
  let best: { p: Puzzle; score: number } | null = null;
  let valid = 0;
  for (let attempt = 0; attempt < 120 && valid < 8; attempt++) {
    const c = buildCandidate(r, cfg, theme);
    if (!c) continue;
    const p: Puzzle = { ...c, key, num, par: 0 };
    const sol = solve(p);
    if (!sol || sol.par < cfg.minPar || sol.par > cfg.maxPar) continue;
    const relaxed = solve(p, p.riders.length);
    const squeeze = relaxed ? sol.par - relaxed.par : 0;
    valid++;
    const mid = (cfg.minPar + cfg.maxPar) / 2;
    const score = squeeze * 3 - Math.abs(sol.par - mid) * 0.3;
    if (!best || score > best.score) best = { p: { ...p, par: sol.par }, score };
  }
  if (!best) {
    // Extremely unlikely; fall back to an easier day so there is always a puzzle.
    return generateDaily(`${key}+`, num, 'mon');
  }
  return best.p;
}

// ---------------------------------------------------------------- community maps

export type EditorMap = Omit<Puzzle, 'key' | 'num' | 'par' | 'theme' | 'v'>;

export const EDITOR_LIMITS = { minSize: 5, maxSize: 8, maxRiders: 8, maxColors: 4, minCap: 1, maxCap: 4 };

/** Checks a player-made map. Returns the par when it is valid. */
export function validateMap(m: EditorMap): { ok: true; par: number } | { ok: false; reason: string } {
  const L = EDITOR_LIMITS;
  if (!Number.isInteger(m.w) || !Number.isInteger(m.h) || m.w < L.minSize || m.h < L.minSize || m.w > L.maxSize || m.h > L.maxSize)
    return { ok: false, reason: 'Size must be 5 to 8.' };
  if (typeof m.grid !== 'string' || m.grid.length !== m.w * m.h || /[^.#TM~^>v<]/.test(m.grid))
    return { ok: false, reason: 'The map is damaged.' };
  if (!Number.isInteger(m.cap) || m.cap < L.minCap || m.cap > L.maxCap) return { ok: false, reason: 'Seats must be 1 to 4.' };
  const n = m.w * m.h;
  const inside = (c: unknown) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < n && isRoad(m.grid[c as number]);
  if (!inside(m.depot) || ARROWS.includes(m.grid[m.depot]!)) return { ok: false, reason: 'Put the garage on a plain road.' };
  if (!Array.isArray(m.riders) || m.riders.length < 1 || m.riders.length > L.maxRiders) return { ok: false, reason: 'Add 1 to 8 riders.' };
  if (!Array.isArray(m.stops) || m.stops.length < 1 || m.stops.length > L.maxColors) return { ok: false, reason: 'Add 1 to 4 stops.' };
  const used = new Set<number>([m.depot]);
  for (const s of m.stops) {
    if (!inside(s) || used.has(s)) return { ok: false, reason: 'Each stop needs its own road cell.' };
    used.add(s);
  }
  for (const rd of m.riders) {
    if (!rd || !inside(rd.at) || used.has(rd.at)) return { ok: false, reason: 'Each rider needs its own road cell.' };
    if (!Number.isInteger(rd.c) || rd.c < 0 || rd.c >= m.stops.length) return { ok: false, reason: 'A rider has no stop of their colour.' };
    used.add(rd.at);
  }
  for (let c = 0; c < m.stops.length; c++) if (!m.riders.some((rd) => rd.c === c)) return { ok: false, reason: 'Every stop needs at least one rider.' };
  const p: Puzzle = { ...m, v: 1, key: 'check', num: 0, theme: 'community', par: 0 };
  const sol = solve(p);
  if (!sol) return { ok: false, reason: 'No route can bring everyone home.' };
  if (sol.par < 6) return { ok: false, reason: 'Too short. Make the route at least 6 moves.' };
  return { ok: true, par: sol.par };
}
