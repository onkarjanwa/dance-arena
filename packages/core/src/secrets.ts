export const SECRET_WORDS = [
  'dance', 'hello', 'sleep', 'party', 'love', 'jump', 'boo', 'sing',
  'friend', 'disco', 'giant', 'tiny', 'rain', 'magic', 'ninja', 'pizza',
] as const;
export type SecretWord = (typeof SECRET_WORDS)[number];

const LETTER = /^[a-z]$/i;

export const isSecretWord = (w: unknown): w is SecretWord =>
  typeof w === 'string' && (SECRET_WORDS as readonly string[]).includes(w);

/** Watches typed letters and reports a secret word the moment it is completed. */
export class SecretDetector {
  private buf = '';
  private readonly words: readonly SecretWord[];

  constructor(words: readonly SecretWord[] = SECRET_WORDS, private readonly max = 12) {
    // Longest first so a long word wins over a short word it ends with.
    this.words = [...words].sort((a, b) => b.length - a.length);
  }

  push(ch: string): SecretWord | null {
    if (!LETTER.test(ch)) {
      this.buf = '';
      return null;
    }
    this.buf = (this.buf + ch.toLowerCase()).slice(-this.max);
    const hit = this.words.find((w) => this.buf.endsWith(w)) ?? null;
    if (hit) this.buf = '';
    return hit;
  }

  back(): void {
    this.buf = this.buf.slice(0, -1);
  }

  clear(): void {
    this.buf = '';
  }
}

/** The word shown in the speech bubble while typing. */
export class WordBuffer {
  text = '';
  constructor(private readonly max = 14) {}

  push(ch: string): string {
    if (ch === ' ') this.text = '';
    else this.text = (this.text + ch.toUpperCase()).slice(-this.max);
    return this.text;
  }

  back(): string {
    this.text = this.text.slice(0, -1);
    return this.text;
  }

  take(): string {
    const t = this.text;
    this.text = '';
    return t;
  }
}
