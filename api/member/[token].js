/**
 * GET /api/member/:token — the member page data behind an invite link:
 * exchange details, the member's assignment (after the draw), their
 * recipient's wish list, and the member's own wish list.
 */
import { handlers, vercel } from '../_lib/handlers.js';

export default vercel(handlers.getMember);
