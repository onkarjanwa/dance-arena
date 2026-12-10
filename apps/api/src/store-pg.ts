import { readdir, readFile } from 'node:fs/promises';
import postgres from 'postgres';
import { RETENTION, type BoardEntry, type BoardQuery, type RunRow, type RunStatus, type ScoreRow, type ScoreStore } from './store';

type Sql = postgres.Sql;

const toRun = (r: Record<string, unknown>): RunRow => ({
  id: r.id as string,
  playerId: r.player_id as string,
  mode: r.mode as RunRow['mode'],
  day: r.day as string,
  week: r.week as string,
  seed: Number(r.seed),
  startedAt: (r.started_at as Date).getTime(),
  status: r.status as RunStatus,
  ipHash: r.ip_hash as string,
});

const toScore = (r: Record<string, unknown>): ScoreRow => ({
  id: Number(r.id),
  runId: r.run_id as string,
  playerId: r.player_id as string,
  name: r.name as string,
  mode: r.mode as ScoreRow['mode'],
  day: r.day as string,
  week: r.week as string,
  score: Number(r.score),
  createdAt: (r.created_at as Date).getTime(),
  hidden: r.hidden as boolean,
  held: r.held as boolean,
  reports: Number(r.reports),
});

/** Postgres store (decision D-026). Queries are parameterised by the `postgres` client. */
export class PgStore implements ScoreStore {
  readonly sql: Sql;

  /** `now` is the app clock; time-based rules use it rather than the database clock so both stores agree. */
  constructor(url: string, private readonly migrationsDir: URL, private readonly now: () => number = Date.now) {
    this.sql = postgres(url, { max: 10, idle_timeout: 30, onnotice: () => {} });
  }

  async migrate(): Promise<void> {
    const sql = this.sql;
    await sql`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
    const files = (await readdir(this.migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
    for (const f of files) {
      const done = await sql`SELECT 1 FROM schema_migrations WHERE name = ${f}`;
      if (done.length) continue;
      const text = await readFile(new URL(f, this.migrationsDir), 'utf8');
      await sql.begin(async (tx) => {
        await tx.unsafe(text);
        await tx`INSERT INTO schema_migrations (name) VALUES (${f})`;
      });
      console.log(`migrated ${f}`);
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.sql`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.sql.end({ timeout: 5 });
  }

  async isBanned(playerId: string): Promise<boolean> {
    const r = await this.sql`SELECT banned FROM players WHERE id = ${playerId}`;
    return r[0]?.banned === true;
  }

  async setBanned(playerId: string, banned: boolean): Promise<void> {
    await this.sql`INSERT INTO players (id, banned) VALUES (${playerId}, ${banned}) ON CONFLICT (id) DO UPDATE SET banned = ${banned}`;
  }

  async createRun(run: RunRow): Promise<boolean> {
    // The partial unique index on (player_id, day) for dailies makes a second daily a no-op.
    const r = await this.sql`
      INSERT INTO runs (id, player_id, mode, day, week, seed, started_at, status, ip_hash)
      VALUES (${run.id}, ${run.playerId}, ${run.mode}, ${run.day}, ${run.week}, ${run.seed}, ${new Date(run.startedAt)}, ${run.status}, ${run.ipHash})
      ON CONFLICT (player_id, day) WHERE mode = 'daily' DO NOTHING RETURNING id`;
    return r.length === 1;
  }

  async getRun(id: string): Promise<RunRow | null> {
    const r = await this.sql`SELECT * FROM runs WHERE id = ${id}`;
    return r[0] ? toRun(r[0]) : null;
  }

  async finishRun(id: string, status: Exclude<RunStatus, 'started'>, reason: string | null, score: number | null): Promise<boolean> {
    const r = await this.sql`
      UPDATE runs SET status = ${status}, reason = ${reason}, score = ${score}, finished_at = ${new Date(this.now())}
      WHERE id = ${id} AND status = 'started' RETURNING id`;
    return r.length === 1;
  }

  async hasDailyRun(playerId: string, day: string): Promise<boolean> {
    const r = await this.sql`SELECT 1 FROM runs WHERE player_id = ${playerId} AND mode = 'daily' AND day = ${day} LIMIT 1`;
    return r.length > 0;
  }

  async addScore(row: Omit<ScoreRow, 'id' | 'reports'>): Promise<number> {
    const r = await this.sql`
      INSERT INTO scores (run_id, player_id, name, mode, day, week, score, created_at, hidden, held)
      VALUES (${row.runId}, ${row.playerId}, ${row.name}, ${row.mode}, ${row.day}, ${row.week}, ${row.score}, ${new Date(row.createdAt)}, ${row.hidden}, ${row.held})
      RETURNING id`;
    return Number(r[0]?.id);
  }

  async getScore(id: number): Promise<ScoreRow | null> {
    const r = await this.sql`SELECT * FROM scores WHERE id = ${id}`;
    return r[0] ? toScore(r[0]) : null;
  }

  private filter(q: Omit<BoardQuery, 'limit'>) {
    const sql = this.sql;
    if (q.board === 'daily') return sql`s.mode = 'daily' AND s.day = ${q.key}`;
    if (q.board === 'weekly') return sql`s.mode = 'random' AND s.week = ${q.key}`;
    return sql`s.mode = 'random'`;
  }

  private ranked(q: Omit<BoardQuery, 'limit'>) {
    return this.sql`
      WITH best AS (
        SELECT DISTINCT ON (s.player_id) s.id, s.player_id, s.name, s.score, s.created_at
        FROM scores s
        LEFT JOIN players p ON p.id = s.player_id
        WHERE ${this.filter(q)} AND NOT s.hidden AND NOT s.held AND COALESCE(p.banned, false) = false
        ORDER BY s.player_id, s.score DESC, s.created_at ASC, s.id ASC
      )
      SELECT id, player_id, name, score,
             row_number() OVER (ORDER BY score DESC, created_at ASC, id ASC) AS rank
      FROM best`;
  }

  async board(q: BoardQuery): Promise<BoardEntry[]> {
    const rows = await this.sql`SELECT * FROM (${this.ranked(q)}) r ORDER BY rank LIMIT ${q.limit}`;
    return rows.map((r) => ({ id: Number(r.id), rank: Number(r.rank), name: r.name as string, score: Number(r.score), playerId: r.player_id as string }));
  }

  async rankOf(q: Omit<BoardQuery, 'limit'>, playerId: string): Promise<BoardEntry | null> {
    const rows = await this.sql`SELECT * FROM (${this.ranked(q)}) r WHERE player_id = ${playerId}`;
    const r = rows[0];
    return r ? { id: Number(r.id), rank: Number(r.rank), name: r.name as string, score: Number(r.score), playerId: r.player_id as string } : null;
  }

  async report(scoreId: number, reporter: string): Promise<number> {
    return this.sql.begin(async (tx) => {
      const ins = await tx`INSERT INTO reports (score_id, reporter, created_at) SELECT ${scoreId}, ${reporter}, ${new Date(this.now())} WHERE EXISTS (SELECT 1 FROM scores WHERE id = ${scoreId}) ON CONFLICT DO NOTHING RETURNING score_id`;
      const r = ins.length
        ? await tx`UPDATE scores SET reports = reports + 1 WHERE id = ${scoreId} RETURNING reports`
        : await tx`SELECT reports FROM scores WHERE id = ${scoreId}`;
      return Number(r[0]?.reports ?? 0);
    });
  }

  async setHidden(scoreId: number, hidden: boolean): Promise<void> {
    await this.sql`UPDATE scores SET hidden = ${hidden} WHERE id = ${scoreId}`;
  }

  async approveHeld(scoreId: number): Promise<void> {
    await this.sql`UPDATE scores SET held = false WHERE id = ${scoreId}`;
  }

  async listHeld(limit: number): Promise<ScoreRow[]> {
    const r = await this.sql`SELECT * FROM scores WHERE held ORDER BY created_at DESC LIMIT ${limit}`;
    return r.map(toScore);
  }

  async listReported(limit: number): Promise<ScoreRow[]> {
    const r = await this.sql`SELECT * FROM scores WHERE reports > 0 ORDER BY reports DESC, created_at DESC LIMIT ${limit}`;
    return r.map(toScore);
  }

  async bump(key: string, expiresAt: number, n = 1): Promise<number> {
    const r = await this.sql`
      INSERT INTO counters (key, n, expires_at) VALUES (${key}, ${n}, ${new Date(expiresAt)})
      ON CONFLICT (key) DO UPDATE SET
        n = CASE WHEN counters.expires_at <= ${new Date(this.now())} THEN ${n} ELSE counters.n + ${n} END,
        expires_at = CASE WHEN counters.expires_at <= ${new Date(this.now())} THEN ${new Date(expiresAt)} ELSE counters.expires_at END
      RETURNING n`;
    return Number(r[0]?.n);
  }

  async counters(prefix: string): Promise<Record<string, number>> {
    const r = await this.sql`SELECT key, n FROM counters WHERE starts_with(key, ${prefix}) AND expires_at > ${new Date(this.now())} ORDER BY key`;
    return Object.fromEntries(r.map((x) => [x.key as string, Number(x.n)]));
  }

  async logError(e: { message: string; stack: string; url: string; ua: string }): Promise<void> {
    await this.sql`INSERT INTO errors (at, message, stack, url, ua) VALUES (${new Date(this.now())}, ${e.message}, ${e.stack}, ${e.url}, ${e.ua})`;
  }

  async recentErrors(limit: number): Promise<{ at: number; message: string; url: string }[]> {
    const r = await this.sql`SELECT at, message, url FROM errors ORDER BY at DESC LIMIT ${limit}`;
    return r.map((x) => ({ at: (x.at as Date).getTime(), message: x.message as string, url: x.url as string }));
  }

  async cleanup(now: number): Promise<void> {
    const sql = this.sql;
    await sql`DELETE FROM counters WHERE expires_at <= ${new Date(now)}`;
    await sql`DELETE FROM errors WHERE at < ${new Date(now - RETENTION.errorsMs)}`;
    await sql`DELETE FROM runs WHERE status = 'started' AND started_at < ${new Date(now - RETENTION.startedRunsMs)}`;
    await sql`DELETE FROM runs WHERE status IN ('rejected') AND finished_at < ${new Date(now - RETENTION.closedRunsMs)}`;
    await sql`DELETE FROM scores WHERE held AND created_at < ${new Date(now - RETENTION.closedRunsMs)}`;
  }
}
