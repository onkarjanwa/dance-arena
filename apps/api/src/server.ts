import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import { createApp } from './app';
import { loadConfig, type Config } from './config';
import { MemoryStore } from './store-memory';
import { PgStore } from './store-pg';
import type { ScoreStore } from './store';

/** Google domains the page may use after consent (decision D-028). */
const GA_SCRIPT = 'https://www.googletagmanager.com';
const GA_CONNECT = 'https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com';

/** Builds the page CSP from the inline-script hashes the web build writes to csp.json. */
export function pageCsp(staticDir: string | null): string {
  let hashes: string[] = [];
  if (staticDir) {
    try {
      hashes = (JSON.parse(readFileSync(join(staticDir, 'csp.json'), 'utf8')) as { scripts: string[] }).scripts;
    } catch {
      hashes = [];
    }
  }
  return [
    "default-src 'self'",
    `script-src 'self' ${hashes.map((h) => `'${h}'`).join(' ')} ${GA_SCRIPT}`.replace(/\s+/g, ' '),
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${GA_CONNECT}`,
    `connect-src 'self' ${GA_CONNECT}`,
    "font-src 'self' data:",
    "manifest-src 'self'",
    "worker-src 'self'",
    "media-src 'self' data: blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function clientIp(config: Config) {
  return (c: Context): string => {
    if (config.trustProxy) {
      // The rightmost entry is the one our own proxy added; anything left of it is client-supplied.
      const xff = c.req.header('x-forwarded-for');
      if (xff) return xff.split(',').at(-1)!.trim();
    }
    try {
      return getConnInfo(c).remote.address ?? 'unknown';
    } catch {
      return 'unknown';
    }
  };
}

export async function start(config = loadConfig()) {
  const store: ScoreStore = config.databaseUrl
    ? new PgStore(config.databaseUrl, new URL('../migrations/', import.meta.url))
    : new MemoryStore();
  if (!config.databaseUrl) console.warn('DATABASE_URL is not set: using an in-memory store (scores are lost on restart).');

  for (let i = 1; ; i++) {
    try {
      await store.migrate();
      break;
    } catch (e) {
      if (i >= 20) throw e;
      console.log(`database not ready (${(e as Error).message}); retrying in 2 s`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  const root = new Hono();
  const csp = pageCsp(config.staticDir);
  root.use('*', async (c, next) => {
    await next();
    const h = c.res.headers;
    h.set('X-Content-Type-Options', 'nosniff');
    h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    h.set('Cross-Origin-Opener-Policy', 'same-origin');
    if (!h.has('Content-Security-Policy') && (h.get('Content-Type') ?? '').includes('text/html')) h.set('Content-Security-Policy', csp);
  });
  root.route('/', createApp({ store, config, ip: clientIp(config) }));

  if (config.staticDir && existsSync(config.staticDir)) {
    const dir = resolve(config.staticDir);
    root.use('*', async (c, next) => {
      await next();
      const p = c.req.path;
      if (p === '/' || p.endsWith('.html') || p === '/sw.js' || p.endsWith('.webmanifest')) c.header('Cache-Control', 'no-cache');
      else if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=86400');
    });
    root.use('*', serveStatic({ root: dir }));
    root.notFound((c) => {
      const page = join(dir, '404.html');
      return existsSync(page) ? c.html(readFileSync(page, 'utf8'), 404) : c.text('Not found', 404);
    });
  }

  const cleanup = setInterval(() => store.cleanup(Date.now()).catch((e) => console.error('cleanup failed', e)), 60 * 60_000);
  const server = serve({ fetch: root.fetch, port: config.port, hostname: '0.0.0.0' }, (info) => {
    console.log(`Dance Arena API listening on :${info.port}${config.staticDir ? ` (serving ${config.staticDir})` : ''}`);
  });
  const stop = async () => {
    clearInterval(cleanup);
    server.close();
    await store.close();
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  return server;
}
