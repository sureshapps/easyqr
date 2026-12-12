import { readFile } from 'node:fs/promises';
import { transaction } from './database.js';

export async function libraryExists(db) {
  const { rows: [row] } = await db.query("SELECT to_regclass('easyqr.qr_codes') IS NOT NULL AS present");
  return row.present;
}

// Called only after explicit admin confirmation. Run the same migration as SQL Editor.
export async function setupLibrary(db, adminId) {
  const sql = await readFile(new URL('../database/002_qr_library.sql', import.meta.url), 'utf8');
  return transaction(db, async client => {
    await client.query('SELECT pg_advisory_xact_lock(741012, 2)');
    const { rowCount } = await client.query(
      "SELECT id FROM easyqr.users WHERE id=$1 AND role='admin' AND suspended_at IS NULL FOR UPDATE", [adminId]);
    if (!rowCount) return false;
    if (!await libraryExists(client)) {
      await client.query(sql.replace(/^BEGIN;\s*/, '').replace(/COMMIT;\s*$/, ''));
    }
    return true;
  });
}
