/**
 * POST /api/exchanges — create a hosted (DrawNames-style) exchange.
 * Body: { title, exchangeDate, budget, rules, inviteMessage,
 *         organizerName, organizerEmail }
 * Returns 201 { id, organizerToken, title, status }.
 * Keep the organizerToken private — it controls the exchange.
 */
import { handlers, vercel } from './_lib/handlers.js';

export default vercel(handlers.createExchange);
