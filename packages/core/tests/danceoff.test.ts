import { describe, expect, it } from 'vitest';
import {
  DanceOff, PERFECT_BONUS, PROMPT_BONUS, PROMPT_MS, RULES_VERSION, RUN_MS, STUN_MS, SUPER_BONUS, WORD_BONUS,
  makePrompts, tempoFor, type RunEvent, type RunHeader,
} from '../src/danceoff';
import { mulberry32 } from '../src/rng';
import { THROW_IDS } from '../src/types';

const H = (seed: number, extra: Partial<RunHeader> = {}): RunHeader => ({ v: RULES_VERSION, seed, char: 'blobby', reduced: false, ...extra });
// Seed 3 plays at 96 bpm: beats every 625 ms. 300 ms after a beat is safely off-beat.
const BEAT = 625;
const off = (k: number) => k * BEAT + 300;

/** A plausible human-ish run generated from a seed. */
function fakeRun(seed: number, n = 400): RunEvent[] {
  const r = mulberry32(seed * 7 + 1);
  const out: RunEvent[] = [];
  let t = 200;
  for (let i = 0; i < n && t < RUN_MS; i++) {
    const roll = r();
    if (roll < 0.45) out.push({ k: 'tap', t });
    else if (roll < 0.85) out.push({ k: 'key', t, c: 'abcdefghijklmnopqrstuvwxyz '[Math.floor(r() * 27)] as string });
    else out.push({ k: 'throw', t, i: THROW_IDS[Math.floor(r() * THROW_IDS.length)]! });
    t += 90 + Math.floor(r() * 250);
  }
  return out;
}

const play = (h: RunHeader, events: RunEvent[]) => {
  const g = new DanceOff(h);
  for (const e of events) g.apply(e);
  return g;
};

describe('prompts', () => {
  it('depend only on the seed', () => {
    expect(makePrompts(99)).toEqual(makePrompts(99));
    expect(JSON.stringify(makePrompts(1))).not.toBe(JSON.stringify(makePrompts(2)));
  });
  it('fit inside the run, never overlap and never repeat the same kind twice in a row', () => {
    for (let s = 0; s < 200; s++) {
      const ps = makePrompts(s);
      expect(ps.length).toBe(8);
      ps.forEach((p, i) => {
        expect(p.end - p.start).toBe(PROMPT_MS);
        expect(p.end).toBeLessThanOrEqual(RUN_MS);
        expect(p.text.length).toBeGreaterThan(3);
        if (i > 0) {
          expect(p.start).toBeGreaterThanOrEqual(ps[i - 1]!.end);
          expect(p.kind).not.toBe(ps[i - 1]!.kind);
        }
      });
    }
  });
  it('only ask to throw things that are in the tray and never banana', () => {
    for (let s = 0; s < 300; s++) for (const p of makePrompts(s)) if (p.kind === 'throw') expect(p.item).not.toBe('banana');
  });
});

describe('determinism', () => {
  it('replays the same log to the same score and stats', () => {
    for (let s = 0; s < 50; s++) {
      const ev = fakeRun(s);
      const a = play(H(s), ev);
      const b = play(H(s), ev);
      expect(a.score).toBe(b.score);
      expect(a.stats).toEqual(b.stats);
    }
  });
  it('gives the same result whether time is advanced often (browser) or only at events (replay)', () => {
    for (let s = 0; s < 30; s++) {
      const ev = fakeRun(s);
      const rare = play(H(s), ev);
      const often = new DanceOff(H(s));
      let t = 0;
      for (const e of ev) {
        for (; t < e.t; t += 16) often.advance(t);
        often.apply(e);
      }
      expect(often.score).toBe(rare.score);
      expect(often.stats).toEqual(rare.stats);
    }
  });
  it('reduced motion is part of the run (moves are shorter)', () => {
    const ev: RunEvent[] = [{ k: 'key', t: off(1), c: ' ' }, { k: 'throw', t: off(1) + 900, i: 'tomato' }];
    const full = play(H(3), ev);
    const reduced = play(H(3, { reduced: true }), ev);
    // Party lasts 2 s normally, so the tomato lands mid-dance; reduced motion ends it at 600 ms.
    expect(full.dancing(off(1) + 900)).toBe(false); // the throw reaction replaced the party
    expect(full.stats.danceHits).toBe(1);
    expect(reduced.stats.danceHits).toBe(0);
  });
});

describe('scoring', () => {
  it('scores 1 for an off-beat tap and adds the beat bonus on the beat', () => {
    expect(tempoFor(3)).toBe(96);
    expect(play(H(3), [{ k: 'tap', t: off(2) }]).score).toBe(1);
    const g = play(H(3), [{ k: 'tap', t: 2 * BEAT + 10 }]);
    expect(g.score).toBe(1 + PERFECT_BONUS);
    expect(g.stats.perfects).toBe(1);
  });
  it('multiplies by the combo', () => {
    const ev: RunEvent[] = Array.from({ length: 6 }, (_, i) => ({ k: 'tap' as const, t: off(i + 1) }));
    // combo 1..4 = x1, combo 5 and 6 = x2
    expect(play(H(3), ev).score).toBe(4 + 2 + 2);
  });
  it('gets dizzy when mashed and ignores inputs while stunned', () => {
    const ev: RunEvent[] = Array.from({ length: 24 }, (_, i) => ({ k: 'tap' as const, t: 1000 + i * 150 + 1 }));
    const g = new DanceOff(H(3));
    let fx: string[] = [];
    for (const e of ev) fx = g.apply(e).map((f) => f.type);
    expect(fx).toContain('dizzy');
    expect(g.stats.dizzies).toBe(1);
    const before = g.score;
    const at = 1000 + 23 * 150 + 1;
    expect(g.apply({ k: 'tap', t: at + 100 }).map((f) => f.type)).toEqual(['stunned']);
    expect(g.score).toBe(before);
    const later = g.apply({ k: 'tap', t: at + STUN_MS + 1 });
    expect(later.some((f) => f.type === 'points')).toBe(true);
  });
  it('flowers are always caught and banana peels always slip', () => {
    expect(play(H(3), [{ k: 'throw', t: off(1), i: 'flowers' }]).score).toBe(3);
    expect(play(H(3), [{ k: 'throw', t: off(1), i: 'banana' }]).score).toBe(4);
  });
  it('doubles hits while the character dances', () => {
    const g = play(H(3), [{ k: 'key', t: off(1), c: ' ' }, { k: 'throw', t: off(1) + 400, i: 'banana' }]);
    expect(g.stats.danceHits).toBe(1);
    // party key: 1 point; banana slip while dancing: 8 points with combo x1
    expect(g.score).toBe(1 + 8);
  });
  it('pays a bonus for a secret word', () => {
    const ev: RunEvent[] = [...'party'].map((c, i) => ({ k: 'key' as const, t: off(i + 1), c }));
    const g = play(H(3), ev);
    expect(g.stats.words).toBe(1);
    expect(g.score).toBe(4 + 2 + WORD_BONUS); // fifth key reaches combo 5 (x2)
  });
  it('pays the super dance bonus at a x20 combo', () => {
    const ev: RunEvent[] = Array.from({ length: 20 }, (_, i) => ({ k: 'key' as const, t: 1000 + i * 400 + 7, c: 'q' }));
    // 20 inputs over 7.6 s: never more than 10 in 4 s, so no dizziness.
    const g = play(H(3), ev);
    expect(g.stats.supers).toBe(1);
    expect(g.stats.bestCombo).toBe(20);
  });
  it('ignores events after the run ends and refuses events out of order', () => {
    const g = play(H(3), [{ k: 'tap', t: RUN_MS + 1 }]);
    expect(g.score).toBe(0);
    const h = new DanceOff(H(3));
    h.apply({ k: 'tap', t: 500 });
    expect(() => h.apply({ k: 'tap', t: 499 })).toThrow();
  });
});

describe('prompt completion', () => {
  const find = (kind: string) => {
    for (let s = 0; s < 500; s++) {
      const p = makePrompts(s).find((x) => x.kind === kind);
      if (p) return { seed: s, p };
    }
    throw new Error(`no ${kind}`);
  };
  it('pays a taps prompt once, with a time-left bonus', () => {
    const { seed, p } = find('taps');
    const n = p.n!;
    const ev: RunEvent[] = Array.from({ length: n + 2 }, (_, i) => ({ k: 'tap' as const, t: p.start + 200 + i * 300 }));
    const g = new DanceOff(H(seed));
    const done = ev.flatMap((e) => g.apply(e)).filter((f) => f.type === 'promptDone');
    expect(done).toHaveLength(1);
    const finishedAt = p.start + 200 + (n - 1) * 300;
    expect((done[0] as { bonus: number }).bonus).toBe(PROMPT_BONUS + Math.floor((p.end - finishedAt) / 1000) * 2);
    expect(g.stats.prompts).toBe(1);
  });
  it('does not count inputs outside the prompt window', () => {
    const { seed, p } = find('taps');
    const ev: RunEvent[] = Array.from({ length: p.n! }, (_, i) => ({ k: 'tap' as const, t: p.end + 10 + i * 300 }));
    expect(play(H(seed), ev).stats.prompts).toBe(0);
  });
  it('completes a throw prompt only with the asked item landing', () => {
    const { seed, p } = find('throw');
    const other = THROW_IDS.find((i) => i !== p.item && i !== 'flowers' && i !== 'banana')!;
    expect(play(H(seed), [{ k: 'throw', t: p.start + 100, i: other }]).stats.prompts).toBe(0);
    // flowers are always caught; other items can be dodged, so try a few times
    const ev: RunEvent[] = Array.from({ length: 8 }, (_, i) => ({ k: 'throw' as const, t: p.start + 100 + i * 500, i: p.item! }));
    const g = play(H(seed, { char: 'gloop' }), ev);
    expect(g.stats.prompts).toBe(1);
  });
  it('completes a word prompt by typing the word', () => {
    const { seed, p } = find('word');
    const ev: RunEvent[] = [...p.word!].map((c, i) => ({ k: 'key' as const, t: p.start + 100 + i * 200, c }));
    expect(play(H(seed), ev).stats.prompts).toBe(1);
  });
  it('completes a combo prompt when the combo reaches the target', () => {
    const { seed, p } = find('combo');
    const ev: RunEvent[] = Array.from({ length: p.n! }, (_, i) => ({ k: 'tap' as const, t: p.start + 100 + i * 400 }));
    expect(play(H(seed), ev).stats.prompts).toBe(1);
  });
});

describe('scores are bounded', () => {
  it('a long fake run stays within a sane range', () => {
    for (let s = 0; s < 30; s++) {
      const g = play(H(s), fakeRun(s, 1500));
      expect(g.score).toBeGreaterThan(0);
      expect(g.score).toBeLessThan(SUPER_BONUS * 1000);
    }
  });
});
