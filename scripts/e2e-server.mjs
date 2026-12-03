/**
 * End-to-end test of GiftLoop server mode — the DrawNames-style base flow.
 *
 * Boots the dev server against a throwaway file store + capture outbox,
 * then drives the real HTTP API through the verified DrawNames checklist:
 *   create (name/date/budget/group message) -> add members -> MUTUAL
 *   exclusions -> server draw -> invite emails captured -> group page ->
 *   wish list product cards (link / free text / photo) -> reservation
 *   hidden from the list owner -> anonymous question -> organizer resend
 *   + reminder tools -> a second independent exchange.
 *
 * No real email is sent and no external service is touched.
 * The server runs with AFFILIATE_AMAZON_TAG=testtag-20 to prove the
 * affiliate hook appends the tag to Amazon links.
 *
 *   npm run test:server
 */
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL:', message);
    process.exitCode = 1;
    throw new Error(message);
  }
}

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'giftloop-e2e-'));
const dataFile = path.join(tmp, 'db.json');
const outboxFile = path.join(tmp, 'outbox.jsonl');
const port = 4300 + Math.floor(Math.random() * 400);
const base = `http://127.0.0.1:${port}`;

const child = spawn('node', ['scripts/dev-server.mjs'], {
  cwd: new URL('..', import.meta.url).pathname,
  env: {
    ...process.env,
    PORT: String(port),
    GIFTLOOP_DATA_FILE: dataFile,
    GIFTLOOP_OUTBOX_FILE: outboxFile,
    GIFTLOOP_MAILER: 'capture',
    GIFTLOOP_STORE: 'file',
    AFFILIATE_AMAZON_TAG: 'testtag-20',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stderr.on('data', (chunk) => process.stderr.write(`[api] ${chunk}`));

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('dev server did not start');
}

async function call(method, urlPath, { token, body } = {}) {
  const res = await fetch(`${base}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'x-organizer-token': token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function readOutbox() {
  try {
    const raw = (await fs.readFile(outboxFile, 'utf8')).trim();
    return raw ? raw.split('\n').map((line) => JSON.parse(line)) : [];
  } catch {
    return [];
  }
}

try {
  await waitForServer();

  // ---- 1. Organizer creates the exchange (name, date, budget, group message)
  const created = await call('POST', '/api/exchanges', {
    body: {
      title: 'Family Christmas 2026',
      exchangeDate: '2026-12-25',
      budget: '$50',
      message: 'Draw names by Friday — keep it under $50 and no gift cards!',
      organizerName: 'Brandie',
      organizerEmail: 'brandie@example.com',
    },
  });
  assert(created.status === 201, `create exchange -> ${created.status}`);
  const { id, organizerToken } = created.data;
  assert(id && organizerToken, 'create returns id + organizerToken');

  const forbidden = await call('POST', `/api/exchanges/${id}/members`, {
    token: 'wrong-token',
    body: { members: [{ name: 'Nope', email: 'nope@example.com' }] },
  });
  assert(forbidden.status === 403, `wrong organizer token -> ${forbidden.status}, expected 403`);

  // ---- 2. Participants by name + email
  const people = [
    { name: 'Brandie', email: 'brandie@example.com' },
    { name: 'Kerri', email: 'kerri@example.com' },
    { name: 'Will', email: 'will@example.com' },
    { name: 'Jake', email: 'jake@example.com' },
    { name: 'Pam', email: 'pam@example.com' },
  ];
  const added = await call('POST', `/api/exchanges/${id}/members`, {
    token: organizerToken,
    body: { members: people },
  });
  assert(added.status === 200 && added.data.members.length === 5, 'five members stored');
  const byName = new Map(added.data.members.map((m) => [m.name, m]));

  // ---- 3. Exclusions are MUTUAL: send one direction, both get stored
  const oneWay = await call('PUT', `/api/exchanges/${id}/exclusions`, {
    token: organizerToken,
    body: { exclusions: [{ giverId: byName.get('Brandie').id, receiverId: byName.get('Jake').id }] },
  });
  assert(oneWay.status === 200, `set exclusions -> ${oneWay.status}`);
  assert(oneWay.data.exclusions.length === 2, 'one mutual exclusion stored as both directions');
  assert(
    oneWay.data.exclusions.some((ex) => ex.giverId === byName.get('Jake').id && ex.receiverId === byName.get('Brandie').id),
    'reverse direction was added automatically',
  );

  // ---- 4. Server-side draw; invite email per participant (captured)
  const drawn = await call('POST', `/api/exchanges/${id}/draw`, { token: organizerToken });
  assert(drawn.status === 200, `draw -> ${drawn.status}: ${JSON.stringify(drawn.data)}`);
  assert(drawn.data.invites.length === 5, 'one invite per member');
  assert(drawn.data.invites.every((i) => i.sent && i.captured), 'every invite captured by the mail transport');

  const redraw = await call('POST', `/api/exchanges/${id}/draw`, { token: organizerToken });
  assert(redraw.status === 409, `second draw -> ${redraw.status}, expected 409`);

  let outbox = await readOutbox();
  assert(outbox.length === 5, `outbox should hold 5 invites, holds ${outbox.length}`);
  const tokenByEmail = new Map();
  for (const invite of drawn.data.invites) {
    const mail = outbox.find((item) => item.to === byName.get(invite.name).email);
    assert(mail, `captured invite email for ${invite.name}`);
    assert(mail.text.includes(invite.inviteUrl), `invite email for ${invite.name} carries its link`);
    assert(mail.text.includes('no gift cards'), 'invite email carries the organizer group message');
    tokenByEmail.set(byName.get(invite.name).email, new URL(invite.inviteUrl).searchParams.get('m'));
  }
  assert(new Set(tokenByEmail.values()).size === 5, 'every member token is unique');
  const tokenOf = (name) => tokenByEmail.get(byName.get(name).email);

  // ---- 5. Organizer tools: resend one invite; reminders hit non-joiners
  const resend = await call('POST', `/api/exchanges/${id}/members/${byName.get('Pam').id}/resend`, {
    token: organizerToken,
  });
  assert(resend.status === 200 && resend.data.sent === true, 'resend invite works');
  outbox = await readOutbox();
  assert(outbox.length === 6, `outbox should hold 6 after resend, holds ${outbox.length}`);
  assert(outbox.filter((m) => m.to === 'pam@example.com').length === 2, 'Pam got her invite twice');

  const reminders1 = await call('POST', `/api/exchanges/${id}/reminders`, { token: organizerToken });
  assert(reminders1.status === 200 && reminders1.data.count === 5,
    `reminders before anyone joins -> ${reminders1.data.count}, expected 5`);
  outbox = await readOutbox();
  assert(outbox.length === 11, `outbox should hold 11 after reminders, holds ${outbox.length}`);

  // ---- 6. Member pages: valid derangement, exclusions honored, joined flips
  const views = new Map();
  for (const person of people) {
    const view = await call('GET', `/api/member/${tokenOf(person.name)}`);
    assert(view.status === 200, `member view for ${person.name} -> ${view.status}`);
    assert(view.data.exchange.title === 'Family Christmas 2026', 'member sees the exchange name');
    assert(view.data.exchange.message.includes('no gift cards'), 'member sees the group message');
    assert(view.data.assignment, `${person.name} has an assignment after the draw`);
    assert(view.data.assignment.receiverName !== person.name, `${person.name} did not draw themselves`);
    views.set(person.name, view.data);
  }
  const receivers = new Set([...views.values()].map((v) => v.assignment.receiverName));
  assert(receivers.size === 5, 'every member receives exactly one gift');
  assert(views.get('Brandie').assignment.receiverName !== 'Jake', 'mutual exclusion honored: Brandie -/-> Jake');
  assert(views.get('Jake').assignment.receiverName !== 'Brandie', 'mutual exclusion honored: Jake -/-> Brandie');

  const orgView = await call('GET', `/api/exchanges/${id}`, { token: organizerToken });
  assert(orgView.status === 200, 'organizer view loads');
  assert(orgView.data.members.every((m) => m.joined && m.viewedAssignment),
    'organizer sees everyone joined + viewed after member pages opened');

  const reminders2 = await call('POST', `/api/exchanges/${id}/reminders`, { token: organizerToken });
  assert(reminders2.data.count === 0, 'no reminders once everyone joined and viewed');

  // ---- 7. Wish list product cards: link / free text / photo
  const willItems = [
    {
      id: 'wish-socks', title: 'Wool socks', url: 'https://www.amazon.com/dp/B00EXAMPLE',
      price: '$18', brand: 'Darn Tough', note: 'Size L, charcoal', image: '',
    },
    { id: 'wish-text', title: 'Anything for the garage wall', url: '', price: '', brand: '', note: '', image: '' },
    {
      id: 'wish-photo', title: 'This exact wrench set', url: '', price: '', brand: '', note: '',
      image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    },
  ];
  const saved = await call('PUT', `/api/member/${tokenOf('Will')}/wishlist`, {
    body: { wishlist: willItems, likes: 'Dark roast', dislikes: 'Fruitcake' },
  });
  assert(saved.status === 200 && saved.data.saved === true, 'wish list saved');
  assert(saved.data.myWishlist.wishlist.length === 3, 'all three card types stored');
  for (const item of saved.data.myWishlist.wishlist) {
    assert(!('reserved' in item), "owner's own view never includes reservation state");
  }
  assert(!JSON.stringify(saved.data).includes('reservedBy'), 'reservedBy never leaves the server');

  // ---- 8. Reservation: visible to everyone EXCEPT the list owner
  const willsSantaName = people.find((p) => views.get(p.name).assignment.receiverName === 'Will').name;
  const santaToken = tokenOf(willsSantaName);

  const santaView = await call('GET', `/api/member/${santaToken}`);
  const socksForSanta = santaView.data.assignment.wishlist.find((i) => i.id === 'wish-socks');
  assert(socksForSanta.reserved === false, 'Santa sees the item unreserved at first');
  assert(socksForSanta.url.includes('tag=testtag-20'),
    `affiliate hook appended the env tag to the Amazon link: ${socksForSanta.url}`);

  const reserved = await call('PUT',
    `/api/member/${santaToken}/lists/${byName.get('Will').id}/items/wish-socks/reserve`,
    { body: { reserved: true } });
  assert(reserved.status === 200 && reserved.data.item.reserved === true, 'Santa reserved the item');

  const santaView2 = await call('GET', `/api/member/${santaToken}`);
  assert(santaView2.data.assignment.wishlist.find((i) => i.id === 'wish-socks').reserved === true,
    "Santa's page shows the item crossed off");

  const thirdName = people.find((p) => p.name !== 'Will' && p.name !== willsSantaName).name;
  const thirdGroup = await call('GET', `/api/group/${tokenOf(thirdName)}`);
  const willInGroup = thirdGroup.data.members.find((m) => m.name === 'Will');
  assert(willInGroup.wishlist.find((i) => i.id === 'wish-socks').reserved === true,
    "another participant's group page also shows the reservation");

  const willGroup = await call('GET', `/api/group/${tokenOf('Will')}`);
  const willOwn = willGroup.data.members.find((m) => m.isMe);
  assert(willOwn.wishlist.every((i) => !('reserved' in i)),
    "owner's group page strips reservation state from his own list");
  const willView2 = await call('GET', `/api/member/${tokenOf('Will')}`);
  assert(willView2.data.myWishlist.wishlist.every((i) => !('reserved' in i)),
    "owner's member page strips reservation state too — surprise survives");

  const ownReserve = await call('PUT',
    `/api/member/${tokenOf('Will')}/lists/${byName.get('Will').id}/items/wish-text/reserve`,
    { body: { reserved: true } });
  assert(ownReserve.status === 403, `reserving your own item -> ${ownReserve.status}, expected 403`);

  const doubleReserve = await call('PUT',
    `/api/member/${tokenOf(thirdName)}/lists/${byName.get('Will').id}/items/wish-socks/reserve`,
    { body: { reserved: true } });
  assert(doubleReserve.status === 409, `double reserve -> ${doubleReserve.status}, expected 409`);

  // ---- 9. Group page: member list + exchange details for everyone
  assert(thirdGroup.data.exchange.title === 'Family Christmas 2026', 'group page shows exchange details');
  assert(thirdGroup.data.members.length === 5, 'group page lists all members');
  assert(thirdGroup.data.members.every((m) => Array.isArray(m.wishlist)), 'group page carries every wish list');

  // ---- 10. Anonymous question: owner sees the text, never the asker
  const asked = await call('POST', `/api/member/${santaToken}/questions`, {
    body: { text: 'Boot size — 10 or 11?' },
  });
  assert(asked.status === 201 && asked.data.asked === true, 'anonymous question accepted');
  const willView3 = await call('GET', `/api/member/${tokenOf('Will')}`);
  assert(willView3.data.questionsForMe.length === 1, 'owner sees the question');
  assert(willView3.data.questionsForMe[0].text === 'Boot size — 10 or 11?', 'question text matches');
  assert(
    Object.keys(willView3.data.questionsForMe[0]).sort().join(',') === 'createdAt,id,text',
    'question carries no asker identity fields',
  );
  assert(!JSON.stringify(willView3.data).includes('fromMemberId'), 'asker id never leaves the server');

  // ---- 11. One organizer, multiple exchanges: a second, independent one
  const second = await call('POST', '/api/exchanges', {
    body: { title: 'Office Party', exchangeDate: '2026-12-18', budget: '$25', organizerName: 'Brandie' },
  });
  assert(second.status === 201, 'second exchange created');
  const added2 = await call('POST', `/api/exchanges/${second.data.id}/members`, {
    token: second.data.organizerToken,
    body: { members: [{ name: 'Ada', email: 'ada@example.com' }, { name: 'Ben', email: 'ben@example.com' }, { name: 'Cy', email: 'cy@example.com' }] },
  });
  assert(added2.status === 200 && added2.data.members.length === 3, 'second exchange has its own members');
  const drawn2 = await call('POST', `/api/exchanges/${second.data.id}/draw`, { token: second.data.organizerToken });
  assert(drawn2.status === 200 && drawn2.data.invites.length === 3, 'second exchange draws independently');
  const firstAgain = await call('GET', `/api/exchanges/${id}`, { token: organizerToken });
  assert(firstAgain.data.members.length === 5 && firstAgain.data.status === 'drawn',
    'first exchange untouched by the second');

  // ---- 12. Bogus token is a clean 404
  const bogus = await call('GET', '/api/member/not-a-real-token');
  assert(bogus.status === 404, `bogus token -> ${bogus.status}, expected 404`);

  console.log('e2e server ok');
  console.log(`exchange 1: "Family Christmas 2026" — 5 members, mutual exclusion honored, ${outbox.length}+ emails captured, 0 sent`);
  console.log(`reservation: ${willsSantaName} reserved Will's wool socks; Will's own views show no reservation state`);
  console.log('anonymous question delivered with no asker identity; exchange 2 ("Office Party") drew independently');
} finally {
  child.kill('SIGTERM');
  await fs.rm(tmp, { recursive: true, force: true });
}
