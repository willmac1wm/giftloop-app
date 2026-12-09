# GiftLoop 🎁 — Secret Santa & White Elephant Hub

> A modern, privacy-first **Secret Santa** and **White Elephant** (Yankee Swap / Dirty Santa) web and iPhone application. Local link mode collects no emails and keeps data in the browser; hosted mode emails private invite links (see Privacy & Security below). Provably fair backtracking shuffling with exclusions, client-side secret reveal links, scannable QR passes, and live turn-by-turn game master.

---

## 🌟 Key Features

### 🎁 1. Secret Santa Studio (Elfster & DrawNames Alternative)
- **Circular Hamiltonian Derangement Engine**: Guarantees a single continuous gift circle where no one draws themselves and all mutual/unidirectional exclusion rules are strictly satisfied.
- **Custom Exclusion Matrix**: Prevent spouses, roommates, or past-year pairs from drawing each other with 1 click.
- **Client-Side Secret Reveal Links**: URL-safe tokens (`?view=reveal&t=...`) that encode only the viewer's assigned match and decode on their device. The encoding is base64-style obfuscation, NOT encryption — treat a reveal link like a password and share it only with its recipient.
- **Instant Sharing**: 1-click copy link, WhatsApp, SMS, and native iOS share sheet integration (`navigator.share`).
- **Scannable QR Codes**: Generate on-screen QR passes for in-person holiday parties so guests can scan their assignment directly with their phone camera.
- **Printable Blind Envelopes**: Pre-formatted printable sheet with fold-over lines for physical party envelopes.
- **3D Gift Box Unwrap Experience**: Recipients unwrap a 3D animated present with celebratory confetti, holiday chimes, recipient wishlists, and private notes.

### 🐘 2. White Elephant (Yankee Swap / Dirty Santa) Arena
- **Draft & Turn Order Randomizer**: Animated shuffle reel for player sequence (`#1` to `#N`).
- **Live Game Master**: Interactive turn engine showing whose turn it is and eligible moves.
- **Steal Mechanism & Frozen Rules**: Configurable max steals per gift (standard 3 steals before it becomes **FROZEN ❄️**).
- **Robbed Player Flow**: When a gift is stolen, the player is automatically prompted to unwrap a new gift or steal an unlocked gift.
- **Live Action Feed**: Real-time activity timeline logging every unwrap and steal.

### 📱 3. iPhone & Mobile First (PWA + Capacitor Native)
- **iOS Standalone App**: Configured with `apple-mobile-web-app-capable`, safe-area insets (`viewport-fit=cover`, Dynamic Island and Home Bar padding), and standalone web manifest.
- **Mobile Bottom Navigation**: Apple-style tab bar with haptic feedback for one-handed thumb navigation.
- **Native Share Sheet**: Direct integration with iOS AirDrop, Messages, and WhatsApp.
- **Capacitor Support**: Ready to compile into a native `.ipa` for Xcode, TestFlight, or the App Store.

---

## ☁️ Hosted Mode (DrawNames-style)

GiftLoop has two modes. **Local link mode** (the original) keeps everything
on the organizer's device and shares self-contained reveal links. **Hosted
mode** works like DrawNames: GiftLoop holds the exchange on a server and
emails everyone their join link.

In hosted mode:

- The organizer creates an exchange — group name, gift date, budget amount,
  and a message shown to the group — adds participants by name + email, and
  sets exclusions (**mutual**: "can't draw each other").
- The draw runs server-side and each participant is emailed a private join
  link automatically.
- Every participant gets a **member page** (their match, their person's wish
  list, an anonymous-question box) and a **group page** they can return to
  (member list, exchange details, everyone's wish lists).
- Wish lists are product cards: paste a link from any store, write free
  text, or add a photo — title, price, and brand show where known. Buy
  buttons open the store; GiftLoop never handles payment. If an Amazon
  Associates tag is configured (`AFFILIATE_AMAZON_TAG`), it is appended to
  Amazon links automatically.
- Anyone can reserve an item on someone else's list ("I'm giving this as a
  gift"). The reservation is visible to every participant **except the list
  owner**.
- A buyer can ask their person an **anonymous question**. The owner sees
  the question, never who asked, and answers by editing their list.
- Organizer tools: resend a participant's invite, and email reminders to
  anyone who hasn't joined yet. One organizer can run multiple exchanges.

### Running it locally

```bash
npm run dev:api     # API on http://localhost:4174 (file store + captured mail)
npm run dev         # the web app (Vite)
npm run test:server # end-to-end test of the hosted flow (no real email sent)
```

By default the API uses a local JSON file store and a **capture mail
transport** that records outgoing mail to `.giftloop-data/outbox.jsonl`
instead of sending it — no accounts or keys needed. Configuration lives in
`.env.example`. The production plug-in points are deliberately small:

- **Database:** `api/_lib/stores/productionStore.js` is implemented and
  wired (lazy pg client in `api/_lib/stores/pgClient.js`, connection string
  from `DATABASE_URL` / `GIFTLOOP_DATABASE_URL` env only, fail-closed when
  unset). To go live: run the one-table DDL in that file's header, supply
  `DATABASE_URL` via Secure Vault, and set `GIFTLOOP_STORE=production`.
- **Email:** set `GIFTLOOP_MAILER=resend`, `RESEND_API_KEY`, and
  `GIFTLOOP_FROM_EMAIL` (see `api/_lib/mailers/resendMailer.js`).

The API itself is plain Vercel-style functions under `api/`, driven by the
shared handlers in `api/_lib/handlers.js`.

## 🚀 Getting Started

### Prerequisites
- Node.js (v18 or newer)
- npm or yarn

### Installation & Local Run
```bash
# Clone the repository
git clone https://github.com/willmac1wm/giftloop-app.git
cd giftloop-app

# Install dependencies
npm install

# Start local dev server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 📱 Running on iPhone

### Option A: Add to Home Screen (Instant PWA)
1. Open the hosted or local IP URL (`http://<your-local-ip>:5173`) in **Safari** on your iPhone.
2. Tap the **Share** button (box with upward arrow).
3. Tap **Add to Home Screen** and tap **Add**.
4. Launch GiftLoop from your home screen as a standalone full-screen app!

### Option B: Build Native iOS App (Capacitor & Xcode)
```bash
# 1. Build the production web bundle
npm run build

# 2. Add the iOS platform
npx cap add ios

# 3. Sync web assets into Xcode project
npx cap sync ios

# 4. Open in Xcode
npx cap open ios
```
From Xcode, select your iPhone or simulator and hit **Run** (Cmd + R).

---

## 🔒 Privacy & Security

GiftLoop has two modes, and they store data differently:

- **Link / local mode**: pairings and event data stay in the browser's
  `localStorage` and in URL hashes. Emails and phone numbers are optional,
  and assignments are obfuscated and encoded into individual reveal links
  so only the recipient sees who they drew.
- **Server (hosted) mode**: the exchange — names, the email addresses used
  for invites, wish lists, and the draw — is stored server-side in the
  configured store (local file store in development, Postgres in
  production; see the production notes above). Invite emails go through
  the configured mailer (`capture` records them locally and sends nothing;
  `resend` sends via Resend). Access is by random per-member invite
  tokens plus a separate organizer token — treat invite and organizer
  links like passwords, because anyone holding one can open that view.
  Hosted mode is therefore not "zero database" storage: do not describe
  it that way, and only enter emails you have permission to invite.

---

## 📄 License
MIT License. Open source and free for holiday gatherings everywhere!
