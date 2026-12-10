import { describe, expect, it } from 'vitest';
import { ADJECTIVES, NOUNS, isGeneratedName, nameText, parseName, randomName } from '../src/names';
import { mulberry32 } from '../src/rng';

describe('generated names', () => {
  it('round-trips through text', () => {
    const r = mulberry32(3);
    for (let i = 0; i < 500; i++) {
      const n = randomName(r);
      expect(parseName(nameText(n))).toEqual(n);
    }
  });
  it('pads the tag to two digits', () => {
    expect(nameText({ adj: 0, noun: 0, tag: 7 })).toBe('Funky Penguin 07');
  });
  it('covers the last word of each list at rng ~1', () => {
    const n = randomName(() => 0.9999999);
    expect(n.adj).toBe(ADJECTIVES.length - 1);
    expect(n.noun).toBe(NOUNS.length - 1);
    expect(n.tag).toBe(99);
  });
  it('rejects anything typed by hand', () => {
    for (const bad of ['', 'Funky Penguin', 'Funky Penguin 7', 'Funky Penguin 007', 'funky penguin 07', 'Rude Word 12',
      'Funky  Penguin 12', 'Funky Penguin 12 ', '<script> Penguin 12', 42, null, undefined, 'x'.repeat(200)]) {
      expect(isGeneratedName(bad)).toBe(false);
    }
  });
  it('has no duplicate words', () => {
    expect(new Set(ADJECTIVES).size).toBe(ADJECTIVES.length);
    expect(new Set(NOUNS).size).toBe(NOUNS.length);
  });
});
