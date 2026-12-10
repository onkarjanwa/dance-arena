/** Stage dressing and announcements: stars, marquee bulbs, popups, banners, shake and disco. */
export class StageFx {
  reduced = false;
  private banners: { title: string; sub: string }[] = [];
  private bannerOn = false;
  private discoTimer = 0;

  constructor(readonly el: HTMLElement, private readonly live: HTMLElement) {
    const stars = el.querySelector('#stars');
    if (stars) {
      stars.innerHTML = Array.from({ length: 60 }, () => {
        const s = (Math.random() * 2 + 1.5).toFixed(1);
        return `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;width:${s}px;height:${s}px;animation-delay:${(Math.random() * 2.4).toFixed(2)}s"></i>`;
      }).join('');
    }
    const bulbs = el.querySelector('#bulbs');
    if (bulbs) bulbs.innerHTML = '<i></i>'.repeat(22);
  }

  popup(text: string, opts: { small?: boolean; x?: number; y?: number } = {}): void {
    const d = document.createElement('div');
    d.className = `pop${opts.small ? ' sm' : ''}`;
    d.textContent = text;
    if (opts.x !== undefined) d.style.left = `${opts.x}px`;
    d.style.top = opts.y !== undefined ? `${opts.y}px` : `${22 + Math.random() * 14}%`;
    this.el.appendChild(d);
    const frames = this.reduced
      ? [{ opacity: 0, transform: 'translate(-50%,-50%)' }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0, transform: 'translate(-50%,-50%)' }]
      : [
          { opacity: 0, transform: 'translate(-50%,-50%) scale(.4)' },
          { opacity: 1, transform: 'translate(-50%,-50%) scale(1.15)', offset: 0.18 },
          { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.3 },
          { opacity: 1, transform: 'translate(-50%,-60%) scale(1)', offset: 0.75 },
          { opacity: 0, transform: 'translate(-50%,-95%) scale(.95)' },
        ];
    const a = d.animate(frames, { duration: opts.small ? 900 : 1300, easing: 'ease-out' });
    a.onfinish = () => d.remove();
  }

  /** Queued so two unlocks in a row are both seen. */
  banner(title: string, sub: string): void {
    this.banners.push({ title, sub });
    this.announce(`${title} ${sub}`);
    if (!this.bannerOn) this.nextBanner();
  }

  private nextBanner(): void {
    const b = this.banners.shift();
    if (!b) {
      this.bannerOn = false;
      return;
    }
    this.bannerOn = true;
    const d = document.createElement('div');
    d.className = 'banner';
    const t = document.createElement('b');
    t.textContent = b.title;
    const s = document.createElement('span');
    s.textContent = b.sub;
    d.append(t, s);
    this.el.appendChild(d);
    const a = d.animate(
      [{ opacity: 0, transform: 'scaleY(0)' }, { opacity: 1, transform: 'scaleY(1)', offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: 'scaleY(.6)' }],
      { duration: 2300, easing: 'ease-out' },
    );
    a.onfinish = () => {
      d.remove();
      this.nextBanner();
    };
  }

  announce(text: string): void {
    this.live.textContent = text;
  }

  shake(strength = 1): void {
    if (this.reduced) return;
    const s = 8 * strength;
    this.el.animate(
      [0, 1, 2, 3, 4, 5, 6].map((i) => ({ transform: i === 6 ? 'translate(0,0)' : `translate(${(i % 2 ? s : -s) * (1 - i / 7)}px, ${(i % 3 === 0 ? s : -s / 2) * (1 - i / 7)}px)` })),
      { duration: 380, easing: 'linear' },
    );
  }

  disco(ms: number): void {
    this.el.classList.add('disco');
    clearTimeout(this.discoTimer);
    this.discoTimer = window.setTimeout(() => this.el.classList.remove('disco'), ms);
  }

  setX(x: number): void {
    this.el.style.setProperty('--x', `${x}px`);
  }
}
