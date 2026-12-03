/**
 * PUT /api/member/:token/wishlist — a member saves their own wish list.
 * Body: { wishlist: string[], likes, dislikes }
 * Their Secret Santa sees it on their own member page after saving.
 */
import { handlers, vercel } from '../../_lib/handlers.js';

export default vercel(handlers.saveWishlist);
