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
assert.ok(!readme.includes('Zero external email collection'), 'README header must not claim zero email collection (hosted mode emails invites)');
assert.ok(!readme.includes('Encrypted, URL-safe tokens'), 'README must not call base64-encoded reveal tokens encrypted');
assert.ok(readme.includes('NOT encryption'), 'README must state reveal-token encoding is not encryption');
const appJsx = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(!appJsx.includes('Zero email tracking'), 'App footer must not claim zero email tracking');
assert.ok(!appJsx.includes('encrypted in browser'), 'App footer must not claim tokens are encrypted in browser');
const revealJsx = readFileSync(new URL('../src/components/SecretRevealView.jsx', import.meta.url), 'utf8');
assert.ok(!revealJsx.includes('Encrypted client-side secret'), 'Reveal view must not call base64-encoded reveal tokens encrypted');
assert.ok(revealJsx.includes('Encoded in your link'), 'Reveal view must describe the reveal token as encoded in the link');
console.log('ok - env example documents production DB vars, README matches implemented store + hosted-mode privacy');
