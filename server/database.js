import pg from 'pg';

let pool;

function configurationError(code) {
  return Object.assign(new Error(code), { code });
}

export function database() {
  if (pool) return pool;
  const { DATABASE_URL, DATABASE_CA_CERT, VERCEL } = process.env;
  if (!DATABASE_URL) throw configurationError('DATABASE_NOT_CONFIGURED');
  let url;
  try {
    url = new URL(DATABASE_URL);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) throw new Error();
  } catch {
    throw configurationError('DATABASE_INVALID_URL');
  }
  const local = !VERCEL && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  // Keep TLS settings under server control, including when the copied URI contains sslmode.
  url.search = '';
  pool = new pg.Pool({
    connectionString: url.href,
    ssl: local ? false : { rejectUnauthorized: true, ...(DATABASE_CA_CERT ? { ca: DATABASE_CA_CERT } : {}) },
    max: 3,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
  });
  pool.on('error', error => console.error('Idle database connection failed:', error.code || 'UNKNOWN'));
  return pool;
}

export async function transaction(db, run) {
  const connection = await db.connect();
  let releaseError;
  try {
    await connection.query('BEGIN');
    const result = await run(connection);
    await connection.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await connection.query('ROLLBACK');
    } catch (rollbackError) {
      releaseError = rollbackError;
    }
    throw error;
  } finally {
    connection.release(releaseError);
  }
}
