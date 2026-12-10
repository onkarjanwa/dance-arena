/** Talks to the leaderboard API on the same origin. Everything fails soft: the game works offline. */
import type { RunEvent, RunHeader } from '@dance-arena/core/danceoff';
import { solveChallenge, type Challenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/web/sha';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

export interface StartedRun {
  runId: string;
  token: string;
  seed: number;
  mode: 'random' | 'daily';
  day: string;
  rules: number;
  startedAt: number;
}

export interface SubmitResult {
  status: 'accepted' | 'held';
  score: number;
  board: 'daily' | 'weekly';
  key: string;
  rank: number | null;
  best: number | null;
  allTimeRank: number | null;
}

export interface BoardRow {
  id: number;
  rank: number;
  name: string;
  score: number;
  me?: boolean;
}

export interface Board {
  board: string;
  key: string;
  entries: BoardRow[];
  me: BoardRow | null;
}

export interface SiteConfig {
  gaId: string;
  rules: number;
  leaderboard: boolean;
}

const online = (): boolean => location.protocol === 'http:' || location.protocol === 'https:';

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<T> {
  if (!online()) throw new ApiError(0, 'offline');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(path, { ...init, signal: ctl.signal, headers: { 'content-type': 'application/json', ...(init.headers ?? {}) } });
  } catch {
    throw new ApiError(0, 'offline');
  } finally {
    clearTimeout(timer);
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) throw new ApiError(res.status, (body as { error?: string } | null)?.error ?? 'server');
  return body as T;
}

const post = <T>(path: string, body: unknown, timeoutMs?: number) => call<T>(path, { method: 'POST', body: JSON.stringify(body) }, timeoutMs);

export const api = {
  config: () => call<SiteConfig>('/api/config', {}, 4_000),

  /** Proof-of-work bot check (decision D-027), solved quietly in the background. */
  async botCheck() {
    const challenge = await call<Challenge>('/api/challenge');
    const solution = await solveChallenge({ challenge, deriveKey, timeout: 20_000 });
    if (!solution) throw new ApiError(0, 'bot-check');
    return { challenge, solution };
  },

  async startRun(mode: 'random' | 'daily', playerId: string): Promise<StartedRun> {
    const altcha = await api.botCheck();
    return post<StartedRun>('/api/runs', { mode, playerId, altcha });
  },

  submit: (run: StartedRun, body: { playerId: string; name: string; header: RunHeader; events: RunEvent[]; score: number }) =>
    post<SubmitResult>(`/api/runs/${run.runId}/submit`, { token: run.token, ...body }, 20_000),

  board: (board: 'daily' | 'weekly' | 'all', playerId: string | null) =>
    call<Board>(`/api/boards/${board}${playerId ? `?player=${encodeURIComponent(playerId)}` : ''}`),

  report: (scoreId: number, playerId: string) => post<{ ok: boolean }>('/api/reports', { scoreId, playerId }),

  error: (e: { message: string; stack: string; url: string }) => post<{ ok: boolean }>('/api/errors', e, 5_000),
};

/** A random anonymous player id (spec FR30): 24 lowercase letters and digits. */
export function newPlayerId(): string {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => abc[b % abc.length]).join('');
}

/** Sends a sample of uncaught errors (spec FR40): message, stack and page only. */
export function reportErrors(sample = 0.1): void {
  if (!online()) return;
  let sent = 0;
  const send = (message: string, stack: string) => {
    if (sent >= 5 || Math.random() > sample) return;
    sent++;
    void api.error({ message: message.slice(0, 500), stack: stack.slice(0, 4000), url: location.pathname }).catch(() => undefined);
  };
  window.addEventListener('error', (e) => send(String(e.message), String((e.error as Error | undefined)?.stack ?? '')));
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as Error | undefined;
    send(String(r?.message ?? r), String(r?.stack ?? ''));
  });
}
