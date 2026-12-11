import { transaction } from './database.js';

const pageSize = 25;

export async function listAccounts(db, body) {
  const search = typeof body.search === 'string' ? body.search.trim().slice(0, 100) : '';
  const before = validId(body.before) ? body.before : null;
  const [[counts]] = await db.execute(
    `SELECT COUNT(*) AS total, COUNT(CASE WHEN role = 'admin' THEN 1 END) AS admins,
      COUNT(CASE WHEN suspended_at IS NOT NULL THEN 1 END) AS suspended FROM easyqr_users`,
  );
  const [rows] = await db.execute(
    `SELECT CAST(id AS CHAR) AS id, name, email, role, suspended_at AS suspendedAt, created_at AS createdAt
     FROM easyqr_users WHERE (? IS NULL OR id < CAST(? AS UNSIGNED))
       AND (INSTR(LOWER(name), LOWER(?)) > 0 OR INSTR(email, LOWER(?)) > 0)
     ORDER BY id DESC LIMIT 26`,
    [before, before, search, search],
  );
  return {
    counts,
    users: rows.slice(0, pageSize),
    next: rows.length > pageSize ? rows[pageSize - 1].id : null,
  };
}

export function validId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= 18446744073709551615n;
}

export async function manageAccount(db, action, userId) {
  return transaction(db, async connection => {
    const [[target]] = await connection.execute('SELECT role FROM easyqr_users WHERE id = ? FOR UPDATE', [userId]);
    if (!target) return 'missing';
    if (target.role === 'admin') return 'protected';
    if (action === 'admin_suspend') {
      await connection.execute('UPDATE easyqr_users SET suspended_at = COALESCE(suspended_at, UTC_TIMESTAMP()) WHERE id = ?', [userId]);
    }
    if (action === 'admin_reactivate') {
      await connection.execute('UPDATE easyqr_users SET suspended_at = NULL WHERE id = ?', [userId]);
    } else {
      await connection.execute('DELETE FROM easyqr_sessions WHERE user_id = ?', [userId]);
    }
    return 'ok';
  });
}
