import { sendVerification, consumeVerification } from '../server/verification.js';
import { libraryExists, setupLibrary } from '../server/library-setup.js';
import { report } from '../server/report.js';
import { checkCode, seal, unseal } from '../server/security.js';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { database, transaction } from '../server/database.js';
import { qrAction, qrActions } from '../server/qr-library.js';
import { listAccounts, manageAccount, validId } from '../server/admin.js';

const derive = promisify(scrypt);
const sessionAge = 60 * 60 * 24 * 7;
const cookieName = 'easyqr_session';
const digest = value => createHash('sha256').update(value).digest();
const publicUser = ({ email, name, bio, role, created_at, phone, timezone, username, avatar, otp_key }) =>
  ({ email, name, bio, role, createdAt: created_at, phone, timezone, username, avatar, twoFactor: Boolean(otp_key) });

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
  await db.query(
    `INSERT INTO easyqr.sessions (token_hash, user_id, expires_at) VALUES ($1, $2, CURRENT_TIMESTAMP + INTERVAL '7 days')`,
    [digest(token), userId],
  );
  return token;
}

async function sessionUser(db, hash) {
  if (!hash) return null;
  const { rows: [user] } = await db.query(
    `SELECT u.* FROM easyqr.sessions s
     JOIN easyqr.users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > CURRENT_TIMESTAMP AND u.suspended_at IS NULL`,
    [hash],
  );
  return user || null;
}

async function limit(db, key, maximum) {
  const hash = digest(key);
  const { rows: [{ attempts }] } = await db.query(
    `INSERT INTO easyqr.auth_limits AS limits (rate_key, attempts, expires_at)
     VALUES ($1, 1, CURRENT_TIMESTAMP + INTERVAL '15 minutes')
     ON CONFLICT (rate_key) DO UPDATE SET
       attempts = CASE WHEN limits.expires_at <= CURRENT_TIMESTAMP THEN 1 ELSE limits.attempts + 1 END,
       expires_at = CASE WHEN limits.expires_at <= CURRENT_TIMESTAMP THEN excluded.expires_at ELSE limits.expires_at END
     RETURNING attempts`,
    [hash],
  );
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
        if (size > 130000) throw new RequestError(413, 'The request is too large.');
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks).toString();
    }
    if (typeof body === 'string') body = JSON.parse(body);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    if (Buffer.byteLength(JSON.stringify(body)) > 130000) throw new RequestError(413, 'The request is too large.');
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
  const registering = body.action !== 'signin';
  const { email, password } = credentials(body, registering);
  const address = process.env.VERCEL ? req.headers['x-vercel-forwarded-for'] : req.socket.remoteAddress;
  await limit(db, `address:${address || 'unknown'}`, 60);
  await limit(db, `${registering ? 'registration' : 'email'}:${email}`, 12);
  if (registering && /[<>,;"]/.test(email)) throw new RequestError(400, 'Enter a single email address.');

  let user;
  let token;
  if (registering) {
    const { name, bio } = profile(body);
    if (body.action === 'signup') {
      await limit(db, 'send:' + email, 3);
      await limit(db, 'sender:' + (address || 'unknown'), 15);
      const existing = await db.query('SELECT 1 FROM easyqr.users WHERE email=$1', [email]);
      if (existing.rowCount) throw new RequestError(409, 'An account already uses this email. Try signing in.');
      const challenge = await sendVerification(db, email);
      if (!challenge) throw new RequestError(503, 'Could not send the verification email. Please try again later.');
      return { challenge };
    }
    if (body.action !== 'verify_signup') throw new RequestError(400, 'Invalid registration action.');
    const passwordHash = await hashPassword(password);
    try {
      ({ user, token } = await transaction(db, async connection => {
        if (!await consumeVerification(connection, email, body.challenge, body.code)) {
          throw new RequestError(400, 'Incorrect or expired code. Enter the latest code or request a new one.');
        }
        const { rows: [created] } = await connection.query(
          'INSERT INTO easyqr.users (email, name, bio, password_hash) VALUES ($1, $2, $3, $4) RETURNING id', [email, name, bio, passwordHash],
        );
        const token = await newSession(connection, created.id);
        return { token, user: await sessionUser(connection, digest(token)) };
      }));
    } catch (error) {
      if (error.code === '23505') throw new RequestError(409, 'An account already uses this email. Try signing in.');
      throw error;
    }
  } else {
    const { rows: [account] } = await db.query('SELECT id, password_hash FROM easyqr.users WHERE email = $1', [email]);
    if (!await verifyPassword(password, account?.password_hash)) throw new RequestError(401, 'Email or password is incorrect.');
    ({ user, token } = await transaction(db, async connection => {
      const { rows: [current] } = await connection.query(
        'SELECT * FROM easyqr.users WHERE id = $1 FOR UPDATE',
        [account.id],
      );
      if (!current || current.password_hash !== account.password_hash) throw new RequestError(401, 'Email or password is incorrect.');
      if (current.suspended_at) throw new RequestError(403, 'This account is suspended.');
      if (current.otp_key) {
        const step = checkCode(await unseal(password, current.otp_key), body.otp, current.otp_step);
        if (!step) throw new RequestError(401, 'Enter a fresh six-digit authenticator code.');
        await connection.query('UPDATE easyqr.users SET otp_step=$1 WHERE id=$2', [step, current.id]);
      }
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

  let operation;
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
    operation = body.action;
    if (body.action === 'signup') return send(202, await authenticate(database(), req, res, body));
    if (body.action === 'verify_signup' || body.action === 'signin') {
      return send(body.action === 'verify_signup' ? 201 : 200, { user: await authenticate(database(), req, res, body) });
    }
    if (body.action === 'signout') {
      if (hash) await database().query('DELETE FROM easyqr.sessions WHERE token_hash = $1', [hash]);
      setCookie(req, res, '', 0);
      return send(200, { user: null });
    }
    if (['admin_setup_library', 'admin_report', 'admin_audit', 'admin_list', 'admin_suspend', 'admin_reactivate', 'admin_revoke'].includes(body.action)) {
      const admin = hash ? await sessionUser(database(), hash) : null;
      if (!admin) throw new RequestError(401, 'Sign in to open the admin dashboard.');
      if (admin.role !== 'admin') throw new RequestError(403, 'Administrator access is required.');
      if (body.action === 'admin_setup_library') {
        if (!await setupLibrary(database(), admin.id)) throw new RequestError(403, 'Administrator access is required.');
        return send(200, { ok: true });
      }
      if (body.action === 'admin_report') {
        if (!await libraryExists(database())) return send(200, { missingLibrary: true });
        return send(200, await report(database(), body.days));
      }
      if (body.action === 'admin_audit') {
        const { rows } = await database().query(`SELECT a.event,a.happened,a.target,u.email AS actor
          FROM easyqr.audit a LEFT JOIN easyqr.users u ON a.actor=u.id ORDER BY a.id DESC LIMIT 100`);
        return send(200, { rows });
      }
      if (body.action === 'admin_list') return send(200, await listAccounts(database(), body));
      if (!validId(body.userId)) throw new RequestError(400, 'Select a valid account.');
      const result = await manageAccount(database(), body.action, body.userId, admin.id);
      if (result === 'missing') throw new RequestError(404, 'Account not found.');
      if (result === 'protected') throw new RequestError(403, 'Administrator accounts are protected.');
      return send(200, { ok: true });
    }
    if (qrActions.has(body.action)) {
      const user = hash ? await sessionUser(database(), hash) : null;
      if (!user) throw new RequestError(401, 'Sign in to use EasyQR.');
      const result = await qrAction(database(), user, body);
      if (result.error) throw new RequestError(result.status, result.error);
      return send(result.status, result.data);
    }
    if (['profile', 'password', 'enable_otp', 'disable_otp'].includes(body.action)) {
      const db = database();
      const user = hash ? await sessionUser(db, hash) : null;
      if (!user) throw new RequestError(401, 'Sign in to update your profile.');
      if (body.action === 'profile') {
        const { name, bio } = profile(body);
        const username = body.username?.trim?.() || null;
        const phone = body.phone?.trim?.() || null;
        const timezone = body.timezone || 'UTC';
        const avatar = body.avatar || null;
        if (username && !/^[a-z0-9_.-]{2,40}$/i.test(username)) throw new RequestError(400, 'Use 2–40 letters, digits, dots, underscores or hyphens for the username.');
        if (phone && !/^[+()0-9 .-]{5,32}$/.test(phone)) throw new RequestError(400, 'Enter a valid phone number.');
        if (timezone !== 'UTC' && !Intl.supportedValuesOf('timeZone').includes(timezone)) throw new RequestError(400, 'Choose a time zone.');
        if (avatar && (typeof avatar !== 'string' || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(avatar))) throw new RequestError(400, 'Choose a valid photo.');
        const { rows: [updated] } = await db.query(`UPDATE easyqr.users SET name=$1,bio=$2,username=$3,
          phone=$4,timezone=$5,avatar=$6 WHERE id=$7 AND suspended_at IS NULL RETURNING *`,
          [name,bio,username,phone,timezone,avatar,user.id]);
        if (!updated) throw new RequestError(401, 'Sign in again.');
        return send(200, { user: publicUser(updated) });
      }
      await limit(db, 'security:' + user.id, 12);
      const { password } = credentials({ email: user.email, password: body.current }, false);
      if (!await verifyPassword(password, user.password_hash)) throw new RequestError(400, 'Check your current password.');
      let secret = user.otp_key ? await unseal(password, user.otp_key) : null;
      let step = user.otp_step;
      if (body.action === 'enable_otp') {
        if (secret || typeof body.secret !== 'string' || !/^[A-Z2-7]{32}$/.test(body.secret)) throw new RequestError(400, 'Restart authenticator setup.');
        secret = body.secret;
      }
      if (secret) {
        step = checkCode(secret, body.otp, step);
        if (!step) throw new RequestError(400, 'Enter a fresh authenticator code.');
      }
      if (body.action === 'disable_otp') {
        if (!secret) throw new RequestError(400, 'Two-factor authentication is already off.');
        secret = step = null;
      }
      const next = body.action === 'password' ? credentials({ email: user.email, password: body.next }, true).password : password;
      const verifier = await hashPassword(next);
      const key = secret ? await seal(next, secret) : null;
      const updated = await transaction(db, async client => {
        const { rows: [row] } = await client.query(`UPDATE easyqr.users SET password_hash=$1,otp_key=$2,otp_step=$3
          WHERE id=$4 AND password_hash=$5 AND otp_step IS NOT DISTINCT FROM $6 AND suspended_at IS NULL RETURNING *`,
          [verifier,key,step,user.id,user.password_hash,user.otp_step]);
        if (!row) throw new RequestError(409, 'Account changed. Refresh and try again.');
        await client.query('DELETE FROM easyqr.sessions WHERE user_id=$1 AND token_hash<>$2', [user.id,hash]);
        return row;
      });
      return send(200, { user: publicUser(updated) });
    }
    throw new RequestError(400, 'Unknown account action.');
  } catch (error) {
    if (error.constraint === 'easyqr_username') return send(409, { error: 'Username already taken.' });
    if (error instanceof RequestError) return send(error.status, { error: error.message });
    console.error('Account database operation failed:', error.code || 'UNKNOWN');
    if (operation === 'admin_setup_library') {
      return send(503, { error: 'Setup failed. Run database/002_qr_library.sql in Supabase SQL Editor, then retry.' });
    }
    if (operation === 'admin_report' || operation === 'admin_audit') {
      const reason = {
        '42501': 'The database connection lacks permission to read the report tables.',
        '42703': 'The database schema is missing a required report column.',
        '42P01': operation === 'admin_audit' ? 'Run database/003_profile.sql to enable the audit log.' : 'A required report table is missing.',
      }[error.code];
      return send(503, { error: reason || 'Could not load this report. Retry or check the Vercel logs for /api/account.' });
    }
    if (qrActions.has(operation) && error.code === '42P01') {
      return send(503, { error: 'The QR library needs database setup. Contact your administrator.' });
    }
    return send(503, { error: 'Accounts are temporarily unavailable. Try again later.' });
  }
}
