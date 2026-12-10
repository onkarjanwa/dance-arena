import { charSvg, type CharArt } from '../art/characters';
import { HAT_ART, bouquetArt, overlayArt } from '../art/props';
import type { Ellipse } from '@dance-arena/core/physics';
import type { MoveDef } from '@dance-arena/core/moves';
import type { Face } from '@dance-arena/core/types';

const LIMB_CLASSES = ['dance', 'up', 'wave', 'wipe', 'walk'] as const;
const FACE_CLASSES = ['f-grumpy', 'f-smug', 'f-blush', 'f-hearts', 'f-dizzy', 'f-sleep'] as const;
const GENTLE = [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }];

let uidSeq = 0;

/** One character on stage: DOM layers, moves, face, hats and hit area. */
export class Actor {
  readonly root: HTMLElement;
  readonly pos: HTMLElement;
  readonly mv: HTMLElement;
  readonly tint: HTMLElement;
  readonly bubble: HTMLElement | null;
  x = 0;
  char: CharArt;
  anim: Animation | null = null;
  private moveAnim: Animation | null = null;
  private timers: number[] = [];
  private faceTimer = 0;

  constructor(root: HTMLElement, char: CharArt, withBubble = true) {
    this.root = root;
    root.classList.add('actor');
    root.innerHTML = `<div class="pos"><div class="shd"></div>${withBubble ? '<div class="bub" aria-hidden="true"><span></span></div>' : ''}<div class="mv"><div class="idle"><div class="tint"></div></div></div></div>`;
    this.pos = root.querySelector('.pos') as HTMLElement;
    this.mv = root.querySelector('.mv') as HTMLElement;
    this.tint = root.querySelector('.tint') as HTMLElement;
    this.bubble = root.querySelector('.bub');
    this.char = char;
    this.render(char);
  }

  render(char: CharArt, hat = 0): void {
    this.char = char;
    this.root.dataset.c = char.id;
    this.tint.innerHTML = charSvg(char, `a${++uidSeq}`);
    this.tint.style.setProperty('--hue', '0deg');
    this.setHat(hat);
  }

  get svg(): SVGSVGElement | null {
    return this.tint.querySelector('svg');
  }

  setHat(i: number): void {
    const g = this.tint.querySelector('.hat');
    if (g) g.innerHTML = HAT_ART[i] ?? '';
  }

  /** Plays a move on the body layer. Reduced motion swaps it for a small pulse. */
  play(def: MoveDef, reduced: boolean, onDone?: () => void): Animation {
    this.stop();
    this.mv.style.transformOrigin = def.origin ?? '50% 100%';
    this.setLimbs(def.limbs, def.walk);
    if (def.face) this.setFace(def.face, def.duration);
    if (def.talk) this.talk(def.duration * 0.7);
    const anim = this.mv.animate(reduced ? GENTLE : (def.frames as unknown as Keyframe[]), {
      duration: reduced ? Math.min(600, def.duration) : def.duration,
      easing: def.easing ?? 'ease-in-out',
    });
    this.anim = anim;
    anim.onfinish = () => {
      if (this.anim === anim) {
        this.anim = null;
        this.setLimbs();
      }
      onDone?.();
    };
    return anim;
  }

  stop(): void {
    this.anim?.cancel();
    this.anim = null;
    this.setLimbs();
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
  }

  later(ms: number, fn: () => void): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  setLimbs(limbs?: string, walk?: boolean): void {
    this.root.classList.remove(...LIMB_CLASSES);
    if (limbs && limbs !== 'none') this.root.classList.add(limbs);
    if (walk) this.root.classList.add('walk');
  }

  setFace(f: Face | null, ms = 0): void {
    clearTimeout(this.faceTimer);
    this.root.classList.remove(...FACE_CLASSES);
    if (f) this.root.classList.add(`f-${f}`);
    if (f && ms > 0) this.faceTimer = window.setTimeout(() => this.root.classList.remove(`f-${f}`), ms);
  }

  talk(ms: number): void {
    this.root.classList.add('talk');
    this.later(ms, () => this.root.classList.remove('talk'));
  }

  flag(cls: string, on: boolean): void {
    this.root.classList.toggle(cls, on);
  }

  /** Slides along the floor. `frames` can add a path (used by chases). */
  moveTo(x: number, ms: number, path?: number[]): Animation | null {
    const from = this.x;
    this.x = x;
    this.pos.style.transform = `translateX(${x}px)`;
    this.moveAnim?.cancel();
    if (ms <= 0) return null;
    const pts = [from, ...(path ?? []), x];
    this.moveAnim = this.pos.animate(pts.map((p) => ({ transform: `translateX(${p}px)` })), { duration: ms, easing: path ? 'linear' : 'ease-in-out' });
    return this.moveAnim;
  }

  look(px: number, py: number): void {
    const look = this.tint.querySelector<SVGGElement>('.look');
    const svg = this.svg;
    if (!look || !svg) return;
    const r = svg.getBoundingClientRect();
    const dx = px - (r.left + r.width / 2);
    const dy = py - (r.top + r.height * 0.45);
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 200) * 4;
    look.style.transform = `translate(${((dx / d) * k).toFixed(2)}px, ${((dy / d) * k).toFixed(2)}px)`;
  }

  /** Hit area in coordinates relative to `origin` (the stage). */
  hitArea(origin: DOMRect): Ellipse | null {
    const svg = this.svg;
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    if (r.width === 0) return null;
    const h = this.char.hit;
    return { cx: r.left - origin.left + r.width * h.cx, cy: r.top - origin.top + r.height * h.cy, rx: r.width * h.rx, ry: r.height * h.ry };
  }

  /** A point in the drawing (200 x 215 viewBox) converted to stage coordinates. */
  point(origin: DOMRect, vx: number, vy: number): { x: number; y: number } {
    const svg = this.svg;
    if (!svg) return { x: 0, y: 0 };
    const r = svg.getBoundingClientRect();
    return { x: r.left - origin.left + (vx / 200) * r.width, y: r.top - origin.top + (vy / 215) * r.height };
  }

  overlay(kind: 'splatRed' | 'splatCream' | 'wet' | 'frost' | 'bouquet' | null, ms: number): void {
    const ov = this.tint.querySelector('.ov');
    const held = this.tint.querySelector('.arm.r .held');
    if (!ov || !held) return;
    const f = this.char.faceAt;
    if (kind === 'bouquet') held.innerHTML = bouquetArt(this.char.hand.x, this.char.hand.y);
    else if (kind) ov.innerHTML = overlayArt(kind, f.x, f.y, f.r);
    if (kind) {
      this.later(ms, () => {
        ov.innerHTML = '';
        held.innerHTML = '';
      });
    }
  }

  clearOverlay(): void {
    const ov = this.tint.querySelector('.ov');
    const held = this.tint.querySelector('.arm.r .held');
    if (ov) ov.innerHTML = '';
    if (held) held.innerHTML = '';
  }

  say(text: string, ms = 1400, big = false): void {
    const b = this.bubble;
    const span = b?.querySelector('span');
    if (!b || !span) return;
    span.textContent = text;
    b.classList.toggle('big', big);
    b.classList.toggle('on', text.length > 0);
    span.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' });
    clearTimeout(Number(b.dataset.t ?? 0));
    b.dataset.t = String(window.setTimeout(() => b.classList.remove('on'), ms));
  }
}
