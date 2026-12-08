/**
 * Move queue (spec FR5): only one move plays at a time.
 *
 * - priority 0 (a key press): waits for the current move. Only the newest
 *   waiting move is kept, so mashing keys never builds a long backlog.
 * - priority 1 (a click hop): cuts off an ordinary move straight away.
 * - priority 2 (super dance, dizzy, secret words, throwable hits): cuts off anything.
 * - Locked moves (party, super, reactions...) ignore priority 0 and 1.
 */
export type Priority = 0 | 1 | 2;

export interface QueuedMove {
  id: string;
  duration: number;
  lock?: boolean;
}

export type RequestResult = 'started' | 'queued' | 'dropped';

interface Playing {
  id: string;
  endsAt: number;
  lock: boolean;
}

export class MoveQueue {
  current: Playing | null = null;
  pending: QueuedMove | null = null;

  constructor(private readonly start: (move: QueuedMove) => void) {}

  request(move: QueuedMove, priority: Priority, now: number): RequestResult {
    this.update(now);
    if (!this.current || priority === 2 || (priority === 1 && !this.current.lock)) {
      this.pending = null;
      this.begin(move, now);
      return 'started';
    }
    if (this.current.lock) return 'dropped';
    this.pending = move;
    return 'queued';
  }

  /** Ends a finished move and starts the waiting one. Returns the id it started, if any. */
  update(now: number): string | null {
    if (this.current && now >= this.current.endsAt) this.current = null;
    if (!this.current && this.pending) {
      const next = this.pending;
      this.pending = null;
      this.begin(next, now);
      return next.id;
    }
    return null;
  }

  /** Holds the queue for something that is not a single move, such as a nap or a duo. */
  hold(id: string, ms: number, now: number): void {
    this.pending = null;
    this.current = { id, endsAt: now + ms, lock: true };
  }

  release(): void {
    this.current = null;
  }

  busy(now: number): boolean {
    return this.current !== null && now < this.current.endsAt;
  }

  locked(now: number): boolean {
    return this.busy(now) && (this.current?.lock ?? false);
  }

  clear(): void {
    this.current = null;
    this.pending = null;
  }

  private begin(move: QueuedMove, now: number): void {
    this.current = { id: move.id, endsAt: now + move.duration, lock: move.lock === true };
    this.start(move);
  }
}
