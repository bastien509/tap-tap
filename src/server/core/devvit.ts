import { context, reddit, redis, realtime } from '@devvit/web/server';
import type { Deps } from './game';
import type { Kv } from './store';
import type { Platform } from '../routes/api';
import { addDays, dayKey, getPuzzle, puzzleNum } from './game';
import { THEMES, type ThemeId } from '../../shared/engine';

export const redisKv: Kv = {
  get: (k) => redis.get(k),
  set: async (k, v) => {
    await redis.set(k, v);
  },
  del: (k) => redis.del(k),
  incrBy: (k, by) => redis.incrBy(k, by),
  hGet: (k, f) => redis.hGet(k, f),
  hSet: async (k, v) => {
    await redis.hSet(k, v);
  },
  hGetAll: async (k) => (await redis.hGetAll(k)) ?? {},
  hIncrBy: (k, f, by) => redis.hIncrBy(k, f, by),
  zAdd: async (k, member, score) => {
    await redis.zAdd(k, { member, score });
  },
  zScore: (k, m) => redis.zScore(k, m),
  zRank: (k, m) => redis.zRank(k, m),
  zCard: (k) => redis.zCard(k),
  zRangeAsc: async (k, a, b) => (await redis.zRange(k, a, b, { by: 'rank' })).map((e) => ({ member: e.member, score: e.score })),
  zRangeDesc: async (k, a, b) => (await redis.zRange(k, a, b, { by: 'rank', reverse: true })).map((e) => ({ member: e.member, score: e.score })),
  expire: (k, s) => redis.expire(k, s),
};

export const devvitDeps: Deps = {
  kv: redisKv,
  now: () => new Date(),
  ident: async () => {
    const userId = context.userId;
    if (!userId) return null;
    const name = context.username ?? (await reddit.getCurrentUsername());
    return name ? { userId, name } : null;
  },
  snoovatar: async (name) => (await reddit.getSnoovatarUrl(name)) ?? undefined,
  broadcast: (ch, msg) => realtime.send(ch, msg as never),
  setFlair: async (name, text) => {
    if (!context.subredditName) return;
    await reddit.setUserFlair({ subredditName: context.subredditName, username: name, text, backgroundColor: '#F5C518', textColor: 'dark' });
  },
};

export const devvitPlatform: Platform = {
  postKey: () => (context.postData as { key?: unknown } | undefined)?.key,
  comment: async (text) => {
    if (!context.postId) throw new Error('no post');
    await reddit.submitComment({ id: context.postId, text, runAs: 'USER' });
  },
  subscribe: async () => {
    await reddit.subscribeToCurrentSubreddit();
  },
  createCommunityPost: async (id, title, author) => {
    const subredditName = context.subredditName;
    if (!subredditName) throw new Error('no subreddit');
    const post = await reddit.submitCustomPost({
      subredditName,
      title: `🛣️ Community route: ${title} (by u/${author})`,
      entry: 'default',
      postData: { key: id },
    });
    await redis.set(`post:${id}`, post.id);
    await redis.zAdd('community', { member: `${id}|${post.id}`, score: Date.now() });
    return `https://www.reddit.com/r/${subredditName}/comments/${post.id.replace('t3_', '')}`;
  },
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Before Sunday's post: pick last week's most upvoted community route. */
async function pickSundayMap(key: string): Promise<{ id: string; title: string; author: string } | null> {
  if (new Date(`${key}T12:00:00Z`).getUTCDay() !== 0) return null;
  const already = await redis.get(`sunday:${key}`);
  if (already) {
    const p = await redis.get(`pz:${already}`);
    const pz = p ? (JSON.parse(p) as { title?: string; author?: string }) : {};
    return { id: already, title: pz.title ?? 'Community route', author: pz.author ?? 'someone' };
  }
  const since = Date.parse(`${addDays(key, -7)}T00:00:00Z`);
  const entries = await redis.zRange('community', since, Date.now(), { by: 'score' });
  let best: { id: string; score: number } | null = null;
  for (const e of entries.slice(-40)) {
    const [id, postId] = e.member.split('|');
    if (!id || !postId) continue;
    try {
      const post = await reddit.getPostById(postId as `t3_${string}`);
      if (post.score >= 2 && (!best || post.score > best.score)) best = { id, score: post.score };
    } catch {
      // deleted posts are skipped
    }
  }
  if (!best) return null;
  await redis.set(`sunday:${key}`, best.id);
  const raw = await redis.get(`pz:${best.id}`);
  const pz = raw ? (JSON.parse(raw) as { title?: string; author?: string }) : {};
  return { id: best.id, title: pz.title ?? 'Community route', author: pz.author ?? 'someone' };
}

/** Creates the day's post once. Safe to call many times. */
export async function ensureDailyPost(now = new Date()): Promise<{ postId: string; created: boolean }> {
  const key = dayKey(now);
  const existing = await redis.get(`daypost:${key}`);
  if (existing) return { postId: existing, created: false };
  const lock = await redis.incrBy(`daypost-lock:${key}`, 1);
  await redis.expire(`daypost-lock:${key}`, 120);
  if (lock > 1) throw new Error('daily post is being created');
  const subredditName = context.subredditName;
  if (!subredditName) throw new Error('no subreddit');
  const sunday = await pickSundayMap(key);
  const puzzle = await getPuzzle(redisKv, key);
  const day = DAY_NAMES[new Date(`${key}T12:00:00Z`).getUTCDay()];
  const themeName = sunday ? `Community Sunday: “${sunday.title}” by u/${sunday.author}` : THEMES[(puzzle?.theme ?? 'mon') as Exclude<ThemeId, 'community'>]?.name ?? 'Daily Route';
  const post = await reddit.submitCustomPost({
    subredditName,
    title: `🚌 Tap-Tap #${puzzleNum(key)} · ${day} · ${themeName}`,
    entry: 'default',
    postData: { key },
  });
  await redis.set(`daypost:${key}`, post.id);
  return { postId: post.id, created: true };
}
