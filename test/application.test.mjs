import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { start } from '../server/index.mjs';

test('Rangvio serves the browser app and the full shop and card workflow', async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'rangvio-test-'));
  let instance;
  const probe = new URL('../dist/assets/test-probe.mp4', import.meta.url);
  await mkdir(new URL('../dist/assets/', import.meta.url), { recursive: true });
  await copyFile(new URL('./fixtures/probe.mp4', import.meta.url), probe);
  t.after(async () => {
    await instance?.close();
    await rm(dataDir, { recursive: true, force: true });
    await rm(probe, { force: true });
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
  await t.test('Videos support playback probes, seeking, and partial downloads', async () => {
    const url = `${base}/assets/test-probe.mp4`;
    const full = await fetch(url);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get('content-type'), 'video/mp4');
    assert.equal(full.headers.get('accept-ranges'), 'bytes');
    assert.equal(full.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
    const bytes = Buffer.from(await full.arrayBuffer());
    const size = bytes.length;
    assert.equal(bytes.toString('ascii', 4, 8), 'ftyp');
    assert.equal(full.headers.get('content-length'), String(size));
    const head = await fetch(url, { method: 'HEAD', headers: { range: 'bytes=0-1' } });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String(size));
    assert.equal(await head.text(), '');
    for (const [range, start, end] of [
      ['bytes=0-1', 0, 1],
      [`bytes=${size - 9}-`, size - 9, size - 1],
      ['bytes=-23', size - 23, size - 1],
      [`bytes=${size - 2}-${size + 10}`, size - 2, size - 1],
    ]) {
      const partial = await fetch(url, { headers: { range } });
      assert.equal(partial.status, 206);
      assert.equal(partial.headers.get('content-range'), `bytes ${start}-${end}/${size}`);
      assert.equal(partial.headers.get('content-length'), String(end - start + 1));
      assert.deepEqual(Buffer.from(await partial.arrayBuffer()), bytes.subarray(start, end + 1));
    }
    const unsatisfiable = await fetch(url, { headers: { range: `bytes=${size}-` } });
    assert.equal(unsatisfiable.status, 416);
    assert.equal(unsatisfiable.headers.get('content-range'), `bytes */${size}`);
    assert.equal(await unsatisfiable.text(), '');
    assert.equal((await fetch(`${base}/assets/missing-video.mp4`)).status, 404);
  });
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
  const cafe = (await json('/api/shops', { method: 'POST', cookie: admin, expected: 201, body: {
    slug: 'cafe-ecke', name: 'Café Ecke', tier: 'standard', industry: 'cafe',
  } })).payload.shop;
  assert.equal(cafe.services[0].name, 'Kaffee');
  assert.ok(cafe.ranks.some((rank) => Number(rank.discounts.coffee) > 0));
  await json('/api/shops', { method: 'POST', cookie: admin, expected: 400, body: {
    slug: 'falsche-branche', name: 'Falsch', tier: 'standard', industry: 'toString',
  } });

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
  const publicView = (await json(oldCardUrl)).payload.card;
  assert.equal(publicView.revision, booked.card.revision);
  assert.equal(publicView.activity.visits, 1);
  assert.deepEqual(publicView.activity.recent[0].services, [selection.name]);
  assert.equal(publicView.ladder.length, shop.ranks.length);
  assert.equal(publicView.ladder[publicView.rankIndex].name, publicView.rank.name);
  assert.equal((await json(`${shopApi}/scan`, { method: 'POST', cookie: barberA, body: scan })).payload.card.activity.visits, 1);
  await json(`${shopApi}/insights`, { cookie: barberA, expected: 403 });
  await json(`${shopApi}/insights`, { cookie: barberB, expected: 403 });
  const top = shop.ranks.at(-2);
  const reset = (await json(`${shopApi}/demo-rank`, { method: 'POST', cookie: barberA, body: { ...scan, rankId: top.id, nearUp: true } })).payload.card;
  assert.equal(reset.rank.name, top.name);
  assert.ok(reset.points > 0 && reset.points < top.pointsRequired);
  await json(`${shopApi}/demo-rank`, { method: 'POST', cookie: barberB, body: { ...scan, rankId: top.id }, expected: 403 });
  const { insights } = (await json(`${shopApi}/insights?days=7`, { cookie: admin })).payload;
  assert.equal(insights.period, 7);
  assert.ok(insights.kpis.members >= 2);
  assert.ok(insights.kpis.visits >= 2);
  assert.equal(insights.series.length, 7);
  assert.equal(insights.series.reduce((sum, day) => sum + day.visits, 0), insights.kpis.visits);
  assert.equal(insights.heatmap.flat().reduce((sum, count) => sum + count, 0), insights.kpis.visits);
  assert.equal(insights.ranks.reduce((sum, rank) => sum + rank.members, 0), insights.kpis.members);
  assert.equal(insights.funnel[0].reached, insights.kpis.members);
  assert.ok(insights.topServices.some((service) => service.name === selection.name));
  assert.ok(insights.team.length >= 1);
  assert.equal(insights.recent[0].name, customer.name);

  const wallet = (await json('/api/public/cards', { method: 'POST', body: { tokens: [card.token, otherDemo.token] } })).payload.cards;
  assert.equal(wallet.length, 2);
  assert.deepEqual(wallet.map((entry) => entry.shopSlug).sort(), [shop.slug, other.slug].sort());
  await json('/api/public/cards', { method: 'POST', body: { tokens: ['nope'] }, expected: 400 });

  const nearby = { enabled: true, radius: 500, locations: [{ label: 'Laden', latitude: 52.52, longitude: 13.405 }], windows: [{ label: 'Ruhige Stunde', days: [1, 2, 3, 4, 5, 6, 7], from: '00:00', to: '23:59', text: 'Heute ruhig bei {shop}, {vorname}.' }] };
  await json(`${shopApi}/nearby`, { method: 'PUT', cookie: barberA, body: nearby, expected: 403 });
  await json(`${shopApi}/nearby`, { method: 'PUT', cookie: admin, body: { ...nearby, radius: 5000 }, expected: 400 });
  const saved = (await json(`${shopApi}/nearby`, { method: 'PUT', cookie: admin, body: nearby })).payload.shop;
  assert.equal(saved.nearby.radius, 500);
  assert.equal(saved.nearby.windows[0].from, '00:00');

  const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await json(`${shopApi}/brand`, { method: 'PUT', cookie: admin, body: { logo: pixel }, expected: 403 });
  const premiumApi = `/api/shops/${other.id}`;
  await json(`${premiumApi}/brand`, { method: 'PUT', cookie: admin, body: { logo: 'data:image/png;base64,AAAA' }, expected: 400 });
  const branded = (await json(`${premiumApi}/brand`, { method: 'PUT', cookie: admin, body: { logo: pixel, style: 'emboss', scale: 1.2 } })).payload.shop;
  assert.equal(branded.brandSettings.style, 'emboss');
  assert.match(branded.brand.logoUrl, /^\/api\/public\/brand\/.+\.png$/);
  const logo = await fetch(base + branded.brand.logoUrl);
  assert.equal(logo.status, 200);
  assert.equal(logo.headers.get('content-type'), 'image/png');
  assert.equal((await json(`/api/public/cards/${otherDemo.token}`)).payload.card.brand.logoUrl, branded.brand.logoUrl);
  const recovery = await json(`${shopApi}/recover`, { method: 'POST', cookie: barberA, body: { ...customer, verified: true }, expected: [200, 201] });
  const replacement = recovery.payload.card;
  assert.notEqual(replacement.token, card.token);
  assert.notEqual(replacement.qrCode, card.qrCode);
  assert.equal(replacement.points, reset.points);
  await json(oldCardUrl, { expected: [404, 410] });
  await json(`${shopApi}/scan`, { method: 'POST', cookie: barberA, body: scan, expected: [404, 410] });
});
