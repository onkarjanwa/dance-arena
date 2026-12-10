import type { CharId, Face, Rng, ThrowId } from './types';

export type OutcomeKind = 'hit' | 'dodge' | 'catch' | 'header' | 'bonk' | 'slip' | 'phase';

export interface Outcome {
  kind: OutcomeKind;
  points: number;
  /** Hit while dancing: double points (spec FR17). */
  bonus: boolean;
}

export interface TargetState {
  /** A dance move is playing, so the character cannot dodge. */
  dancing: boolean;
}

export const THROWABLES: Readonly<Record<ThrowId, { label: string; radius: number; spin: number }>> = {
  tomato: { label: 'Tomato', radius: 16, spin: 6 },
  balloon: { label: 'Water balloon', radius: 18, spin: 2 },
  cake: { label: 'Cake', radius: 18, spin: 3 },
  flowers: { label: 'Flowers', radius: 18, spin: 4 },
  ball: { label: 'Ball', radius: 16, spin: 10 },
  banana: { label: 'Banana peel', radius: 16, spin: 8 },
  snowball: { label: 'Snowball', radius: 15, spin: 5 },
  paint: { label: 'Paint balloon', radius: 18, spin: 3 },
};

export const BASE_DODGE = 0.25;
export const DODGE_BY_CHAR: Readonly<Record<CharId, number>> = { blobby: 0.2, bolt: 0.2, sprout: 0.15, puff: 0.25, zib: 0.4, gloop: 0.1, tock: 0.3 };
export const HEADER_CHANCE = 0.6;
export const PUFF_PHASE_CHANCE = 0.4;
export const POINTS: Readonly<Record<OutcomeKind, number>> = { hit: 5, bonk: 5, slip: 4, header: 4, catch: 3, phase: 2, dodge: 0 };

/** Decides what happens when a throwable reaches the character. */
export function decideOutcome(item: ThrowId, char: CharId, state: TargetState, rng: Rng): Outcome {
  const make = (kind: OutcomeKind): Outcome => {
    const bonus = state.dancing && (kind === 'hit' || kind === 'bonk' || kind === 'slip');
    return { kind, bonus, points: POINTS[kind] * (bonus ? 2 : 1) };
  };
  if (item === 'flowers') return make('catch');
  if (item === 'banana') return make('slip');
  if (item === 'ball') {
    if (state.dancing) return make('bonk');
    return make(rng() < HEADER_CHANCE ? 'header' : 'bonk');
  }
  // tomato, cake, balloon, snowball, paint
  if (!state.dancing && rng() < DODGE_BY_CHAR[char]) return make('dodge');
  if (char === 'puff' && (item === 'tomato' || item === 'cake' || item === 'snowball') && rng() < PUFF_PHASE_CHANCE) return make('phase');
  return make('hit');
}

export type Overlay = 'splatRed' | 'splatCream' | 'wet' | 'bouquet' | 'frost' | null;
export type ReactionFx = 'absorb' | 'squirt' | 'sparks' | 'bloom' | 'rain' | 'passThrough' | 'beam' | 'teleport' | 'stars' | 'drips' | 'ice' | 'paint' | 'swallow' | 'gears' | null;

export interface Reaction {
  move: string;
  face: Face | null;
  overlay: Overlay;
  fx: ReactionFx;
  say: string;
}

const R = (move: string, say: string, face: Face | null = null, overlay: Overlay = null, fx: ReactionFx = null): Reaction =>
  ({ move, say, face, overlay, fx });

/** Shared reactions (spec FR16). */
function generic(item: ThrowId, kind: OutcomeKind): Reaction {
  switch (kind) {
    case 'dodge': return R('dodge', 'NYAH!', 'smug');
    case 'catch': return R('bow', 'AWW!', 'blush', 'bouquet');
    case 'header': return R('header', 'GOAL!');
    case 'bonk': return R('bonk', 'OOF!', 'dizzy', null, 'stars');
    case 'slip': return R('slip', 'WHOA!', 'dizzy', null, 'stars');
    case 'phase': return R('giggle', 'HEHE!', null, null, 'passThrough');
    case 'hit':
      if (item === 'balloon') return R('shakeOff', 'BRRR!', 'grumpy', 'wet', 'drips');
      if (item === 'snowball') return R('freeze', 'BRRRR!', 'frozen', 'frost', 'ice');
      if (item === 'paint') return R('paintShake', 'NEW LOOK!', 'blush', null, 'paint');
      return R('splatWipe', item === 'cake' ? 'MMPH!' : 'HEY!', 'grumpy', item === 'cake' ? 'splatCream' : 'splatRed');
  }
}

/** Character-specific twists on the shared reactions (spec FR18). */
export function reactionFor(char: CharId, item: ThrowId, kind: OutcomeKind): Reaction {
  const splatty = item === 'tomato' || item === 'cake';
  switch (char) {
    case 'blobby':
      if (kind === 'hit' && splatty) return R('gulp', 'YUM!', 'blush', null, 'absorb');
      if (kind === 'hit' && item === 'balloon') return R('swell', 'BLORP!', null, null, 'squirt');
      if (kind === 'slip') return R('slide', 'WHEEE!', null, null, null);
      break;
    case 'bolt':
      if (kind === 'hit' && item === 'balloon') return R('shortCircuit', 'BZZT!', 'dizzy', 'wet', 'sparks');
      if (kind === 'hit' && splatty) return R('splatWipe', 'ERROR: FACE', 'grumpy', item === 'cake' ? 'splatCream' : 'splatRed');
      if (kind === 'catch') return R('bow', 'LOVE.EXE', 'hearts', 'bouquet');
      if (kind === 'header') return R('header', 'CLANK!');
      break;
    case 'sprout':
      if (kind === 'hit' && item === 'balloon') return R('grow', 'AHH, WATER!', 'blush', null, 'bloom');
      if (kind === 'catch') return R('bow', 'FLOWER PALS!', 'blush', 'bouquet', 'bloom');
      if (kind === 'slip') return R('slip', 'OOPS!', 'dizzy', null, 'stars');
      break;
    case 'puff':
      if (kind === 'hit' && item === 'balloon') return R('rainOut', 'TOO MUCH!', 'grumpy', null, 'rain');
      if (kind === 'header') return R('giggle', 'BOOP!', null, null, 'passThrough');
      break;
    case 'zib':
      if (kind === 'dodge') return R('teleportDodge', 'TOO SLOW!', 'smug', null, 'teleport');
      if (kind === 'header') return R('beamCatch', 'BEEP BOOP!', 'smug', null, 'beam');
      if (kind === 'hit' && item === 'balloon') return R('shakeOff', 'GLORP!', 'grumpy', 'wet', 'drips');
      break;
    case 'gloop':
      if (kind === 'hit' && (splatty || item === 'snowball')) return R('jiggleCatch', 'SLURP!', 'smug', null, 'swallow');
      if (kind === 'hit' && item === 'paint') return R('wobble', 'FLAVOUR!', 'blush', null, 'paint');
      if (kind === 'bonk') return R('jiggleCatch', 'BOING!', 'smug', null, 'swallow');
      break;
    case 'tock':
      if (kind === 'hit' && item === 'balloon') return R('shortCircuit', 'TICK... TOCK... BLUB', 'dizzy', 'wet', 'gears');
      if (kind === 'bonk' || kind === 'slip') return R('springBoing', 'SPROING!', 'dizzy', null, 'gears');
      if (kind === 'dodge') return R('dodge', 'RIGHT ON TIME!', 'smug');
      break;
  }
  return generic(item, kind);
}
