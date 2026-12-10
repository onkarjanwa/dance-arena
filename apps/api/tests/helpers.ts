import { DanceOff, RULES_VERSION, RUN_MS, type RunEvent, type RunHeader } from '@dance-arena/core/danceoff';
import { mulberry32 } from '@dance-arena/core/rng';
import { solveChallenge, type Challenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/sha';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { hashPassword } from '../src/crypto';
import { MemoryStore } from '../src/store-memory';
import type { ScoreStore } from '../src/store';

export const ADMIN_PASSWORD = 'correct horse battery staple';

export function makeApp(store?: ScoreStore, start = Date.UTC(2026, 11, 8, 12)) {
  const clock = { t: start };
  const config = { ...loadConfig({ NODE_ENV: 'test' }), adminPasswordHash: hashPassword(ADMIN_PASSWORD), altchaMaxNumber: 2_000 };
  const s = store ?? new MemoryStore(() => clock.t);
  let ip = '203.0.113.7';
  const app = createApp({ store: s, config, now: () => clock.t, ip: () => ip });
  return { app, store: s, clock, config, setIp: (v: string) => (ip = v) };
}

export type App = ReturnType<typeof makeApp>['app'];

export const json = (body: unknown, headers: Record<string, string> = {}) => ({
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers },
});

export async function solve(app: App) {
  const challenge = (await (await app.request('/api/challenge')).json()) as Challenge;
  const solution = await solveChallenge({ challenge, deriveKey });
  if (!solution) throw new Error('could not solve');
  return { challenge, solution };
}

export const pid = (n = 1) => `player${String(n).padStart(12, '0')}`;
export const NAME = 'Funky Penguin 42';

export function humanRun(seed: number, n = 120): RunEvent[] {
  const r = mulberry32(seed);
  const out: RunEvent[] = [];
  let t = 400;
  for (let i = 0; i < n && t < RUN_MS; i++) {
    out.push(r() < 0.5 ? { k: 'tap', t } : r() < 0.8 ? { k: 'key', t, c: 'abcdefghij'[Math.floor(r() * 10)] as string } : { k: 'throw', t, i: 'flowers' });
    t += 200 + Math.floor(r() * 250);
  }
  return out;
}

export function scoreOf(header: RunHeader, events: RunEvent[]) {
  const g = new DanceOff(header);
  events.forEach((e) => g.apply(e));
  return g.score;
}

/** Starts a run, waits a full minute on the fake clock, and submits an honest log. */
export async function playRun(ctx: ReturnType<typeof makeApp>, opts: { player?: string; mode?: 'random' | 'daily'; logSeed?: number; name?: string; events?: RunEvent[]; tamper?: number } = {}) {
  const playerId = opts.player ?? pid();
  const start = await ctx.app.request('/api/runs', json({ mode: opts.mode ?? 'random', playerId, altcha: await solve(ctx.app) }));
  const run = (await start.json()) as { runId: string; token: string; seed: number; error?: string };
  if (start.status !== 200) return { start, run, res: null as Response | null, body: null as unknown };
  const header: RunHeader = { v: RULES_VERSION, seed: run.seed, char: 'blobby', reduced: false };
  const events = opts.events ?? humanRun(opts.logSeed ?? 1);
  ctx.clock.t += RUN_MS + 2_000;
  const res = await ctx.app.request(`/api/runs/${run.runId}/submit`, json({
    token: run.token, playerId, name: opts.name ?? NAME, header, events, score: scoreOf(header, events) + (opts.tamper ?? 0),
  }));
  return { start, run, res, body: (await res.json()) as Record<string, unknown> };
}
