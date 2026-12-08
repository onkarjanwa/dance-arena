/** Fails the build when the single-file page grows past the spec's 300 KB budget. */
import { statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const BUDGET = 300 * 1024;
const file = 'dist/index.html';
const bytes = statSync(file).size;
const gz = gzipSync(readFileSync(file)).length;
console.log(`${file}: ${(bytes / 1024).toFixed(1)} KB (${(gz / 1024).toFixed(1)} KB gzipped), budget ${BUDGET / 1024} KB`);
if (bytes > BUDGET) {
  console.error('Over budget');
  process.exit(1);
}
