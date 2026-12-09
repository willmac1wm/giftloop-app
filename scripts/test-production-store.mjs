/**
 * Unit test for the ProductionStore adapter (no real database).
 *
 * Uses an in-memory fake pg client that dispatches on the adapter's SQL
 * shapes and stores rows as { id, data } like the giftloop_exchanges
 * table. Asserts FileStore-identical semantics for all four methods plus
 * the fail-closed not-configured behavior.
 *
 * Run: npm run test:store
 */
import assert from 'node:assert/strict';
import {
  ProductionStore,
  ProductionStoreNotConfiguredError,
} from '../api/_lib/stores/productionStore.js';

function makeFakeClient() {
  const table = new Map(); // id -> data object
  return {
    table,
    async query(text, params = []) {
      if (text.startsWith('INSERT INTO giftloop_exchanges')) {
        const [id, json] = params;
        if (table.has(id)) throw new Error('duplicate key');
        table.set(id, JSON.parse(json));
        return { rows: [{ data: table.get(id) }] };
      }
      if (text.startsWith('UPDATE giftloop_exchanges')) {
        const [id, json] = params;
        if (!table.has(id)) return { rows: [] };
        table.set(id, JSON.parse(json));
        return { rows: [{ data: table.get(id) }] };
      }
      if (text.includes("jsonb_array_elements(data -> 'members')")) {
        const [token] = params;
        for (const data of table.values()) {
          if ((data.members || []).some((m) => m.inviteToken === token)) {
            return { rows: [{ data }] };
          }
        }
        return { rows: [] };
      }
      if (text.startsWith('SELECT data FROM giftloop_exchanges WHERE id')) {
        const [id] = params;
        return table.has(id) ? { rows: [{ data: table.get(id) }] } : { rows: [] };
      }
      throw new Error(`fake client: unhandled SQL: ${text}`);
    },
  };
}

const sample = () => ({
  id: 'ex_1',
  organizerToken: 'org-token',
  title: 'Family Secret Santa',
  status: 'setup',
  members: [
    { id: 'm1', name: 'A', email: 'a@example.com', inviteToken: 'tok-a', wishlist: [] },
    { id: 'm2', name: 'B', email: 'b@example.com', inviteToken: 'tok-b', wishlist: [] },
  ],
  exclusions: [],
  matches: null,
});

// 1. Unconfigured store fails closed on every method.
{
  const store = new ProductionStore();
  await assert.rejects(() => store.createExchange(sample()), ProductionStoreNotConfiguredError);
  await assert.rejects(() => store.getExchange('ex_1'), ProductionStoreNotConfiguredError);
  await assert.rejects(() => store.updateExchange('ex_1', {}), ProductionStoreNotConfiguredError);
  await assert.rejects(() => store.findMemberByToken('tok-a'), ProductionStoreNotConfiguredError);
  console.log('ok - unconfigured store throws ProductionStoreNotConfiguredError');
}

// 2. CRUD + token lookup against the fake client.
{
  const store = new ProductionStore(makeFakeClient());
  const created = await store.createExchange(sample());
  assert.equal(created.id, 'ex_1');
  assert.equal(created.title, 'Family Secret Santa');

  const fetched = await store.getExchange('ex_1');
  assert.deepEqual(fetched, sample());
  assert.equal(await store.getExchange('missing'), null);

  const updated = await store.updateExchange('ex_1', { status: 'drawn' });
  assert.equal(updated.status, 'drawn');
  assert.equal(updated.title, 'Family Secret Santa'); // shallow merge keeps other fields
  assert.equal(await store.updateExchange('missing', { status: 'drawn' }), null);

  const hit = await store.findMemberByToken('tok-b');
  assert.equal(hit.exchange.id, 'ex_1');
  assert.equal(hit.member.id, 'm2');
  assert.equal(await store.findMemberByToken('nope'), null);

  // Returned objects are clones: mutating one must not corrupt the store.
  fetched.title = 'mutated';
  assert.equal((await store.getExchange('ex_1')).title, 'Family Secret Santa');

  console.log('ok - create/get/update/findMemberByToken match FileStore semantics');
}

console.log('production store ok');
