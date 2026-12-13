import { createServer } from 'node:http';
import { open, readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createCore } from './core/index.mjs';
import { createWallet } from './wallet/index.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const contentTypes = {
  '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json',
};

function httpUrl(value, httpsRequired = true) {
  const url = new URL(value);
  const localHttp = !httpsRequired && url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((!localHttp && url.protocol !== 'https:') || url.username || url.password) {
    throw new Error('Bitte eine gültige HTTPS-Adresse ohne Zugangsdaten setzen.');
  }
  return url;
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function sendVideo(req, res, path, cacheControl) {
  const file = await open(path, 'r').catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!file) return sendJson(res, 404, { error: 'Datei nicht gefunden.' });
  try {
    const { size } = await file.stat();
    const range = req.method === 'GET' && !req.headers['if-range']
      && /^bytes=(\d*)-(\d*)$/i.exec(req.headers.range ?? '');
    const headers = { 'Content-Type': contentTypes['.mp4'], 'Cache-Control': cacheControl, 'Accept-Ranges': 'bytes' };
    let start = 0;
    let end = size - 1;
    let status = 200;
    if (range && (range[1] || range[2])) {
      if (range[1]) {
        start = Number(range[1]);
        if (range[2]) end = Math.min(end, Number(range[2]));
      } else {
        start = Math.max(0, size - Number(range[2]));
      }
      if (start > end) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}`, 'Content-Length': 0 });
        return res.end();
      }
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    }
    res.writeHead(status, { ...headers, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD' || !size) return res.end();
    await pipeline(file.createReadStream({ start, end }), res);
  } catch (error) {
    if (!req.aborted && error.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
  } finally {
    await file.close();
  }
}

function setHeaders(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "connect-src 'self'", "object-src 'none'",
    "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
  ].join('; '));
}

export async function start({ env = process.env, demo = false, host, port = Number(env.PORT || 4173) } = {}) {
  const production = env.NODE_ENV === 'production';
  if (production && (demo || !env.DATABASE_URL || !env.PUBLIC_BASE_URL)) {
    throw new Error('Im Produktivbetrieb sind DATABASE_URL und PUBLIC_BASE_URL erforderlich.');
  }
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Ungültiger PORT.');
  const base = httpUrl(env.PUBLIC_BASE_URL || `http://127.0.0.1:${port || 4173}`, production);
  if (base.pathname !== '/' || base.hash || base.search) throw new Error('PUBLIC_BASE_URL muss eine reine Basisadresse sein.');
  const site = {
    privacyUrl: env.PRIVACY_URL ? httpUrl(env.PRIVACY_URL).href : null,
    imprintUrl: env.IMPRINT_URL ? httpUrl(env.IMPRINT_URL).href : null,
    pilotContactUrl: env.PILOT_CONTACT_URL ? httpUrl(env.PILOT_CONTACT_URL).href : null,
    pilotContactEmail: /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(env.PILOT_CONTACT_EMAIL ?? '') ? env.PILOT_CONTACT_EMAIL : null,
    demo,
  };
  const dist = resolve(project, 'dist');
  const index = await readFile(resolve(dist, 'index.html'));
  const appleBadge = production && env.RENDER === 'true' && env.APPLE_WALLET_ENABLED === 'true'
    ? await readFile('/etc/secrets/apple-wallet-de-v1.svg').catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    })
    : null;
  const core = await createCore({
    databaseUrl: env.DATABASE_URL,
    dataDir: env.RANGVIO_DATA_DIR || resolve(project, '.data', demo ? 'demo' : 'local'),
    demo,
    adminEmail: env.RANGVIO_ADMIN_EMAIL,
    adminPassword: env.RANGVIO_ADMIN_PASSWORD,
    publicOrigin: base.origin,
    trustProxy: production && env.RENDER === 'true',
  });
  let wallet;
  try {
    wallet = await createWallet({ core, baseUrl: base.origin, env });
  } catch (error) {
    await core.close();
    throw error;
  }

  const server = createServer({ requestTimeout: 30_000, headersTimeout: 15_000 }, async (req, res) => {
    setHeaders(res);
    if (production) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    try {
      const url = new URL(req.url, base);
      if (!req.url?.startsWith('/') || req.url.startsWith('//') || url.origin !== base.origin) {
        return sendJson(res, 400, { error: 'Ungültige Anfrage.' });
      }
      const { pathname } = url;
      const read = req.method === 'GET' || req.method === 'HEAD';
      if (read && pathname === '/healthz') {
        if (core.ping) await core.ping();
        return sendJson(res, 200, { ok: true });
      }
      if (production && read && !pathname.startsWith('/api/') && req.headers.host?.toLowerCase() !== base.host) {
        res.writeHead(308, { Location: url.href });
        return res.end();
      }
      if (read && pathname === '/api/site') return sendJson(res, 200, site);
      if (await wallet.handle(req, res, url)) return;
      if (pathname.startsWith('/api/')) {
        if (await core.handle(req, res, url)) return;
        return sendJson(res, 404, { error: 'Diese Funktion wurde nicht gefunden.' });
      }
      if (read && appleBadge && pathname === '/assets/apple-wallet-de-v1.svg') {
        res.writeHead(200, { 'Content-Type': contentTypes['.svg'] });
        return res.end(req.method === 'HEAD' ? undefined : appleBadge);
      }
      if (read && (/^\/assets\/(?:type\/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(pathname) || /^\/(?:favicon|rangvio)\.(?:ico|svg|png)$/.test(pathname))) {
        const type = contentTypes[extname(pathname)];
        if (!type) return sendJson(res, 404, { error: 'Datei nicht gefunden.' });
        const path = resolve(dist, pathname.slice(1));
        const cacheControl = /-[\w-]{8,}\.(?:js|css)$/.test(pathname) ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate';
        if (type === contentTypes['.mp4']) return await sendVideo(req, res, path, cacheControl);
        const file = await readFile(path).catch((error) => {
          if (error.code === 'ENOENT') return null;
          throw error;
        });
        if (!file) return sendJson(res, 404, { error: 'Datei nicht gefunden.' });
        res.setHeader('Cache-Control', cacheControl);
        res.writeHead(200, { 'Content-Type': type });
        return res.end(req.method === 'HEAD' ? undefined : file);
      }
      if (!read) return sendJson(res, 405, { error: 'Diese Methode ist hier nicht erlaubt.' });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(req.method === 'HEAD' ? undefined : index);
    } catch (error) {
      // Request URLs may contain private card IDs. Log only a safe error category.
      console.error('Rangvio request failed:', error.code || error.name);
      if (!res.headersSent) sendJson(res, 500, { error: 'Die Anfrage konnte gerade nicht bearbeitet werden.' });
      else if (!res.writableEnded) res.end();
    }
  });

  try {
    await new Promise((ready, fail) => {
      server.once('error', fail);
      server.listen(port, host || (production ? '0.0.0.0' : '127.0.0.1'), ready);
    });
  } catch (error) {
    await core.close();
    throw error;
  }

  let pendingSync;
  const sync = () => {
    if (pendingSync) return;
    pendingSync = (async () => {
      try {
        if (core.expireRanks) await core.expireRanks();
        if (core.nearbyTick) await core.nearbyTick();
        const result = await wallet.sync();
        if (result?.failed) console.warn('Wallet-Synchronisierung steht noch aus.');
      } catch (error) {
        console.warn('Hintergrundabgleich fehlgeschlagen:', error.code || error.name);
      } finally {
        pendingSync = null;
      }
    })();
  };
  const timer = setInterval(sync, 20_000);
  timer.unref();
  sync();
  return {
    server,
    async close() {
      clearInterval(timer);
      await new Promise((done) => server.close(done));
      await pendingSync;
      await core.close();
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { server, close } = await start({ demo: process.argv.includes('--demo') });
    const address = server.address();
    console.log(`Rangvio läuft auf Port ${address.port}.`);
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
  } catch (error) {
    console.error('Rangvio konnte nicht starten:', error.code || error.message);
    process.exitCode = 1;
  }
}
