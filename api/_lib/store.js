/**
 * Store factory for GiftLoop server mode.
 *
 * GIFTLOOP_STORE selects the adapter:
 *   'file'       (default) local JSON file store — dev/test, zero setup
 *   'production' William's real database — see stores/productionStore.js
 */
import { FileStore } from './stores/fileStore.js';
import { ProductionStore } from './stores/productionStore.js';

let cached = null;

export function createStore() {
  if (cached) return cached;
  const kind = (process.env.GIFTLOOP_STORE || 'file').toLowerCase();
  cached = kind === 'production' ? new ProductionStore() : new FileStore();
  return cached;
}

/** Test helper: build an isolated store pointed at a specific file. */
export function createFileStore(filePath) {
  return new FileStore(filePath);
}
