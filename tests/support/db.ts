import { db } from '@/server/db/mongo';
import { runMigrations } from '@/server/migrations';

/** Drops the TEST database and re-applies all migrations (fresh validators, indexes, seed). */
export async function resetDatabase(): Promise<void> {
  const d = await db();
  if (!/test/.test(d.databaseName)) throw new Error('resetDatabase() refused: not a test database');
  await d.dropDatabase();
  await runMigrations(d);
}

export async function testDb() {
  return db();
}
