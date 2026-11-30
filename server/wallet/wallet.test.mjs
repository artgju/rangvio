import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync, verify } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import test from 'node:test';
import { inflateRawSync } from 'node:zlib';
import forge from 'node-forge';
import { createWallet } from './index.mjs';

const baseUrl = 'https://example.test';
const card = {
  token: 'private-browser-token', qrCode: 'public-scan-code', serial: 'wallet-serial',
  active: true, revision: 2, shop: { id: 'test-shop', name: 'Teststudio' },
  rank: { name: 'Silber' }, points: 3.5, updatedAt: '2026-01-01T14:00:00.000Z', name: 'Nicht im Wallet',
  benefits: [{ serviceName: 'Bart', percent: 12.5 }],
};

async function request(wallet, path, method = 'GET', body, authorization) {
  const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  req.headers = { authorization };
  req.method = method;
  const res = {
    writeHead(status, headers) { this.status = status; this.headers = headers; return this; },
    end(value) { this.body = value; this.headersSent = true; },
  };
  assert.equal(await wallet.handle(req, res, new URL(path, baseUrl)), true);
  return res;
}

function zipEntries(zip) {
  const entries = {};
  let i = 0;
  while (zip.readUInt32LE(i) === 0x04034b50) {
    const method = zip.readUInt16LE(i + 8);
    const size = zip.readUInt32LE(i + 18);
    const nameSize = zip.readUInt16LE(i + 26);
    const extraSize = zip.readUInt16LE(i + 28);
    const name = zip.toString('utf8', i + 30, i + 30 + nameSize);
    const start = i + 30 + nameSize + extraSize;
    const data = zip.subarray(start, start + size);
    entries[name] = method === 8 ? inflateRawSync(data) : data;
    i = start + size;
  }
  return entries;
}

test('Wallets stay disabled unless enabled on HTTPS with valid credentials', async () => {
  const wallet = createWallet({ core: {}, baseUrl: 'http://localhost', env: {} });
  assert.deepEqual(JSON.parse((await request(wallet, '/api/wallet/status')).body), { apple: false, google: false });
  assert.equal((await request(wallet, '/api/wallet/apple/no-such-card')).status, 503);
  assert.throws(() => createWallet({ core: {}, baseUrl: 'http://localhost', env: { GOOGLE_WALLET_ENABLED: 'true' } }), /HTTPS/);
});

test('Google Wallet creates the approved shop card, signs a restricted save link and refreshes the object', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const calls = [];
  const synced = [];
  let state = card;
  let classStatus = 'UNDER_REVIEW';
  let object;
  const core = {
    walletCard: async () => state,
    walletIssued: async () => {},
    walletSynced: async (_, revision, vendor) => { synced.push([revision, vendor]); },
    walletCandidates: async () => [{ ...state, vendor: 'google' }],
  };
  const respond = (content, status = 200) => Response.json(content, { status });
  const wallet = createWallet({ core, baseUrl, env: {
    GOOGLE_WALLET_ENABLED: 'true', GOOGLE_WALLET_ISSUER_ID: '12345',
    GOOGLE_WALLET_SERVICE_ACCOUNT: JSON.stringify({
      client_email: 'issuer@example.test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    }),
  }, transport: { fetcher: async (input, options) => {
    calls.push([input, options.method]);
    if (input === 'https://oauth2.googleapis.com/token') return respond({ access_token: 'fake', expires_in: 300 });
    assert.equal(options.headers.Authorization, 'Bearer fake');
    if (input.endsWith('loyaltyClass/12345.shop-test-shop')) return respond({ reviewStatus: classStatus });
    if (input.endsWith('loyaltyObject/12345.card-wallet-serial')) {
      if (!object) return respond({ error: 'not found' }, 404);
      object = { ...object, ...JSON.parse(options.body) };
      return respond(object);
    }
    assert.ok(input.endsWith('/loyaltyObject'));
    assert.equal(options.method, 'POST');
    object = JSON.parse(options.body);
    return respond(object);
  } } });
  const path = `/api/wallet/google/${card.token}`;
  assert.equal((await request(wallet, path)).status, 503);
  classStatus = 'APPROVED';
  const saved = await request(wallet, path);
  assert.equal(saved.status, 303);
  assert.equal(saved.headers['Referrer-Policy'], 'no-referrer');
  const [header, claims, signature] = new URL(saved.headers.Location).pathname.split('/').at(-1).split('.');
  const verified = verify('RSA-SHA256', Buffer.from(`${header}.${claims}`), publicKey, Buffer.from(signature, 'base64url'));
  assert.ok(verified);
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url')).payload, { loyaltyObjects: [{ id: object.id }] });
  assert.equal(object.barcode.value, card.qrCode);
  assert.equal(object.heroImage.sourceUri.uri, baseUrl + '/assets/rangvio-wallet-hero.jpg');
  assert.equal(object.loyaltyPoints.balance.string, '3,5');
  assert.equal(object.textModulesData[1].body, 'Bart: 12,5 %');
  assert.equal(object.textModulesData.find(({ id }) => id === 'product-credit').body, 'Vuvu Digitals');
  assert.ok(!JSON.stringify(object).includes(card.token));
  assert.ok(!JSON.stringify(object).includes(card.name));
  state = { ...state, active: false, revision: 3 };
  assert.deepEqual(await wallet.sync(), { updated: 1, failed: 0, skipped: 0 });
  assert.equal(object.state, 'INACTIVE');
  assert.deepEqual(synced, [[2, 'google'], [3, 'google']]);
  assert.equal((await request(wallet, path)).status, 404);
  assert.equal(calls.filter(([url]) => url === 'https://oauth2.googleapis.com/token').length, 1);
});

function signingFixture() {
  const issuerKeys = forge.pki.rsa.generateKeyPair({ bits: 2048 });
  const signerKeys = forge.pki.rsa.generateKeyPair({ bits: 2048 });
  function certificate(keys, cn, serial, issuer) {
    const value = forge.pki.createCertificate();
    value.publicKey = keys.publicKey;
    value.serialNumber = serial;
    value.validity.notBefore = new Date(Date.now() - 60_000);
    value.validity.notAfter = new Date(Date.now() + 600_000);
    value.setSubject([{ name: 'commonName', value: cn }]);
    value.setIssuer(issuer?.subject.attributes ?? value.subject.attributes);
    value.sign(issuerKeys.privateKey, forge.md.sha256.create());
    return value;
  }
  const issuer = certificate(issuerKeys, 'Ephemeral Test CA', '01');
  const signer = certificate(signerKeys, 'Ephemeral Test Signer', '02', issuer);
  return {
    APPLE_PASS_CERT_PEM: forge.pki.certificateToPem(signer),
    APPLE_PASS_KEY_PEM: forge.pki.privateKeyToPem(signerKeys.privateKey),
    APPLE_WWDR_CERT_PEM: forge.pki.certificateToPem(issuer),
  };
}

test('Apple Wallet signs a pass without customer data and handles update registration and revocation', async () => {
    const secret = 'non-production-fixture-secret-for-test';
    const passType = 'pass.test.rangvio';
    const headers = `ApplePass ${createHmac('sha256', secret).update(`rangvio:apple:${card.serial}`).digest('base64url')}`;
    let state = card;
    const registrations = new Map();
    const wallet = createWallet({ core: {
      walletCard: async token => token === card.token ? state : null,
      walletCardBySerial: async serial => serial === card.serial ? state : null,
      walletIssued: async () => {},
      registerWalletDevice: async (token, device) => {
        const created = !registrations.has(device);
        registrations.set(device, token);
        return created;
      },
      unregisterWalletDevice: async (_, device) => registrations.delete(device),
      walletDeviceCards: async device => registrations.has(device) ? [state] : [],
    }, baseUrl, env: {
      APPLE_WALLET_ENABLED: 'true', APPLE_PASS_TYPE_ID: passType, APPLE_TEAM_ID: 'TEST123456',
      APPLE_WALLET_AUTH_SECRET: secret, ...signingFixture(),
    } });
    const issued = await request(wallet, `/api/wallet/apple/${card.token}`);
    assert.equal(issued.status, 200);
    assert.equal(issued.headers['Content-Type'], 'application/vnd.apple.pkpass');
    const bundle = zipEntries(issued.body);
    const pass = JSON.parse(bundle['pass.json']);
    assert.equal(pass.barcodes[0].message, card.qrCode);
    assert.equal(pass.storeCard.secondaryFields[1].value, card.points);
    assert.equal(pass.storeCard.backFields[0].value, 'Bart: 12,5 %');
    assert.equal(pass.storeCard.backFields.find(({ key }) => key === 'product-credit').value, 'Vuvu Digitals');
    assert.ok(!JSON.stringify(pass).includes(card.token));
    assert.ok(!JSON.stringify(pass).includes(card.name));
    assert.ok(JSON.parse(bundle['manifest.json'])['icon.png']);
    for (const [file, width] of [['strip.png', 375], ['strip@2x.png', 750], ['strip@3x.png', 1125]]) {
      assert.equal(bundle[file].readUInt32BE(16), width);
    }
    assert.ok(bundle.signature.length > 200);
    const listing = `/api/wallet/apple/v1/devices/test-device/registrations/${passType}`;
    const registration = `${listing}/${card.serial}`;
    const push = { pushToken: 'a'.repeat(64) };
    assert.equal((await request(wallet, registration, 'POST', push, 'ApplePass wrong')).status, 401);
    assert.equal((await request(wallet, registration, 'POST', push, headers)).status, 201);
    assert.equal((await request(wallet, registration, 'POST', push, headers)).status, 200);
    const list = JSON.parse((await request(wallet, listing)).body);
    assert.deepEqual(list.serialNumbers, [card.serial]);
    assert.equal((await request(wallet, `${listing}?passesUpdatedSince=${list.lastUpdated}`)).status, 204);
    state = { ...state, active: false, revision: 3 };
    assert.equal((await request(wallet, `${listing}?passesUpdatedSince=${list.lastUpdated}`)).status, 200);
    const updated = await request(wallet, `/api/wallet/apple/v1/passes/${passType}/${card.serial}`, 'GET', undefined, headers);
    const revoked = JSON.parse(zipEntries(updated.body)['pass.json']);
    assert.equal(revoked.voided, true);
    assert.equal(revoked.barcodes, undefined);
    assert.equal((await request(wallet, registration, 'DELETE', undefined, headers)).status, 200);
    assert.equal((await request(wallet, listing)).status, 204);
});

test('Apple Wallet queues APNs retries and removes invalid device registrations', async () => {
  const sent = [];
  const removed = [];
  const synced = [];
  const failed = [];
  let response = 503;
  const connection = new EventEmitter();
  connection.setTimeout = () => {};
  connection.request = headers => {
    const stream = new EventEmitter();
    stream.setTimeout = () => {};
    stream.setEncoding = () => {};
    stream.end = data => {
      sent.push({ headers, data });
      queueMicrotask(() => {
        const invalid = headers[':path'].endsWith('b'.repeat(64));
        stream.emit('response', { ':status': invalid ? 410 : response });
        if (invalid) stream.emit('data', '{"reason":"Unregistered"}');
        stream.emit('end');
      });
    };
    return stream;
  };
  const core = {
    walletCandidates: async (vendors) => {
      assert.deepEqual(vendors, ['apple']);
      return [{ ...card, vendor: 'apple' }];
    },
    walletDevices: async () => [
      { deviceId: 'device-a', pushToken: 'a'.repeat(64) },
      ...(removed.length ? [] : [{ deviceId: 'device-b', pushToken: 'b'.repeat(64) }]),
    ],
    unregisterWalletDevice: async (_, id) => removed.push(id),
    walletSynced: async (_, revision) => synced.push(revision),
    walletFailed: async (token, revision, vendor) => failed.push({ token, revision, vendor }),
  };
  const passType = 'pass.test.rangvio';
  const wallet = createWallet({ core, baseUrl, env: {
    APPLE_WALLET_ENABLED: 'true', APPLE_PASS_TYPE_ID: passType, APPLE_TEAM_ID: 'TEST123456',
    APPLE_WALLET_AUTH_SECRET: 'non-production-fixture-secret-for-test', ...signingFixture(),
  }, transport: { connectPush: url => {
    assert.equal(url, 'https://api.push.apple.com');
    return connection;
  } } });
  assert.deepEqual(await wallet.sync(), { updated: 0, failed: 1, skipped: 0 });
  assert.deepEqual(removed, ['device-b']);
  assert.deepEqual(synced, []);
  assert.deepEqual(failed, [{ token: card.token, revision: card.revision, vendor: 'apple' }]);
  response = 200;
  assert.deepEqual(await wallet.sync(), { updated: 1, failed: 0, skipped: 0 });
  assert.deepEqual(synced, [card.revision]);
  assert.equal(sent[0].headers['apns-topic'], passType);
  assert.equal(sent[0].headers['apns-priority'], '5');
  assert.equal(sent[0].data, '{}');
});
