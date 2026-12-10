import type { Sound } from './audio';

/** Plays the beat (spec FR21) and pulses the stage, lined up with performance.now(). */
export class BeatClock {
  bpm = 112;
  start = 0;
  private timer = 0;
  private n = 0;
  running = false;

  constructor(private readonly sound: Sound, private readonly pulse: (accent: boolean) => void) {}

  play(bpm: number, start = performance.now()): void {
    this.stop();
    this.bpm = bpm;
    this.start = start;
    this.running = true;
    this.n = Math.max(0, Math.ceil((performance.now() - start) / this.len));
    this.schedule();
  }

  stop(): void {
    clearTimeout(this.timer);
    this.running = false;
  }

  get len(): number {
    return 60_000 / this.bpm;
  }

  private schedule(): void {
    if (!this.running) return;
    const at = this.start + this.n * this.len;
    this.timer = window.setTimeout(() => {
      const accent = this.n % 4 === 0;
      this.sound.play(accent ? 'kickBeat' : 'hatBeat');
      this.pulse(accent);
      this.n++;
      this.schedule();
    }, Math.max(0, at - performance.now()));
  }
}
