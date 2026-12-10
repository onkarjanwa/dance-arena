import { describe, expect, it } from 'vitest';
import { DanceOff, RULES_VERSION, RUN_MS, type RunEvent, type RunHeader } from '../src/danceoff';
import { MAX_EVENTS, MAX_INPUTS_PER_SEC, MAX_THROWS_PER_SEC, MIN_THROW_GAP_MS, RateGate, replayRun } from '../src/replay';
import { mulberry32 } from '../src/rng';

const H: RunHeader = { v: RULES_VERSION, seed: 1234, char: 'bolt', reduced: false };

function humanRun(seed: number): RunEvent[] {
  const r = mulberry32(seed);
  const out: RunEvent[] = [];
  let t = 300;
  let lastThrow = -1000;
  while (t < RUN_MS - 200) {
    const x = r();
    if (x < 0.15 && t - lastThrow > 400) {
      out.push({ k: 'throw', t, i: 'tomato' });
      lastThrow = t;
    } else out.push(x < 0.6 ? { k: 'tap', t } : { k: 'key', t, c: 'k' });
    t += 160 + Math.floor(r() * 220);
  }
  return out;
}
const scoreOf = (h: RunHeader, ev: RunEvent[]) => {
  const g = new DanceOff(h);
  ev.forEach((e) => g.apply(e));
  return g.score;
};

describe('replayRun', () => {
  it('accepts an honest run and returns its stats', () => {
    const ev = humanRun(1);
    const res = replayRun(H, ev, scoreOf(H, ev), H.seed);
    expect(res.ok).toBe(true);
    expect(res.hold).toBe(false);
    expect(res.stats?.inputs).toBeGreaterThan(50);
  });
  it('survives a JSON round trip (what the API actually receives)', () => {
    const ev = humanRun(2);
    const wire = JSON.parse(JSON.stringify({ h: H, ev }));
    expect(replayRun(wire.h, wire.ev, scoreOf(H, ev), H.seed).ok).toBe(true);
  });
  it('rejects an edited score, either way', () => {
    const ev = humanRun(3);
    const s = scoreOf(H, ev);
    expect(replayRun(H, ev, s + 1).reason).toBe('score-mismatch');
    expect(replayRun(H, ev, s - 1).reason).toBe('score-mismatch');
  });
  it('rejects a log played on a different seed than the one issued', () => {
    const ev = humanRun(4);
    expect(replayRun({ ...H, seed: 999 }, ev, scoreOf({ ...H, seed: 999 }, ev), H.seed).reason).toBe('bad-header');
  });
  it('rejects bad headers and versions', () => {
    expect(replayRun(null, [], 0).reason).toBe('bad-header');
    expect(replayRun({ ...H, char: 'mario' }, [], 0).reason).toBe('bad-header');
    expect(replayRun({ ...H, seed: -1 }, [], 0).reason).toBe('bad-header');
    expect(replayRun({ ...H, reduced: 'no' }, [], 0).reason).toBe('bad-header');
    expect(replayRun({ ...H, v: RULES_VERSION + 1 }, [], 0).reason).toBe('bad-version');
  });
  it('rejects malformed events', () => {
    expect(replayRun(H, 'nope', 0).reason).toBe('bad-events');
    for (const bad of [null, {}, { k: 'tap' }, { k: 'tap', t: 1.5 }, { k: 'key', t: 5, c: 'AB' }, { k: 'key', t: 5, c: '!' },
      { k: 'throw', t: 5, i: 'piano' }, { k: 'teleport', t: 5 }, { k: 'tap', t: '5' }]) {
      expect(replayRun(H, [bad], 0).reason).toBe('bad-event');
    }
  });
  it('rejects events out of order or outside the run', () => {
    expect(replayRun(H, [{ k: 'tap', t: 10 }, { k: 'tap', t: 9 }], 0).reason).toBe('out-of-order');
    expect(replayRun(H, [{ k: 'tap', t: -1 }], 0).reason).toBe('out-of-order');
    expect(replayRun(H, [{ k: 'tap', t: RUN_MS + 1 }], 0).reason).toBe('out-of-time');
  });
  it('rejects too many events', () => {
    const ev = Array.from({ length: MAX_EVENTS + 1 }, (_, i) => ({ k: 'tap', t: Math.floor(i * 39) }));
    expect(replayRun(H, ev, 0).reason).toBe('too-many-events');
  });
  it('rejects inhumanly fast input, but allows the limit exactly', () => {
    const fast = (n: number) => Array.from({ length: n }, (_, i) => ({ k: 'tap' as const, t: 1000 + Math.floor((i * 999) / n) }));
    const okEv = fast(MAX_INPUTS_PER_SEC);
    expect(replayRun(H, okEv, scoreOf(H, okEv)).ok).toBe(true);
    expect(replayRun(H, fast(MAX_INPUTS_PER_SEC + 1), 0).reason).toBe('too-fast');
  });
  it('rejects throws closer together than a flick allows', () => {
    const ev: RunEvent[] = [{ k: 'throw', t: 1000, i: 'flowers' }, { k: 'throw', t: 1000 + MIN_THROW_GAP_MS - 1, i: 'flowers' }];
    expect(replayRun(H, ev, 6).reason).toBe('throws-too-fast');
    const five: RunEvent[] = Array.from({ length: 5 }, (_, i) => ({ k: 'throw', t: 1000 + i * 200, i: 'flowers' }));
    expect(replayRun(H, five, 0).reason).toBe('throws-too-fast');
  });
  it('holds machine-like runs for review', () => {
    const ev: RunEvent[] = Array.from({ length: 80 }, (_, i) => ({ k: 'tap', t: 500 + i * 300 }));
    const res = replayRun(H, ev, scoreOf(H, ev));
    expect(res.ok).toBe(true);
    expect(res.hold).toBe(true);
  });
});

describe('RateGate (the client side of the rate limits)', () => {
  /** A frantic player: mashing keys, double-clicking the tray, uneven gaps down to 0 ms. */
  function frantic(seed: number): RunEvent[] {
    const r = mulberry32(seed);
    const out: RunEvent[] = [];
    let t = 0;
    while (t < RUN_MS) {
      const x = r();
      out.push(x < 0.35 ? { k: 'throw', t, i: 'ball' } : x < 0.7 ? { k: 'tap', t } : { k: 'key', t, c: 'q' });
      t += Math.floor(r() * 70);
    }
    return out;
  }

  it('anything it lets through passes the server rate checks', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const gate = new RateGate();
      const kept = frantic(seed).filter((e) => gate.allow(e)).slice(0, MAX_EVENTS);
      const res = replayRun(H, kept, scoreOf(H, kept));
      expect(res.ok ? 'ok' : res.reason, `seed ${seed}`).toBe('ok');
    }
  });

  it('the server would have rejected the same players without it', () => {
    const raw = frantic(1).slice(0, MAX_EVENTS);
    const res = replayRun(H, raw, scoreOf(H, raw));
    expect(res.ok).toBe(false);
  });

  it('allows the limits exactly and no more', () => {
    const gate = new RateGate();
    const taps = Array.from({ length: MAX_INPUTS_PER_SEC + 1 }, (_, i) => gate.allow({ k: 'tap', t: 1000 + i * 10 }));
    expect(taps.filter(Boolean)).toHaveLength(MAX_INPUTS_PER_SEC);
    expect(taps.at(-1)).toBe(false);
    expect(gate.allow({ k: 'tap', t: 2000 })).toBe(true);

    const g2 = new RateGate();
    expect(g2.allow({ k: 'throw', t: 0 })).toBe(true);
    expect(g2.allow({ k: 'throw', t: MIN_THROW_GAP_MS - 1 })).toBe(false);
    expect(g2.allow({ k: 'throw', t: MIN_THROW_GAP_MS })).toBe(true);
    const at = Array.from({ length: MAX_THROWS_PER_SEC }, (_, i) => g2.allow({ k: 'throw', t: 2 * MIN_THROW_GAP_MS + i * MIN_THROW_GAP_MS }));
    expect(at.filter(Boolean)).toHaveLength(MAX_THROWS_PER_SEC - 2);
    expect(g2.allow({ k: 'throw', t: 1000 })).toBe(true);
  });

  it('keeps taps and throws on separate budgets', () => {
    const gate = new RateGate();
    for (let i = 0; i < MAX_INPUTS_PER_SEC; i++) expect(gate.allow({ k: 'tap', t: i })).toBe(true);
    expect(gate.allow({ k: 'throw', t: 50 })).toBe(true);
  });
});
