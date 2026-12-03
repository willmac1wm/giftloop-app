/**
 * POST /api/exchanges/:id/members/:memberId/resend — organizer tool:
 * email one participant their invite link again.
 * Header: x-organizer-token (or body.organizerToken)
 */
import { handlers, vercel } from '../../../../_lib/handlers.js';

export default vercel(handlers.resendInvite);
