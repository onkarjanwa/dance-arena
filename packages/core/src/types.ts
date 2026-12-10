export type CharId = 'blobby' | 'bolt' | 'sprout' | 'puff' | 'zib' | 'gloop' | 'tock';
export type ThrowId = 'tomato' | 'balloon' | 'cake' | 'flowers' | 'ball' | 'banana' | 'snowball' | 'paint';
export type Mood = 'happy' | 'hyper' | 'bored' | 'sleepy' | 'dizzy';
export type Face = 'grumpy' | 'smug' | 'blush' | 'hearts' | 'dizzy' | 'sleep' | 'frozen';
/** Returns a number in [0, 1). Injected so game logic is deterministic in tests. */
export type Rng = () => number;

export const CHAR_IDS: readonly CharId[] = ['blobby', 'bolt', 'sprout', 'puff', 'zib', 'gloop', 'tock'];
export const THROW_IDS: readonly ThrowId[] = ['tomato', 'balloon', 'cake', 'flowers', 'ball', 'banana', 'snowball', 'paint'];

export const pick = <T>(list: readonly T[], rng: Rng): T => {
  if (list.length === 0) throw new Error('pick from empty list');
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))] as T;
};
