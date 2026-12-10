import { describe, expect, it } from 'vitest';
import { PERFECT_MS, beatIndex, beatMs, beatOffset, onBeat } from '../src/beat';

describe('beat', () => {
  it('measures the distance to the nearest beat', () => {
    expect(beatMs(120)).toBe(500);
    expect(beatOffset(500, 120)).toBe(0);
    expect(beatOffset(520, 120)).toBe(20);
    expect(beatOffset(480, 120)).toBe(-20);
    expect(beatOffset(749, 120)).toBe(249);
    expect(beatOffset(751, 120)).toBe(-249);
  });
  it('counts inputs inside the window as perfect, edges included', () => {
    expect(onBeat(500 + PERFECT_MS, 120)).toBe(true);
    expect(onBeat(500 - PERFECT_MS, 120)).toBe(true);
    expect(onBeat(500 + PERFECT_MS + 1, 120)).toBe(false);
    expect(onBeat(0, 120)).toBe(true);
  });
  it('respects a start offset', () => {
    expect(onBeat(1100, 120, 100)).toBe(true);
    expect(onBeat(1000, 120, 250)).toBe(false);
  });
  it('indexes beats', () => {
    expect(beatIndex(0, 120)).toBe(0);
    expect(beatIndex(499, 120)).toBe(0);
    expect(beatIndex(500, 120)).toBe(1);
  });
});
