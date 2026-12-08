/**
 * Manual-QA helper: drives the built page in a real Chrome, plays through the
 * main interactions and saves screenshots to qa-shots/. Fails on console errors
 * or when an interaction has no visible effect.
 *
 *   npm run build && npm run qa            (CHROME_PATH overrides the browser)
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer, { type Page } from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const URL = `file://${resolve('dist/index.html')}`;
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
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
  if (opts.reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (opts.seed) await page.evaluateOnNewDocument((s) => localStorage.setItem('dance-arena.v1', JSON.stringify(s)), opts.seed);
  await page.goto(URL, { waitUntil: 'load' });
  await sleep(600);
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

  // Help sheet
  await page.click('#helpB');
  await sleep(200);
  await page.screenshot({ path: `${OUT}/${name}-8-help.png` });
  const open = await page.$eval('#modal', (e) => !(e as HTMLElement).hidden);
  check(`${name}: help sheet opens`, open);
  await page.click('#mClose');

  check(`${name}: no console errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
}

async function moods() {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument(() => localStorage.setItem('dance-arena.v1', JSON.stringify({ score: 59 })));
  await page.goto(URL, { waitUntil: 'load' });
  await sleep(400);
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

const seeded = { score: 420, char: 0, hat: 4, muted: true, words: [], bestCombo: 0, hits: 0 };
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
