/**
 * Draws the app icons, favicon and Open Graph image from the game's own SVG art,
 * using headless Chrome. Run after changing the art:  npm run images -w apps/web
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { CHARACTERS, standaloneSvg } from '../src/art/characters';

const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const OUT = resolve('public');
const svgOf = (i: number, uid: string) => standaloneSvg(CHARACTERS[i]!, uid);
const font = (p: string) => `data:font/woff2;base64,${readFileSync(resolve('../../node_modules/@fontsource', p)).toString('base64')}`;

const icon = (pad: number) => `<div style="width:512px;height:512px;display:grid;place-items:center;background:radial-gradient(circle at 50% 30%,#3a157e,#1a0b3d 70%);">
  <div style="width:${512 - pad * 2}px">${svgOf(0, 'i')}</div></div>`;

const fonts = `@font-face{font-family:Bungee;src:url('${font('bungee/files/bungee-latin-400-normal.woff2')}')}
@font-face{font-family:Fredoka;font-weight:700;src:url('${font('fredoka/files/fredoka-latin-700-normal.woff2')}')}`;

const og = `<div style="width:1200px;height:630px;position:relative;overflow:hidden;background:radial-gradient(120% 90% at 50% 0%,#3a157e,#1a0b3d 60%,#0c0424);font-family:Fredoka">
  <div style="position:absolute;inset:14px;border:6px solid #ff3fa4;border-radius:28px;box-shadow:0 0 40px #ff3fa4aa inset"></div>
  <div style="position:absolute;left:0;right:0;bottom:0;height:170px;background:repeating-linear-gradient(90deg,#ff3fa433 0 2px,transparent 2px 80px),repeating-linear-gradient(0deg,#ff3fa433 0 2px,transparent 2px 40px);border-top:3px solid #ff3fa4"></div>
  <div style="position:absolute;left:70px;top:70px;font:96px/1 Bungee;color:#ffe14d;text-shadow:5px 5px 0 #ff3fa4,9px 9px 0 #5b1fb3">DANCE<br><span style="color:#21e6ff">ARENA</span></div>
  <div style="position:absolute;left:74px;top:330px;font:700 38px/1.3 Fredoka;color:#fff;width:520px">Tap, type and throw.<br>Make them dance!</div>
  <div style="position:absolute;left:74px;top:470px;font:700 28px Fredoka;color:#b8a6e8">Daily Dance-Off · Leaderboards</div>
  <div style="position:absolute;right:300px;bottom:70px;width:300px">${svgOf(0, 'a')}</div>
  <div style="position:absolute;right:60px;bottom:80px;width:240px">${svgOf(5, 'b')}</div>
  <div style="position:absolute;right:520px;bottom:90px;width:170px;opacity:.95">${svgOf(1, 'c')}</div>
</div>`;

async function shot(html: string, w: number, h: number, file: string, scale = 1) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: scale });
  await page.setContent(`<!DOCTYPE html><html><head><style>${fonts}body{margin:0}</style></head><body>${html}</body></html>`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: w, height: h } as never });
  await page.close();
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--allow-file-access-from-files'] });
await shot(icon(56), 512, 512, `${OUT}/icons/icon-512.png`);
await shot(icon(56), 512, 512, `${OUT}/icons/icon-192.png`, 192 / 512);
await shot(icon(110), 512, 512, `${OUT}/icons/maskable-512.png`);
await shot(icon(40), 512, 512, `${OUT}/icons/apple-touch-icon.png`, 180 / 512);
await shot(og, 1200, 630, `${OUT}/og.png`);
await browser.close();
writeFileSync(`${OUT}/favicon.svg`, svgOf(0, 'f'));
console.log('images written to public/');
