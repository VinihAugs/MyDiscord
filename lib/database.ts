import { Pool } from 'pg';
import { attachDatabasePool } from '@vercel/functions';

let pool: Pool | undefined;
export class DatabaseSetupError extends Error {}
export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) throw new DatabaseSetupError('DATABASE_URL is missing');
  if (!pool) {
    pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
    // Close idle connections before Vercel suspends a function instance.
    if (process.env.VERCEL) attachDatabasePool(pool);
    pool.on('error', () => console.error('An idle database connection failed.'));
  }
  return pool;
}
