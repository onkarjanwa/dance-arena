import { RETENTION, type BoardEntry, type BoardQuery, type RunRow, type RunStatus, type ScoreRow, type ScoreStore } from './store';

/** In-memory store with the same behaviour as Postgres. Used by tests and `STORE=memory`. */
export class MemoryStore implements ScoreStore {
  private runs = new Map<string, RunRow & { reason: string | null; score: number | null; finishedAt: number | null }>();
  private scores: ScoreRow[] = [];
  private banned = new Set<string>();
  private reports = new Set<string>();
  private ctr = new Map<string, { n: number; expiresAt: number }>();
  private errors: { at: number; message: string; stack: string; url: string; ua: string }[] = [];
  private nextId = 1;

  constructor(private readonly now: () => number = Date.now) {}

  async migrate(): Promise<void> {}
  async ping(): Promise<boolean> {
    return true;
  }
  async close(): Promise<void> {}

  async isBanned(playerId: string): Promise<boolean> {
    return this.banned.has(playerId);
  }
  async setBanned(playerId: string, banned: boolean): Promise<void> {
    if (banned) this.banned.add(playerId);
    else this.banned.delete(playerId);
  }

  async createRun(run: RunRow): Promise<boolean> {
    if (this.runs.has(run.id)) throw new Error('duplicate run');
    if (run.mode === 'daily' && (await this.hasDailyRun(run.playerId, run.day))) return false;
    this.runs.set(run.id, { ...run, reason: null, score: null, finishedAt: null });
    return true;
  }
  async getRun(id: string): Promise<RunRow | null> {
    const r = this.runs.get(id);
    if (!r) return null;
    const { reason: _r, score: _s, finishedAt: _f, ...row } = r;
    return { ...row };
  }
  async finishRun(id: string, status: Exclude<RunStatus, 'started'>, reason: string | null, score: number | null): Promise<boolean> {
    const r = this.runs.get(id);
    if (!r || r.status !== 'started') return false;
    Object.assign(r, { status, reason, score, finishedAt: this.now() });
    return true;
  }
  async hasDailyRun(playerId: string, day: string): Promise<boolean> {
    return [...this.runs.values()].some((r) => r.playerId === playerId && r.mode === 'daily' && r.day === day);
  }

  async addScore(row: Omit<ScoreRow, 'id' | 'reports'>): Promise<number> {
    const id = this.nextId++;
    this.scores.push({ ...row, id, reports: 0 });
    return id;
  }
  async getScore(id: number): Promise<ScoreRow | null> {
    const s = this.scores.find((x) => x.id === id);
    return s ? { ...s } : null;
  }

  private ranked(q: Omit<BoardQuery, 'limit'>): BoardEntry[] {
    const match = (s: ScoreRow) =>
      !s.hidden && !s.held && !this.banned.has(s.playerId) &&
      (q.board === 'daily' ? s.mode === 'daily' && s.day === q.key : s.mode === 'random' && (q.board === 'all' || s.week === q.key));
    const best = new Map<string, ScoreRow>();
    for (const s of this.scores.filter(match)) {
      const cur = best.get(s.playerId);
      if (!cur || s.score > cur.score || (s.score === cur.score && s.createdAt < cur.createdAt)) best.set(s.playerId, s);
    }
    return [...best.values()]
      .sort((a, b) => b.score - a.score || a.createdAt - b.createdAt || a.id - b.id)
      .map((s, i) => ({ id: s.id, rank: i + 1, name: s.name, score: s.score, playerId: s.playerId }));
  }
  async board(q: BoardQuery): Promise<BoardEntry[]> {
    return this.ranked(q).slice(0, q.limit);
  }
  async rankOf(q: Omit<BoardQuery, 'limit'>, playerId: string): Promise<BoardEntry | null> {
    return this.ranked(q).find((e) => e.playerId === playerId) ?? null;
  }

  async report(scoreId: number, reporter: string): Promise<number> {
    const s = this.scores.find((x) => x.id === scoreId);
    if (!s) return 0;
    const key = `${scoreId}:${reporter}`;
    if (!this.reports.has(key)) {
      this.reports.add(key);
      s.reports++;
    }
    return s.reports;
  }
  async setHidden(scoreId: number, hidden: boolean): Promise<void> {
    const s = this.scores.find((x) => x.id === scoreId);
    if (s) s.hidden = hidden;
  }
  async approveHeld(scoreId: number): Promise<void> {
    const s = this.scores.find((x) => x.id === scoreId);
    if (s) s.held = false;
  }
  async listHeld(limit: number): Promise<ScoreRow[]> {
    return this.scores.filter((s) => s.held).slice(-limit).reverse().map((s) => ({ ...s }));
  }
  async listReported(limit: number): Promise<ScoreRow[]> {
    return this.scores.filter((s) => s.reports > 0).sort((a, b) => b.reports - a.reports).slice(0, limit).map((s) => ({ ...s }));
  }

  async bump(key: string, expiresAt: number, n = 1): Promise<number> {
    const cur = this.ctr.get(key);
    if (!cur || cur.expiresAt <= this.now()) {
      this.ctr.set(key, { n, expiresAt });
      return n;
    }
    cur.n += n;
    return cur.n;
  }
  async counters(prefix: string): Promise<Record<string, number>> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.ctr) if (k.startsWith(prefix) && v.expiresAt > this.now()) out[k] = v.n;
    return out;
  }

  async logError(e: { message: string; stack: string; url: string; ua: string }): Promise<void> {
    this.errors.push({ ...e, at: this.now() });
  }
  async recentErrors(limit: number): Promise<{ at: number; message: string; url: string }[]> {
    return this.errors.slice(-limit).reverse().map(({ at, message, url }) => ({ at, message, url }));
  }

  async cleanup(now: number): Promise<void> {
    for (const [k, v] of this.ctr) if (v.expiresAt <= now) this.ctr.delete(k);
    this.errors = this.errors.filter((e) => now - e.at < RETENTION.errorsMs);
    for (const [id, r] of this.runs) {
      if (r.status === 'started' && now - r.startedAt > RETENTION.startedRunsMs) this.runs.delete(id);
      else if (r.status === 'rejected' && r.finishedAt !== null && now - r.finishedAt > RETENTION.closedRunsMs) this.runs.delete(id);
    }
    this.scores = this.scores.filter((s) => !(s.held && now - s.createdAt > RETENTION.closedRunsMs));
  }
}
