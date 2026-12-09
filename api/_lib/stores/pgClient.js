/**
 * Lazy Postgres client for GiftLoop server mode.
 *
 * Reads the connection string ONLY from the environment
 * (DATABASE_URL, falling back to GIFTLOOP_DATABASE_URL) — never from
 * code, config files, or this repo. The `pg` Pool is created on the
 * first query, not at import time, so importing this module (and the
 * default file store) never requires a database.
 *
 * Fail-closed: if no connection string is set, or the `pg` package
 * cannot be loaded, every query throws
 * ProductionStoreNotConfiguredError — the same error the
 * ProductionStore adapter raises when it has no client, so a
 * misconfigured production deploy fails loudly instead of silently
 * falling back to the file store.
 */
import { ProductionStoreNotConfiguredError } from './productionStore.js';

let poolPromise = null;

export function databaseUrlFromEnv(env = process.env) {
  return env.DATABASE_URL || env.GIFTLOOP_DATABASE_URL || null;
}

async function loadPool() {
  const connectionString = databaseUrlFromEnv();
  if (!connectionString) throw new ProductionStoreNotConfiguredError();
  let pg;
  try {
    pg = await import('pg');
  } catch {
    throw new ProductionStoreNotConfiguredError();
  }
  const Pool = pg.Pool || pg.default?.Pool;
  if (!Pool) throw new ProductionStoreNotConfiguredError();
  return new Pool({ connectionString });
}

/** pg-compatible client: query(text, params) -> Promise<{ rows }>. */
export function createLazyPgClient() {
  return {
    async query(text, params) {
      if (!poolPromise) poolPromise = loadPool();
      const pool = await poolPromise;
      return pool.query(text, params);
    },
  };
}

/** Test helper: drop the cached pool promise. */
export function resetLazyPgClient() {
  poolPromise = null;
}
