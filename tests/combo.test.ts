import { describe, expect, it } from 'vitest';
import { COMBO_WINDOW_MS, Combo, MAX_MULT, SUPER_AT, multiplierFor } from '../src/core/combo';

describe('Combo', () => {
  it('starts at 1 and keeps going inside the window, inclusive', () => {
    const c = new Combo();
    expect(c.hit(0).combo).toBe(1);
    expect(c.hit(COMBO_WINDOW_MS).combo).toBe(2);
    expect(c.hit(COMBO_WINDOW_MS * 2 + 1).combo).toBe(1);
  });

  it('caps the multiplier', () => {
    expect(multiplierFor(0)).toBe(1);
    expect(multiplierFor(4)).toBe(1);
    expect(multiplierFor(5)).toBe(2);
    expect(multiplierFor(1000)).toBe(MAX_MULT);
    expect(multiplierFor(-3)).toBe(1);
  });

  it('reports milestones at 5, 10, 15 and the super dance at every full bar', () => {
    const c = new Combo();
    const seen: Record<string, number[]> = { milestone: [], super: [] };
    for (let i = 1; i <= SUPER_AT * 2 + 5; i++) {
      const h = c.hit(i * 100);
      if (h.milestone) seen.milestone!.push(h.milestone);
      if (h.superDance) seen.super!.push(h.combo);
    }
    expect(seen.milestone).toEqual([5, 10, 15, 25, 30, 35, 45]);
    expect(seen.super).toEqual([20, 40]);
  });

  it('scores base points times the multiplier and never negative', () => {
    const c = new Combo();
    for (let i = 0; i < 4; i++) c.hit(i);
    expect(c.hit(5, 3).points).toBe(6); // combo 5 -> x2
    expect(c.hit(6, -10).points).toBe(0);
  });

  it('fills the bar and shows it full on the super-dance hit', () => {
    const c = new Combo();
    expect(c.fill).toBe(0);
    c.hit(0);
    expect(c.fill).toBeCloseTo(1 / SUPER_AT);
    for (let i = 1; i < SUPER_AT; i++) c.hit(i);
    expect(c.fill).toBe(1);
    c.hit(SUPER_AT);
    expect(c.fill).toBeCloseTo(1 / SUPER_AT);
  });

  it('drops only after the window passes, once', () => {
    const c = new Combo();
    c.hit(1000);
    expect(c.tick(1000 + COMBO_WINDOW_MS)).toBe(false);
    expect(c.tick(1001 + COMBO_WINDOW_MS)).toBe(true);
    expect(c.count).toBe(0);
    expect(c.tick(5000)).toBe(false);
  });

  it('remembers the best combo and resets cleanly', () => {
    const c = new Combo();
    for (let i = 0; i < 7; i++) c.hit(i);
    c.reset();
    expect(c.count).toBe(0);
    expect(c.best).toBe(7);
    expect(c.hit(10).combo).toBe(1);
  });
});
