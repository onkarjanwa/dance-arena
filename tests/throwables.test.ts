import { describe, expect, it } from 'vitest';
import { MOVES } from '../src/core/moves';
import { DODGE_BY_CHAR, HEADER_CHANCE, POINTS, decideOutcome, reactionFor, type OutcomeKind } from '../src/core/throwables';
import { CHAR_IDS, THROW_IDS } from '../src/core/types';

const always = (v: number) => () => v;
const KINDS: OutcomeKind[] = ['hit', 'dodge', 'catch', 'header', 'bonk', 'slip', 'phase'];

describe('decideOutcome', () => {
  it('always catches flowers and always slips on bananas', () => {
    for (const c of CHAR_IDS) {
      expect(decideOutcome('flowers', c, { dancing: false }, always(0)).kind).toBe('catch');
      expect(decideOutcome('banana', c, { dancing: false }, always(0)).kind).toBe('slip');
    }
  });

  it('heads the ball back or gets bonked, and is always bonked mid-dance', () => {
    expect(decideOutcome('ball', 'blobby', { dancing: false }, always(HEADER_CHANCE - 0.01)).kind).toBe('header');
    expect(decideOutcome('ball', 'blobby', { dancing: false }, always(HEADER_CHANCE)).kind).toBe('bonk');
    expect(decideOutcome('ball', 'blobby', { dancing: true }, always(0)).kind).toBe('bonk');
  });

  it('dodges at the character rate when idle, never while dancing (FR17)', () => {
    for (const c of CHAR_IDS) {
      expect(decideOutcome('tomato', c, { dancing: false }, always(DODGE_BY_CHAR[c] - 0.001)).kind).toBe('dodge');
      expect(decideOutcome('tomato', c, { dancing: false }, always(0.99)).kind).toBe('hit');
      expect(decideOutcome('tomato', c, { dancing: true }, always(0)).kind).not.toBe('dodge');
    }
    expect(DODGE_BY_CHAR.zib).toBeGreaterThan(DODGE_BY_CHAR.blobby);
  });

  it('lets food pass through Puff sometimes, but never the water balloon', () => {
    const seq = [0.9, 0.1];
    let i = 0;
    expect(decideOutcome('cake', 'puff', { dancing: false }, () => seq[i++] ?? 0).kind).toBe('phase');
    i = 0;
    expect(decideOutcome('balloon', 'puff', { dancing: false }, () => seq[i++] ?? 0).kind).toBe('hit');
  });

  it('doubles points for hits while dancing and nothing else', () => {
    const hit = decideOutcome('tomato', 'bolt', { dancing: true }, always(0.99));
    expect(hit).toEqual({ kind: 'hit', points: POINTS.hit * 2, bonus: true });
    const flowers = decideOutcome('flowers', 'bolt', { dancing: true }, always(0.99));
    expect(flowers.bonus).toBe(false);
    expect(decideOutcome('tomato', 'bolt', { dancing: false }, always(0)).points).toBe(0);
  });
});

describe('reactionFor', () => {
  it('maps every character, item and outcome to a real move', () => {
    for (const c of CHAR_IDS) for (const t of THROW_IDS) for (const k of KINDS) {
      const r = reactionFor(c, t, k);
      expect(MOVES[r.move], `${c}/${t}/${k} -> ${r.move}`).toBeDefined();
      expect(r.say.length).toBeGreaterThan(0);
    }
  });

  it('covers the shared reactions in FR16', () => {
    expect(reactionFor('blobby', 'cake', 'dodge').face).toBe('smug');
    expect(reactionFor('sprout', 'tomato', 'hit')).toMatchObject({ move: 'splatWipe', overlay: 'splatRed', face: 'grumpy' });
    expect(reactionFor('puff', 'cake', 'hit')).toMatchObject({ move: 'splatWipe', overlay: 'splatCream' });
    expect(reactionFor('blobby', 'balloon', 'hit').move).not.toBe('shakeOff'); // Blobby has its own
    expect(reactionFor('sprout', 'flowers', 'catch')).toMatchObject({ move: 'bow', overlay: 'bouquet' });
    expect(reactionFor('bolt', 'ball', 'bonk').move).toBe('bonk');
    expect(reactionFor('bolt', 'banana', 'slip').move).toBe('slip');
  });

  it('gives every character its own twist (FR18)', () => {
    const generic = (t: (typeof THROW_IDS)[number], k: OutcomeKind) => JSON.stringify(reactionFor('__none__' as never, t, k));
    for (const c of CHAR_IDS) {
      let own = 0;
      for (const t of THROW_IDS) for (const k of KINDS) if (JSON.stringify(reactionFor(c, t, k)) !== generic(t, k)) own++;
      expect(own, c).toBeGreaterThanOrEqual(2);
    }
    expect(reactionFor('bolt', 'balloon', 'hit').fx).toBe('sparks');
    expect(reactionFor('puff', 'balloon', 'hit').fx).toBe('rain');
  });
});
