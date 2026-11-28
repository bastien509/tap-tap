// Local test server. NOT deployed. Runs the real game API with in-memory
// storage and a fake identity so the UI can be tested without Reddit.
//   node dist-mock/mock-server.mjs   ->  http://localhost:8787/splash.html?mock
// Query options: ?mock&user=alice  &day=2026-12-02  &anon=1  &fake=40
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { Hono } from 'hono';
import { makeApi } from '../src/server/routes/api';
import { memoryKv } from '../src/server/core/store';
import { finish, getPuzzle, type Deps } from '../src/server/core/game';
import { applyMove, solve, startState, stepTo, isDone, rng, type Puzzle } from '../src/shared/engine';

const kv = memoryKv();
let req: URL = new URL('http://x/');
const dayParam = () => req.searchParams.get('day');
const now = () => (dayParam() ? new Date(`${dayParam()}T15:00:00Z`) : new Date());
const userName = () => req.searchParams.get('user') ?? 'you';

const deps: Deps = {
  kv,
  now,
  ident: async () => (req.searchParams.get('anon') ? null : { userId: `t2_${userName()}`, name: userName() }),
  snoovatar: async () => undefined,
  broadcast: async () => {},
  setFlair: async (n, t) => console.log(`[flair] ${n}: ${t}`),
};
const posts: string[] = [];
const app = new Hono();
app.route(
  '/api',
  makeApi(deps, {
    postKey: () => req.searchParams.get('key') ?? undefined,
    comment: async (t) => console.log(`[comment as ${userName()}]\n${t}`),
    subscribe: async () => console.log('[subscribe]'),
    createCommunityPost: async (id, title, author) => {
      posts.push(id);
      console.log(`[post] ${title} by ${author} -> ${id}`);
      return `http://localhost:8787/splash.html?mock&key=${id}`;
    },
  })
);

/** Fake drivers so the heat map and histogram are not empty. */
const seeded = new Set<string>();
async function seed(key: string, p: Puzzle, n: number) {
  if (seeded.has(key)) return;
  seeded.add(key);
  const best = solve(p)!.path;
  const r = rng(7);
  const keep = req;
  for (let i = 0; i < n; i++) {
    let s = startState(p);
    const route: number[] = [];
    let k = 0;
    // Follow the best route, with random detours for most drivers.
    while (!isDone(p, s) && route.length < 300) {
      if (r() < 0.12 && i % 5 !== 0) {
        const dirs = [0, 1, 2, 3].map((d) => stepTo(p, s.pos, d)).filter((c) => c >= 0);
        const c = dirs[Math.floor(r() * dirs.length)]!;
        s = applyMove(p, s, c)!.state;
        route.push(c);
        // Detour one street, then come back to the best route.
        const prev = route.length > 1 ? route[route.length - 2]! : p.depot;
        const mv = applyMove(p, s, prev);
        if (mv) {
          s = mv.state;
          route.push(prev);
        }
        continue;
      }
      const c = best[k++];
      if (c === undefined) break;
      const mv = applyMove(p, s, c);
      if (!mv) break;
      s = mv.state;
      route.push(c);
    }
    if (!isDone(p, s)) continue;
    req = new URL(`http://x/?user=driver${i}`);
    try {
      await finish(deps, key, p, { route, seconds: 30 + Math.floor(r() * 200) });
    } catch {
      /* skip */
    }
  }
  req = keep;
}

const ROOT = normalize(join(import.meta.dirname, '..', 'dist', 'client'));
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.map': 'application/json', '.png': 'image/png' };

createServer(async (inReq, res) => {
  const url = new URL(inReq.url ?? '/', 'http://localhost:8787');
  if (url.pathname.startsWith('/api/')) {
    req = url;
    const fake = Number(url.searchParams.get('fake') ?? 40);
    if (fake > 0) {
      const key = url.searchParams.get('key') ?? (dayParam() ?? new Date().toISOString().slice(0, 10));
      const p = await getPuzzle(kv, key);
      if (p) await seed(key, p, fake);
      req = url;
    }
    const chunks: Buffer[] = [];
    for await (const c of inReq) chunks.push(c as Buffer);
    const r = await app.fetch(new Request(`http://localhost${url.pathname.replace(/^\/api/, '/api')}`, { method: inReq.method, headers: { 'content-type': 'application/json' }, body: inReq.method === 'POST' ? Buffer.concat(chunks) : null }));
    res.writeHead(r.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  const path = normalize(join(ROOT, url.pathname === '/' ? 'splash.html' : decodeURIComponent(url.pathname)));
  if (!path.startsWith(ROOT)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(8787, () => console.log('mock server http://localhost:8787/splash.html?mock'));
