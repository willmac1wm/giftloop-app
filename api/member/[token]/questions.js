/**
 * POST /api/member/:token/questions — ask your person an anonymous
 * question. Body: { text }. The recipient sees the question on their
 * member page with no name attached; there is no reply channel (owners
 * answer by editing their list, like DrawNames).
 */
import { handlers, vercel } from '../../_lib/handlers.js';

export default vercel(handlers.askQuestion);
