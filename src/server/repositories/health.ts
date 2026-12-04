import 'server-only';
import { db } from '../db/mongo';

/** True when the database answers a ping within the driver timeouts. */
export async function ping(): Promise<boolean> {
  try {
    const r = await (await db()).command({ ping: 1 });
    return r.ok === 1;
  } catch {
    return false;
  }
}
