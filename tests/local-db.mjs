// Base PostgreSQL en mémoire (PGlite) exposée avec le protocole HTTP de Neon.
// Elle permet de tester l’API sans jamais toucher à la vraie base DATABASE_URL.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Neon attend du texte brut : on neutralise les conversions de PGlite dans les deux sens.
const identity = new Proxy({}, { get: () => (value) => value, has: () => true });

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function run(executor, { query, params = [] }) {
  const result = await executor.query(query, params, { rowMode: 'array', parsers: identity, serializers: identity });
  return {
    command: query.trim().split(/\s+/)[0].toUpperCase(),
    rowCount: result.affectedRows || result.rows.length,
    rowAsArray: true,
    fields: result.fields,
    rows: result.rows,
  };
}

export async function startLocalDatabase(port) {
  const db = await PGlite.create({ extensions: { pgcrypto, pg_trgm } });
  const directory = path.join(root, 'database/migrations');
  for (const file of (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort()) {
    try {
      await db.exec(await readFile(path.join(directory, file), 'utf8'));
    } catch (error) {
      throw new Error(`Migration ${file} invalide : ${error.message}`);
    }
  }

  const server = createServer(async (request, response) => {
    try {
      const body = JSON.parse(await readBody(request));
      const payload = Array.isArray(body.queries)
        ? { results: await db.transaction(async (transaction) => {
          const results = [];
          for (const query of body.queries) results.push(await run(transaction, query));
          return results;
        }) }
        : await run(db, body);
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(payload));
    } catch (error) {
      response.writeHead(400, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ message: error.message, code: error.code, detail: error.detail, constraint: error.constraint }));
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { db, close: async () => { server.close(); await db.close(); } };
}
