import type { CharId, Face } from './types';

export type Limbs = 'dance' | 'up' | 'wave' | 'wipe' | 'none';
export type MoveKind = 'dance' | 'signature' | 'unlockable' | 'special' | 'reaction' | 'hop';

export interface Frame {
  transform: string;
  offset?: number;
}

export interface MoveDef {
  id: string;
  kind: MoveKind;
  /** Milliseconds. Dance and signature moves last 1 to 2 seconds (spec FR5). */
  duration: number;
  frames: Frame[];
  origin?: string;
  easing?: string;
  limbs?: Limbs;
  walk?: boolean;
  talk?: boolean;
  /** Locked moves ignore ordinary input until they finish. */
  lock?: boolean;
  face?: Face;
  sfx?: string;
}

/** Every frame uses the same transform list so the browser interpolates it smoothly. */
const f = (offset: number, x = 0, y = 0, r = 0, sx = 1, sy = 1, unit = '%'): Frame => ({
  offset,
  transform: `translate(${x}${unit}, ${y}%) rotate(${r}deg) scale(${sx}, ${sy})`,
});
const rest = (o: number) => f(o);

const list: MoveDef[] = [
  // Shared dance moves (every character)
  { id: 'spin', kind: 'dance', duration: 1000, origin: '50% 55%', limbs: 'up', sfx: 'whoosh',
    frames: [rest(0), f(0.5, 0, 0, 180, 1.1, 0.9), f(1, 0, 0, 360)] },
  { id: 'wiggle', kind: 'dance', duration: 1000, limbs: 'dance', sfx: 'squeak',
    frames: [0, -14, 14, -14, 14, -8, 0].map((a, i) => f(i / 6, 0, 0, a)) },
  { id: 'squash', kind: 'dance', duration: 1000, sfx: 'boing',
    frames: [rest(0), f(0.25, 0, 0, 0, 1.35, 0.6), f(0.5, 0, 0, 0, 0.8, 1.35), f(0.75, 0, 0, 0, 1.1, 0.9), rest(1)] },
  { id: 'flip', kind: 'dance', duration: 1100, origin: '50% 55%', limbs: 'up', sfx: 'whoosh',
    frames: [rest(0), f(0.12, 0, 4, 0, 1.15, 0.85), f(0.5, 0, -60, -180), f(0.86, 0, 0, -360, 1.12, 0.88), f(1, 0, 0, -360)] },
  { id: 'shuffle', kind: 'dance', duration: 1400, limbs: 'dance', walk: true, sfx: 'beat',
    frames: [rest(0), f(0.2, -20, 0, -6), f(0.4, -40, 0, 6), f(0.6, -20, 0, -6), f(0.8, 0, 0, 6), rest(1)] },
  { id: 'twist', kind: 'dance', duration: 1100, limbs: 'dance', sfx: 'beat',
    frames: [...[0, 1, 2, 3, 4, 5].map((i) => f(i / 6, 0, 0, i % 2 ? 10 : -10, i % 2 ? 1.08 : 0.94, i % 2 ? 0.94 : 1.06)), rest(1)] },
  { id: 'bounce', kind: 'dance', duration: 1200, limbs: 'up', sfx: 'boing',
    frames: [rest(0), f(0.1, 0, 0, 0, 1.15, 0.85), f(0.22, 0, -22, 0, 0.95, 1.08), f(0.33, 0, 0, 0, 1.15, 0.85),
      f(0.44, 0, -22, 0, 0.95, 1.08), f(0.55, 0, 0, 0, 1.15, 0.85), f(0.7, 0, -32, 0, 0.92, 1.1), f(0.88, 0, 0, 0, 1.15, 0.85), rest(1)] },
  { id: 'jump', kind: 'dance', duration: 1000, limbs: 'up', sfx: 'boing',
    frames: [rest(0), f(0.15, 0, 0, 0, 1.2, 0.8), f(0.5, 0, -45, 0, 0.92, 1.1), f(0.85, 0, 0, 0, 1.14, 0.86), rest(1)] },

  // Unlockable dance moves
  { id: 'moonwalk', kind: 'unlockable', duration: 1600, walk: true, limbs: 'dance', sfx: 'beat',
    frames: [rest(0), f(0.25, -30, 0, -8), f(0.5, -60, 0, -8), f(0.75, -30, 0, -8), rest(1)] },
  { id: 'helicopter', kind: 'unlockable', duration: 1500, origin: '50% 50%', limbs: 'up', sfx: 'whoosh',
    frames: [rest(0), f(0.2, 0, -20, 180), f(0.8, 0, -25, 900), f(1, 0, 0, 1080)] },
  { id: 'headspin', kind: 'unlockable', duration: 1800, origin: '50% 50%', limbs: 'up', sfx: 'whoosh',
    frames: [rest(0), f(0.15, 0, -30, 180), f(0.3, 0, -8, 180), f(0.4, 0, -8, 180, -1, 1), f(0.5, 0, -8, 180, 1, 1),
      f(0.6, 0, -8, 180, -1, 1), f(0.7, 0, -8, 180, 1, 1), f(0.85, 0, -30, 360), f(1, 0, 0, 360)] },

  // Signature moves
  { id: 'jelly', kind: 'signature', duration: 1200, sfx: 'boing',
    frames: [rest(0), f(0.15, 0, 0, 0, 1.25, 0.8), f(0.3, 0, 0, 0, 0.85, 1.2), f(0.45, 0, 0, 0, 1.15, 0.88), f(0.6, 0, 0, 0, 0.92, 1.1), f(0.75, 0, 0, 0, 1.06, 0.95), rest(1)] },
  { id: 'melt', kind: 'signature', duration: 1800, sfx: 'melt',
    frames: [rest(0), f(0.3, 0, 0, 0, 1.6, 0.25), f(0.6, 0, 0, 0, 1.7, 0.2), f(0.8, 0, 0, 0, 0.85, 1.2), f(0.9, 0, 0, 0, 1.1, 0.9), rest(1)] },
  { id: 'robot', kind: 'signature', duration: 1400, easing: 'steps(10, end)', limbs: 'up', sfx: 'robo',
    frames: [rest(0), f(0.2, 0, 0, -12), f(0.4, 0, -6, 12), f(0.6, 0, 0, -12), f(0.8, 0, -6, 12), rest(1)] },
  { id: 'zap', kind: 'signature', duration: 1000, limbs: 'up', sfx: 'zap',
    frames: [...Array.from({ length: 10 }, (_, i) => f(i / 10, i % 2 ? 4 : -4, 0, i % 2 ? 3 : -3)), rest(1)] },
  { id: 'bloom', kind: 'signature', duration: 1500, limbs: 'up', sfx: 'chime',
    frames: [rest(0), f(0.25, 0, 0, -6), f(0.5, 0, -6, 6), f(0.75, 0, 0, -4), rest(1)] },
  { id: 'sway', kind: 'signature', duration: 1600, limbs: 'dance', sfx: 'beat',
    frames: [rest(0), f(0.2, 0, 0, -16), f(0.4, 0, 0, 16), f(0.6, 0, 0, -16), f(0.8, 0, 0, 16), rest(1)] },
  { id: 'rain', kind: 'signature', duration: 2000, sfx: 'rain',
    frames: [rest(0), f(0.15, 0, -8, 0, 1.15, 1.05), f(0.85, 0, -8, 0, 1.15, 1.05), rest(1)] },
  { id: 'gust', kind: 'signature', duration: 1200, sfx: 'whoosh',
    frames: [rest(0), f(0.4, 0, 0, 0, 1.3, 1.25), f(0.55, 0, 0, -8, 0.9, 0.95), f(0.7, 4, 0, 4), rest(1)] },
  { id: 'beam', kind: 'signature', duration: 2000, limbs: 'up', sfx: 'warp',
    frames: [rest(0), f(0.25, 0, -35), f(0.45, 0, -40, 4), f(0.65, 0, -35, -4), f(0.85, 0, -38), rest(1)] },
  { id: 'cubeRoll', kind: 'signature', duration: 1400, origin: '50% 80%', sfx: 'boing',
    frames: [rest(0), f(0.25, 10, 0, 90, 1.1, 0.9), f(0.5, 20, 0, 180), f(0.75, 10, 0, 270, 1.1, 0.9), f(1, 0, 0, 360)] },
  { id: 'wobble', kind: 'signature', duration: 1300, sfx: 'melt',
    frames: [rest(0), f(0.15, 0, 0, 0, 1.2, 0.85), f(0.3, -6, 0, -8, 0.9, 1.1), f(0.45, 6, 0, 8, 1.15, 0.9), f(0.6, -4, 0, -5, 0.95, 1.05), f(0.8, 2, 0, 3, 1.05, 0.97), rest(1)] },
  { id: 'tickTock', kind: 'signature', duration: 1600, easing: 'steps(8, end)', origin: '50% 90%', limbs: 'up', sfx: 'tick',
    frames: [rest(0), f(0.125, 0, 0, -18), f(0.25, 0, 0, 18), f(0.375, 0, 0, -18), f(0.5, 0, 0, 18), f(0.625, 0, 0, -18), f(0.75, 0, 0, 18), f(0.875, 0, 0, -18), rest(1)] },
  { id: 'windUp', kind: 'signature', duration: 1800, origin: '50% 55%', limbs: 'up', sfx: 'whoosh',
    frames: [rest(0), f(0.3, 0, 4, -40, 1.1, 0.9), f(0.45, 0, -40, 320, 0.95, 1.05), f(0.7, 0, 0, 720, 1.1, 0.9), f(1, 0, 0, 720)] },
  { id: 'warp', kind: 'signature', duration: 1000, sfx: 'warp',
    frames: [rest(0), f(0.4, 0, 0, 0, 0.05, 1.5), f(0.6, 0, 0, 0, 0.05, 1.5), rest(1)] },

  // Specials
  { id: 'hop', kind: 'hop', duration: 600, limbs: 'up', sfx: 'boing',
    frames: [rest(0), f(0.15, 0, 0, 0, 1.18, 0.82), f(0.5, 0, -40, 0, 0.92, 1.1), f(0.85, 0, 0, 0, 1.14, 0.86), rest(1)] },
  { id: 'hopSmall', kind: 'hop', duration: 420, sfx: 'pop',
    frames: [rest(0), f(0.5, 0, -18, 0, 0.95, 1.06), f(0.85, 0, 0, 0, 1.1, 0.9), rest(1)] },
  { id: 'party', kind: 'special', duration: 2000, origin: '50% 55%', limbs: 'up', lock: true, sfx: 'party',
    frames: [rest(0), f(0.1, 0, 0, 0, 1.2, 0.8), f(0.4, 0, -50, 360), f(0.6, 0, 0, 360, 1.2, 0.8), f(0.75, 0, -25, 360, 0.9, 1.1), f(1, 0, 0, 360)] },
  { id: 'super', kind: 'special', duration: 3000, origin: '50% 55%', limbs: 'dance', lock: true, sfx: 'super',
    frames: [rest(0), f(0.08, 0, 0, -15), f(0.16, 0, 0, 15), f(0.24, 0, 0, -15), f(0.32, 0, 0, 0, 1.2, 0.8), f(0.5, 0, -55, 360),
      f(0.66, 0, 0, 720, 1.2, 0.8), f(0.76, 0, -20, 720, 0.9, 1.1), f(0.86, 0, 0, 720, 1.1, 0.9), f(1, 0, 0, 720)] },
  { id: 'dizzy', kind: 'special', duration: 2800, lock: true, face: 'dizzy', sfx: 'dizzy',
    frames: [rest(0), f(0.1, 0, 0, -15), f(0.2, 0, 0, 15), f(0.3, 0, 0, -20), f(0.4, 0, 0, 20), f(0.5, 0, 0, 0),
      f(0.6, 0, 4, 85), f(0.85, 0, 4, 85), f(0.92, 0, 0, -8), rest(1)] },
  { id: 'sneeze', kind: 'special', duration: 2800, origin: '50% 50%', lock: true, sfx: 'sneeze',
    frames: [f(0, 0, 0, 0, 1, 1, 'vw'), f(0.12, 0, 0, 0, 1.05, 0.95, 'vw'), f(0.28, 0, 0, -8, 0.95, 1.1, 'vw'), f(0.36, 0, 0, 4, 1.2, 0.85, 'vw'),
      f(0.52, 130, 0, 540, 1, 1, 'vw'), f(0.53, -130, 0, 540, 1, 1, 'vw'), f(0.8, 0, 0, 720, 1, 1, 'vw'), f(0.88, 0, 0, 720, 1.1, 0.9, 'vw'), f(1, 0, 0, 720, 1, 1, 'vw')] },
  { id: 'giant', kind: 'special', duration: 2200, lock: true, sfx: 'giant',
    frames: [rest(0), f(0.2, 0, 0, 0, 1.8, 1.8), f(0.4, 0, 0, 0, 1.9, 1.65), f(0.5, 0, 0, 0, 1.8, 1.8), f(0.6, 0, 0, 0, 1.9, 1.65), f(0.8, 0, 0, 0, 1.8, 1.8), rest(1)] },
  { id: 'tiny', kind: 'special', duration: 2200, lock: true, sfx: 'tiny',
    frames: [rest(0), f(0.2, 0, 0, 0, 0.35, 0.35), f(0.4, 0, -30, 0, 0.35, 0.35), f(0.5, 0, 0, 0, 0.35, 0.35), f(0.65, 0, -30, 0, 0.35, 0.35), f(0.8, 0, 0, 0, 0.35, 0.35), rest(1)] },
  { id: 'yawn', kind: 'special', duration: 1800, limbs: 'up', talk: true, sfx: 'yawn',
    frames: [rest(0), f(0.4, 0, 0, 0, 0.95, 1.12), f(0.7, 0, 0, 0, 0.95, 1.12), rest(1)] },
  { id: 'startle', kind: 'special', duration: 700, limbs: 'up', talk: true, sfx: 'boing',
    frames: [rest(0), f(0.3, 0, -30, 0, 0.9, 1.1), f(0.5, 0, 0, 0, 1.1, 0.9), f(0.6, 3), f(0.7, -3), f(0.8, 3), rest(1)] },
  { id: 'waveHi', kind: 'special', duration: 1400, limbs: 'wave', talk: true, sfx: 'giggle',
    frames: [rest(0), f(0.25, 0, 0, -4), f(0.5, 0, 0, 4), f(0.75, 0, 0, -4), rest(1)] },
  { id: 'sing', kind: 'special', duration: 1800, limbs: 'dance', talk: true, sfx: 'sing',
    frames: [rest(0), f(0.25, 0, -4, -6), f(0.5, 0, 0, 6), f(0.75, 0, -4, -6), rest(1)] },
  { id: 'highfive', kind: 'special', duration: 700, limbs: 'up', sfx: 'clap',
    frames: [rest(0), f(0.4, 0, -25, 0, 0.95, 1.05), f(0.8, 0, 0, 0, 1.1, 0.9), rest(1)] },

  // Throwable reactions
  { id: 'splatWipe', kind: 'reaction', duration: 2200, lock: true, limbs: 'wipe', sfx: 'splat',
    frames: [rest(0), f(0.08, 0, 0, 0, 1.15, 0.85), f(0.15, 0, 0, -6), f(0.55, 0, 0, -6), f(0.7, 0, 0, 4), f(0.85, 0, 0, -2), rest(1)] },
  { id: 'shakeOff', kind: 'reaction', duration: 1600, lock: true, sfx: 'splash',
    frames: [rest(0), f(0.15, 0, 0, 0, 0.95, 1.05), f(0.3, 0, 0, -14), f(0.4, 0, 0, 14), f(0.5, 0, 0, -14), f(0.6, 0, 0, 14), f(0.7, 0, 0, -10), f(0.8, 0, 0, 8), rest(1)] },
  { id: 'bow', kind: 'reaction', duration: 1600, lock: true, face: 'blush', sfx: 'chime',
    frames: [rest(0), f(0.15, 0, -10, 0, 0.95, 1.05), f(0.35, 0, 0, 0), f(0.55, 0, 0, 30), f(0.75, 0, 0, 30), rest(1)] },
  { id: 'header', kind: 'reaction', duration: 900, lock: true, limbs: 'up', sfx: 'kick',
    frames: [rest(0), f(0.3, 0, 0, -12), f(0.45, 0, -10, 14, 1.05, 0.95), f(0.7, 0, 0, -4), rest(1)] },
  { id: 'bonk', kind: 'reaction', duration: 1600, lock: true, face: 'dizzy', sfx: 'bonk',
    frames: [rest(0), f(0.1, 0, 0, 0, 1.2, 0.75), f(0.25, 0, 0, -10), f(0.35, 0, 0, 10), f(0.45, 0, 0, -6), f(0.8, 0, 0, 0), rest(1)] },
  { id: 'slip', kind: 'reaction', duration: 2000, lock: true, face: 'dizzy', limbs: 'up', sfx: 'slip',
    frames: [rest(0), f(0.15, 8, 0, 10), f(0.3, 0, -55, -120), f(0.45, 0, 0, -90, 1.1, 0.9), f(0.8, 0, 0, -90), f(0.9, 0, -10, -30), rest(1)] },
  { id: 'dodge', kind: 'reaction', duration: 900, face: 'smug', sfx: 'whoosh',
    frames: [rest(0), f(0.25, 0, 0, -12, 0.95, 1.05), f(0.6, 0, 0, -12), rest(1)] },
  { id: 'gulp', kind: 'reaction', duration: 1500, lock: true, face: 'blush', sfx: 'gulp',
    frames: [rest(0), f(0.1, 0, 0, 0, 1.25, 0.8), f(0.3, 0, 0, 0, 1.3, 1.25), f(0.5, 0, 0, 0, 1.1, 1.1), f(0.7, 0, 0, 0, 1.15, 0.9), rest(1)] },
  { id: 'swell', kind: 'reaction', duration: 1800, lock: true, sfx: 'swell',
    frames: [rest(0), f(0.4, 0, 0, 0, 1.5, 1.4), f(0.55, 0, 0, 0, 1.55, 1.35), f(0.7, 0, 0, 0, 0.9, 1.1), f(0.85, 0, 0, 0, 1.05, 0.95), rest(1)] },
  { id: 'slide', kind: 'reaction', duration: 1600, lock: true, sfx: 'slip',
    frames: [rest(0), f(0.2, 0, 0, 0, 1.3, 0.6), f(0.5, 25, 0, 0, 1.5, 0.4), f(0.75, 0, 0, 0, 1.3, 0.6), rest(1)] },
  { id: 'shortCircuit', kind: 'reaction', duration: 1500, lock: true, easing: 'steps(12, end)', limbs: 'up', face: 'dizzy', sfx: 'zap',
    frames: [rest(0), f(0.2, 2, 0, -6), f(0.4, -2, -4, 6), f(0.6, 2, 0, -8), f(0.8, -2, -4, 4), rest(1)] },
  { id: 'grow', kind: 'reaction', duration: 1800, lock: true, face: 'blush', limbs: 'up', sfx: 'chime',
    frames: [rest(0), f(0.3, 0, 0, 0, 1.15, 1.25), f(0.6, 0, 0, 0, 1.15, 1.25), f(0.8, 0, 0, 0, 0.95, 1.05), rest(1)] },
  { id: 'rainOut', kind: 'reaction', duration: 2000, lock: true, face: 'grumpy', sfx: 'rain',
    frames: [rest(0), f(0.15, 0, -8, 0, 1.2, 1.1), f(0.85, 0, -8, 0, 1.15, 1.05), rest(1)] },
  { id: 'giggle', kind: 'reaction', duration: 1100, talk: true, limbs: 'dance', sfx: 'giggle',
    frames: [0, -6, 6, -6, 6, -3, 0].map((a, i) => f(i / 6, 0, 0, a, 1.03, 0.97)) },
  { id: 'beamCatch', kind: 'reaction', duration: 1800, lock: true, limbs: 'up', face: 'smug', sfx: 'warp',
    frames: [rest(0), f(0.25, 0, -25), f(0.75, 0, -25), rest(1)] },
  { id: 'freeze', kind: 'reaction', duration: 1800, lock: true, face: 'frozen', sfx: 'freeze',
    frames: [rest(0), f(0.1, 0, 0, 0, 1.05, 0.95), f(0.65, 0, 0, 0, 1.05, 0.95), f(0.7, 3, 0, 0), f(0.75, -3, 0, 0), f(0.8, 3, 0, 0), f(0.85, -3, 0, 0), f(0.9, 2, 0, 0), rest(1)] },
  { id: 'paintShake', kind: 'reaction', duration: 1500, lock: true, face: 'blush', sfx: 'splash',
    frames: [rest(0), f(0.15, 0, 0, 0, 1.15, 0.85), f(0.4, 0, -10, 0, 0.95, 1.05), f(0.6, 0, 0, 0, 1.1, 0.9), f(0.8, 0, -4, 0), rest(1)] },
  { id: 'jiggleCatch', kind: 'reaction', duration: 1400, lock: true, face: 'smug', sfx: 'gulp',
    frames: [rest(0), f(0.15, 0, 0, 0, 1.3, 0.75), f(0.35, 0, 0, 0, 0.85, 1.2), f(0.55, 0, 0, 0, 1.15, 0.9), f(0.75, 0, 0, 0, 0.95, 1.05), rest(1)] },
  { id: 'springBoing', kind: 'reaction', duration: 1500, lock: true, face: 'dizzy', sfx: 'boing',
    frames: [rest(0), f(0.15, 0, 0, 0, 1.2, 0.7), f(0.35, 0, -60, 20, 0.9, 1.15), f(0.55, 0, 0, -10, 1.15, 0.85), f(0.7, 0, -20, 5), f(0.85, 0, 0, 0, 1.05, 0.95), rest(1)] },
  { id: 'teleportDodge', kind: 'reaction', duration: 900, face: 'smug', sfx: 'warp',
    frames: [rest(0), f(0.4, 0, 0, 0, 0.05, 1.5), f(0.6, 0, 0, 0, 0.05, 1.5), rest(1)] },
];

export const MOVES: Readonly<Record<string, MoveDef>> = Object.fromEntries(list.map((m) => [m.id, m]));
export const SHARED_MOVES = list.filter((m) => m.kind === 'dance').map((m) => m.id);

export const SIGNATURES: Readonly<Record<CharId, readonly string[]>> = {
  blobby: ['jelly', 'melt'],
  bolt: ['robot', 'zap'],
  sprout: ['bloom', 'sway'],
  puff: ['rain', 'gust'],
  zib: ['beam', 'warp'],
  gloop: ['cubeRoll', 'wobble'],
  tock: ['tickTock', 'windUp'],
};

export const SURPRISES = ['sneeze', 'nap', 'giant', 'tiny', 'duo'] as const;
export type Surprise = (typeof SURPRISES)[number];
export const SURPRISE_CHANCE = 1 / 30;

/** Pool for a random key move: shared moves, unlocked moves, and the character's
 * signature moves counted twice so they show up often. Never repeats `last`. */
export function movePool(char: CharId, unlocked: readonly string[]): string[] {
  const sig = SIGNATURES[char];
  return [...SHARED_MOVES, ...unlocked.filter((id) => MOVES[id]), ...sig, ...sig];
}

export function pickMove(pool: readonly string[], last: string | null, rng: () => number): string {
  const options = pool.filter((m) => m !== last);
  const from = options.length > 0 ? options : pool;
  return from[Math.min(from.length - 1, Math.floor(rng() * from.length))] as string;
}
