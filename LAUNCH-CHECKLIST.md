# GiftLoop Launch Checklist — server mode (`feature/drawnames-server-mode`)

Status as of Dec 4, 2026: the DrawNames-parity base is built and tested on
this branch. Verified Dec 4: smoke test pass, end-to-end server test pass
(draw honors mutual exclusions, invites captured, **zero real emails sent**),
production build pass, lint 0 errors. The live link-based version on `main`
is untouched. Nothing below has been done yet.

## What remains, in order

1. **Real email — William's step.** Create a free Resend account and supply
   the API key via Secure Vault. Then set:
   - `GIFTLOOP_MAILER=resend`
   - `RESEND_API_KEY` (from the vault)
   - `GIFTLOOP_FROM_EMAIL` (an address on a domain verified in Resend —
     the sending domain has to be verified in the Resend dashboard first)

   This is the only thing between test mode (mail captured to a local
   outbox file, nothing sent) and real invite emails.

2. **Production database — William decides, agent implements.** The app
   currently runs only on the local JSON file store, which is not safe for
   real multi-user data. Pick the database (Supabase suggested) and supply
   connection details via Secure Vault. Then finish the adapter in
   `api/_lib/stores/productionStore.js` (that file documents the store
   interface and the suggested one-table JSONB mapping — nothing else in
   the API changes) and set `GIFTLOOP_STORE=production`.

3. **Amazon Associates tag — William, when he has one.** Set
   `AFFILIATE_AMAZON_TAG`. One setting; the code already appends the tag to
   Amazon product links on wish list cards (proven in the e2e test). No
   affiliate account exists yet, so this can land after launch.

4. **Production URL — at deploy time.** Set `APP_BASE_URL` to the real
   site URL so invite email links point at the deployed app instead of
   defaulting to the request host.

5. **Merge + deploy — William's go-ahead only.** Merge this branch to
   `main` and deploy (the `api/` functions and `vercel.json` are already
   in place for Vercel). No merge and no deploy happens without his word.

## Notes

- No real email has ever been sent from this branch; all testing used the
  capture mailer.
- Known follow-ups deliberately left for after the base launches (per
  William's direction): the built-in gift catalog is the first planned
  modification, after the DrawNames-matching base is live.
