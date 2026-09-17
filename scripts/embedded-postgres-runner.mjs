import { fileURLToPath } from 'node:url';
import path from 'node:path';
import EmbeddedPostgresModule from 'embedded-postgres';

const EmbeddedPostgres = EmbeddedPostgresModule.default || EmbeddedPostgresModule;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const dataDir = path.resolve(rootDir, '.embedded-postgres-data');

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  port: 5432,
  user: 'phoenix',
  password: 'phoenix_dev_only',
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C']
});

async function main() {
  console.log('[PostgreSQL] Initializing/Checking data directory at', dataDir);
  try {
    await pg.initialise();
  } catch (err) {
    // If already initialized, ignore
  }

  console.log('[PostgreSQL] Starting PostgreSQL on port 5432...');
  await pg.start();
  console.log('[PostgreSQL] PostgreSQL started successfully on port 5432.');

  try {
    const client = pg.getPgClient();
    await client.connect();
    const checkDb = await client.query("SELECT 1 FROM pg_database WHERE datname = 'phoenix'");
    if (checkDb.rowCount === 0) {
      console.log('[PostgreSQL] Creating database phoenix with UTF8 encoding...');
      await client.query("CREATE DATABASE phoenix WITH ENCODING 'UTF8' LC_COLLATE = 'C' LC_CTYPE = 'C'");
    }
    await client.end();
  } catch (err) {
    console.log('[PostgreSQL] Database check note:', err.message);
  }

  console.log('[PostgreSQL] Database is ready for connections.');

  const shutdown = async () => {
    console.log('[PostgreSQL] Stopping PostgreSQL server...');
    try {
      await pg.stop();
    } catch (e) {}
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  setInterval(() => {}, 60000);
}

main().catch((err) => {
  console.error('[PostgreSQL] Fatal error starting PostgreSQL:', err);
  process.exit(1);
});
