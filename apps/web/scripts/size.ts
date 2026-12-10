/** Fails the build when the game page grows past the 350 KB budget (spec-v2 section 5) or loses its inlined fonts. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET = 350 * 1024;
const file = 'dist/index.html';
const html = readFileSync(file);
const bytes = statSync(file).size;
const gz = gzipSync(html).length;
console.log(`${file}: ${(bytes / 1024).toFixed(1)} KB (${(gz / 1024).toFixed(1)} KB gzipped), budget ${BUDGET / 1024} KB`);
let ok = true;
if (bytes > BUDGET) {
  console.error('Over budget');
  ok = false;
}
const fonts = (html.toString().match(/data:font\/woff2/g) ?? []).length;
if (fonts !== 4) {
  console.error(`Expected 4 inlined fonts, found ${fonts}`);
  ok = false;
}
for (const f of ['dist/csp.json', 'dist/sw.js', 'dist/manifest.webmanifest', 'dist/og.png', 'dist/privacy.html']) {
  if (!existsSync(f)) {
    console.error(`Missing ${f}`);
    ok = false;
  }
}
if (!ok) process.exit(1);
