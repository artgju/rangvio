import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { start } from '../server/index.mjs';

test('Rangvio serves the browser app and the full shop and card workflow', async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'rangvio-test-'));
  let instance;
  t.after(async () => {
    await instance?.close();
    await rm(dataDir, { recursive: true, force: true });
  });
  instance = await start({ env: { NODE_ENV: 'test', RANGVIO_DATA_DIR: dataDir }, demo: true, port: 0 });
  const base = `http://127.0.0.1:${instance.server.address().port}`;

  async function json(path, { method = 'GET', body, cookie, expected = 200 } = {}) {
    const headers = cookie ? { cookie } : {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    const payload = await res.json();
    if (Array.isArray(expected)) assert.ok(expected.includes(res.status), `${path}: ${res.status}`);
    else assert.equal(res.status, expected, `${path}: ${JSON.stringify(payload)}`);
    return { payload, cookie: res.headers.get('set-cookie')?.split(';')[0] };
  }

  const page = await fetch(`${base}/s/barbershop-a`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  const html = await page.text();
  assert.match(html, /Rangvio/);
  const bundle = html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
  assert.equal((await fetch(base + bundle)).status, 200);
  assert.deepEqual((await json('/healthz')).payload, { ok: true });
  await json('/api/shops', { expected: 401 });
  const { demoAccounts: originalAccounts } = (await json('/api/session')).payload;
  assert.equal(originalAccounts.length, 5);

  async function logIn(email) {
    const result = await json('/api/session/login', { method: 'POST', body: { email, password: 'Rangvio-Lokal!2026' } });
    assert.ok(result.cookie, 'Employee received a session cookie');
    return result.cookie;
  }

  const admin = await logIn('admin@rangvio.test');
  const barberA = await logIn('barber-a@rangvio.test');
  const barberB = await logIn('barber-b@rangvio.test');
  const { shops } = (await json('/api/shops', { cookie: admin })).payload;
  const shop = shops.find(({ slug }) => slug === 'barbershop-a');
  const other = shops.find(({ slug }) => slug === 'barbershop-b');
  const shopApi = `/api/shops/${shop.id}`;
  const renamedShop = 'Studio Nord';
  await json(shopApi, { method: 'PATCH', cookie: admin, body: { name: renamedShop } });
  await json(`${shopApi}/staff`, {
    method: 'POST', cookie: admin, expected: 201,
    body: { email: 'new-owner@example.test', role: 'owner', password: 'example-password-123' },
  });
  const { demoAccounts, demoCustomerShops } = (await json('/api/session')).payload;
  assert.deepEqual(demoCustomerShops.find(({ slug }) => slug === shop.slug), { slug: shop.slug, name: renamedShop });
  assert.deepEqual(demoAccounts.filter(({ shopName }) => shopName === renamedShop), [
    { email: 'inhaber-a@rangvio.test', role: 'owner', shopName: renamedShop },
    { email: 'barber-a@rangvio.test', role: 'barber', shopName: renamedShop },
  ]);
  assert.deepEqual(demoAccounts.map(({ email }) => email).sort(), originalAccounts.map(({ email }) => email).sort());
  const owner = await logIn('inhaber-a@rangvio.test');
  assert.equal((await json('/api/shops', { cookie: owner })).payload.shops[0].name, renamedShop);
  const signedOut = await json('/api/session/logout', { method: 'POST', cookie: owner, body: {} });
  assert.equal(signedOut.payload.user, null);
  assert.deepEqual(signedOut.payload.demoAccounts, demoAccounts);
  assert.deepEqual(signedOut.payload.demoCustomerShops, demoCustomerShops);

  const customerDemo = '/api/demo/shops/barbershop-a/card';
  const openDemo = (path = customerDemo) => json(path, { method: 'POST', body: {} });
  const [opened, repeated] = await Promise.all([openDemo(), openDemo()]);
  const sample = opened.payload.card;
  assert.equal(opened.cookie, undefined);
  assert.equal(sample.shopName, renamedShop);
  assert.equal(repeated.payload.card.token, sample.token);
  const visitorCard = (await json('/api/public/shops/barbershop-a/register', {
    method: 'POST', body: { name: sample.name, street: 'Musterallee 32' }, expected: 201,
  })).payload.card;
  assert.notEqual(visitorCard.token, sample.token);
  const otherDemo = (await openDemo('/api/demo/shops/barbershop-b/card')).payload.card;
  assert.notEqual(otherDemo.token, sample.token);
  await json(`/api/shops/${other.id}/scan`, { method: 'POST', cookie: barberB, body: { qrCode: sample.qrCode }, expected: 404 });
  const sampleBooking = (await json(`${shopApi}/visits`, {
    method: 'POST', cookie: barberA, body: { qrCode: sample.qrCode, serviceIds: ['haircut'], requestId: randomUUID() },
  })).payload.card;
  assert.ok(sampleBooking.revision > sample.revision);
  assert.equal((await openDemo()).payload.card.points, sampleBooking.points);
  assert.equal((await json(`/api/public/cards/${visitorCard.token}`)).payload.card.points, 0);
  await json(shopApi, { method: 'PATCH', cookie: admin, body: { active: false } });
  assert.ok(!(await json('/api/session')).payload.demoCustomerShops.some(({ slug }) => slug === shop.slug));
  await json(customerDemo, { method: 'POST', body: {}, expected: 503 });
  await json(shopApi, { method: 'PATCH', cookie: admin, body: { active: true } });
  const extra = (await json('/api/shops', { method: 'POST', cookie: admin, expected: 201, body: {
    slug: 'neuer-laden', name: 'Neuer Laden', tier: 'standard',
  } })).payload.shop;
  assert.equal((await json('/api/session')).payload.demoCustomerShops.find(({ slug }) => slug === extra.slug)?.name, extra.name);
  assert.equal((await openDemo('/api/demo/shops/neuer-laden/card')).payload.card.shopName, extra.name);

  const customer = { name: 'Erika Testkunde', street: 'Beispielweg 10' };
  const enroll = '/api/public/shops/barbershop-a/register';
  const { card } = (await json(enroll, { method: 'POST', body: customer, expected: [200, 201] })).payload;
  assert.notEqual(card.token, card.qrCode);
  assert.equal(card.points, 0);
  assert.ok(!JSON.stringify(card).includes(customer.street));
  await json(`/api/shops/${other.id}/scan`, { method: 'POST', cookie: barberB, body: { qrCode: card.qrCode }, expected: [403, 404] });
  const scan = { qrCode: card.qrCode };
  await json(`${shopApi}/scan`, { method: 'POST', cookie: barberA, body: scan });
  const selection = shop.services.find(({ points, active }) => points > 0 && active);
  const visit = { ...scan, serviceIds: [selection.id], requestId: randomUUID() };
  const book = () => json(`${shopApi}/visits`, { method: 'POST', cookie: barberA, body: visit, expected: [200, 201] });
  const booked = (await book()).payload;
  const retry = (await book()).payload;
  assert.equal(retry.card.points, booked.card.points);
  assert.equal(retry.card.revision, booked.card.revision);
  const oldCardUrl = `/api/public/cards/${card.token}`;
  assert.equal((await json(oldCardUrl)).payload.card.revision, booked.card.revision);
  const recovery = await json(`${shopApi}/recover`, { method: 'POST', cookie: barberA, body: { ...customer, verified: true }, expected: [200, 201] });
  const replacement = recovery.payload.card;
  assert.notEqual(replacement.token, card.token);
  assert.notEqual(replacement.qrCode, card.qrCode);
  assert.equal(replacement.points, booked.card.points);
  await json(oldCardUrl, { expected: [404, 410] });
  await json(`${shopApi}/scan`, { method: 'POST', cookie: barberA, body: scan, expected: [404, 410] });
});
