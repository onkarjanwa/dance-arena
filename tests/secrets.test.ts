import { describe, expect, it } from 'vitest';
import { SECRET_WORDS, SecretDetector, WordBuffer, isSecretWord } from '../src/core/secrets';

const typeAll = (d: SecretDetector, s: string) => [...s].map((c) => d.push(c)).filter(Boolean);

describe('SecretDetector', () => {
  it('finds every secret word', () => {
    for (const w of SECRET_WORDS) expect(typeAll(new SecretDetector(), w)).toEqual([w]);
  });

  it('ignores case and leading letters', () => {
    expect(typeAll(new SecretDetector(), 'xxHeLLo')).toEqual(['hello']);
    expect(typeAll(new SecretDetector(), 'ddance')).toEqual(['dance']);
  });

  it('is broken by a space, digit or symbol', () => {
    expect(typeAll(new SecretDetector(), 'dan ce')).toEqual([]);
    expect(typeAll(new SecretDetector(), 'da1nce')).toEqual([]);
  });

  it('clears after a match so letters are not reused', () => {
    expect(typeAll(new SecretDetector(), 'hellohello')).toEqual(['hello', 'hello']);
    expect(typeAll(new SecretDetector(), 'boo' + 'o')).toEqual(['boo']);
  });

  it('prefers the longer word when one ends with another', () => {
    const d = new SecretDetector(['boo', 'taboo' as never]);
    expect(typeAll(d, 'taboo')).toEqual(['taboo']);
  });

  it('supports backspace', () => {
    const d = new SecretDetector();
    typeAll(d, 'dancx');
    d.back();
    expect(d.push('e')).toBe('dance');
  });

  it('only remembers the last letters', () => {
    const d = new SecretDetector(SECRET_WORDS, 4);
    expect(typeAll(d, 'hello')).toEqual([]);
  });

  it('validates saved words', () => {
    expect(isSecretWord('dance')).toBe(true);
    expect(isSecretWord('DANCE')).toBe(false);
    expect(isSecretWord(3)).toBe(false);
  });
});

describe('WordBuffer', () => {
  it('builds an upper-case word, resets on space and trims to the max', () => {
    const b = new WordBuffer(5);
    ['h', 'e', 'y'].forEach((c) => b.push(c));
    expect(b.text).toBe('HEY');
    b.push(' ');
    expect(b.text).toBe('');
    'abcdefg'.split('').forEach((c) => b.push(c));
    expect(b.text).toBe('CDEFG');
    expect(b.back()).toBe('CDEF');
    expect(b.take()).toBe('CDEF');
    expect(b.text).toBe('');
    expect(new WordBuffer().back()).toBe('');
  });
});

describe('SecretDetector after a match', () => {
  it('does not report the same word again from leftover letters', () => {
    const d = new SecretDetector();
    expect(typeAll(d, 'dance')).toEqual(['dance']);
    expect(d.push('e')).toBeNull();
    expect(typeAll(d, 'ance')).toEqual([]);
  });
});
