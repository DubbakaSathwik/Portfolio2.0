import 'server-only';
import { ObjectId, type Filter } from 'mongodb';
import { siteContentSchema, type SiteContent } from '@/lib/content/schema';
import { upgradeContent } from '@/lib/content/upgrade';
import { actorName, type Actor, type AdminContext } from '../auth/admin';
import { ApiError } from '../http/errors';
import {
  C,
  col,
  type ActivityDoc,
  type AnalyticsDoc,
  type DeliveryState,
  type MediaDoc,
  type MessageDoc,
  type NoteDoc,
  type RateLimitDoc,
  type SnapshotDoc,
} from './collections';

const MAX_SNAPSHOTS = 30;
const PAGE_MAX = 100;

/** Parses a hex ObjectId; anything else is "not found" (never a 500, never an operator). */
export function oid(id: string): ObjectId {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ApiError('NOT_FOUND', 'Not found.');
  return new ObjectId(id);
}
const page = (limit?: number) => Math.min(Math.max(1, Math.trunc(limit ?? 50)), PAGE_MAX);
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/* ---------------- snapshots (restore points) ---------------- */
export const snapshots = {
  async create(actor: Actor, reason: string, data: SiteContent): Promise<string> {
    const c = await col<SnapshotDoc>(C.snapshots);
    const r = await c.insertOne({
      reason: reason.slice(0, 120),
      data,
      createdAt: new Date(),
      createdBy: actorName(actor),
    });
    // Keep the newest MAX_SNAPSHOTS.
    const old = await c
      .find({}, { projection: { _id: 1 } })
      .sort({ createdAt: -1 })
      .skip(MAX_SNAPSHOTS)
      .toArray();
    if (old.length) await c.deleteMany({ _id: { $in: old.map((o) => o._id) } });
    return r.insertedId.toHexString();
  },
  async list(_a: AdminContext) {
    const c = await col<SnapshotDoc>(C.snapshots);
    const rows = await c
      .find({}, { projection: { data: 0 } })
      .sort({ createdAt: -1 })
      .limit(MAX_SNAPSHOTS)
      .toArray();
    return rows.map((r) => ({
      id: r._id!.toHexString(),
      reason: r.reason,
      createdAt: iso(r.createdAt),
      createdBy: r.createdBy,
    }));
  },
  async get(_a: AdminContext, id: string): Promise<SiteContent> {
    const c = await col<SnapshotDoc>(C.snapshots);
    const doc = await c.findOne({ _id: oid(id) });
    if (!doc) throw new ApiError('NOT_FOUND', 'That restore point no longer exists.');
    return siteContentSchema.parse(upgradeContent(doc.data));
  },
};

/* ---------------- messages (contact inbox) ---------------- */
export type MessageView = Omit<MessageDoc, '_id' | 'createdAt' | 'updatedAt' | 'phone'> & {
  phone: string;
  id: string;
  createdAt: string | null;
  updatedAt: string | null;
};
const messageView = (m: MessageDoc): MessageView => ({
  id: m._id!.toHexString(),
  name: m.name,
  email: m.email,
  reason: m.reason,
  phone: m.phone ?? '',
  body: m.body,
  source: m.source,
  status: m.status,
  delivery: m.delivery,
  createdAt: iso(m.createdAt),
  updatedAt: iso(m.updatedAt),
});
export const messages = {
  /** PUBLIC (contact form). The caller has validated, rate-limited and human-checked the input. */
  async create(
    m: Pick<MessageDoc, 'name' | 'email' | 'reason' | 'phone' | 'body' | 'source'>,
  ): Promise<string> {
    const c = await col<MessageDoc>(C.messages);
    const now = new Date();
    const r = await c.insertOne({
      name: m.name,
      email: m.email,
      reason: m.reason,
      ...(m.phone ? { phone: m.phone } : {}),
      body: m.body,
      source: m.source,
      status: 'New',
      delivery: { email: 'skipped', telegram: 'skipped' },
      createdAt: now,
      updatedAt: now,
    });
    return r.insertedId.toHexString();
  },
  /** SYSTEM: records the outcome of the email/Telegram delivery for a message just created. */
  async setDelivery(id: string, delivery: { email: DeliveryState; telegram: DeliveryState }) {
    const c = await col<MessageDoc>(C.messages);
    await c.updateOne({ _id: oid(id) }, { $set: { delivery, updatedAt: new Date() } });
  },
  async list(
    _a: AdminContext,
    q: { status?: MessageDoc['status'] | 'Inbox'; limit?: number; before?: string },
  ) {
    const c = await col<MessageDoc>(C.messages);
    const f: Filter<MessageDoc> = {};
    if (q.status === 'Inbox') f.status = { $ne: 'Archived' };
    else if (q.status) f.status = q.status;
    if (q.before) f._id = { $lt: oid(q.before) };
    const rows = await c.find(f).sort({ _id: -1 }).limit(page(q.limit)).toArray();
    return rows.map(messageView);
  },
  async counts(_a: AdminContext) {
    const c = await col<MessageDoc>(C.messages);
    const [unread, total] = await Promise.all([
      c.countDocuments({ status: 'New' }),
      c.estimatedDocumentCount(),
    ]);
    return { unread, total };
  },
  async setStatus(_a: AdminContext, id: string, status: MessageDoc['status']) {
    const c = await col<MessageDoc>(C.messages);
    const r = await c.findOneAndUpdate(
      { _id: oid(id) },
      { $set: { status, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!r) throw new ApiError('NOT_FOUND', 'That message no longer exists.');
    return messageView(r);
  },
  async remove(_a: AdminContext, id: string) {
    const c = await col<MessageDoc>(C.messages);
    const r = await c.deleteOne({ _id: oid(id) });
    if (!r.deletedCount) throw new ApiError('NOT_FOUND', 'That message no longer exists.');
  },
};

/* ---------------- notes ---------------- */
export type NoteInput = Pick<NoteDoc, 'type' | 'title' | 'body' | 'tags' | 'pin' | 'done'> & {
  due: string | null;
};
export type NoteView = Omit<NoteDoc, '_id' | 'due' | 'createdAt' | 'updatedAt'> & {
  id: string;
  due: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};
const noteView = (n: NoteDoc): NoteView => ({
  id: n._id!.toHexString(),
  type: n.type,
  title: n.title,
  body: n.body,
  tags: n.tags,
  pin: n.pin,
  done: n.done,
  due: iso(n.due),
  createdAt: iso(n.createdAt),
  updatedAt: iso(n.updatedAt),
});
const toDue = (s: string | null) => (s ? new Date(s) : null);
export const notes = {
  async list(_a: AdminContext) {
    const c = await col<NoteDoc>(C.notes);
    return (await c.find({}).sort({ pin: -1, updatedAt: -1 }).limit(500).toArray()).map(noteView);
  },
  async create(_a: AdminContext, n: NoteInput) {
    const c = await col<NoteDoc>(C.notes);
    const now = new Date();
    const doc: NoteDoc = { ...n, due: toDue(n.due), createdAt: now, updatedAt: now };
    const r = await c.insertOne(doc);
    return noteView({ ...doc, _id: r.insertedId });
  },
  async update(_a: AdminContext, id: string, patch: Partial<NoteInput>) {
    const c = await col<NoteDoc>(C.notes);
    const set: Partial<NoteDoc> = { updatedAt: new Date() };
    for (const k of ['type', 'title', 'body', 'tags', 'pin', 'done'] as const)
      if (patch[k] !== undefined) Object.assign(set, { [k]: patch[k] });
    if (patch.due !== undefined) set.due = toDue(patch.due);
    const r = await c.findOneAndUpdate({ _id: oid(id) }, { $set: set }, { returnDocument: 'after' });
    if (!r) throw new ApiError('NOT_FOUND', 'That note no longer exists.');
    return noteView(r);
  },
  async remove(_a: AdminContext, id: string) {
    const c = await col<NoteDoc>(C.notes);
    const r = await c.deleteOne({ _id: oid(id) });
    if (!r.deletedCount) throw new ApiError('NOT_FOUND', 'That note no longer exists.');
  },
  async replaceAll(_a: AdminContext, list: NoteInput[]) {
    const c = await col<NoteDoc>(C.notes);
    const now = new Date();
    await c.deleteMany({});
    if (list.length)
      await c.insertMany(list.map((n) => ({ ...n, due: toDue(n.due), createdAt: now, updatedAt: now })));
  },
};

/* ---------------- media (metadata for Netlify Blobs objects) ---------------- */
export const media = {
  async create(admin: AdminContext, m: Omit<MediaDoc, 'createdAt' | 'createdBy'>) {
    const c = await col<MediaDoc>(C.media);
    await c.insertOne({ ...m, createdAt: new Date(), createdBy: actorName(admin) });
  },
  async list(_a: AdminContext) {
    const c = await col<MediaDoc>(C.media);
    const rows = await c.find({}).sort({ createdAt: -1 }).limit(1000).toArray();
    return rows.map((m) => ({
      key: m._id,
      mime: m.mime,
      size: m.size,
      name: m.name,
      alt: m.alt,
      createdAt: iso(m.createdAt),
    }));
  },
  async remove(_a: AdminContext, key: string) {
    const c = await col<MediaDoc>(C.media);
    const r = await c.deleteOne({ _id: key });
    if (!r.deletedCount) throw new ApiError('NOT_FOUND', 'That file no longer exists.');
  },
  /** PUBLIC (media proxy): only the MIME type of a known key. Unknown keys are 404. */
  async publicMeta(key: string): Promise<{ mime: string } | null> {
    const c = await col<MediaDoc>(C.media);
    const m = await c.findOne({ _id: key }, { projection: { mime: 1 } });
    return m ? { mime: m.mime } : null;
  },
};

/* ---------------- analytics (privacy-friendly daily counters) ---------------- */
export const analytics = {
  /** PUBLIC beacon: path is pre-validated; `unique` is a client-side once-per-day flag. */
  async hit(day: string, path: string, unique: boolean) {
    const c = await col<AnalyticsDoc>(C.analytics);
    await c.updateOne(
      { day, path },
      { $inc: { views: 1, uniques: unique ? 1 : 0, downloads: 0 } },
      { upsert: true },
    );
  },
  async download(day: string, resumeId: string) {
    const c = await col<AnalyticsDoc>(C.analytics);
    await c.updateOne(
      { day, path: `resume:${resumeId}` },
      { $inc: { views: 0, uniques: 0, downloads: 1 } },
      { upsert: true },
    );
  },
  async summary(_a: AdminContext, days: number) {
    const c = await col<AnalyticsDoc>(C.analytics);
    const since = new Date(Date.now() - (Math.min(Math.max(days, 1), 365) - 1) * 864e5)
      .toISOString()
      .slice(0, 10);
    const rows = await c
      .find({ day: { $gte: since } }, { projection: { _id: 0 } })
      .sort({ day: 1 })
      .limit(20_000)
      .toArray();
    return rows;
  },
};

/* ---------------- activity log ---------------- */
export const activity = {
  async record(actor: Actor, action: string, detail = '') {
    const c = await col<ActivityDoc>(C.activity);
    await c.insertOne({
      at: new Date(),
      actor: actorName(actor),
      action: action.slice(0, 60),
      detail: detail.slice(0, 300),
    });
  },
  async list(_a: AdminContext, limit?: number) {
    const c = await col<ActivityDoc>(C.activity);
    const rows = await c.find({}).sort({ at: -1 }).limit(page(limit)).toArray();
    return rows.map((r) => ({ at: iso(r.at), actor: r.actor, action: r.action, detail: r.detail }));
  },
};

/* ---------------- rate limits (fixed windows, TTL-expired) ---------------- */
export const rateLimits = {
  /**
   * Atomically counts one request for `key` in the current window.
   * Returns ok=false (with seconds until the window resets) once `limit` is exceeded.
   */
  async consume(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfter: number }> {
    const c = await col<RateLimitDoc>(C.rateLimits);
    const now = Date.now();
    const start = Math.floor(now / (windowSec * 1000)) * windowSec * 1000;
    const expiresAt = new Date(start + windowSec * 1000);
    const r = await c.findOneAndUpdate(
      { _id: `${key}:${start}` },
      { $inc: { n: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: 'after' },
    );
    const n = r?.n ?? 1;
    return { ok: n <= limit, retryAfter: Math.max(1, Math.ceil((expiresAt.getTime() - now) / 1000)) };
  },
  /** How many times `key` was consumed in the current window (default: one day). */
  async count(key: string, windowSec = 86_400): Promise<number> {
    const start = Math.floor(Date.now() / (windowSec * 1000)) * windowSec * 1000;
    const d = await (await col<RateLimitDoc>(C.rateLimits)).findOne({ _id: `${key}:${start}` });
    return d?.n ?? 0;
  },
};
