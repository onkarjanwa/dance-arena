import { randomUUID } from 'node:crypto';
import { RULES_VERSION, RUN_MS, isCharId } from '@dance-arena/core/danceoff';
import { isGeneratedName } from '@dance-arena/core/names';
import { dayKey, weekKey } from '@dance-arena/core/profile';
import { replayRun } from '@dance-arena/core/replay';
import { createChallenge, verifySolution, type Challenge, type Solution } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/sha';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { adminPage } from './admin-page';
import type { Config } from './config';
import { checkPassword, dailySeed, ipHash, randomSeed, signRun, verifyRun } from './crypto';
import type { BoardId, ScoreStore } from './store';

export interface Deps {
  store: ScoreStore;
  config: Config;
  now?: () => number;
  /** Client IP for the request (from the socket, or the proxy header when trusted). */
  ip: (c: Context) => string;
}

const PLAYER_ID = /^[a-z0-9]{16,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const WEEK = /^\d{4}-W\d{2}$/;
/** Elapsed time a run needs on the server clock before it may be submitted. */
export const MIN_RUN_MS = RUN_MS - 1_000;
/** Run tokens expire this long after the run starts (spec FR32). */
export const MAX_RUN_MS = 3 * 60_000;
export const REPORTS_TO_HIDE = 3;
export const BOARD_SIZE = 100;
export const BOARD_CACHE_MS = 30_000;
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY_MS = 24 * HOUR;

export const LIMITS = {
  challengePerIpPerMin: 30,
  runsPerPlayerPerHour: 20,
  runsPerIpPerHour: 60,
  errorsPerIpPerHour: 20,
  reportsPerPlayerPerDay: 20,
  adminFailsPerIp: 10,
} as const;

export function createApp(deps: Deps) {
  const { store, config } = deps;
  const now = deps.now ?? Date.now;
  const app = new Hono();
  const usedChallenges = new Map<string, number>();
  const boardCache = new Map<string, { at: number; body: unknown }>();

  const limited = async (key: string, max: number, windowMs: number): Promise<boolean> => {
    const t = now();
    const bucket = Math.floor(t / windowMs);
    const n = await store.bump(`rl:${key}:${bucket}`, (bucket + 1) * windowMs + 1);
    return n > max;
  };
  const stat = (name: string) => {
    const day = dayKey(now());
    return store.bump(`stat:${day}:${name}`, now() + 90 * DAY_MS).catch(() => 0);
  };
  const hashedIp = (c: Context) => ipHash(config.ipSalt, dayKey(now()), deps.ip(c));
  const err = (c: Context, status: 400 | 401 | 403 | 404 | 409 | 410 | 413 | 422 | 429 | 503, error: string, extra: object = {}) =>
    c.json({ error, ...extra }, status);

  app.use('/api/*', async (c, next) => {
    await next();
    c.header('Cache-Control', c.res.headers.get('Cache-Control') ?? 'no-store');
  });
  app.use('/api/*', bodyLimit({ maxSize: 96 * 1024, onError: (c) => err(c, 413, 'too-large') }));

  app.onError((e, c) => {
    console.error(e);
    return c.json({ error: 'server' }, 500);
  });

  // ---------- health and config ----------
  app.get('/api/health', async (c) => {
    const db = await store.ping();
    return c.json({ ok: db, db, rules: RULES_VERSION }, db ? 200 : 503);
  });
  app.get('/api/config', (c) => c.json({ gaId: config.gaId, rules: RULES_VERSION, leaderboard: true }));

  // ---------- bot check (decision D-027) ----------
  app.get('/api/challenge', async (c) => {
    if (await limited(`ch:${hashedIp(c)}`, LIMITS.challengePerIpPerMin, MIN)) return err(c, 429, 'slow-down');
    const challenge = await createChallenge({
      algorithm: 'SHA-256',
      cost: 1,
      counter: Math.floor(Math.random() * config.altchaMaxNumber * 0.75) + Math.floor(config.altchaMaxNumber * 0.25),
      deriveKey,
      // Expiry rides in the signed data and is checked against the app clock in checkAltcha;
      // altcha-lib's own expiresAt is judged by the wall clock, which the app does not use.
      data: { exp: Math.floor((now() + 5 * MIN) / 1000) },
      hmacSignatureSecret: config.altchaSecret,
      hmacKeySignatureSecret: config.altchaKeySecret,
    });
    return c.json(challenge);
  });

  const checkAltcha = async (payload: unknown): Promise<boolean> => {
    if (!payload || typeof payload !== 'object') return false;
    const { challenge, solution } = payload as { challenge?: Challenge; solution?: Solution };
    if (!challenge?.signature || !solution) return false;
    if (usedChallenges.has(challenge.signature)) return false;
    // Claim the challenge before any await, so parallel requests with the same solution can't all pass.
    usedChallenges.set(challenge.signature, now() + 10 * MIN);
    const ok = await verifyAltcha(challenge, solution);
    if (!ok) usedChallenges.delete(challenge.signature);
    const t = now();
    if (usedChallenges.size > 5_000) for (const [k, exp] of usedChallenges) if (exp < t) usedChallenges.delete(k);
    return ok;
  };
  const verifyAltcha = async (challenge: Challenge, solution: Solution): Promise<boolean> => {
    try {
      const res = await verifySolution({ challenge, solution, deriveKey, hmacSignatureSecret: config.altchaSecret, hmacKeySignatureSecret: config.altchaKeySecret });
      if (!res.verified) return false;
      // The signature covers data.exp, so a client cannot extend it.
      const exp = Number(challenge.parameters.data?.exp);
      if (!Number.isFinite(exp) || exp * 1000 < now()) return false;
    } catch {
      return false;
    }
    return true;
  };

  // ---------- runs (spec FR29) ----------
  app.post('/api/runs', async (c) => {
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return err(c, 400, 'bad-request');
    const { mode, playerId, altcha } = body;
    if ((mode !== 'random' && mode !== 'daily') || typeof playerId !== 'string' || !PLAYER_ID.test(playerId)) return err(c, 400, 'bad-request');
    const ip = hashedIp(c);
    if (await limited(`run:p:${playerId}`, LIMITS.runsPerPlayerPerHour, HOUR) || await limited(`run:ip:${ip}`, LIMITS.runsPerIpPerHour, HOUR)) {
      return err(c, 429, 'slow-down');
    }
    if (!(await checkAltcha(altcha))) return err(c, 403, 'bot-check');
    if (await store.isBanned(playerId)) return err(c, 403, 'banned');
    const t = now();
    const day = dayKey(t);
    if (mode === 'daily' && (await store.hasDailyRun(playerId, day))) return err(c, 409, 'daily-used', { day });
    const seed = mode === 'daily' ? dailySeed(config.dailySeedSecret, day) : randomSeed();
    const runId = randomUUID();
    if (!(await store.createRun({ id: runId, playerId, mode, day, week: weekKey(t), seed, startedAt: t, status: 'started', ipHash: ip }))) {
      return err(c, 409, 'daily-used', { day });
    }
    await stat('runs_started');
    const token = signRun(config.runTokenSecret, { runId, seed, mode, day, playerId, startedAt: t });
    return c.json({ runId, token, seed, mode, day, rules: RULES_VERSION, startedAt: t, minMs: MIN_RUN_MS, maxMs: MAX_RUN_MS });
  });

  app.post('/api/runs/:id/submit', async (c) => {
    const id = c.req.param('id');
    if (!UUID.test(id)) return err(c, 404, 'no-run');
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return err(c, 400, 'bad-request');
    const { token, playerId, name, header, events, score } = body;
    const run = await store.getRun(id);
    if (!run) return err(c, 404, 'no-run');
    if (typeof token !== 'string' || playerId !== run.playerId ||
      !verifyRun(config.runTokenSecret, { runId: run.id, seed: run.seed, mode: run.mode, day: run.day, playerId: run.playerId, startedAt: run.startedAt }, token)) {
      return err(c, 403, 'bad-token');
    }
    if (run.status !== 'started') return err(c, 409, 'already-submitted');
    const elapsed = now() - run.startedAt;
    const fail = async (reason: string, status: 410 | 422 | 400 = 422) => {
      await store.finishRun(run.id, 'rejected', reason, null);
      await stat('runs_rejected');
      return err(c, status, reason);
    };
    if (elapsed > MAX_RUN_MS) return fail('expired', 410);
    if (elapsed < MIN_RUN_MS) return fail('too-soon');
    if (!isGeneratedName(name)) return fail('bad-name', 400);
    if (typeof score !== 'number' || !Number.isInteger(score) || score < 0) return fail('bad-score', 400);
    if (!header || typeof header !== 'object' || !isCharId((header as { char?: unknown }).char)) return fail('bad-header', 400);

    const res = replayRun(header, events, score, run.seed);
    if (!res.ok) return fail(res.reason ?? 'rejected');
    const held = res.hold === true;
    if (!(await store.finishRun(run.id, held ? 'held' : 'accepted', res.holdReason ?? null, res.score))) return err(c, 409, 'already-submitted');
    await store.addScore({ runId: run.id, playerId: run.playerId, name, mode: run.mode, day: run.day, week: run.week, score: res.score, createdAt: now(), hidden: false, held });
    await stat(held ? 'runs_held' : 'runs_accepted');
    boardCache.clear();

    const board: BoardId = run.mode === 'daily' ? 'daily' : 'weekly';
    const key = run.mode === 'daily' ? run.day : run.week;
    const mine = await store.rankOf({ board, key }, run.playerId);
    const all = run.mode === 'random' ? await store.rankOf({ board: 'all', key: '' }, run.playerId) : null;
    return c.json({ status: held ? 'held' : 'accepted', score: res.score, board, key, rank: mine?.rank ?? null, best: mine?.score ?? null, allTimeRank: all?.rank ?? null });
  });

  // ---------- boards (spec FR28) ----------
  app.get('/api/boards/:board', async (c) => {
    const board = c.req.param('board') as BoardId;
    if (board !== 'daily' && board !== 'weekly' && board !== 'all') return err(c, 404, 'no-board');
    const t = now();
    const qKey = c.req.query('key');
    const key = board === 'daily' ? (qKey && DAY.test(qKey) ? qKey : dayKey(t)) : board === 'weekly' ? (qKey && WEEK.test(qKey) ? qKey : weekKey(t)) : '';
    const player = c.req.query('player');
    const cacheKey = `${board}:${key}`;
    let cached = boardCache.get(cacheKey);
    if (!cached || t - cached.at > BOARD_CACHE_MS) {
      const entries = await store.board({ board, key, limit: BOARD_SIZE });
      cached = { at: t, body: entries };
      boardCache.set(cacheKey, cached);
    }
    const entries = cached.body as Awaited<ReturnType<ScoreStore['board']>>;
    const me = player && PLAYER_ID.test(player) ? await store.rankOf({ board, key }, player) : null;
    return c.json({
      board, key,
      entries: entries.map((e) => ({ id: e.id, rank: e.rank, name: e.name, score: e.score, me: e.playerId === player })),
      me: me ? { id: me.id, rank: me.rank, name: me.name, score: me.score } : null,
    });
  });

  // ---------- moderation (spec FR33) ----------
  app.post('/api/reports', async (c) => {
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    const scoreId = Number(body?.scoreId);
    const playerId = body?.playerId;
    if (!Number.isInteger(scoreId) || scoreId <= 0 || typeof playerId !== 'string' || !PLAYER_ID.test(playerId)) return err(c, 400, 'bad-request');
    const ip = hashedIp(c);
    if (await limited(`rep:${playerId}`, LIMITS.reportsPerPlayerPerDay, DAY_MS) || await limited(`rep:ip:${ip}`, LIMITS.reportsPerPlayerPerDay, DAY_MS)) {
      return err(c, 429, 'slow-down');
    }
    const s = await store.getScore(scoreId);
    if (!s) return err(c, 404, 'no-score');
    if (s.playerId === playerId) return c.json({ ok: true });
    // Count distinct reporting IPs, not player ids, which a script can make up for free.
    const n = await store.report(scoreId, ip);
    if (n >= REPORTS_TO_HIDE && !s.hidden) {
      await store.setHidden(scoreId, true);
      boardCache.clear();
    }
    return c.json({ ok: true });
  });

  // ---------- client errors (spec FR40) ----------
  app.post('/api/errors', async (c) => {
    if (await limited(`err:${hashedIp(c)}`, LIMITS.errorsPerIpPerHour, HOUR)) return c.json({ ok: true });
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    const s = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
    const message = s(body?.message, 500);
    if (!message) return err(c, 400, 'bad-request');
    await store.logError({ message, stack: s(body?.stack, 4000), url: s(body?.url, 300), ua: s(c.req.header('user-agent'), 300) });
    return c.json({ ok: true });
  });

  // ---------- admin (spec FR34) ----------
  type AdminCheck = 'ok' | 'denied' | 'locked' | 'off';
  const adminCheck = async (c: Context): Promise<AdminCheck> => {
    if (!config.adminPasswordHash) return 'off';
    const window = 15 * MIN;
    const key = `rl:adm:${hashedIp(c)}:${Math.floor(now() / window)}`;
    const fails = (await store.counters(key))[key] ?? 0;
    if (fails >= LIMITS.adminFailsPerIp) return 'locked';
    const auth = c.req.header('authorization') ?? '';
    if (!auth.startsWith('Basic ')) return 'denied';
    const [user, ...rest] = Buffer.from(auth.slice(6), 'base64').toString().split(':');
    if (user === 'admin' && checkPassword(config.adminPasswordHash, rest.join(':'))) return 'ok';
    await store.bump(key, (Math.floor(now() / window) + 1) * window + 1);
    return 'denied';
  };
  const needAdmin = async (c: Context): Promise<Response | null> => {
    const r = await adminCheck(c);
    if (r === 'ok') return null;
    if (r === 'off') return c.notFound();
    if (r === 'locked') return c.text('Too many tries. Wait 15 minutes.', 429);
    c.header('WWW-Authenticate', 'Basic realm="Dance Arena admin", charset="UTF-8"');
    return c.text('Admin login needed', 401);
  };
  app.use('/admin', async (c, next) => (await needAdmin(c)) ?? next());
  app.use('/api/admin/*', async (c, next) => (await needAdmin(c)) ?? next());
  // Browsers resend Basic credentials on cross-site form posts. A custom header can't be sent
  // cross-site without a CORS preflight (which this API never grants), so require one on writes.
  app.use('/api/admin/*', async (c, next) => {
    if (c.req.method === 'GET') return next();
    const site = c.req.header('sec-fetch-site');
    if (c.req.header('x-admin-action') !== '1' || (site && site !== 'same-origin')) return err(c, 403, 'cross-site');
    return next();
  });
  app.get('/admin', (c) => {
    const nonce = randomUUID().replace(/-/g, '');
    c.header('Content-Security-Policy', `default-src 'self'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; frame-ancestors 'none'`);
    c.header('Cache-Control', 'no-store');
    return c.html(adminPage(nonce));
  });
  app.get('/api/admin/overview', async (c) => {
    const [held, reported, errors, stats] = await Promise.all([store.listHeld(50), store.listReported(50), store.recentErrors(30), store.counters('stat:')]);
    return c.json({ held, reported, errors, stats });
  });
  const scoreAction = (fn: (id: number) => Promise<void>) => async (c: Context) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id <= 0) return err(c, 400, 'bad-request');
    await fn(id);
    boardCache.clear();
    return c.json({ ok: true });
  };
  app.post('/api/admin/scores/:id/hide', scoreAction((id) => store.setHidden(id, true)));
  app.post('/api/admin/scores/:id/show', scoreAction((id) => store.setHidden(id, false)));
  app.post('/api/admin/scores/:id/approve', scoreAction((id) => store.approveHeld(id)));
  const playerAction = (banned: boolean) => async (c: Context) => {
    const id = c.req.param('id') ?? '';
    if (!PLAYER_ID.test(id)) return err(c, 400, 'bad-request');
    await store.setBanned(id, banned);
    boardCache.clear();
    return c.json({ ok: true });
  };
  app.post('/api/admin/players/:id/ban', playerAction(true));
  app.post('/api/admin/players/:id/unban', playerAction(false));

  app.all('/api/*', (c) => err(c, 404, 'not-found'));
  return app;
}
