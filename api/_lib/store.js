/**
 * Store factory for GiftLoop server mode.
 *
 * GIFTLOOP_STORE selects the adapter:
 *   'file'       (default) local JSON file store — dev/test, zero setup
 *   'production' William's real database — see stores/productionStore.js
 */
import { FileStore } from './stores/fileStore.js';
import { ProductionStore } from './stores/productionStore.js';
import { createLazyPgClient } from './stores/pgClient.js';

let cached = null;

export function createStore() {
  if (cached) return cached;
  const kind = (process.env.GIFTLOOP_STORE || 'file').toLowerCase();
  // 'production' wires the lazy pg client (connection string from the
  // DATABASE_URL / GIFTLOOP_DATABASE_URL env vars only). With no env
  // configured the client throws ProductionStoreNotConfiguredError on
  // first use — fail-closed, never a silent fall back to the file store.
  cached = kind === 'production' ? new ProductionStore(createLazyPgClient()) : new FileStore();
  return cached;
}

/** Test helper: build an isolated store pointed at a specific file. */
export function createFileStore(filePath) {
  return new FileStore(filePath);
}
