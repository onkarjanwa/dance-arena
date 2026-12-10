import { GRAVITY, assistAim, flickVelocity, hitsEllipse, step, timeToImpact, type Body, type Ellipse, type Sample, type Vec } from '@dance-arena/core/physics';
import { THROWABLES, type Outcome } from '@dance-arena/core/throwables';
import type { ThrowId } from '@dance-arena/core/types';
import { throwSvg } from '../art/props';

export type ImpactResult = 'remove' | 'bounce' | 'pass';

export interface ThrowHost {
  target(): Ellipse | null;
  floorY(): number;
  size(): { w: number; h: number };
  /** Called once per throw, a moment before it would land on the character. */
  decide(item: ThrowId): Outcome;
  /** The throw reached the character (or is being dodged). */
  impact(item: ThrowId, outcome: Outcome, at: Vec): ImpactResult;
  /** The throw reached the floor without touching the character. */
  landed(item: ThrowId, at: Vec): void;
  thrown(item: ThrowId): void;
}

interface Projectile {
  el: HTMLElement;
  item: ThrowId;
  body: Body;
  angle: number;
  spin: number;
  outcome: Outcome | null;
  passed: boolean;
  touched: boolean;
  bounces: number;
}

const DRAG_START_PX = 14;
const MAX_LIVE = 8;

/** Drag-and-flick throwing (spec FR15, UX8) and projectile flight. */
export class Thrower {
  item: ThrowId = 'tomato';
  private live: Projectile[] = [];
  private samples: Sample[] = [];
  private pointerId: number | null = null;
  private ghost: HTMLElement | null = null;
  private dragging = false;
  private last = 0;
  private running = false;

  constructor(private readonly layer: HTMLElement, private readonly host: ThrowHost, private readonly toLocal: (e: { clientX: number; clientY: number }) => Vec) {}

  get active(): boolean {
    return this.pointerId !== null;
  }

  down(e: PointerEvent): void {
    this.pointerId = e.pointerId;
    this.dragging = false;
    const p = this.toLocal(e);
    this.samples = [{ ...p, t: e.timeStamp }];
  }

  move(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    const p = this.toLocal(e);
    this.samples.push({ ...p, t: e.timeStamp });
    if (this.samples.length > 40) this.samples.splice(0, this.samples.length - 40);
    const first = this.samples[0] as Sample;
    if (!this.dragging && Math.hypot(p.x - first.x, p.y - first.y) > DRAG_START_PX) {
      this.dragging = true;
      this.ghost = this.makeEl(this.item);
      this.ghost.style.opacity = '.85';
    }
    if (this.ghost) this.ghost.style.transform = `translate(${p.x}px, ${p.y}px) scale(1.15)`;
  }

  /** Returns 'tap' when the pointer barely moved, so the caller can hop instead. */
  up(e: PointerEvent): 'tap' | 'throw' | 'none' {
    if (e.pointerId !== this.pointerId) return 'none';
    this.pointerId = null;
    this.ghost?.remove();
    this.ghost = null;
    if (!this.dragging) return 'tap';
    this.dragging = false;
    const end = this.toLocal(e);
    this.samples.push({ ...end, t: e.timeStamp });
    const last = this.samples[this.samples.length - 1] as Sample;
    let v = flickVelocity(this.samples) ?? { x: 0, y: 0 };
    const t = this.host.target();
    if (t && (v.x !== 0 || v.y !== 0)) v = assistAim(v, last, { x: t.cx, y: t.cy });
    this.launch(this.item, last, v);
    return 'throw';
  }

  cancel(): void {
    this.pointerId = null;
    this.dragging = false;
    this.ghost?.remove();
    this.ghost = null;
  }

  /** A lobbed throw at the character from a lower corner (keyboard and tray). */
  lob(item: ThrowId): void {
    const t = this.host.target();
    const { w, h } = this.host.size();
    if (!t) return;
    const fromLeft = t.cx > w / 2;
    const from = { x: fromLeft ? w * 0.06 : w * 0.94, y: h * 0.9 };
    const T = 0.8;
    const v = { x: (t.cx - from.x) / T, y: (t.cy - from.y - 0.5 * GRAVITY * T * T) / T };
    this.launch(item, from, v);
  }

  /** `free` throws (a ball beamed away) fly past the character without hitting it again. */
  launch(item: ThrowId, from: Vec, v: Vec, free = false): void {
    if (this.live.length >= MAX_LIVE) this.remove(this.live[0] as Projectile);
    const el = this.makeEl(item);
    const spin = THROWABLES[item].spin * (v.x < 0 ? -1 : 1);
    this.live.push({ el, item, body: { x: from.x, y: from.y, vx: v.x, vy: v.y }, angle: 0, spin, outcome: free ? { kind: 'phase', points: 0, bonus: false } : null, passed: free, touched: free, bounces: 0 });
    if (!free) this.host.thrown(item);
    this.place(this.live[this.live.length - 1] as Projectile);
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame(this.tick);
    }
  }

  private makeEl(item: ThrowId): HTMLElement {
    const el = document.createElement('div');
    el.className = 'proj';
    el.innerHTML = throwSvg(item, 44);
    this.layer.appendChild(el);
    return el;
  }

  private place(p: Projectile): void {
    p.el.style.transform = `translate(${p.body.x.toFixed(1)}px, ${p.body.y.toFixed(1)}px) rotate(${p.angle.toFixed(1)}rad)`;
  }

  private remove(p: Projectile): void {
    p.el.remove();
    this.live = this.live.filter((q) => q !== p);
  }

  private tick = (now: number): void => {
    const dt = Math.min(0.033, (now - this.last) / 1000);
    this.last = now;
    const { w, h } = this.host.size();
    const floor = this.host.floorY();
    const target = this.host.target();
    for (const p of [...this.live]) {
      const r = THROWABLES[p.item].radius;
      step(p.body, dt);
      p.angle += p.spin * dt;
      if (target && !p.outcome && p.body.vy > -2600) {
        const tti = timeToImpact(p.body, r, target, 0.22);
        if (tti !== null) {
          p.outcome = this.host.decide(p.item);
          if (p.outcome.kind === 'dodge') {
            p.passed = true;
            this.host.impact(p.item, p.outcome, { x: p.body.x, y: p.body.y });
          }
        }
      }
      if (target && p.outcome && !p.touched && hitsEllipse(p.body, r, target)) {
        if (p.outcome.kind === 'phase') {
          p.touched = true;
          p.passed = true;
          this.host.impact(p.item, p.outcome, { x: p.body.x, y: p.body.y });
          p.body.vx *= 0.6;
          p.el.style.opacity = '.5';
        } else if (!p.passed) {
          p.touched = true;
          const res = this.host.impact(p.item, p.outcome, { x: p.body.x, y: p.body.y });
          if (res === 'remove') {
            this.remove(p);
            continue;
          }
          if (res === 'bounce') {
            p.passed = true;
            p.body.vy = -1500;
            p.body.vx = (p.body.x < target.cx ? -1 : 1) * (300 + Math.random() * 300);
          }
        }
      }
      if (p.body.y >= floor && p.body.vy > 0) {
        if (p.item === 'ball' && p.bounces < 2) {
          p.bounces++;
          p.body.y = floor;
          p.body.vy *= -0.5;
          p.body.vx *= 0.8;
        } else {
          this.host.landed(p.item, { x: p.body.x, y: floor });
          this.remove(p);
          continue;
        }
      }
      if (p.body.x < -80 || p.body.x > w + 80 || p.body.y > h + 80 || p.body.y < -1200) {
        this.remove(p);
        continue;
      }
      this.place(p);
    }
    if (this.live.length > 0) requestAnimationFrame(this.tick);
    else this.running = false;
  };
}
