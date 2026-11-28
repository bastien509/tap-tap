import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMove,
  checkRoute,
  generateDaily,
  isDone,
  rng,
  solve,
  startState,
  stepTo,
  stronglyConnected,
  THEMES,
  validateMap,
  type Puzzle,
} from '../src/shared/engine.ts';

const days: string[] = [];
for (let i = 0; i < 28; i++) {
  const d = new Date(Date.UTC(2026, 11, 1 + i));
  days.push(d.toISOString().slice(0, 10));
}

test('every day is solvable, connected, deterministic and inside its par range', () => {
  for (const key of days) {
    const t0 = performance.now();
    const p = generateDaily(key, 1);
    const ms = performance.now() - t0;
    assert.ok(ms < 8000, `${key} took ${ms.toFixed(0)} ms`);
    assert.ok(stronglyConnected(p), `${key} not connected`);
    const cfg = p.theme === 'community' ? null : THEMES[p.theme];
    if (cfg) {
      assert.ok(p.par >= cfg.minPar && p.par <= cfg.maxPar, `${key} par ${p.par}`);
      assert.equal(p.riders.length, cfg.riders);
      assert.equal(p.cap, cfg.cap);
    }
    const again = generateDaily(key, 1);
    assert.deepEqual(again, p, `${key} not deterministic`);
    const sol = solve(p)!;
    assert.equal(sol.par, p.par);
    const chk = checkRoute(p, sol.path);
    assert.deepEqual(chk, { ok: true, done: true, cost: p.par });
  }
});

test('no random route beats par', () => {
  for (const key of days.slice(0, 7)) {
    const p = generateDaily(key, 1);
    const r = rng(42);
    for (let run = 0; run < 300; run++) {
      let s = startState(p);
      for (let step = 0; step < 300 && !isDone(p, s); step++) {
        const dirs = [0, 1, 2, 3].map((d) => stepTo(p, s.pos, d)).filter((c) => c >= 0);
        const nxt = dirs[Math.floor(r() * dirs.length)]!;
        s = applyMove(p, s, nxt)!.state;
      }
      if (isDone(p, s)) assert.ok(s.cost >= p.par, `${key}: random route ${s.cost} < par ${p.par}`);
    }
  }
});

test('server rejects illegal routes', () => {
  const p = generateDaily(days[3]!, 1);
  assert.equal(checkRoute(p, [p.depot + 2 * p.w]).ok, false); // jump
  assert.equal(checkRoute(p, [-1]).ok, false);
  assert.equal(checkRoute(p, [1.5]).ok, false);
  const blocked = [...p.grid].findIndex((ch) => '#TM'.includes(ch));
  assert.equal(checkRoute(p, [blocked]).ok, false);
  assert.equal(checkRoute(p, new Array(401).fill(0)).ok, false);
});

test('seats limit: a full tap-tap leaves riders waiting', () => {
  // . . . . .   garage at 0, riders red at 1 and 2, stop red at 4, cap 1
  const p: Puzzle = { v: 1, key: 't', num: 0, theme: 'community', w: 5, h: 1, grid: '.....', depot: 0, cap: 1, riders: [{ at: 1, c: 0 }, { at: 2, c: 0 }], stops: [4], par: 0 };
  let s = startState(p);
  s = applyMove(p, s, 1)!.state;
  const r = applyMove(p, s, 2)!;
  assert.deepEqual(r.ev.full, [1]);
  assert.deepEqual(r.state.riders, [1, 0]);
  assert.equal(solve(p)!.par, 12); // 0->4 drops one, back to 2, to 4, home
});

test('one-way and mud rules', () => {
  const p: Puzzle = { v: 1, key: 't', num: 0, theme: 'community', w: 3, h: 1, grid: '.>~', depot: 0, cap: 1, riders: [], stops: [], par: 0 };
  assert.equal(stepTo(p, 0, 1), 1);
  assert.equal(stepTo(p, 2, 3), -1); // cannot go left into a right arrow
  const s = applyMove(p, applyMove(p, startState(p), 1)!.state, 2)!.state;
  assert.equal(s.cost, 3); // road 1 + mud 2
});

test('community map validation', () => {
  const ok = validateMap({ w: 5, h: 5, grid: '.........................', depot: 0, cap: 1, riders: [{ at: 24, c: 0 }, { at: 4, c: 1 }], stops: [20, 12] });
  assert.equal(ok.ok, true);
  assert.equal(validateMap({ w: 5, h: 5, grid: 'x'.repeat(25), depot: 0, cap: 1, riders: [], stops: [] }).ok, false);
  assert.equal(validateMap({ w: 5, h: 5, grid: '.'.repeat(25), depot: 0, cap: 1, riders: [{ at: 1, c: 0 }], stops: [2] }).ok, false); // too short
  // walled-off rider
  const g = '..#..' + '..#..' + '###..' + '.....' + '.....';
  assert.equal(validateMap({ w: 5, h: 5, grid: g, depot: 24, cap: 1, riders: [{ at: 0, c: 0 }], stops: [20] }).ok, false);
});

test('fuel: par always fits, and a route that burns the whole tank is refused', async () => {
  const { fuelFor } = await import('../src/shared/engine.ts');
  for (const key of days.slice(0, 7)) {
    const p = generateDaily(key, 1);
    assert.ok(fuelFor(p.par) >= p.par + 4);
    assert.equal(checkRoute(p, solve(p)!.path).ok, true);
  }
  // Long detour: drive back and forth until the tank is empty.
  const p: Puzzle = { v: 1, key: 't', num: 0, theme: 'community', w: 5, h: 1, grid: '.....', depot: 0, cap: 1, riders: [{ at: 4, c: 0 }], stops: [2], par: 6 };
  const tank = fuelFor(p.par); // 10
  const wasteful = [1, 0, 1, 0, 1, 0, 1, 2, 3, 4, 3, 2, 1, 0];
  assert.ok(wasteful.length > tank);
  const r = checkRoute(p, wasteful);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'out of fuel');
  assert.equal(checkRoute(p, [1, 2, 3, 4, 3, 2, 1, 0]).ok, true); // 8 moves, inside the tank
});
