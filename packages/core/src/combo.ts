/** Inputs closer together than this keep the combo going. */
export const COMBO_WINDOW_MS = 1200;
/** A full combo bar: the super dance plays at every multiple of this. */
export const SUPER_AT = 20;
const MILESTONE_STEPS = [5, 10, 15];
export const MAX_MULT = 5;

export interface ComboHit {
  combo: number;
  mult: number;
  points: number;
  /** Set when the combo reaches 5, 10 or 15 within the current bar. */
  milestone: number | null;
  superDance: boolean;
}

export const multiplierFor = (combo: number): number =>
  combo <= 0 ? 1 : Math.min(MAX_MULT, 1 + Math.floor(combo / 5));

export class Combo {
  count = 0;
  best = 0;
  private last = Number.NEGATIVE_INFINITY;

  hit(now: number, base = 1): ComboHit {
    this.count = now - this.last <= COMBO_WINDOW_MS ? this.count + 1 : 1;
    this.last = now;
    this.best = Math.max(this.best, this.count);
    const mult = multiplierFor(this.count);
    const inBar = this.count % SUPER_AT;
    return {
      combo: this.count,
      mult,
      points: Math.max(0, Math.round(base)) * mult,
      milestone: MILESTONE_STEPS.includes(inBar) ? this.count : null,
      superDance: inBar === 0,
    };
  }

  /** Drops the combo once the window has passed. Returns true when it just dropped. */
  tick(now: number): boolean {
    if (this.count > 0 && now - this.last > COMBO_WINDOW_MS) {
      this.count = 0;
      return true;
    }
    return false;
  }

  /** Bar fill from 0 to 1. A full bar shows 1 on the super-dance hit. */
  get fill(): number {
    if (this.count === 0) return 0;
    return (((this.count - 1) % SUPER_AT) + 1) / SUPER_AT;
  }

  reset(): void {
    this.count = 0;
    this.last = Number.NEGATIVE_INFINITY;
  }
}
