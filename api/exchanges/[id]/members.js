/**
 * POST /api/exchanges/:id/members — add members to a hosted exchange.
 * Header: x-organizer-token (or body.organizerToken)
 * Body: { members: [{ name, email }] }
 */
import { handlers, vercel } from '../../_lib/handlers.js';

export default vercel(handlers.addMembers);
