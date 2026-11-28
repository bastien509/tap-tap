import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryKv } from '../src/server/core/store';
import { addDays, buildState, finish, GameError, getPuzzle, resolveKey, saveCommunityMap, shareText, type Deps, type Ident } from '../src/server/core/game';
import { solve } from '../src/shared/engine';

function setup(day: string) {
  const kv = memoryKv();
  let who: Ident | null = { userId: 't2_a', name: 'alice' };
  let today = day;
  const flairs: string[] = [];
  const deps: Deps = {
    kv,
    now: () => new Date(`${today}T10:00:00Z`),
    ident: async () => who,
    snoovatar: async () => undefined,
    broadcast: async () => {},
    setFlair: async (_n, t) => {
      flairs.push(t);
    },
  };
  return {
    deps,
    flairs,
    as: (w: Ident | null) => (who = w),
    setDay: (d: string) => (today = d),
  };
}

test('a finished route is scored by the server, and only the first one counts', async () => {
  const t = setup('2026-12-01');
  const key = '2026-12-01';
  const p = (await getPuzzle(t.deps.kv, key))!;
  const best = solve(p)!.path;
  const r1 = await finish(t.deps, key, p, { route: best, seconds: 42 });
  assert.equal(r1.firstFinish, true);
  assert.equal(r1.me.result!.cost, p.par);
  assert.equal(r1.me.result!.stars, 3);
  assert.equal(r1.stats.plays, 1);
  assert.equal(r1.stats.rank, 1);
  assert.ok(r1.stats.heat && Object.keys(r1.stats.heat).length > 0);
  // A second (practice) run does not change the board.
  const r2 = await finish(t.deps, key, p, { route: best, seconds: 1 });
  assert.equal(r2.firstFinish, false);
  assert.equal(r2.stats.plays, 1);
  assert.equal(r2.me.result!.seconds, 42);
});

test('the server refuses routes that cheat', async () => {
  const t = setup('2026-12-01');
  const key = '2026-12-01';
  const p = (await getPuzzle(t.deps.kv, key))!;
  const best = solve(p)!.path;
  await assert.rejects(finish(t.deps, key, p, { route: best.slice(0, -1), seconds: 1 }), GameError); // not home
  await assert.rejects(finish(t.deps, key, p, { route: [p.depot + 2], seconds: 1 }), GameError); // teleport
  await assert.rejects(finish(t.deps, key, p, { route: 'x' as unknown as number[], seconds: 1 }), GameError);
  const st = await buildState(t.deps, key, p, { userId: 't2_a', name: 'alice' });
  assert.equal(st.stats.plays, 0);
  assert.equal(st.stats.heat, null); // no spoilers before you finish
});

test('streaks grow on consecutive days and reset after a gap', async () => {
  const t = setup('2026-12-01');
  const play = async (day: string) => {
    t.setDay(day);
    const p = (await getPuzzle(t.deps.kv, day))!;
    return finish(t.deps, day, p, { route: solve(p)!.path, seconds: 10 });
  };
  assert.equal((await play('2026-12-01')).me.streak, 1);
  assert.equal((await play('2026-12-02')).me.streak, 2);
  assert.equal((await play('2026-12-03')).me.streak, 3);
  assert.equal((await play('2026-12-05')).me.streak, 1);
  assert.match(t.flairs.at(-1)!, /Driver/); // 4 perfect routes -> Driver
  // Playing an old day later never adds to the streak.
  t.setDay('2026-12-06');
  const old = (await getPuzzle(t.deps.kv, '2026-12-04'))!;
  const r = await finish(t.deps, '2026-12-04', old, { route: solve(old)!.path, seconds: 5 });
  assert.equal(r.me.streak, 1);
});

test('logged-out players see their result but nothing is saved', async () => {
  const t = setup('2026-12-01');
  t.as(null);
  const key = '2026-12-01';
  const p = (await getPuzzle(t.deps.kv, key))!;
  const r = await finish(t.deps, key, p, { route: solve(p)!.path, seconds: 3 });
  assert.equal(r.firstFinish, false);
  assert.equal(r.me.result!.cost, p.par);
  assert.equal(r.stats.plays, 0);
});

test('post keys: future days and junk fall back to today', () => {
  const now = new Date('2026-12-02T08:00:00Z');
  assert.equal(resolveKey('2026-12-01', now), '2026-12-01');
  assert.equal(resolveKey('2026-12-09', now), '2026-12-02');
  assert.equal(resolveKey('../etc', now), '2026-12-02');
  assert.equal(resolveKey(undefined, now), '2026-12-02');
  assert.equal(resolveKey('c-abc12345', now), 'c-abc12345');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('community maps: validated on the server, one per player per day', async () => {
  const t = setup('2026-12-01');
  const who = { userId: 't2_b', name: 'bob' };
  const map = { w: 5, h: 5, grid: '.'.repeat(25), depot: 0, cap: 1, riders: [{ at: 24, c: 0 }, { at: 4, c: 1 }], stops: [20, 12] };
  const { id, puzzle } = await saveCommunityMap(t.deps, '  Rush hour  ', map, who);
  assert.match(id, /^c-[a-z0-9]+$/);
  assert.equal(puzzle.title, 'Rush hour');
  assert.equal(puzzle.author, 'bob');
  assert.equal(puzzle.par, solve(puzzle)!.par);
  await assert.rejects(saveCommunityMap(t.deps, 'Again', map, who), /already shared/);
  await assert.rejects(saveCommunityMap(t.deps, 'Bad', { ...map, grid: 'z'.repeat(25) }, { userId: 't2_c', name: 'c' }), /damaged/);
  await assert.rejects(saveCommunityMap(t.deps, 'x', map, { userId: 't2_d', name: 'd' }), /name/);
  const text = shareText(puzzle, { cost: puzzle.par, stars: 3, route: [], seconds: 1 }, 1, 'Passenger');
  assert.match(text, /Community route “Rush hour”/);
});
