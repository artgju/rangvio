import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { openDatabase } from './db.mjs';
import { createCard, createCustomer, createShop, createStaff, audit } from './model.mjs';
import { createOperations } from './operations.mjs';
import { customerPrivacy } from './privacy.mjs';
import { viewShop } from './rules.mjs';
import { createWalletState } from './wallet-state.mjs';

test('Datenschutzvorgang betrifft genau den gewählten Kunden und erhält Buchungen ohne Zugangsdaten', async (t) => {
  const db = await openDatabase({ dataDir: 'memory://' });
  t.after(() => db.close());
  const now = new Date('2026-11-30T10:00:00Z');
  const first = await createShop(db, { slug: 'studio-nord', name: 'Studio Nord', tier: 'premium', active: true, selfManage: false });
  const other = await createShop(db, { slug: 'studio-sued', name: 'Studio Süd', tier: 'standard', active: true, selfManage: false });
  const staff = await createStaff(db, { email: 'muster@rangvio.test', hash: 'test-only', role: 'barber', shopId: first.id });
  const input = { shop: first.slug, name: 'Test Person', street: 'Musterstraße 4' };
  const customer = await createCustomer(db, { ...input, shop: first, now });
  const another = await createCustomer(db, { ...input, shop: other, now });
  const card = await createCard(db, customer.id, now);
  const otherCard = await createCard(db, another.id, now);
  const wallet = createWalletState(db, () => now);
  await wallet.walletIssued(card.token, 'apple');
  await wallet.walletSynced(card.token, card.revision, 'apple');
  await db.rows(
    'INSERT INTO bookings (shop_id, request_id, customer_id, staff_id, qr_code, services, points, previous_rank, rank, booked_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9)',
    [first.id, randomUUID(), customer.id, staff.id, card.qr_code, JSON.stringify([{ id: 'haircut', name: 'Haarschnitt', points: 300, discount: 0 }]), 300, 'Member', now.toISOString()],
  );
  await audit(db, { shopId: first.id, userId: staff.id, event: 'card.reissued', customerId: customer.id, now });

  const preview = await customerPrivacy(db, input);
  assert.deepEqual(preview, { shop: 'studio-nord', visits: 1, activeCards: 1, changed: false });
  const data = await customerPrivacy(db, input, { mode: 'export' });
  assert.equal(data.customer.street, input.street);
  assert.equal(data.bookings[0].points, 3);
  assert.equal(data.recoveries.length, 1);
  for (const secret of [card.token, card.qr_code, card.serial, staff.email]) {
    assert.equal(JSON.stringify(data).includes(secret), false);
  }
  await assert.rejects(customerPrivacy(db, { ...input, street: 'Musterstraße 14' }, { mode: 'anonymize', now }), /Übereinstimmung/u);
  assert.equal((await wallet.walletCard(card.token)).active, true);
  assert.equal((await customerPrivacy(db, input, { mode: 'anonymize', now })).changed, true);
  await assert.rejects(customerPrivacy(db, input), /Übereinstimmung/u);
  assert.equal((await wallet.walletCard(otherCard.token)).active, true);
  assert.equal((await wallet.walletCard(card.token)).active, false);
  assert.equal((await wallet.walletCandidates())[0].token, card.token);
  const retained = await db.one('SELECT points, qr_code FROM bookings WHERE customer_id = $1', [customer.id]);
  assert.deepEqual(retained, { points: 300, qr_code: '' });
  const event = await db.one("SELECT customer_id, staff_id FROM audit_events WHERE event = 'customer.anonymized'");
  assert.deepEqual(event, { customer_id: null, staff_id: null });
  const admin = await createStaff(db, { email: 'admin@rangvio.test', hash: 'test-only', role: 'admin' });
  const original = viewShop(first);
  const operations = createOperations(db, { clock: () => now, demo: false });
  await operations.program(admin, first.id, { ...original, ranks: original.ranks.slice(1) });
  const revokedPass = await wallet.walletCard(card.token);
  assert.equal(revokedPass.active, false);
  assert.equal(revokedPass.rank.name, original.ranks[1].name);
  assert.equal((await wallet.walletCandidates())[0].active, false);
  assert.equal((await wallet.walletCard(otherCard.token)).rank.name, 'Member');
});
