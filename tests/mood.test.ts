import { describe, expect, it } from 'vitest';
import { BORED_MS, DIZZY_COOLDOWN_MS, DIZZY_INPUTS, DIZZY_WINDOW_MS, MoodTracker, SLEEPY_MS } from '../src/core/mood';

const spam = (m: MoodTracker, start: number, n: number, gap = 50) => {
  let r = m.input(start, 1);
  for (let i = 1; i < n; i++) r = m.input(start + i * gap, 1);
  return r;
};

describe('MoodTracker', () => {
  it('gets bored after 10 s without input, not before', () => {
    const m = new MoodTracker(0);
    expect(m.tick(BORED_MS - 1, false)).toBeNull();
    expect(m.tick(BORED_MS, false)).toBe('bored');
    expect(m.tick(BORED_MS + 100, false)).toBeNull();
  });

  it('does not get bored while a move is playing', () => {
    const m = new MoodTracker(0);
    expect(m.tick(BORED_MS + 5, true)).toBeNull();
    expect(m.mood).toBe('happy');
  });

  it('falls asleep after 30 s and the next input wakes it', () => {
    const m = new MoodTracker(0);
    m.tick(BORED_MS, false);
    expect(m.tick(SLEEPY_MS, false)).toBe('sleepy');
    expect(m.tick(SLEEPY_MS + 5000, false)).toBeNull();
    const r = m.input(SLEEPY_MS + 6000, 1);
    expect(r.woke).toBe(true);
    expect(r.dizzy).toBe(false);
  });

  it('reports that it was bored on the next input', () => {
    const m = new MoodTracker(0);
    m.tick(BORED_MS, false);
    expect(m.input(BORED_MS + 1, 1).wasBored).toBe(true);
    expect(m.mood).toBe('happy');
  });

  it('gets dizzy at exactly the spam threshold inside the window', () => {
    const m = new MoodTracker(0);
    expect(spam(m, 0, DIZZY_INPUTS - 1).dizzy).toBe(false);
    expect(m.input(2000, 1).dizzy).toBe(true);
    expect(m.mood).toBe('dizzy');
  });

  it('only counts inputs from the last 4 seconds', () => {
    const m = new MoodTracker(0);
    const gap = Math.ceil(DIZZY_WINDOW_MS / (DIZZY_INPUTS - 2));
    expect(spam(m, 0, DIZZY_INPUTS * 2, gap).dizzy).toBe(false);
  });

  it('cools down before it can get dizzy again', () => {
    const m = new MoodTracker(0);
    expect(spam(m, 0, DIZZY_INPUTS).dizzy).toBe(true);
    m.recover(2000);
    expect(spam(m, 2000, DIZZY_INPUTS).dizzy).toBe(false);
    m.recover(DIZZY_COOLDOWN_MS + 100);
    expect(spam(m, DIZZY_COOLDOWN_MS + 100, DIZZY_INPUTS).dizzy).toBe(true);
  });

  it('stays dizzy until recovered, ignoring ticks', () => {
    const m = new MoodTracker(0);
    spam(m, 0, DIZZY_INPUTS);
    expect(m.tick(60_000, false)).toBeNull();
    expect(m.mood).toBe('dizzy');
    m.input(60_001, 1);
    expect(m.mood).toBe('dizzy');
    m.recover(60_002);
    expect(m.mood).toBe('happy');
  });

  it('turns hyper on a big combo and calms down when idle', () => {
    const m = new MoodTracker(0);
    m.input(100, 10);
    expect(m.mood).toBe('hyper');
    expect(m.tick(1000, false)).toBeNull();
    expect(m.tick(2200, false)).toBe('happy');
  });

  it('can be sent to sleep by a secret word', () => {
    const m = new MoodTracker(0);
    m.sleep();
    expect(m.mood).toBe('sleepy');
    expect(m.input(10, 1).woke).toBe(true);
  });
});

describe('MoodTracker.touch', () => {
  it('resets the idle clock without counting towards dizziness', () => {
    const m = new MoodTracker(0);
    for (let i = 0; i < DIZZY_INPUTS - 1; i++) m.input(i * 10, 1);
    for (let i = 0; i < 10; i++) m.touch(300 + i, 1);
    expect(m.mood).toBe('happy');
    expect(m.tick(300 + BORED_MS - 1, false)).toBeNull();
    expect(m.input(400, 1).dizzy).toBe(true);
  });

  it('ends boredom but does not wake a sleeper or cure dizziness', () => {
    const m = new MoodTracker(0);
    m.tick(BORED_MS, false);
    m.touch(BORED_MS + 1, 1);
    expect(m.mood).toBe('happy');
    m.sleep();
    m.touch(BORED_MS + 2, 1);
    expect(m.mood).toBe('sleepy');
  });
});
