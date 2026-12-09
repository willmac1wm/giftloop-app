/**
 * Wiring test for the lazy pg client (no real database).
 *
 * Asserts the fail-closed contract only:
 *  - no DATABASE_URL / GIFTLOOP_DATABASE_URL in env -> query rejects
 *    with ProductionStoreNotConfiguredError
 *  - databaseUrlFromEnv prefers DATABASE_URL, falls back correctly
 *  - a ProductionStore built on the lazy client (what store.js does
 *    for GIFTLOOP_STORE=production) rejects every method the same way
 *
 * Run: npm run test:wiring
 */
import assert from 'node:assert/strict';
import {
  createLazyPgClient,
  databaseUrlFromEnv,
  resetLazyPgClient,
} from '../api/_lib/stores/pgClient.js';
import {
  ProductionStore,
  ProductionStoreNotConfiguredError,
} from '../api/_lib/stores/productionStore.js';

// Env precedence (pure function, explicit env objects).
assert.equal(databaseUrlFromEnv({}), null);
assert.equal(databaseUrlFromEnv({ GIFTLOOP_DATABASE_URL: 'postgres://b' }), 'postgres://b');
assert.equal(
  databaseUrlFromEnv({ DATABASE_URL: 'postgres://a', GIFTLOOP_DATABASE_URL: 'postgres://b' }),
  'postgres://a',
);
console.log('ok - databaseUrlFromEnv precedence');

// No connection string configured in this test process -> fail closed.
delete process.env.DATABASE_URL;
delete process.env.GIFTLOOP_DATABASE_URL;
resetLazyPgClient();
const client = createLazyPgClient();
await assert.rejects(() => client.query('SELECT 1'), ProductionStoreNotConfiguredError);
console.log('ok - lazy client without DATABASE_URL throws ProductionStoreNotConfiguredError');

const store = new ProductionStore(createLazyPgClient());
resetLazyPgClient();
await assert.rejects(() => store.getExchange('ex_1'), ProductionStoreNotConfiguredError);
console.log('ok - production store on lazy client fails closed');

console.log('pg wiring ok');
