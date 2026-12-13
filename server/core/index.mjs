import { createLimiter, createSessions, emailAddress, viewUser } from './auth.mjs';
import { openDatabase } from './db.mjs';
import { bootstrap, demoAccounts, platformActive } from './model.mjs';
import { createOperations } from './operations.mjs';
import { ApiError, record } from './rules.mjs';
import { createWalletState } from './wallet-state.mjs';

const settings = /^\/api\/shops\/([a-f0-9-]{36})(?:\/(program|staff|scan|visits|recover|insights|demo-rank|sample|brand|nearby))?$/u;
const staffSettings = /^\/api\/shops\/([a-f0-9-]{36})\/staff\/([a-f0-9-]{36})$/u;
const landing = /^\/api\/public\/shops\/([a-z0-9-]{2,64})(?:\/(register))?$/u;
const cardRoute = /^\/api\/public\/cards\/([a-zA-Z0-9_-]{32})$/u;
const demoCardRoute = /^\/api\/demo\/shops\/([a-z0-9-]{2,64})\/card$/u;
const maxBody = 64 * 1024;
const maxBrandBody = 900 * 1024;
const brandRoute = /^\/api\/public\/brand\/([a-f0-9-]{36})\/([a-f0-9]{16})\.(png|webp)$/u;

function respond(res, status, value) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  }).end(JSON.stringify(value));
}

function checkOrigin(req, configuredOrigin) {
  const { origin, host } = req.headers;
  if (req.headers['sec-fetch-site'] === 'cross-site') throw new ApiError(403, 'Die Anfrage stammt von einer anderen Website.');
  if (!origin) return;
  let allowed = false;
  try {
    const source = new URL(origin);
    allowed = configuredOrigin
      ? source.origin === configuredOrigin
      : source.host === host && (source.protocol === 'http:' || source.protocol === 'https:');
  } catch {
    // Only requests with a valid, allowed Origin are accepted.
  }
  if (!allowed) throw new ApiError(403, 'Die Anfrage stammt von einer anderen Website.');
}

async function readInput(req, limit = maxBody) {
  const baseType = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (baseType !== 'application/json') throw new ApiError(415, 'Sende die Daten als JSON.');
  const buffer = await new Promise((resolve, reject) => {
    let length = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      length += chunk.length;
      if (length <= limit) chunks.push(chunk);
      if (length > limit) reject(new ApiError(413, 'Die Anfrage ist zu groß.'));
    });
    req.once('error', reject);
    req.once('end', () => resolve(Buffer.concat(chunks)));
  });
  try {
    return record(JSON.parse(buffer.toString('utf8')));
  } catch {
    throw new ApiError(400, 'Die Daten sind kein gültiges JSON-Objekt.');
  }
}

export async function createCore({
  databaseUrl, dataDir, demo = false, adminEmail, adminPassword, publicOrigin,
  secureCookies, trustProxy = false, now = () => new Date(),
} = {}) {
  if (process.env.NODE_ENV === 'production' && (!databaseUrl || demo)) {
    throw new Error('Der Produktionsbetrieb benötigt PostgreSQL. Beispieldaten sind dort gesperrt.');
  }
  if (demo && databaseUrl) throw new Error('Beispieldaten sind nur in der lokalen Datenbank verfügbar.');
  const origin = publicOrigin ? new URL(publicOrigin).origin : undefined;
  const db = await openDatabase({ databaseUrl, dataDir });
  const clock = () => new Date(now());
  try {
    await bootstrap(db, { demo, adminEmail, adminPassword }, clock());
  } catch (error) {
    await db.close();
    throw error;
  }

  const secure = secureCookies ?? (origin ? origin.startsWith('https:') : process.env.NODE_ENV === 'production');
  const auth = createSessions(db, { secure, clock });
  const limit = createLimiter({ trustProxy });
  const actions = createOperations(db, { demo, clock });

  async function session(user) {
    const active = await platformActive(db);
    return {
      user: viewUser(user), platformActive: active, demo,
      ...(demo && !user ? {
        demoAccounts: await demoAccounts(db),
        demoCustomerShops: active ? await db.rows('SELECT slug, name FROM shops WHERE active ORDER BY name, slug') : [],
      } : {}),
    };
  }

  async function handle(req, res, url) {
    const { pathname } = url;
    const method = req.method;
    const shop = settings.exec(pathname);
    const staff = staffSettings.exec(pathname);
    const publicShop = landing.exec(pathname);
    const publicCard = cardRoute.exec(pathname);
    const demoCard = demoCardRoute.exec(pathname);
    const brandImage = brandRoute.exec(pathname);
    if (brandImage && (method === 'GET' || method === 'HEAD')) {
      const logo = await actions.brandLogo(brandImage[1], brandImage[2]);
      if (!logo) {
        respond(res, 404, { error: 'Logo nicht gefunden.' });
        return true;
      }
      res.writeHead(200, { 'Content-Type': logo.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
      res.end(method === 'HEAD' ? undefined : logo.bytes);
      return true;
    }
    const exact = ['/api/session', '/api/session/login', '/api/session/logout', '/api/shops', '/api/platform', '/api/public/cards'];
    if (!shop && !staff && !publicShop && !publicCard && !demoCard && !exact.includes(pathname)) return false;

    try {
      let input;
      if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
        checkOrigin(req, origin);
        input = await readInput(req, shop?.[2] === 'brand' ? maxBrandBody : maxBody);
      }
      let status = 200;
      let result;
      if (pathname === '/api/session' && method === 'GET') {
        result = await session(await auth.read(req));
      } else if (pathname === '/api/session/login' && method === 'POST') {
        limit(req, 'login-network', 40, 15 * 60_000);
        const email = emailAddress(input.email);
        limit(req, 'login-user', 12, 15 * 60_000, email);
        result = await session(await auth.login(req, res, email, input.password));
      } else if (pathname === '/api/session/logout' && method === 'POST') {
        result = demo ? await session(null) : {};
        await auth.logout(req, res);
      } else if (publicShop && !publicShop[2] && method === 'GET') {
        result = await actions.publicShop(publicShop[1]);
      } else if (publicShop?.[2] === 'register' && method === 'POST') {
        limit(req, 'registration', 25, 5 * 60_000);
        result = await actions.register(publicShop[1], input);
        status = 201;
      } else if (pathname === '/api/public/cards' && method === 'POST') {
        limit(req, 'card-list', 60, 60_000);
        result = await actions.publicCards(input);
      } else if (publicCard && method === 'GET') {
        result = await actions.publicCard(publicCard[1]);
      } else if (demoCard && method === 'POST') {
        result = await actions.demoCard(demoCard[1]);
      } else {
        const user = await auth.read(req);
        if (pathname === '/api/shops' && method === 'GET') result = await actions.shops(user);
        if (pathname === '/api/shops' && method === 'POST') {
          result = await actions.newShop(user, input);
          status = 201;
        }
        if (pathname === '/api/platform' && method === 'PATCH') result = await actions.setPlatform(user, input);
        if (staff && method === 'PATCH') result = await actions.changeStaff(user, staff[1], staff[2], input);
        if (shop) {
          const [, id, section] = shop;
          if (!section && method === 'PATCH') result = await actions.changeShop(user, id, input);
          if (section === 'program' && method === 'PUT') result = await actions.program(user, id, input);
          if (section === 'staff' && method === 'GET') result = await actions.staff(user, id);
          if (section === 'staff' && method === 'POST') {
            result = await actions.newStaff(user, id, input);
            status = 201;
          }
          if (section === 'scan' && method === 'POST') result = await actions.scan(user, id, input);
          if (section === 'visits' && method === 'POST') result = await actions.book(user, id, input);
          if (section === 'recover' && method === 'POST') {
            if (user) limit(req, 'recovery', 12, 60_000, user.id);
            result = await actions.recover(user, id, input);
          }
          if (section === 'demo-rank' && method === 'POST') result = await actions.demoRank(user, id, input);
          if (section === 'insights' && method === 'GET') result = await actions.insights(user, id, Number(url.searchParams.get('days') ?? 30));
          if (section === 'brand' && method === 'PUT') result = await actions.saveBrand(user, id, input);
          if (section === 'nearby' && method === 'PUT') result = await actions.saveNearby(user, id, input);
          if (section === 'sample' && method === 'GET') result = await actions.sample(user, id);
        }
      }
      if (result === undefined) throw new ApiError(405, 'Diese Aktion ist hier nicht verfügbar.');
      respond(res, status, result);
    } catch (error) {
      if (!(error instanceof ApiError)) console.error('Interner Fehler im API-Aufruf.', { errorType: error?.name, sqlState: error?.code });
      respond(res, error instanceof ApiError ? error.status : 500, {
        error: error instanceof ApiError ? error.message : 'Die Aktion konnte nicht abgeschlossen werden. Bitte versuche es erneut.',
        ...(error instanceof ApiError && error.code ? { code: error.code } : {}),
      });
    }
    return true;
  }

  return {
    handle,
    ...createWalletState(db, clock),
    ping: () => db.one('SELECT 1'),
    close: () => db.close(),
  };
}
