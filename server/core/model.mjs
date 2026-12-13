import { randomUUID } from 'node:crypto';
import { emailAddress, passwordHash, secret } from './auth.mjs';
import { viewBrand } from './brand-rules.mjs';
import { ApiError, expiryFor, normalized, rankAfterExpiry, standardProgram, viewRank, viewServices } from './rules.mjs';

export async function platformActive(db, lock = false) {
  const flags = await db.one(`SELECT active FROM platform WHERE singleton${lock ? ' FOR SHARE' : ''}`);
  return flags.active;
}

export async function requireShop(db, shopId, lock = false, column = 'id') {
  const selector = column === 'slug' ? 'slug' : 'id';
  const row = await db.one(`SELECT * FROM shops WHERE ${selector} = $1${lock ? ' FOR UPDATE' : ''}`, [shopId]);
  if (!row) throw new ApiError(404, 'Shop nicht gefunden.');
  return row;
}

export function verifyActive(shop, platform) {
  if (!shop.active || !platform) throw new ApiError(503, 'Das Treueprogramm ist derzeit nicht verfügbar.');
}

export async function audit(db, { shopId, userId, event, customerId, now }) {
  await db.rows(
    'INSERT INTO audit_events (id, shop_id, staff_id, event, customer_id, recorded_at) VALUES ($1, $2, $3, $4, $5, $6)',
    [randomUUID(), shopId ?? null, userId, event, customerId ?? null, now.toISOString()],
  );
}

export async function bumpCustomer(db, customerId, now) {
  await db.rows(
    'UPDATE cards SET revision = revision + 1, updated_at = $2 WHERE customer_id = $1 AND revoked_at IS NULL',
    [customerId, now.toISOString()],
  );
}

export async function bumpShop(db, shopId, now) {
  await db.rows(
    'UPDATE cards SET revision = revision + 1, updated_at = $2 FROM customers WHERE cards.customer_id = customers.id AND customers.shop_id = $1 AND cards.revoked_at IS NULL',
    [shopId, now.toISOString()],
  );
}

export async function bumpAll(db, now) {
  await db.rows(
    'UPDATE cards SET revision = revision + 1, updated_at = $1 WHERE revoked_at IS NULL',
    [now.toISOString()],
  );
}

export async function createShop(db, { name, slug, tier, active, selfManage, program = standardProgram() }) {
  return db.one(
    'INSERT INTO shops (id, slug, name, tier, active, self_manage, program) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (slug) DO NOTHING RETURNING *',
    [randomUUID(), slug, name, tier, active, selfManage, JSON.stringify(program)],
  );
}

export async function createStaff(db, { email, hash, role, shopId }) {
  return db.one(
    'INSERT INTO staff (id, email, password_hash, role, shop_id) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING RETURNING id, email, role, shop_id, active',
    [randomUUID(), email, hash, role, shopId ?? null],
  );
}

export async function createCustomer(db, { id = randomUUID(), shop, name, street, rank = shop.program.ranks[0], points = 0, now }) {
  return db.one(
    'INSERT INTO customers (id, shop_id, name, street, name_key, street_key, rank_id, points, entered_rank_at, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9) ON CONFLICT (shop_id, name_key, street_key) DO NOTHING RETURNING *',
    [id, shop.id, name, street, normalized(name), normalized(street), rank.id, points, now.toISOString()],
  );
}

export async function createCard(db, customerId, now) {
  return db.one(
    'INSERT INTO cards (token, qr_code, serial, customer_id, updated_at) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [secret(), secret(), secret(), customerId, now.toISOString()],
  );
}

export async function refreshRank(db, customer, shop, now) {
  const { rank, enteredAt, expiry, changed } = rankAfterExpiry(customer, shop.program, now);
  const nextExpiry = expiry?.toISOString() ?? null;
  const currentExpiry = customer.expiry_at ? new Date(customer.expiry_at).toISOString() : null;
  if (!changed && nextExpiry === currentExpiry) return customer;
  const updated = await db.one(
    'UPDATE customers SET rank_id = $3, points = $4, entered_rank_at = $5, expiry_at = $6 WHERE id = $1 AND shop_id = $2 RETURNING *',
    [customer.id, shop.id, rank.id, changed ? 0 : customer.points, enteredAt.toISOString(), nextExpiry],
  );
  await bumpCustomer(db, updated.id, now);
  return updated;
}

export async function refreshShopRanks(db, shop, now) {
  const customers = await db.rows('SELECT * FROM customers WHERE shop_id = $1 AND anonymized_at IS NULL', [shop.id]);
  for (const customer of customers) await refreshRank(db, customer, shop, now);
}

export async function advanceRank(db, customer, shop, points, now) {
  const index = shop.program.ranks.findIndex((rank) => rank.id === customer.rank_id);
  const rank = shop.program.ranks[index];
  const newBalance = Math.min(2_000_000_000, customer.points + points);
  const promotes = rank.pointsRequired !== null && newBalance >= rank.pointsRequired;
  const next = promotes ? shop.program.ranks[index + 1] : rank;
  const updated = await db.one(
    'UPDATE customers SET rank_id = $3, points = $4, entered_rank_at = $5, expiry_at = $6 WHERE id = $1 AND shop_id = $2 RETURNING *',
    [
      customer.id,
      shop.id,
      next.id,
      promotes ? 0 : newBalance,
      new Date(promotes ? now : customer.entered_rank_at).toISOString(),
      promotes ? expiryFor(next, now)?.toISOString() ?? null : customer.expiry_at,
    ],
  );
  await bumpCustomer(db, customer.id, now);
  return { customer: updated, previousRank: rank.name, rank: next.name };
}

export async function currentCard(db, customerId) {
  return db.one('SELECT * FROM cards WHERE customer_id = $1 AND revoked_at IS NULL', [customerId]);
}

export async function customerByQr(db, shopId, qrCode) {
  const customer = await db.one(
    'SELECT customers.* FROM cards JOIN customers ON customers.id = cards.customer_id WHERE customers.shop_id = $1 AND cards.qr_code = $2 AND cards.revoked_at IS NULL',
    [shopId, qrCode],
  );
  if (!customer) throw new ApiError(404, 'Keine gültige Karte für diesen Shop gefunden.');
  return customer;
}

export function viewCard(card, customer, shop, revealToken = true) {
  const index = shop.program.ranks.findIndex((rank) => rank.id === customer.rank_id);
  const next = shop.program.ranks[index + 1];
  return {
    ...(revealToken ? { token: card.token } : {}),
    qrCode: card.qr_code,
    name: customer.name,
    shopName: shop.name,
    shopSlug: shop.slug,
    rank: viewRank(shop.program.ranks[index]),
    points: customer.points / 100,
    nextRank: next ? { name: next.name } : null,
    rankIndex: index,
    ladder: shop.program.ranks.map((rank) => {
      const { id, name, discounts } = viewRank(rank);
      return { id, name, discounts };
    }),
    expiryAt: customer.expiry_at ? new Date(customer.expiry_at).toISOString() : null,
    revision: card.revision,
    services: viewServices(shop.program.services.filter((service) => service.active)),
    brand: viewBrand(shop),
  };
}

export const demoPassword = 'Rangvio-Lokal!2026';
const demoAdminEmail = 'admin@rangvio.test';
const demoShopSuffixes = ['a', 'b'];
const demoShopEmails = (suffix) => [`inhaber-${suffix}@rangvio.test`, `barber-${suffix}@rangvio.test`];

export async function demoAccounts(db) {
  const emails = [demoAdminEmail, ...demoShopSuffixes.flatMap(demoShopEmails)];
  return db.rows(`
    SELECT staff.email, staff.role, shops.name AS "shopName"
    FROM staff LEFT JOIN shops ON staff.shop_id = shops.id
    WHERE staff.active AND staff.email = ANY($1::text[])
    ORDER BY shops.name NULLS FIRST, staff.role DESC, staff.email
  `, [emails]);
}

export async function bootstrap(db, options, now) {
  const { demo, adminEmail, adminPassword } = options;
  if (adminEmail || adminPassword) {
    const email = emailAddress(adminEmail);
    const existing = await db.one('SELECT role FROM staff WHERE email = $1', [email]);
    if (existing?.role !== 'admin' && existing) throw new Error('Bootstrap-Adresse ist bereits einem Shop zugeordnet.');
    if (!existing) {
      await createStaff(db, { email, hash: await passwordHash(adminPassword), role: 'admin' });
    }
  }

  if (!demo) {
    if (!(await db.one("SELECT id FROM staff WHERE role = 'admin' LIMIT 1"))) {
      throw new Error('Für den ersten Start werden RANGVIO_ADMIN_EMAIL und RANGVIO_ADMIN_PASSWORD benötigt.');
    }
    return;
  }

  if (await db.one('SELECT id FROM staff WHERE email = $1', [demoAdminEmail])) return;
  const passwords = await Promise.all(Array.from({ length: 1 + 2 * demoShopSuffixes.length }, () => passwordHash(demoPassword)));
  await db.tx(async (tx) => {
    let passwordIndex = 0;
    await createStaff(tx, { email: demoAdminEmail, hash: passwords[passwordIndex++], role: 'admin' });
    for (const suffix of demoShopSuffixes) {
      const premium = suffix === 'b';
      const slug = `barbershop-${suffix}`;
      const shop = await createShop(tx, {
        slug,
        name: `Barbershop ${suffix.toUpperCase()}`,
        tier: premium ? 'premium' : 'standard',
        active: true,
        selfManage: premium,
        program: standardProgram(premium),
      }) ?? await requireShop(tx, slug, true, 'slug');
      const [ownerEmail, barberEmail] = demoShopEmails(suffix);
      await createStaff(tx, { email: ownerEmail, hash: passwords[passwordIndex++], role: 'owner', shopId: shop.id });
      await createStaff(tx, { email: barberEmail, hash: passwords[passwordIndex++], role: 'barber', shopId: shop.id });
      const name = premium ? 'Emil Yilmaz' : 'Mika Weber';
      const customer = await createCustomer(tx, { shop, name, street: 'Musterstraße 12', points: premium ? 500 : 800, now });
      if (customer) await createCard(tx, customer.id, now);
    }
  });
}
