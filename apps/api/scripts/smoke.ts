/**
 * End-to-end smoke test against a running server (the Docker preview by default).
 * Solves the proof-of-work, starts a Dance-Off, waits out the real minute, submits an
 * honest log, and checks that the score lands on the board.
 *   SMOKE_URL=http://localhost:8788 npm run smoke -w apps/api
 */
import { DanceOff, RULES_VERSION, RUN_MS, type RunEvent, type RunHeader } from '@dance-arena/core/danceoff';
import { mulberry32 } from '@dance-arena/core/rng';
import { nameText, randomName } from '@dance-arena/core/names';
import { solveChallenge, type Challenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/sha';

const base = (process.env.SMOKE_URL ?? 'http://localhost:8788').replace(/\/$/, '');
const post = (path: string, body: unknown) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const fail = (msg: string): never => { console.error(`FAIL ${msg}`); process.exit(1); };

const health = await (await fetch(`${base}/api/health`)).json() as { ok: boolean; db: boolean };
if (!health.ok || !health.db) fail(`health ${JSON.stringify(health)}`);
console.log('health ok, database connected');

const challenge = await (await fetch(`${base}/api/challenge`)).json() as Challenge;
const solution = await solveChallenge({ challenge, deriveKey });
if (!solution) fail('could not solve the proof-of-work');

const rand = mulberry32(Date.now() >>> 0);
const playerId = Array.from({ length: 16 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)]).join('');
const name = nameText(randomName(rand));
const start = await post('/api/runs', { mode: 'random', playerId, altcha: { challenge, solution } });
const run = await start.json() as { runId: string; token: string; seed: number; error?: string };
if (start.status !== 200) fail(`start ${start.status} ${JSON.stringify(run)}`);
console.log(`run ${run.runId} started, seed ${run.seed}; waiting out the minute…`);

const header: RunHeader = { v: RULES_VERSION, seed: run.seed, char: 'blobby', reduced: false };
const events: RunEvent[] = [];
for (let t = 500; t < RUN_MS - 500; t += 230 + Math.floor(rand() * 260)) {
  events.push(rand() < 0.6 ? { k: 'tap', t } : { k: 'key', t, c: 'asdfjkl'[Math.floor(rand() * 7)] as string });
}
const game = new DanceOff(header);
events.forEach((e) => game.apply(e));
await new Promise((r) => setTimeout(r, RUN_MS + 1_500));

const res = await post(`/api/runs/${run.runId}/submit`, { token: run.token, playerId, name, header, events, score: game.score });
const body = await res.json() as { rank?: number; score?: number; status?: string; error?: string };
if (res.status !== 200) fail(`submit ${res.status} ${JSON.stringify(body)}`);
console.log(`submitted ${name}: score ${game.score}, server said ${JSON.stringify(body)}`);

const board = await (await fetch(`${base}/api/boards/all`)).json() as { entries: { name: string; score: number }[] };
if (!board.entries.some((r) => r.name === name && r.score === game.score)) fail('score missing from the all-time board');
console.log(`all-time board has ${board.entries.length} rows, including ours. PASS`);
