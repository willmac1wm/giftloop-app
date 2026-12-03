/**
 * GET /api/group/:token — the group page behind a member's invite link:
 * exchange details (including the organizer's message), the member list,
 * and everyone's wish lists. Reservation state is included for other
 * members' lists and stripped from the requester's own list.
 */
import { handlers, vercel } from '../_lib/handlers.js';

export default vercel(handlers.getGroup);
