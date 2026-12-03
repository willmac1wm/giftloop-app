/**
 * HTTP handlers for GiftLoop server mode, written against a tiny normalized
 * context so the exact same code runs behind Vercel functions (api/*.js)
 * and the local dev server (scripts/dev-server.mjs).
 *
 * ctx = { params, body, headers, baseUrl }
 * Every handler resolves to { status, body } and throws HttpError for
 * expected failures.
 */
import { createStore } from './store.js';
import { createMailer } from './mailer.js';
import {
  HttpError,
  addMembers,
  askAnonymousQuestion,
  createExchange,
  getExchangeForOrganizer,
  getGroupView,
  getMemberView,
  resendInvite,
  runDraw,
  saveMemberWishlist,
  sendReminders,
  setExclusions,
  setItemReservation,
} from './service.js';

function organizerToken(ctx) {
  return ctx.headers['x-organizer-token'] || ctx.body?.organizerToken || '';
}

function baseUrl(ctx) {
  return process.env.APP_BASE_URL || ctx.baseUrl || '';
}

export const handlers = {
  async createExchange(ctx) {
    return createExchange(createStore(), ctx.body || {});
  },

  async getExchange(ctx) {
    return getExchangeForOrganizer(createStore(), ctx.params.id, organizerToken(ctx));
  },

  async addMembers(ctx) {
    return addMembers(createStore(), ctx.params.id, organizerToken(ctx), ctx.body || {});
  },

  async setExclusions(ctx) {
    return setExclusions(createStore(), ctx.params.id, organizerToken(ctx), ctx.body || {});
  },

  async runDraw(ctx) {
    return runDraw(createStore(), createMailer(), ctx.params.id, organizerToken(ctx), baseUrl(ctx));
  },

  async resendInvite(ctx) {
    return resendInvite(
      createStore(), createMailer(), ctx.params.id, ctx.params.memberId, organizerToken(ctx), baseUrl(ctx),
    );
  },

  async sendReminders(ctx) {
    return sendReminders(createStore(), createMailer(), ctx.params.id, organizerToken(ctx), baseUrl(ctx));
  },

  async getMember(ctx) {
    return getMemberView(createStore(), ctx.params.token);
  },

  async getGroup(ctx) {
    return getGroupView(createStore(), ctx.params.token);
  },

  async saveWishlist(ctx) {
    return saveMemberWishlist(createStore(), ctx.params.token, ctx.body || {});
  },

  async setReservation(ctx) {
    return setItemReservation(
      createStore(), ctx.params.token, ctx.params.ownerId, ctx.params.itemId, ctx.body || {},
    );
  },

  async askQuestion(ctx) {
    return askAnonymousQuestion(createStore(), ctx.params.token, ctx.body || {});
  },
};

/** Run a handler and normalize the outcome to { status, body }. */
export async function invoke(handler, ctx) {
  try {
    return await handler(ctx);
  } catch (err) {
    if (err instanceof HttpError) {
      return { status: err.status, body: { error: err.message } };
    }
    console.error('GiftLoop API error:', err);
    return {
      status: err.status || 500,
      body: { error: err.message || 'Internal server error' },
    };
  }
}

/**
 * Adapt a ctx handler to a Vercel Node function signature.
 * Vercel supplies dynamic route params on req.query.
 */
export function vercel(handler) {
  return async (req, res) => {
    let body = {};
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      body = await readBody(req);
    }
    const host = req.headers['x-forwarded-host'] || req.headers.host || '';
    const proto = req.headers['x-forwarded-proto'] || 'https';
    const ctx = {
      params: req.query || {},
      body,
      headers: req.headers || {},
      baseUrl: host ? `${proto}://${host}` : '',
    };
    const result = await invoke(handler, ctx);
    res.status(result.status).json(result.body);
  };
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body) {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return {};
  }
}
