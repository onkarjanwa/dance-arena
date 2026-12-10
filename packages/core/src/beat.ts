/** Beat mode (spec FR21). Times are milliseconds from the start of the run or session. */
export const TEMPOS = [96, 112, 128] as const;
export type Tempo = (typeof TEMPOS)[number];
/** An input this close to a beat counts as "Perfect!". */
export const PERFECT_MS = 90;

export const beatMs = (bpm: number): number => 60_000 / bpm;

/** Signed distance in ms from `t` to the nearest beat (negative = early). */
export function beatOffset(t: number, bpm: number, start = 0): number {
  const len = beatMs(bpm);
  const rel = t - start;
  const n = Math.round(rel / len);
  return rel - n * len;
}

export const onBeat = (t: number, bpm: number, start = 0): boolean => Math.abs(beatOffset(t, bpm, start)) <= PERFECT_MS;

/** Index of the beat at or before t (for drawing the pulse). */
export const beatIndex = (t: number, bpm: number, start = 0): number => Math.floor((t - start) / beatMs(bpm));
