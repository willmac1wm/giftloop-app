/**
 * ProductionStore — Postgres/Supabase adapter for GiftLoop server mode.
 *
 * ===========================================================================
 *  STATUS (Dec 9, 2026): the adapter logic is IMPLEMENTED and unit-tested
 *  against a fake client (scripts/test-production-store.mjs). It is NOT
 *  wired to a real database yet — that still needs William's steps:
 *
 *    1. Pick the database (Supabase suggested) and supply the connection
 *       details via Secure Vault — never in this repo, never in chat.
 *    2. Create the table (one-time DDL):
 *
 *         CREATE TABLE IF NOT EXISTS giftloop_exchanges (
 *           id         text PRIMARY KEY,
 *           data       jsonb NOT NULL,
 *           updated_at timestamptz NOT NULL DEFAULT now()
 *         );
 *
 *    3. Wire a client: construct ProductionStore with any object exposing
 *       `query(text, params) -> Promise<{ rows }>` (the `pg` Pool/Client
 *       interface; a Supabase Postgres connection provides this) in
 *       api/_lib/store.js, and set GIFTLOOP_STORE=production.
 *
 *  Until a client is wired in, every method throws
 *  ProductionStoreNotConfiguredError — the same fail-closed behavior this
 *  file had as a stub, so selecting 'production' early can never silently
 *  fall back to the file store or lose data.
 * ===========================================================================
 *
 *  The store interface used everywhere else in api/_lib is:
 *
 *    createExchange(exchange)          -> the stored exchange
 *    getExchange(id)                   -> exchange | null
 *    updateExchange(id, patch)         -> updated exchange | null
 *    findMemberByToken(token)          -> { exchange, member } | null
 *
 *  Mapping: one `giftloop_exchanges` table keyed by `id`, the whole
 *  exchange stored as a JSONB document (the simplest mapping, per the
 *  original boundary note). findMemberByToken searches the members array
 *  inside the JSONB document.
 */

export class ProductionStoreNotConfiguredError extends Error {
  constructor() {
    super(
      'Production store is not configured yet. ' +
        'Wire a Postgres client into api/_lib/stores/productionStore.js against the chosen database, ' +
        'or set GIFTLOOP_STORE=file for local development.',
    );
    this.name = 'ProductionStoreNotConfiguredError';
    this.status = 501;
  }
}

const clone = (value) => (value == null ? value : JSON.parse(JSON.stringify(value)));

export class ProductionStore {
  /**
   * @param {{ query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }} [client]
   *   A pg-compatible client/pool. Omit it and the store stays unconfigured
   *   (every method throws ProductionStoreNotConfiguredError).
   */
  constructor(client) {
    this.client = client || null;
  }

  requireClient() {
    if (!this.client || typeof this.client.query !== 'function') {
      throw new ProductionStoreNotConfiguredError();
    }
    return this.client;
  }

  async createExchange(exchange) {
    const client = this.requireClient();
    const { rows } = await client.query(
      'INSERT INTO giftloop_exchanges (id, data) VALUES ($1, $2::jsonb) RETURNING data',
      [exchange.id, JSON.stringify(exchange)],
    );
    return clone(rows[0]?.data ?? exchange);
  }

  async getExchange(id) {
    const client = this.requireClient();
    const { rows } = await client.query(
      'SELECT data FROM giftloop_exchanges WHERE id = $1',
      [id],
    );
    return rows.length ? clone(rows[0].data) : null;
  }

  async updateExchange(id, patch) {
    const client = this.requireClient();
    // Same shallow-merge semantics as FileStore.updateExchange.
    const current = await this.getExchange(id);
    if (!current) return null;
    const updated = { ...current, ...patch };
    const { rows } = await client.query(
      'UPDATE giftloop_exchanges SET data = $2::jsonb, updated_at = now() WHERE id = $1 RETURNING data',
      [id, JSON.stringify(updated)],
    );
    return rows.length ? clone(rows[0].data) : null;
  }

  async findMemberByToken(token) {
    const client = this.requireClient();
    const { rows } = await client.query(
      `SELECT data FROM giftloop_exchanges
        WHERE EXISTS (
          SELECT 1 FROM jsonb_array_elements(data -> 'members') AS m
          WHERE m ->> 'inviteToken' = $1
        )`,
      [token],
    );
    if (!rows.length) return null;
    const exchange = clone(rows[0].data);
    const member = (exchange.members || []).find((item) => item.inviteToken === token);
    return member ? { exchange, member } : null;
  }
}
