/**
 * ResendMailer test (no real email, no real API key).
 *
 * The production mailer was the only launch-critical transport with no
 * test coverage. This asserts its contract with a stubbed global fetch:
 *  - no API key -> throws status 501 (fail-closed), fetch never called
 *  - success -> POSTs to the Resend API with Bearer auth and the exact
 *    from/to/subject/text/html body, returns { id, captured: false }
 *  - non-OK API response -> throws status 502 with the status in the message
 *  - default From falls back to the GiftLoop invites address; an explicit
 *    from / GIFTLOOP_FROM_EMAIL-shaped value is honoured by the caller
 *
 * Run: npm run test:mailer
 */
import assert from 'node:assert/strict';
import { ResendMailer } from '../api/_lib/mailers/resendMailer.js';

const realFetch = globalThis.fetch;
const realKey = process.env.RESEND_API_KEY;
delete process.env.RESEND_API_KEY;
delete process.env.GIFTLOOP_FROM_EMAIL;

try {
  // 1. No API key -> fail closed, and fetch must never be called.
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('fetch must not be called without an API key');
  };
  const unconfigured = new ResendMailer({});
  await assert.rejects(
    () => unconfigured.send({ to: 'a@example.com', subject: 'Hi', text: 'body' }),
    (err) => err.status === 501 && /RESEND_API_KEY is not set/.test(err.message),
  );
  assert.equal(fetchCalls, 0);
  console.log('ok - no API key fails closed (501), fetch never called');

  // 2. Success path -> correct request shape, returns the API id.
  let seen = null;
  globalThis.fetch = async (url, options) => {
    seen = { url, options };
    return {
      ok: true,
      status: 200,
      json: async () => ({ id: 're_test_123' }),
      text: async () => '',
    };
  };
  const mailer = new ResendMailer({ apiKey: 'test-key-not-real', from: 'GiftLoop <invites@example.com>' });
  const result = await mailer.send({
    to: 'member@example.com',
    subject: "You're in!",
    text: 'plain body',
    html: '<p>html body</p>',
  });
  assert.deepEqual(result, { id: 're_test_123', captured: false });
  assert.equal(seen.url, 'https://api.resend.com/emails');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, 'Bearer test-key-not-real');
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), {
    from: 'GiftLoop <invites@example.com>',
    to: 'member@example.com',
    subject: "You're in!",
    text: 'plain body',
    html: '<p>html body</p>',
  });
  console.log('ok - success sends the exact Resend request and returns its id');

  // 3. Default From fallback when none is supplied.
  const fallback = new ResendMailer({ apiKey: 'test-key-not-real' });
  assert.equal(fallback.from, 'GiftLoop <invites@giftloop.app>');
  console.log('ok - default From falls back to the GiftLoop invites address');

  // 4. API failure -> 502, status surfaced, no silent success.
  globalThis.fetch = async () => ({
    ok: false,
    status: 422,
    json: async () => ({}),
    text: async () => 'domain not verified',
  });
  await assert.rejects(
    () => mailer.send({ to: 'member@example.com', subject: 'Hi', text: 'body' }),
    (err) => err.status === 502 && /Resend send failed \(422\)/.test(err.message),
  );
  console.log('ok - API failure throws 502 with the status, never a silent success');

  console.log('resend mailer ok');
} finally {
  globalThis.fetch = realFetch;
  if (realKey !== undefined) process.env.RESEND_API_KEY = realKey;
}
