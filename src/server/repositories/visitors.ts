import 'server-only';
import type { Filter } from 'mongodb';
import type { AdminContext } from '../auth/admin';
import { ApiError } from '../http/errors';
import { C, col, type VisitDoc, type VisitorDoc } from './collections';

const PAGES_MAX = 60;
const iso = (d: Date) => d.toISOString();

type Seen = Pick<VisitorDoc, 'ip' | 'geo' | 'device' | 'ua' | 'kind'> & {
  referrer: string;
  reasons: string[];
};

/**
 * Visitor analytics (owner choice 2026-12-05: full detail with a privacy notice). Documents
 * expire 180 days after the last activity (TTL indexes, migration 0004).
 */
export const visitors = {
  /**
   * PUBLIC (visit beacon): records a page view. Creates the visitor and the session as needed.
   * Returns the visitor after the update and whether this view started a new session.
   */
  async view(visitorId: string, sessionId: string, path: string, s: Seen, now = new Date()) {
    const vc = await col<VisitorDoc>(C.visitors);
    const sc = await col<VisitDoc>(C.visits);
    const sid = `${visitorId}:${sessionId}`;
    const session = await sc.findOne({ _id: sid }, { projection: { _id: 1 } });
    const newSession = !session;
    const v = await vc.findOneAndUpdate(
      { _id: visitorId },
      {
        $set: { lastSeen: now, ip: s.ip, geo: s.geo, device: s.device, ua: s.ua, kind: s.kind },
        $inc: { pageViews: 1, visits: newSession ? 1 : 0 },
        $setOnInsert: {
          firstSeen: now,
          engaged: false,
          firstReferrer: s.referrer,
          label: '',
          notifiedDay: '',
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    if (newSession) {
      await sc.updateOne(
        { _id: sid },
        {
          $setOnInsert: {
            visitorId,
            n: v!.visits,
            startedAt: now,
            referrer: s.referrer,
            ip: s.ip,
            geo: s.geo,
            device: s.device,
            kind: s.kind,
            reasons: s.reasons.slice(0, 10),
            engaged: false,
          },
          $set: { lastAt: now },
          $push: { pages: { $each: [{ path, at: now }], $slice: -PAGES_MAX } },
        },
        { upsert: true },
      );
    } else {
      await sc.updateOne(
        { _id: sid },
        { $set: { lastAt: now }, $push: { pages: { $each: [{ path, at: now }], $slice: -PAGES_MAX } } },
      );
    }
    return { visitor: v!, newSession };
  },

  /** PUBLIC: marks real interaction. Returns the visitor if this session had not engaged before. */
  async engage(visitorId: string, sessionId: string, reasons: string[], kind: VisitorDoc['kind']) {
    const sc = await col<VisitDoc>(C.visits);
    const r = await sc.updateOne(
      { _id: `${visitorId}:${sessionId}`, engaged: false },
      { $set: { engaged: true, reasons: reasons.slice(0, 10), kind } },
    );
    if (!r.modifiedCount) return null;
    const vc = await col<VisitorDoc>(C.visitors);
    return vc.findOneAndUpdate({ _id: visitorId }, { $set: { engaged: true } }, { returnDocument: 'after' });
  },

  /**
   * PUBLIC: decides whether this genuine visit triggers an alert. engage() already guarantees one
   * call per session; 'daily' and 'first' also claim the day atomically (once per visitor per day).
   */
  async claimAlert(visitorId: string, rule: 'daily' | 'first' | 'every', day: string, visitNo: number) {
    if (rule === 'every') return true;
    if (rule === 'first' && visitNo !== 1) return false;
    const vc = await col<VisitorDoc>(C.visitors);
    const r = await vc.updateOne(
      { _id: visitorId, notifiedDay: { $ne: day } },
      { $set: { notifiedDay: day } },
    );
    return r.modifiedCount === 1;
  },

  async get(_a: AdminContext, id: string) {
    if (!/^v-[a-z0-9]{12,32}$/.test(id)) throw new ApiError('NOT_FOUND', 'Not found.');
    const vc = await col<VisitorDoc>(C.visitors);
    const v = await vc.findOne({ _id: id });
    if (!v) throw new ApiError('NOT_FOUND', 'That visitor is no longer stored.');
    const sc = await col<VisitDoc>(C.visits);
    const visits = await sc.find({ visitorId: id }).sort({ startedAt: -1 }).limit(100).toArray();
    return {
      ...visitorView(v),
      visits: visits.map((s) => ({
        n: s.n,
        startedAt: iso(s.startedAt),
        lastAt: iso(s.lastAt),
        referrer: s.referrer,
        ip: s.ip,
        geo: s.geo,
        device: s.device,
        kind: s.kind,
        reasons: s.reasons,
        engaged: s.engaged,
        pages: s.pages.map((p) => ({ path: p.path, at: iso(p.at) })),
      })),
    };
  },

  async list(
    _a: AdminContext,
    q: { days: number; kind?: string; q?: string; limit?: number; before?: string },
  ) {
    const vc = await col<VisitorDoc>(C.visitors);
    const since = new Date(Date.now() - q.days * 864e5);
    const f: Filter<VisitorDoc> = { lastSeen: { $gte: since } };
    if (q.kind === 'genuine') Object.assign(f, { kind: 'human', engaged: true });
    else if (q.kind) Object.assign(f, { kind: q.kind });
    if (q.before) f.lastSeen = { $gte: since, $lt: new Date(q.before) };
    if (q.q) {
      const rx = new RegExp(q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 60), 'i');
      f.$or = [
        { _id: rx },
        { label: rx },
        { 'geo.city': rx },
        { 'geo.country': rx },
        { ip: rx },
        { firstReferrer: rx },
      ];
    }
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 100);
    const rows = await vc.find(f).sort({ lastSeen: -1 }).limit(limit).toArray();
    return { items: rows.map(visitorView), next: rows.length === limit ? iso(rows.at(-1)!.lastSeen) : null };
  },

  /** Aggregates for the Analytics page over the last `days`. */
  async stats(_a: AdminContext, days: number) {
    const since = new Date(Date.now() - days * 864e5);
    const vc = await col<VisitorDoc>(C.visitors);
    const sc = await col<VisitDoc>(C.visits);
    const sess = { startedAt: { $gte: since } };
    const top = (field: string, match: object = {}) => [
      { $match: { ...sess, ...match } },
      { $group: { _id: `$${field}`, n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 12 },
    ];
    const human = { kind: 'human' };
    const [totals] = await sc
      .aggregate<{ sessions: number; genuine: number; bots: number; automated: number; pageViews: number }>([
        { $match: sess },
        {
          $group: {
            _id: null,
            sessions: { $sum: 1 },
            genuine: { $sum: { $cond: [{ $and: [{ $eq: ['$kind', 'human'] }, '$engaged'] }, 1, 0] } },
            bots: { $sum: { $cond: [{ $eq: ['$kind', 'bot'] }, 1, 0] } },
            automated: { $sum: { $cond: [{ $eq: ['$kind', 'automated'] }, 1, 0] } },
            pageViews: { $sum: { $size: '$pages' } },
          },
        },
      ])
      .toArray();
    const [visitorTotals] = await vc
      .aggregate<{ visitors: number; returning: number; newVisitors: number }>([
        { $match: { lastSeen: { $gte: since } } },
        {
          $group: {
            _id: null,
            visitors: { $sum: 1 },
            returning: { $sum: { $cond: [{ $gt: ['$visits', 1] }, 1, 0] } },
            newVisitors: { $sum: { $cond: [{ $gte: ['$firstSeen', since] }, 1, 0] } },
          },
        },
      ])
      .toArray();
    const daily = await sc
      .aggregate<{ _id: string; sessions: number; genuine: number; visitors: string[] }>([
        { $match: sess },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$startedAt', timezone: 'Asia/Kolkata' } },
            sessions: { $sum: 1 },
            genuine: { $sum: { $cond: [{ $and: [{ $eq: ['$kind', 'human'] }, '$engaged'] }, 1, 0] } },
            visitors: { $addToSet: '$visitorId' },
          },
        },
        { $sort: { _id: 1 } },
      ])
      .toArray();
    const pages = await sc
      .aggregate<{ _id: string; n: number }>([
        { $match: { ...sess, ...human } },
        { $unwind: '$pages' },
        { $group: { _id: '$pages.path', n: { $sum: 1 } } },
        { $sort: { n: -1 } },
        { $limit: 12 },
      ])
      .toArray();
    const points = await vc
      .aggregate<{ _id: { lat: number; lon: number; city: string; country: string }; n: number }>([
        { $match: { lastSeen: { $gte: since }, kind: 'human', 'geo.lat': { $ne: null } } },
        {
          $group: {
            _id: { lat: '$geo.lat', lon: '$geo.lon', city: '$geo.city', country: '$geo.country' },
            n: { $sum: 1 },
          },
        },
        { $sort: { n: -1 } },
        { $limit: 300 },
      ])
      .toArray();
    const [countries, cities, devices, browsers, oses, referrers, kinds] = await Promise.all([
      sc.aggregate<{ _id: string; n: number }>(top('geo.country', human)).toArray(),
      sc.aggregate<{ _id: string; n: number }>(top('geo.city', human)).toArray(),
      sc.aggregate<{ _id: string; n: number }>(top('device.type', human)).toArray(),
      sc.aggregate<{ _id: string; n: number }>(top('device.browser', human)).toArray(),
      sc.aggregate<{ _id: string; n: number }>(top('device.os', human)).toArray(),
      sc.aggregate<{ _id: string; n: number }>(top('referrer', human)).toArray(),
      sc.aggregate<{ _id: string; n: number }>(top('kind')).toArray(),
    ]);
    const kv = (rows: Array<{ _id: string; n: number }>) => rows.map((r) => ({ key: r._id || '', n: r.n }));
    return {
      days,
      totals: {
        sessions: totals?.sessions ?? 0,
        genuine: totals?.genuine ?? 0,
        bots: totals?.bots ?? 0,
        automated: totals?.automated ?? 0,
        pageViews: totals?.pageViews ?? 0,
        visitors: visitorTotals?.visitors ?? 0,
        returning: visitorTotals?.returning ?? 0,
        newVisitors: visitorTotals?.newVisitors ?? 0,
      },
      daily: daily.map((d) => ({
        day: d._id,
        sessions: d.sessions,
        genuine: d.genuine,
        visitors: d.visitors.length,
      })),
      pages: kv(pages),
      countries: kv(countries),
      cities: kv(cities),
      devices: kv(devices),
      browsers: kv(browsers),
      os: kv(oses),
      referrers: kv(referrers),
      kinds: kv(kinds),
      points: points.map((p) => ({
        lat: p._id.lat,
        lon: p._id.lon,
        city: p._id.city,
        country: p._id.country,
        n: p.n,
      })),
    };
  },

  async setLabel(_a: AdminContext, id: string, label: string) {
    if (!/^v-[a-z0-9]{12,32}$/.test(id)) throw new ApiError('NOT_FOUND', 'Not found.');
    const r = await (
      await col<VisitorDoc>(C.visitors)
    ).updateOne({ _id: id }, { $set: { label: label.trim().slice(0, 80) } });
    if (!r.matchedCount) throw new ApiError('NOT_FOUND', 'That visitor is no longer stored.');
  },

  /** Erases a visitor and all of their visits (privacy request or clean-up). */
  async remove(_a: AdminContext, id: string) {
    if (!/^v-[a-z0-9]{12,32}$/.test(id)) throw new ApiError('NOT_FOUND', 'Not found.');
    const [a] = await Promise.all([
      (await col<VisitorDoc>(C.visitors)).deleteOne({ _id: id }),
      (await col<VisitDoc>(C.visits)).deleteMany({ visitorId: id }),
    ]);
    if (!a.deletedCount) throw new ApiError('NOT_FOUND', 'That visitor is no longer stored.');
  },
};

function visitorView(v: VisitorDoc) {
  return {
    id: v._id,
    firstSeen: iso(v.firstSeen),
    lastSeen: iso(v.lastSeen),
    visits: v.visits,
    pageViews: v.pageViews,
    kind: v.kind,
    engaged: v.engaged,
    ip: v.ip,
    geo: v.geo,
    device: v.device,
    ua: v.ua,
    firstReferrer: v.firstReferrer,
    label: v.label,
  };
}
