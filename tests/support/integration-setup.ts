/**
 * Integration tests run against a REAL MongoDB (local Docker `mongo:7` or the CI service container)
 * and the Firebase Auth EMULATOR. Safety: refuses to run unless the database name contains "test",
 * so a production database can never be dropped by the test suite.
 */
import { afterAll, beforeAll } from 'vitest';

process.env.APP_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017';
process.env.MONGODB_DB = process.env.TEST_MONGODB_DB ?? 'portfolio2_test';
process.env.FIREBASE_PROJECT_ID = 'demo-portfolio';
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
process.env.IP_HASH_SECRET = 'test-ip-hash-secret-0123456789abcdef0123';
process.env.STORAGE_DRIVER = 'fs';
process.env.SITE_URL = 'http://localhost:3000';
// Human check on (App Check). Its verifier is replaced per test file; App Check has no emulator.
process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY = 'test-recaptcha-site-key';

if (!/test/.test(process.env.MONGODB_DB))
  throw new Error('Refusing to run integration tests against a non-test database');

beforeAll(async () => {
  const { resetDatabase } = await import('./db');
  await resetDatabase();
});

afterAll(async () => {
  const { closeDb } = await import('@/server/db/mongo');
  await closeDb();
});
