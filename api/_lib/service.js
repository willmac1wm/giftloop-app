/**
 * GiftLoop server-mode service — the DrawNames-style hosted flow (base app).
 *
 * Mirrors the verified DrawNames model:
 *   - An organizer creates an exchange (name, gift date, budget amount, and
 *     an organizer message shown to the group), adds participants by name +
 *     email, and sets exclusions — which are MUTUAL ("can't draw each
 *     other"), exactly like DrawNames.
 *   - The draw runs server-side; the service emails every participant a
 *     personal join link.
 *   - Each participant has a member page (their assignment + their person's
 *     wish list) and a group page they can return to (member list, exchange
 *     details, everyone's wish lists).
 *   - Wish lists are product cards: a pasted link from any store, free text,
 *     or a photo, with title / price / brand / note where known.
 *   - Any participant can reserve an item on someone else's list ("I'm
 *     giving this as a gift"). The reservation is visible to every
 *     participant EXCEPT the list owner, so the surprise survives.
 *   - A buyer can ask their person an anonymous question. The owner sees
 *     the question, never who asked, and there is no reply channel — owners
 *     answer by editing their list, exactly like DrawNames.
 *   - Organizer tools: resend a participant's invite, and send a reminder
 *     email to anyone who hasn't joined (or hasn't viewed their draw yet).
 *   - One organizer can run multiple exchanges; each exchange is
 *     independent and controlled by its own organizer token.
 *
 * All persistence goes through the store interface (see ./store.js) and all
 * email through the mailer interface (see ./mailer.js), so production only
 * needs those two adapters configured — nothing here changes.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { generateSecretSantaDraw } from '../../src/utils/shuffle.js';
import { buildInviteMessage, buildReminderMessage } from './mailer.js';
import { applyAmazonTag } from './affiliate.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PHOTO_LENGTH = 900_000; // ~900 KB of base64 — plenty for a wish photo

function newToken(bytes = 24) {
  return randomBytes(bytes).toString('base64url');
}

function cleanString(value, max = 300) {
  return String(value ?? '').trim().slice(0, max);
}

function cleanUrl(value) {
  const url = cleanString(value, 2000);
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? url : '';
  } catch {
    return '';
  }
}

function cleanPhoto(value) {
  const photo = String(value ?? '').trim();
  if (!photo) return '';
  if (photo.length > MAX_PHOTO_LENGTH) return '';
  if (photo.startsWith('data:image/')) return photo;
  return cleanUrl(photo); // an image hosted elsewhere is fine too
}

/**
 * Wish list items are product cards. Older saves may hold plain strings;
 * normalize everything to the card shape on the way in and out.
 */
export function normalizeWishItem(item) {
  if (typeof item === 'string') {
    return { id: randomUUID(), title: item, url: '', price: '', brand: '', note: '', image: '', reserved: false, reservedBy: null };
  }
  return {
    id: String(item?.id || randomUUID()),
    title: cleanString(item?.title, 200),
    url: cleanUrl(item?.url),
    price: cleanString(item?.price, 40),
    brand: cleanString(item?.brand, 80),
    note: cleanString(item?.note, 300),
    image: cleanPhoto(item?.image),
    reserved: Boolean(item?.reserved),
    reservedBy: item?.reservedBy || null,
  };
}

/** Card as another participant sees it: reservation state included. */
function cardForOthers(item) {
  const card = normalizeWishItem(item);
  return {
    id: card.id,
    title: card.title,
    url: applyAmazonTag(card.url),
    price: card.price,
    brand: card.brand,
    note: card.note,
    image: card.image,
    reserved: card.reserved,
  };
}

/** Card as the list OWNER sees it: reservation state stripped — always. */
function cardForOwner(item) {
  const card = cardForOthers(item);
  delete card.reserved;
  return card;
}

function publicMember(member) {
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    hasEmail: Boolean(member.email),
    joined: Boolean(member.joinedAt),
    viewedAssignment: Boolean(member.assignmentViewedAt),
  };
}

function requireOrganizer(exchange, token) {
  if (!token || token !== exchange.organizerToken) {
    throw new HttpError(403, 'Organizer token is missing or does not match this exchange.');
  }
}

async function loadExchange(store, exchangeId) {
  const exchange = await store.getExchange(exchangeId);
  if (!exchange) throw new HttpError(404, 'Exchange not found.');
  return exchange;
}

async function loadByToken(store, token) {
  const found = await store.findMemberByToken(token);
  if (!found) throw new HttpError(404, 'This invite link is not valid.');
  return found;
}

function inviteUrlFor(baseUrl, member) {
  const root = String(baseUrl || '').replace(/\/$/, '');
  return `${root}/?view=member&m=${member.inviteToken}`;
}

async function sendInvite(mailer, exchange, member, baseUrl) {
  const inviteUrl = inviteUrlFor(baseUrl, member);
  if (!member.email) return { sent: false, reason: 'no-email', inviteUrl };
  const message = buildInviteMessage({ exchange, member, inviteUrl });
  const result = await mailer.send({ to: member.email, ...message });
  return { sent: true, captured: Boolean(result.captured), messageId: result.id || null, inviteUrl };
}

// ---------------------------------------------------------------- create

export async function createExchange(store, input = {}) {
  const title = cleanString(input.title, 120);
  if (!title) throw new HttpError(400, 'An exchange name is required.');
  const organizerEmail = cleanString(input.organizerEmail, 200);
  if (organizerEmail && !EMAIL_RE.test(organizerEmail)) {
    throw new HttpError(400, 'The organizer email does not look valid.');
  }
  const exchange = {
    id: randomUUID(),
    organizerToken: newToken(),
    title,
    exchangeDate: cleanString(input.exchangeDate, 40),
    budget: cleanString(input.budget, 60),
    // The organizer message/note shown to the whole group (DrawNames parity).
    message: cleanString(input.message ?? input.inviteMessage, 1000),
    rules: cleanString(input.rules, 1000),
    organizerName: cleanString(input.organizerName, 120),
    organizerEmail,
    status: 'setup',
    createdAt: new Date().toISOString(),
    members: [],
    exclusions: [],
    matches: null,
    invitesSentAt: null,
    questions: [],
  };
  await store.createExchange(exchange);
  return {
    status: 201,
    body: {
      id: exchange.id,
      organizerToken: exchange.organizerToken,
      title: exchange.title,
      status: exchange.status,
    },
  };
}

export async function getExchangeForOrganizer(store, exchangeId, organizerToken) {
  const exchange = await loadExchange(store, exchangeId);
  requireOrganizer(exchange, organizerToken);
  return {
    status: 200,
    body: {
      id: exchange.id,
      title: exchange.title,
      exchangeDate: exchange.exchangeDate,
      budget: exchange.budget,
      message: exchange.message || '',
      status: exchange.status,
      invitesSentAt: exchange.invitesSentAt,
      members: exchange.members.map(publicMember),
      exclusions: exchange.exclusions || [],
    },
  };
}

// ---------------------------------------------------------------- members

export async function addMembers(store, exchangeId, organizerToken, input = {}) {
  const exchange = await loadExchange(store, exchangeId);
  requireOrganizer(exchange, organizerToken);
  if (exchange.status === 'drawn') {
    throw new HttpError(409, 'This exchange has already been drawn; members can no longer be added.');
  }
  const rows = Array.isArray(input.members) ? input.members : [];
  if (rows.length === 0) throw new HttpError(400, 'Provide at least one member.');
  const added = [];
  for (const row of rows) {
    const name = cleanString(row?.name, 120);
    if (!name) continue;
    const email = cleanString(row?.email, 200);
    if (email && !EMAIL_RE.test(email)) {
      throw new HttpError(400, `The email for "${name}" does not look valid.`);
    }
    added.push({
      id: randomUUID(),
      name,
      email,
      inviteToken: newToken(),
      wishlist: [],
      likes: '',
      dislikes: '',
      joinedAt: null,
      assignmentViewedAt: null,
    });
  }
  if (added.length === 0) throw new HttpError(400, 'None of the members had a name.');
  const members = [...exchange.members, ...added];
  await store.updateExchange(exchange.id, { members });
  return { status: 200, body: { members: members.map(publicMember) } };
}

export async function setExclusions(store, exchangeId, organizerToken, input = {}) {
  const exchange = await loadExchange(store, exchangeId);
  requireOrganizer(exchange, organizerToken);
  if (exchange.status === 'drawn') {
    throw new HttpError(409, 'This exchange has already been drawn; exclusions are locked.');
  }
  const ids = new Set(exchange.members.map((member) => member.id));
  const rows = Array.isArray(input.exclusions) ? input.exclusions : [];
  // DrawNames exclusions are mutual: "A can't draw B" always also means
  // "B can't draw A". Expand every pair in both directions and dedupe.
  const seen = new Set();
  const exclusions = [];
  for (const ex of rows) {
    if (!ex || !ids.has(ex.giverId) || !ids.has(ex.receiverId) || ex.giverId === ex.receiverId) continue;
    for (const [giverId, receiverId] of [[ex.giverId, ex.receiverId], [ex.receiverId, ex.giverId]]) {
      const key = `${giverId}->${receiverId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      exclusions.push({ giverId, receiverId });
    }
  }
  await store.updateExchange(exchange.id, { exclusions });
  return { status: 200, body: { exclusions } };
}

// ---------------------------------------------------------------- draw

export async function runDraw(store, mailer, exchangeId, organizerToken, baseUrl) {
  const exchange = await loadExchange(store, exchangeId);
  requireOrganizer(exchange, organizerToken);
  if (exchange.status === 'drawn') {
    throw new HttpError(409, 'This exchange has already been drawn.');
  }
  if (exchange.members.length < 2) {
    throw new HttpError(400, 'Add at least 2 members before running the draw.');
  }

  // Server-side draw — the same derangement engine the local mode uses,
  // so single-cycle + exclusion guarantees are identical.
  const draw = generateSecretSantaDraw(exchange.members, exchange.exclusions, true);
  if (!draw.success) throw new HttpError(422, draw.error || 'The draw could not be completed.');

  const matches = draw.matches.map((match) => ({
    giverId: match.giver.id,
    receiverId: match.receiver.id,
  }));

  const invites = [];
  for (const member of exchange.members) {
    const result = await sendInvite(mailer, exchange, member, baseUrl);
    invites.push({ memberId: member.id, name: member.name, ...result });
  }

  const updated = await store.updateExchange(exchange.id, {
    matches,
    status: 'drawn',
    invitesSentAt: new Date().toISOString(),
  });
  return {
    status: 200,
    body: {
      id: updated.id,
      status: updated.status,
      invitesSentAt: updated.invitesSentAt,
      invites,
    },
  };
}

// ---------------------------------------------------------------- organizer tools

export async function resendInvite(store, mailer, exchangeId, memberId, organizerToken, baseUrl) {
  const exchange = await loadExchange(store, exchangeId);
  requireOrganizer(exchange, organizerToken);
  const member = exchange.members.find((item) => item.id === memberId);
  if (!member) throw new HttpError(404, 'Member not found in this exchange.');
  const result = await sendInvite(mailer, exchange, member, baseUrl);
  if (!result.sent) throw new HttpError(400, `${member.name} has no email address on file.`);
  return { status: 200, body: { memberId: member.id, name: member.name, ...result } };
}

export async function sendReminders(store, mailer, exchangeId, organizerToken, baseUrl) {
  const exchange = await loadExchange(store, exchangeId);
  requireOrganizer(exchange, organizerToken);
  const drawn = exchange.status === 'drawn';
  // Remind anyone who hasn't joined yet, plus (after the draw) anyone who
  // joined but still hasn't looked at their assignment.
  const pending = exchange.members.filter(
    (member) => member.email && (!member.joinedAt || (drawn && !member.assignmentViewedAt)),
  );
  const reminded = [];
  for (const member of pending) {
    const inviteUrl = inviteUrlFor(baseUrl, member);
    const message = buildReminderMessage({ exchange, member, inviteUrl, drawn });
    const result = await mailer.send({ to: member.email, ...message });
    reminded.push({
      memberId: member.id,
      name: member.name,
      captured: Boolean(result.captured),
      messageId: result.id || null,
    });
  }
  return { status: 200, body: { reminded, count: reminded.length } };
}

// ---------------------------------------------------------------- member + group views

function exchangeSummary(exchange) {
  return {
    title: exchange.title,
    exchangeDate: exchange.exchangeDate,
    budget: exchange.budget,
    message: exchange.message || '',
    rules: exchange.rules || '',
    organizerName: exchange.organizerName,
    status: exchange.status,
  };
}

function receiverOf(exchange, memberId) {
  if (exchange.status !== 'drawn' || !Array.isArray(exchange.matches)) return null;
  const match = exchange.matches.find((item) => item.giverId === memberId);
  if (!match) return null;
  return exchange.members.find((item) => item.id === match.receiverId) || null;
}

export async function getMemberView(store, token) {
  const { exchange, member } = await loadByToken(store, token);

  // Opening the invite link is what "joined" means in this base (DrawNames
  // counts a participant as in once they've come through their link).
  let current = member;
  const patch = {};
  if (!member.joinedAt) patch.joinedAt = new Date().toISOString();
  const receiver = receiverOf(exchange, member.id);
  if (receiver && !member.assignmentViewedAt) patch.assignmentViewedAt = new Date().toISOString();
  if (Object.keys(patch).length > 0) {
    const members = exchange.members.map((item) =>
      item.id === member.id ? { ...item, ...patch } : item,
    );
    await store.updateExchange(exchange.id, { members });
    current = { ...member, ...patch };
  }

  const assignment = receiver
    ? {
        receiverId: receiver.id,
        receiverName: receiver.name,
        wishlist: (receiver.wishlist || []).map(cardForOthers),
        likes: receiver.likes || '',
        dislikes: receiver.dislikes || '',
      }
    : null;

  // Questions addressed to me — text and time only, never who asked.
  const questionsForMe = (exchange.questions || [])
    .filter((q) => q.toMemberId === current.id)
    .map((q) => ({ id: q.id, text: q.text, createdAt: q.createdAt }));

  return {
    status: 200,
    body: {
      exchange: exchangeSummary(exchange),
      member: { id: current.id, name: current.name },
      assignment,
      myWishlist: {
        wishlist: (current.wishlist || []).map(cardForOwner),
        likes: current.likes || '',
        dislikes: current.dislikes || '',
      },
      questionsForMe,
    },
  };
}

export async function getGroupView(store, token) {
  const { exchange, member } = await loadByToken(store, token);
  const members = exchange.members.map((item) => {
    const isMe = item.id === member.id;
    return {
      id: item.id,
      name: item.name,
      isMe,
      joined: Boolean(item.joinedAt),
      // Everyone can browse everyone else's list. Reservation state shows
      // on other people's lists; on your OWN list it is stripped, always.
      wishlist: (item.wishlist || []).map(isMe ? cardForOwner : cardForOthers),
      likes: item.likes || '',
      dislikes: item.dislikes || '',
    };
  });
  return {
    status: 200,
    body: {
      exchange: exchangeSummary(exchange),
      member: { id: member.id, name: member.name },
      members,
    },
  };
}

// ---------------------------------------------------------------- wish lists

export async function saveMemberWishlist(store, token, input = {}) {
  const { exchange, member } = await loadByToken(store, token);
  const existing = new Map((member.wishlist || []).map((item) => {
    const card = normalizeWishItem(item);
    return [card.id, card];
  }));
  const rows = Array.isArray(input.wishlist) ? input.wishlist : [];
  const wishlist = rows.slice(0, 30).map((row) => {
    const card = normalizeWishItem(row);
    const before = existing.get(card.id);
    // Reservation state is never the owner's to set — preserve it as stored.
    card.reserved = before ? before.reserved : false;
    card.reservedBy = before ? before.reservedBy : null;
    if (!card.title && !card.url && !card.image) return null;
    return card;
  }).filter(Boolean);
  const patch = {
    wishlist,
    likes: cleanString(input.likes, 1000),
    dislikes: cleanString(input.dislikes, 1000),
  };
  const members = exchange.members.map((item) =>
    item.id === member.id ? { ...item, ...patch } : item,
  );
  await store.updateExchange(exchange.id, { members });
  return {
    status: 200,
    body: { saved: true, myWishlist: { ...patch, wishlist: wishlist.map(cardForOwner) } },
  };
}

/**
 * Reserve ("I'm giving this as a gift") or unreserve an item on someone
 * ELSE's list. The list owner can never do this to their own list, and the
 * owner's views never include the reservation state.
 */
export async function setItemReservation(store, token, ownerId, itemId, input = {}) {
  const { exchange, member } = await loadByToken(store, token);
  if (ownerId === member.id) {
    throw new HttpError(403, 'You cannot reserve items on your own list.');
  }
  const owner = exchange.members.find((item) => item.id === ownerId);
  if (!owner) throw new HttpError(404, 'That member is not in this exchange.');
  const wantReserved = Boolean(input.reserved);
  let found = false;
  const wishlist = (owner.wishlist || []).map((raw) => {
    const card = normalizeWishItem(raw);
    if (card.id !== itemId) return card;
    found = true;
    if (wantReserved) {
      if (card.reserved && card.reservedBy !== member.id) {
        throw new HttpError(409, 'That item is already reserved by someone else.');
      }
      card.reserved = true;
      card.reservedBy = member.id;
    } else {
      if (card.reserved && card.reservedBy !== member.id) {
        throw new HttpError(403, 'Only the person who reserved this item can undo it.');
      }
      card.reserved = false;
      card.reservedBy = null;
    }
    return card;
  });
  if (!found) throw new HttpError(404, 'That wish list item was not found.');
  const members = exchange.members.map((item) =>
    item.id === owner.id ? { ...item, wishlist } : item,
  );
  await store.updateExchange(exchange.id, { members });
  const item = wishlist.find((card) => card.id === itemId);
  return { status: 200, body: { item: cardForOthers(item) } };
}

// ---------------------------------------------------------------- questions

/**
 * Ask your person an anonymous question. The question lands on their
 * member page with no name attached. There is deliberately no reply
 * endpoint: like DrawNames, owners answer by editing their list.
 */
export async function askAnonymousQuestion(store, token, input = {}) {
  const { exchange, member } = await loadByToken(store, token);
  const receiver = receiverOf(exchange, member.id);
  if (!receiver) {
    throw new HttpError(409, 'Questions open after the draw, when you have your person.');
  }
  const text = cleanString(input.text, 500);
  if (!text) throw new HttpError(400, 'Write a question first.');
  const question = {
    id: randomUUID(),
    toMemberId: receiver.id,
    fromMemberId: member.id, // stored for abuse handling; NEVER returned to clients
    text,
    createdAt: new Date().toISOString(),
  };
  const questions = [...(exchange.questions || []), question];
  await store.updateExchange(exchange.id, { questions });
  return { status: 201, body: { asked: true, question: { id: question.id, text: question.text, createdAt: question.createdAt } } };
}
