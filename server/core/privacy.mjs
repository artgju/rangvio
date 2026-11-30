import { randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openDatabase } from './db.mjs';
import { requireShop } from './model.mjs';
import { ApiError, invalid, label, normalized, record } from './rules.mjs';

function iso(value) {
  return value ? new Date(value).toISOString() : null;
}

export async function customerPrivacy(db, payload, { mode = 'preview', now = new Date() } = {}) {
  const input = record(payload);
  if (typeof input.shop !== 'string' || !/^[a-z0-9-]{2,64}$/u.test(input.shop)) invalid('Gib den exakten Linknamen des Shops an.');
  const name = label(input.name, 'Gib den vollständigen Namen an.');
  const street = label(input.street, 'Gib Straße und Hausnummer an.', 120);
  if (!['preview', 'export', 'anonymize'].includes(mode)) invalid('Unbekannte Betriebsart.');

  return db.tx(async (tx) => {
    const shop = await requireShop(tx, input.shop, true, 'slug');
    const customer = await tx.one(
      'SELECT * FROM customers WHERE shop_id = $1 AND name_key = $2 AND street_key = $3 AND anonymized_at IS NULL',
      [shop.id, normalized(name), normalized(street)],
    );
    if (!customer) throw new ApiError(404, 'Keine eindeutige Übereinstimmung in diesem Shop.');
    const { visits } = await tx.one('SELECT count(*) AS visits FROM bookings WHERE shop_id = $1 AND customer_id = $2', [shop.id, customer.id]);
    const { activeCards } = await tx.one(
      'SELECT count(*) AS "activeCards" FROM cards WHERE customer_id = $1 AND revoked_at IS NULL',
      [customer.id],
    );
    const summary = { shop: shop.slug, visits: Number(visits), activeCards: Number(activeCards) };
    if (mode === 'preview') return { ...summary, changed: false };

    if (mode === 'export') {
      const bookings = await tx.rows(
        'SELECT services, points, previous_rank, rank, booked_at FROM bookings WHERE shop_id = $1 AND customer_id = $2 ORDER BY booked_at, request_id',
        [shop.id, customer.id],
      );
      const cards = await tx.rows(
        'SELECT updated_at, revoked_at FROM cards WHERE customer_id = $1 ORDER BY updated_at', [customer.id],
      );
      const recoveries = await tx.rows(
        "SELECT recorded_at FROM audit_events WHERE shop_id = $1 AND customer_id = $2 AND event = 'card.reissued' ORDER BY recorded_at",
        [shop.id, customer.id],
      );
      return {
        ...summary,
        customer: {
          name: customer.name, street: customer.street, points: customer.points / 100,
          rank: shop.program.ranks.find((rank) => rank.id === customer.rank_id).name,
          enteredRankAt: iso(customer.entered_rank_at), expiryAt: iso(customer.expiry_at),
        },
        bookings: bookings.map((booking) => ({
          services: booking.services.map(({ name, points, discount }) => ({ name, points: points / 100, discount: discount / 100 })),
          points: booking.points / 100, previousRank: booking.previous_rank, rank: booking.rank, bookedAt: iso(booking.booked_at),
        })),
        cards: cards.map(({ updated_at, revoked_at }) => ({ updatedAt: iso(updated_at), revokedAt: iso(revoked_at) })),
        recoveries: recoveries.map(({ recorded_at }) => iso(recorded_at)),
      };
    }

    const stamp = now.toISOString();
    const placeholder = `anonymized:${randomUUID()}`;
    await tx.rows(
      "UPDATE customers SET name = 'Anonymisiert', street = '', name_key = $3, street_key = $3, points = 0, expiry_at = NULL, anonymized_at = $4 WHERE shop_id = $1 AND id = $2",
      [shop.id, customer.id, placeholder, stamp],
    );
    await tx.rows(
      'UPDATE cards SET revoked_at = $2, revision = revision + 1, updated_at = $2 WHERE customer_id = $1 AND revoked_at IS NULL',
      [customer.id, stamp],
    );
    await tx.rows("UPDATE bookings SET qr_code = '' WHERE shop_id = $1 AND customer_id = $2", [shop.id, customer.id]);
    await tx.rows('UPDATE audit_events SET customer_id = NULL WHERE shop_id = $1 AND customer_id = $2', [shop.id, customer.id]);
    await tx.rows(
      "INSERT INTO audit_events (id, shop_id, event, recorded_at) VALUES ($1, $2, 'customer.anonymized', $3)",
      [randomUUID(), shop.id, stamp],
    );
    return { ...summary, changed: true };
  });
}

async function stdinJson() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 4096) invalid('Eingabe ist zu groß.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    invalid('Erwartet wird ein JSON-Objekt mit shop, name und street über die Standardeingabe.');
  }
}

async function main() {
  const cli = process.argv.slice(2);
  const mode = cli.includes('--export') ? 'export' : cli.includes('--confirm') ? 'anonymize' : 'preview';
  if (cli.length > 1 || cli.some((arg) => !['--export', '--confirm'].includes(arg))) invalid('Erlaubt sind --export oder --confirm. Ohne Option erfolgt die Vorschau.');
  const payload = await stdinJson();
  const databaseUrl = process.env.DATABASE_URL;
  const dataDir = process.env.RANGVIO_DATA_DIR;
  if (!databaseUrl && (!dataDir || !(await stat(resolve(dataDir, 'PG_VERSION')).catch(() => null))?.isFile())) {
    invalid('Setze DATABASE_URL oder RANGVIO_DATA_DIR für eine vorhandene Datenbank.');
  }
  const db = await openDatabase({ databaseUrl, dataDir, migrate: false });
  try {
    const result = await customerPrivacy(db, payload, { mode });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await db.close();
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(error instanceof ApiError ? error.message : 'Datenschutzvorgang konnte nicht abgeschlossen werden.');
    process.exitCode = 1;
  });
}
