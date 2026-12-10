/** Settings from the environment. See `.env.example` at the repo root. */
export interface Config {
  port: number;
  databaseUrl: string | null;
  staticDir: string | null;
  /** Trust X-Forwarded-For from the reverse proxy (Caddy). Only set behind a proxy. */
  trustProxy: boolean;
  runTokenSecret: string;
  altchaSecret: string;
  altchaKeySecret: string;
  dailySeedSecret: string;
  ipSalt: string;
  /** scrypt hash ("salt:hash", hex) of the admin password. Admin is off when empty. */
  adminPasswordHash: string;
  /** Proof-of-work difficulty: the most counter values a browser may need to try. */
  altchaMaxNumber: number;
  /** Google Analytics measurement id passed to the page (empty = analytics off). */
  gaId: string;
  dev: boolean;
}

const DEV_SECRET = 'dev-only-secret-change-me';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const dev = env.NODE_ENV !== 'production';
  const secret = (name: string): string => {
    const v = env[name];
    if (v && v.length >= 16) return v;
    if (dev) return `${DEV_SECRET}-${name}`;
    throw new Error(`${name} must be set to at least 16 characters in production`);
  };
  return {
    port: Number(env.PORT ?? 8787),
    databaseUrl: env.DATABASE_URL || null,
    staticDir: env.STATIC_DIR || null,
    trustProxy: env.TRUST_PROXY === '1',
    runTokenSecret: secret('RUN_TOKEN_SECRET'),
    altchaSecret: secret('ALTCHA_HMAC_SECRET'),
    altchaKeySecret: secret('ALTCHA_KEY_SECRET'),
    dailySeedSecret: secret('DAILY_SEED_SECRET'),
    ipSalt: secret('IP_HASH_SALT'),
    adminPasswordHash: env.ADMIN_PASSWORD_HASH ?? '',
    altchaMaxNumber: Number(env.ALTCHA_MAX_NUMBER ?? 30_000),
    gaId: /^G-[A-Z0-9]{4,20}$/.test(env.GA_MEASUREMENT_ID ?? '') ? (env.GA_MEASUREMENT_ID as string) : '',
    dev,
  };
}
