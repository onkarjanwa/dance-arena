import { describe, expect, it } from 'vitest';
import { BADGES, emptyTotals, newBadges } from '../src/achievements';
import { dayKey, defaultProfile, parseProfile, weekKey } from '../src/profile';

describe('profile', () => {
  it('falls back to defaults for missing or corrupt data', () => {
    for (const raw of [null, undefined, '', '{', '[]', '"x"', 'null', '42']) expect(parseProfile(raw)).toEqual(defaultProfile());
  });
  it('keeps valid values', () => {
    const p = { ...defaultProfile(), playerId: 'abcdefghij0123456789', name: { adj: 2, noun: 3, tag: 9 }, consent: 'yes',
      badges: ['first', 'share'], bestRandom: 420, dailyDay: '2026-12-08', dailyBest: 300, tutorial: true, volume: 0.5, beat: true, motion: 'reduce',
      totals: { ...emptyTotals(), runs: 3, chars: ['bolt', 'zib'] } };
    expect(parseProfile(JSON.stringify(p))).toEqual(p);
  });
  it('repairs bad values field by field', () => {
    const p = parseProfile(JSON.stringify({ playerId: 'BAD ID', name: { adj: 999, noun: 1, tag: 3 }, consent: 'maybe', badges: ['first', 'hack', 7],
      bestRandom: -5, dailyDay: 'today', volume: 3, beat: 'yes', motion: 'fast', totals: { runs: 'many', hits: 1e12, chars: ['bolt', 'mario'] } }));
    expect(p.playerId).toBeNull();
    expect(p.name).toBeNull();
    expect(p.consent).toBeNull();
    expect(p.badges).toEqual(['first']);
    expect(p.bestRandom).toBe(0);
    expect(p.dailyDay).toBeNull();
    expect(p.volume).toBe(0.8);
    expect(p.beat).toBe(false);
    expect(p.motion).toBe('system');
    expect(p.totals.runs).toBe(0);
    expect(p.totals.hits).toBe(99_999_999);
    expect(p.totals.chars).toEqual(['bolt']);
  });
});

describe('day and week keys', () => {
  it('uses UTC days', () => {
    expect(dayKey(Date.UTC(2026, 11, 8, 23, 59))).toBe('2026-12-08');
    expect(dayKey(Date.UTC(2026, 11, 9, 0, 0))).toBe('2026-12-09');
  });
  it('uses ISO weeks, including across the new year', () => {
    expect(weekKey(Date.UTC(2026, 11, 8))).toBe('2026-W50');
    expect(weekKey(Date.UTC(2026, 11, 7))).toBe('2026-W50'); // Monday
    expect(weekKey(Date.UTC(2026, 11, 6))).toBe('2026-W49'); // Sunday
    expect(weekKey(Date.UTC(2027, 0, 1))).toBe('2026-W53');
    expect(weekKey(Date.UTC(2025, 11, 29))).toBe('2026-W01');
  });
});

describe('badges', () => {
  it('has about 20 unique badges', () => {
    expect(BADGES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
  });
  it('awards each badge exactly once', () => {
    const t = { ...emptyTotals(), runs: 1 };
    expect(newBadges(t, 0, []).map((b) => b.id)).toEqual(['first']);
    expect(newBadges(t, 0, ['first'])).toEqual([]);
  });
  it('awards at thresholds, not before', () => {
    expect(newBadges({ ...emptyTotals(), bestRun: 299 }, 0, []).map((b) => b.id)).toEqual([]);
    expect(newBadges({ ...emptyTotals(), bestRun: 300 }, 0, []).map((b) => b.id)).toEqual(['s300']);
    expect(newBadges(emptyTotals(), 16, []).map((b) => b.id)).toEqual(['words8', 'words16']);
    expect(newBadges({ ...emptyTotals(), chars: ['a', 'b', 'c', 'd'] }, 0, [])).toEqual([]);
  });
});
