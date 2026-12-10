/**
 * Every sound is synthesised with WebAudio, so the page ships no audio files.
 * The context is created on the first user gesture, as browsers require.
 */
export interface Voice {
  type: OscillatorType;
  base: number;
}

export class Sound {
  muted = false;
  private vol = 0.8;
  voice: Voice = { type: 'sine', base: 520 };
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  /** Master volume from 0 to 1 (spec FR27). */
  set volume(v: number) {
    this.vol = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = 0.4 * this.vol;
  }
  get volume(): number {
    return this.vol;
  }

  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.4 * this.vol;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  }

  private ready(): AudioContext | null {
    return this.muted || !this.ctx || !this.master || this.ctx.state !== 'running' ? null : this.ctx;
  }

  tone(freq: number, dur = 0.15, type: OscillatorType = 'sine', vol = 0.5, to?: number, delay = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise(dur = 0.3, vol = 0.4, freq = 1200, to?: number, delay = 0, q = 1): void {
    const ctx = this.ready();
    if (!ctx || !this.master) return;
    if (!this.noiseBuf) {
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = q;
    filt.frequency.setValueAtTime(freq, t);
    if (to) filt.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  blip(ch: string): void {
    const step = ((ch.toLowerCase().charCodeAt(0) || 0) % 13) - 6;
    this.tone(this.voice.base * 2 ** (step / 12), 0.07, this.voice.type, this.voice.type === 'sine' ? 0.3 : 0.12);
  }

  play(name: string | undefined): void {
    if (!name || !this.ready()) return;
    const v = this.voice;
    const soft = v.type === 'sine' || v.type === 'triangle' ? 0.3 : 0.12;
    switch (name) {
      case 'boing': this.tone(160, 0.32, 'sine', 0.6, 520); this.tone(320, 0.3, 'triangle', 0.15, 1040); break;
      case 'pop': this.tone(700, 0.09, 'sine', 0.5, 180); break;
      case 'whoosh': this.noise(0.4, 0.5, 400, 3000); break;
      case 'squeak': this.tone(900, 0.08, 'sine', 0.35, 1500); this.tone(1300, 0.08, 'sine', 0.3, 1800, 0.09); break;
      case 'beat': [0, 0.18, 0.36, 0.54].forEach((t, i) => { this.tone(i % 2 ? 200 : 90, 0.12, 'sine', 0.7, 45, t); if (i % 2) this.noise(0.06, 0.25, 5000, undefined, t); }); break;
      case 'giggle': for (let i = 0; i < 5; i++) this.tone(v.base * 1.5 * (i % 2 ? 1.2 : 1), 0.07, v.type, soft, undefined, i * 0.075); break;
      case 'fanfare': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'square', 0.12, undefined, i * 0.11)); break;
      case 'chime': [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.2, undefined, i * 0.07)); break;
      case 'party': this.play('fanfare'); this.play('beat'); break;
      case 'super': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.18, 'square', 0.1, undefined, i * 0.12)); this.play('beat'); break;
      case 'zap': this.tone(1400, 0.25, 'sawtooth', 0.12, 80); this.noise(0.15, 0.3, 4000); break;
      case 'robo': [0, 0.14, 0.28, 0.42].forEach((t, i) => this.tone(i % 2 ? 330 : 220, 0.1, 'square', 0.1, undefined, t)); break;
      case 'thud': this.tone(140, 0.3, 'sine', 0.8, 40); break;
      case 'giant': this.play('thud'); this.tone(140, 0.3, 'sine', 0.8, 40, 0.6); break;
      case 'tiny': [0, 0.12, 0.24].forEach((t) => this.tone(1800, 0.06, 'sine', 0.25, 2400, t)); break;
      case 'yawn': this.tone(320, 0.9, 'triangle', 0.25, 150); break;
      case 'snore': this.tone(90, 0.9, 'sawtooth', 0.06, 70); this.noise(0.9, 0.12, 300, 200); break;
      case 'sneeze': this.tone(380, 0.3, 'triangle', 0.3, 560); this.tone(420, 0.3, 'triangle', 0.3, 640, 0.45); this.noise(0.35, 0.8, 2500, 800, 0.95); this.tone(900, 0.2, 'square', 0.12, 200, 0.95); break;
      case 'dizzy': for (let i = 0; i < 6; i++) this.tone(900 - i * 90, 0.14, 'sine', 0.25, 700 - i * 90, i * 0.12); this.play('thud'); break;
      case 'melt': this.tone(500, 0.6, 'sine', 0.35, 120); break;
      case 'warp': this.tone(300, 0.6, 'sine', 0.3, 1200); this.tone(1200, 0.5, 'sine', 0.2, 300, 0.6); break;
      case 'rain': this.noise(1.6, 0.25, 5000, 3000, 0, 0.5); break;
      case 'sing': [0, 4, 7, 12, 7].forEach((s, i) => this.tone(v.base * 2 ** (s / 12), 0.25, v.type, soft, undefined, i * 0.28)); break;
      case 'clap': this.noise(0.12, 0.8, 2000); break;
      case 'splat': this.noise(0.25, 0.9, 600, 200, 0, 0.7); this.tone(220, 0.15, 'sine', 0.5, 60); break;
      case 'splash': this.noise(0.5, 0.7, 1500, 4000, 0, 0.6); break;
      case 'kick': this.tone(180, 0.12, 'sine', 0.7, 60); this.noise(0.08, 0.4, 3000); break;
      case 'bonk': this.tone(700, 0.1, 'square', 0.15, 300); this.tone(1200, 0.4, 'sine', 0.25, 1100, 0.1); break;
      case 'slip': this.tone(400, 0.4, 'sine', 0.35, 1600); this.play('thud'); break;
      case 'gulp': this.tone(300, 0.15, 'sine', 0.5, 120); this.tone(260, 0.15, 'sine', 0.5, 100, 0.2); break;
      case 'swell': this.tone(120, 0.8, 'sine', 0.4, 400); this.noise(0.4, 0.5, 1500, 4000, 0.9); break;
      case 'throw': this.noise(0.18, 0.25, 800, 2400); break;
      case 'coin': this.tone(988, 0.08, 'square', 0.12); this.tone(1319, 0.25, 'square', 0.12, undefined, 0.08); break;
      case 'tick': [0, 0.2, 0.4, 0.6].forEach((t, i) => this.tone(i % 2 ? 1500 : 1100, 0.04, 'square', 0.12, undefined, t)); break;
      case 'freeze': this.tone(2400, 0.5, 'sine', 0.15, 3200); this.noise(0.5, 0.3, 6000, 8000); break;
      case 'kickBeat': this.tone(110, 0.12, 'sine', 0.45, 45); break;
      case 'hatBeat': this.noise(0.04, 0.12, 7000); break;
      case 'perfect': this.tone(1568, 0.09, 'sine', 0.25); this.tone(2093, 0.15, 'sine', 0.2, undefined, 0.06); break;
      case 'count': this.tone(660, 0.15, 'square', 0.12); break;
      case 'go': this.tone(1320, 0.35, 'square', 0.14); break;
      case 'whistle': this.tone(1800, 0.5, 'sine', 0.25, 2200); this.tone(1800, 0.3, 'sine', 0.2, 1500, 0.5); break;
      case 'prompt': this.tone(880, 0.08, 'triangle', 0.25); this.tone(1175, 0.12, 'triangle', 0.25, undefined, 0.08); break;
      case 'poof': this.noise(0.3, 0.5, 900, 300); this.tone(600, 0.12, 'sine', 0.3, 1200); break;
    }
  }
}
