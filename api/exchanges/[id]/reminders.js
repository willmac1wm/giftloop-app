/**
 * POST /api/exchanges/:id/reminders — organizer tool: email a reminder to
 * every participant who hasn't joined yet (or, after the draw, hasn't
 * viewed their assignment yet).
 * Header: x-organizer-token (or body.organizerToken)
 */
import { handlers, vercel } from '../../_lib/handlers.js';

export default vercel(handlers.sendReminders);
