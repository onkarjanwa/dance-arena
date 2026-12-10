/** Badges (spec FR24). Earned from lifetime totals kept in the local profile. */
import { SECRET_WORDS } from './secrets';

export interface Totals {
  runs: number;
  dailyRuns: number;
  bestRun: number;
  perfects: number;
  hits: number;
  danceHits: number;
  prompts: number;
  /** Most prompts completed in a single run. */
  bestPrompts: number;
  bestCombo: number;
  dodges: number;
  dizzies: number;
  shares: number;
  /** Characters used in at least one Dance-Off. */
  chars: string[];
}

export const emptyTotals = (): Totals => ({
  runs: 0, dailyRuns: 0, bestRun: 0, perfects: 0, hits: 0, danceHits: 0, prompts: 0, bestPrompts: 0,
  bestCombo: 0, dodges: 0, dizzies: 0, shares: 0, chars: [],
});

export interface BadgeDef {
  id: string;
  name: string;
  how: string;
  icon: string;
  test: (t: Totals, wordsFound: number) => boolean;
}

export const BADGES: readonly BadgeDef[] = [
  { id: 'first', name: 'First Dance-Off', how: 'Finish a Dance-Off', icon: '🎉', test: (t) => t.runs >= 1 },
  { id: 'regular', name: 'Regular', how: 'Finish 10 Dance-Offs', icon: '🔁', test: (t) => t.runs >= 10 },
  { id: 's300', name: 'Groover', how: 'Score 300 in one Dance-Off', icon: '⭐', test: (t) => t.bestRun >= 300 },
  { id: 's600', name: 'Star Dancer', how: 'Score 600 in one Dance-Off', icon: '🌟', test: (t) => t.bestRun >= 600 },
  { id: 's1000', name: 'Legend', how: 'Score 1,000 in one Dance-Off', icon: '👑', test: (t) => t.bestRun >= 1000 },
  { id: 'beat10', name: 'On the Beat', how: 'Hit 10 Perfects', icon: '🥁', test: (t) => t.perfects >= 10 },
  { id: 'beat100', name: 'Metronome', how: 'Hit 100 Perfects', icon: '🎼', test: (t) => t.perfects >= 100 },
  { id: 'hits50', name: 'Sharp Shooter', how: 'Land 50 throws', icon: '🎯', test: (t) => t.hits >= 50 },
  { id: 'dance10', name: 'Dance Crasher', how: 'Hit it 10 times while it dances', icon: '💃', test: (t) => t.danceHits >= 10 },
  { id: 'prompts20', name: 'Good Listener', how: 'Complete 20 prompts', icon: '📣', test: (t) => t.prompts >= 20 },
  { id: 'clean', name: 'Clean Sweep', how: 'Complete 7 prompts in one run', icon: '🧹', test: (t) => t.bestPrompts >= 7 },
  { id: 'combo20', name: 'Super Dance', how: 'Reach a x20 combo', icon: '🔥', test: (t) => t.bestCombo >= 20 },
  { id: 'combo40', name: 'Unstoppable', how: 'Reach a x40 combo', icon: '⚡', test: (t) => t.bestCombo >= 40 },
  { id: 'words8', name: 'Word Finder', how: 'Find 8 secret words', icon: '🔤', test: (_t, w) => w >= 8 },
  { id: 'words16', name: 'Word Wizard', how: 'Find every secret word', icon: '🧙', test: (_t, w) => w >= SECRET_WORDS.length },
  { id: 'dodges25', name: 'Too Slow!', how: 'Get dodged 25 times', icon: '💨', test: (t) => t.dodges >= 25 },
  { id: 'dizzy', name: 'Whoa There', how: 'Tap so fast it gets dizzy', icon: '😵', test: (t) => t.dizzies >= 1 },
  { id: 'roster5', name: 'Talent Scout', how: 'Dance-Off with 5 different dancers', icon: '🎭', test: (t) => t.chars.length >= 5 },
  { id: 'daily1', name: 'Daily Dancer', how: 'Play a Daily Dance-Off', icon: '📅', test: (t) => t.dailyRuns >= 1 },
  { id: 'daily7', name: 'Week of Moves', how: 'Play 7 Daily Dance-Offs', icon: '🗓️', test: (t) => t.dailyRuns >= 7 },
  { id: 'share', name: 'Show-Off', how: 'Share a score card', icon: '📸', test: (t) => t.shares >= 1 },
];

/** Badge ids newly earned compared with `have`. */
export function newBadges(t: Totals, wordsFound: number, have: readonly string[]): BadgeDef[] {
  return BADGES.filter((b) => !have.includes(b.id) && b.test(t, wordsFound));
}
