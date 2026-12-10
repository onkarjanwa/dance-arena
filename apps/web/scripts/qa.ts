/**
 * Manual-QA helper: drives the game in a real Chrome, plays through the main
 * interactions and saves screenshots to qa-shots/. Fails on console errors or
 * when an interaction has no visible effect.
 *
 *   npm run build && npm run qa                      the built page from file:// (no server: leaderboard is offline)
 *   QA_URL=http://localhost:8788/ npm run qa         against a running server (Docker preview)
 *   QA_FULL_RUN=1 QA_URL=… npm run qa                also plays a full ranked 60 s Dance-Off
 *   CHROME_PATH overrides the browser.
 */
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer, { type Page } from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const URL = process.env.QA_URL || `file://${resolve('dist/index.html')}`;
const ONLINE = URL.startsWith('http');
const FULL_RUN = ONLINE && process.env.QA_FULL_RUN === '1';
const LAUNCH = { executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] };
/** A returning player: analytics already declined, tutorial done. */
const RETURNING = { consent: 'no', tutorial: true };
const seedProfile = (p: Page, profile: object) =>
  p.evaluateOnNewDocument((v) => localStorage.setItem('dance-arena.profile.v2', JSON.stringify(v)), profile);
const visible = (p: Page, sel: string) =>
  p.$eval(sel, (e) => !(e as HTMLElement).hidden && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none').catch(() => false);
const openSheet = (p: Page) => p.evaluate(() => document.querySelector('.modal:not([hidden])')?.id ?? null);

/** From the start screen into free play. */
async function enterFree(page: Page) {
  await page.click('#start [data-go="free"]');
  await sleep(300);
  if (await visible(page, '#coach')) { await page.click('#coachSkip'); await sleep(150); }
}
const OUT = resolve('qa-shots');
mkdirSync(OUT, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const results: { check: string; ok: boolean; note?: string }[] = [];
const check = (name: string, ok: boolean, note?: string) => {
  results.push({ check: name, ok, note });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? `  (${note})` : ''}`);
};

const score = (p: Page) => p.$eval('#score', (e) => Number(e.textContent));
const stageBox = async (p: Page) => {
  const b = await p.$eval('#stage', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  return b;
};

async function run(name: string, viewport: { width: number; height: number; isMobile?: boolean; hasTouch?: boolean }, opts: { reduced?: boolean; seed?: object } = {}) {
  const browser = await puppeteer.launch(LAUNCH);
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
  if (opts.reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (opts.seed) await page.evaluateOnNewDocument((s) => localStorage.setItem('dance-arena.v1', JSON.stringify(s)), opts.seed);
  await seedProfile(page, RETURNING);
  await page.goto(URL, { waitUntil: 'load' });
  await sleep(600);
  await page.screenshot({ path: `${OUT}/${name}-0-start.png` });
  check(`${name}: start screen shows`, (await openSheet(page)) === 'start');
  await enterFree(page);
  await sleep(300);
  await page.screenshot({ path: `${OUT}/${name}-1-load.png` });

  // Layout: nothing wider than the screen, stage has room, tap targets >= 48px
  const layout = await page.evaluate(() => {
    const small = [...document.querySelectorAll<HTMLElement>('button')].filter((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && (r.width < 44 || r.height < 44);
    }).map((b) => b.getAttribute('aria-label') ?? b.textContent);
    const st = document.querySelector('#stage')!.getBoundingClientRect();
    return { scrollW: document.documentElement.scrollWidth, w: window.innerWidth, h: window.innerHeight, docH: document.documentElement.scrollHeight, stageH: st.height, small };
  });
  check(`${name}: no horizontal overflow`, layout.scrollW <= viewport.width && layout.w <= viewport.width, `${layout.scrollW} vs ${viewport.width}`);
  check(`${name}: fits the screen height`, layout.docH <= viewport.height + 1, `${layout.docH} vs ${viewport.height}`);
  check(`${name}: stage has room`, layout.stageH >= 200, `${Math.round(layout.stageH)}px`);
  check(`${name}: tap targets >= 44px`, layout.small.length === 0, layout.small.join(', '));

  const s = await stageBox(page);
  const s0 = await score(page);
  // Tap the stage to hop
  if (viewport.hasTouch) await page.touchscreen.tap(s.x + s.w * 0.25, s.y + s.h * 0.5);
  else await page.mouse.click(s.x + s.w * 0.25, s.y + s.h * 0.5);
  await sleep(250);
  await page.screenshot({ path: `${OUT}/${name}-2-hop.png` });
  const s1 = await score(page);
  check(`${name}: tap scores and hops`, s1 > s0, `${s0} -> ${s1}`);
  await sleep(500);

  // Typing: letters in the bubble
  if (!viewport.hasTouch) {
    await page.focus('#stage');
    await page.keyboard.type('hi', { delay: 150 });
    await sleep(150);
    const bubble = await page.$eval('#hero .bub span', (e) => e.textContent);
    check(`${name}: letters show in the bubble`, bubble === 'HI', String(bubble));
    await page.screenshot({ path: `${OUT}/${name}-3-type.png` });
    await page.keyboard.press('Space');
    await sleep(500);
    const disco = await page.$eval('#stage', (e) => e.classList.contains('disco'));
    check(`${name}: space starts the party`, disco || !!opts.reduced);
    await page.screenshot({ path: `${OUT}/${name}-4-party.png` });
    await sleep(1800);
    // Secret word
    await page.keyboard.type(' hello', { delay: 120 });
    await sleep(400);
    const found = await page.evaluate(() => JSON.parse(localStorage.getItem('dance-arena.v1') ?? '{}').words ?? []);
    check(`${name}: secret word 'hello' found and saved`, found.includes('hello'), JSON.stringify(found));
    await page.screenshot({ path: `${OUT}/${name}-5-hello.png` });
    await sleep(1600);
    // Fast typing must not drop letters
    await page.keyboard.type(' magic', { delay: 35 });
    await sleep(300);
    const fast = await page.evaluate(() => JSON.parse(localStorage.getItem('dance-arena.v1') ?? '{}').words ?? []);
    check(`${name}: fast-typed 'magic' is detected`, fast.includes('magic'), JSON.stringify(fast));
    await sleep(1400);
    // Switch character with a number key
    await page.keyboard.press('2');
    await sleep(700);
    const c = await page.$eval('#hero', (e) => (e as HTMLElement).dataset.c);
    check(`${name}: key 2 switches to Bolt`, c === 'bolt', String(c));
  } else {
    // Pad button
    await page.tap('.pb[data-a="party"]');
    await sleep(500);
    await page.screenshot({ path: `${OUT}/${name}-4-party.png` });
    await sleep(1800);
    await page.tap('.card[data-i="2"]');
    await sleep(700);
    const c = await page.$eval('#hero', (e) => (e as HTMLElement).dataset.c);
    check(`${name}: roster tap switches to Sprout`, c === 'sprout', String(c));
  }

  // Throw: flick from bottom-left towards the character
  for (const item of ['tomato', 'balloon', 'flowers']) {
    await page.click(`.tb[data-t="${item}"]`);
    await sleep(100);
    const before = await score(page);
    const box = await page.$eval('#hero svg', (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    const sx = s.x + 30;
    const sy = s.y + s.h - 30;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(sx + ((box.x - sx) * 0.35 * i) / steps, sy + ((box.y - 160 - sy) * 0.35 * i) / steps);
      await sleep(12);
    }
    await page.mouse.up();
    await sleep(380);
    await page.screenshot({ path: `${OUT}/${name}-6-throw-${item}.png` });
    await sleep(900);
    const after = await score(page);
    check(`${name}: flick-throw ${item} is scored or dodged`, after >= before, `${before} -> ${after}`);
    await sleep(1400);
  }

  // Tray double-press lobs at the character (keyboard path). A ball always scores: header or bonk.
  await sleep(1500);
  await page.click('.tb[data-t="ball"]');
  const beforeLob = await score(page);
  await page.click('.tb[data-t="ball"]');
  await sleep(1000);
  await page.screenshot({ path: `${OUT}/${name}-7-lob-ball.png` });
  const afterLob = await score(page);
  check(`${name}: lobbed ball always reaches the character`, afterLob > beforeLob, `${beforeLob} -> ${afterLob}`);
  await sleep(2000);

  // Help sheet: the header button where there is room, otherwise Menu, then How to play
  if (await visible(page, '#helpB')) await page.click('#helpB');
  else {
    await page.click('#menuB');
    await sleep(250);
    await page.click('#start [data-go="help"]');
  }
  await sleep(250);
  await page.screenshot({ path: `${OUT}/${name}-8-help.png` });
  const open = await page.$eval('#modal', (e) => !(e as HTMLElement).hidden);
  check(`${name}: help sheet opens`, open);
  await page.click('#mClose');

  check(`${name}: no console errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
}

async function moods() {
  const browser = await puppeteer.launch(LAUNCH);
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument(() => localStorage.setItem('dance-arena.v1', JSON.stringify({ score: 59 })));
  await seedProfile(page, RETURNING);
  await page.goto(URL, { waitUntil: 'load' });
  await sleep(400);
  await enterFree(page);
  const s = await stageBox(page);
  await page.mouse.click(s.x + s.w * 0.7, s.y + s.h * 0.6);
  await sleep(500);
  const banner = await page.$eval('.banner', (e) => e.textContent ?? '').catch(() => '');
  check('unlock: crossing 60 stars shows NEW UNLOCK for Puff', banner.includes('NEW UNLOCK') && banner.includes('Puff'), banner);
  await page.screenshot({ path: `${OUT}/moods-1-unlock.png` });
  const puffOpen = await page.$eval('.card[data-i="3"]', (e) => !e.classList.contains('lock'));
  check('unlock: Puff card is no longer a silhouette', puffOpen);
  await sleep(2600);
  await page.click('.pb[data-a="duo"]');
  await sleep(1200);
  const friends = await page.$$eval('.friend', (e) => e.length);
  check('duo: a second character joins', friends === 1);
  await page.screenshot({ path: `${OUT}/moods-2-duo.png` });
  await sleep(5000);
  check('duo: the friend leaves afterwards', (await page.$$eval('.friend', (e) => e.length)) === 0);
  for (let i = 0; i < 30; i++) {
    await page.mouse.click(s.x + s.w * (0.3 + (i % 5) * 0.1), s.y + s.h * 0.5);
    await sleep(60);
  }
  await sleep(200);
  const dizzy = await page.$eval('#mood', (e) => e.textContent);
  check('mood: spamming makes it dizzy', dizzy === 'Mood: dizzy', String(dizzy));
  await page.screenshot({ path: `${OUT}/moods-3-dizzy.png` });
  await sleep(3200);
  check('mood: recovers from dizzy', (await page.$eval('#mood', (e) => e.textContent)) !== 'Mood: dizzy');
  await sleep(10_500);
  const bored = await page.$eval('#mood', (e) => e.textContent);
  check('mood: bored after 10 s idle', bored === 'Mood: bored', String(bored));
  await page.screenshot({ path: `${OUT}/moods-4-bored.png` });
  await sleep(20_000);
  const sleepy = await page.$eval('#mood', (e) => e.textContent);
  check('mood: falls asleep after 30 s idle', sleepy === 'Mood: sleepy', String(sleepy));
  await page.screenshot({ path: `${OUT}/moods-5-asleep.png` });
  await page.mouse.click(s.x + s.w * 0.5, s.y + s.h * 0.3);
  await sleep(300);
  check('mood: any input wakes it', (await page.$eval('#mood', (e) => e.textContent)) === 'Mood: happy');
  check('moods: no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}


/** First visit: start screen, analytics choice, tutorial, and the v2 sheets. */
async function firstVisit() {
  const browser = await puppeteer.launch(LAUNCH);
  const page = await browser.newPage();
  const errors: string[] = [];
  const thirdParty: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !(!ONLINE && /api|Failed to load|ERR_FILE/.test(m.text()))) errors.push(m.text()); });
  page.on('request', (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(URL.replace(/\/[^/]*$/, ''))) thirdParty.push(u); });
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(URL, { waitUntil: 'load' });
  await sleep(700);
  await page.screenshot({ path: `${OUT}/first-1-start.png` });
  check('first visit: start screen with three modes', (await openSheet(page)) === 'start' && (await page.$$('#start [data-go="free"], #start [data-go="random"], #start [data-go="daily"]')).length === 3);
  const gaId = ONLINE ? ((await (await fetch(new globalThis.URL('api/config', URL))).json()) as { gaId: string }).gaId : '';
  if (gaId) {
    check('first visit: analytics question is asked', await visible(page, '#consent'));
    await page.screenshot({ path: `${OUT}/first-1b-consent.png` });
    await page.click('#consentNo');
    await sleep(200);
    check('first visit: "No thanks" hides the banner and is saved',
      !(await visible(page, '#consent')) && (await page.evaluate(() => JSON.parse(localStorage.getItem('dance-arena.profile.v2') ?? '{}').consent)) === 'no');
  } else {
    check('first visit: no analytics question when analytics is not configured', !(await visible(page, '#consent')));
  }
  check(ONLINE ? 'install manifest is linked when served' : 'no install manifest from a file (avoids a CORS error)',
    !!(await page.$('link[rel=manifest]')) === ONLINE);
  check('first visit: no Google script before consent', !(await page.$('script[src*="googletagmanager"]')) && thirdParty.length === 0, thirdParty.slice(0, 2).join(', '));

  await page.click('#start [data-go="badges"]');
  await sleep(300);
  const tiles = await page.$$eval('#badgeGrid > *', (e) => e.length);
  check('badges sheet lists every badge', tiles === 21, String(tiles));
  await page.screenshot({ path: `${OUT}/first-2-badges.png` });
  await page.keyboard.press('Escape');
  await sleep(200);
  check('Escape closes a sheet', (await openSheet(page)) !== 'badges');

  if ((await openSheet(page)) !== 'start') { await page.click('#menuB'); await sleep(200); }
  await page.click('#start [data-go="settings"]');
  await sleep(300);
  check('settings sheet opens with volume, beat, motion and analytics', (await openSheet(page)) === 'settings' && !!(await page.$('#vol')) && !!(await page.$('#motion')) && !!(await page.$('#gaSet')));
  await page.screenshot({ path: `${OUT}/first-3-settings.png` });
  await page.select('#motion', 'reduce');
  await sleep(100);
  check('settings: motion choice is saved', (await page.evaluate(() => JSON.parse(localStorage.getItem('dance-arena.profile.v2') ?? '{}').motion)) === 'reduce');
  await page.select('#motion', 'system');
  await page.keyboard.press('Escape');
  await sleep(200);

  await page.click('#boardB');
  await sleep(ONLINE ? 1200 : 900);
  const rows = await page.$$eval('#boardList li', (li) => li.map((l) => l.textContent ?? ''));
  check('leaderboard sheet opens with three tabs', (await openSheet(page)) === 'boards' && (await page.$$('#boards [role=tab]')).length === 3);
  check(ONLINE ? 'leaderboard loads from the server' : 'leaderboard says it is offline when there is no server',
    ONLINE ? !rows.some((r) => r.includes('nap') || r.includes('Loading')) : rows.some((r) => r.includes('nap')), rows.slice(0, 2).join(' | '));
  await page.screenshot({ path: `${OUT}/first-4-board.png` });
  await page.keyboard.press('Escape');
  await sleep(200);

  if ((await openSheet(page)) !== 'start') { await page.click('#menuB'); await sleep(200); }
  await page.click('#start [data-go="free"]');
  await sleep(400);
  check('first free play shows the 3-step tutorial', await visible(page, '#coach'));
  await page.screenshot({ path: `${OUT}/first-5-coach.png` });
  const s = await stageBox(page);
  await page.mouse.click(s.x + s.w * 0.3, s.y + s.h * 0.5);
  await sleep(700);
  const step2 = await page.$eval('#coachTxt', (e) => e.textContent ?? '');
  check('tutorial moves on after the first tap', step2.startsWith('2/3'), step2);
  await page.click('#coachSkip');
  await sleep(200);
  check('tutorial can be skipped and stays done', !(await visible(page, '#coach')) && (await page.evaluate(() => JSON.parse(localStorage.getItem('dance-arena.profile.v2') ?? '{}').tutorial)) === true);
  check('first visit: no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
}

/** Starts a Dance-Off. Online it is ranked; from file:// it falls back to a practice run. */
async function beginDanceOff(page: Page, mode: 'random' | 'daily' = 'random') {
  if ((await openSheet(page)) === 'start') await page.click(`#start [data-go="${mode}"]`);
  await sleep(400);
  if ((await openSheet(page)) === 'namer') {
    await page.click('#nameRoll');
    await sleep(100);
    await page.click('#nameOk');
    await sleep(300);
  }
  for (let i = 0; i < 30 && (await openSheet(page)) === 'ready'; i++) {
    const title = await page.$eval('#rdTitle', (e) => e.textContent ?? '');
    if (title.includes('nap')) { await page.click('#rdBtns button'); await sleep(300); break; }
    await sleep(300);
  }
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.body.classList.contains('running'))); i++) await sleep(150);
  return page.evaluate(() => document.body.classList.contains('running'));
}

/** Plays like a person: reads the prompt, types words, taps, lobs throws, with uneven timing. */
async function playFor(page: Page, ms: number, shots: (t: number) => Promise<void> = async () => {}) {
  const s = await stageBox(page);
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < ms && (await page.evaluate(() => document.body.classList.contains('running')))) {
    const text = (await page.$eval('#promptTxt', (e) => e.textContent ?? '').catch(() => '')) as string;
    const on = await page.$eval('#prompt', (e) => e.classList.contains('on') && !e.classList.contains('done'));
    const word = on ? /^Type ([A-Z]+)!/.exec(text)?.[1] : undefined;
    if (word) {
      await page.focus('#stage');
      await page.keyboard.type(word.toLowerCase(), { delay: 140 + (i % 3) * 40 });
    } else if (on && /Hit it/.test(text)) {
      const sel = await page.$eval('.tb[aria-checked="true"]', (e) => (e as HTMLElement).dataset.t ?? '').catch(() => 'ball');
      await page.click(`.tb[data-t="${sel}"]`);
      await page.click(`.tb[data-t="${sel}"]`);
      await sleep(500);
    } else {
      await page.mouse.click(s.x + s.w * (0.3 + ((i * 7) % 5) * 0.1), s.y + s.h * (0.4 + ((i * 3) % 4) * 0.05));
    }
    await shots(Date.now() - t0);
    i++;
    await sleep(260 + ((i * 97) % 230));
  }
}

/** A full ranked minute against the real server, then the board. */
async function fullRun() {
  const browser = await puppeteer.launch(LAUNCH);
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 1280, height: 800 });
  await seedProfile(page, RETURNING);
  await page.goto(URL, { waitUntil: 'load' });
  await sleep(600);
  const started = await beginDanceOff(page, 'random');
  check('dance-off: a ranked run starts after the name pick and countdown', started);
  const name = await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('dance-arena.profile.v2') ?? '{}');
    return p.name ? true : false;
  });
  check('dance-off: the picked name is saved', name);
  let shot = 0;
  await playFor(page, 75_000, async (t) => {
    if (shot === 0 && t > 4_000) {
      shot++;
      await page.screenshot({ path: `${OUT}/run-1-playing.png` });
      check('dance-off: timer shows, mood pill and hint are hidden', await visible(page, '#runhud') && !(await visible(page, '#mood')) && !(await visible(page, '#hint')));
    } else if (shot === 1 && t > 20_000 && (await page.$eval('#prompt', (e) => e.classList.contains('on')))) {
      shot++;
      await page.screenshot({ path: `${OUT}/run-2-prompt.png` });
    }
  });
  for (let i = 0; i < 40 && (await openSheet(page)) !== 'results'; i++) await sleep(250);
  await sleep(600);
  await page.screenshot({ path: `${OUT}/run-3-results.png` });
  const res = await page.evaluate(() => ({
    score: Number(document.querySelector('#resScore')?.textContent),
    line: document.querySelector('#resLine')?.textContent ?? '',
    prompts: Number(document.querySelector('#resStats b')?.textContent),
  }));
  const scoreOnScreen = await page.$eval('#resScore', (e) => { const r = e.getBoundingClientRect(); const sh = e.closest('.sheet')!.getBoundingClientRect(); return r.top >= sh.top && r.bottom <= sh.bottom && r.bottom <= window.innerHeight; });
  const buttonsOnScreen = await page.$eval('#resMenu', (e) => e.getBoundingClientRect().bottom <= window.innerHeight);
  check('dance-off: score and buttons are both on screen, however many badges', scoreOnScreen && buttonsOnScreen);
  check('dance-off: results show a score and completed prompts', res.score > 0 && res.prompts > 0, JSON.stringify(res));
  check('dance-off: the server ranked the run', /#\d+/.test(res.line), res.line);
  const mood = await page.$eval('#mood', (e) => e.textContent ?? '');
  check('dance-off: the dancer is not sleepy or dizzy afterwards', !/sleepy|dizzy/.test(mood), mood);
  // Share: headless Chrome has no share sheet, so the card downloads as a PNG.
  rmSync(`${OUT}/dance-arena-score.png`, { force: true });
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT });
  await page.click('#resShare');
  for (let i = 0; i < 30 && !existsSync(`${OUT}/dance-arena-score.png`); i++) await sleep(200);
  const png = existsSync(`${OUT}/dance-arena-score.png`) ? readFileSync(`${OUT}/dance-arena-score.png`) : null;
  check('dance-off: Share makes a score card picture', !!png && png.length > 20_000 && png.subarray(1, 4).toString() === 'PNG', png ? `${png.length} bytes` : 'no file');
  await page.click('#resBoard');
  await sleep(1500);
  const mine = await page.$$eval('#boardList li.me', (li) => li.map((l) => l.textContent ?? ''));
  check('dance-off: my score is on the board, marked as me', mine.length === 1 && mine[0]!.includes(String(res.score)), mine.join(' | '));
  await page.screenshot({ path: `${OUT}/run-4-board.png` });
  check('dance-off: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
}

/** Run HUD on a phone: starts a Dance-Off, checks the layout, then leaves through the menu. */
async function phoneRun(name: string, viewport: { width: number; height: number }) {
  const browser = await puppeteer.launch(LAUNCH);
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ ...viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await seedProfile(page, { ...RETURNING, name: { adj: 3, noun: 5, tag: 12 } });
  await page.goto(URL, { waitUntil: 'load' });
  await sleep(600);
  check(`${name}: start screen fits`, await page.$eval('#start .sheet', (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight + 1 && r.right <= window.innerWidth; }));
  await page.screenshot({ path: `${OUT}/${name}-run-0-start.png` });
  // The menu must not reopen the start screen during the countdown (a second run could start on top).
  await page.click('#start [data-go="random"]');
  for (let i = 0; i < 40 && !(await visible(page, '#count')); i++) {
    if ((await openSheet(page)) === 'ready' && (await page.$eval('#rdTitle', (e) => e.textContent ?? '')).includes('nap')) await page.click('#rdBtns button');
    await sleep(100);
  }
  await page.click('#menuB');
  await sleep(150);
  check(`${name}: menu is ignored during the countdown`, (await openSheet(page)) === null, String(await openSheet(page)));
  const started = await beginDanceOff(page, 'random');
  check(`${name}: a Dance-Off starts`, started);
  await playFor(page, 5_000);
  await page.screenshot({ path: `${OUT}/${name}-run-1-hud.png` });
  const hud = await page.evaluate(() => {
    const t = document.querySelector('#runhud')!.getBoundingClientRect();
    const st = document.querySelector('#stage')!.getBoundingClientRect();
    return { inside: t.left >= st.left && t.right <= st.right && t.top >= st.top, w: document.documentElement.scrollWidth };
  });
  check(`${name}: run HUD sits inside the stage, no overflow`, hud.inside && hud.w <= viewport.width, JSON.stringify(hud));
  await page.click('#menuB');
  await sleep(300);
  check(`${name}: menu asks before leaving a run`, (await openSheet(page)) === 'ready');
  await page.screenshot({ path: `${OUT}/${name}-run-2-leave.png` });
  await page.click('#rdBtns button:last-child');
  await sleep(400);
  check(`${name}: leaving ends the run`, !(await page.evaluate(() => document.body.classList.contains('running'))));
  check(`${name}: no page errors during the run`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
}

const seeded = { score: 420, char: 0, hat: 4, muted: true, words: [], bestCombo: 0, hits: 0 };
console.log(`QA against ${URL}${FULL_RUN ? ' with a full ranked run' : ''}`);
await firstVisit();
if (FULL_RUN) await fullRun();
await phoneRun('phone-portrait', { width: 390, height: 844 });
await phoneRun('phone-landscape', { width: 844, height: 390 });
await moods();
await run('desktop', { width: 1280, height: 800 });
await run('desktop-unlocked', { width: 1280, height: 800 }, { seed: seeded });
await run('phone-portrait', { width: 390, height: 844, isMobile: true, hasTouch: true });
await run('phone-small', { width: 360, height: 640, isMobile: true, hasTouch: true });
await run('phone-landscape', { width: 844, height: 390, isMobile: true, hasTouch: true });
await run('tablet', { width: 820, height: 1180, isMobile: true, hasTouch: true });
await run('desktop-reduced-motion', { width: 1280, height: 800 }, { reduced: true });

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
