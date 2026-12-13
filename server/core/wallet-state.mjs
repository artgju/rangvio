import { bumpShop, platformActive, refreshRank, requireShop } from './model.mjs';
import { chooseNearby, guestFor, windowKey } from './nearby-rules.mjs';

const walletFields = `cards.*, customers.rank_id, customers.points, customers.expiry_at, customers.name AS customer_name,
    shops.id AS shop_id, shops.slug AS shop_slug, shops.name AS shop_name, shops.program, shops.tier, shops.brand, shops.nearby,
    (SELECT count(*)::int FROM bookings WHERE bookings.shop_id = customers.shop_id AND bookings.customer_id = customers.id) AS visits,
    (SELECT max(booked_at) FROM bookings WHERE bookings.shop_id = customers.shop_id AND bookings.customer_id = customers.id) AS last_visit,
    (cards.revoked_at IS NULL AND shops.active AND platform.active) AS available
`;
const walletTables = `
  FROM cards
  JOIN customers ON customers.id = cards.customer_id
  JOIN shops ON shops.id = customers.shop_id
  CROSS JOIN platform
`;

function nearbyFor(row, now) {
  const nearby = row.nearby;
  if (!nearby?.enabled || !nearby.locations?.length) return null;
  const guest = guestFor({
    program: row.program, shopName: row.shop_name, name: row.customer_name, rankId: row.rank_id,
    points: row.points, visits: row.visits ?? 0, lastVisitAt: row.last_visit, now, unit: 100,
  });
  const message = chooseNearby(nearby, guest, now);
  return message && { radius: nearby.radius, text: message.text, locations: nearby.locations.map(({ latitude, longitude }) => ({ latitude, longitude })) };
}

function logoFor(row) {
  const logo = row.brand?.logo;
  return row.tier === 'premium' && logo?.type === 'image/png' ? Buffer.from(logo.data, 'base64') : null;
}

function view(row, now = new Date()) {
  if (!row) return null;
  const rank = row.program.ranks.find((rank) => rank.id === row.rank_id);
  return {
    token: row.token,
    serial: row.serial,
    qrCode: row.qr_code,
    active: row.available,
    revision: row.revision,
    shop: { id: row.shop_id, slug: row.shop_slug, name: row.shop_name },
    rank: { name: rank.name },
    benefits: row.program.services
      .filter((service) => service.active && Object.hasOwn(rank.discounts, service.id) && rank.discounts[service.id] > 0)
      .map((service) => ({ serviceName: service.name, percent: rank.discounts[service.id] / 100 })),
    points: row.points / 100,
    expiryAt: row.expiry_at ? new Date(row.expiry_at).toISOString() : null,
    updatedAt: new Date(row.updated_at).toISOString(),
    nearby: row.available ? nearbyFor(row, now) : null,
    logo: logoFor(row),
  };
}

export function createWalletState(db, clock) {
  async function lookup(value, field) {
    return db.tx(async (tx) => {
      await platformActive(tx, true);
      const query = `SELECT ${walletFields} ${walletTables} WHERE cards.${field} = $1`;
      const initial = await tx.one(query, [value]);
      if (!initial?.available) return view(initial, clock());
      const shop = await requireShop(tx, initial.shop_id, true);
      const customer = await tx.one('SELECT * FROM customers WHERE id = $1 AND shop_id = $2', [initial.customer_id, shop.id]);
      await refreshRank(tx, customer, shop, clock());
      return view(await tx.one(query, [value]), clock());
    });
  }

  return {
    walletCard: (token) => lookup(token, 'token'),
    walletCardBySerial: (serial) => lookup(serial, 'serial'),

    async walletCandidates(vendors = ['apple', 'google']) {
      const rows = await db.rows(`SELECT wallet_sync.vendor, ${walletFields} ${walletTables}
        JOIN wallet_sync ON wallet_sync.card_token = cards.token
        WHERE wallet_sync.synced_revision < cards.revision
          AND wallet_sync.vendor = ANY($1::text[])
          AND (
            wallet_sync.failed_revision IS DISTINCT FROM cards.revision OR
            wallet_sync.retry_after <= $2
          )
        ORDER BY cards.updated_at, cards.token
        LIMIT 100`, [vendors, clock().toISOString()]);
      return rows.map((row) => ({ ...view(row, clock()), vendor: row.vendor }));
    },

    async walletIssued(token, vendor) {
      await db.rows(
        'INSERT INTO wallet_sync (card_token, vendor) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [token, vendor],
      );
    },

    async walletSynced(token, revision, vendor) {
      await db.rows(
        'UPDATE wallet_sync SET synced_revision = GREATEST(synced_revision, $2) WHERE card_token = $1 AND vendor = $3',
        [token, revision, vendor],
      );
    },

    async walletFailed(token, revision, vendor) {
      const retryAt = new Date(clock().getTime() + 60_000).toISOString();
      await db.rows(
        'UPDATE wallet_sync SET failed_revision = $2, retry_after = $4 WHERE card_token = $1 AND vendor = $3 AND synced_revision < $2',
        [token, revision, vendor, retryAt],
      );
    },

    async registerWalletDevice(token, deviceId, pushToken) {
      return db.tx(async (tx) => {
        const result = await tx.one(
          'INSERT INTO wallet_devices (card_token, device_id, push_token) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING card_token',
          [token, deviceId, pushToken],
        );
        const changed = result ?? await tx.one(
          'UPDATE wallet_devices SET push_token = $3 WHERE card_token = $1 AND device_id = $2 AND push_token <> $3 RETURNING card_token',
          [token, deviceId, pushToken],
        );
        if (changed) {
          await tx.rows('UPDATE cards SET revision = revision + 1, updated_at = $2 WHERE token = $1', [token, clock().toISOString()]);
        }
        await tx.rows(
          "INSERT INTO wallet_sync (card_token, vendor) VALUES ($1, 'apple') ON CONFLICT DO NOTHING",
          [token],
        );
        return Boolean(result);
      });
    },

    async unregisterWalletDevice(token, deviceId) {
      await db.rows('DELETE FROM wallet_devices WHERE card_token = $1 AND device_id = $2', [token, deviceId]);
    },

    async walletDevices(token) {
      const devices = await db.rows('SELECT device_id, push_token FROM wallet_devices WHERE card_token = $1', [token]);
      return devices.map((device) => ({ deviceId: device.device_id, pushToken: device.push_token }));
    },

    async walletDeviceCards(deviceId) {
      const cards = await db.rows(`SELECT ${walletFields} ${walletTables}
        JOIN wallet_devices ON wallet_devices.card_token = cards.token
        WHERE wallet_devices.device_id = $1
        ORDER BY cards.updated_at, cards.token`, [deviceId]);
      return cards.map((row) => view(row, clock()));
    },

    /** Wechselt ein Zeitfenster der Nähe-Momente, bekommen alle Wallet-Karten des Shops den neuen Text. */
    async nearbyTick() {
      const now = clock();
      const shops = await db.rows("SELECT id, nearby, nearby_window FROM shops WHERE active AND (nearby->>'enabled')::boolean IS TRUE OR nearby_window <> ''");
      for (const shop of shops) {
        const key = windowKey(shop.nearby, now);
        if (key === shop.nearby_window) continue;
        await db.tx(async (tx) => {
          await tx.rows('UPDATE shops SET nearby_window = $2 WHERE id = $1', [shop.id, key]);
          await bumpShop(tx, shop.id, now);
        });
      }
    },

    async expireRanks() {
      const now = clock();
      const batch = await db.rows(
        'SELECT id, shop_id FROM customers WHERE expiry_at <= $1 ORDER BY expiry_at, id LIMIT 100',
        [now.toISOString()],
      );
      for (const entry of batch) {
        await db.tx(async (tx) => {
          const shop = await requireShop(tx, entry.shop_id, true);
          const customer = await tx.one('SELECT * FROM customers WHERE id = $1 AND shop_id = $2', [entry.id, shop.id]);
          if (customer) await refreshRank(tx, customer, shop, now);
        });
      }
    },
  };
}
