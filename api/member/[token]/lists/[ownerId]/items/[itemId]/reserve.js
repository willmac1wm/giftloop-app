/**
 * PUT /api/member/:token/lists/:ownerId/items/:itemId/reserve —
 * reserve ("I'm giving this as a gift") or unreserve an item on another
 * member's wish list. Body: { reserved: true | false }.
 * The list owner can never call this on their own list, and the owner's
 * views never show the reservation state.
 */
import { handlers, vercel } from '../../../../../../_lib/handlers.js';

export default vercel(handlers.setReservation);
