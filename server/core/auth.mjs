import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ApiError, invalid } from './rules.mjs';

const derive = promisify(scrypt);
const sessionName = 'rangvio_session';
const sessionDuration = 60 * 60 * 12;

export function secret() {
  return randomBytes(24).toString('base64url');
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function emailAddress(value) {
  if (typeof value !== 'string') invalid('Gib eine gültige E-Mail-Adresse ein.');
  const email = value.toLowerCase().trim();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) {
    invalid('Gib eine gültige E-Mail-Adresse ein.');
  }
  return email;
}

async function hashPass(password, salt) {
  return derive(password, salt, 64);
}

export async function passwordHash(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    invalid('Das Passwort muss 12 bis 128 Zeichen haben.');
  }
  const salt = secret();
  return `${salt}:${(await hashPass(password, salt)).toString('hex')}`;
}

export function viewUser(row) {
  return row ? { id: row.id, email: row.email, role: row.role, shopId: row.shop_id, active: row.active } : null;
}

function sessionToken(req) {
  const cookies = (req.headers.cookie ?? '').split(';');
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split('=');
    if (name === sessionName && /^[a-zA-Z0-9_-]{32}$/u.test(value ?? '')) return value;
  }
  return null;
}

export function createSessions(db, { secure, clock }) {
  function setCookie(res, token, maxAge) {
    res.setHeader(
      'Set-Cookie',
      `${sessionName}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`,
    );
  }

  return {
    async read(req) {
      const token = sessionToken(req);
      if (!token) return null;
      return db.one(
        'SELECT staff.id, staff.email, staff.role, staff.shop_id, staff.active FROM sessions JOIN staff ON staff.id = sessions.staff_id WHERE staff.active AND sessions.token_hash = $1 AND sessions.expires_at > $2',
        [digest(token), clock().toISOString()],
      );
    },

    async login(req, res, email, password) {
      if (typeof password !== 'string' || password.length > 128 || password.length < 1) {
        throw new ApiError(401, 'E-Mail-Adresse oder Passwort stimmt nicht.');
      }
      const user = await db.one('SELECT * FROM staff WHERE email = $1 AND active', [email]);
      const [salt, hash] = user?.password_hash.split(':') ?? ['rangvio-login-unavailable', '0'.repeat(128)];
      const submitted = await hashPass(password, salt);
      if (!user || !timingSafeEqual(submitted, Buffer.from(hash, 'hex'))) {
        throw new ApiError(401, 'E-Mail-Adresse oder Passwort stimmt nicht.');
      }
      const previous = sessionToken(req);
      const token = secret();
      const now = clock();
      const expiresAt = new Date(now.getTime() + sessionDuration * 1000);
      await db.tx(async (tx) => {
        const stillValid = await tx.one('SELECT id FROM staff WHERE id = $1 AND active AND password_hash = $2 FOR SHARE',
          [user.id, user.password_hash]);
        if (!stillValid) throw new ApiError(401, 'E-Mail-Adresse oder Passwort stimmt nicht.');
        await tx.rows('DELETE FROM sessions WHERE expires_at <= $1 OR token_hash = $2',
          [now.toISOString(), previous ? digest(previous) : null]);
        await tx.rows('INSERT INTO sessions (token_hash, staff_id, expires_at) VALUES ($1, $2, $3)',
          [digest(token), user.id, expiresAt.toISOString()]);
      });
      setCookie(res, token, sessionDuration);
      return user;
    },

    async logout(req, res) {
      const token = sessionToken(req);
      if (token) await db.rows('DELETE FROM sessions WHERE token_hash = $1', [digest(token)]);
      setCookie(res, '', 0);
    },
  };
}

export function createLimiter({ trustProxy = false } = {}) {
  const counters = new Map();
  let lastSweep = 0;

  function remote(req) {
    if (trustProxy && typeof req.headers['x-forwarded-for'] === 'string') {
      return req.headers['x-forwarded-for'].split(',').at(-1).trim().slice(0, 128);
    }
    return req.socket.remoteAddress ?? 'unknown';
  }

  return function limit(req, group, maximum, duration, identity = remote(req)) {
    const now = Date.now();
    if (now - lastSweep > 30_000 || counters.size >= 10_000) {
      for (const [name, value] of counters) if (value.expires <= now) counters.delete(name);
      lastSweep = now;
    }
    const key = `${group}:${identity}`;
    const entry = counters.get(key);
    if (entry && entry.expires > now) {
      if (entry.count >= maximum) throw new ApiError(429, 'Zu viele Versuche. Bitte warte kurz und versuche es erneut.');
      entry.count += 1;
      return;
    }
    if (counters.size >= 10_000) throw new ApiError(429, 'Zu viele Anfragen. Bitte versuche es gleich erneut.');
    counters.set(key, { count: 1, expires: now + duration });
  };
}
