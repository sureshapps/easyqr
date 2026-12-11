import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { database, transaction } from '../server/database.js';
import { listAccounts, manageAccount, validId } from '../server/admin.js';

const derive = promisify(scrypt);
const sessionAge = 60 * 60 * 24 * 7;
const cookieName = 'easyqr_session';
const digest = value => createHash('sha256').update(value).digest();
const publicUser = ({ email, name, bio, role, created_at }) => ({ email, name, bio, role, createdAt: created_at });

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, 32);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

async function verifyPassword(password, saved) {
  // Run the password derivation on both existing and unknown accounts.
  const [salt, key] = saved?.split(':') ?? ['0'.repeat(32), '0'.repeat(64)];
  const actual = await derive(password, Buffer.from(salt, 'hex'), 32);
  return timingSafeEqual(actual, Buffer.from(key, 'hex')) && Boolean(saved);
}

function sessionHash(req) {
  const match = req.headers.cookie?.match(/(?:^|;\s*)easyqr_session=([a-f0-9]{64})(?:;|$)/);
  return match ? digest(match[1]) : null;
}

function setCookie(req, res, value, age) {
  const secure = process.env.VERCEL || req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', `${cookieName}=${value}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
}

async function newSession(db, userId) {
  const token = randomBytes(32).toString('hex');
  await db.execute(
    'INSERT INTO easyqr_sessions (token_hash, user_id, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL 7 DAY)',
    [digest(token), userId],
  );
  return token;
}

async function sessionUser(db, hash) {
  if (!hash) return null;
  const [[user]] = await db.execute(
    `SELECT u.id, u.email, u.name, u.bio, u.role, u.created_at FROM easyqr_sessions s
     JOIN easyqr_users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP() AND u.suspended_at IS NULL`,
    [hash],
  );
  return user || null;
}

async function limit(db, key, maximum) {
  const hash = digest(key);
  await db.execute(
    `INSERT INTO easyqr_auth_limits (rate_key, attempts, expires_at)
     VALUES (?, 1, UTC_TIMESTAMP() + INTERVAL 15 MINUTE)
     ON DUPLICATE KEY UPDATE attempts = IF(expires_at <= UTC_TIMESTAMP(), 1, attempts + 1),
     expires_at = IF(expires_at <= UTC_TIMESTAMP(), UTC_TIMESTAMP() + INTERVAL 15 MINUTE, expires_at)`,
    [hash],
  );
  const [[{ attempts }]] = await db.execute('SELECT attempts FROM easyqr_auth_limits WHERE rate_key = ?', [hash]);
  if (attempts > maximum) throw new RequestError(429, 'Too many attempts. Try again in 15 minutes.');
}

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new RequestError(415, 'Send a JSON request.');
  }
  // The custom JSON content type requires a CORS preflight on cross-origin browser requests.
  if (req.headers['sec-fetch-site'] === 'cross-site') throw new RequestError(403, 'This request must come from EasyQR.');
  try {
    let body = req.body;
    if (body === undefined) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4096) throw new RequestError(413, 'The request is too large.');
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks).toString();
    }
    if (typeof body === 'string') body = JSON.parse(body);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    if (Buffer.byteLength(JSON.stringify(body)) > 4096) throw new RequestError(413, 'The request is too large.');
    return body;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, 'Enter valid account details.');
  }
}

function credentials(body, registering) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (email.length > 254 || !/^[\x21-\x7e]+$/.test(email) || !/^[^@]+@[^@.]+(?:\.[^@.]+)+$/.test(email)) {
    throw new RequestError(400, 'Enter a valid email address.');
  }
  if (!password || Buffer.byteLength(password) > 512 || (registering && password.length < 12)) {
    throw new RequestError(400, registering ? 'Use a password with at least 12 characters and at most 512 bytes.' : 'Enter a valid password.');
  }
  return { email, password };
}

function profile(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const bio = typeof body.bio === 'string' ? body.bio.trim() : '';
  if (!name || name.length > 80 || bio.length > 500) throw new RequestError(400, 'Enter a name up to 80 characters and a bio up to 500 characters.');
  return { name, bio };
}

async function authenticate(db, req, res, body) {
  const registering = body.action === 'signup';
  const { email, password } = credentials(body, registering);
  const address = process.env.VERCEL ? req.headers['x-vercel-forwarded-for'] : req.socket.remoteAddress;
  await limit(db, `address:${address || 'unknown'}`, 60);
  await limit(db, `email:${email}`, 12);

  let user;
  let token;
  if (registering) {
    const { name, bio } = profile(body);
    const passwordHash = await hashPassword(password);
    try {
      ({ user, token } = await transaction(db, async connection => {
        const [created] = await connection.execute(
          'INSERT INTO easyqr_users (email, name, bio, password_hash) VALUES (?, ?, ?, ?)', [email, name, bio, passwordHash],
        );
        const token = await newSession(connection, created.insertId);
        return { token, user: await sessionUser(connection, digest(token)) };
      }));
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') throw new RequestError(409, 'An account already uses this email. Try signing in.');
      throw error;
    }
  } else {
    const [[account]] = await db.execute('SELECT id, password_hash FROM easyqr_users WHERE email = ?', [email]);
    if (!await verifyPassword(password, account?.password_hash)) throw new RequestError(401, 'Email or password is incorrect.');
    ({ user, token } = await transaction(db, async connection => {
      const [[current]] = await connection.execute(
        'SELECT id, email, name, bio, role, created_at, suspended_at, password_hash FROM easyqr_users WHERE id = ? FOR UPDATE',
        [account.id],
      );
      if (!current || current.password_hash !== account.password_hash) throw new RequestError(401, 'Email or password is incorrect.');
      if (current.suspended_at) throw new RequestError(403, 'This account is suspended.');
      return { user: current, token: await newSession(connection, current.id) };
    }));
  }
  setCookie(req, res, token, sessionAge);
  return publicUser(user);
}

export default async function account(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const send = (status, data) => {
    res.statusCode = status;
    res.end(JSON.stringify(data));
  };

  try {
    const hash = sessionHash(req);
    if (req.method === 'GET') {
      const user = hash ? await sessionUser(database(), hash) : null;
      return send(200, { user: user ? publicUser(user) : null });
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      throw new RequestError(405, 'Method not allowed.');
    }
    const body = await readBody(req);
    if (body.action === 'signup' || body.action === 'signin') {
      return send(body.action === 'signup' ? 201 : 200, { user: await authenticate(database(), req, res, body) });
    }
    if (body.action === 'signout') {
      if (hash) await database().execute('DELETE FROM easyqr_sessions WHERE token_hash = ?', [hash]);
      setCookie(req, res, '', 0);
      return send(200, { user: null });
    }
    if (['admin_list', 'admin_suspend', 'admin_reactivate', 'admin_revoke'].includes(body.action)) {
      const admin = hash ? await sessionUser(database(), hash) : null;
      if (!admin) throw new RequestError(401, 'Sign in to open the admin dashboard.');
      if (admin.role !== 'admin') throw new RequestError(403, 'Administrator access is required.');
      if (body.action === 'admin_list') return send(200, await listAccounts(database(), body));
      if (!validId(body.userId)) throw new RequestError(400, 'Select a valid account.');
      const result = await manageAccount(database(), body.action, body.userId);
      if (result === 'missing') throw new RequestError(404, 'Account not found.');
      if (result === 'protected') throw new RequestError(403, 'Administrator accounts are protected.');
      return send(200, { ok: true });
    }
    if (body.action === 'profile') {
      const user = hash ? await sessionUser(database(), hash) : null;
      if (!user) throw new RequestError(401, 'Sign in to update your profile.');
      const changes = profile(body);
      await database().execute('UPDATE easyqr_users SET name = ?, bio = ? WHERE id = ? AND suspended_at IS NULL', [changes.name, changes.bio, user.id]);
      return send(200, { user: publicUser({ ...user, ...changes }) });
    }
    throw new RequestError(400, 'Unknown account action.');
  } catch (error) {
    if (error instanceof RequestError) return send(error.status, { error: error.message });
    console.error('Account database operation failed:', error.code || (error.message === 'DATABASE_NOT_CONFIGURED' ? error.message : 'UNKNOWN'));
    return send(503, { error: 'Accounts are temporarily unavailable. Try again later.' });
  }
}
