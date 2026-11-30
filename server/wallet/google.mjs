import { createPrivateKey, sign } from 'node:crypto';

const tokenUrl = 'https://oauth2.googleapis.com/token';
const walletUrl = 'https://walletobjects.googleapis.com/walletobjects/v1/';

export function createGoogle({ issuerId, serviceAccount, origin, fetcher = fetch }) {
  if (!/^\d+$/.test(issuerId) || !serviceAccount?.client_email || !serviceAccount.private_key) {
    throw new Error('Ungültige Google-Wallet-Konfiguration.');
  }
  const key = createPrivateKey(serviceAccount.private_key);
  if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) {
    throw new Error('Google Wallet benötigt einen RSA-Schlüssel mit mindestens 2048 Bit.');
  }
  let credential;
  let refresh;

  function jwt(claims) {
    const header = { typ: 'JWT', alg: 'RS256', kid: serviceAccount.private_key_id };
    const encode = data => Buffer.from(JSON.stringify(data)).toString('base64url');
    const input = `${encode(header)}.${encode(claims)}`;
    return `${input}.${sign('RSA-SHA256', Buffer.from(input), key).toString('base64url')}`;
  }

  async function accessToken() {
    if (credential && credential.expiresAt > Date.now() + 60_000) return credential.token;
    if (!refresh) {
      refresh = (async () => {
        const now = Math.floor(Date.now() / 1000);
        const body = new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion: jwt({
            iss: serviceAccount.client_email,
            scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
            aud: tokenUrl,
            iat: now,
            exp: now + 300,
          }),
        });
        const response = await fetcher(tokenUrl, {
          method: 'POST', body, signal: AbortSignal.timeout(8_000), redirect: 'error',
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw new Error(`Google Wallet OAuth HTTP ${response.status}`);
        }
        const { access_token: token, expires_in: expiresIn } = await response.json();
        if (typeof token !== 'string' || !token || !Number.isFinite(expiresIn)) {
          throw new Error('Google Wallet OAuth lieferte keine gültige Anmeldeinformation.');
        }
        credential = { token, expiresAt: Date.now() + expiresIn * 1000 };
        return token;
      })().finally(() => { refresh = undefined; });
    }
    return refresh;
  }

  async function api(path, method, body) {
    const response = await fetcher(`${walletUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${await accessToken()}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 401) credential = undefined;
    return response;
  }

  function classId(card) {
    return `${issuerId}.shop-${card.shop.id}`;
  }

  function objectId(card) {
    return `${issuerId}.card-${card.serial}`;
  }

  async function requireApprovedClass(card) {
    const id = classId(card);
    let result = await api(`loyaltyClass/${id}`, 'GET');
    if (result.status === 404) {
      await result.body?.cancel();
      result = await api('loyaltyClass', 'POST', {
        id,
        issuerName: 'Rangvio',
        programName: `${card.shop.name} Treuekarte`,
        programLogo: {
          sourceUri: { uri: `${origin}/api/wallet/logo.png` },
          contentDescription: { defaultValue: { language: 'de-DE', value: 'Rangvio' } },
        },
        reviewStatus: 'UNDER_REVIEW',
        multipleDevicesAndHoldersAllowedStatus: 'ONE_USER_ALL_DEVICES',
        hexBackgroundColor: '#161915',
      });
      if (result.status === 409) {
        await result.body?.cancel();
        result = await api(`loyaltyClass/${id}`, 'GET');
      }
    }
    if (!result.ok) {
      await result.body?.cancel();
      throw new Error(`Google Wallet Treueprogramm HTTP ${result.status}`);
    }
    if (String((await result.json()).reviewStatus).toUpperCase() !== 'APPROVED') {
      throw new WalletReviewPending();
    }
  }

  function objectData(card) {
    const credit = { id: 'product-credit', header: 'Entwickelt von', body: 'Vuvu Digitals' };
    if (!card.active) {
      return {
        state: 'INACTIVE',
        textModulesData: [{ id: 'card-status', header: 'Status', body: 'Diese Karte ist nicht aktiv.' }, credit],
      };
    }
    const format = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
    const details = [{ id: 'rank', header: 'Rang', body: card.rank.name }];
    const benefits = card.benefits ?? [];
    if (benefits.length) {
      const text = benefits.map(({ serviceName, percent }) => `${serviceName}: ${format.format(percent)} %`).join('\n');
      const body = text.length > 480 ? `${text.slice(0, 450).split('\n').slice(0, -1).join('\n')}\nWeitere Rabatte im Rangvio-Shop.` : text;
      details.push({ id: 'discounts', header: 'Deine Rabatte', body });
    }
    return {
      state: 'ACTIVE',
      heroImage: {
        sourceUri: { uri: `${origin}/assets/rangvio-wallet-hero.jpg` },
        contentDescription: { defaultValue: { language: 'de-DE', value: 'Rangvio-Kartenmotiv mit silbernem Scherkopf' } },
      },
      barcode: { type: 'QR_CODE', value: card.qrCode, alternateText: card.qrCode },
      loyaltyPoints: { label: 'Punkte', balance: { string: format.format(card.points) } },
      textModulesData: [...details, credit],
    };
  }

  async function patchObject(card) {
    const result = await api(`loyaltyObject/${objectId(card)}`, 'PATCH', objectData(card));
    await result.body?.cancel();
    if (result.status === 404) return false;
    if (!result.ok) throw new Error(`Google Wallet Kartenaktualisierung HTTP ${result.status}`);
    return true;
  }

  return {
    async saveUrl(card) {
      await requireApprovedClass(card);
      const id = objectId(card);
      if (!(await patchObject(card))) {
        const result = await api('loyaltyObject', 'POST', {
          ...objectData(card), id, classId: classId(card),
        });
        await result.body?.cancel();
        if (!result.ok && result.status !== 409) {
          throw new Error(`Google Wallet Kartenausgabe HTTP ${result.status}`);
        }
      }
      const claim = {
        iss: serviceAccount.client_email,
        aud: 'google',
        typ: 'savetowallet',
        iat: Math.floor(Date.now() / 1000),
        origins: [origin],
        payload: { loyaltyObjects: [{ id }] },
      };
      return `https://pay.google.com/gp/v/save/${jwt(claim)}`;
    },
    patchObject,
  };
}

export class WalletReviewPending extends Error {}
