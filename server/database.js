import mysql from 'mysql2/promise';
import { connect, isIP } from 'node:net';

let pool;

function configurationError(code) {
  return Object.assign(new Error(code), { code });
}

export function database() {
  if (pool) return pool;
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DB_CA_CERT, DB_TLS_HOST, VERCEL } = process.env;
  if (!DB_HOST || !DB_NAME || !DB_USER || !DB_PASSWORD) {
    throw configurationError('DATABASE_NOT_CONFIGURED');
  }
  const local = !VERCEL && ['localhost', '127.0.0.1', '::1'].includes(DB_HOST);
  const tls = !local || Boolean(DB_CA_CERT);
  const tlsHost = DB_TLS_HOST || DB_HOST;
  if (tls && isIP(tlsHost)) throw configurationError('DATABASE_TLS_HOST_REQUIRED');
  const port = Number(DB_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw configurationError('DATABASE_INVALID_PORT');
  }
  pool = mysql.createPool({
    host: tls ? tlsHost : DB_HOST,
    port,
    ...(tls && DB_TLS_HOST ? { stream: () => connect({ host: DB_HOST, port }) } : {}),
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
    ssl: tls ? {
      minVersion: 'TLSv1.2', rejectUnauthorized: true, verifyIdentity: true,
      ...(DB_CA_CERT ? { ca: DB_CA_CERT } : {}),
    } : undefined,
    charset: 'utf8mb4',
    connectionLimit: 3,
    queueLimit: 20,
    connectTimeout: 5000,
  });
  return pool;
}

export async function transaction(db, run) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const result = await run(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
