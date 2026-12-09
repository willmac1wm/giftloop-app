# GiftLoop Launch Checklist — server mode

Status as of Dec 9, 2026: the DrawNames-parity base is built and tested.
The production pieces that the Dec 4 version of this checklist left open
are now implemented and staged locally on the branch chain ending at
`fix/launch-checklist-dec9-staged` (artwork fix + production-store adapter
+ env-driven pg wiring + ResendMailer contract tests). Verified Dec 9:
smoke pass, end-to-end server test pass (draw honors mutual exclusions,
invites captured, **zero real emails sent**), production build pass,
store/wiring/mailer contract tests pass, lint 0 errors. The live
link-based version on `main` is untouched. Nothing has been merged or
deployed — that remains William's go-ahead only.

## What remains, in order

1. **Real email — William's step (code ready).** Create a free Resend
   account and supply the API key via Secure Vault, and verify the
   sending domain in the Resend dashboard. Then set:
   - `GIFTLOOP_MAILER=resend`
   - `RESEND_API_KEY` (from the vault)
   - `GIFTLOOP_FROM_EMAIL` (an address on the verified domain)

   The Resend mailer (`api/_lib/mailers/resendMailer.js`) is now
   contract-tested (`npm run test:mailer`): with no API key it fails
   closed (501, no request sent); on success it posts the exact
   expected request; a Resend API error surfaces as 502, never a
   silent success. This is the only thing between test mode (mail
   captured to a local outbox file, nothing sent) and real invite
   emails.

2. **Production database — William decides, code ready.** The app still
   defaults to the local JSON file store, which is not safe for real
   multi-user data. William picks the database (Supabase suggested —
   any Postgres works) and supplies the connection string via Secure
   Vault. The adapter is DONE, not pending:
   - `api/_lib/stores/productionStore.js` implements the full store
     interface against the one-table JSONB mapping
     (`giftloop_exchanges`; the CREATE TABLE DDL is in that file's
     header) — tested by `npm run test:store`.
   - `api/_lib/stores/pgClient.js` builds a lazy pg Pool from
     `DATABASE_URL` (fallback `GIFTLOOP_DATABASE_URL`) only — no
     credentials in code — and `api/_lib/store.js` wires it when
     `GIFTLOOP_STORE=production`. Tested by `npm run test:wiring`.
   - Fail-closed: with no connection string configured, every query
     throws `ProductionStoreNotConfiguredError` — never a silent
     fallback to the file store.
   William's remaining steps: pick the DB, supply `DATABASE_URL` via
   Secure Vault, run the one-table DDL, set `GIFTLOOP_STORE=production`.

3. **Amazon Associates tag — William, when he has one.** Set
   `AFFILIATE_AMAZON_TAG`. One setting; the code already appends the tag to
   Amazon product links on wish list cards (proven in the e2e test). No
   affiliate account exists yet, so this can land after launch.

4. **Production URL — at deploy time.** Set `APP_BASE_URL` to the real
   site URL so invite email links point at the deployed app instead of
   defaulting to the request host.

5. **Merge + deploy — William's go-ahead only.** Merge the staged branch
   (`fix/launch-checklist-dec9-staged`, which contains the artwork,
   production-store, wiring, and mailer-test fixes) to
   `feature/drawnames-server-mode` / `main` and deploy (the `api/`
   functions and `vercel.json` are already in place for Vercel). No
   merge and no deploy happens without his word.

## Notes

- No real email has ever been sent from this branch; all testing used the
  capture mailer or a stubbed fetch.
- Artwork gaps fixed Dec 9 (staged): real gift-box brand art in the
  navbar, gift-box favicon, unused Vite template assets removed.
- Known follow-ups deliberately left for after the base launches (per
  William's direction): the built-in gift catalog is the first planned
  modification, after the DrawNames-matching base is live.
