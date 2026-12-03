/**
 * POST /api/exchanges/:id/draw — run the draw server-side and email every
 * member their private invite link through the configured mail transport.
 * Header: x-organizer-token (or body.organizerToken)
 */
import { handlers, vercel } from '../../_lib/handlers.js';

export default vercel(handlers.runDraw);
