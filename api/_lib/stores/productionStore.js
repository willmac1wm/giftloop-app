/**
 * ProductionStore — PRODUCTION ADAPTER BOUNDARY (not yet configured).
 *
 * ============================================================================
 *  WILLIAM: this is the one file to finish when you pick the production
 *  database for GiftLoop server mode. Nothing else in the API changes.
 *
 *  The store interface used everywhere else in api/_lib is:
 *
 *    createExchange(exchange)          -> the stored exchange
 *    getExchange(id)                   -> exchange | null
 *    updateExchange(id, patch)         -> updated exchange | null
 *    findMemberByToken(token)          -> { exchange, member } | null
 *
 *  An "exchange" is a plain JSON object:
 *    { id, organizerToken, title, exchangeDate, budget, message, rules,
 *      organizerName, organizerEmail, status: 'setup' | 'drawn', createdAt,
 *      members: [{ id, name, email, inviteToken, joinedAt, assignmentViewedAt,
 *                  wishlist: [{ id, title, url, price, brand, note, image,
 *                               reserved, reservedBy }],
 *                  likes, dislikes }],
 *      exclusions: [{ giverId, receiverId }],
 *      matches: null | [{ giverId, receiverId }],
 *      invitesSentAt: null | ISO string,
 *      questions: [{ id, toMemberId, fromMemberId, text, createdAt }] }
 *
 *  Suggested mapping for a Postgres/Supabase-style database:
 *    - one `exchanges` table keyed by `id`, with the whole exchange stored
 *      as a JSONB column (simplest), or normalized members/matches tables.
 *    - findMemberByToken becomes a lookup on members.invite_token.
 *
 *  To go live:
 *    1. Implement the four methods below against your database.
 *    2. Put the connection string / keys in the host's environment
 *       (never in this repo, never in chat — use the Secure Vault flow).
 *    3. Set GIFTLOOP_STORE=production in the host environment.
 * ============================================================================
 */

export class ProductionStoreNotConfiguredError extends Error {
  constructor() {
    super(
      'Production store is not configured yet. ' +
        'Implement api/_lib/stores/productionStore.js against the chosen database, ' +
        'or set GIFTLOOP_STORE=file for local development.',
    );
    this.name = 'ProductionStoreNotConfiguredError';
    this.status = 501;
  }
}

export class ProductionStore {
  async createExchange() {
    throw new ProductionStoreNotConfiguredError();
  }

  async getExchange() {
    throw new ProductionStoreNotConfiguredError();
  }

  async updateExchange() {
    throw new ProductionStoreNotConfiguredError();
  }

  async findMemberByToken() {
    throw new ProductionStoreNotConfiguredError();
  }
}
