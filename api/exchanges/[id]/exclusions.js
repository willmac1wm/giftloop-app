/**
 * PUT /api/exchanges/:id/exclusions — replace the exclusion list.
 * Header: x-organizer-token (or body.organizerToken)
 * Body: { exclusions: [{ giverId, receiverId }] } using member ids.
 */
import { handlers, vercel } from '../../_lib/handlers.js';

export default vercel(handlers.setExclusions);
