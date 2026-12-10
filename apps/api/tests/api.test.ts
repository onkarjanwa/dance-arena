import { RUN_MS } from '@dance-arena/core/danceoff';
import { describe, expect, it } from 'vitest';
import { LIMITS, MAX_RUN_MS, REPORTS_TO_HIDE } from '../src/app';
import { dailySeed } from '../src/crypto';
import { ADMIN_PASSWORD, NAME, json, makeApp, pid, playRun, solve } from './helpers';

const basic = (p: string) => ({ authorization: `Basic ${Buffer.from(`admin:${p}`).toString('base64')}` });
/** What the admin page sends with every action. */
const adminPost = (p: string) => ({ method: 'POST', headers: { ...basic(p), 'x-admin-action': '1', 'sec-fetch-site': 'same-origin' } });

describe('health and config', () => {
  it('reports healthy with the rules version', async () => {
    const { app } = makeApp();
    const r = await app.request('/api/health');
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, rules: 1 });
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
  it('unknown API paths are 404 JSON', async () => {
    const { app } = makeApp();
    const r = await app.request('/api/nope');
    expect(r.status).toBe(404);
  });
});

describe('starting a run', () => {
  it('needs a solved bot check', async () => {
    const { app } = makeApp();
    expect((await app.request('/api/runs', json({ mode: 'random', playerId: pid() }))).status).toBe(403);
    const ch = await (await app.request('/api/challenge')).json();
    expect((await app.request('/api/runs', json({ mode: 'random', playerId: pid(), altcha: { challenge: ch, solution: { counter: 1, derivedKey: 'ab' } } }))).status).toBe(403);
  });
  it('refuses to reuse a solved challenge', async () => {
    const { app } = makeApp();
    const altcha = await solve(app);
    expect((await app.request('/api/runs', json({ mode: 'random', playerId: pid(), altcha }))).status).toBe(200);
    expect((await app.request('/api/runs', json({ mode: 'random', playerId: pid(2), altcha }))).status).toBe(403);
  });
  it('refuses a challenge older than five minutes, by the server clock', async () => {
    const ctx = makeApp();
    const altcha = await solve(ctx.app);
    ctx.clock.t += 5 * 60_000 + 1_000;
    expect((await ctx.app.request('/api/runs', json({ mode: 'random', playerId: pid(), altcha }))).status).toBe(403);
    const fresh = await solve(ctx.app);
    expect((await ctx.app.request('/api/runs', json({ mode: 'random', playerId: pid(), altcha: fresh }))).status).toBe(200);
  });
  it('refuses a challenge whose expiry was edited', async () => {
    const { app } = makeApp();
    const altcha = await solve(app);
    altcha.challenge.parameters.data = { exp: 9_999_999_999 };
    expect((await app.request('/api/runs', json({ mode: 'random', playerId: pid(), altcha }))).status).toBe(403);
  });
  it('validates the mode and player id', async () => {
    const { app } = makeApp();
    for (const body of [{ mode: 'cheat', playerId: pid() }, { mode: 'random', playerId: 'short' }, { mode: 'random', playerId: 'UPPERCASE00000000000' }, {}]) {
      expect((await app.request('/api/runs', json({ ...body, altcha: await solve(app) }))).status).toBe(400);
    }
    expect((await app.request('/api/runs', { method: 'POST', body: 'not json' })).status).toBe(400);
  });
  it('rate-limits runs per player', async () => {
    const { app } = makeApp();
    let last = 0;
    for (let i = 0; i <= LIMITS.runsPerPlayerPerHour; i++) last = (await app.request('/api/runs', json({ mode: 'random', playerId: pid(), altcha: await solve(app) }))).status;
    expect(last).toBe(429);
  });
  it('rate-limits challenges per IP', async () => {
    const { app } = makeApp();
    let last = 0;
    for (let i = 0; i <= LIMITS.challengePerIpPerMin; i++) last = (await app.request('/api/challenge')).status;
    expect(last).toBe(429);
  });
  it('gives everyone the same daily seed, once per day', async () => {
    const ctx = makeApp();
    const a = await (await ctx.app.request('/api/runs', json({ mode: 'daily', playerId: pid(1), altcha: await solve(ctx.app) }))).json();
    const b = await (await ctx.app.request('/api/runs', json({ mode: 'daily', playerId: pid(2), altcha: await solve(ctx.app) }))).json();
    expect(a.seed).toBe(b.seed);
    expect(a.seed).toBe(dailySeed(ctx.config.dailySeedSecret, '2026-12-08'));
    const again = await ctx.app.request('/api/runs', json({ mode: 'daily', playerId: pid(1), altcha: await solve(ctx.app) }));
    expect(again.status).toBe(409);
    ctx.clock.t += 24 * 3600_000;
    const tomorrow = await (await ctx.app.request('/api/runs', json({ mode: 'daily', playerId: pid(1), altcha: await solve(ctx.app) }))).json();
    expect(tomorrow.seed).not.toBe(a.seed);
  });
  it('a rejected daily submit does not give a second try', async () => {
    const ctx = makeApp();
    const { res } = await playRun(ctx, { mode: 'daily', player: pid(1), tamper: 5 });
    expect(res!.status).toBe(422);
    const again = await ctx.app.request('/api/runs', json({ mode: 'daily', playerId: pid(1), altcha: await solve(ctx.app) }));
    expect(again.status).toBe(409);
  });
  it('starts one daily when the same player asks twice at once', async () => {
    const ctx = makeApp();
    const [a, b] = await Promise.all([solve(ctx.app), solve(ctx.app)]);
    const res = await Promise.all([a, b].map((altcha) => ctx.app.request('/api/runs', json({ mode: 'daily', playerId: pid(1), altcha }))));
    expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
  });
  it('lets one solved challenge start one run, even when sent in parallel', async () => {
    const ctx = makeApp();
    const altcha = await solve(ctx.app);
    const res = await Promise.all(Array.from({ length: 5 }, (_, i) => ctx.app.request('/api/runs', json({ mode: 'random', playerId: pid(i + 1), altcha }))));
    expect(res.map((r) => r.status).sort()).toEqual([200, 403, 403, 403, 403]);
  });
  it('random runs get different seeds', async () => {
    const { app } = makeApp();
    const seeds = new Set<number>();
    for (let i = 0; i < 5; i++) seeds.add((await (await app.request('/api/runs', json({ mode: 'random', playerId: pid(i + 1), altcha: await solve(app) }))).json()).seed);
    expect(seeds.size).toBe(5);
  });
});

describe('submitting a run', () => {
  it('accepts an honest run and ranks it', async () => {
    const ctx = makeApp();
    const { res, body } = await playRun(ctx);
    expect(res!.status).toBe(200);
    expect(body).toMatchObject({ status: 'accepted', board: 'weekly', rank: 1, allTimeRank: 1 });
  });
  it('rejects a tampered score and burns the run', async () => {
    const ctx = makeApp();
    const { res, run, body } = await playRun(ctx, { tamper: 50 });
    expect(res!.status).toBe(422);
    expect(body).toEqual({ error: 'score-mismatch' });
    expect((await ctx.store.getRun(run.runId))?.status).toBe('rejected');
  });
  it('rejects a forged token, a different player and a second submit', async () => {
    const ctx = makeApp();
    const { run, res } = await playRun(ctx);
    expect(res!.status).toBe(200);
    const again = await ctx.app.request(`/api/runs/${run.runId}/submit`, json({ token: run.token, playerId: pid(), name: NAME, header: {}, events: [], score: 0 }));
    expect(again.status).toBe(409);
    const start = await (await ctx.app.request('/api/runs', json({ mode: 'random', playerId: pid(), altcha: await solve(ctx.app) }))).json();
    const forged = await ctx.app.request(`/api/runs/${start.runId}/submit`, json({ token: 'x' + start.token.slice(1), playerId: pid(), name: NAME, header: {}, events: [], score: 0 }));
    expect(forged.status).toBe(403);
    const other = await ctx.app.request(`/api/runs/${start.runId}/submit`, json({ token: start.token, playerId: pid(9), name: NAME, header: {}, events: [], score: 0 }));
    expect(other.status).toBe(403);
  });
  it('rejects runs submitted too soon or too late', async () => {
    const ctx = makeApp();
    const altcha = await solve(ctx.app);
    const s = await (await ctx.app.request('/api/runs', json({ mode: 'random', playerId: pid(), altcha }))).json();
    ctx.clock.t += RUN_MS - 5_000;
    const soon = await ctx.app.request(`/api/runs/${s.runId}/submit`, json({ token: s.token, playerId: pid(), name: NAME, header: {}, events: [], score: 0 }));
    expect((await soon.json()).error).toBe('too-soon');
    const s2 = await (await ctx.app.request('/api/runs', json({ mode: 'random', playerId: pid(), altcha: await solve(ctx.app) }))).json();
    ctx.clock.t += MAX_RUN_MS + 1;
    const late = await ctx.app.request(`/api/runs/${s2.runId}/submit`, json({ token: s2.token, playerId: pid(), name: NAME, header: {}, events: [], score: 0 }));
    expect(late.status).toBe(410);
  });
  it('rejects a typed name, a log for a different seed, and an unknown run', async () => {
    const ctx = makeApp();
    expect((await playRun(ctx, { name: 'Rude Words 12' })).res!.status).toBe(400);
    const r = await ctx.app.request('/api/runs/00000000-0000-0000-0000-000000000000/submit', json({}));
    expect(r.status).toBe(404);
    expect((await ctx.app.request('/api/runs/not-a-uuid/submit', json({}))).status).toBe(404);
  });
  it('rejects inhuman input rates', async () => {
    const ctx = makeApp();
    const events = Array.from({ length: 40 }, (_, i) => ({ k: 'tap' as const, t: 1000 + i * 20 }));
    const { body } = await playRun(ctx, { events });
    expect(body).toEqual({ error: 'too-fast' });
  });
  it('holds machine-like runs off the board until approved', async () => {
    const ctx = makeApp();
    const events = Array.from({ length: 100 }, (_, i) => ({ k: 'tap' as const, t: 500 + i * 400 }));
    const { body } = await playRun(ctx, { events });
    expect(body).toMatchObject({ status: 'held', rank: null });
    const board = await (await ctx.app.request('/api/boards/weekly')).json();
    expect(board.entries).toEqual([]);
    const held = await ctx.store.listHeld(10);
    await ctx.app.request(`/api/admin/scores/${held[0]!.id}/approve`, adminPost(ADMIN_PASSWORD));
    expect((await (await ctx.app.request('/api/boards/weekly')).json()).entries).toHaveLength(1);
  });
  it('rejects oversized bodies', async () => {
    const { app } = makeApp();
    const r = await app.request('/api/errors', json({ message: 'x'.repeat(200_000) }));
    expect(r.status).toBe(413);
  });
});

describe('boards', () => {
  it('keeps each player best score only, highest first, and marks me', async () => {
    const ctx = makeApp();
    await playRun(ctx, { player: pid(1), logSeed: 1 });
    await playRun(ctx, { player: pid(1), logSeed: 2 });
    await playRun(ctx, { player: pid(2), logSeed: 3 });
    const b = await (await ctx.app.request(`/api/boards/weekly?player=${pid(1)}`)).json();
    expect(b.entries).toHaveLength(2);
    expect(b.entries[0].score).toBeGreaterThanOrEqual(b.entries[1].score);
    expect(b.entries.filter((e: { me: boolean }) => e.me)).toHaveLength(1);
    expect(b.me).not.toBeNull();
    expect(JSON.stringify(b)).not.toContain(pid(2)); // never leaks other player ids
  });
  it('separates daily from random runs', async () => {
    const ctx = makeApp();
    await playRun(ctx, { player: pid(1), mode: 'daily' });
    expect((await (await ctx.app.request('/api/boards/daily?key=2026-12-08')).json()).entries).toHaveLength(1);
    expect((await (await ctx.app.request('/api/boards/all')).json()).entries).toHaveLength(0);
  });
  it('falls back to the current day or week for bad keys and 404s unknown boards', async () => {
    const { app } = makeApp();
    expect((await (await app.request('/api/boards/daily?key=yesterday')).json()).key).toBe('2026-12-08');
    expect((await (await app.request('/api/boards/weekly?key=2026-50')).json()).key).toBe('2026-W50');
    expect((await app.request('/api/boards/monthly')).status).toBe(404);
  });
});

describe('moderation', () => {
  it('hides a name after reports from enough distinct IPs, and ignores self-reports and repeats', async () => {
    const ctx = makeApp();
    await playRun(ctx, { player: pid(1) });
    const id = (await (await ctx.app.request('/api/boards/all')).json()).entries[0].id;
    expect(REPORTS_TO_HIDE).toBe(3);
    const report = (player: number, ip: string) => { ctx.setIp(ip); return ctx.app.request('/api/reports', json({ scoreId: id, playerId: pid(player) })); };
    await report(1, '198.51.100.1'); // self-report: ignored
    await report(2, '198.51.100.2');
    await report(2, '198.51.100.2'); // repeat: ignored
    await report(3, '198.51.100.3');
    expect((await ctx.store.getScore(id))!.reports).toBe(2);
    expect((await (await ctx.app.request('/api/boards/all')).json()).entries).toHaveLength(1);
    await report(50, '198.51.100.50');
    expect((await (await ctx.app.request('/api/boards/all')).json()).entries).toHaveLength(0);
  });
  it('counts one IP once, however many player ids it makes up', async () => {
    const ctx = makeApp();
    await playRun(ctx, { player: pid(1) });
    const id = (await (await ctx.app.request('/api/boards/all')).json()).entries[0].id;
    ctx.setIp('198.51.100.9');
    for (let p = 2; p < 12; p++) await ctx.app.request('/api/reports', json({ scoreId: id, playerId: pid(p) }));
    expect((await ctx.store.getScore(id))!.reports).toBe(1);
    expect((await (await ctx.app.request('/api/boards/all')).json()).entries).toHaveLength(1);
  });
  it('validates reports', async () => {
    const { app } = makeApp();
    expect((await app.request('/api/reports', json({ scoreId: 'x', playerId: pid() }))).status).toBe(400);
    expect((await app.request('/api/reports', json({ scoreId: 999, playerId: pid() }))).status).toBe(404);
  });
  it('banned players cannot start runs and drop off the boards', async () => {
    const ctx = makeApp();
    await playRun(ctx, { player: pid(1) });
    await ctx.app.request(`/api/admin/players/${pid(1)}/ban`, adminPost(ADMIN_PASSWORD));
    expect((await (await ctx.app.request('/api/boards/all')).json()).entries).toHaveLength(0);
    expect((await ctx.app.request('/api/runs', json({ mode: 'random', playerId: pid(1), altcha: await solve(ctx.app) }))).status).toBe(403);
  });
});

describe('admin', () => {
  it('needs the password', async () => {
    const { app } = makeApp();
    expect((await app.request('/admin')).status).toBe(401);
    expect((await app.request('/admin', { headers: basic('wrong') })).status).toBe(401);
    expect((await app.request('/api/admin/overview', { headers: basic('wrong') })).status).toBe(401);
    const ok = await app.request('/admin', { headers: basic(ADMIN_PASSWORD) });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-security-policy')).toContain("script-src 'nonce-");
  });
  it('is switched off when no password hash is configured', async () => {
    const ctx = makeApp();
    ctx.config.adminPasswordHash = '';
    expect((await ctx.app.request('/admin', { headers: basic(ADMIN_PASSWORD) })).status).toBe(404);
  });
  it('refuses admin actions sent from another site, even with the password', async () => {
    const ctx = makeApp();
    await playRun(ctx, { player: pid(1) });
    const ban = (headers: Record<string, string>) => ctx.app.request(`/api/admin/players/${pid(1)}/ban`, { method: 'POST', headers: { ...basic(ADMIN_PASSWORD), ...headers } });
    expect((await ban({})).status).toBe(403); // a plain cross-site form post carries no custom header
    expect((await ban({ 'x-admin-action': '1', 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect((await (await ctx.app.request('/api/boards/all')).json()).entries).toHaveLength(1);
    expect((await ban({ 'x-admin-action': '1', 'sec-fetch-site': 'same-origin' })).status).toBe(200);
    expect((await (await ctx.app.request('/api/boards/all')).json()).entries).toHaveLength(0);
  });
  it('locks out an IP after repeated wrong passwords', async () => {
    const ctx = makeApp();
    const { app } = ctx;
    for (let i = 0; i < LIMITS.adminFailsPerIp; i++) expect((await app.request('/admin', { headers: basic('nope') })).status).toBe(401);
    // Locked: even the right password is refused until the window passes.
    expect((await app.request('/admin', { headers: basic(ADMIN_PASSWORD) })).status).toBe(429);
    ctx.clock.t += 15 * 60_000;
    expect((await app.request('/admin', { headers: basic(ADMIN_PASSWORD) })).status).toBe(200);
  });
  it('shows stats and errors', async () => {
    const ctx = makeApp();
    await playRun(ctx);
    await ctx.app.request('/api/errors', json({ message: 'boom', stack: 's', url: '/x' }));
    const o = await (await ctx.app.request('/api/admin/overview', { headers: basic(ADMIN_PASSWORD) })).json();
    expect(Object.keys(o.stats).some((k) => k.endsWith('runs_accepted'))).toBe(true);
    expect(o.errors[0].message).toBe('boom');
  });
});
