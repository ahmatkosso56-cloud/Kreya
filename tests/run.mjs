// Lance l’API Expo sur une base locale en mémoire puis exécute les scénarios d’intégration.
//   npm run test:api                     tous les scénarios
//   npm run test:api -- hardening        seulement ceux dont le nom contient « hardening »
//   npm run dev:local                    serveur de démonstration, sans base distante
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { startLocalDatabase } from './local-db.mjs';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, seedDemo } from './seed-demo.mjs';

const directory = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(directory, '..');
const args = process.argv.slice(2);
const serveOnly = args.includes('--serve');
const filter = args.find((value) => !value.startsWith('--'));
const apiPort = process.env.KREYA_TEST_PORT ?? '8099';
const databasePort = process.env.KREYA_LOCAL_DB_PORT ?? '5499';
const api = `http://127.0.0.1:${apiPort}`;

const scenarios = [
  'scripts/test-email-demo.mjs',
  'scripts/test-unified-payments.mjs',
  'scripts/test-wallet-settlement.mjs',
  'scripts/test-private-product-downloads.mjs',
  'scripts/test-admin-content.mjs',
  'scripts/test-admin-finance.mjs',
  'scripts/test-admin-users-reports.mjs',
  'scripts/test-admin-withdrawals.mjs',
  'tests/hardening.mjs',
  'tests/ai-assistant.mjs',
  'tests/promo-account.mjs',
  'tests/courses-insights.mjs',
  'tests/lives-community.mjs',
  'tests/community-discord.mjs',
].filter((file) => !filter || file.includes(filter));

// Ces valeurs passent avant celles de .env.local : aucun secret réel n’est utilisé.
const env = {
  ...process.env,
  CI: '1',
  EXPO_NO_TELEMETRY: '1',
  EXPO_PUBLIC_API_URL: api,
  EXPO_PUBLIC_KREYA_ENV: 'LOCAL',
  CORS_ALLOWED_ORIGINS: `${api},http://localhost:${apiPort}`,
  DATABASE_URL: 'postgresql://kreya:local@db.kreya-local.test/kreya',
  KREYA_LOCAL_DB_PORT: databasePort,
  KREYA_MOCK_PORT: process.env.KREYA_MOCK_PORT ?? '5498',
  KREYA_TEST_API_URL: api,
  AUTH_JWT_SECRET: randomBytes(32).toString('hex'),
  WALLET_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  DEMO_WEBHOOK_SECRET: randomBytes(16).toString('hex'),
  CRON_SECRET: randomBytes(24).toString('hex'),
  ADMIN_EMAILS: 'admin@kreya.test',
  PAYMENTS_MODE: 'demo',
  PAYMENTS_PUBLIC_BASE_URL: api,
  EMAIL_PROVIDER: 'demo',
  EMAIL_PUBLIC_BASE_URL: api,
  CINETPAY_API_KEY: 'test', CINETPAY_SITE_ID: 'test',
  PAYDUNYA_MASTER_KEY: 'test', PAYDUNYA_PRIVATE_KEY: 'test', PAYDUNYA_TOKEN: 'test',
  FLUTTERWAVE_SECRET_KEY: 'test', FLUTTERWAVE_WEBHOOK_SECRET: 'test-hash',
  CARD_GATEWAY_SECRET_KEY: 'test', CARD_GATEWAY_WEBHOOK_SECRET: 'card-test-secret',
  CRYPTO_GATEWAY_SECRET_KEY: 'test', CRYPTO_GATEWAY_WEBHOOK_SECRET: '',
  // Faux identifiants : les appels à api.anthropic.com sont redirigés vers le faux serveur des tests.
  ANTHROPIC_API_KEY: 'test-key',
  R2_ACCOUNT_ID: 'local', R2_ACCESS_KEY_ID: 'local', R2_SECRET_ACCESS_KEY: 'local', R2_BUCKET_NAME: 'local', R2_PUBLIC_BASE_URL: 'https://media.kreya-local.test',
  NODE_OPTIONS: `--import ${pathToFileURL(path.join(directory, 'neon-local-preload.mjs')).href}`,
};

// Vrais identifiants de la machine : retirés, pour qu’aucun test n’appelle l’API Anthropic.
for (const name of ['ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_PROFILE', 'ANTHROPIC_BASE_URL']) delete env[name];

const database = await startLocalDatabase(Number(databasePort));
console.log('Base locale prête (toutes les migrations sont appliquées).');
const server = spawn(process.execPath, [path.join(root, 'node_modules/expo/bin/cli'), 'start', '--web', '--port', apiPort], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
for (const stream of [server.stdout, server.stderr]) {
  stream.on('data', (chunk) => { serverLog += chunk; if (serveOnly) process.stdout.write(chunk); });
}

let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  server.kill();
  await database.close().catch(() => undefined);
  process.exit(code);
}
process.on('SIGINT', () => void stop(0));
server.on('exit', (code) => { if (!stopping) { console.error(serverLog.slice(-4000)); void stop(code ?? 1); } });

async function waitForApi() {
  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${api}/v1/products`, { signal: AbortSignal.timeout(120_000) });
      if (response.ok) return;
    } catch { /* Le serveur démarre encore. */ }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`API indisponible.\n${serverLog.slice(-4000)}`);
}

function runScenario(file) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(root, file)], { cwd: root, env, stdio: 'inherit' });
    child.on('exit', (code) => resolve(code === 0));
  });
}

try {
  await waitForApi();
  console.log(`API prête : ${api}`);
  if (serveOnly) {
    // Le client Neon de ce processus passe, lui aussi, par la base locale.
    process.env.KREYA_LOCAL_DB_PORT = databasePort;
    await import('./neon-local-preload.mjs');
    await seedDemo(api, env.DATABASE_URL);
    console.log(`\nComptes de démonstration (mot de passe ${DEMO_PASSWORD}) :`);
    for (const [label, email] of Object.entries(DEMO_ACCOUNTS)) console.log(`  ${label} : ${email}`);
    console.log(`\nOuvre ${api} — Ctrl+C pour arrêter, rien n’est conservé.`);
  }
} catch (error) {
  console.error(error.message);
  await stop(1);
}

if (!serveOnly) {
  const failures = [];
  for (const file of scenarios) {
    console.log(`\n▶ ${file}`);
    if (!await runScenario(file)) failures.push(file);
  }
  console.log(failures.length ? `\n✖ Échecs : ${failures.join(', ')}` : `\n✔ ${scenarios.length} scénario(s) réussi(s)`);
  if (failures.length) console.error(serverLog.slice(-3000));
  await stop(failures.length ? 1 : 0);
}
