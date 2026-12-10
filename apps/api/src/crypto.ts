import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const hmac = (secret: string, text: string): string => createHmac('sha256', secret).update(text).digest('base64url');

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Run token: binds the run id, seed, mode, day, player and start time (decision D-017). */
export interface TokenFields {
  runId: string;
  seed: number;
  mode: string;
  day: string;
  playerId: string;
  startedAt: number;
}
const tokenText = (f: TokenFields) => [f.runId, f.seed, f.mode, f.day, f.playerId, f.startedAt].join('|');
export const signRun = (secret: string, f: TokenFields): string => hmac(secret, tokenText(f));
export const verifyRun = (secret: string, f: TokenFields, token: string): boolean => typeof token === 'string' && safeEqual(signRun(secret, f), token);

/** The daily seed is the same for everyone but can't be guessed ahead of time. */
export const dailySeed = (secret: string, day: string): number => createHmac('sha256', secret).update(`daily:${day}`).digest().readUInt32BE(0);

export const randomSeed = (): number => randomBytes(4).readUInt32BE(0);

/** Salted, per-day hash of an IP address. The raw IP is never stored. */
export const ipHash = (salt: string, day: string, ip: string): string =>
  createHash('sha256').update(`${salt}|${day}|${ip}`).digest('hex').slice(0, 24);

/** "salt:hash" scrypt password hash, used for the admin password. */
export function hashPassword(password: string, salt = randomBytes(16).toString('hex')): string {
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}
export function checkPassword(stored: string, password: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  return safeEqual(scryptSync(password, salt, 32).toString('hex'), hash);
}
