import { transaction } from "./database.js";
import { validId } from './admin.js';

export const qrActions = new Set([
  'qr_authorize', 'qr_list', 'qr_save', 'qr_open', 'qr_archive', 'qr_restore',
  'qr_admin_list', 'qr_admin_restrict', 'qr_admin_restore',
]);

const failure = (status, error) => ({ status, error });
const success = (data, status = 200) => ({ status, data });

export async function qrAction(db, user, { action, id, before, title, type, payload, search }) {
  const admin = action.startsWith('qr_admin_');
  if (admin && user.role !== 'admin') return failure(403, 'Administrator access is required.');
  if (action === 'qr_authorize') return success({ ok: true });
  if (action === 'qr_list' || action === 'qr_admin_list') {
    const term = typeof search === 'string' ? search.trim().slice(0, 100) : '';
    const owner = admin ? null : user.id;
    const { rows } = await db.query(
      `SELECT q.id, q.title, q.type, q.created_at AS "createdAt", q.archived_at AS "archivedAt",
        q.restricted_at AS "restrictedAt"${admin ? ', u.email AS owner' : ''}
       FROM easyqr.qr_codes q JOIN easyqr.users u ON u.id = q.user_id
       WHERE ($1::bigint IS NULL OR q.user_id = $1) AND ($2::bigint IS NULL OR q.id < $2)
         AND (strpos(lower(q.title), lower($3)) > 0 OR strpos(q.type, lower($3)) > 0
           OR ($4::boolean AND strpos(lower(u.email), lower($3)) > 0))
       ORDER BY q.id DESC LIMIT 26`,
      [owner, validId(before) ? before : null, term, admin],
    );
    const { rows: [counts] } = await db.query(
      `SELECT count(*) AS total,
        count(*) FILTER (WHERE archived_at IS NULL AND restricted_at IS NULL) AS active,
        count(*) FILTER (WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days') AS recent
       FROM easyqr.qr_codes WHERE ($1::bigint IS NULL OR user_id = $1)`, [owner],
    );
    const { rows: activity } = await db.query(
      `SELECT to_char(days.day, 'Dy') AS label, count(q.id)::integer AS total
       FROM generate_series(CURRENT_DATE - 6, CURRENT_DATE, INTERVAL '1 day') AS days(day)
       LEFT JOIN easyqr.qr_codes q ON q.created_at >= days.day AND q.created_at < days.day + INTERVAL '1 day'
         AND ($1::bigint IS NULL OR q.user_id = $1)
       GROUP BY days.day ORDER BY days.day`, [owner],
    );
    return success({ items: rows.slice(0, 25), next: rows.length > 25 ? rows[24].id : null, counts, activity });
  }
  if (action === 'qr_save') {
    title = typeof title === 'string' ? title.trim() : '';
    if (!title || title.length > 100 || typeof type !== 'string' || !/^[a-z]{1,30}$/.test(type)
      || typeof payload !== 'string' || !payload || payload.includes('\0') || Buffer.byteLength(payload) > 2953) {
      return failure(400, 'Enter a name up to 100 characters and valid QR content.');
    }
    await db.query('INSERT INTO easyqr.qr_codes (user_id, title, type, payload) VALUES ($1, $2, $3, $4)', [user.id, title, type, payload]);
    return success({ ok: true }, 201);
  }
  if (!validId(id)) return failure(400, 'Select a valid QR code.');
  if (action === 'qr_open') {
    const { rows: [item] } = await db.query(
      'SELECT type, payload FROM easyqr.qr_codes WHERE id = $1 AND user_id = $2 AND archived_at IS NULL AND restricted_at IS NULL',
      [id, user.id],
    );
    return item ? success(item) : failure(404, 'This QR code is unavailable.');
  }
  const column = admin ? 'restricted_at' : 'archived_at';
  const restore = action.endsWith('restore');
  const args = admin ? [id] : [id, user.id];
  const update = client => client.query(
    `UPDATE easyqr.qr_codes SET ${column} = ${restore ? 'NULL' : 'COALESCE(' + column + ', CURRENT_TIMESTAMP)'}
     WHERE id = $1${admin ? '' : ' AND user_id = $2'}`, args,
  );
  const { rowCount } = admin ? await transaction(db, async client => {
    const result = await update(client);
    if (result.rowCount) await client.query('INSERT INTO easyqr.audit(actor,event,target) VALUES ($1,$2,$3)', [user.id, action, id]);
    return result;
  }) : await update(db);
  return rowCount ? success({ ok: true }) : failure(404, 'QR code not found.');
}
