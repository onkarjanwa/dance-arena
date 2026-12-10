/** v2 local profile: Dance-Off totals, badges, name, settings (spec FR24, FR27, FR30, FR31). */
import { emptyTotals, BADGES, type Totals } from './achievements';
import { parseName, nameText, type PlayerName } from './names';
import { isCharId } from './danceoff';

export const PROFILE_KEY = 'dance-arena.profile.v2';

export type Consent = 'yes' | 'no' | null;
export type MotionPref = 'system' | 'reduce' | 'full';

export interface Profile {
  playerId: string | null;
  name: PlayerName | null;
  totals: Totals;
  badges: string[];
  bestRandom: number;
  /** Last UTC day (YYYY-MM-DD) a ranked daily run was used. */
  dailyDay: string | null;
  dailyBest: number;
  consent: Consent;
  tutorial: boolean;
  volume: number;
  /** Play the beat in free play too (Dance-Off always has it). */
  beat: boolean;
  motion: MotionPref;
}

export const defaultProfile = (): Profile => ({
  playerId: null, name: null, totals: emptyTotals(), badges: [], bestRandom: 0, dailyDay: null, dailyBest: 0,
  consent: null, tutorial: false, volume: 0.8, beat: false, motion: 'system',
});

const num = (v: unknown, max = 99_999_999): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), max) : 0;
const PLAYER_ID = /^[a-z0-9]{16,40}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseProfile(raw: string | null | undefined): Profile {
  const out = defaultProfile();
  if (!raw) return out;
  let d: Record<string, unknown>;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
    d = v as Record<string, unknown>;
  } catch {
    return out;
  }
  if (typeof d.playerId === 'string' && PLAYER_ID.test(d.playerId)) out.playerId = d.playerId;
  if (d.name && typeof d.name === 'object') {
    const n = d.name as Record<string, unknown>;
    const parsed = parseName(nameText({ adj: num(n.adj), noun: num(n.noun), tag: num(n.tag, 99) }));
    if (parsed && parsed.adj === n.adj && parsed.noun === n.noun) out.name = parsed;
  }
  if (d.totals && typeof d.totals === 'object') {
    const t = d.totals as Record<string, unknown>;
    const base = emptyTotals();
    for (const k of Object.keys(base) as (keyof Totals)[]) {
      if (k === 'chars') continue;
      (base[k] as number) = num(t[k]);
    }
    if (Array.isArray(t.chars)) base.chars = [...new Set(t.chars.filter(isCharId))];
    out.totals = base;
  }
  if (Array.isArray(d.badges)) out.badges = [...new Set(d.badges.filter((b): b is string => typeof b === 'string' && BADGES.some((x) => x.id === b)))];
  out.bestRandom = num(d.bestRandom);
  out.dailyBest = num(d.dailyBest);
  if (typeof d.dailyDay === 'string' && DAY.test(d.dailyDay)) out.dailyDay = d.dailyDay;
  if (d.consent === 'yes' || d.consent === 'no') out.consent = d.consent;
  out.tutorial = d.tutorial === true;
  if (typeof d.volume === 'number' && d.volume >= 0 && d.volume <= 1) out.volume = d.volume;
  out.beat = d.beat === true;
  if (d.motion === 'reduce' || d.motion === 'full') out.motion = d.motion;
  return out;
}

/** Today's UTC day key, used for the daily board. */
export const dayKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** ISO week key (YYYY-Www) for the weekly board. */
export function weekKey(ms: number): string {
  const d = new Date(ms);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const week = 1 + Math.floor((thursday.getTime() - yearStart) / 86_400_000 / 7);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
