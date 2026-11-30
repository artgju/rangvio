import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createApple } from './apple.mjs';
import { createGoogle, WalletReviewPending } from './google.mjs';

const applePath = '/api/wallet/apple';
const googlePath = '/api/wallet/google';
const component = /^[a-zA-Z0-9_.-]{1,160}$/;
const publicLogo = readFileSync(new URL('./assets/logo.png', import.meta.url));

function empty(res, status, headers) {
  res.writeHead(status, { 'Cache-Control': 'no-store', ...headers }).end();
}

function json(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  }).end(JSON.stringify(body));
}

function issueError(req, res, status, message, token) {
  if (!req.headers.accept?.includes('text/html')) return json(res, status, { error: message });
  const destination = component.test(token ?? '') ? `/c/${encodeURIComponent(token)}` : '/';
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  }).end(`<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Treuekarte | Rangvio</title><style>
    body{margin:0;padding:1.5rem;background:#f3f5fc;color:#172039;font:1rem/1.55 system-ui,sans-serif}
    main{padding:2rem;max-width:25rem;margin:min(12vh,5rem) auto;background:white;border:1px solid #dce2f1;border-radius:1.2rem}
    strong,a{color:#2547da}h1{margin:.5rem 0;font-size:1.45rem}a{display:inline-block;margin-top:.5rem;font-weight:600}
    </style></head><body><main><strong>rangvio.</strong><h1>Deine Treuekarte</h1><p>${message}</p><a href="${destination}">Zurück zu Rangvio</a></main></body></html>`);
}

function sendPass(res, binary, when) {
  res.writeHead(200, {
    'Content-Type': 'application/vnd.apple.pkpass',
    'Content-Disposition': 'attachment; filename="Rangvio-Treuekarte.pkpass"',
    'Content-Length': binary.length,
    'Cache-Control': 'private, no-store',
    'Last-Modified': new Date(when).toUTCString(),
  }).end(binary);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 4096) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return null; }
}

function providers(env, origin, transport) {
  if (env.APPLE_WALLET_ENABLED !== 'true' && env.GOOGLE_WALLET_ENABLED !== 'true') return {};
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Wallet benötigt eine öffentliche HTTPS-Webadresse als Basis-URL.');
  }
  const result = {};
  if (env.APPLE_WALLET_ENABLED === 'true') {
    const pem = name => env[name]?.replaceAll('\\n', '\n');
    result.apple = createApple({
      passType: env.APPLE_PASS_TYPE_ID,
      team: env.APPLE_TEAM_ID,
      cert: pem('APPLE_PASS_CERT_PEM'),
      key: pem('APPLE_PASS_KEY_PEM'),
      wwdr: pem('APPLE_WWDR_CERT_PEM'),
      passphrase: env.APPLE_PASS_KEY_PASSPHRASE,
      secret: env.APPLE_WALLET_AUTH_SECRET,
      origin: url.origin,
      connectPush: transport?.connectPush,
    });
  }
  if (env.GOOGLE_WALLET_ENABLED === 'true') {
    let serviceAccount;
    try { serviceAccount = JSON.parse(env.GOOGLE_WALLET_SERVICE_ACCOUNT ?? '{}'); } catch {
      throw new Error('GOOGLE_WALLET_SERVICE_ACCOUNT ist kein gültiges JSON.');
    }
    result.google = createGoogle({
      issuerId: env.GOOGLE_WALLET_ISSUER_ID,
      serviceAccount,
      origin: url.origin,
      fetcher: transport?.fetcher,
    });
  }
  return result;
}

export function createWallet({ core, baseUrl, env = process.env, transport }) {
  const { apple, google } = providers(env, baseUrl, transport);
  const googleUpdates = new Map();
  let synchronizing = false;

  function status() {
    return { apple: Boolean(apple), google: Boolean(google) };
  }

  function googleExclusive(token, task) {
    const previous = googleUpdates.get(token) ?? Promise.resolve();
    const next = previous.then(task, task);
    googleUpdates.set(token, next);
    return next.finally(() => {
      if (googleUpdates.get(token) === next) googleUpdates.delete(token);
    });
  }

  async function appleWebService(req, res, path, searchParams) {
    const method = req.method;
    const [resource, first, second, third, fourth] = path;
    if (!apple) return empty(res, 503);
    if (resource === 'log' && method === 'POST' && path.length === 1) {
      req.resume();
      return empty(res, 200);
    }
    if (resource === 'devices' && second === 'registrations' && third === apple.passType) {
      if (path.length === 4 && method === 'GET') {
        const cards = await core.walletDeviceCards(first);
        if (!cards.length) return empty(res, 204);
        const state = cards.map(card => `${card.serial}:${card.revision}`).sort().join('|');
        // Return all registered serials so coincident updates across several shops cannot be missed.
        const lastUpdated = createHash('sha256').update(state).digest('hex');
        if (searchParams.get('passesUpdatedSince') === lastUpdated) return empty(res, 204);
        return json(res, 200, { serialNumbers: cards.map(card => card.serial), lastUpdated });
      }
      if (path.length === 5 && ['POST', 'DELETE'].includes(method)) {
        if (!apple.authorized(req.headers.authorization, fourth)) return empty(res, 401);
        const card = await core.walletCardBySerial(fourth);
        if (!card) return empty(res, 404);
        if (method === 'DELETE') {
          await core.unregisterWalletDevice(card.token, first);
          return empty(res, 200);
        }
        const body = await readJson(req);
        if (!body || typeof body.pushToken !== 'string' || !/^[a-f0-9]{32,512}$/i.test(body.pushToken)) {
          return empty(res, 400);
        }
        await core.walletIssued(card.token, 'apple');
        const created = await core.registerWalletDevice(card.token, first, body.pushToken);
        return empty(res, created ? 201 : 200);
      }
    }
    if (resource === 'passes' && first === apple.passType && path.length === 3 && method === 'GET') {
      if (!apple.authorized(req.headers.authorization, second)) return empty(res, 401);
      const card = await core.walletCardBySerial(second);
      if (!card) return empty(res, 404);
      // The latest pass is safe to resend. A timestamp rounded to seconds could hide rapid updates.
      return sendPass(res, apple.encode(card), card.updatedAt);
    }
    return empty(res, 404);
  }

  async function handle(req, res, url) {
    const pathname = url.pathname;
    if (!pathname.startsWith('/api/wallet/')) return false;
    const [vendor, token, ...extra] = pathname.slice('/api/wallet/'.length).split('/');
    try {
      if (pathname === '/api/wallet/status' && req.method === 'GET') {
        json(res, 200, status());
      } else if (pathname === '/api/wallet/logo.png' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' }).end(publicLogo);
      } else if (pathname.startsWith(`${applePath}/v1/`)) {
        const parts = pathname.slice(`${applePath}/v1/`.length).split('/');
        if (parts.every(part => component.test(part))) await appleWebService(req, res, parts, url.searchParams);
        else empty(res, 404);
      } else {
        if (req.method !== 'GET' || extra.length || !component.test(token ?? '') || !['apple', 'google'].includes(vendor)) {
          empty(res, 404);
        } else if ((vendor === 'apple' && !apple) || (vendor === 'google' && !google)) {
          issueError(req, res, 503, 'Dieses Wallet ist noch nicht eingerichtet.', token);
        } else if (vendor === 'apple') {
          const card = await core.walletCard(token);
          if (!card?.active) issueError(req, res, 404, 'Deine Treuekarte ist nicht mehr verfügbar.', token);
          else sendPass(res, apple.encode(card), card.updatedAt);
        } else if (pathname.startsWith(`${googlePath}/`)) {
          await googleExclusive(token, async () => {
            const card = await core.walletCard(token);
            if (!card?.active) return issueError(req, res, 404, 'Deine Treuekarte ist nicht mehr verfügbar.', token);
            // Enrol before the provider call so a booking or recovery that races this request is not lost.
            await core.walletIssued(token, 'google');
            const destination = await google.saveUrl(card);
            await core.walletSynced(token, card.revision, 'google');
            const current = await core.walletCard(token);
            if (!current?.active) {
              if (current) await google.patchObject(current);
              return issueError(req, res, 404, 'Deine Treuekarte ist nicht mehr verfügbar.', token);
            }
            return empty(res, 303, { Location: destination, 'Referrer-Policy': 'no-referrer' });
          });
        }
      }
    } catch (error) {
      if (res.headersSent) return true;
      if (pathname.startsWith(`${applePath}/v1/`)) {
        empty(res, 500);
      } else if (error instanceof WalletReviewPending) {
        issueError(req, res, 503, 'Dieses Bonusprogramm ist bei Google Wallet noch nicht freigegeben. Du kannst deine Treuekarte im Browser nutzen.', token);
      } else {
        issueError(req, res, 503, 'Das Wallet ist gerade nicht verfügbar. Du kannst deine Treuekarte im Browser nutzen.', token);
      }
    }
    return true;
  }

  async function sync() {
    const summary = { updated: 0, failed: 0, skipped: 0 };
    if (synchronizing || (!apple && !google)) return summary;
    synchronizing = true;
    try {
      const enabledVendors = Object.entries(status()).filter(([, enabled]) => enabled).map(([vendor]) => vendor);
      for (const candidate of await core.walletCandidates(enabledVendors)) {
        const { token, vendor } = candidate;
        let revision = candidate.revision;
        try {
          if (vendor === 'google' && google) {
            await googleExclusive(token, async () => {
              const card = await core.walletCard(token);
              if (!card) return;
              revision = card.revision;
              await google.patchObject(card);
              await core.walletSynced(token, card.revision, vendor);
            });
          } else if (vendor === 'apple' && apple) {
            const devices = await core.walletDevices(token);
            const results = await Promise.allSettled(devices.map(async ({ deviceId, pushToken }) => {
              if (!(await apple.push(pushToken))) await core.unregisterWalletDevice(token, deviceId);
            }));
            if (results.some(result => result.status === 'rejected')) throw new Error('Apple-Push fehlgeschlagen.');
            await core.walletSynced(token, candidate.revision, vendor);
          } else {
            summary.skipped++;
            continue;
          }
          summary.updated++;
        } catch {
          await core.walletFailed(token, revision, vendor);
          summary.failed++;
        }
      }
    } finally {
      synchronizing = false;
    }
    return summary;
  }

  return { handle, status, sync };
}
