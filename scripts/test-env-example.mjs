// Guard: .env.example must document every env var the production paths
// actually read, so following it cannot silently omit DATABASE_URL.
// Also guards README against regressing to the stale "implement the stub" line.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const envExample = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
for (const name of ['GIFTLOOP_MAILER', 'RESEND_API_KEY', 'GIFTLOOP_FROM_EMAIL', 'GIFTLOOP_STORE', 'DATABASE_URL', 'GIFTLOOP_DATABASE_URL']) {
  assert.ok(envExample.includes(name), `.env.example must mention ${name}`);
}
assert.ok(!/^DATABASE_URL=\S/m.test(envExample), 'DATABASE_URL must stay a commented placeholder, never a real value');
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
assert.ok(!readme.includes('implement `api/_lib/stores/productionStore.js`'), 'README must not claim productionStore is unimplemented');
assert.ok(readme.includes('DATABASE_URL'), 'README must mention DATABASE_URL');
// Privacy section must not describe hosted mode as browser-only storage:
// server mode stores exchanges server-side and accesses them by token.
assert.ok(!readme.includes('Zero Database Tracking'), 'README privacy must not claim zero-database storage');
assert.ok(!readme.includes('All pairings and event data are persisted safely in the browser'), 'README privacy must not claim all data stays in the browser');
assert.ok(readme.includes('Server (hosted) mode'), 'README privacy must describe server (hosted) mode');
assert.ok(readme.includes('per-member invite'), 'README privacy must describe per-member invite tokens');
console.log('ok - env example documents production DB vars, README matches implemented store + hosted-mode privacy');
