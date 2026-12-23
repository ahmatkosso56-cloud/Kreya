import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

import { neon } from '@neondatabase/serverless';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL est requis pour exécuter les migrations.');

const sql = neon(databaseUrl);
await sql`CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`;

const migrationsDirectory = path.resolve('database/migrations');
const files = (await readdir(migrationsDirectory)).filter((file) => file.endsWith('.sql')).sort();

for (const file of files) {
  const applied = await sql`SELECT 1 FROM schema_migrations WHERE name = ${file}`;
  if (applied.length) continue;
  const source = await readFile(path.join(migrationsDirectory, file), 'utf8');
  const statements = source.split(/;\s*(?:\r?\n|$)/).map((statement) => statement.trim()).filter(Boolean);
  await sql.transaction([
    ...statements.map((statement) => sql.query(statement)),
    sql`INSERT INTO schema_migrations (name) VALUES (${file})`,
  ]);
  process.stdout.write(`Migration appliquée : ${file}\n`);
}
