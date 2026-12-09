/**
 * Vorschau-Backend: bildet die Rangvio-API im Browser nach, damit App und Webseite ohne Server
 * (GitHub Pages, private Vorschau, Handy) vollständig ausprobiert werden können.
 * Alle Daten sind erfunden und bleiben im Browser.
 */
const KEY = 'rangvio:preview:v1';
const PASSWORD = 'Rangvio-Lokal!2026';
const DAY = 86_400_000;

const templates = {
  barber: [['haircut', 'Haarschnitt', 3], ['beard', 'Bartpflege', 2], ['wash', 'Haarwäsche', 0.5]],
  beauty: [['treatment', 'Behandlung', 3], ['nails', 'Nägel', 2], ['care', 'Pflegeprodukt', 0.5]],
  cafe: [['coffee', 'Kaffee', 1], ['breakfast', 'Frühstück', 2], ['cake', 'Kuchen', 0.5]],
  restaurant: [['dinner', 'Hauptgericht', 3], ['lunch', 'Mittagstisch', 2], ['drink', 'Getränk', 0.5]],
  fitness: [['class', 'Kurs', 3], ['session', 'Personal Training', 2], ['drink', 'Shake', 0.5]],
  retail: [['purchase', 'Einkauf', 3], ['service', 'Service', 2], ['extra', 'Zubehör', 0.5]],
};

function program(industry = 'barber') {
  const [a, b, c] = templates[industry] ?? templates.barber;
  return {
    services: [a, b, c].map(([id, name, points]) => ({ id, name, points, active: true })),
    ranks: [
      { id: 'member', name: 'Member', pointsRequired: 10, expiryDays: null, discounts: {} },
      { id: 'bronze', name: 'Bronze', pointsRequired: 15, expiryDays: 180, discounts: { [a[0]]: 5 } },
      { id: 'silver', name: 'Silber', pointsRequired: 20, expiryDays: 180, discounts: { [a[0]]: 10, [b[0]]: 5 } },
      { id: 'gold', name: 'Gold', pointsRequired: null, expiryDays: 180, discounts: { [a[0]]: 15, [b[0]]: 10 } },
    ],
  };
}

const id = () => (crypto.randomUUID?.() ?? String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 32).padEnd(32, '0');
const clone = (value) => JSON.parse(JSON.stringify(value));

const firstNames = ['Lena', 'Jonas', 'Aylin', 'Noah', 'Mia', 'Elias', 'Sofia', 'Luca', 'Emma', 'Ben', 'Hannah', 'Can', 'Lea', 'Finn', 'Zoe', 'Mats', 'Nora', 'Emir'];
const lastNames = ['Hoffmann', 'Yilmaz', 'Schulz', 'Becker', 'Wagner', 'Krüger', 'Neumann', 'Demir', 'Wolf', 'Braun', 'Keller', 'Lange'];

function seed() {
  const now = Date.now();
  const shops = [
    { id: id(), slug: 'studio-nord', name: 'Studio Nord', tier: 'premium', active: true, selfManage: true, revision: 1, program: program('barber') },
    { id: id(), slug: 'kaffeebar-ost', name: 'Kaffeebar Ost', tier: 'standard', active: true, selfManage: false, revision: 1, program: program('cafe') },
  ];
  const staff = [
    { id: id(), email: 'admin@rangvio.test', role: 'admin', shopId: null, active: true },
    { id: id(), email: 'inhaber-a@rangvio.test', role: 'owner', shopId: shops[0].id, active: true },
    { id: id(), email: 'barber-a@rangvio.test', role: 'barber', shopId: shops[0].id, active: true },
    { id: id(), email: 'inhaber-b@rangvio.test', role: 'owner', shopId: shops[1].id, active: true },
    { id: id(), email: 'barber-b@rangvio.test', role: 'barber', shopId: shops[1].id, active: true },
  ];
  const state = { platformActive: true, shops, staff, customers: [], bookings: [], session: null };
  let n = 7;
  const rand = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
  for (const shop of shops) {
    const count = shop === shops[0] ? 38 : 24;
    for (let i = 0; i < count; i += 1) {
      const name = shop === shops[0] && i === 0 ? 'Mika Weber' : `${firstNames[Math.floor(rand() * firstNames.length)]} ${lastNames[Math.floor(rand() * lastNames.length)]}`;
      const customer = newCustomer(state, shop, name, 'Musterweg ' + (i + 1), now - (40 + rand() * 120) * DAY);
      const visits = customer.name === 'Mika Weber' ? 9 : Math.floor(rand() * 9);
      for (let v = 0; v < visits; v += 1) {
        const at = now - (customer.name === 'Mika Weber' ? (visits - v) * 9 * DAY + 3 * 3600_000 : rand() * 40 * DAY);
        const services = [shop.program.services[0].id, ...(rand() > .6 ? [shop.program.services[1].id] : []), ...(rand() > .8 ? [shop.program.services[2].id] : [])];
        book(state, shop, customer, services, staff[2].id, at);
      }
    }
  }
  state.demoCards = {};
  return state;
}

function newCustomer(state, shop, name, street, at = Date.now()) {
  const customer = {
    id: id(), shopId: shop.id, name, street, rankId: shop.program.ranks[0].id, points: 0,
    enteredAt: at, expiryAt: null, token: id(), qrCode: 'RV-' + id().slice(0, 12).toUpperCase(), revision: 1, createdAt: at,
  };
  state.customers.push(customer);
  return customer;
}

function book(state, shop, customer, serviceIds, staffId, at = Date.now()) {
  const chosen = serviceIds.map((serviceId) => shop.program.services.find((service) => service.id === serviceId && service.active)).filter(Boolean);
  const points = chosen.reduce((sum, service) => sum + service.points, 0);
  const ranks = shop.program.ranks;
  const index = ranks.findIndex((rank) => rank.id === customer.rankId);
  const previous = ranks[index];
  let next = previous;
  customer.points = Math.round((customer.points + points) * 100) / 100;
  if (previous.pointsRequired !== null && customer.points >= previous.pointsRequired && ranks[index + 1]) {
    next = ranks[index + 1];
    customer.rankId = next.id;
    customer.points = 0;
    customer.enteredAt = at;
    customer.expiryAt = next.expiryDays ? at + next.expiryDays * DAY : null;
  }
  customer.revision += 1;
  const booking = {
    shopId: shop.id, customerId: customer.id, staffId, at, points,
    services: chosen.map((service) => ({ id: service.id, name: service.name, points: service.points, discount: previous.discounts[service.id] ?? 0 })),
    previousRank: previous.name, rank: next.name,
  };
  state.bookings.push(booking);
  return booking;
}

let memory = null;
function load() {
  if (memory) return memory;
  try { memory = JSON.parse(localStorage.getItem(KEY)); } catch { memory = null; }
  if (!memory?.shops) memory = seed();
  return memory;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* privat */ }
}
export function resetPreview() {
  memory = seed();
  save();
}

class MockError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new MockError(status, message); };

const viewShop = (shop) => ({
  id: shop.id, slug: shop.slug, name: shop.name, tier: shop.tier, active: shop.active, selfManage: shop.selfManage,
  programRevision: String(shop.revision), services: clone(shop.program.services), ranks: clone(shop.program.ranks),
});

function activity(state, customer) {
  const own = state.bookings.filter((entry) => entry.customerId === customer.id).sort((a, b) => b.at - a.at);
  return {
    visits: own.length,
    lastVisitAt: own[0] ? new Date(own[0].at).toISOString() : null,
    recent: own.slice(0, 6).map((entry) => ({
      bookedAt: new Date(entry.at).toISOString(), points: entry.points, services: entry.services.map((service) => service.name),
      rankUp: entry.previousRank !== entry.rank ? entry.rank : null,
    })),
  };
}

function viewCard(state, customer, withToken = true) {
  const shop = state.shops.find((item) => item.id === customer.shopId);
  const ranks = shop.program.ranks;
  const index = Math.max(0, ranks.findIndex((rank) => rank.id === customer.rankId));
  return {
    ...(withToken ? { token: customer.token } : {}),
    qrCode: customer.qrCode, name: customer.name, shopName: shop.name, shopSlug: shop.slug,
    rank: clone(ranks[index]), points: customer.points, nextRank: ranks[index + 1] ? { name: ranks[index + 1].name } : null,
    rankIndex: index, ladder: ranks.map(({ id: rankId, name, discounts }) => ({ id: rankId, name, discounts: clone(discounts) })),
    expiryAt: customer.expiryAt ? new Date(customer.expiryAt).toISOString() : null,
    revision: customer.revision, services: clone(shop.program.services.filter((service) => service.active)),
    activity: activity(state, customer),
  };
}

function sessionView(state) {
  const user = state.staff.find((item) => item.id === state.session);
  const shopName = (shopId) => state.shops.find((shop) => shop.id === shopId)?.name;
  return {
    user: user ? { id: user.id, email: user.email, role: user.role, shopId: user.shopId } : null,
    demo: true,
    platformActive: state.platformActive,
    demoAccounts: state.staff.filter((item) => item.email.endsWith('@rangvio.test')).map((item) => ({ email: item.email, role: item.role, ...(item.shopId ? { shopName: shopName(item.shopId) } : {}) })),
    demoCustomerShops: state.shops.filter((shop) => shop.active && state.platformActive).map((shop) => ({ slug: shop.slug, name: shop.name })),
  };
}

function currentUser(state) {
  const user = state.staff.find((item) => item.id === state.session && item.active);
  if (!user) fail(401, 'Melde dich zuerst an.');
  return user;
}
function shopFor(state, user, shopId, { owner = false, admin = true } = {}) {
  const shop = state.shops.find((item) => item.id === shopId) ?? fail(404, 'Shop nicht gefunden.');
  if (user.role === 'admin' && admin) return shop;
  if (user.shopId !== shop.id) fail(403, 'Du hast dafür keine Berechtigung.');
  if (owner && user.role !== 'owner') fail(403, 'Du hast dafür keine Berechtigung.');
  return shop;
}
const open = (state, shop) => {
  if (!state.platformActive) fail(503, 'Rangvio ist momentan pausiert.');
  if (!shop.active) fail(503, 'Dieser Shop ist momentan pausiert.');
};
const byQr = (state, shop, code) => state.customers.find((item) => item.shopId === shop.id && item.qrCode === String(code).trim())
  ?? fail(404, 'Keine gültige Karte für diesen Shop gefunden.');
const key = (value) => String(value ?? '').trim().toLocaleLowerCase('de-DE').replace(/\s+/g, ' ');

function insights(state, shop) {
  const now = Date.now();
  const since = now - 30 * DAY;
  const start = new Date(now - 13 * DAY);
  start.setHours(0, 0, 0, 0);
  const members = state.customers.filter((item) => item.shopId === shop.id);
  const recent = state.bookings.filter((entry) => entry.shopId === shop.id && entry.at >= since);
  const daily = Array.from({ length: 14 }, (_, offset) => {
    const from = start.getTime() + offset * DAY;
    const day = new Date(from);
    return { day: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`, visits: state.bookings.filter((entry) => entry.shopId === shop.id && entry.at >= from && entry.at < from + DAY).length };
  });
  return {
    members: members.length,
    visits30: recent.length,
    points30: recent.reduce((sum, entry) => sum + entry.points, 0),
    rankUps30: recent.filter((entry) => entry.previousRank !== entry.rank).length,
    regulars30: new Set(recent.map((entry) => entry.customerId)).size,
    ranks: shop.program.ranks.map((rank) => ({ id: rank.id, name: rank.name, members: members.filter((item) => item.rankId === rank.id).length })),
    daily,
    recent: state.bookings.filter((entry) => entry.shopId === shop.id).sort((a, b) => b.at - a.at).slice(0, 8).map((entry) => ({
      name: state.customers.find((item) => item.id === entry.customerId)?.name ?? 'Gast',
      services: entry.services.map((service) => service.name), points: entry.points,
      rankUp: entry.previousRank !== entry.rank ? entry.rank : null, bookedAt: new Date(entry.at).toISOString(),
    })),
  };
}

function handle(state, method, path, body) {
  const parts = path.split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
  const [a, b, c, d, e] = parts;
  if (a === 'site') return {};
  if (a === 'wallet' && b === 'status') return { apple: false, google: false };
  if (a === 'session' && !b && method === 'GET') return sessionView(state);
  if (a === 'session' && b === 'login') {
    const user = state.staff.find((item) => item.email === key(body.email) && item.active);
    if (!user || body.password !== PASSWORD) fail(401, 'E-Mail oder Passwort stimmen nicht.');
    state.session = user.id;
    return sessionView(state);
  }
  if (a === 'session' && b === 'logout') { state.session = null; return sessionView(state); }
  if (a === 'public' && b === 'shops') {
    const shop = state.shops.find((item) => item.slug === c) ?? fail(404, 'Shop nicht gefunden.');
    if (!d) return { shop: { slug: shop.slug, name: shop.name, active: shop.active && state.platformActive } };
    open(state, shop);
    const name = String(body.name ?? '').trim();
    const street = String(body.street ?? '').trim();
    if (name.length < 2) fail(400, 'Gib deinen Vor- und Nachnamen ein.');
    if (street.length < 2) fail(400, 'Gib deine Straße mit Hausnummer ein.');
    const existing = state.customers.find((item) => item.shopId === shop.id && key(item.name) === key(name) && key(item.street) === key(street));
    return { card: viewCard(state, existing ?? newCustomer(state, shop, name, street)) };
  }
  if (a === 'public' && b === 'cards') {
    const customer = state.customers.find((item) => item.token === c) ?? fail(404, 'Diese Karte ist nicht mehr gültig.');
    return { card: viewCard(state, customer) };
  }
  if (a === 'demo' && b === 'shops') {
    const shop = state.shops.find((item) => item.slug === c) ?? fail(404, 'Shop nicht gefunden.');
    open(state, shop);
    const customer = state.customers.find((item) => item.shopId === shop.id && item.name === 'Mika Weber')
      ?? newCustomer(state, shop, 'Mika Weber', 'Musterallee 1');
    return { card: viewCard(state, customer) };
  }
  if (a === 'platform') {
    const user = currentUser(state);
    if (user.role !== 'admin') fail(403, 'Du hast dafür keine Berechtigung.');
    state.platformActive = Boolean(body.active);
    return { platformActive: state.platformActive };
  }
  if (a !== 'shops') fail(404, 'Diese Ansicht ist in der Vorschau nicht verfügbar.');
  const user = currentUser(state);
  if (!b && method === 'GET') return { shops: state.shops.filter((shop) => user.role === 'admin' || shop.id === user.shopId).map(viewShop) };
  if (!b && method === 'POST') {
    if (user.role !== 'admin') fail(403, 'Du hast dafür keine Berechtigung.');
    if (state.shops.some((shop) => shop.slug === body.slug)) fail(409, 'Dieser Linkname wird bereits verwendet.');
    const shop = { id: id(), slug: body.slug, name: String(body.name).trim(), tier: body.tier, active: body.active !== false, selfManage: false, revision: 1, program: program(body.industry) };
    state.shops.push(shop);
    return { shop: viewShop(shop) };
  }
  const shop = shopFor(state, user, b);
  if (!c && method === 'PATCH') {
    if (user.role !== 'admin') fail(403, 'Du hast dafür keine Berechtigung.');
    for (const field of ['name', 'tier', 'active', 'selfManage']) if (field in body) shop[field] = body[field];
    if (shop.tier === 'standard') shop.selfManage = false;
    return { shop: viewShop(shop) };
  }
  if (c === 'program') {
    if (!(user.role === 'admin' || (user.role === 'owner' && shop.tier === 'premium' && shop.selfManage))) fail(403, 'Du hast dafür keine Berechtigung.');
    if (String(body.programRevision) !== String(shop.revision)) fail(409, 'Das Programm wurde inzwischen geändert. Lade es neu.');
    const replacements = body.rankReplacements ?? {};
    shop.program = { services: clone(body.services), ranks: clone(body.ranks) };
    for (const customer of state.customers.filter((item) => item.shopId === shop.id)) {
      if (!shop.program.ranks.some((rank) => rank.id === customer.rankId)) {
        customer.rankId = replacements[customer.rankId] ?? shop.program.ranks[0].id;
        customer.points = 0;
        customer.revision += 1;
      }
    }
    shop.revision += 1;
    return { shop: viewShop(shop) };
  }
  if (c === 'staff' && !d && method === 'GET') {
    if (user.role === 'barber') fail(403, 'Du hast dafür keine Berechtigung.');
    return { users: state.staff.filter((item) => item.shopId === shop.id).map((item) => ({ id: item.id, email: item.email, role: item.role, active: item.active })) };
  }
  if (c === 'staff' && !d && method === 'POST') {
    if (user.role === 'barber') fail(403, 'Du hast dafür keine Berechtigung.');
    if (state.staff.some((item) => item.email === key(body.email))) fail(409, 'Diese E-Mail ist bereits vergeben.');
    const member = { id: id(), email: key(body.email), role: user.role === 'admin' ? body.role : 'barber', shopId: shop.id, active: true };
    state.staff.push(member);
    return { user: { id: member.id, email: member.email, role: member.role, active: true } };
  }
  if (c === 'staff' && d && method === 'PATCH') {
    const member = state.staff.find((item) => item.id === d && item.shopId === shop.id) ?? fail(404, 'Zugang nicht gefunden.');
    if ('active' in body) member.active = Boolean(body.active);
    return { user: { id: member.id, email: member.email, role: member.role, active: member.active } };
  }
  if (c === 'scan') {
    open(state, shop);
    return { card: viewCard(state, byQr(state, shop, body.qrCode), false) };
  }
  if (c === 'visits') {
    open(state, shop);
    const customer = byQr(state, shop, body.qrCode);
    if (!Array.isArray(body.serviceIds) || !body.serviceIds.length) fail(400, 'Wähle mindestens eine Leistung.');
    const entry = book(state, shop, customer, body.serviceIds, user.id);
    return {
      card: viewCard(state, customer, false),
      booking: { pointsEarned: entry.points, previousRank: entry.previousRank, rank: entry.rank, services: entry.services, bookedAt: new Date(entry.at).toISOString() },
    };
  }
  if (c === 'recover') {
    open(state, shop);
    if (body.verified !== true) fail(400, 'Bestätige zuerst die persönliche Identitätsprüfung.');
    const customer = state.customers.find((item) => item.shopId === shop.id && key(item.name) === key(body.name) && key(item.street) === key(body.street))
      ?? fail(404, 'Für diese Angaben gibt es keine Karte in diesem Shop.');
    customer.token = id();
    customer.qrCode = 'RV-' + id().slice(0, 12).toUpperCase();
    customer.revision += 1;
    return { card: viewCard(state, customer) };
  }
  if (c === 'insights') {
    if (user.role === 'barber') fail(403, 'Du hast dafür keine Berechtigung.');
    return { insights: insights(state, shop) };
  }
  if (c === 'demo-rank') {
    open(state, shop);
    const customer = byQr(state, shop, body.qrCode);
    const rank = shop.program.ranks.find((entry) => entry.id === body.rankId) ?? fail(400, 'Wähle einen Rang.');
    const best = Math.max(0, ...shop.program.services.filter((service) => service.active).map((service) => service.points));
    const at = Date.now();
    customer.rankId = rank.id;
    customer.points = body.nearUp === true && rank.pointsRequired !== null ? Math.max(0, rank.pointsRequired - best) : 0;
    customer.enteredAt = at;
    customer.expiryAt = rank.expiryDays ? at + rank.expiryDays * DAY : null;
    customer.revision += 1;
    return { card: viewCard(state, customer, false) };
  }
  if (c === 'sample') return handle(state, 'POST', `/demo/shops/${shop.slug}/card`, {});
  void e;
  fail(405, 'Diese Aktion ist hier nicht verfügbar.');
}

export async function mockApi(path, options = {}) {
  const state = load();
  await new Promise((resolve) => setTimeout(resolve, 160 + Math.random() * 180));
  if (options.signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
  const result = handle(state, options.method ?? 'GET', path, options.body ?? {});
  save();
  return clone(result);
}
