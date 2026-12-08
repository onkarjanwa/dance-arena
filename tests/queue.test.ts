import { describe, expect, it } from 'vitest';
import { MoveQueue } from '../src/core/queue';

const setup = () => {
  const started: string[] = [];
  const q = new MoveQueue((m) => started.push(m.id));
  return { q, started };
};
const mv = (id: string, duration = 1000, lock = false) => ({ id, duration, lock });

describe('MoveQueue', () => {
  it('starts a move straight away when idle', () => {
    const { q, started } = setup();
    expect(q.request(mv('spin'), 0, 0)).toBe('started');
    expect(started).toEqual(['spin']);
    expect(q.busy(500)).toBe(true);
    expect(q.busy(1000)).toBe(false);
  });

  it('never overlaps: key presses wait and only the newest waits', () => {
    const { q, started } = setup();
    q.request(mv('spin'), 0, 0);
    expect(q.request(mv('wiggle'), 0, 100)).toBe('queued');
    expect(q.request(mv('flip'), 0, 200)).toBe('queued');
    expect(q.update(999)).toBeNull();
    expect(q.update(1000)).toBe('flip');
    expect(started).toEqual(['spin', 'flip']);
  });

  it('lets a click hop cut off an ordinary move but not a locked one', () => {
    const { q, started } = setup();
    q.request(mv('spin'), 0, 0);
    expect(q.request(mv('hop', 600), 1, 100)).toBe('started');
    q.request(mv('party', 2000, true), 2, 200);
    expect(q.request(mv('hop', 600), 1, 300)).toBe('dropped');
    expect(q.request(mv('wiggle'), 0, 300)).toBe('dropped');
    expect(started).toEqual(['spin', 'hop', 'party']);
    expect(q.locked(300)).toBe(true);
  });

  it('lets priority 2 cut off anything and clears the waiting move', () => {
    const { q, started } = setup();
    q.request(mv('party', 2000, true), 0, 0);
    q.request(mv('dizzy', 2800, true), 2, 10);
    expect(q.pending).toBeNull();
    expect(started).toEqual(['party', 'dizzy']);
  });

  it('holds for naps and duos until released', () => {
    const { q } = setup();
    q.hold('nap', 1e9, 0);
    expect(q.request(mv('spin'), 1, 5000)).toBe('dropped');
    q.release();
    expect(q.request(mv('spin'), 0, 5001)).toBe('started');
  });

  it('clears everything', () => {
    const { q } = setup();
    q.request(mv('spin'), 0, 0);
    q.request(mv('flip'), 0, 1);
    q.clear();
    expect(q.current).toBeNull();
    expect(q.pending).toBeNull();
    expect(q.busy(2)).toBe(false);
  });
});

describe('MoveQueue expiry', () => {
  it('starts the waiting move once the current one or a hold runs out, without a callback', () => {
    const started: string[] = [];
    const q = new MoveQueue((m) => started.push(m.id));
    q.request({ id: 'spin', duration: 1000 }, 0, 0);
    q.request({ id: 'flip', duration: 1000 }, 0, 10);
    expect(q.request({ id: 'wiggle', duration: 1000 }, 0, 1500)).toBe('queued');
    expect(started).toEqual(['spin', 'flip']);
    q.update(2500);
    expect(started).toEqual(['spin', 'flip', 'wiggle']);
    q.hold('duo', 500, 3000);
    expect(q.locked(3400)).toBe(true);
    expect(q.request({ id: 'spin', duration: 1000 }, 0, 3500)).toBe('started');
  });
});
