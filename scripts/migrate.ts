/**
 * Applies pending migrations to the database in MONGODB_URI / MONGODB_DB.
 *   npm run migrate              apply
 *   npm run migrate -- --dry-run list pending migrations only
 * Loads .env.local / .env like Next.js does. Prints migration ids only, never the connection string.
 */
import nextEnv from '@next/env';
import { MongoClient } from 'mongodb';
import { runMigrations } from '../src/server/migrations';

nextEnv.loadEnvConfig(process.cwd());
const uri = process.env.MONGODB_URI;
const name = process.env.MONGODB_DB;
if (!uri || !name) {
  console.error('Set MONGODB_URI and MONGODB_DB (see .env.example).');
  process.exit(1);
}
const dryRun = process.argv.includes('--dry-run');
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000, appName: 'portfolio2-migrate' });
try {
  await client.connect();
  console.info(`Database: ${name}${dryRun ? ' (dry run)' : ''}`);
  const r = await runMigrations(client.db(name), { dryRun, log: (m) => console.info(' ', m) });
  console.info(dryRun ? `${r.pending.length} pending` : `${r.applied.length} applied, database up to date`);
} finally {
  await client.close();
}
