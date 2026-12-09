import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import pg from 'pg';
import { createCore } from './index.mjs';

const password = 'locally-generated-fixture-password!';
const adminEmail = 'admin@rangvio.test';

async function postgresFixture(url) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const schema = `rangvio_test_${randomUUID().replaceAll('-', '')}`;
  await client.query(`CREATE SCHEMA ${schema}`);
  const scoped = new URL(url);
  scoped.searchParams.set('options', `-c search_path=${schema}`);
  return {
    databaseUrl: scoped.toString(),
    async close() {
      try {
        await client.query(`DROP SCHEMA ${schema} CASCADE`);
      } finally {
        await client.end();
      }
    },
  };
}

async function exercise(t, databaseUrl) {
  const scoped = databaseUrl ? await postgresFixture(databaseUrl) : null;
  if (scoped) t.after(() => scoped.close());
  let time = Date.parse('2026-11-30T10:00:00Z');
  const core = await createCore({
    databaseUrl: scoped?.databaseUrl, dataDir: 'memory://',
    adminEmail, adminPassword: password, now: () => new Date(time),
  });
  t.after(() => core.close());
  const origin = 'http://localhost:4173';
  function client() {
    let cookie = '';
    return async (path, method = 'GET', body, options = {}) => {
      const request = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
      request.method = method;
      request.headers = {
        host: 'localhost:4173',
        ...(cookie ? { cookie } : {}),
        ...(body ? { 'content-type': 'application/json', origin: options.origin ?? origin } : {}),
      };
      request.socket = { remoteAddress: '127.0.0.1' };
      const response = {
        headers: new Map(),
        setHeader(key, value) {
          this.headers.set(key.toLowerCase(), value);
        },
        writeHead(status, headers) {
          this.status = status;
          for (const [key, value] of Object.entries(headers)) this.setHeader(key, value);
          return this;
        },
        end(contents) {
          this.contents = contents;
        },
      };
      assert.equal(await core.handle(request, response, new URL(path, origin)), true);
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) {
        assert.match(setCookie, /HttpOnly; SameSite=Lax/u);
        cookie = setCookie.split(';')[0];
      }
      const json = JSON.parse(response.contents);
      assert.equal(response.status, options.expected ?? 200, `${method} ${path} ${JSON.stringify(json)}`);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      return json;
    };
  }

  const admin = client();
  const owner = client();
  const barber = client();
  const visitor = client();
  assert.equal(Object.hasOwn(await visitor('/api/session'), 'demoCustomerShops'), false);
  await visitor('/api/demo/shops/barbershop-a/card', 'POST', {}, { expected: 404 });
  await visitor('/api/shops', 'GET', undefined, { expected: 401 });
  await admin('/api/session/login', 'POST', { email: adminEmail, password });
  await admin('/api/platform', 'PATCH', { active: false }, { origin: 'https://other.example', expected: 403 });
  const { shop: premium } = await admin('/api/shops', 'POST', { name: 'Studio Nord', slug: 'studio-nord', tier: 'premium' }, { expected: 201 });
  const { shop: standard } = await admin('/api/shops', 'POST', { name: 'Studio Süd', slug: 'studio-sued', tier: 'standard' }, { expected: 201 });
  const a = `/api/shops/${premium.id}`;
  const b = `/api/shops/${standard.id}`;
  const ownerEmail = 'owner@rangvio.test';
  const barberEmail = 'barber@rangvio.test';
  const { user: ownerRecord } = await admin(`${a}/staff`, 'POST', { email: ownerEmail, password, role: 'owner' }, { expected: 201 });
  const { user: barberRecord } = await admin(`${a}/staff`, 'POST', { email: barberEmail, password, role: 'barber' }, { expected: 201 });
  await owner('/api/session/login', 'POST', { email: ownerEmail, password });
  await barber('/api/session/login', 'POST', { email: barberEmail, password });
  assert.deepEqual((await owner('/api/shops')).shops.map((shop) => shop.id), [premium.id]);
  await owner(`${b}/staff`, 'GET', undefined, { expected: 403 });
  await owner(`${a}/staff/${ownerRecord.id}`, 'PATCH', { active: false }, { expected: 403 });

  const program = { services: premium.services, ranks: premium.ranks };
  program.ranks[0].pointsRequired = 4;
  program.ranks[0].discounts.haircut = 12.5;
  program.ranks[1].expiryDays = 1;
  await owner(`${a}/program`, 'PUT', program, { expected: 403 });
  await admin(a, 'PATCH', { selfManage: true });
  await owner(`${a}/program`, 'PUT', program);
  await barber(`${a}/program`, 'PUT', program, { expected: 403 });
  await admin(`${b}/program`, 'PUT', program, { expected: 403 });
  await admin(a, 'PATCH', { tier: 'standard' });
  assert.equal((await owner('/api/shops')).shops[0].ranks[0].pointsRequired, 4);
  await admin(a, 'PATCH', { tier: 'premium' });

  const identity = { name: 'Test Kunde', street: 'Musterweg 17' };
  const { card } = await visitor('/api/public/shops/studio-nord/register', 'POST', identity, { expected: 201 });
  const { card: otherCard } = await visitor('/api/public/shops/studio-sued/register', 'POST', identity, { expected: 201 });
  assert.notEqual(card.token, card.qrCode);
  assert.notEqual(otherCard.qrCode, card.qrCode);
  await barber(`${a}/scan`, 'POST', { qrCode: otherCard.qrCode }, { expected: 404 });
  await barber(`${b}/scan`, 'POST', { qrCode: otherCard.qrCode }, { expected: 403 });
  await visitor('/api/public/shops/studio-nord/register', 'POST', identity, { expected: 409 });
  const staffCard = (await barber(`${a}/scan`, 'POST', { qrCode: card.qrCode })).card;
  assert.equal(Object.hasOwn(staffCard, 'token'), false);
  assert.equal(Object.hasOwn(staffCard, 'street'), false);
  assert.equal(staffCard.rank.discounts.haircut, 12.5);
  const request = { qrCode: card.qrCode, serviceIds: ['haircut', 'beard', 'wash'], requestId: randomUUID() };
  const single = await Promise.all([
    barber(`${a}/visits`, 'POST', request),
    barber(`${a}/visits`, 'POST', request),
  ]);
  assert.deepEqual(single[0], single[1]);
  assert.equal(single[0].booking.pointsEarned, 5.5);
  assert.equal(single[0].booking.services[0].discount, 12.5);
  assert.equal(single[0].card.rank.name, 'Bronze');
  assert.equal(single[0].card.points, 0);
  await barber(`${a}/visits`, 'POST', { ...request, serviceIds: ['wash'] }, { expected: 409 });
  const extra = await barber(`${a}/visits`, 'POST', { ...request, serviceIds: ['wash'], requestId: randomUUID() });
  assert.equal(extra.card.points, 0.5);

  await core.walletIssued(card.token, 'google');
  assert.equal(await core.registerWalletDevice(card.token, 'device-id', 'push-token'), true);
  assert.equal(await core.registerWalletDevice(card.token, 'device-id', 'push-token'), false);
  const pass = (await core.walletDeviceCards('device-id'))[0];
  assert.equal(pass.active, true);
  assert.deepEqual(pass.benefits, [{ serviceName: 'Haarschnitt', percent: 5 }]);
  assert.equal(Object.hasOwn(pass, 'name'), false);
  assert.equal((await core.walletCardBySerial(pass.serial)).token, card.token);
  await core.walletSynced(card.token, pass.revision, 'apple');
  await core.walletSynced(card.token, pass.revision, 'google');
  assert.deepEqual(await core.walletCandidates(), []);

  await barber(`${a}/recover`, 'POST', { ...identity, verified: false }, { expected: 400 });
  const replacement = (await barber(`${a}/recover`, 'POST', { ...identity, verified: true })).card;
  assert.equal(replacement.points, 0.5);
  assert.notEqual(replacement.token, card.token);
  await visitor(`/api/public/cards/${card.token}`, 'GET', undefined, { expected: 404 });
  await barber(`${a}/scan`, 'POST', { qrCode: card.qrCode }, { expected: 404 });
  const revoked = await core.walletCandidates();
  assert.equal(revoked.length, 2);
  for (const previous of revoked) assert.equal(previous.active, false);
  const [appleCandidate] = await core.walletCandidates(['apple']);
  await core.walletFailed(appleCandidate.token, appleCandidate.revision, 'apple');
  assert.deepEqual(await core.walletCandidates(['apple']), []);
  assert.equal((await core.walletCandidates(['google'])).length, 1);

  await owner(`${a}/staff/${barberRecord.id}`, 'PATCH', { active: false });
  await barber(`${a}/scan`, 'POST', { qrCode: replacement.qrCode }, { expected: 401 });
  await barber('/api/session/login', 'POST', { email: barberEmail, password }, { expected: 401 });
  const newPassword = 'replacement-fixture-only-password!';
  await owner(`${a}/staff/${barberRecord.id}`, 'PATCH', { active: true, password: newPassword });
  await barber('/api/session/login', 'POST', { email: barberEmail, password }, { expected: 401 });
  await barber('/api/session/login', 'POST', { email: barberEmail, password: newPassword });
  await admin(a, 'PATCH', { active: false });
  await barber(`${a}/scan`, 'POST', { qrCode: replacement.qrCode }, { expected: 503 });
  assert.equal((await visitor('/api/public/shops/studio-nord')).shop.active, false);
  await admin(a, 'PATCH', { active: true });
  await admin('/api/platform', 'PATCH', { active: false });
  await visitor('/api/public/shops/studio-sued/register', 'POST', { name: 'Anderer Kunde', street: 'Musterweg 1' }, { expected: 503 });
  await admin('/api/platform', 'PATCH', { active: true });

  time += 24 * 60 * 60_000 + 1;
  await core.expireRanks();
  const expired = (await visitor(`/api/public/cards/${replacement.token}`)).card;
  assert.equal(expired.rank.name, 'Member');
  assert.equal(expired.points, 0);
  assert.equal(expired.expiryAt, null);

  const secondId = { name: 'Weitere Person', street: 'Musterweg 43' };
  const second = (await visitor('/api/public/shops/studio-nord/register', 'POST', secondId, { expected: 201 })).card;
  const firstVisit = { qrCode: replacement.qrCode, serviceIds: ['haircut', 'beard'], requestId: randomUUID() };
  await barber('/api/session/login', 'POST', { email: barberEmail, password: newPassword });
  await barber(`${a}/visits`, 'POST', firstVisit);
  time += 60 * 60_000;
  await barber(`${a}/visits`, 'POST', { ...firstVisit, qrCode: second.qrCode, requestId: randomUUID() });
  const oldVisit = { qrCode: second.qrCode, serviceIds: ['wash'], requestId: randomUUID() };
  const originalReceipt = (await barber(`${a}/visits`, 'POST', oldVisit)).booking;
  time += 23 * 60 * 60_000 + 1;
  await admin('/api/session/login', 'POST', { email: adminEmail, password });
  await owner('/api/session/login', 'POST', { email: ownerEmail, password });
  await barber('/api/session/login', 'POST', { email: barberEmail, password: newPassword });

  const current = (await owner('/api/shops')).shops[0];
  const changes = {
    programRevision: current.programRevision,
    services: current.services.filter((item) => item.id !== 'wash'),
    ranks: current.ranks.filter((rank) => rank.id !== 'bronze'),
  };
  const silver = changes.ranks.find((rank) => rank.id === 'silver');
  delete silver.discounts.beard;
  silver.discounts.wash = 25;
  assert.equal((await admin(`${a}/program`, 'PUT', { ...changes, programRevision: undefined }, { expected: 409 })).code, 'program_conflict');
  assert.equal((await owner(`${a}/program`, 'PUT', changes, { expected: 409 })).code, 'rank_replacement_required');
  const invalidMapping = { ...changes, rankReplacements: { bronze: 'unknown' } };
  await owner(`${a}/program`, 'PUT', invalidMapping, { expected: 400 });
  assert.equal((await owner('/api/shops')).shops[0].programRevision, current.programRevision);
  assert.equal((await visitor(`/api/public/cards/${second.token}`)).card.points, 0.5);

  await core.walletIssued(second.token, 'google');
  const originalPass = await core.walletCard(second.token);
  await core.walletSynced(second.token, originalPass.revision, 'google');
  const deletion = { ...changes, rankReplacements: { bronze: 'silver' } };
  const saved = (await owner(`${a}/program`, 'PUT', deletion)).shop;
  assert.notEqual(saved.programRevision, current.programRevision);
  assert.deepEqual(saved.ranks.map((rank) => rank.id), ['member', 'silver', 'gold']);
  assert.deepEqual(saved.services.map((service) => service.id), ['haircut', 'beard']);
  assert.deepEqual(saved.ranks[1].discounts, { haircut: 10 });
  const migrated = (await visitor(`/api/public/cards/${second.token}`)).card;
  assert.equal(migrated.qrCode, second.qrCode);
  assert.equal(migrated.rank.id, 'silver');
  assert.equal(migrated.points, 0);
  assert.equal(migrated.expiryAt, new Date(time + 180 * 86_400_000).toISOString());
  assert.equal((await visitor(`/api/public/cards/${replacement.token}`)).card.rank.id, 'member');
  assert.deepEqual((await visitor(`/api/public/cards/${otherCard.token}`)).card.services, otherCard.services);
  assert.ok((await core.walletCandidates(['google'])).some((entry) => entry.token === second.token && entry.rank.name === 'Silber'));
  assert.deepEqual((await barber(`${a}/visits`, 'POST', oldVisit)).booking, originalReceipt);
  await barber(`${a}/visits`, 'POST', { ...oldVisit, requestId: randomUUID() }, { expected: 409 });
  assert.equal((await admin(`${a}/program`, 'PUT', current, { expected: 409 })).code, 'program_conflict');
  assert.equal((await owner(`${a}/program`, 'PUT', deletion, { expected: 409 })).code, 'program_conflict');
  await owner(`${a}/program`, 'PUT', { ...saved, services: [] }, { expected: 400 });
  await owner(`${a}/program`, 'PUT', { ...saved, ranks: [] }, { expected: 400 });
}

test('Treueprogramm, Rangwechsel, Kartentausch und Berechtigungen im lokalen Datenbankadapter', (t) => exercise(t));
const pgUrl = process.env.RANGVIO_TEST_DATABASE_URL;
test('dieselben Abläufe in PostgreSQL', { skip: !pgUrl }, (t) => exercise(t, pgUrl));
