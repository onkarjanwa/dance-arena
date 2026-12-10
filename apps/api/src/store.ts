/** Storage behind one interface (decision D-026): Postgres in production, memory in tests. */
export type RunMode = 'random' | 'daily';
export type RunStatus = 'started' | 'accepted' | 'held' | 'rejected';
export type BoardId = 'daily' | 'weekly' | 'all';

export interface RunRow {
  id: string;
  playerId: string;
  mode: RunMode;
  day: string;
  week: string;
  seed: number;
  startedAt: number;
  status: RunStatus;
  ipHash: string;
}

export interface ScoreRow {
  id: number;
  runId: string;
  playerId: string;
  name: string;
  mode: RunMode;
  day: string;
  week: string;
  score: number;
  createdAt: number;
  /** Held for review or hidden by moderation. */
  hidden: boolean;
  held: boolean;
  reports: number;
}

export interface BoardEntry {
  id: number;
  rank: number;
  name: string;
  score: number;
  playerId: string;
}

export interface BoardQuery {
  board: BoardId;
  /** Day for the daily board, ISO week for weekly. */
  key: string;
  limit: number;
}

export interface Stats {
  day: string;
  counters: Record<string, number>;
}

export interface ScoreStore {
  migrate(): Promise<void>;
  ping(): Promise<boolean>;
  close(): Promise<void>;

  isBanned(playerId: string): Promise<boolean>;
  setBanned(playerId: string, banned: boolean): Promise<void>;

  /** Inserts a run. Returns false, inserting nothing, when it is a daily and the player already has one that day. */
  createRun(run: RunRow): Promise<boolean>;
  getRun(id: string): Promise<RunRow | null>;
  /** Moves a run out of "started" exactly once. Returns false if it already left that state. */
  finishRun(id: string, status: Exclude<RunStatus, 'started'>, reason: string | null, score: number | null): Promise<boolean>;
  /** Has this player already used (started) a ranked daily run on `day`, whatever became of it? */
  hasDailyRun(playerId: string, day: string): Promise<boolean>;

  addScore(row: Omit<ScoreRow, 'id' | 'reports'>): Promise<number>;
  getScore(id: number): Promise<ScoreRow | null>;
  board(q: BoardQuery): Promise<BoardEntry[]>;
  /** The player's best visible score on the board and its rank. */
  rankOf(q: Omit<BoardQuery, 'limit'>, playerId: string): Promise<BoardEntry | null>;

  /** Records a report; returns the new report count (unchanged if this reporter already reported it). */
  report(scoreId: number, reporter: string): Promise<number>;
  setHidden(scoreId: number, hidden: boolean): Promise<void>;
  approveHeld(scoreId: number): Promise<void>;
  listHeld(limit: number): Promise<ScoreRow[]>;
  listReported(limit: number): Promise<ScoreRow[]>;

  /** Adds n to a counter that expires at `expiresAt` and returns the new value. */
  bump(key: string, expiresAt: number, n?: number): Promise<number>;
  counters(prefix: string): Promise<Record<string, number>>;

  logError(e: { message: string; stack: string; url: string; ua: string }): Promise<void>;
  recentErrors(limit: number): Promise<{ at: number; message: string; url: string }[]>;

  /** Deletes expired counters, old errors and abandoned runs. */
  cleanup(now: number): Promise<void>;
}

export const RETENTION = {
  errorsMs: 14 * 86_400_000,
  startedRunsMs: 86_400_000,
  closedRunsMs: 30 * 86_400_000,
} as const;
