export async function report(db, range) {
  const days = [7, 30, 90].includes(range) ? range : 7;
  const { rows: [totals] } = await db.query(`
    SELECT (SELECT count(*) FROM easyqr.users) AS users,
      count(*) AS codes, count(*) FILTER (WHERE archived_at IS NULL AND restricted_at IS NULL) AS active,
      (SELECT count(*) FROM easyqr.users WHERE suspended_at IS NOT NULL) AS suspended
    FROM easyqr.qr_codes`);
  const { rows: daily } = await db.query(`
    WITH days AS (SELECT generate_series(0, $1::int * 2 - 1) AS offset_days),
    events AS (
      SELECT (created_at AT TIME ZONE 'UTC')::date AS day, 'user' AS kind FROM easyqr.users WHERE created_at >= (now() AT TIME ZONE 'UTC')::date - 2*$1::int
      UNION ALL
      SELECT (created_at AT TIME ZONE 'UTC')::date, 'code' FROM easyqr.qr_codes WHERE created_at >= (now() AT TIME ZONE 'UTC')::date - 2*$1::int
    )
    SELECT to_char((now() AT TIME ZONE 'UTC')::date - offset_days, 'YYYY-MM-DD') AS day,
      count(kind) FILTER (WHERE kind='user')::int AS users,
      count(kind) FILTER (WHERE kind='code')::int AS codes
    FROM days LEFT JOIN events ON day = (now() AT TIME ZONE 'UTC')::date - offset_days
    GROUP BY offset_days ORDER BY offset_days DESC`, [days]);
  const { rows: types } = await db.query(`
    SELECT type, count(*)::int AS total FROM easyqr.qr_codes GROUP BY type ORDER BY total DESC, type`);
  const { rows: latest } = await db.query(`
    SELECT title,type,created_at, CASE WHEN restricted_at IS NOT NULL THEN 'Restricted'
      WHEN archived_at IS NOT NULL THEN 'Archived' ELSE 'Active' END AS status
    FROM easyqr.qr_codes ORDER BY id DESC LIMIT 5`);
  const { rows: activity } = await db.query(`
    SELECT * FROM (
      (SELECT 'New user registered' AS event, email AS subject, created_at FROM easyqr.users ORDER BY id DESC LIMIT 10)
      UNION ALL
      (SELECT 'QR code saved', title, created_at FROM easyqr.qr_codes ORDER BY id DESC LIMIT 10)
    ) events ORDER BY created_at DESC LIMIT 10`);
  return { totals, daily, types, latest, activity };
}
