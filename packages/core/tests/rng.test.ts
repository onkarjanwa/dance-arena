import { describe, expect, it } from 'vitest';
import { hash32, isSeed, mulberry32, randomSeed } from '../src/rng';

describe('mulberry32', () => {
  it('gives the same sequence for the same seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect(Array.from({ length: 50 }, a)).toEqual(Array.from({ length: 50 }, b));
  });
  it('gives different sequences for different seeds', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
  it('stays in [0, 1) and is roughly uniform', () => {
    const r = mulberry32(7);
    const buckets = [0, 0, 0, 0];
    for (let i = 0; i < 40_000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      buckets[Math.floor(v * 4)]!++;
    }
    for (const b of buckets) expect(b).toBeGreaterThan(9_000);
  });
  it('handles the edge seeds 0 and 2^32 - 1', () => {
    expect(Number.isFinite(mulberry32(0)())).toBe(true);
    expect(Number.isFinite(mulberry32(0xffffffff)())).toBe(true);
  });
});

describe('seeds', () => {
  it('hash32 is stable and unsigned', () => {
    expect(hash32('2026-12-08')).toBe(hash32('2026-12-08'));
    expect(hash32('a')).not.toBe(hash32('b'));
    expect(hash32('anything')).toBeGreaterThanOrEqual(0);
  });
  it('isSeed accepts uint32 only', () => {
    expect(isSeed(0)).toBe(true);
    expect(isSeed(0xffffffff)).toBe(true);
    expect(isSeed(-1)).toBe(false);
    expect(isSeed(0x100000000)).toBe(false);
    expect(isSeed(1.5)).toBe(false);
    expect(isSeed('1')).toBe(false);
  });
  it('randomSeed makes valid seeds', () => {
    expect(isSeed(randomSeed(() => 0.999999999))).toBe(true);
    expect(randomSeed(() => 0)).toBe(0);
  });
});
