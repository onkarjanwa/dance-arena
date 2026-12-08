import { describe, expect, it } from 'vitest';
import { SAVE_KEY, defaultSave, loadSave, parseSave, writeSave } from '../src/core/storage';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('parseSave', () => {
  it('returns defaults for missing, broken or wrong-shaped data', () => {
    for (const raw of [null, undefined, '', 'not json', '[]', '"str"', '42', 'null']) expect(parseSave(raw)).toEqual(defaultSave());
  });

  it('round-trips good data', () => {
    const d = { score: 300, char: 4, hat: 3, muted: true, words: ['dance', 'love'], bestCombo: 22, hits: 9 };
    expect(parseSave(JSON.stringify(d))).toEqual(d);
  });

  it('repairs bad numbers', () => {
    const p = parseSave(JSON.stringify({ score: -5, bestCombo: 'x', hits: 1e30 }));
    expect(p.score).toBe(0);
    expect(p.bestCombo).toBe(0);
    expect(p.hits).toBe(99_999_999);
    expect(parseSave('{"score":12.9}').score).toBe(12);
    expect(parseSave('{"score":1e999}').score).toBe(0);
  });

  it('never selects a locked or unknown character or hat', () => {
    expect(parseSave(JSON.stringify({ score: 0, char: 4, hat: 4 }))).toMatchObject({ char: 0, hat: 0 });
    expect(parseSave(JSON.stringify({ score: 999, char: 7, hat: -1 }))).toMatchObject({ char: 0, hat: 0 });
    expect(parseSave(JSON.stringify({ score: 999, char: 1.5 }))).toMatchObject({ char: 0 });
  });

  it('keeps only known secret words, once each', () => {
    expect(parseSave(JSON.stringify({ words: ['dance', 'dance', 'hack', 7, null, 'love'] })).words).toEqual(['dance', 'love']);
  });

  it('only treats true as muted', () => {
    expect(parseSave('{"muted":"yes"}').muted).toBe(false);
  });
});

describe('loadSave / writeSave', () => {
  it('saves under the versioned key and loads it back', () => {
    const s = mem();
    const d = { ...defaultSave(), score: 77 };
    expect(writeSave(s, d)).toBe(true);
    expect(s.m.has(SAVE_KEY)).toBe(true);
    expect(loadSave(s).score).toBe(77);
  });

  it('survives storage that is missing or throws', () => {
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } };
    expect(loadSave(null)).toEqual(defaultSave());
    expect(loadSave(broken)).toEqual(defaultSave());
    expect(writeSave(null, defaultSave())).toBe(false);
    expect(writeSave(broken, defaultSave())).toBe(false);
  });
});
