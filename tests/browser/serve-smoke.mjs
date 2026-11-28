import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const phpLocalIni = path.join(root, '.php-local.ini');
const phpArgsPrefix = fs.existsSync(phpLocalIni) ? ['-c', phpLocalIni] : [];

const dbPath = path.join(root, 'storage', 'framework', 'testing', 'playwright-smoke.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
fs.writeFileSync(dbPath, '');

const env = {
  ...process.env,
  APP_ENV: 'testing',
  APP_DEBUG: 'false',
  APP_URL: 'http://127.0.0.1:4173',
  APP_KEY: 'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  DB_CONNECTION: 'sqlite',
  DB_DATABASE: dbPath,
  SESSION_DRIVER: 'database',
  SESSION_SECURE_COOKIE: 'false',
  CACHE_STORE: 'database',
  QUEUE_CONNECTION: 'sync',
  MAIL_MAILER: 'log',
  CAMPUS_EMAIL_DELIVERY_MODE: 'redirect',
  CAMPUS_EMAIL_REDIRECT_TO: 'anwar.mounir@centrale-casablanca.ma',
  DEMO_SEED_ENABLED: 'true',
  DEMO_PASSWORD: 'Smoke-only-password-123',
};

if (!fs.existsSync(path.join(root, 'public', 'build', 'manifest.json'))) {
  const build = spawnSync(process.execPath, [
    path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
    'build',
    '--configLoader',
    'runner',
  ], { env, stdio: 'inherit' });
  if (build.status !== 0) process.exit(build.status || 1);
}

const seed = spawnSync('php', [...phpArgsPrefix, 'artisan', 'migrate:fresh', '--seed', '--force'], {
  env,
  stdio: 'inherit',
});
if (seed.status !== 0) process.exit(seed.status || 1);

const server = spawn('php', [
  ...phpArgsPrefix,
  '-S',
  '127.0.0.1:4173',
  '-t',
  'public',
  path.join('tests', 'browser', 'router.php'),
], { env, stdio: 'inherit' });

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.kill(signal));
}
server.on('exit', (code) => process.exit(code || 0));
