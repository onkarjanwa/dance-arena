import { CHARACTERS, charSvg } from './art/characters';
import { throwSvg } from './art/props';
import { Combo } from './core/combo';
import { MoodTracker } from './core/mood';
import { MOVES, SURPRISES, SURPRISE_CHANCE, movePool, pickMove, type MoveDef } from './core/moves';
import type { Vec } from './core/physics';
import { MoveQueue, type Priority, type RequestResult } from './core/queue';
import { SECRET_WORDS, SecretDetector, WordBuffer, type SecretWord } from './core/secrets';
import { loadSave, safeStore, writeSave, type SaveData } from './core/storage';
import { THROWABLES, decideOutcome, reactionFor, type Outcome, type Reaction, type ReactionFx } from './core/throwables';
import { THROW_IDS, pick, type Mood, type Rng, type ThrowId } from './core/types';
import { CHAR_UNLOCK, HAT_LABELS, HAT_UNLOCK, UNLOCKS, charOpen, crossed, hatOpen, nextHat, openMoves, type Unlock } from './core/unlocks';
import { Actor } from './ui/actor';
import { Sound } from './ui/audio';
import { Fx } from './ui/fx';
import { StageFx } from './ui/stage';
import { Thrower, type ImpactResult } from './ui/throwing';

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error(`Missing element ${sel}`);
  return el;
};

const DANCING_KINDS = new Set(['dance', 'signature', 'unlockable', 'special']);
const KEY_REPEAT_MS = 90;

interface Peel {
  x: number;
  el: HTMLElement;
  timer: number;
}

interface Duo {
  actor: Actor;
  el: HTMLElement;
  timers: number[];
}

/** Wires the pure game logic in core/ to the page. */
export class Game {
  private readonly store = safeStore();
  private readonly save: SaveData = loadSave(this.store);
  private readonly rng: Rng = Math.random;
  private readonly combo = new Combo();
  private readonly mood = new MoodTracker(performance.now());
  private readonly secrets = new SecretDetector();
  private readonly word = new WordBuffer();
  private readonly sound = new Sound();
  private readonly queue = new MoveQueue((m) => this.startMove(m.id));
  private readonly stageEl = $('#stage');
  private readonly stage = new StageFx(this.stageEl, $('#live'));
  private readonly fx = new Fx($<HTMLCanvasElement>('#fx'));
  private readonly actor: Actor;
  private readonly thrower: Thrower;
  private readonly kb = $<HTMLInputElement>('#kb');
  private readonly modal = $('#modal');
  private reduced = false;
  private lastMove: string | null = null;
  private actions = 0;
  private lastKey = 0;
  private duo: Duo | null = null;
  private napAnim: Animation | null = null;
  private napTimers: number[] = [];
  private peels: Peel[] = [];
  private resetArmed = 0;
  private dizzyTimer = 0;

  constructor() {
    this.actor = new Actor($('#hero'), this.charArt, true);
    this.actor.setHat(this.save.hat);
    this.sound.muted = this.save.muted;
    this.sound.voice = this.charArt.voice;
    this.thrower = new Thrower($('#props'), {
      target: () => this.actor.hitArea(this.rect()),
      floorY: () => this.floorY(),
      size: () => ({ w: this.stageEl.clientWidth, h: this.stageEl.clientHeight }),
      decide: (item) => this.decide(item),
      impact: (item, outcome, at) => this.impact(item, outcome, at),
      landed: (item, at) => this.landed(item, at),
      thrown: () => {
        this.sound.unlock();
        this.sound.play('throw');
        this.hideHint();
      },
    }, (e) => this.local(e));

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.setReduced(mq.matches);
    mq.addEventListener?.('change', (e) => this.setReduced(e.matches));

    this.renderRoster();
    this.renderTray();
    this.renderHud();
    this.renderMood();
    this.bind();
    window.setInterval(() => this.tick(), 100);
  }

  // ---------- helpers ----------
  private get cur(): number {
    return this.save.char;
  }
  private get charArt() {
    return CHARACTERS[this.save.char] ?? (CHARACTERS[0] as (typeof CHARACTERS)[number]);
  }
  private now(): number {
    return performance.now();
  }
  private rect(): DOMRect {
    return this.stageEl.getBoundingClientRect();
  }
  private local(e: { clientX: number; clientY: number }): Vec {
    const r = this.rect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  private aw(): number {
    return this.actor.root.offsetWidth || 160;
  }
  private maxX(): number {
    return Math.max(0, this.stageEl.clientWidth / 2 - this.aw() / 2 - 8);
  }
  private clampX(x: number): number {
    const m = this.maxX();
    return Math.max(-m, Math.min(m, x));
  }
  private floorY(): number {
    const h = this.stageEl.clientHeight;
    return h - h * 0.06 - 2;
  }
  private head(): Vec {
    return this.actor.point(this.rect(), 100, 40);
  }
  private center(): Vec {
    return this.actor.point(this.rect(), 100, 115);
  }
  private persist(): void {
    writeSave(this.store, this.save);
  }
  private setReduced(on: boolean): void {
    this.reduced = on;
    this.stage.reduced = on;
    this.fx.scale = on ? 0.35 : 1;
  }
  private timer(ms: number, fn: () => void): number {
    return window.setTimeout(fn, ms);
  }

  // ---------- moves ----------
  private duration(def: MoveDef): number {
    return this.reduced ? Math.min(600, def.duration) : def.duration;
  }

  private request(id: string, priority: Priority): RequestResult {
    const def = MOVES[id];
    if (!def) return 'dropped';
    if (priority === 2 && this.napAnim) this.endNap(false);
    return this.queue.request({ id, duration: this.duration(def), lock: def.lock }, priority, this.now());
  }

  private randomMove(): string {
    const id = pickMove(movePool(this.charArt.id, openMoves(this.save.score)), this.lastMove, this.rng);
    this.lastMove = id;
    return id;
  }

  private startMove(id: string): void {
    const def = MOVES[id];
    if (!def) return;
    this.actor.play(def, this.reduced, () => this.queue.update(this.now()));
    this.sound.play(def.sfx);
    this.moveFx(id, def);
  }

  private moveFx(id: string, def: MoveDef): void {
    const ms = this.duration(def);
    const c = this.center();
    switch (id) {
      case 'party':
        this.stage.disco(ms);
        this.stage.shake();
        this.fx.fountain(c.x, this.floorY());
        this.stage.popup('PARTY!');
        break;
      case 'super':
        this.stage.disco(ms);
        this.stage.popup('SUPER DANCE!');
        [0, 900, 1800].forEach((t) => this.timer(t, () => {
          const p = this.center();
          this.fx.fountain(p.x, this.floorY());
          this.stage.shake(0.8);
        }));
        break;
      case 'dizzy':
        this.dizzyStars(ms);
        this.stage.popup('DIZZY!');
        clearTimeout(this.dizzyTimer);
        this.dizzyTimer = this.timer(ms, () => {
          if (this.mood.mood !== 'dizzy') return;
          this.mood.recover(this.now());
          this.renderMood();
        });
        break;
      case 'sneeze':
        this.actor.say('AH...', 500);
        this.actor.later(450, () => this.actor.say('AH...!', 500));
        this.actor.later(980, () => {
          this.stage.popup('ACHOO!');
          const h = this.head();
          this.fx.spray(h.x, h.y + 40, -1, 26, '#e8f7ff');
          this.stage.shake(1.2);
        });
        break;
      case 'giant':
        this.stage.popup('MEGA!');
        [450, 1250].forEach((t) => this.actor.later(t, () => this.stage.shake(1.3)));
        break;
      case 'tiny':
        this.stage.popup('tiny!', { small: true });
        break;
      case 'zap':
        [0, 300, 600].forEach((t) => this.actor.later(t, () => {
          const p = this.actor.point(this.rect(), 100, 12);
          this.fx.sparks(p.x, p.y, 12);
        }));
        break;
      case 'bloom':
        this.bloom(ms);
        break;
      case 'rain':
        this.rainFx(ms);
        break;
      case 'gust':
        this.actor.later(500, () => {
          const p = this.center();
          this.fx.puffs(p.x - this.aw() * 0.6, p.y, 8);
          this.fx.puffs(p.x + this.aw() * 0.6, p.y, 8);
        });
        break;
      case 'beam':
        this.tractorBeam(ms);
        break;
      case 'warp':
        this.actor.later(ms * 0.45, () => this.teleport());
        break;
      case 'melt':
        this.actor.say('BLORP!', 1200);
        break;
      case 'sing':
        [0, 500, 1000].forEach((t) => this.actor.later(t, () => {
          const h = this.head();
          this.fx.notes(h.x, h.y, 3);
        }));
        break;
      case 'yawn':
        this.actor.say('YAAAWN', 1600);
        break;
    }
  }

  private dizzyStars(ms: number): void {
    const d = document.createElement('div');
    d.className = 'dz';
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<i>★</i><i>★</i><i>★</i>';
    this.actor.pos.appendChild(d);
    this.timer(ms * 0.85, () => d.remove());
  }

  private tractorBeam(ms: number): void {
    const b = document.createElement('div');
    b.className = 'tbeam';
    this.actor.pos.appendChild(b);
    this.actor.later(ms, () => b.remove());
    this.timer(ms, () => b.remove());
    [0, 500, 1000, 1500].forEach((t) => this.actor.later(t, () => {
      const c = this.center();
      this.fx.sparkles(c.x, this.floorY() - 10, 6, this.aw() * 0.3);
    }));
  }

  private bloom(ms: number): void {
    this.actor.flag('bloom', true);
    this.timer(ms * 0.85, () => this.actor.flag('bloom', false));
    const h = this.actor.point(this.rect(), 104, 14);
    this.fx.petals(h.x, h.y, 16);
  }

  private rainFx(ms: number): void {
    this.actor.flag('gloom', true);
    const steps = Math.max(1, Math.floor((ms * 0.8) / 250));
    for (let i = 0; i < steps; i++) {
      this.timer(i * 250, () => {
        const p = this.actor.point(this.rect(), 100, 170);
        this.fx.rain(p.x, p.y, this.aw() * 0.6, 10);
      });
    }
    this.timer(ms * 0.8, () => {
      this.actor.flag('gloom', false);
      const c = this.center();
      this.fx.rainbow(c.x, c.y - this.aw() * 0.15, this.aw() * 0.75);
      this.sound.play('chime');
    });
  }

  private teleport(): void {
    const from = this.center();
    this.fx.sparkles(from.x, from.y, 10, 30);
    const m = this.maxX();
    let x = (this.rng() * 2 - 1) * m;
    if (Math.abs(x - this.actor.x) < this.aw() * 0.6) x = this.clampX(this.actor.x > 0 ? -m * 0.7 : m * 0.7);
    this.actor.moveTo(x, 0);
    this.stage.setX(x);
    const to = this.center();
    this.fx.sparkles(to.x, to.y, 10, 30);
  }

  // ---------- input ----------
  /** Shared bookkeeping for every input. Returns true when the input was used up
   * (woke the character, made it dizzy, started the super dance or a surprise). */
  private registerInput(base = 1): boolean {
    const now = this.now();
    this.sound.unlock();
    this.hideHint();
    const hit = this.combo.hit(now, base);
    const res = this.mood.input(now, hit.combo);
    if (res.wasBored) this.actor.flag('tap', false);
    if (res.woke) {
      this.endNap(true);
      this.renderMood();
      return true;
    }
    this.addScore(hit.points);
    this.save.bestCombo = Math.max(this.save.bestCombo, hit.combo);
    if (hit.milestone) this.stage.popup(`COMBO x${hit.milestone}!`, { small: hit.milestone % 10 !== 0 });
    this.renderHud(true);
    this.renderMood();
    if (res.dizzy) {
      this.combo.reset();
      this.renderHud();
      this.request('dizzy', 2);
      this.renderMood();
      return true;
    }
    if (hit.superDance) {
      this.request('super', 2);
      return true;
    }
    this.actions++;
    if (this.actions % 35 === 0) this.recolor();
    if (this.actions > 8 && !this.queue.locked(now) && !this.duo && this.rng() < SURPRISE_CHANCE) {
      this.surprise();
      return true;
    }
    return false;
  }

  private typeChar(ch: string, repeat = false): void {
    const now = this.now();
    if (repeat && now - this.lastKey < KEY_REPEAT_MS) return;
    this.lastKey = now;
    const shown = this.word.push(ch);
    if (ch !== ' ') {
      this.actor.say(shown, 1600);
      this.sound.blip(ch);
      const h = this.head();
      this.fx.sparkles(h.x, h.y, 2, 30);
    }
    const secret = this.secrets.push(ch);
    const used = this.registerInput();
    if (secret) {
      // A found word always counts, even if this key also woke it or set off a surprise.
      this.runSecret(secret);
      return;
    }
    if (used) return;
    if (ch === ' ') this.request('party', 1);
    else this.request(this.randomMove(), 0);
  }

  private shout(): void {
    const w = this.word.take();
    this.secrets.clear();
    if (!w) return;
    if (this.registerInput()) return;
    this.actor.say(`${w}!`, 2000, true);
    this.sound.play('giggle');
    this.request('jump', 1);
  }

  private backspace(): void {
    const w = this.word.back();
    this.secrets.back();
    this.actor.say(w, w ? 1600 : 1);
  }

  private runSecret(w: SecretWord): void {
    this.word.take();
    if (!this.save.words.includes(w)) {
      this.save.words.push(w);
      this.persist();
      this.stage.popup('SECRET WORD!');
      this.stage.announce(`Secret word found: ${w}`);
      this.sound.play('chime');
    } else {
      this.sound.play('coin');
    }
    const h = this.head();
    switch (w) {
      case 'dance': this.request('super', 2); break;
      case 'hello': this.request('waveHi', 2); this.actor.say('HELLO, FRIEND!', 2000, true); break;
      case 'sleep': this.nap(5000); break;
      case 'party': this.request('party', 2); break;
      case 'love': this.request('wiggle', 2); this.actor.setFace('blush', 1600); this.fx.hearts(h.x, h.y, 12); break;
      case 'jump': this.request('flip', 2); break;
      case 'boo': this.request('startle', 2); this.actor.say('EEK!', 1200, true); break;
      case 'sing': this.request('sing', 2); break;
      case 'friend': if (!this.startDuo()) this.request('party', 2); break;
      case 'disco': this.stage.disco(4000); this.request('twist', 2); break;
      case 'giant': this.request('giant', 2); break;
      case 'tiny': this.request('tiny', 2); break;
      case 'rain': this.request('rain', 2); this.rainFx(2000); break;
      case 'magic': this.request('spin', 2); this.recolor(); this.fx.sparkles(h.x, h.y + 40, 24, 70); break;
      case 'ninja': this.request('flip', 2); this.actor.say('HI-YA!', 1400, true); break;
      case 'pizza': this.request('gulp', 2); this.actor.say('YUM, PIZZA!', 1600, true); break;
    }
  }

  private tap(p: Vec): void {
    if (this.registerInput()) return;
    const area = this.actor.hitArea(this.rect());
    if (area && ((p.x - area.cx) / area.rx) ** 2 + ((p.y - area.cy) / area.ry) ** 2 <= 1) {
      if (this.request('giggle', 1) !== 'dropped') {
        this.actor.say('HEHE!', 1000, true);
        this.fx.hearts(p.x, p.y, 6);
      }
      return;
    }
    this.fx.confetti(p.x, p.y, 26);
    this.hopTo(p.x - this.stageEl.clientWidth / 2, 'hop');
  }

  private hopTo(x: number, move: 'hop' | 'hopSmall'): void {
    let target = this.clampX(x);
    const from = this.actor.x;
    const lo = Math.min(from, target);
    const hi = Math.max(from, target);
    const peel = this.peels.find((pl) => pl.x > lo && pl.x < hi);
    if (peel) target = peel.x;
    if (this.request(move, 1) !== 'started') return;
    const def = MOVES[move] as MoveDef;
    this.actor.moveTo(target, this.duration(def));
    this.stage.setX(target);
    if (peel) this.timer(this.duration(def) * 0.8, () => this.slipOn(peel));
  }

  private surprise(): void {
    const options = SURPRISES.filter((s) => s !== 'duo' || this.friendOptions().length > 0);
    const s = pick(options, this.rng);
    if (s === 'nap') {
      this.actor.say('So sleepy...', 1500);
      this.nap(4000);
    } else if (s === 'duo') {
      this.startDuo();
    } else {
      this.request(s, 2);
    }
  }

  private recolor(): void {
    const deg = Math.round(40 + this.rng() * 280);
    this.actor.tint.style.setProperty('--hue', `${deg}deg`);
    this.stage.popup('NEW COLOR!', { small: true });
  }

  // ---------- moods ----------
  private nap(ms: number): void {
    if (this.napAnim) return;
    clearTimeout(this.dizzyTimer);
    this.cleanupDuo();
    this.actor.stop();
    this.actor.flag('tap', false);
    this.queue.hold('nap', 1e9, this.now());
    this.mood.sleep();
    this.renderMood();
    this.actor.setFace('sleep');
    this.napAnim = this.actor.mv.animate(
      [{ transform: 'rotate(0deg) scale(1, 1)' }, { transform: 'rotate(7deg) scale(1.03, .95)' }],
      { duration: this.reduced ? 1 : 700, fill: 'forwards', easing: 'ease-out' },
    );
    const z = () => {
      const h = this.actor.point(this.rect(), 140, 50);
      this.fx.zzz(h.x, h.y);
    };
    z();
    this.napTimers.push(window.setInterval(z, 900));
    this.sound.play('snore');
    this.napTimers.push(window.setInterval(() => this.sound.play('snore'), 2400));
    if (ms > 0) this.napTimers.push(window.setTimeout(() => this.endNap(true), ms));
  }

  private endNap(startle: boolean): void {
    if (!this.napAnim) return;
    this.napTimers.forEach((t) => { clearInterval(t); clearTimeout(t); });
    this.napTimers = [];
    this.napAnim.cancel();
    this.napAnim = null;
    this.actor.setFace(null);
    this.queue.release();
    this.mood.recover(this.now());
    this.renderMood();
    if (startle) {
      this.request('startle', 2);
      this.stage.popup('HUH?!', { small: true });
    }
  }

  private tick(): void {
    const now = this.now();
    this.queue.update(now);
    if (this.combo.tick(now)) this.renderHud();
    const m = this.mood.tick(now, this.queue.busy(now) || this.duo !== null);
    if (m === 'bored') {
      this.request('yawn', 0);
      this.actor.flag('tap', true);
      this.timer(1900, () => { if (this.mood.mood === 'bored') this.actor.say('...', 2500); });
    } else if (m === 'sleepy') {
      this.actor.flag('tap', false);
      this.nap(0);
    }
    if (m) this.renderMood();
  }

  // ---------- duo ----------
  private friendOptions(): number[] {
    return CHARACTERS.map((_, i) => i).filter((i) => i !== this.cur && charOpen(this.save.score, i));
  }

  private startDuo(): boolean {
    const now = this.now();
    if (this.duo || this.napAnim) return false;
    const opts = this.friendOptions();
    if (opts.length === 0) return false;
    const fi = pick(opts, this.rng);
    const art = CHARACTERS[fi];
    if (!art) return false;
    this.queue.hold('duo', 5200, now);
    this.actor.stop();
    const el = document.createElement('div');
    el.className = 'friend';
    this.stageEl.insertBefore(el, $('#props'));
    const friend = new Actor(el, art, false);
    const duo: Duo = { actor: friend, el, timers: [] };
    this.duo = duo;
    const at = (ms: number, fn: () => void) => duo.timers.push(window.setTimeout(fn, ms));
    const W = this.stageEl.clientWidth;
    const aw = this.aw();
    const m = this.maxX();
    const side = this.actor.x > 0 ? -1 : 1;
    const off = side * (W / 2 + aw);
    const gap = Math.min(aw * 0.55, m);
    const mainX = this.clampX(-side * gap);
    const friendX = this.clampX(side * gap);
    friend.moveTo(off, 0);
    this.stage.announce(`${art.name} came to play`);
    const chase = !this.reduced && this.rng() < 0.5 && m > aw * 0.6;
    let t0 = 900;
    if (chase) {
      t0 = 2600;
      this.stage.popup('CHASE!');
      this.actor.setLimbs('dance', true);
      friend.setLimbs('up', true);
      this.actor.moveTo(mainX, 2400, [-side * m, side * m]);
      friend.moveTo(friendX, 2400, [-side * m + side * aw * 0.8, side * m - side * aw * 0.8]);
      this.sound.play('beat');
      at(1200, () => this.sound.play('beat'));
    } else {
      this.actor.moveTo(mainX, 600);
      friend.moveTo(friendX, 800);
      friend.setLimbs('wave');
      friend.say('');
    }
    this.stage.setX(mainX);
    at(t0, () => {
      this.actor.setLimbs();
      friend.setLimbs();
      const hf = MOVES.highfive as MoveDef;
      this.actor.play(hf, this.reduced);
      friend.play(hf, this.reduced);
      this.sound.play('clap');
      this.stage.popup('HIGH FIVE!');
      const c = this.center();
      this.fx.sparkles(c.x + side * gap, c.y - aw * 0.3, 16, 30);
    });
    at(t0 + 800, () => {
      const wig = MOVES.wiggle as MoveDef;
      this.actor.play(wig, this.reduced);
      friend.play(MOVES.bounce as MoveDef, this.reduced);
      this.sound.play('beat');
    });
    at(t0 + 2000, () => {
      friend.moveTo(off, 700);
      friend.setLimbs('wave');
    });
    at(t0 + 2700, () => this.cleanupDuo());
    return true;
  }

  private cleanupDuo(): void {
    const d = this.duo;
    if (!d) return;
    d.timers.forEach((t) => clearTimeout(t));
    d.actor.stop();
    d.el.remove();
    this.duo = null;
    this.actor.setLimbs();
    if (this.queue.current?.id === 'duo') this.queue.release();
  }

  // ---------- throwables ----------
  private decide(item: ThrowId): Outcome {
    const now = this.now();
    const cur = this.queue.current;
    const def = cur && this.queue.busy(now) ? MOVES[cur.id] : undefined;
    const dancing = !!def && DANCING_KINDS.has(def.kind) && def.id !== 'yawn';
    return decideOutcome(item, this.charArt.id, { dancing: dancing || this.duo !== null }, this.rng);
  }

  private impact(item: ThrowId, outcome: Outcome, at: Vec): ImpactResult {
    this.cleanupDuo();
    const r = reactionFor(this.charArt.id, item, outcome.kind);
    if (outcome.kind === 'dodge' && r.fx !== 'teleport') {
      const c = this.center();
      const dir = at.x < c.x ? 1 : -1;
      let x = this.clampX(this.actor.x + dir * this.aw() * 0.7);
      if (Math.abs(x - this.actor.x) < this.aw() * 0.3) x = this.clampX(this.actor.x - dir * this.aw() * 0.7);
      this.actor.moveTo(x, 220);
      this.stage.setX(x);
    }
    this.react(r, outcome, at, item);
    if (outcome.kind === 'header') {
      if (r.fx === 'beam') {
        const h = this.head();
        this.timer(500, () => this.thrower.launch('ball', { x: h.x, y: h.y - 30 }, { x: (this.rng() - 0.5) * 300, y: -1700 }, true));
        return 'remove';
      }
      return r.fx === 'passThrough' ? 'pass' : 'bounce';
    }
    if (outcome.kind === 'phase' || outcome.kind === 'dodge') return 'pass';
    if (outcome.kind === 'catch') return 'remove';
    return 'remove';
  }

  private react(r: Reaction, outcome: Outcome, at: Vec, item: ThrowId): void {
    const def = MOVES[r.move];
    if (!def) return;
    const ms = this.duration(def);
    this.actor.clearOverlay();
    this.request(r.move, 2);
    if (r.face) this.actor.setFace(r.face, ms);
    if (r.overlay) this.actor.overlay(r.overlay, r.overlay === 'bouquet' || r.overlay === 'wet' ? ms : ms * 0.62);
    this.actor.say(r.say, 1500, true);
    this.reactionFx(r.fx, ms, at);
    if (outcome.kind === 'hit') {
      const color = item === 'balloon' ? '#7fd8ff' : item === 'cake' ? '#fff4f8' : '#ff3b3b';
      this.fx.splash(at.x, at.y, 18, color);
      this.stage.shake(0.7);
    }
    if (outcome.kind === 'bonk' || outcome.kind === 'slip') this.stage.shake(1);
    if (outcome.kind === 'catch') this.fx.hearts(at.x, at.y, 8);
    if (outcome.points > 0) {
      this.save.hits++;
      const hit = this.combo.hit(this.now(), outcome.points);
      // Hits keep it awake and count for the combo, but are not "spam" for the dizzy check.
      this.mood.touch(this.now(), hit.combo);
      this.actor.flag('tap', false);
      this.renderMood();
      this.addScore(hit.points);
      this.save.bestCombo = Math.max(this.save.bestCombo, hit.combo);
      this.renderHud(true);
      if (hit.milestone) this.stage.popup(`COMBO x${hit.milestone}!`, { small: hit.milestone % 10 !== 0 });
      if (hit.superDance) this.timer(ms, () => this.request('super', 2));
      const h = this.head();
      this.stage.popup(`+${hit.points}`, { small: true, x: h.x, y: h.y - 20 });
      if (outcome.bonus) this.timer(250, () => this.stage.popup('DANCE HIT x2!'));
    }
  }

  private reactionFx(fx: ReactionFx, ms: number, at: Vec): void {
    switch (fx) {
      case 'absorb':
        this.actor.flag('absorb', true);
        this.timer(ms * 0.8, () => this.actor.flag('absorb', false));
        break;
      case 'squirt':
        this.timer(ms * 0.6, () => {
          const h = this.head();
          this.fx.spray(h.x, h.y + 30, -1, 16);
          this.fx.spray(h.x, h.y + 30, 1, 16);
          this.sound.play('splash');
        });
        break;
      case 'sparks':
        this.actor.flag('zzt', true);
        [0, 250, 500, 750, 1000].forEach((t) => this.timer(t, () => {
          const h = this.head();
          this.fx.sparks(h.x, h.y, 10);
          this.actor.flag('zzt', t % 500 === 0);
        }));
        this.timer(ms, () => this.actor.flag('zzt', false));
        break;
      case 'bloom':
        this.bloom(ms);
        break;
      case 'rain':
        this.rainFx(ms);
        break;
      case 'passThrough':
        this.fx.puffs(at.x, at.y, 8);
        break;
      case 'beam':
        this.tractorBeam(ms);
        break;
      case 'teleport':
        this.timer(ms * 0.45, () => this.teleport());
        break;
      case 'stars':
        this.dizzyStars(ms);
        break;
      case 'drips':
        this.actor.flag('soaked', true);
        this.timer(ms * 0.3, () => {
          const c = this.center();
          this.fx.spray(c.x, c.y, -1, 14);
          this.fx.spray(c.x, c.y, 1, 14);
        });
        this.timer(ms, () => this.actor.flag('soaked', false));
        break;
      case null:
        break;
    }
  }

  private landed(item: ThrowId, at: Vec): void {
    switch (item) {
      case 'tomato':
      case 'cake': {
        const d = document.createElement('div');
        d.className = 'decal';
        d.style.left = `${at.x}px`;
        d.style.top = `${at.y}px`;
        d.style.background = item === 'cake' ? 'radial-gradient(#fff4f8, #ffb3d9 70%, transparent 72%)' : 'radial-gradient(#ff3b3b, #c41f1f 70%, transparent 72%)';
        $('#props').appendChild(d);
        this.timer(3100, () => d.remove());
        this.fx.splash(at.x, at.y, 10, item === 'cake' ? '#fff4f8' : '#ff3b3b');
        this.sound.play('splat');
        break;
      }
      case 'balloon':
        this.fx.splash(at.x, at.y, 26);
        this.sound.play('splash');
        break;
      case 'flowers':
        this.fx.petals(at.x, at.y - 10, 10);
        break;
      case 'ball':
        break;
      case 'banana': {
        const x = at.x - this.stageEl.clientWidth / 2;
        if (Math.abs(x - this.actor.x) < this.aw() * 0.35) {
          this.react(reactionFor(this.charArt.id, 'banana', 'slip'), { kind: 'slip', points: 4, bonus: false }, at, 'banana');
          return;
        }
        this.addPeel(x, at.y);
        break;
      }
    }
  }

  private addPeel(x: number, y: number): void {
    if (this.peels.length >= 3) this.removePeel(this.peels[0] as Peel);
    const el = document.createElement('div');
    el.className = 'peel';
    el.innerHTML = throwSvg('banana', 40);
    el.style.left = `calc(50% + ${x}px)`;
    el.style.top = `${y}px`;
    $('#props').appendChild(el);
    const peel: Peel = { x, el, timer: 0 };
    peel.timer = this.timer(12000, () => this.removePeel(peel));
    this.peels.push(peel);
    this.stage.popup('Watch your step!', { small: true });
  }

  private removePeel(p: Peel): void {
    clearTimeout(p.timer);
    p.el.remove();
    this.peels = this.peels.filter((q) => q !== p);
  }

  private slipOn(p: Peel): void {
    if (!this.peels.includes(p)) return;
    this.removePeel(p);
    const c = this.center();
    this.react(reactionFor(this.charArt.id, 'banana', 'slip'), { kind: 'slip', points: 4, bonus: false }, c, 'banana');
  }

  // ---------- score, unlocks, switching ----------
  private addScore(n: number): void {
    if (n <= 0) return;
    const before = this.save.score;
    this.save.score += n;
    crossed(before, this.save.score).forEach((u) => this.unlocked(u));
    this.persist();
  }

  private unlocked(u: Unlock): void {
    this.sound.play('fanfare');
    if (u.kind === 'char') {
      const art = CHARACTERS[u.index];
      if (art) this.stage.banner('NEW UNLOCK!', `${art.name} joined the arena. Press ${u.index + 1} to play.`);
      this.renderRoster();
    } else if (u.kind === 'hat') {
      this.save.hat = u.index;
      this.actor.setHat(u.index);
      this.stage.banner('NEW UNLOCK!', `${u.label}! Tap the hat button to swap.`);
    } else {
      this.stage.banner('NEW MOVE!', `${u.label} added to the mix.`);
    }
    this.fx.confetti(this.stageEl.clientWidth / 2, this.stageEl.clientHeight * 0.4, 40, 1.2);
  }

  private switchTo(i: number): void {
    if (i === this.cur || i < 0 || i >= CHARACTERS.length) return;
    const card = document.querySelector<HTMLElement>(`.card[data-i="${i}"]`);
    if (!charOpen(this.save.score, i)) {
      card?.classList.remove('nope');
      void card?.offsetWidth;
      card?.classList.add('nope');
      this.stage.popup(`Needs ${CHAR_UNLOCK[i]} stars`, { small: true });
      this.sound.play('bonk');
      return;
    }
    this.sound.unlock();
    this.cleanupDuo();
    this.endNap(false);
    this.queue.clear();
    this.actor.stop();
    this.actor.setFace(null);
    this.actor.clearOverlay();
    ['gloom', 'soaked', 'absorb', 'zzt', 'bloom', 'tap'].forEach((c) => this.actor.flag(c, false));
    const c = this.center();
    this.fx.puffs(c.x, c.y, 16);
    this.sound.play('poof');
    const art = CHARACTERS[i];
    if (!art) return;
    this.save.char = i;
    this.sound.voice = art.voice;
    this.persist();
    this.renderRoster();
    const swap = () => {
      this.actor.render(art, this.save.hat);
      this.actor.say(art.name.toUpperCase(), 1200, true);
      this.stage.announce(`${art.name}, ${art.blurb.toLowerCase()}`);
      if (!this.reduced) this.actor.mv.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
    };
    if (this.reduced) swap();
    else this.actor.mv.animate([{ transform: 'scale(1)' }, { transform: 'scale(0)' }], { duration: 180, easing: 'ease-in' }).onfinish = swap;
  }

  // ---------- rendering ----------
  private renderHud(bump = false): void {
    const score = $('#score');
    score.textContent = String(this.save.score).padStart(6, '0');
    if (bump && !this.reduced) {
      const box = score.parentElement;
      box?.classList.remove('bump');
      void box?.offsetWidth;
      box?.classList.add('bump');
    }
    $('#bar').style.width = `${Math.round(this.combo.fill * 100)}%`;
    $('#barWrap').setAttribute('aria-valuenow', String(this.combo.count % 20));
    $('#mult').textContent = `x${Math.min(5, 1 + Math.floor(this.combo.count / 5))}`;
    $('#combo').classList.toggle('hot', this.combo.count >= 5);
  }

  private renderMood(): void {
    const m: Mood = this.mood.mood;
    const el = $('#mood');
    if (el.dataset.m === m) return;
    el.dataset.m = m;
    el.textContent = `Mood: ${m}`;
  }

  private renderRoster(): void {
    $('#roster').innerHTML = CHARACTERS.map((c, i) => {
      const open = charOpen(this.save.score, i);
      return `<button type="button" class="card${i === this.cur ? ' on' : ''}${open ? '' : ' lock'}" data-i="${i}" aria-pressed="${i === this.cur}" aria-label="${open ? c.name : `${c.name}, locked until ${CHAR_UNLOCK[i]} stars`} (key ${i + 1})">
        <span class="k">${i + 1}</span>${charSvg(c, `m${i}`)}<span class="nm">${open ? c.name : '???'}</span>${open ? '' : `<span class="req">${CHAR_UNLOCK[i]} ★</span>`}</button>`;
    }).join('');
  }

  private renderTray(): void {
    $('#tray').innerHTML = THROW_IDS.map((id) => `<button type="button" class="tb" role="radio" data-t="${id}" aria-checked="${id === this.thrower.item}" aria-label="${THROWABLES[id].label}" title="${THROWABLES[id].label}">${throwSvg(id, 36)}</button>`).join('');
  }

  private hideHint(): void {
    if (this.actions >= 2) $('#hint').classList.add('gone');
  }

  private openHelp(): void {
    const words = $('#words');
    words.innerHTML = SECRET_WORDS.map((w) => {
      const got = this.save.words.includes(w);
      return `<span class="${got ? 'got' : ''}">${got ? w.toUpperCase() : '?'.repeat(w.length)}</span>`;
    }).join('');
    $('#wCount').textContent = `${this.save.words.length} of ${SECRET_WORDS.length}`;
    $('#unl').innerHTML = UNLOCKS.map((u) => {
      const label = u.kind === 'char' ? `${CHARACTERS[u.index]?.name ?? ''} (dancer)` : u.label;
      const got = this.save.score >= u.at;
      return `<div class="${got ? 'got' : ''}"><span>${label}</span><em>${got ? 'Unlocked' : `${this.save.score} / ${u.at} ★`}</em></div>`;
    }).join('');
    this.modal.hidden = false;
    $('#mClose').focus();
  }

  private closeHelp(): void {
    this.modal.hidden = true;
    $('#reset').classList.remove('sure');
    $('#reset').textContent = 'Reset progress';
    $('#helpB').focus();
  }

  // ---------- events ----------
  private bind(): void {
    const stage = this.stageEl;
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      try { stage.setPointerCapture(e.pointerId); } catch { /* not supported */ }
      this.thrower.down(e);
    });
    stage.addEventListener('pointermove', (e) => this.thrower.move(e));
    stage.addEventListener('pointerup', (e) => {
      if (this.thrower.up(e) === 'tap') this.tap(this.local(e));
    });
    stage.addEventListener('pointercancel', () => this.thrower.cancel());
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') this.actor.look(e.clientX, e.clientY); }, { passive: true });

    $('#roster').addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('.card');
      if (card) this.switchTo(Number(card.dataset.i));
    });
    $('#tray').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.tb');
      const id = b?.dataset.t as ThrowId | undefined;
      if (!id) return;
      this.sound.unlock();
      if (this.thrower.item === id) {
        this.thrower.lob(id);
      } else {
        this.thrower.item = id;
        document.querySelectorAll('.tb').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
        this.sound.play('pop');
      }
    });
    $('#pad').addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('.pb')?.dataset.a;
      if (!a) return;
      if (a === 'kb') {
        this.kb.value = '';
        this.kb.focus();
        return;
      }
      if (this.registerInput()) return;
      if (a === 'dance') this.request(this.randomMove(), 1);
      else if (a === 'spin') this.request('spin', 1);
      else if (a === 'party') this.request('party', 1);
      else if (a === 'duo') { if (!this.startDuo()) this.request('party', 1); }
      else if (a === 'wow') this.surprise();
    });

    $('#sndB').addEventListener('click', () => {
      this.save.muted = !this.save.muted;
      this.sound.muted = this.save.muted;
      this.sound.unlock();
      const b = $('#sndB');
      b.setAttribute('aria-pressed', String(this.save.muted));
      b.setAttribute('aria-label', this.save.muted ? 'Turn sound on' : 'Mute sound');
      this.persist();
      if (!this.save.muted) this.sound.play('coin');
    });
    $('#sndB').setAttribute('aria-pressed', String(this.save.muted));
    $('#hatB').addEventListener('click', () => {
      if (!hatOpen(this.save.score, 1)) {
        this.stage.popup(`First hat at ${HAT_UNLOCK[1]} stars`, { small: true });
        return;
      }
      this.save.hat = nextHat(this.save.score, this.save.hat);
      this.actor.setHat(this.save.hat);
      this.stage.popup(HAT_LABELS[this.save.hat] ?? '', { small: true });
      this.sound.play('pop');
      this.persist();
    });
    const fs = $('#fsB');
    if (!document.fullscreenEnabled) fs.hidden = true;
    fs.addEventListener('click', () => {
      const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      p.catch(() => this.stage.popup('Fullscreen is not available here', { small: true }));
    });
    $('#helpB').addEventListener('click', () => this.openHelp());
    $('#mClose').addEventListener('click', () => this.closeHelp());
    this.modal.addEventListener('click', (e) => { if (e.target === this.modal) this.closeHelp(); });
    $('#reset').addEventListener('click', () => {
      const btn = $('#reset');
      if (!btn.classList.contains('sure')) {
        btn.classList.add('sure');
        btn.textContent = 'Tap again to erase all stars and unlocks';
        clearTimeout(this.resetArmed);
        this.resetArmed = window.setTimeout(() => { btn.classList.remove('sure'); btn.textContent = 'Reset progress'; }, 4000);
        return;
      }
      Object.assign(this.save, { score: 0, char: 0, hat: 0, words: [], bestCombo: 0, hits: 0 });
      this.persist();
      this.actor.render(this.charArt, 0);
      this.sound.voice = this.charArt.voice;
      this.renderRoster();
      this.renderHud();
      this.closeHelp();
    });

    // Phone keyboards may compose a whole word and resend it as it grows ("h", "he", "hel").
    // Only the new letters at the end are typed; the field is cleared once composing ends.
    let sent = '';
    const flush = () => {
      const v = this.kb.value;
      if (v.startsWith(sent)) for (const ch of v.slice(sent.length)) this.typeChar(ch);
      sent = v;
    };
    this.kb.addEventListener('input', (e) => {
      flush();
      if (!(e as InputEvent).isComposing) {
        this.kb.value = '';
        sent = '';
      }
    });
    this.kb.addEventListener('compositionend', () => {
      flush();
      this.kb.value = '';
      sent = '';
    });

    // Keep Tab inside the help sheet while it is open.
    this.modal.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = [...this.modal.querySelectorAll<HTMLElement>('button')];
      const first = f[0];
      const last = f[f.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.modal.hidden) {
        if (e.key === 'Escape') this.closeHelp();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const onButton = !!target?.closest('button');
      const inKb = target === this.kb;
      if (onButton && (e.key === ' ' || e.key === 'Enter')) return;
      if (e.key === 'Enter') { e.preventDefault(); this.shout(); return; }
      if (e.key === 'Backspace') { if (!inKb) e.preventDefault(); this.backspace(); return; }
      if (e.key === 'Escape') { this.kb.blur(); return; }
      if (inKb) return; // letters from the on-screen keyboard arrive through 'input'
      if (/^[1-5]$/.test(e.key)) { this.switchTo(Number(e.key) - 1); return; }
      switch (e.key) {
        case 'ArrowLeft': case 'ArrowRight':
          e.preventDefault();
          if (!this.registerInput()) this.hopTo(this.actor.x + (e.key === 'ArrowLeft' ? -1 : 1) * this.aw() * 0.6, 'hopSmall');
          return;
        case 'ArrowUp':
          e.preventDefault();
          if (!this.registerInput()) this.request('jump', 1);
          return;
        case 'ArrowDown':
          e.preventDefault();
          if (!this.registerInput()) this.request('squash', 1);
          return;
      }
      if (e.key.length === 1) {
        if (e.key === ' ') e.preventDefault();
        this.typeChar(e.key, e.repeat);
      }
    });

    window.addEventListener('resize', () => {
      const x = this.clampX(this.actor.x);
      this.actor.moveTo(x, 0);
      this.stage.setX(x);
    });
  }
}
