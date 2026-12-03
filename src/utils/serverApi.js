/**
 * Client for GiftLoop server mode (the DrawNames-style hosted flow).
 * Talks to the functions in /api. Local link mode does not use this file.
 */

async function request(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'x-organizer-token': token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

// ------------------------------------------------------------ organizer

export function createServerExchange(details) {
  return request('/api/exchanges', { method: 'POST', body: details });
}

export function getServerExchange(id, organizerToken) {
  return request(`/api/exchanges/${encodeURIComponent(id)}`, { token: organizerToken });
}

export function addServerMembers(id, organizerToken, members) {
  return request(`/api/exchanges/${encodeURIComponent(id)}/members`, {
    method: 'POST',
    token: organizerToken,
    body: { members },
  });
}

export function setServerExclusions(id, organizerToken, exclusions) {
  return request(`/api/exchanges/${encodeURIComponent(id)}/exclusions`, {
    method: 'PUT',
    token: organizerToken,
    body: { exclusions },
  });
}

export function runServerDraw(id, organizerToken) {
  return request(`/api/exchanges/${encodeURIComponent(id)}/draw`, {
    method: 'POST',
    token: organizerToken,
  });
}

export function resendServerInvite(id, organizerToken, memberId) {
  return request(
    `/api/exchanges/${encodeURIComponent(id)}/members/${encodeURIComponent(memberId)}/resend`,
    { method: 'POST', token: organizerToken },
  );
}

export function sendServerReminders(id, organizerToken) {
  return request(`/api/exchanges/${encodeURIComponent(id)}/reminders`, {
    method: 'POST',
    token: organizerToken,
  });
}

// ------------------------------------------------------------ member / group

export function getMemberView(token) {
  return request(`/api/member/${encodeURIComponent(token)}`);
}

export function saveMemberWishlist(token, wishlist, likes, dislikes) {
  return request(`/api/member/${encodeURIComponent(token)}/wishlist`, {
    method: 'PUT',
    body: { wishlist, likes, dislikes },
  });
}

export function getGroupView(token) {
  return request(`/api/group/${encodeURIComponent(token)}`);
}

export function setItemReservation(token, ownerId, itemId, reserved) {
  return request(
    `/api/member/${encodeURIComponent(token)}/lists/${encodeURIComponent(ownerId)}/items/${encodeURIComponent(itemId)}/reserve`,
    { method: 'PUT', body: { reserved } },
  );
}

export function askAnonymousQuestion(token, text) {
  return request(`/api/member/${encodeURIComponent(token)}/questions`, {
    method: 'POST',
    body: { text },
  });
}

// ------------------------------------------------------------ organizer's saved exchanges

const ORGANIZER_KEY = 'giftloop_server_exchanges_v1';

/** Exchanges this browser organized: [{ id, organizerToken, title }]. */
export function loadOrganizedExchanges() {
  try {
    const saved = JSON.parse(localStorage.getItem(ORGANIZER_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function rememberOrganizedExchange(entry) {
  const list = loadOrganizedExchanges().filter((item) => item.id !== entry.id);
  list.unshift(entry);
  try {
    localStorage.setItem(ORGANIZER_KEY, JSON.stringify(list.slice(0, 25)));
  } catch {
    // storage full/blocked — the exchange still exists server-side
  }
  return list;
}
