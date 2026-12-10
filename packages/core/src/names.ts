import type { Rng } from './types';

/**
 * Generated player names (spec FR31, decision D-019). Players can only pick from
 * these lists, so no typed text ever reaches the leaderboard.
 * Words were chosen to be kid-safe on their own and in any combination.
 */
export const ADJECTIVES = [
  'Funky', 'Cosmic', 'Bouncy', 'Groovy', 'Sparkly', 'Jolly', 'Zippy', 'Wiggly',
  'Snazzy', 'Dizzy', 'Sunny', 'Fizzy', 'Jazzy', 'Peppy', 'Breezy', 'Giggly',
  'Twirly', 'Shiny', 'Bubbly', 'Speedy', 'Mighty', 'Lucky', 'Happy', 'Comfy',
  'Neon', 'Turbo', 'Super', 'Mega', 'Pixel', 'Disco', 'Rocket', 'Starry',
  'Brave', 'Clever', 'Swift', 'Gentle', 'Plucky', 'Witty', 'Sleepy', 'Sunny-Side',
  'Fluffy', 'Spicy', 'Minty', 'Golden', 'Silver', 'Rainbow', 'Electric', 'Wobbly',
] as const;

export const NOUNS = [
  'Penguin', 'Noodle', 'Pickle', 'Waffle', 'Muffin', 'Panda', 'Otter', 'Comet',
  'Robot', 'Dragon', 'Llama', 'Taco', 'Donut', 'Rocket', 'Unicorn', 'Koala',
  'Badger', 'Pancake', 'Sprinkle', 'Narwhal', 'Hedgehog', 'Dolphin', 'Gecko', 'Meteor',
  'Bean', 'Cupcake', 'Jellybean', 'Pretzel', 'Raccoon', 'Walrus', 'Yeti', 'Wizard',
  'Ninja', 'Pirate', 'Astronaut', 'Dancer', 'Drummer', 'Banjo', 'Kazoo', 'Tuba',
  'Cactus', 'Mango', 'Peach', 'Pumpkin', 'Turnip', 'Moose', 'Owl', 'Frog',
] as const;

export interface PlayerName {
  adj: number;
  noun: number;
  tag: number;
}

export const nameText = (n: PlayerName): string =>
  `${ADJECTIVES[n.adj] ?? ADJECTIVES[0]} ${NOUNS[n.noun] ?? NOUNS[0]} ${String(n.tag).padStart(2, '0')}`;

export function randomName(rng: Rng): PlayerName {
  const adj = Math.floor(rng() * ADJECTIVES.length);
  const noun = Math.floor(rng() * NOUNS.length);
  return { adj: Math.min(adj, ADJECTIVES.length - 1), noun: Math.min(noun, NOUNS.length - 1), tag: Math.min(99, Math.floor(rng() * 100)) };
}

const NAME_RE = /^([A-Za-z-]+) ([A-Za-z]+) (\d{2})$/;

/** Parses a name string back to its parts, or null when it is not a generated name. */
export function parseName(text: unknown): PlayerName | null {
  if (typeof text !== 'string' || text.length > 40) return null;
  const m = NAME_RE.exec(text);
  if (!m) return null;
  const adj = (ADJECTIVES as readonly string[]).indexOf(m[1] as string);
  const noun = (NOUNS as readonly string[]).indexOf(m[2] as string);
  if (adj < 0 || noun < 0) return null;
  return { adj, noun, tag: Number(m[3]) };
}

export const isGeneratedName = (text: unknown): text is string => parseName(text) !== null;

