/**
 * Admin tasks from the command line (spec FR34), for when the page is not reachable.
 *   npm run admin -w apps/api -- hash-password 'a long password'
 *   npm run admin -w apps/api -- ban <playerId> | unban <playerId> | hide <scoreId> | show <scoreId> | approve <scoreId> | held | reported
 */
import { hashPassword } from './crypto';
import { PgStore } from './store-pg';

const [cmd, arg] = process.argv.slice(2);

async function main() {
  if (cmd === 'hash-password') {
    if (!arg || arg.length < 12) throw new Error('Use a password of at least 12 characters.');
    console.log(hashPassword(arg));
    return;
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const store = new PgStore(url, new URL('../migrations/', import.meta.url));
  try {
    switch (cmd) {
      case 'ban': await store.setBanned(String(arg), true); break;
      case 'unban': await store.setBanned(String(arg), false); break;
      case 'hide': await store.setHidden(Number(arg), true); break;
      case 'show': await store.setHidden(Number(arg), false); break;
      case 'approve': await store.approveHeld(Number(arg)); break;
      case 'held': console.table(await store.listHeld(50)); break;
      case 'reported': console.table(await store.listReported(50)); break;
      default: throw new Error(`Unknown command: ${cmd ?? '(none)'}`);
    }
    console.log('done');
  } finally {
    await store.close();
  }
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
