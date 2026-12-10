export type UnlockKind = 'char' | 'hat' | 'move';

export interface Unlock {
  kind: UnlockKind;
  /** Index in the character list or hat list; for moves, the move id. */
  id: string;
  index: number;
  label: string;
  at: number;
}

/** Stars needed per character, in roster order (Blobby, Bolt, Sprout, Puff, Zib, Gloop, Tock). */
export const CHAR_UNLOCK = [0, 0, 0, 60, 150, 220, 300] as const;
export const HATS = ['none', 'party', 'propeller', 'crown', 'wizard'] as const;
export type HatId = (typeof HATS)[number];
export const HAT_UNLOCK = [0, 25, 100, 250, 400] as const;
export const HAT_LABELS = ['No hat', 'Party hat', 'Propeller cap', 'Royal crown', 'Wizard hat'] as const;
export const MOVE_UNLOCKS = [
  { id: 'moonwalk', label: 'Moonwalk move', at: 40 },
  { id: 'helicopter', label: 'Helicopter move', at: 200 },
  { id: 'headspin', label: 'Headspin move', at: 320 },
] as const;

export const UNLOCKS: readonly Unlock[] = [
  ...CHAR_UNLOCK.map((at, index) => ({ kind: 'char' as const, id: String(index), index, label: '', at })),
  ...HAT_UNLOCK.map((at, index) => ({ kind: 'hat' as const, id: HATS[index] as string, index, label: HAT_LABELS[index] as string, at })),
  ...MOVE_UNLOCKS.map((m, index) => ({ kind: 'move' as const, id: m.id, index, label: m.label, at: m.at })),
]
  .filter((u) => u.at > 0)
  .sort((a, b) => a.at - b.at);

export const isOpen = (score: number, at: number): boolean => score >= at;
export const charOpen = (score: number, i: number): boolean => i >= 0 && i < CHAR_UNLOCK.length && isOpen(score, CHAR_UNLOCK[i] as number);
export const hatOpen = (score: number, i: number): boolean => i >= 0 && i < HAT_UNLOCK.length && isOpen(score, HAT_UNLOCK[i] as number);

/** Everything unlocked by going from `before` to `after` stars. */
export const crossed = (before: number, after: number): Unlock[] =>
  UNLOCKS.filter((u) => before < u.at && after >= u.at);

export const nextUnlock = (score: number): Unlock | null => UNLOCKS.find((u) => u.at > score) ?? null;

export const openMoves = (score: number): string[] => MOVE_UNLOCKS.filter((m) => score >= m.at).map((m) => m.id);

/** Next unlocked hat after `current`, wrapping back to "no hat". */
export const nextHat = (score: number, current: number): number => {
  for (let step = 1; step <= HATS.length; step++) {
    const i = (current + step) % HATS.length;
    if (hatOpen(score, i)) return i;
  }
  return 0;
};
