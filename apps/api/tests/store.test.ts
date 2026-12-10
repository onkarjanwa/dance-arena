/**
 * The same behaviour checks for both stores. Postgres runs when TEST_DATABASE_URL is set
 * (CI service container, or `docker compose run --rm api-test`).
 */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { MemoryStore } from '../src/store-memory';
import { PgStore } from '../src/store-pg';
import type { RunRow, ScoreStore } from '../src/store';
import { json, makeApp, pid, playRun } from './helpers';

const PG = process.env.TEST_DATABASE_URL;
const T0 = Date.UTC(2026, 11, 8, 12);

const run = (id: string, over: Partial<RunRow> = {}): RunRow => ({
  id, playerId: pid(1), mode: 'random', day: '2026-12-08', week: '2026-W50', seed: 7, startedAt: T0, status: 'started', ipHash: 'h', ...over,
});
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const suites: [string, () => Promise<ScoreStore>][] = [['memory', async () => new MemoryStore(() => T0)]];
if (PG) {
  suites.push(['postgres', async () => {
    const s = new PgStore(PG, new URL('../migrations/', import.meta.url), () => T0);
    await s.sql`DROP TABLE IF EXISTS reports, scores, runs, players, counters, errors, schema_migrations CASCADE`;
    await s.migrate();
    return s;
  }]);
}

for (const [name, make] of suites) {
  describe(`${name} store`, () => {
    let s: ScoreStore;
    beforeEach(async () => {
      if (s) await s.close();
      s = await make();
    });
    afterAll(async () => s?.close());

    it('migrates twice without error and pings', async () => {
      await s.migrate();
      expect(await s.ping()).toBe(true);
    });

    it('finishes a run exactly once', async () => {
      await s.createRun(run(uuid(1)));
      expect(await s.finishRun(uuid(1), 'accepted', null, 10)).toBe(true);
      expect(await s.finishRun(uuid(1), 'accepted', null, 10)).toBe(false);
      expect((await s.getRun(uuid(1)))?.status).toBe('accepted');
      expect(await s.getRun(uuid(99))).toBeNull();
    });

    it('round-trips big seeds', async () => {
      await s.createRun(run(uuid(2), { seed: 0xffffffff }));
      expect((await s.getRun(uuid(2)))?.seed).toBe(0xffffffff);
    });

    it('allows one daily run per player per day, whatever became of it', async () => {
      expect(await s.createRun(run(uuid(3), { mode: 'daily' }))).toBe(true);
      expect(await s.hasDailyRun(pid(1), '2026-12-08')).toBe(true);
      expect(await s.hasDailyRun(pid(1), '2026-12-09')).toBe(false);
      await s.finishRun(uuid(3), 'rejected', 'x', null);
      expect(await s.hasDailyRun(pid(1), '2026-12-08')).toBe(true);
      expect(await s.createRun(run(uuid(4), { mode: 'daily' }))).toBe(false);
      expect(await s.getRun(uuid(4))).toBeNull();
      expect(await s.createRun(run(uuid(5), { mode: 'daily', playerId: pid(2) }))).toBe(true);
      expect(await s.createRun(run(uuid(6), { mode: 'daily', day: '2026-12-09' }))).toBe(true);
      expect(await s.createRun(run(uuid(7)))).toBe(true); // random runs are not limited
    });

    it('ranks best-per-player, breaks ties by time, and hides held, hidden and banned', async () => {
      const add = async (n: number, player: string, score: number, at: number, extra: { held?: boolean; mode?: 'daily' | 'random'; week?: string } = {}) => {
        await s.createRun(run(uuid(n), { playerId: player }));
        return s.addScore({ runId: uuid(n), playerId: player, name: `P${n}`, mode: extra.mode ?? 'random', day: '2026-12-08', week: extra.week ?? '2026-W50', score, createdAt: T0 + at, hidden: false, held: extra.held ?? false });
      };
      await add(10, pid(1), 100, 1);
      await add(11, pid(1), 300, 2);
      await add(12, pid(2), 300, 3);
      await add(13, pid(3), 200, 4);
      await add(14, pid(4), 999, 5, { held: true });
      await add(15, pid(5), 50, 6, { week: '2026-W49' });
      const hid = await add(16, pid(6), 250, 7);
      await add(17, pid(7), 500, 8, { mode: 'daily' });
      await s.setHidden(hid, true);
      const week = await s.board({ board: 'weekly', key: '2026-W50', limit: 10 });
      expect(week.map((e) => [e.playerId, e.score, e.rank])).toEqual([[pid(1), 300, 1], [pid(2), 300, 2], [pid(3), 200, 3]]);
      const all = await s.board({ board: 'all', key: '', limit: 2 });
      expect(all).toHaveLength(2);
      expect((await s.rankOf({ board: 'all', key: '' }, pid(5)))?.rank).toBe(4);
      expect(await s.rankOf({ board: 'all', key: '' }, pid(4))).toBeNull();
      expect((await s.board({ board: 'daily', key: '2026-12-08', limit: 10 })).map((e) => e.score)).toEqual([500]);
      await s.setBanned(pid(1), true);
      expect((await s.board({ board: 'weekly', key: '2026-W50', limit: 10 }))[0]?.playerId).toBe(pid(2));
      await s.setBanned(pid(1), false);
      expect(await s.isBanned(pid(1))).toBe(false);
      expect((await s.listHeld(10)).map((x) => x.playerId)).toEqual([pid(4)]);
    });

    it('counts reports once per reporter', async () => {
      await s.createRun(run(uuid(20)));
      const id = await s.addScore({ runId: uuid(20), playerId: pid(1), name: 'x', mode: 'random', day: 'd', week: 'w', score: 1, createdAt: T0, hidden: false, held: false });
      expect(await s.report(id, 'ip-hash-a')).toBe(1);
      expect(await s.report(id, 'ip-hash-a')).toBe(1);
      expect(await s.report(id, 'ip-hash-b')).toBe(2);
      expect(await s.report(999_999, 'ip-hash-b')).toBe(0);
      expect((await s.listReported(10))[0]?.reports).toBe(2);
    });

    it('counters add up inside a window and reset after it', async () => {
      expect(await s.bump('k', T0 + 60_000)).toBe(1);
      expect(await s.bump('k', T0 + 60_000, 4)).toBe(5);
      expect((await s.counters('k'))).toEqual({ k: 5 });
      if (s instanceof MemoryStore) return; // the memory store's clock is fixed at T0 in this suite
      const later = new PgStore(PG!, new URL('../migrations/', import.meta.url), () => T0 + 61_000);
      expect(await later.counters('k')).toEqual({});
      expect(await later.bump('k', T0 + 121_000)).toBe(1);
      await later.close();
    });

    it('stores errors', async () => {
      await s.logError({ message: 'm', stack: 's', url: 'u', ua: 'a' });
      expect((await s.recentErrors(5))[0]).toMatchObject({ message: 'm', at: T0 }); // stamped by the app clock
    });
  });
}

if (PG) {
  describe('API on postgres', () => {
    it('plays, ranks and reports end to end', async () => {
      const store = new PgStore(PG, new URL('../migrations/', import.meta.url));
      await store.sql`DROP TABLE IF EXISTS reports, scores, runs, players, counters, errors, schema_migrations CASCADE`;
      await store.migrate();
      const ctx = makeApp(store, Date.now());
      const { body } = await playRun(ctx, { player: pid(1) });
      expect(body).toMatchObject({ status: 'accepted', rank: 1 });
      const b = await (await ctx.app.request(`/api/boards/weekly?player=${pid(1)}`)).json();
      expect(b.me.rank).toBe(1);
      expect((await ctx.app.request('/api/reports', json({ scoreId: b.me.id, playerId: pid(2) }))).status).toBe(200);
      await store.close();
    });
  });
}
