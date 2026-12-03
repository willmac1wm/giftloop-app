/**
 * Mailer factory + invite message builder for GiftLoop server mode.
 *
 * GIFTLOOP_MAILER selects the transport:
 *   'capture' (default) records mail to a local outbox file — dev/test
 *   'resend'            sends real email via Resend — production
 *
 * Every transport implements: send({ to, subject, text, html })
 *   -> Promise<{ id, captured }>
 */
import { CaptureMailer } from './mailers/captureMailer.js';
import { ResendMailer } from './mailers/resendMailer.js';

let cached = null;

export function createMailer() {
  if (cached) return cached;
  const kind = (process.env.GIFTLOOP_MAILER || 'capture').toLowerCase();
  cached = kind === 'resend' ? new ResendMailer() : new CaptureMailer();
  return cached;
}

/** Test helper: build an isolated capture mailer pointed at a specific file. */
export function createCaptureMailer(outboxPath) {
  return new CaptureMailer(outboxPath);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * The DrawNames-style invite: the service itself emails each member a
 * personal link. Opening it shows that member who they drew and lets them
 * keep a wish list for their own Santa.
 */
export function buildInviteMessage({ exchange, member, inviteUrl }) {
  const title = exchange.title || 'Secret Santa';
  const subject = `You're in! Your private link for ${title}`;
  const lines = [
    `Hi ${member.name}!`,
    '',
    `You've been added to "${title}" on GiftLoop.`,
    exchange.exchangeDate ? `Gift exchange date: ${exchange.exchangeDate}` : null,
    exchange.budget ? `Gift amount: ${exchange.budget}` : null,
    exchange.organizerName ? `Organized by ${exchange.organizerName}` : null,
    exchange.message ? `\nA note from ${exchange.organizerName || 'the organizer'}:\n${exchange.message}` : null,
    '',
    'Tap your private link to join the group, save your wish list, and see who you drew:',
    inviteUrl,
    '',
    'Keep the link secret — it is yours alone.',
  ].filter((line) => line !== null);
  const text = lines.join('\n');
  const html = [
    `<p>Hi ${escapeHtml(member.name)}!</p>`,
    `<p>You've been added to <strong>${escapeHtml(title)}</strong> on GiftLoop.</p>`,
    exchange.exchangeDate ? `<p>Gift exchange date: ${escapeHtml(exchange.exchangeDate)}</p>` : '',
    exchange.budget ? `<p>Gift amount: ${escapeHtml(exchange.budget)}</p>` : '',
    exchange.organizerName ? `<p>Organized by ${escapeHtml(exchange.organizerName)}</p>` : '',
    exchange.message ? `<p><em>${escapeHtml(exchange.message)}</em></p>` : '',
    `<p><a href="${escapeHtml(inviteUrl)}">Join the group, save your wish list &amp; see who you drew</a></p>`,
    '<p>Keep the link secret — it is yours alone.</p>',
  ].join('\n');
  return { subject, text, html };
}

/** Reminder for anyone who hasn't joined yet (or hasn't seen their draw). */
export function buildReminderMessage({ exchange, member, inviteUrl, drawn }) {
  const title = exchange.title || 'Secret Santa';
  const subject = drawn
    ? `Reminder: your ${title} draw is waiting`
    : `Reminder: join ${title} on GiftLoop`;
  const text = [
    `Hi ${member.name}!`,
    '',
    drawn
      ? `The draw for "${title}" is done and your match is waiting for you.`
      : `You're on the list for "${title}" but haven't joined yet.`,
    exchange.exchangeDate ? `Gift exchange date: ${exchange.exchangeDate}` : null,
    '',
    'Your private link:',
    inviteUrl,
    '',
    'Keep the link secret — it is yours alone.',
  ].filter((line) => line !== null).join('\n');
  const html = [
    `<p>Hi ${escapeHtml(member.name)}!</p>`,
    drawn
      ? `<p>The draw for <strong>${escapeHtml(title)}</strong> is done and your match is waiting for you.</p>`
      : `<p>You're on the list for <strong>${escapeHtml(title)}</strong> but haven't joined yet.</p>`,
    exchange.exchangeDate ? `<p>Gift exchange date: ${escapeHtml(exchange.exchangeDate)}</p>` : '',
    `<p><a href="${escapeHtml(inviteUrl)}">Open your private link</a></p>`,
    '<p>Keep the link secret — it is yours alone.</p>',
  ].join('\n');
  return { subject, text, html };
}
