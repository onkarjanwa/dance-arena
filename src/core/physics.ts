export interface Vec {
  x: number;
  y: number;
}
export interface Sample extends Vec {
  t: number;
}
export interface Body extends Vec {
  vx: number;
  vy: number;
}
export interface Ellipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/** Pixels per second squared, screen y pointing down. */
export const GRAVITY = 2400;
export const MIN_FLICK_SPEED = 350;
export const MIN_FLICK_DIST = 24;
export const MAX_SPEED = 2600;
export const SAMPLE_WINDOW_MS = 60;
export const FLICK_BOOST = 1.15;

/** Velocity (px/s) of a flick from pointer samples, or null if the gesture was not a flick. */
export function flickVelocity(samples: readonly Sample[]): Vec | null {
  if (samples.length < 2) return null;
  const first = samples[0] as Sample;
  const last = samples[samples.length - 1] as Sample;
  if (Math.hypot(last.x - first.x, last.y - first.y) < MIN_FLICK_DIST) return null;
  // Measure from the oldest sample inside the window, or the newest one before it.
  // A pause before release therefore stretches dt and the throw goes soft.
  let i = samples.length - 1;
  while (i > 0 && (samples[i - 1] as Sample).t >= last.t - SAMPLE_WINDOW_MS) i--;
  if (i === samples.length - 1) i = samples.length - 2;
  const from = samples[i] as Sample;
  const dt = (last.t - from.t) / 1000;
  if (dt <= 0) return null;
  let vx = ((last.x - from.x) / dt) * FLICK_BOOST;
  let vy = ((last.y - from.y) / dt) * FLICK_BOOST;
  const speed = Math.hypot(vx, vy);
  if (speed < MIN_FLICK_SPEED * FLICK_BOOST) return null;
  if (speed > MAX_SPEED) {
    vx = (vx / speed) * MAX_SPEED;
    vy = (vy / speed) * MAX_SPEED;
  }
  return { x: vx, y: vy };
}

export function step(b: Body, dt: number, g = GRAVITY): void {
  b.vy += g * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
}

/** True when a ball of radius r at p overlaps the ellipse. */
export function hitsEllipse(p: Vec, r: number, e: Ellipse): boolean {
  if (e.rx + r <= 0 || e.ry + r <= 0) return false;
  const dx = (p.x - e.cx) / (e.rx + r);
  const dy = (p.y - e.cy) / (e.ry + r);
  return dx * dx + dy * dy <= 1;
}

/** Seconds until the body would hit the ellipse on its current arc, or null within the horizon. */
export function timeToImpact(b: Body, r: number, e: Ellipse, horizon = 0.6, g = GRAVITY, dt = 1 / 120): number | null {
  const sim: Body = { ...b };
  for (let t = 0; t <= horizon; t += dt) {
    if (hitsEllipse(sim, r, e)) return t;
    step(sim, dt, g);
  }
  return null;
}

/**
 * Gentle aim assist for small hands: nudges the sideways speed towards the value
 * that would reach the target, but only when the throw was already roughly aimed
 * at it and actually reaches the target's height.
 */
export function assistAim(v: Vec, from: Vec, target: Vec, strength = 0.45, g = GRAVITY): Vec {
  // Solve from.y + v.y t + g t^2 / 2 = target.y for the later (falling) root.
  const a = g / 2;
  const b = v.y;
  const c = from.y - target.y;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return v;
  const t = (-b + Math.sqrt(disc)) / (2 * a);
  if (!(t > 0.05) || t > 2) return v;
  const need = (target.x - from.x) / t;
  const aimedThatWay = Math.sign(need) === Math.sign(v.x) || Math.abs(need) < 250;
  if (!aimedThatWay || Math.abs(need - v.x) > 900) return v;
  return { x: v.x + (need - v.x) * strength, y: v.y };
}
