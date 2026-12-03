/**
 * ResendMailer — production email transport (Resend-shaped).
 *
 * Sends through the Resend HTTP API. The API key is read from the
 * RESEND_API_KEY environment variable at send time and is never stored in
 * this repo. The "from" address comes from GIFTLOOP_FROM_EMAIL.
 *
 * ============================================================================
 *  WILLIAM: to turn this on in production you need to
 *    1. Create a Resend account (resend.com) and verify your sending domain.
 *    2. Hand the API key over through the Secure Vault flow (never chat).
 *    3. Set RESEND_API_KEY, GIFTLOOP_FROM_EMAIL, and GIFTLOOP_MAILER=resend
 *       in the host environment.
 *  Until then the default capture transport is used and nothing is sent.
 * ============================================================================
 */

export class ResendMailer {
  constructor({ apiKey, from } = {}) {
    this.apiKey = apiKey ?? process.env.RESEND_API_KEY;
    this.from = from || process.env.GIFTLOOP_FROM_EMAIL || 'GiftLoop <invites@giftloop.app>';
  }

  async send({ to, subject, text, html }) {
    if (!this.apiKey) {
      const err = new Error(
        'RESEND_API_KEY is not set. Create a Resend account and supply the key ' +
          'through the Secure Vault flow, or use GIFTLOOP_MAILER=capture for local development.',
      );
      err.status = 501;
      throw err;
    }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: this.from, to, subject, text, html }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      const err = new Error(`Resend send failed (${response.status}): ${detail.slice(0, 300)}`);
      err.status = 502;
      throw err;
    }
    const data = await response.json().catch(() => ({}));
    return { id: data.id || null, captured: false };
  }
}
