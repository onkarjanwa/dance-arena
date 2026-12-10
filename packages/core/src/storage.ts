import { isSecretWord, type SecretWord } from './secrets';
import { CHAR_UNLOCK, HATS, charOpen, hatOpen } from './unlocks';

export const SAVE_KEY = 'dance-arena.v1';

export interface SaveData {
  score: number;
  char: number;
  hat: number;
  muted: boolean;
  words: SecretWord[];
  bestCombo: number;
  hits: number;
}

export const defaultSave = (): SaveData => ({ score: 0, char: 0, hat: 0, muted: false, words: [], bestCombo: 0, hits: 0 });

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 99_999_999) : 0;
const index = (v: unknown, len: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < len ? v : 0;

/** Reads saved progress, repairing anything missing, corrupt or out of range. */
export function parseSave(raw: string | null | undefined): SaveData {
  const out = defaultSave();
  if (!raw) return out;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return out;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
  const d = data as Record<string, unknown>;
  out.score = count(d.score);
  out.bestCombo = count(d.bestCombo);
  out.hits = count(d.hits);
  out.muted = d.muted === true;
  out.char = index(d.char, CHAR_UNLOCK.length);
  out.hat = index(d.hat, HATS.length);
  if (!charOpen(out.score, out.char)) out.char = 0;
  if (!hatOpen(out.score, out.hat)) out.hat = 0;
  if (Array.isArray(d.words)) out.words = [...new Set(d.words.filter(isSecretWord))];
  return out;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** localStorage can be missing or throw (private mode, sandboxed frames). */
export function safeStore(): Store | null {
  try {
    const s = globalThis.localStorage;
    const probe = '__dance_arena_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function loadSave(store: Store | null): SaveData {
  if (!store) return defaultSave();
  try {
    return parseSave(store.getItem(SAVE_KEY));
  } catch {
    return defaultSave();
  }
}

export function writeSave(store: Store | null, data: SaveData): boolean {
  if (!store) return false;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
