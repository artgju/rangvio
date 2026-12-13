import { emailAddress, passwordHash, viewUser } from './auth.mjs';
import {
  advanceRank, audit, bumpAll, bumpCustomer, bumpShop, createCard, createCustomer, createShop, createStaff, currentCard,
  customerByQr, platformActive, refreshRank, refreshShopRanks, requireShop, verifyActive, viewCard,
} from './model.mjs';
import { ApiError, boolean, expiryFor, industries, invalid, standardProgram, label, normalized, record, validateProgram, viewShop } from './rules.mjs';

import { computeInsights } from './analytics-rules.mjs';
import { validateBrand, viewBrand } from './brand-rules.mjs';
import { validateNearby, windowKey } from './nearby-rules.mjs';

const own = (value, key) => Object.hasOwn(value, key);

/** Wandelt Prüffehler der gemeinsamen Regeln in API-Fehler um. */
function checked(task) {
  try {
    return task();
  } catch (error) {
    if (error?.invalid) invalid(error.message);
    throw error;
  }
}

/** Besuchsverlauf einer Karte: Anzahl, letzter Besuch und die jüngsten Buchungen. */
async function activity(tx, shopId, customerId) {
  const summary = await tx.one(
    'SELECT count(*)::int AS visits, max(booked_at) AS last FROM bookings WHERE shop_id = $1 AND customer_id = $2',
    [shopId, customerId],
  );
  const recent = await tx.rows(
    'SELECT services, points, previous_rank, rank, booked_at FROM bookings WHERE shop_id = $1 AND customer_id = $2 ORDER BY booked_at DESC LIMIT 6',
    [shopId, customerId],
  );
  return {
    visits: summary?.visits ?? 0,
    lastVisitAt: summary?.last ? new Date(summary.last).toISOString() : null,
    recent: recent.map((row) => ({
      bookedAt: new Date(row.booked_at).toISOString(),
      points: row.points / 100,
      services: row.services.map((service) => service.name),
      rankUp: row.previous_rank !== row.rank ? row.rank : null,
    })),
  };
}

function requireUser(user) {
  if (!user) throw new ApiError(401, 'Melde dich zuerst an.');
}

function denied() {
  throw new ApiError(403, 'Du hast dafür keine Berechtigung.');
}

async function requireActiveStaff(tx, user) {
  const account = await tx.one('SELECT id FROM staff WHERE id = $1 AND active', [user.id]);
  if (!account) denied();
}

function adminOnly(user) {
  requireUser(user);
  if (user.role !== 'admin') denied();
}

function shopStaff(user, shopId, allowAdmin = false) {
  requireUser(user);
  if (allowAdmin && user.role === 'admin') return;
  if (user.shop_id !== shopId) denied();
}

function shopTier(tier) {
  if (tier !== 'standard' && tier !== 'premium') invalid('Wähle Standard oder Premium.');
  return tier;
}

const opaque = /^[a-zA-Z0-9_-]{32}$/u;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function codeOf(input) {
  if (typeof input !== 'string' || !opaque.test(input.trim())) invalid('Scanne den persönlichen QR-Code der Kundenkarte.');
  return input.trim();
}

export function createOperations(db, { clock, demo }) {
  return {
    async shops(user) {
      requireUser(user);
      const shops = user.role === 'admin'
        ? await db.rows('SELECT * FROM shops ORDER BY name, id')
        : await db.rows('SELECT * FROM shops WHERE id = $1', [user.shop_id]);
      return { shops: shops.map(viewShop) };
    },

    async newShop(user, input) {
      adminOnly(user);
      const name = label(input.name, 'Gib den Namen des Shops ein.');
      const slug = typeof input.slug === 'string' ? input.slug.trim().toLowerCase() : '';
      if (!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])$/u.test(slug)) {
        invalid('Der Linkname braucht 2 bis 64 Kleinbuchstaben, Zahlen oder Bindestriche.');
      }
      const tier = shopTier(input.tier);
      const active = own(input, 'active') ? boolean(input.active, 'Der Shopstatus ist ungültig.') : true;
      const selfManage = own(input, 'selfManage') ? boolean(input.selfManage, 'Die Freigabe ist ungültig.') : false;
      const industry = own(input, 'industry') ? input.industry : 'barber';
      if (typeof industry !== 'string' || !own(industries, industry)) invalid('Wähle eine Branchenvorlage.');
      return db.tx(async (tx) => {
        const shop = await createShop(tx, { name, slug, tier, active, selfManage, program: standardProgram(false, industry) });
        if (!shop) throw new ApiError(409, 'Dieser Linkname wird bereits verwendet.');
        await audit(tx, { shopId: shop.id, userId: user.id, event: 'shop.created', now: clock() });
        return { shop: viewShop(shop) };
      });
    },

    async setPlatform(user, input) {
      adminOnly(user);
      const active = boolean(input.active, 'Der Plattformstatus ist ungültig.');
      return db.tx(async (tx) => {
        const saved = await tx.one('UPDATE platform SET active = $1 WHERE singleton AND active <> $1 RETURNING active', [active]);
        if (saved) {
          await bumpAll(tx, clock());
          await audit(tx, { userId: user.id, event: active ? 'platform.enabled' : 'platform.disabled', now: clock() });
        }
        return { platformActive: active };
      });
    },

    async changeShop(user, id, input) {
      adminOnly(user);
      return db.tx(async (tx) => {
        const before = await requireShop(tx, id, true);
        const name = own(input, 'name') ? label(input.name, 'Gib den Namen des Shops ein.') : before.name;
        const tier = own(input, 'tier') ? shopTier(input.tier) : before.tier;
        const active = own(input, 'active') ? boolean(input.active, 'Der Shopstatus ist ungültig.') : before.active;
        const selfManage = own(input, 'selfManage') ? boolean(input.selfManage, 'Die Freigabe ist ungültig.') : before.self_manage;
        const shop = await tx.one(
          'UPDATE shops SET name = $2, tier = $3, active = $4, self_manage = $5 WHERE id = $1 RETURNING *',
          [id, name, tier, active, selfManage],
        );
        if (shop.name !== before.name || shop.active !== before.active) await bumpShop(tx, id, clock());
        await audit(tx, { shopId: id, userId: user.id, event: 'shop.updated', now: clock() });
        return { shop: viewShop(shop) };
      });
    },

    async program(user, id, input) {
      shopStaff(user, id, true);
      return db.tx(async (tx) => {
        const enabled = await platformActive(tx, true);
        const before = await requireShop(tx, id, true);
        await requireActiveStaff(tx, user);
        if (before.tier !== 'premium') denied();
        if (user.role !== 'admin' && (user.role !== 'owner' || !before.self_manage || !before.active || !enabled)) denied();
        const program = validateProgram(input, before.program);
        const remaining = new Set(program.ranks.map((rank) => rank.id));
        const removed = before.program.ranks.filter((rank) => !remaining.has(rank.id));
        const replacements = new Map(Object.entries(record(input.rankReplacements ?? {})));
        for (const [from, to] of replacements) {
          if (!removed.some((rank) => rank.id === from) || !remaining.has(to)) {
            invalid('Der Ersatzrang muss im verbleibenden Bonusprogramm enthalten sein.');
          }
        }
        const now = clock();
        if (removed.length) await refreshShopRanks(tx, before, now);
        for (const rank of removed) {
          const target = replacements.get(rank.id);
          if (!target && await tx.one('SELECT id FROM customers WHERE shop_id = $1 AND rank_id = $2 AND anonymized_at IS NULL LIMIT 1', [id, rank.id])) {
            throw new ApiError(409, `Wähle für Kunden mit Rang „${rank.name}“ einen Ersatzrang.`, 'rank_replacement_required');
          }
          await tx.rows(
            'UPDATE customers SET rank_id = $3, points = 0, entered_rank_at = $4, expiry_at = NULL WHERE shop_id = $1 AND rank_id = $2',
            [id, rank.id, target ?? program.ranks[0].id, now.toISOString()],
          );
        }
        const shop = await tx.one('UPDATE shops SET program = $2 WHERE id = $1 RETURNING *', [id, JSON.stringify(program)]);
        await refreshShopRanks(tx, shop, now);
        await bumpShop(tx, id, now);
        await audit(tx, { shopId: id, userId: user.id, event: 'program.updated', now });
        return { shop: viewShop(shop) };
      });
    },

    async staff(user, id) {
      shopStaff(user, id, true);
      if (user.role === 'barber') denied();
      await requireShop(db, id);
      const rows = await db.rows('SELECT id, email, role, shop_id, active FROM staff WHERE shop_id = $1 ORDER BY role, email', [id]);
      return { users: rows.map(viewUser) };
    },

    async newStaff(user, id, input) {
      shopStaff(user, id, true);
      if (user.role === 'barber' || (user.role === 'owner' && input.role !== 'barber')) denied();
      if (input.role !== 'owner' && input.role !== 'barber') invalid('Wähle Inhaber oder Team.');
      const email = emailAddress(input.email);
      const hash = await passwordHash(input.password);
      return db.tx(async (tx) => {
        const enabled = await platformActive(tx, true);
        const shop = await requireShop(tx, id, true);
        await requireActiveStaff(tx, user);
        if (user.role !== 'admin') verifyActive(shop, enabled);
        const staff = await createStaff(tx, { email, hash, role: input.role, shopId: id });
        if (!staff) throw new ApiError(409, 'Diese E-Mail-Adresse hat bereits einen Zugang.');
        await audit(tx, { shopId: id, userId: user.id, event: 'staff.created', now: clock() });
        return { user: viewUser(staff) };
      });
    },

    async changeStaff(user, shopId, staffId, input) {
      shopStaff(user, shopId, true);
      if (user.role === 'barber') denied();
      const active = own(input, 'active') ? boolean(input.active, 'Der Zugangsstatus ist ungültig.') : null;
      const hash = own(input, 'password') ? await passwordHash(input.password) : null;
      if (active === null && hash === null) invalid('Gib einen Zugangsstatus oder ein neues Passwort an.');
      return db.tx(async (tx) => {
        const enabled = await platformActive(tx, true);
        const shop = await requireShop(tx, shopId, true);
        await requireActiveStaff(tx, user);
        if (user.role !== 'admin') verifyActive(shop, enabled);
        const staff = await tx.one('SELECT id, role FROM staff WHERE id = $1 AND shop_id = $2', [staffId, shop.id]);
        if (!staff) throw new ApiError(404, 'Teamzugang nicht gefunden.');
        if (user.role === 'owner' && staff.role !== 'barber') denied();
        const saved = await tx.one(
          'UPDATE staff SET active = COALESCE($3, active), password_hash = COALESCE($4, password_hash) WHERE id = $1 AND shop_id = $2 RETURNING id, email, role, shop_id, active',
          [staffId, shop.id, active, hash],
        );
        if (hash !== null || active === false) await tx.rows('DELETE FROM sessions WHERE staff_id = $1', [staffId]);
        await audit(tx, { shopId: shop.id, userId: user.id, event: 'staff.updated', now: clock() });
        return { user: viewUser(saved) };
      });
    },

    async publicShop(slug) {
      const shop = await requireShop(db, slug, false, 'slug');
      return { shop: { slug: shop.slug, name: shop.name, brand: viewBrand(shop), active: shop.active && await platformActive(db) } };
    },

    async register(slug, input) {
      const name = label(input.name, 'Gib deinen Vor- und Nachnamen ein.');
      const street = label(input.street, 'Gib deine Straße mit Hausnummer ein.', 120);
      return db.tx(async (tx) => {
        const enabled = await platformActive(tx, true);
        const shop = await requireShop(tx, slug, true, 'slug');
        verifyActive(shop, enabled);
        const now = clock();
        const customer = await createCustomer(tx, { shop, name, street, now });
        if (!customer) throw new ApiError(409, 'Für diese Angaben kann keine neue Karte erstellt werden. Bitte wende dich an den Shop.');
        const card = await createCard(tx, customer.id, now);
        return { card: viewCard(card, customer, shop) };
      });
    },

    async publicCard(token) {
      return db.tx(async (tx) => {
        const enabled = await platformActive(tx, true);
        const secretCard = await tx.one('SELECT customers.shop_id FROM cards JOIN customers ON customers.id = cards.customer_id WHERE cards.token = $1 AND cards.revoked_at IS NULL', [token]);
        if (!secretCard) throw new ApiError(404, 'Diese Karte ist nicht mehr gültig. Dein Shop kann dir helfen.');
        const shop = await requireShop(tx, secretCard.shop_id, true);
        verifyActive(shop, enabled);
        const card = await tx.one('SELECT * FROM cards WHERE token = $1 AND revoked_at IS NULL', [token]);
        if (!card) throw new ApiError(404, 'Diese Karte ist nicht mehr gültig. Dein Shop kann dir helfen.');
        const customer = await tx.one('SELECT * FROM customers WHERE id = $1 AND shop_id = $2', [card.customer_id, shop.id]);
        const updated = await refreshRank(tx, customer, shop, clock());
        return { card: { ...viewCard(await currentCard(tx, updated.id), updated, shop), activity: await activity(tx, shop.id, updated.id) } };
      });
    },

    async scan(user, id, input) {
      shopStaff(user, id);
      const qrCode = codeOf(input.qrCode);
      return db.tx(async (tx) => {
        const enabled = await platformActive(tx, true);
        const shop = await requireShop(tx, id, true);
        await requireActiveStaff(tx, user);
        verifyActive(shop, enabled);
        const customer = await customerByQr(tx, id, qrCode);
        const updated = await refreshRank(tx, customer, shop, clock());
        return { card: { ...viewCard(await currentCard(tx, customer.id), updated, shop, false), activity: await activity(tx, shop.id, customer.id) } };
      });
    },

    async book(user, id, input) {
      shopStaff(user, id);
      const qrCode = codeOf(input.qrCode);
      const { serviceIds, requestId } = input;
      if (typeof requestId !== 'string' || !uuid.test(requestId)) invalid('Die Buchungskennung ist ungültig.');
      if (!Array.isArray(serviceIds) || !serviceIds.length || serviceIds.length > 40 ||
          serviceIds.some((id) => typeof id !== 'string' || id.length > 64) ||
          new Set(serviceIds).size !== serviceIds.length) invalid('Wähle die gebuchten Leistungen aus.');

      return db.tx(async (tx) => {
        const enabled = await platformActive(tx, true);
        const shop = await requireShop(tx, id, true);
        await requireActiveStaff(tx, user);
        verifyActive(shop, enabled);
        const customer = await customerByQr(tx, id, qrCode);
        const now = clock();
        const updated = await refreshRank(tx, customer, shop, now);
        const previous = await tx.one('SELECT * FROM bookings WHERE shop_id = $1 AND request_id = $2', [id, requestId.toLowerCase()]);
        let booked = previous;
        let next = updated;
        if (previous) {
          const sameServices = previous.services.length === serviceIds.length &&
            previous.services.every((service) => serviceIds.includes(service.id));
          if (previous.staff_id !== user.id || previous.qr_code !== qrCode || !sameServices) {
            throw new ApiError(409, 'Diese Buchungskennung wurde bereits für eine andere Buchung verwendet.');
          }
        } else {
          const rank = shop.program.ranks.find((entry) => entry.id === updated.rank_id);
          const chosen = serviceIds.map((serviceId) => {
            const service = shop.program.services.find((entry) => entry.id === serviceId && entry.active);
            if (!service) throw new ApiError(409, 'Eine ausgewählte Leistung ist nicht mehr verfügbar. Bitte prüfe die Auswahl.');
            const discount = own(rank.discounts, service.id) ? rank.discounts[service.id] : 0;
            return { id: service.id, name: service.name, points: service.points, discount };
          });
          const points = chosen.reduce((total, entry) => total + entry.points, 0);
          const result = await advanceRank(tx, updated, shop, points, now);
          next = result.customer;
          booked = await tx.one(
            'INSERT INTO bookings (shop_id, request_id, customer_id, staff_id, qr_code, services, points, previous_rank, rank, booked_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *',
            [id, requestId.toLowerCase(), next.id, user.id, qrCode, JSON.stringify(chosen), points, result.previousRank, result.rank, now.toISOString()],
          );
        }
        return {
          card: viewCard(await currentCard(tx, next.id), next, shop, false),
          booking: {
            pointsEarned: booked.points / 100,
            previousRank: booked.previous_rank,
            rank: booked.rank,
            services: booked.services.map((service) => ({ ...service, points: service.points / 100, discount: service.discount / 100 })),
            bookedAt: new Date(booked.booked_at).toISOString(),
          },
        };
      });
    },

    async recover(user, id, input) {
      shopStaff(user, id);
      if (input.verified !== true) invalid('Bestätige zuerst die persönliche Identitätsprüfung.');
      const name = label(input.name, 'Gib den Vor- und Nachnamen ein.');
      const street = label(input.street, 'Gib die Straße mit Hausnummer ein.', 120);
      return db.tx(async (tx) => {
        const enabled = await platformActive(tx, true);
        const shop = await requireShop(tx, id, true);
        await requireActiveStaff(tx, user);
        verifyActive(shop, enabled);
        const customer = await tx.one('SELECT * FROM customers WHERE shop_id = $1 AND name_key = $2 AND street_key = $3',
          [id, normalized(name), normalized(street)]);
        if (!customer) throw new ApiError(404, 'Zu diesen Angaben wurde keine Karte gefunden.');
        const now = clock();
        const updated = await refreshRank(tx, customer, shop, now);
        await tx.rows('UPDATE cards SET revoked_at = $2, revision = revision + 1, updated_at = $2 WHERE customer_id = $1 AND revoked_at IS NULL',
          [customer.id, now.toISOString()]);
        const replacement = await createCard(tx, customer.id, now);
        await audit(tx, { shopId: id, userId: user.id, event: 'card.reissued', customerId: customer.id, now });
        return { card: viewCard(replacement, updated, shop) };
      });
    },

    async demoCard(slug) {
      if (!demo) throw new ApiError(404, 'Diese Ansicht ist nicht verfügbar.');
      return db.tx(async (tx) => {
        const enabled = await platformActive(tx, true);
        const shop = await requireShop(tx, slug, true, 'slug');
        verifyActive(shop, enabled);
        const id = 'demo:' + shop.id;
        const now = clock();
        let customer = await tx.one('SELECT * FROM customers WHERE id = $1 AND shop_id = $2', [id, shop.id]);
        if (!customer) {
          const ranks = shop.program.ranks;
          const rank = ranks[Math.max(0, ranks.length - 2)];
          const points = Math.floor((rank.pointsRequired ?? 0) * 0.7 / 100) * 100;
          customer = await createCustomer(tx, { id, shop, name: 'Mika Weber', street: '', rank, points, now });
          if (customer) await createCard(tx, id, now);
        }
        if (!customer || customer.anonymized_at) throw new ApiError(404, 'Die Beispielkarte für diesen Shop ist nicht verfügbar.');
        customer = await refreshRank(tx, customer, shop, now);
        const card = await currentCard(tx, id);
        if (!card) throw new ApiError(404, 'Die Beispielkarte für diesen Shop ist nicht verfügbar.');
        return { card: viewCard(card, customer, shop) };
      });
    },

    async insights(user, id, days = 30) {
      shopStaff(user, id, true);
      if (user.role === 'barber') denied();
      const shop = await requireShop(db, id);
      const now = clock();
      const since = new Date(now.getTime() - 365 * 86_400_000).toISOString();
      const customers = await db.rows(
        'SELECT id, name, rank_id, points, coalesce(created_at, entered_rank_at) AS created_at FROM customers WHERE shop_id = $1 AND anonymized_at IS NULL',
        [id],
      );
      const bookings = await db.rows(
        'SELECT bookings.customer_id, bookings.services, bookings.points, bookings.previous_rank, bookings.rank, bookings.booked_at, staff.email FROM bookings LEFT JOIN staff ON staff.id = bookings.staff_id WHERE bookings.shop_id = $1 AND bookings.booked_at >= $2',
        [id, since],
      );
      const wallet = await db.one(
        'SELECT count(DISTINCT wallet_sync.card_token)::int AS cards FROM wallet_sync JOIN cards ON cards.token = wallet_sync.card_token JOIN customers ON customers.id = cards.customer_id WHERE customers.shop_id = $1 AND cards.revoked_at IS NULL',
        [id],
      );
      const insights = computeInsights({
        now, days,
        ranks: shop.program.ranks.map((rank) => ({ id: rank.id, name: rank.name, pointsRequired: rank.pointsRequired === null ? null : rank.pointsRequired / 100 })),
        services: shop.program.services.map((service) => ({ ...service, points: service.points / 100 })),
        customers: customers.map((row) => ({ id: row.id, name: row.name, rankId: row.rank_id, points: row.points / 100, createdAt: row.created_at })),
        bookings: bookings.map((row) => ({
          customerId: row.customer_id, staffName: row.email?.split('@')[0] ?? null,
          services: row.services.map((service) => ({ name: service.name, points: service.points / 100 })),
          points: row.points / 100, previousRank: row.previous_rank, rank: row.rank, at: row.booked_at,
        })),
        walletCards: wallet?.cards ?? 0,
      });
      return { insights };
    },

    async saveBrand(user, id, input) {
      shopStaff(user, id, true);
      if (user.role === 'barber') denied();
      return db.tx(async (tx) => {
        const before = await requireShop(tx, id, true);
        await requireActiveStaff(tx, user);
        if (before.tier !== 'premium') throw new ApiError(403, 'Ein eigenes Logo auf der Karte gibt es mit Premium.');
        const brand = checked(() => validateBrand(input, before.brand ?? {}));
        const shop = await tx.one('UPDATE shops SET brand = $2 WHERE id = $1 RETURNING *', [id, JSON.stringify(brand)]);
        await bumpShop(tx, id, clock());
        await audit(tx, { shopId: id, userId: user.id, event: 'brand.updated', now: clock() });
        return { shop: viewShop(shop) };
      });
    },

    async saveNearby(user, id, input) {
      shopStaff(user, id, true);
      if (user.role === 'barber') denied();
      return db.tx(async (tx) => {
        const before = await requireShop(tx, id, true);
        await requireActiveStaff(tx, user);
        const nearby = checked(() => validateNearby(input, { ...(before.nearby ?? {}) }));
        const now = clock();
        const shop = await tx.one('UPDATE shops SET nearby = $2, nearby_window = $3 WHERE id = $1 RETURNING *', [id, JSON.stringify(nearby), windowKey(nearby, now)]);
        await bumpShop(tx, id, now);
        await audit(tx, { shopId: id, userId: user.id, event: 'nearby.updated', now });
        return { shop: viewShop(shop) };
      });
    },

    async brandLogo(id, hash) {
      const shop = await db.one('SELECT tier, brand FROM shops WHERE id = $1', [id]);
      const logo = shop?.brand?.logo;
      if (!logo || shop.tier !== 'premium' || logo.hash !== hash) return null;
      return { type: logo.type, bytes: Buffer.from(logo.data, 'base64') };
    },

    /** Mehrere Karten auf einem Gerät: liefert den Kurzstand zu bis zu 20 Kartenlinks. */
    async publicCards(input) {
      const tokens = Array.isArray(input.tokens) ? [...new Set(input.tokens)] : null;
      if (!tokens || tokens.length > 20 || tokens.some((token) => typeof token !== 'string' || !opaque.test(token))) invalid('Die Kartenliste ist ungültig.');
      const enabled = await platformActive(db);
      const cards = [];
      for (const token of tokens) {
        const row = await db.one('SELECT customers.shop_id FROM cards JOIN customers ON customers.id = cards.customer_id WHERE cards.token = $1 AND cards.revoked_at IS NULL', [token]);
        if (!row) { cards.push({ token, missing: true }); continue; }
        const result = await db.tx(async (tx) => {
          const shop = await requireShop(tx, row.shop_id, true);
          if (!shop.active || !enabled) return { token, paused: true, shopName: shop.name };
          const card = await tx.one('SELECT * FROM cards WHERE token = $1 AND revoked_at IS NULL', [token]);
          const customer = await tx.one('SELECT * FROM customers WHERE id = $1 AND shop_id = $2', [card.customer_id, shop.id]);
          const updated = await refreshRank(tx, customer, shop, clock());
          const summary = await activity(tx, shop.id, updated.id);
          return { ...viewCard(await currentCard(tx, updated.id), updated, shop), activity: { visits: summary.visits, lastVisitAt: summary.lastVisitAt, recent: [] } };
        });
        cards.push(result);
      }
      return { cards };
    },

    /** Nur im Demo-Betrieb: setzt den Rang einer Karte, damit ein Aufstieg beliebig oft gezeigt werden kann. */
    async demoRank(user, id, input) {
      if (!demo) throw new ApiError(404, 'Diese Ansicht ist nicht verfügbar.');
      shopStaff(user, id, true);
      const qrCode = codeOf(input.qrCode);
      const nearUp = input.nearUp === true;
      return db.tx(async (tx) => {
        const shop = await requireShop(tx, id, true);
        const customer = await customerByQr(tx, id, qrCode);
        const rank = shop.program.ranks.find((entry) => entry.id === input.rankId);
        if (!rank) invalid('Wähle einen Rang.');
        const best = Math.max(0, ...shop.program.services.filter((service) => service.active).map((service) => service.points));
        const points = nearUp && rank.pointsRequired !== null ? Math.max(0, rank.pointsRequired - best) : 0;
        const now = clock();
        const updated = await tx.one(
          'UPDATE customers SET rank_id = $3, points = $4, entered_rank_at = $5, expiry_at = $6 WHERE id = $1 AND shop_id = $2 RETURNING *',
          [customer.id, shop.id, rank.id, points, now.toISOString(), expiryFor(rank, now)?.toISOString() ?? null],
        );
        await bumpCustomer(tx, customer.id, now);
        return { card: { ...viewCard(await currentCard(tx, customer.id), updated, shop, false), activity: await activity(tx, shop.id, customer.id) } };
      });
    },

    async sample(user, id) {
      if (!demo) throw new ApiError(404, 'Diese Ansicht ist nicht verfügbar.');
      shopStaff(user, id, true);
      const shop = await requireShop(db, id);
      return this.demoCard(shop.slug);
    },
  };
}
