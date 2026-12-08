import { describe, expect, it } from 'vitest';
import { CHAR_UNLOCK, HATS, HAT_UNLOCK, UNLOCKS, charOpen, crossed, hatOpen, nextHat, nextUnlock, openMoves } from '../src/core/unlocks';

describe('unlocks', () => {
  it('starts with three dancers and no hats', () => {
    expect([0, 1, 2, 3, 4].map((i) => charOpen(0, i))).toEqual([true, true, true, false, false]);
    expect(hatOpen(0, 0)).toBe(true);
    expect(hatOpen(0, 1)).toBe(false);
  });

  it('rejects out-of-range indexes', () => {
    expect(charOpen(99999, -1)).toBe(false);
    expect(charOpen(99999, CHAR_UNLOCK.length)).toBe(false);
    expect(hatOpen(99999, HATS.length)).toBe(false);
  });

  it('lists unlocks crossed, inclusive of the threshold, exclusive of the start', () => {
    expect(crossed(0, 24)).toEqual([]);
    expect(crossed(24, 25).map((u) => u.label)).toEqual(['Party hat']);
    expect(crossed(25, 26)).toEqual([]);
    const big = crossed(0, 1000);
    expect(big.length).toBe(UNLOCKS.length);
    expect(big.map((u) => u.at)).toEqual([...big.map((u) => u.at)].sort((a, b) => a - b));
  });

  it('gives the next unlock or null when everything is open', () => {
    expect(nextUnlock(0)?.at).toBe(25);
    expect(nextUnlock(10_000)).toBeNull();
  });

  it('cycles through unlocked hats only, wrapping to no hat', () => {
    expect(nextHat(0, 0)).toBe(0);
    expect(nextHat(HAT_UNLOCK[2], 0)).toBe(1);
    expect(nextHat(HAT_UNLOCK[2], 1)).toBe(2);
    expect(nextHat(HAT_UNLOCK[2], 2)).toBe(0);
    expect(nextHat(10_000, 4)).toBe(0);
  });

  it('opens extra moves by score', () => {
    expect(openMoves(0)).toEqual([]);
    expect(openMoves(40)).toEqual(['moonwalk']);
    expect(openMoves(10_000)).toEqual(['moonwalk', 'helicopter', 'headspin']);
  });

  it('includes hats, moves and characters (spec FR11)', () => {
    const kinds = new Set(UNLOCKS.map((u) => u.kind));
    expect(kinds).toEqual(new Set(['char', 'hat', 'move']));
  });
});
