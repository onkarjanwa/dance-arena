import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Writes dist/csp.json with the sha256 of every inline script in index.html, so the
 * server can send a Content-Security-Policy without 'unsafe-inline' for scripts.
 */
function cspHashes(): Plugin {
  let outDir = 'dist';
  return {
    name: 'csp-hashes',
    apply: 'build',
    enforce: 'post',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const html = readFileSync(resolve(outDir, 'index.html'), 'utf8');
      const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)]
        .map((m) => `sha256-${createHash('sha256').update(m[1] ?? '').digest('base64')}`);
      writeFileSync(resolve(outDir, 'csp.json'), JSON.stringify({ scripts }, null, 2));
    },
  };
}

// The game page stays one self-contained index.html (fonts, CSS and JS inlined), so it
// still opens from disk. Icons, the manifest, the service worker and legal pages sit beside it.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile(), cspHashes()],
  server: {
    host: true,
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:8787', '/admin': process.env.API_URL ?? 'http://localhost:8787' },
  },
  build: {
    target: 'es2020',
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    reportCompressedSize: true,
  },
});
