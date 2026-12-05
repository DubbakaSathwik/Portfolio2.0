import 'server-only';
import { istDay } from '@/lib/visitor';
import { db } from '../db/mongo';
import { log } from '../log';
import {
  C,
  col,
  USAGE_FIELDS,
  type MediaDoc,
  type MessageDoc,
  type UsageDoc,
  type UsageField,
} from './collections';

/** "2026-12": the current month in India time (the owner's month). */
export const usageMonth = (d: Date = new Date()) => istDay(d).slice(0, 7);

export const usage = {
  /**
   * SYSTEM: counts one use of a metered service. Never throws: counting must not break the
   * email, alert or request it describes.
   */
  async bump(field: UsageField, n = 1): Promise<void> {
    if (n <= 0) return;
    try {
      const c = await col<UsageDoc>(C.usage);
      await c.updateOne(
        { _id: usageMonth() },
        { $inc: { [field]: n }, $set: { updatedAt: new Date() } },
        { upsert: true },
      );
    } catch (err) {
      log.warn('usage.bump_failed', { field, err: String(err) });
    }
  },
  /** ADMIN: the last `months` months, newest first, with every counter present. */
  async months(months: number): Promise<Array<{ month: string } & Record<UsageField, number>>> {
    const c = await col<UsageDoc>(C.usage);
    const rows = await c.find({}).sort({ _id: -1 }).limit(months).toArray();
    return rows.map((r) => ({
      month: r._id,
      ...(Object.fromEntries(USAGE_FIELDS.map((f) => [f, r[f] ?? 0])) as Record<UsageField, number>),
    }));
  },

  /** ADMIN: database size (as MongoDB reports it) and each collection's share. */
  async database() {
    const d = await db();
    const stats = (await d.command({ dbStats: 1, scale: 1 })) as {
      dataSize: number;
      storageSize: number;
      indexSize: number;
      objects: number;
    };
    const names = (await d.listCollections({}, { nameOnly: true }).toArray())
      .map((c) => c.name)
      .filter((n) => !n.startsWith('system.'));
    const collections = await Promise.all(
      names.map(async (name) => {
        try {
          const [s] = await d
            .collection(name)
            .aggregate<{
              storageStats: { count: number; size: number; storageSize: number; totalIndexSize: number };
            }>([{ $collStats: { storageStats: {} } }])
            .toArray();
          const st = s?.storageStats;
          return {
            name,
            count: st?.count ?? 0,
            dataBytes: st?.size ?? 0,
            storageBytes: st?.storageSize ?? 0,
            indexBytes: st?.totalIndexSize ?? 0,
          };
        } catch (err) {
          log.warn('usage.collstats_failed', { name, err: String(err) });
          return {
            name,
            count: await d.collection(name).estimatedDocumentCount(),
            dataBytes: 0,
            storageBytes: 0,
            indexBytes: 0,
          };
        }
      }),
    );
    collections.sort((a, b) => b.dataBytes + b.indexBytes - (a.dataBytes + a.indexBytes));

    return {
      name: d.databaseName,
      dataBytes: stats.dataSize,
      storageBytes: stats.storageSize,
      indexBytes: stats.indexSize,
      documents: stats.objects,
      collections,
    };
  },
  /** ADMIN: number and total size of uploaded media files (from their records). */
  async media() {
    const [mediaAgg] = await (
      await col<MediaDoc>(C.media)
    )
      .aggregate<{ files: number; bytes: number }>([
        { $group: { _id: null, files: { $sum: 1 }, bytes: { $sum: '$size' } } },
      ])
      .toArray();
    return { files: mediaAgg?.files ?? 0, bytes: mediaAgg?.bytes ?? 0 };
  },
  /** ADMIN: page views, resume downloads and messages received since the start of `month`. */
  async monthTotals(month: string) {
    const monthStart = new Date(`${month}-01T00:00:00+05:30`);
    const [views, messages] = await Promise.all([
      (await col<{ day: string; views: number; downloads: number }>(C.analytics))
        .aggregate<{ views: number; downloads: number }>([
          { $match: { day: { $gte: `${month}-01` } } },
          { $group: { _id: null, views: { $sum: '$views' }, downloads: { $sum: '$downloads' } } },
        ])
        .toArray(),
      (await col<MessageDoc>(C.messages)).countDocuments({ createdAt: { $gte: monthStart } }),
    ]);
    return { pageViews: views[0]?.views ?? 0, resumeDownloads: views[0]?.downloads ?? 0, messages };
  },
};
