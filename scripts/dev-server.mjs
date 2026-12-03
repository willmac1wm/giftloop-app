/**
 * Local dev server for GiftLoop server mode.
 *
 * Mounts the exact same handlers used by the Vercel functions in api/ on a
 * plain node:http server, so the hosted (DrawNames-style) flow can run
 * end-to-end locally with the file store + capture mailer. No accounts, no
 * keys, no real email.
 *
 *   npm run dev:api
 *
 * Environment:
 *   PORT                 listen port (default 4174)
 *   GIFTLOOP_DATA_FILE   exchange database file (default .giftloop-data/db.json)
 *   GIFTLOOP_OUTBOX_FILE captured mail file   (default .giftloop-data/outbox.jsonl)
 *   GIFTLOOP_MAILER      'capture' (default) | 'resend'
 *   GIFTLOOP_STORE       'file' (default) | 'production'
 *   APP_BASE_URL         base URL used inside invite links (default: request host)
 */
import http from 'node:http';
import { handlers, invoke } from '../api/_lib/handlers.js';

const routes = [
  { method: 'POST', pattern: /^\/api\/exchanges$/, handler: handlers.createExchange, params: () => ({}) },
  { method: 'GET', pattern: /^\/api\/exchanges\/([^/]+)$/, handler: handlers.getExchange, params: (m) => ({ id: decodeURIComponent(m[1]) }) },
  { method: 'POST', pattern: /^\/api\/exchanges\/([^/]+)\/members$/, handler: handlers.addMembers, params: (m) => ({ id: decodeURIComponent(m[1]) }) },
  { method: 'POST', pattern: /^\/api\/exchanges\/([^/]+)\/members\/([^/]+)\/resend$/, handler: handlers.resendInvite, params: (m) => ({ id: decodeURIComponent(m[1]), memberId: decodeURIComponent(m[2]) }) },
  { method: 'PUT', pattern: /^\/api\/exchanges\/([^/]+)\/exclusions$/, handler: handlers.setExclusions, params: (m) => ({ id: decodeURIComponent(m[1]) }) },
  { method: 'POST', pattern: /^\/api\/exchanges\/([^/]+)\/draw$/, handler: handlers.runDraw, params: (m) => ({ id: decodeURIComponent(m[1]) }) },
  { method: 'POST', pattern: /^\/api\/exchanges\/([^/]+)\/reminders$/, handler: handlers.sendReminders, params: (m) => ({ id: decodeURIComponent(m[1]) }) },
  { method: 'GET', pattern: /^\/api\/member\/([^/]+)$/, handler: handlers.getMember, params: (m) => ({ token: decodeURIComponent(m[1]) }) },
  { method: 'PUT', pattern: /^\/api\/member\/([^/]+)\/wishlist$/, handler: handlers.saveWishlist, params: (m) => ({ token: decodeURIComponent(m[1]) }) },
  { method: 'PUT', pattern: /^\/api\/member\/([^/]+)\/lists\/([^/]+)\/items\/([^/]+)\/reserve$/, handler: handlers.setReservation, params: (m) => ({ token: decodeURIComponent(m[1]), ownerId: decodeURIComponent(m[2]), itemId: decodeURIComponent(m[3]) }) },
  { method: 'POST', pattern: /^\/api\/member\/([^/]+)\/questions$/, handler: handlers.askQuestion, params: (m) => ({ token: decodeURIComponent(m[1]) }) },
  { method: 'GET', pattern: /^\/api\/group\/([^/]+)$/, handler: handlers.getGroup, params: (m) => ({ token: decodeURIComponent(m[1]) }) },
];

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return {};
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  if (url.pathname === '/api/health') {
    return send(200, { ok: true, service: 'giftloop-api' });
  }

  for (const route of routes) {
    const match = url.pathname.match(route.pattern);
    if (match && req.method === route.method) {
      const body = req.method === 'GET' ? {} : await readJson(req);
      const host = req.headers.host || 'localhost';
      const result = await invoke(route.handler, {
        params: route.params(match),
        body,
        headers: req.headers,
        baseUrl: `http://${host}`,
      });
      return send(result.status, result.body);
    }
  }

  return send(404, { error: 'Not found' });
});

const port = Number(process.env.PORT || 4174);
server.listen(port, () => {
  console.log(`GiftLoop API dev server listening on http://localhost:${port}`);
});
