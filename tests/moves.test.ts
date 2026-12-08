import { describe, expect, it } from 'vitest';
import { MOVES, SHARED_MOVES, SIGNATURES, movePool, pickMove } from '../src/core/moves';
import { CHAR_IDS } from '../src/core/types';
import { MOVE_UNLOCKS } from '../src/core/unlocks';

describe('moves', () => {
  it('has at least 5 shared moves (M1)', () => {
    expect(SHARED_MOVES.length).toBeGreaterThanOrEqual(5);
  });

  it('keeps every dance and signature move between 1 and 2 seconds (FR5)', () => {
    for (const m of Object.values(MOVES)) {
      if (m.kind === 'dance' || m.kind === 'signature' || m.kind === 'unlockable') {
        expect(m.duration, m.id).toBeGreaterThanOrEqual(1000);
        expect(m.duration, m.id).toBeLessThanOrEqual(2000);
      }
    }
  });

  it('gives each character 2 to 3 signature moves that exist (M2)', () => {
    for (const c of CHAR_IDS) {
      expect(SIGNATURES[c].length).toBeGreaterThanOrEqual(2);
      expect(SIGNATURES[c].length).toBeLessThanOrEqual(3);
      for (const id of SIGNATURES[c]) expect(MOVES[id]?.kind).toBe('signature');
    }
  });

  it('has well-formed keyframes with one transform list per move', () => {
    for (const m of Object.values(MOVES)) {
      expect(m.frames.length, m.id).toBeGreaterThanOrEqual(2);
      expect(m.frames[0]?.offset, m.id).toBe(0);
      expect(m.frames[m.frames.length - 1]?.offset, m.id).toBe(1);
      const offs = m.frames.map((f) => f.offset ?? 0);
      expect(offs, m.id).toEqual([...offs].sort((a, b) => a - b));
      const shapes = new Set(m.frames.map((f) => f.transform.replace(/-?[\d.]+/g, 'n')));
      expect(shapes.size, m.id).toBe(1);
    }
  });

  it('includes unlocked moves in the pool and weights signatures', () => {
    const pool = movePool('bolt', ['moonwalk', 'nonexistent']);
    expect(pool).toContain('moonwalk');
    expect(pool).not.toContain('nonexistent');
    expect(pool.filter((m) => m === 'robot').length).toBe(2);
    for (const u of MOVE_UNLOCKS) expect(MOVES[u.id]).toBeDefined();
  });

  it('never repeats the last move unless it is the only one', () => {
    const pool = movePool('zib', []);
    for (let i = 0; i < 50; i++) {
      const r = i / 50;
      expect(pickMove(pool, 'spin', () => r)).not.toBe('spin');
    }
    expect(pickMove(['spin'], 'spin', () => 0.5)).toBe('spin');
    expect(pickMove(pool, null, () => 0.999999)).toBe(pool[pool.length - 1]);
  });
});
