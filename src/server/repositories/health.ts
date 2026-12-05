import 'server-only';
import { db } from '../db/mongo';
import { C } from './collections';

/** True when the database answers a ping within the driver timeouts. */
export async function ping(): Promise<boolean> {
  try {
    const r = await (await db()).command({ ping: 1 });
    return r.ok === 1;
  } catch {
    return false;
  }
}

/** Round-trip time of a ping in ms (throws if unreachable). */
export async function pingMs(): Promise<number> {
  const t0 = Date.now();
  await (await db()).command({ ping: 1 });
  return Date.now() - t0;
}

export async function appliedMigrations(): Promise<string[]> {
  const rows = await (
    await db()
  )
    .collection<{ _id: string }>(C.migrations)
    .find({}, { projection: { _id: 1 } })
    .toArray();
  return rows.map((r) => r._id).sort();
}

/** Contact messages whose email or Telegram delivery failed in the last `days` days. */
export async function failedDeliveries(days: number): Promise<number> {
  const since = new Date(Date.now() - days * 864e5);
  return (await db()).collection(C.messages).countDocuments({
    createdAt: { $gte: since },
    $or: [{ 'delivery.email': 'failed' }, { 'delivery.telegram': 'failed' }],
  });
}

/** Keys of all recorded media objects (to find content references to deleted uploads). */
export async function mediaKeys(): Promise<Set<string>> {
  const rows = await (
    await db()
  )
    .collection<{ _id: string }>(C.media)
    .find({}, { projection: { _id: 1 } })
    .toArray();
  return new Set(rows.map((r) => r._id));
}
