import 'server-only';
import { createHash } from 'node:crypto';
import type { AdminContext } from '../auth/admin';
import { C, col, type ServerErrorDoc } from './collections';

/** Stored server errors (System check → Diagnostics). Same error = one row with a counter. */
const KEEP_DAYS = 14;
const MAX_ROWS = 300; // past this only existing rows are counted, so a flood cannot fill the database

export const serverErrors = {
  async record(e: { route: string; kind: ServerErrorDoc['kind']; error: string }): Promise<void> {
    const c = await col<ServerErrorDoc>(C.serverErrors);
    const id = createHash('sha256')
      .update(`${e.route}|${e.kind}|${e.error.slice(0, 120)}`)
      .digest('hex')
      .slice(0, 32);
    const now = new Date();
    const full = (await c.estimatedDocumentCount()) >= MAX_ROWS;
    await c.updateOne(
      { _id: id },
      {
        $inc: { count: 1 },
        $set: { lastAt: now, expiresAt: new Date(now.getTime() + KEEP_DAYS * 864e5) },
        $setOnInsert: {
          route: e.route.slice(0, 120),
          kind: e.kind,
          error: e.error.slice(0, 600),
          firstAt: now,
        },
      },
      { upsert: !full },
    );
  },
  async list(_a: AdminContext, limit = 50) {
    const c = await col<ServerErrorDoc>(C.serverErrors);
    const rows = await c
      .find({})
      .sort({ lastAt: -1 })
      .limit(Math.min(Math.max(1, limit), 100))
      .toArray();
    return rows.map((r) => ({
      id: r._id,
      route: r.route,
      kind: r.kind,
      error: r.error,
      count: r.count,
      firstAt: r.firstAt.toISOString(),
      lastAt: r.lastAt.toISOString(),
    }));
  },
  /** How many different errors were seen since `since`, and the latest one. */
  async since(_a: AdminContext, since: Date) {
    const c = await col<ServerErrorDoc>(C.serverErrors);
    const n = await c.countDocuments({ lastAt: { $gte: since } });
    const latest = n
      ? await c
          .find({ lastAt: { $gte: since } })
          .sort({ lastAt: -1 })
          .limit(1)
          .next()
      : null;
    return {
      kinds: n,
      latest: latest ? { route: latest.route, error: latest.error, at: latest.lastAt.toISOString() } : null,
    };
  },
  async clear(_a: AdminContext): Promise<number> {
    return (await (await col<ServerErrorDoc>(C.serverErrors)).deleteMany({})).deletedCount;
  },
};
