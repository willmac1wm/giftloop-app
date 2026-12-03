/**
 * FileStore — local development store for GiftLoop server mode.
 *
 * Persists every exchange to a single JSON file on disk so the whole
 * DrawNames-style flow (create -> draw -> invite -> member page) can run
 * end-to-end on a laptop or in CI with zero accounts and zero setup.
 *
 * Selected with GIFTLOOP_STORE=file (the default). The data file path comes
 * from GIFTLOOP_DATA_FILE, defaulting to .giftloop-data/db.json.
 *
 * This store is for local development and testing only. Production uses the
 * adapter in ./productionStore.js once William plugs in his database.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

export class FileStore {
  constructor(filePath) {
    this.filePath = filePath || process.env.GIFTLOOP_DATA_FILE || '.giftloop-data/db.json';
    this.db = null; // { exchanges: [] } once loaded
    this.writeQueue = Promise.resolve();
  }

  async load() {
    if (this.db) return this.db;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      this.db = JSON.parse(raw);
      if (!Array.isArray(this.db.exchanges)) this.db = { exchanges: [] };
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      this.db = { exchanges: [] };
    }
    return this.db;
  }

  async persist() {
    const snapshot = JSON.stringify(this.db, null, 2);
    // Serialize writes so concurrent requests cannot interleave file writes.
    this.writeQueue = this.writeQueue.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      await fs.writeFile(tmp, snapshot, 'utf8');
      await fs.rename(tmp, this.filePath);
    });
    return this.writeQueue;
  }

  async createExchange(exchange) {
    const db = await this.load();
    db.exchanges.push(exchange);
    await this.persist();
    return exchange;
  }

  async getExchange(id) {
    const db = await this.load();
    return db.exchanges.find((item) => item.id === id) || null;
  }

  async updateExchange(id, patch) {
    const db = await this.load();
    const index = db.exchanges.findIndex((item) => item.id === id);
    if (index === -1) return null;
    db.exchanges[index] = { ...db.exchanges[index], ...patch };
    await this.persist();
    return db.exchanges[index];
  }

  async findMemberByToken(token) {
    const db = await this.load();
    for (const exchange of db.exchanges) {
      const member = (exchange.members || []).find((item) => item.inviteToken === token);
      if (member) return { exchange, member };
    }
    return null;
  }
}
