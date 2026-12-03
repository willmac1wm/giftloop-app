/**
 * GET /api/exchanges/:id — organizer's view of one exchange: details,
 * member list with joined / viewed-assignment status, exclusions.
 * Header: x-organizer-token (or ?organizerToken= is NOT supported — header
 * or JSON body only, so the token never lands in URLs/logs).
 */
import { handlers, vercel } from '../_lib/handlers.js';

export default vercel(handlers.getExchange);
