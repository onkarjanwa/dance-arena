import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';
import { clientIp, pageCsp } from '../src/server';

const ipOf = async (trustProxy: boolean, headers: Record<string, string>) => {
  const app = new Hono().get('/', (c) => c.text(clientIp({ ...loadConfig({ NODE_ENV: 'test' }), trustProxy })(c)));
  return (await app.request('/', { headers })).text();
};

describe('clientIp', () => {
  it('ignores X-Forwarded-For unless the proxy is trusted', async () => {
    expect(await ipOf(false, { 'x-forwarded-for': '203.0.113.9' })).toBe('unknown');
  });
  it('takes the entry our proxy appended, not one the client made up', async () => {
    expect(await ipOf(true, { 'x-forwarded-for': '203.0.113.9' })).toBe('203.0.113.9');
    expect(await ipOf(true, { 'x-forwarded-for': '1.2.3.4, 5.6.7.8,  203.0.113.9 ' })).toBe('203.0.113.9');
  });
});

describe('pageCsp', () => {
  it('allows only same-origin scripts, the build hashes and Google Tag Manager', () => {
    const dir = mkdtempSync(join(tmpdir(), 'csp-'));
    writeFileSync(join(dir, 'csp.json'), JSON.stringify({ scripts: ['sha256-abc', 'sha256-def'] }));
    const csp = pageCsp(dir);
    expect(csp).toContain("script-src 'self' 'sha256-abc' 'sha256-def' https://www.googletagmanager.com;");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  });
  it('still works without a build (no hashes)', () => {
    expect(pageCsp(null)).toContain("script-src 'self' https://www.googletagmanager.com;");
  });
});
