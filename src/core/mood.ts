import type { Mood } from './types';

export const BORED_MS = 10_000;
export const SLEEPY_MS = 30_000;
export const DIZZY_WINDOW_MS = 4_000;
export const DIZZY_INPUTS = 24;
export const DIZZY_COOLDOWN_MS = 10_000;
export const HYPER_COMBO = 10;

export interface InputResult {
  /** The inputs were spammed: play the dizzy fall. */
  dizzy: boolean;
  /** The character was asleep and this input woke it. */
  woke: boolean;
  /** The character was bored before this input. */
  wasBored: boolean;
}

export class MoodTracker {
  mood: Mood = 'happy';
  private inputs: number[] = [];
  private lastInput: number;
  private cooldownUntil = Number.NEGATIVE_INFINITY;

  constructor(now: number) {
    this.lastInput = now;
  }

  input(now: number, combo: number): InputResult {
    const woke = this.mood === 'sleepy';
    const wasBored = this.mood === 'bored';
    this.lastInput = now;
    this.inputs.push(now);
    while (this.inputs.length > 0 && (this.inputs[0] as number) <= now - DIZZY_WINDOW_MS) this.inputs.shift();

    if (!woke && this.mood !== 'dizzy' && this.inputs.length >= DIZZY_INPUTS && now >= this.cooldownUntil) {
      this.cooldownUntil = now + DIZZY_COOLDOWN_MS;
      this.inputs = [];
      this.mood = 'dizzy';
      return { dizzy: true, woke, wasBored };
    }
    if (this.mood !== 'dizzy') this.mood = combo >= HYPER_COMBO ? 'hyper' : 'happy';
    return { dizzy: false, woke, wasBored };
  }

  /** Activity that is not a key or tap (a throw landing): resets the idle clock
   * without counting towards dizziness. */
  touch(now: number, combo: number): void {
    this.lastInput = now;
    if (this.mood === 'bored' || this.mood === 'happy' || this.mood === 'hyper') this.mood = combo >= HYPER_COMBO ? 'hyper' : 'happy';
  }

  /** Call regularly. Returns the new mood when it changes on its own. */
  tick(now: number, busy: boolean): Mood | null {
    if (this.mood === 'dizzy' || this.mood === 'sleepy') return null;
    const idle = now - this.lastInput;
    if (busy) return null;
    if (idle >= SLEEPY_MS) return this.set('sleepy');
    if (idle >= BORED_MS && this.mood !== 'bored') return this.set('bored');
    if (this.mood === 'hyper' && idle > 2_000) return this.set('happy');
    return null;
  }

  /** Dizzy is over, or a nap was cut short. */
  recover(now: number): void {
    this.mood = 'happy';
    this.lastInput = now;
  }

  sleep(): void {
    this.mood = 'sleepy';
  }

  private set(m: Mood): Mood {
    this.mood = m;
    return m;
  }
}
