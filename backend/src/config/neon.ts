import 'dotenv/config';
import pg from 'pg';

const { Pool, types } = pg;

// Keep PostgreSQL DATE (OID 1082) as raw "YYYY-MM-DD" string instead of converting
// to a local midnight JS Date (which shifts back 1 day when serialized to UTC ISO).
types.setTypeParser(1082, (val: string) => val);
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('Missing DATABASE_URL in environment variables');
}

const isLocalDb =
  connectionString.includes('localhost') ||
  connectionString.includes('127.0.0.1');
const useSsl = process.env.DATABASE_SSL !== 'false' && !isLocalDb;

/**
 * PostgreSQL Connection Pool for Neon Serverless.
 */
export const pool = new Pool({
  connectionString,
  ...(useSsl
    ? {
        ssl: {
          rejectUnauthorized: true,
          ...(process.env.DATABASE_SSL_CA ? { ca: process.env.DATABASE_SSL_CA } : {}),
        },
      }
    : {}),
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[Neon Pool Error]:', err);
});

/**
 * Executes a parameterized SQL query against the Neon pool.
 */
export const query = (text: string, params?: any[]) => {
  return pool.query(text, params);
};
