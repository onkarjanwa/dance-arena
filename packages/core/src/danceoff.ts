/**
 * Dance-Off (spec FR19 to FR21, decision D-016): a 60-second run whose score depends
 * only on the run seed and the input log. The browser runs this engine live and the
 * API replays the same log with the same code, so a score can be checked exactly.
 *
 * Kept deliberately separate from free play: no surprises, naps or duos, no
 * unlockable moves, no banana peels left on the floor.
 */
import { onBeat, TEMPOS } from './beat';
import { Combo } from './combo';
import { MoodTracker } from './mood';
import { MOVES, movePool, pickMove } from './moves';
import { MoveQueue, type Priority } from './queue';
import { mulberry32 } from './rng';
import { SecretDetector, type SecretWord } from './secrets';
import { decideOutcome, reactionFor, type Outcome } from './throwables';
import { CHAR_IDS, THROW_IDS, pick, type CharId, type Rng, type ThrowId } from './types';

export const RULES_VERSION = 1;
export const RUN_MS = 60_000;
export const PERFECT_BONUS = 2;
export const WORD_BONUS = 10;
export const SUPER_BONUS = 20;
export const PROMPT_BONUS = 30;
export const PROMPT_MS = 5_000;
export const STUN_MS = 2_000;
export const REDUCED_MAX_MS = 600;

const DANCING = new Set(['dance', 'signature', 'unlockable', 'special']);

export interface RunHeader {
  /** Rules version. */
  v: number;
  seed: number;
  char: CharId;
  /** Reduced motion shortens moves, which changes when the character is dancing. */
  reduced: boolean;
}

export type RunEvent =
  | { k: 'key'; t: number; c: string }
  | { k: 'tap'; t: number }
  | { k: 'throw'; t: number; i: ThrowId };

export type PromptKind = 'throw' | 'word' | 'combo' | 'danceHit' | 'perfect' | 'taps';

export interface Prompt {
  id: number;
  kind: PromptKind;
  start: number;
  end: number;
  item?: ThrowId;
  word?: SecretWord;
  n?: number;
  text: string;
}

export type Effect =
  | { type: 'points'; n: number; combo: number; mult: number }
  | { type: 'milestone'; combo: number }
  | { type: 'super' }
  | { type: 'perfect' }
  | { type: 'dizzy' }
  | { type: 'stunned' }
  | { type: 'move'; id: string }
  | { type: 'outcome'; item: ThrowId; outcome: Outcome; move: string }
  | { type: 'word'; word: SecretWord }
  | { type: 'promptDone'; prompt: Prompt; bonus: number };

export interface RunStats {
  inputs: number;
  perfects: number;
  hits: number;
  danceHits: number;
  dodges: number;
  words: number;
  prompts: number;
  supers: number;
  bestCombo: number;
  dizzies: number;
}

const PROMPT_WORDS: readonly SecretWord[] = ['dance', 'hello', 'party', 'love', 'jump', 'boo', 'sing', 'disco', 'rain', 'magic', 'ninja', 'pizza'];
const PROMPT_ITEMS: readonly ThrowId[] = ['tomato', 'balloon', 'cake', 'flowers', 'ball', 'snowball', 'paint'];
const PROMPT_KINDS: readonly PromptKind[] = ['throw', 'word', 'combo', 'danceHit', 'perfect', 'taps'];
const ITEM_NAMES: Readonly<Record<ThrowId, string>> = {
  tomato: 'a tomato', balloon: 'a water balloon', cake: 'cake', flowers: 'flowers', ball: 'the ball',
  banana: 'a banana peel', snowball: 'a snowball', paint: 'paint',
};

/** The prompt schedule depends only on the seed: one every 6.5 s from 3 s in. */
export function makePrompts(seed: number): Prompt[] {
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const out: Prompt[] = [];
  let last: PromptKind | null = null;
  for (let i = 0, start = 3_000; start + PROMPT_MS <= RUN_MS - 1_000; i++, start += 6_500) {
    const kinds = PROMPT_KINDS.filter((k) => k !== last);
    const kind = pick(kinds, rng);
    last = kind;
    const p: Prompt = { id: i, kind, start, end: start + PROMPT_MS, text: '' };
    switch (kind) {
      case 'throw': p.item = pick(PROMPT_ITEMS, rng); p.text = `Hit it with ${ITEM_NAMES[p.item]}!`; break;
      case 'word': p.word = pick(PROMPT_WORDS, rng); p.text = `Type ${p.word.toUpperCase()}!`; break;
      case 'combo': p.n = pick([6, 8, 10], rng); p.text = `Combo x${p.n}!`; break;
      case 'danceHit': p.text = 'Hit it while it dances!'; break;
      case 'perfect': p.n = 3; p.text = 'Tap on the beat x3!'; break;
      case 'taps': p.n = pick([6, 8], rng); p.text = `Tap ${p.n} times!`; break;
    }
    out.push(p);
  }
  return out;
}

export const tempoFor = (seed: number): number => TEMPOS[seed % TEMPOS.length] as number;

const LETTER = /^[a-z]$/;
export const isRunKey = (c: unknown): c is string => typeof c === 'string' && (LETTER.test(c) || c === ' ' || c === '\n');

export class DanceOff {
  readonly prompts: Prompt[];
  readonly bpm: number;
  score = 0;
  readonly stats: RunStats = { inputs: 0, perfects: 0, hits: 0, danceHits: 0, dodges: 0, words: 0, prompts: 0, supers: 0, bestCombo: 0, dizzies: 0 };
  readonly combo = new Combo();
  private readonly mood = new MoodTracker(0);
  private readonly secrets = new SecretDetector();
  private readonly queue: MoveQueue;
  private readonly outcomeRng: Rng;
  private readonly moveRng: Rng;
  private readonly pool: string[];
  private lastMove: string | null = null;
  private stunnedUntil = -1;
  private lastT = 0;
  private started: string[] = [];
  /** Progress on the active prompt. */
  private progress = { id: -1, count: 0, done: false };

  constructor(readonly header: RunHeader) {
    this.prompts = makePrompts(header.seed);
    this.bpm = tempoFor(header.seed);
    this.outcomeRng = mulberry32(header.seed);
    this.moveRng = mulberry32((header.seed + 0x51ed27) >>> 0);
    this.pool = movePool(header.char, []);
    this.queue = new MoveQueue((m) => this.started.push(m.id));
  }

  get over(): boolean {
    return this.lastT >= RUN_MS;
  }

  promptAt(t: number): Prompt | null {
    return this.prompts.find((p) => t >= p.start && t < p.end) ?? null;
  }

  promptDone(id: number): boolean {
    return this.progress.id === id && this.progress.done;
  }

  promptCount(id: number): number {
    return this.progress.id === id ? this.progress.count : 0;
  }

  /** Is a dance move playing at time t? Throws that hit while dancing score double. */
  dancing(t: number): boolean {
    this.advance(t);
    const cur = this.queue.current;
    if (!cur || t >= cur.endsAt) return false;
    const def = MOVES[cur.id];
    return !!def && DANCING.has(def.kind);
  }

  /**
   * Moves time forward. A waiting move starts exactly when the current one ends,
   * so calling this often (in the browser) or rarely (in a replay) gives the same state.
   * Returns ids of moves that started.
   */
  advance(t: number): string[] {
    const q = this.queue;
    while (q.current && q.pending && q.current.endsAt <= t) q.update(q.current.endsAt);
    q.update(t);
    return this.flushStarted();
  }

  apply(ev: RunEvent): Effect[] {
    const t = ev.t;
    if (t < this.lastT) throw new Error('events out of order');
    this.lastT = t;
    if (t > RUN_MS) return [];
    const fx: Effect[] = this.advance(t).map((id) => ({ type: 'move' as const, id }));
    if (ev.k === 'throw') this.onThrow(ev.i, t, fx);
    else this.onInput(ev, t, fx);
    this.checkCombo(t, fx);
    fx.push(...this.flushStarted().map((id) => ({ type: 'move' as const, id })));
    return fx;
  }

  private flushStarted(): string[] {
    const s = this.started;
    this.started = [];
    return s;
  }

  private duration(id: string): number {
    const d = MOVES[id]?.duration ?? 1000;
    return this.header.reduced ? Math.min(REDUCED_MAX_MS, d) : d;
  }

  private request(id: string, priority: Priority, t: number): void {
    const def = MOVES[id];
    if (!def) return;
    this.queue.request({ id, duration: this.duration(id), lock: def.lock }, priority, t);
  }

  private award(base: number, t: number, fx: Effect[]): void {
    const hit = this.combo.hit(t, base);
    this.score += hit.points;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, hit.combo);
    fx.push({ type: 'points', n: hit.points, combo: hit.combo, mult: hit.mult });
    if (hit.milestone) fx.push({ type: 'milestone', combo: hit.milestone });
    if (hit.superDance) {
      this.score += SUPER_BONUS;
      this.stats.supers++;
      fx.push({ type: 'super' }, { type: 'points', n: SUPER_BONUS, combo: hit.combo, mult: 1 });
      this.request('super', 2, t);
    }
  }

  private onInput(ev: Extract<RunEvent, { k: 'key' | 'tap' }>, t: number, fx: Effect[]): void {
    if (t < this.stunnedUntil) {
      fx.push({ type: 'stunned' });
      return;
    }
    this.stats.inputs++;
    const res = this.mood.input(t, this.combo.count + 1);
    if (res.dizzy) {
      // Mashing too fast: the dancer gets dizzy and inputs do nothing for a moment.
      this.combo.reset();
      this.mood.recover(t);
      this.stunnedUntil = t + STUN_MS;
      this.stats.dizzies++;
      this.request('dizzy', 2, t);
      fx.push({ type: 'dizzy' });
      return;
    }
    const perfect = onBeat(t, this.bpm);
    if (perfect) {
      this.stats.perfects++;
      fx.push({ type: 'perfect' });
    }
    this.award(1 + (perfect ? PERFECT_BONUS : 0), t, fx);

    const p = this.promptAt(t);
    if (ev.k === 'tap') {
      this.request('hop', 1, t);
      if (p?.kind === 'taps') this.bump(p, t, fx);
    } else {
      const word = ev.c === ' ' || ev.c === '\n' ? (this.secrets.clear(), null) : this.secrets.push(ev.c);
      if (word) {
        this.stats.words++;
        this.score += WORD_BONUS;
        fx.push({ type: 'word', word }, { type: 'points', n: WORD_BONUS, combo: this.combo.count, mult: 1 });
        this.request(word === 'dance' ? 'super' : word === 'party' ? 'party' : word === 'jump' ? 'flip' : 'wiggle', 2, t);
        if (p?.kind === 'word' && p.word === word) this.bump(p, t, fx);
      } else if (ev.c === ' ') {
        this.request('party', 1, t);
      } else if (ev.c === '\n') {
        this.request('jump', 1, t);
      } else {
        const id = pickMove(this.pool, this.lastMove, this.moveRng);
        this.lastMove = id;
        this.request(id, 0, t);
      }
    }
    if (perfect && p?.kind === 'perfect') this.bump(p, t, fx);
  }

  private onThrow(item: ThrowId, t: number, fx: Effect[]): void {
    const dancing = this.dancing(t);
    const outcome = decideOutcome(item, this.header.char, { dancing }, this.outcomeRng);
    const r = reactionFor(this.header.char, item, outcome.kind);
    this.request(r.move, 2, t);
    fx.push({ type: 'outcome', item, outcome, move: r.move });
    if (outcome.kind === 'dodge') {
      this.stats.dodges++;
      return;
    }
    if (outcome.points <= 0) return;
    this.stats.hits++;
    if (outcome.bonus) this.stats.danceHits++;
    this.mood.touch(t, this.combo.count + 1);
    this.award(outcome.points, t, fx);
    const p = this.promptAt(t);
    if (p?.kind === 'throw' && p.item === item) this.bump(p, t, fx);
    if (p?.kind === 'danceHit' && outcome.bonus) this.bump(p, t, fx);
  }

  private checkCombo(t: number, fx: Effect[]): void {
    const p = this.promptAt(t);
    if (p?.kind === 'combo' && this.combo.count >= (p.n ?? 0)) this.bump(p, t, fx, p.n);
  }

  /** Counts progress on a prompt and pays the bonus once it is complete. */
  private bump(p: Prompt, t: number, fx: Effect[], set?: number): void {
    if (this.progress.id !== p.id) this.progress = { id: p.id, count: 0, done: false };
    if (this.progress.done) return;
    this.progress.count = set ?? this.progress.count + 1;
    const need = p.kind === 'perfect' || p.kind === 'taps' || p.kind === 'combo' ? (p.n ?? 1) : 1;
    if (this.progress.count < need) return;
    this.progress.done = true;
    const bonus = PROMPT_BONUS + Math.floor((p.end - t) / 1000) * 2;
    this.score += bonus;
    this.stats.prompts++;
    fx.push({ type: 'promptDone', prompt: p, bonus });
  }
}

export const isCharId = (c: unknown): c is CharId => typeof c === 'string' && (CHAR_IDS as readonly string[]).includes(c);
export const isThrowId = (c: unknown): c is ThrowId => typeof c === 'string' && (THROW_IDS as readonly string[]).includes(c);
