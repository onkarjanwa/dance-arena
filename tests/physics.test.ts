import { describe, expect, it } from 'vitest';
import { GRAVITY, MAX_SPEED, assistAim, flickVelocity, hitsEllipse, step, timeToImpact, type Sample } from '../src/core/physics';

const line = (n: number, dx: number, dy: number, dt: number): Sample[] =>
  Array.from({ length: n }, (_, i) => ({ x: i * dx, y: i * dy, t: i * dt }));

describe('flickVelocity', () => {
  it('is null for a tap, a tiny drag, or a slow drag', () => {
    expect(flickVelocity([])).toBeNull();
    expect(flickVelocity([{ x: 0, y: 0, t: 0 }])).toBeNull();
    expect(flickVelocity(line(3, 5, 0, 10))).toBeNull(); // 10px total
    expect(flickVelocity(line(10, 5, 0, 50))).toBeNull(); // 100 px/s
  });

  it('measures a fast flick from the most recent samples', () => {
    const slowThenFast = [...line(5, 2, 0, 50), ...line(5, 20, -20, 10).map((s) => ({ x: s.x + 8, y: s.y, t: s.t + 210 }))];
    const v = flickVelocity(slowThenFast);
    expect(v).not.toBeNull();
    expect(v!.x).toBeGreaterThan(1500);
    expect(v!.y).toBeLessThan(-1500);
  });

  it('caps the speed', () => {
    const v = flickVelocity(line(4, 200, 0, 5))!;
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(MAX_SPEED);
  });

  it('is null when timestamps do not move forward', () => {
    expect(flickVelocity([{ x: 0, y: 0, t: 5 }, { x: 100, y: 0, t: 5 }])).toBeNull();
  });
});

describe('step / hitsEllipse / timeToImpact', () => {
  it('applies gravity', () => {
    const b = { x: 0, y: 0, vx: 100, vy: 0 };
    step(b, 0.5);
    expect(b.vy).toBe(GRAVITY / 2);
    expect(b.x).toBe(50);
  });

  it('detects overlap on the edge and not outside', () => {
    const e = { cx: 0, cy: 0, rx: 50, ry: 30 };
    expect(hitsEllipse({ x: 60, y: 0 }, 10, e)).toBe(true);
    expect(hitsEllipse({ x: 61, y: 0 }, 10, e)).toBe(false);
    expect(hitsEllipse({ x: 0, y: 39 }, 10, e)).toBe(true);
    expect(hitsEllipse({ x: 0, y: 0 }, 0, { cx: 0, cy: 0, rx: 0, ry: 0 })).toBe(false);
  });

  it('predicts an impact on course and none when flying away', () => {
    const e = { cx: 300, cy: 0, rx: 40, ry: 40 };
    expect(timeToImpact({ x: 0, y: 0, vx: 1500, vy: 0 }, 10, e, 0.6, 0)).toBeCloseTo(0.167, 1);
    expect(timeToImpact({ x: 0, y: 0, vx: -1500, vy: 0 }, 10, e, 0.6, 0)).toBeNull();
  });
});

describe('assistAim', () => {
  const from = { x: 0, y: 400 };
  const target = { x: 400, y: 200 };

  it('nudges a roughly aimed throw closer to the target', () => {
    const v = { x: 500, y: -1400 };
    const out = assistAim(v, from, target);
    const tHit = (-v.y + Math.sqrt(v.y ** 2 - 4 * (GRAVITY / 2) * (from.y - target.y))) / GRAVITY;
    const missBefore = Math.abs(from.x + v.x * tHit - target.x);
    const missAfter = Math.abs(from.x + out.x * tHit - target.x);
    expect(missAfter).toBeLessThan(missBefore);
    expect(out.y).toBe(v.y);
  });

  it('leaves throws aimed the other way, or too weak to reach, alone', () => {
    expect(assistAim({ x: -900, y: -1400 }, from, target)).toEqual({ x: -900, y: -1400 });
    expect(assistAim({ x: 300, y: -100 }, from, target)).toEqual({ x: 300, y: -100 });
  });
});

describe('flickVelocity after a pause', () => {
  it('goes soft when the finger stops before release', () => {
    const fast = line(6, 30, -30, 10); // 3000 px/s, ends at t=50
    const held = { x: 150, y: -150, t: 400 };
    expect(flickVelocity([...fast, held])).toBeNull();
  });

  it('still throws when released straight after moving', () => {
    const fast = line(6, 30, -30, 10);
    const v = flickVelocity([...fast, { x: 150, y: -150, t: 54 }]);
    expect(v).not.toBeNull();
    expect(v!.x).toBeGreaterThan(1500);
  });
});

describe('assistAim edge cases', () => {
  it('helps a straight-up throw near the target and ignores one far away', () => {
    const near = assistAim({ x: 0, y: -1400 }, { x: 0, y: 400 }, { x: 100, y: 200 });
    expect(near.x).toBeGreaterThan(0);
    expect(assistAim({ x: 0, y: -1400 }, { x: 0, y: 400 }, { x: 2000, y: 200 })).toEqual({ x: 0, y: -1400 });
  });
});
