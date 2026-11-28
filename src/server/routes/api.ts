import { Hono } from 'hono';
import type { FinishRequest, EditorSubmitRequest, EditorSubmitResponse, ShareResponse } from '../../shared/api';
import { buildState, finish, GameError, getPuzzle, markDriver, markStall, resolveKey, saveCommunityMap, shareText, type Deps } from '../core/game';

/** Extra platform actions that only exist on Reddit (comments, posts, subscribing). */
export type Platform = {
  postKey: () => unknown;
  comment: (text: string) => Promise<void>;
  subscribe: () => Promise<void>;
  createCommunityPost: (id: string, title: string, author: string) => Promise<string>;
};

export function makeApi(deps: Deps, platform: Platform): Hono {
  const api = new Hono();

  const load = async () => {
    const key = resolveKey(platform.postKey(), deps.now());
    const puzzle = await getPuzzle(deps.kv, key);
    if (!puzzle) throw new GameError(404, 'This route is not on the map any more.');
    return { key, puzzle };
  };

  const fail = (e: unknown) => {
    if (e instanceof GameError) return { status: e.status, body: { ok: false, message: e.message } };
    console.error(e);
    return { status: 400 as const, body: { ok: false, message: 'Something went wrong. Please try again.' } };
  };

  api.get('/state', async (c) => {
    try {
      const { key, puzzle } = await load();
      const who = await deps.ident();
      await markDriver(deps, key, who);
      return c.json(await buildState(deps, key, puzzle, who));
    } catch (e) {
      const f = fail(e);
      return c.json(f.body, f.status);
    }
  });

  api.post('/finish', async (c) => {
    try {
      const { key, puzzle } = await load();
      const body = await c.req.json<FinishRequest>();
      return c.json(await finish(deps, key, puzzle, body));
    } catch (e) {
      const f = fail(e);
      return c.json(f.body, f.status);
    }
  });

  api.post('/stall', async (c) => {
    try {
      const { key } = await load();
      const stalls = await markStall(deps, key, await deps.ident());
      return c.json({ ok: true, stalls });
    } catch (e) {
      const f = fail(e);
      return c.json(f.body, f.status);
    }
  });

  api.post('/share', async (c) => {
    try {
      const { key, puzzle } = await load();
      const who = await deps.ident();
      if (!who) return c.json<ShareResponse>({ ok: false, message: 'Log in to share.' }, 401);
      const state = await buildState(deps, key, puzzle, who);
      const r = state.me.result;
      if (!r) return c.json<ShareResponse>({ ok: false, message: 'Finish the route first.' }, 400);
      const done = await deps.kv.hIncrBy(`d:${key}:shared`, who.userId, 1);
      if (done > 1) return c.json<ShareResponse>({ ok: false, message: 'You already shared this result.' }, 400);
      await platform.comment(shareText(puzzle, r, state.me.streak, state.me.title));
      return c.json<ShareResponse>({ ok: true, message: 'Shared in the comments!' });
    } catch (e) {
      const f = fail(e);
      return c.json(f.body, f.status);
    }
  });

  api.post('/subscribe', async (c) => {
    try {
      await platform.subscribe();
      return c.json<ShareResponse>({ ok: true, message: 'Joined! See you tomorrow.' });
    } catch (e) {
      const f = fail(e);
      return c.json(f.body, f.status);
    }
  });

  api.post('/maps', async (c) => {
    try {
      const who = await deps.ident();
      if (!who) return c.json<EditorSubmitResponse>({ ok: false, message: 'Log in to share a route.' }, 401);
      const body = await c.req.json<EditorSubmitRequest>();
      const { id, puzzle } = await saveCommunityMap(deps, body?.title, body?.map, who);
      const postUrl = await platform.createCommunityPost(id, puzzle.title ?? 'Community route', who.name);
      return c.json<EditorSubmitResponse>({ ok: true, message: 'Your route is live!', par: puzzle.par, postUrl });
    } catch (e) {
      const f = fail(e);
      return c.json(f.body, f.status);
    }
  });

  return api;
}
