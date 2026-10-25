import { Pool } from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) { console.error('Configure DATABASE_URL em .env.local antes de executar a migração.'); process.exit(1); }
const pool = new Pool({ connectionString, max: 1 });
let client;
try {
  client = await pool.connect();
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(903625101)');
  await client.query('CREATE TABLE IF NOT EXISTS yoda_migrations(name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
  const directory = new URL('../db/migrations/', import.meta.url);
  for (const file of (await readdir(directory)).filter(f => f.endsWith('.sql')).sort()) {
    const sql = await readFile(new URL(file, directory), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const applied = await client.query('SELECT checksum FROM yoda_migrations WHERE name=$1', [file]);
    if (applied.rows.length) {
      if (applied.rows[0].checksum !== checksum) throw new Error(`A migração aplicada ${file} foi modificada.`);
      continue;
    }
    await client.query(sql);
    await client.query('INSERT INTO yoda_migrations(name,checksum) VALUES($1,$2)', [file, checksum]);
    console.log(`Aplicada: ${file}`);
  }
  await client.query('COMMIT');
  console.log('Banco pronto.');
} catch (error) {
  if (client) await client.query('ROLLBACK').catch(() => {});
  console.error('Migração falhou:', error.code || (error.message?.includes('foi modificada') ? error.message : 'Confira a conexão e as permissões do banco.'));
  process.exitCode = 1;
} finally { client?.release(); await pool.end(); }
