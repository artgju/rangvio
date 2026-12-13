import { createHmac, createPrivateKey, timingSafeEqual, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { connect, constants } from 'node:http2';
import { createSecureContext } from 'node:tls';
import { PKPass } from 'passkit-generator';

export function createApple({ passType, team, cert, key, wwdr, passphrase, secret, origin, connectPush = connect }) {
  const privateKey = createPrivateKey({ key, passphrase });
  const certificate = new X509Certificate(cert);
  const issuer = new X509Certificate(wwdr);
  if (!certificate.checkPrivateKey(privateKey) || !certificate.verify(issuer.publicKey)) {
    throw new Error('Apple Wallet Zertifikatskette oder Signaturschlüssel ist ungültig.');
  }
  if (Date.parse(certificate.validFrom) > Date.now() || Date.parse(certificate.validTo) < Date.now()) {
    throw new Error('Apple Wallet Zertifikat ist derzeit ungültig.');
  }
  if (!/^pass\.[a-zA-Z0-9.-]+$/.test(passType) || !/^[A-Z0-9]{10}$/.test(team) || !/^[\w-]{32,}$/.test(secret)) {
    throw new Error('Apple Wallet benötigt gültige Ausstellerdaten und ein zufälliges Authentifizierungsgeheimnis.');
  }
  const signing = { wwdr, signerCert: cert, signerKey: key, signerKeyPassphrase: passphrase };
  const secureContext = createSecureContext({ cert: `${cert.trim()}\n${wwdr.trim()}`, key, passphrase });
  const imageFiles = ['icon.png', 'icon@2x.png', 'icon@3x.png', 'strip.png', 'strip@2x.png', 'strip@3x.png'];
  const assets = Object.fromEntries(imageFiles.map(name => [
    name, readFileSync(new URL(`./assets/${name}`, import.meta.url)),
  ]));
  let pushConnection;

  const authToken = serial => createHmac('sha256', secret).update(`rangvio:apple:${serial}`).digest('base64url');

  function encode(card) {
    const files = card.logo
      ? { ...assets, 'logo.png': card.logo, 'logo@2x.png': card.logo, 'logo@3x.png': card.logo }
      : assets;
    const pass = new PKPass(files, signing, {
      formatVersion: 1,
      passTypeIdentifier: passType,
      teamIdentifier: team,
      serialNumber: card.serial,
      organizationName: 'Rangvio',
      ...(card.logo ? {} : { logoText: 'rangvio.' }),
      description: `Rangvio Treuekarte für ${card.shop.name}`,
      foregroundColor: 'rgb(244, 240, 232)',
      backgroundColor: 'rgb(13, 12, 15)',
      labelColor: 'rgb(214, 185, 140)',
      ...(card.nearby ? { maxDistance: card.nearby.radius } : {}),
      webServiceURL: `${origin}/api/wallet/apple`,
      authenticationToken: authToken(card.serial),
      sharingProhibited: true,
      voided: !card.active,
    });
    pass.type = 'storeCard';
    pass.primaryFields.push({ key: 'shop', label: 'TREUEKARTE', value: card.shop.name });
    if (card.active) {
      pass.secondaryFields.push(
        { key: 'rank', label: 'RANG', value: card.rank.name },
        { key: 'points', label: 'PUNKTE', value: card.points, numberStyle: 'PKNumberStyleDecimal' },
      );
      pass.setBarcodes({
        format: 'PKBarcodeFormatQR', message: card.qrCode,
        messageEncoding: 'iso-8859-1', altText: card.qrCode,
      });
      if (card.nearby) {
        pass.setLocations(...card.nearby.locations.map(({ latitude, longitude }) => ({ latitude, longitude, relevantText: card.nearby.text })));
      }
      if (card.expiryAt) {
        pass.backFields.push({ key: 'rankExpiry', label: 'Rang gültig bis', value: new Date(card.expiryAt).toISOString(), dateStyle: 'PKDateStyleMedium' });
      }
      const benefits = card.benefits ?? [];
      if (benefits.length) {
        const format = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
        const discounts = benefits.map(({ serviceName, percent }) => `${serviceName}: ${format.format(percent)} %`);
        pass.backFields.push({ key: 'discounts', label: 'Deine Rabatte', value: discounts.join('\n') });
      }
    } else {
      pass.secondaryFields.push({ key: 'state', label: 'STATUS', value: 'Karte nicht aktiv' });
    }
    pass.backFields.push({ key: 'product-credit', label: 'Entwickelt von', value: 'Vuvu Digitals' });
    return pass.getAsBuffer();
  }

  function authorized(header, serial) {
    if (typeof header !== 'string') return false;
    const expected = Buffer.from(`ApplePass ${authToken(serial)}`);
    const received = Buffer.from(header);
    return received.length === expected.length && timingSafeEqual(received, expected);
  }

  function push(pushToken) {
    if (!pushConnection || pushConnection.destroyed || pushConnection.closed) {
      pushConnection = connectPush('https://api.push.apple.com', { secureContext });
      const connection = pushConnection;
      connection.setTimeout(30_000, () => connection.close());
      connection.on('error', () => connection.destroy());
    }
    return new Promise((resolve, reject) => {
      let status;
      let body = '';
      const request = pushConnection.request({
        ':method': 'POST',
        ':path': `/3/device/${encodeURIComponent(pushToken)}`,
        'apns-topic': passType,
        'apns-push-type': 'background',
        'apns-priority': '5',
        'content-type': 'application/json',
      });
      request.setTimeout(8_000, () => {
        request.close(constants.NGHTTP2_CANCEL);
        reject(new Error('Apple Wallet APNs Zeitüberschreitung'));
      });
      request.setEncoding('utf8');
      request.on('response', headers => { status = headers[':status']; });
      request.on('data', chunk => { body += chunk; });
      request.on('error', reject);
      request.on('end', () => {
        if (status === 200) return resolve(true);
        let reason;
        try { reason = JSON.parse(body).reason; } catch { /* APNs may return an empty body. */ }
        if ((status === 410 && reason === 'Unregistered') || (status === 400 && reason === 'BadDeviceToken')) {
          return resolve(false);
        }
        reject(new Error(`Apple Wallet APNs HTTP ${status || 'unbekannt'}`));
      });
      request.end('{}');
    });
  }

  return { encode, authorized, push, passType };
}
