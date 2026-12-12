import { transaction } from './database.js';

const pageSize = 25;

export async function listAccounts(db, body) {
  const search = typeof body.search === 'string' ? body.search.trim().slice(0, 100) : '';
  const before = validId(body.before) ? body.before : null;
  const { rows: [counts] } = await db.query(
    `SELECT COUNT(*) AS total, COUNT(CASE WHEN role = 'admin' THEN 1 END) AS admins,
      COUNT(CASE WHEN suspended_at IS NOT NULL THEN 1 END) AS suspended FROM easyqr.users`,
  );
  const { rows } = await db.query(
    `SELECT id::text AS id, name, email, role, suspended_at AS "suspendedAt", created_at AS "createdAt"
     FROM easyqr.users WHERE ($1::bigint IS NULL OR id < $1)
       AND (strpos(lower(name), lower($2)) > 0 OR strpos(email, lower($2)) > 0)
     ORDER BY id DESC LIMIT 26`,
    [before, search],
  );
  return {
    counts,
    users: rows.slice(0, pageSize),
    next: rows.length > pageSize ? rows[pageSize - 1].id : null,
  };
}

export function validId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= 9223372036854775807n;
}

export async function manageAccount(db, action, userId, actor) {
  return transaction(db, async connection => {
    const { rows: [target] } = await connection.query('SELECT role FROM easyqr.users WHERE id = $1 FOR UPDATE', [userId]);
    if (!target) return 'missing';
    if (target.role === 'admin') return 'protected';
    if (action === 'admin_suspend') {
      await connection.query('UPDATE easyqr.users SET suspended_at = COALESCE(suspended_at, CURRENT_TIMESTAMP) WHERE id = $1', [userId]);
    }
    if (action === 'admin_reactivate') {
      await connection.query('UPDATE easyqr.users SET suspended_at = NULL WHERE id = $1', [userId]);
    } else {
      await connection.query('DELETE FROM easyqr.sessions WHERE user_id = $1', [userId]);
    }
    await connection.query('INSERT INTO easyqr.audit(actor,event,target) VALUES ($1,$2,$3)', [actor,action,userId]);
    return 'ok';
  });
}
