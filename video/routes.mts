// Prints the cells for the demo recordings: the best route, and a short route that fills the bus.
import { applyMove, generateDaily, isDone, rng, solve, startState, stepTo } from 'file:///C:/Users/admin/ai2pro/taptap/src/shared/engine.ts';

const key = process.argv[2]!;
const p = generateDaily(key, 1);
const best = solve(p)!.path;
let full: number[] | null = null;
const r = rng(3);
for (let tries = 0; tries < 20000 && !full; tries++) {
  let s = startState(p);
  const route: number[] = [];
  for (let i = 0; i < 14; i++) {
    const opts = [0, 1, 2, 3].map((d) => stepTo(p, s.pos, d)).filter((c) => c >= 0 && c !== route[route.length - 2]);
    if (!opts.length) break;
    const c = opts[Math.floor(r() * opts.length)]!;
    const m = applyMove(p, s, c)!;
    s = m.state;
    route.push(c);
    if (m.ev.full.length) {
      if (!full || route.length < full.length) full = route.slice();
      break;
    }
    if (isDone(p, s)) break;
  }
}
console.log(JSON.stringify({ w: p.w, h: p.h, depot: p.depot, par: p.par, best, full }));
