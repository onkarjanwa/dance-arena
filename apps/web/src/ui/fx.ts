/** Canvas particles: confetti, sparkles, hearts, notes, Zzz, rain, splashes and rainbows. */
type Kind = 'conf' | 'star' | 'heart' | 'note' | 'z' | 'drop' | 'puff' | 'petal' | 'spark' | 'bow';

interface P {
  k: Kind;
  x: number; y: number; vx: number; vy: number;
  r: number; vr: number; s: number; c: string;
  life: number; max: number; g: number; drag: number; text?: string;
}

export const NEON = ['#ff3fa4', '#21e6ff', '#ffe14d', '#b06cff', '#7dff6b', '#ff8a3d'];
const MAX_PARTICLES = 450;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pickC = (list: readonly string[]) => list[Math.floor(Math.random() * list.length)] as string;

export class Fx {
  scale = 1;
  private ctx: CanvasRenderingContext2D | null;
  private ps: P[] = [];
  private running = false;
  private w = 0;
  private h = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d');
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas);
    this.resize();
  }

  private resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private add(n: number, make: (i: number) => Partial<P> & { k: Kind; x: number; y: number }): void {
    const count = Math.max(1, Math.round(n * this.scale));
    for (let i = 0; i < count && this.ps.length < MAX_PARTICLES; i++) {
      this.ps.push({ vx: 0, vy: 0, r: 0, vr: 0, s: 6, c: '#fff', life: 0, max: 60, g: 0, drag: 1, ...make(i) });
    }
    if (!this.running) {
      this.running = true;
      requestAnimationFrame(this.tick);
    }
  }

  confetti(x: number, y: number, n = 28, power = 1): void {
    this.add(n, () => ({ k: 'conf', x, y, vx: rnd(-6, 6) * power, vy: rnd(-11, -3) * power, r: rnd(0, 6), vr: rnd(-0.3, 0.3), s: rnd(5, 10), c: pickC(NEON), max: rnd(60, 100), g: 0.32, drag: 0.985 }));
  }
  fountain(x: number, y: number): void {
    this.add(60, () => ({ k: 'conf', x: x + rnd(-20, 20), y, vx: rnd(-5, 5), vy: rnd(-16, -9), r: rnd(0, 6), vr: rnd(-0.3, 0.3), s: rnd(5, 10), c: pickC(NEON), max: rnd(80, 120), g: 0.35, drag: 0.99 }));
  }
  sparkles(x: number, y: number, n = 14, spread = 60): void {
    this.add(n, () => ({ k: 'star', x: x + rnd(-spread, spread), y: y + rnd(-spread, spread) * 0.6, vy: rnd(-1.5, -0.3), s: rnd(5, 11), c: pickC(['#fff', '#ffe14d', '#21e6ff']), max: rnd(30, 55) }));
  }
  hearts(x: number, y: number, n = 6): void {
    this.add(n, () => ({ k: 'heart', x: x + rnd(-30, 30), y, vx: rnd(-1, 1), vy: rnd(-2.6, -1.4), s: rnd(8, 14), c: pickC(['#ff3fa4', '#ff7fc4', '#ff4f6b']), max: rnd(55, 80) }));
  }
  notes(x: number, y: number, n = 5): void {
    this.add(n, () => ({ k: 'note', x: x + rnd(-30, 30), y, vx: rnd(-1.2, 1.2), vy: rnd(-2.4, -1.2), s: rnd(18, 26), c: pickC(NEON), max: rnd(60, 80), text: Math.random() < 0.5 ? '♪' : '♫' }));
  }
  zzz(x: number, y: number): void {
    this.add(1, () => ({ k: 'z', x, y, vx: rnd(0.4, 1), vy: -0.9, s: 16, c: '#c9bfff', max: 90, text: 'Z' }));
  }
  rain(x: number, y: number, width: number, n = 50): void {
    this.add(n, (i) => ({ k: 'drop', x: x + rnd(-width / 2, width / 2), y: y - i * 3, vy: rnd(4, 7), s: rnd(8, 14), c: '#7fd8ff', max: rnd(30, 50), g: 0.35 }));
  }
  splash(x: number, y: number, n = 22, color = '#7fd8ff'): void {
    this.add(n, () => ({ k: 'puff', x, y, vx: rnd(-6, 6), vy: rnd(-8, -2), s: rnd(3, 7), c: color, max: rnd(30, 50), g: 0.4 }));
  }
  spray(x: number, y: number, dir: number, n = 18, color = '#7fd8ff'): void {
    this.add(n, () => ({ k: 'puff', x, y, vx: dir * rnd(4, 11), vy: rnd(-5, 1), s: rnd(3, 6), c: color, max: rnd(30, 45), g: 0.3 }));
  }
  puffs(x: number, y: number, n = 14): void {
    this.add(n, () => ({ k: 'puff', x: x + rnd(-30, 30), y: y + rnd(-30, 30), vx: rnd(-2.5, 2.5), vy: rnd(-2.5, 1), s: rnd(12, 24), c: pickC(['#ffffff', '#e4ddff', '#c9bfff']), max: rnd(28, 42), drag: 0.95 }));
  }
  petals(x: number, y: number, n = 14): void {
    this.add(n, () => ({ k: 'petal', x: x + rnd(-40, 40), y: y + rnd(-20, 10), vx: rnd(-1.5, 1.5), vy: rnd(-3, -1), r: rnd(0, 6), vr: rnd(-0.1, 0.1), s: rnd(5, 8), c: pickC(['#ff3fa4', '#ff9ad5', '#ffe14d', '#b06cff']), max: rnd(70, 100), g: 0.05 }));
  }
  sparks(x: number, y: number, n = 16): void {
    this.add(n, () => ({ k: 'spark', x, y, vx: rnd(-7, 7), vy: rnd(-7, 3), r: 0, s: rnd(6, 12), c: pickC(['#ffe14d', '#21e6ff', '#fff']), max: rnd(14, 24), g: 0.2 }));
  }
  rainbow(x: number, y: number, radius: number): void {
    this.add(1, () => ({ k: 'bow', x, y, s: radius, max: 110 }));
  }

  clear(): void {
    this.ps = [];
  }

  private tick = (): void => {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.w, this.h);
    const ps = this.ps;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i] as P;
      p.life++;
      p.vy += p.g;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      const left = 1 - p.life / p.max;
      if (left <= 0 || p.y > this.h + 40) {
        ps[i] = ps[ps.length - 1] as P;
        ps.pop();
        continue;
      }
      ctx.globalAlpha = Math.min(1, left * 1.6);
      this.draw(ctx, p, left);
    }
    ctx.globalAlpha = 1;
    if (ps.length > 0) requestAnimationFrame(this.tick);
    else {
      ctx.clearRect(0, 0, this.w, this.h);
      this.running = false;
    }
  };

  private draw(ctx: CanvasRenderingContext2D, p: P, left: number): void {
    ctx.fillStyle = p.c;
    ctx.strokeStyle = p.c;
    switch (p.k) {
      case 'conf':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); break;
      case 'petal':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); break;
      case 'star': {
        const s = p.s * (0.6 + 0.4 * Math.sin(p.life / 4));
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s); ctx.quadraticCurveTo(p.x, p.y, p.x + s, p.y); ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + s);
        ctx.quadraticCurveTo(p.x, p.y, p.x - s, p.y); ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - s); ctx.fill();
        break;
      }
      case 'heart': {
        const s = p.s / 10;
        ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s); ctx.beginPath();
        ctx.moveTo(0, 6); ctx.bezierCurveTo(-12, -2, -6, -12, 0, -5); ctx.bezierCurveTo(6, -12, 12, -2, 0, 6); ctx.fill(); ctx.restore();
        break;
      }
      case 'note': case 'z':
        ctx.font = `700 ${p.k === 'z' ? p.s * (1.6 - left * 0.6) : p.s}px Fredoka, system-ui, sans-serif`;
        ctx.fillText(p.text ?? '', p.x, p.y); break;
      case 'drop':
        ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y + p.s); ctx.stroke(); break;
      case 'puff':
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (p.k === 'puff' && p.g === 0 ? 1.4 - left * 0.4 : 1), 0, Math.PI * 2); ctx.fill(); break;
      case 'spark':
        ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 2, p.y - p.vy * 2); ctx.stroke(); break;
      case 'bow': {
        const cols = ['#ff3b3b', '#ff8a3d', '#ffe14d', '#7dff6b', '#21e6ff', '#b06cff'];
        ctx.lineWidth = Math.max(4, p.s / 14);
        ctx.globalAlpha = Math.min(1, left * 2) * 0.85;
        cols.forEach((c, i) => {
          ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s - i * ctx.lineWidth, Math.PI, 0); ctx.stroke();
        });
        break;
      }
    }
  }
}
