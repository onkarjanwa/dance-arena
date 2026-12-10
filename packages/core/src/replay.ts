/**
 * Server-side check of a Dance-Off run (spec FR29, FR32, decision D-016).
 * Rejects malformed or inhuman logs, then replays the log and compares scores.
 */
import { DanceOff, RULES_VERSION, RUN_MS, isCharId, isRunKey, isThrowId, type RunEvent, type RunHeader, type RunStats } from './danceoff';
import { isSeed } from './rng';

export const MAX_EVENTS = 1_500;
/** Most key/tap inputs allowed in any one-second window. */
export const MAX_INPUTS_PER_SEC = 16;
/** Most throws that can reach the character in any one-second window. */
export const MAX_THROWS_PER_SEC = 4;
export const MIN_THROW_GAP_MS = 120;
/** Machine-like timing: this many inputs with almost identical gaps is held for review. */
const ROBOT_RUN = 40;
const ROBOT_JITTER_MS = 4;

export type RejectReason =
  | 'bad-header' | 'bad-version' | 'bad-events' | 'too-many-events' | 'bad-event'
  | 'out-of-order' | 'out-of-time' | 'too-fast' | 'throws-too-fast' | 'score-mismatch';

export interface ReplayResult {
  ok: boolean;
  reason?: RejectReason;
  score: number;
  stats?: RunStats;
  /** Accepted, but looks automated: keep it off the board until reviewed. */
  hold?: boolean;
  holdReason?: string;
}

const reject = (reason: RejectReason): ReplayResult => ({ ok: false, reason, score: 0 });

export function parseHeader(h: unknown): RunHeader | null {
  if (!h || typeof h !== 'object') return null;
  const o = h as Record<string, unknown>;
  if (typeof o.v !== 'number' || !isSeed(o.seed) || !isCharId(o.char) || typeof o.reduced !== 'boolean') return null;
  return { v: o.v, seed: o.seed, char: o.char, reduced: o.reduced };
}

export function parseEvent(e: unknown): RunEvent | null {
  if (!e || typeof e !== 'object') return null;
  const o = e as Record<string, unknown>;
  if (typeof o.t !== 'number' || !Number.isInteger(o.t)) return null;
  if (o.k === 'tap') return { k: 'tap', t: o.t };
  if (o.k === 'key' && isRunKey(o.c)) return { k: 'key', t: o.t, c: o.c };
  if (o.k === 'throw' && isThrowId(o.i)) return { k: 'throw', t: o.t, i: o.i };
  return null;
}

/** Counts the most items that fall inside any window of `ms` milliseconds. */
function peak(times: readonly number[], ms: number): number {
  let best = 0;
  let lo = 0;
  for (let hi = 0; hi < times.length; hi++) {
    while ((times[hi] as number) - (times[lo] as number) >= ms) lo++;
    best = Math.max(best, hi - lo + 1);
  }
  return best;
}

/**
 * The client-side twin of the rate checks in replayRun. The game asks it before logging
 * each input and drops what would break a limit, so an honest but very fast player is
 * slowed down instead of having the whole run rejected. Events must arrive in time order.
 */
export class RateGate {
  private readonly inputs: number[] = [];
  private readonly throws: number[] = [];

  allow(ev: Pick<RunEvent, 'k' | 't'>): boolean {
    const isThrow = ev.k === 'throw';
    const list = isThrow ? this.throws : this.inputs;
    const last = list[list.length - 1];
    if (isThrow && last !== undefined && ev.t - last < MIN_THROW_GAP_MS) return false;
    while (list.length && ev.t - (list[0] as number) >= 1000) list.shift();
    if (list.length >= (isThrow ? MAX_THROWS_PER_SEC : MAX_INPUTS_PER_SEC)) return false;
    list.push(ev.t);
    return true;
  }
}

function looksAutomated(times: readonly number[]): boolean {
  let run = 0;
  for (let i = 2; i < times.length; i++) {
    const a = (times[i] as number) - (times[i - 1] as number);
    const b = (times[i - 1] as number) - (times[i - 2] as number);
    run = Math.abs(a - b) <= ROBOT_JITTER_MS ? run + 1 : 0;
    if (run >= ROBOT_RUN) return true;
  }
  return false;
}

export function replayRun(header: unknown, events: unknown, claimed: number, expectSeed?: number): ReplayResult {
  const h = parseHeader(header);
  if (!h) return reject('bad-header');
  if (h.v !== RULES_VERSION) return reject('bad-version');
  if (expectSeed !== undefined && h.seed !== expectSeed) return reject('bad-header');
  if (!Array.isArray(events)) return reject('bad-events');
  if (events.length > MAX_EVENTS) return reject('too-many-events');

  const list: RunEvent[] = [];
  let last = 0;
  for (const raw of events) {
    const ev = parseEvent(raw);
    if (!ev) return reject('bad-event');
    if (ev.t < last) return reject('out-of-order');
    if (ev.t < 0 || ev.t > RUN_MS) return reject('out-of-time');
    last = ev.t;
    list.push(ev);
  }

  const inputs = list.filter((e) => e.k !== 'throw').map((e) => e.t);
  const throws = list.filter((e) => e.k === 'throw').map((e) => e.t);
  if (peak(inputs, 1000) > MAX_INPUTS_PER_SEC) return reject('too-fast');
  if (peak(throws, 1000) > MAX_THROWS_PER_SEC) return reject('throws-too-fast');
  for (let i = 1; i < throws.length; i++) if ((throws[i] as number) - (throws[i - 1] as number) < MIN_THROW_GAP_MS) return reject('throws-too-fast');

  const game = new DanceOff(h);
  for (const ev of list) game.apply(ev);
  if (game.score !== claimed) return { ok: false, reason: 'score-mismatch', score: game.score };
  const hold = looksAutomated(inputs);
  return { ok: true, score: game.score, stats: { ...game.stats }, hold, holdReason: hold ? 'machine-like timing' : undefined };
}
