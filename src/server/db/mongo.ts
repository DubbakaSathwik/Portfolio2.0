import 'server-only';
import { MongoClient, type Db } from 'mongodb';
import { env } from '../env';

/**
 * One MongoClient per function instance, reused across requests (serverless best practice).
 * Small pool: Netlify functions handle one request at a time per instance.
 * Only src/server/repositories/** and src/server/migrations/** may import this module
 * (enforced by tests/architecture.test.ts).
 */
const g = globalThis as unknown as { __mongo?: { client: MongoClient; promise: Promise<MongoClient> } };

function client(): Promise<MongoClient> {
  if (!g.__mongo) {
    const c = new MongoClient(env().MONGODB_URI, {
      maxPoolSize: 5,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5_000,
      connectTimeoutMS: 8_000,
      socketTimeoutMS: 20_000,
      appName: 'portfolio2',
    });
    const promise = c.connect().catch((e: unknown) => {
      g.__mongo = undefined; // allow a retry on the next request
      throw e;
    });
    g.__mongo = { client: c, promise };
  }
  return g.__mongo.promise;
}

export async function db(): Promise<Db> {
  return (await client()).db(env().MONGODB_DB);
}

export async function closeDb(): Promise<void> {
  const m = g.__mongo;
  g.__mongo = undefined;
  if (m) await (await m.promise).close();
}
