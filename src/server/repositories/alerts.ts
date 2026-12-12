import 'server-only';
import { createHash } from 'node:crypto';
import { alertSettingsSchema, DEFAULT_ALERT_SETTINGS, type AlertSettings } from '@/lib/alerts';
import { actorName, type Actor, type AdminContext } from '../auth/admin';
import { ApiError } from '../http/errors';
import { C, col, type AlertQueueDoc, type PushDeviceDoc, type SettingsDoc } from './collections';

/* ---------------- alert settings (applies immediately; no publish) ---------------- */
export const alertSettings = {
  /** SYSTEM/PUBLIC: read by the alert dispatcher. Missing or invalid → defaults. */
  async get(): Promise<AlertSettings> {
    const c = await col<SettingsDoc>(C.settings);
    const d = await c.findOne({ _id: 'alerts' });
    const p = alertSettingsSchema.safeParse(d?.value);
    return p.success ? p.data : DEFAULT_ALERT_SETTINGS;
  },
  async save(actor: Actor, value: AlertSettings): Promise<void> {
    const c = await col<SettingsDoc>(C.settings);
    await c.updateOne(
      { _id: 'alerts' },
      {
        $set: { value: alertSettingsSchema.parse(value), updatedAt: new Date(), updatedBy: actorName(actor) },
      },
      { upsert: true },
    );
  },
};

/* ---------------- when each reminder last went out (kept apart from the settings, so saving them never resets it) ---------------- */
export type ReminderStamp = { at: string; result: string };
export const reminderState = {
  async get(): Promise<Record<string, ReminderStamp>> {
    const c = await col<SettingsDoc>(C.settings);
    const v = (await c.findOne({ _id: 'reminder-state' }))?.value;
    if (!v || typeof v !== 'object') return {};
    const out: Record<string, ReminderStamp> = {};
    for (const [id, x] of Object.entries(v as Record<string, unknown>)) {
      const o = x as Partial<ReminderStamp> | null;
      if (o && typeof o.at === 'string' && !Number.isNaN(Date.parse(o.at)))
        out[id] = { at: o.at, result: String(o.result ?? '').slice(0, 200) };
    }
    return out;
  },
  async mark(id: string, at: Date, result: string) {
    if (!/^[a-z0-9]{4,16}$/.test(id)) return;
    const c = await col<SettingsDoc>(C.settings);
    await c.updateOne(
      { _id: 'reminder-state' },
      {
        $set: {
          [`value.${id}`]: { at: at.toISOString(), result: result.slice(0, 200) },
          updatedAt: new Date(),
          updatedBy: 'system',
        },
      },
      { upsert: true },
    );
  },
};

/* ---------------- Telegram digest queue ---------------- */
export const alertQueue = {
  async add(event: string, text: string) {
    const c = await col<AlertQueueDoc>(C.alertQueue);
    await c.insertOne({ event, text: text.slice(0, 4000), at: new Date() });
  },
  async oldest(): Promise<Date | null> {
    const c = await col<AlertQueueDoc>(C.alertQueue);
    return (await c.find({}).sort({ at: 1 }).limit(1).next())?.at ?? null;
  },
  /** Takes up to 50 queued alerts (oldest first) and removes exactly those. */
  async take(): Promise<AlertQueueDoc[]> {
    const c = await col<AlertQueueDoc>(C.alertQueue);
    const items = await c.find({}).sort({ at: 1 }).limit(50).toArray();
    if (items.length) await c.deleteMany({ _id: { $in: items.map((i) => i._id!) } });
    return items;
  },
  async count(): Promise<number> {
    return (await col<AlertQueueDoc>(C.alertQueue)).countDocuments();
  },
};

/* ---------------- phone push devices (FCM tokens) ---------------- */
const tokenId = (t: string) => createHash('sha256').update(t).digest('hex');
export const pushDevices = {
  async add(admin: AdminContext, token: string, label: string) {
    const c = await col<PushDeviceDoc>(C.pushDevices);
    const id = tokenId(token);
    await c.updateOne(
      { _id: id },
      {
        $set: { token, label: label.slice(0, 80) },
        $setOnInsert: { createdAt: new Date(), lastOkAt: null, createdBy: actorName(admin) },
      },
      { upsert: true },
    );
    return id;
  },
  async list(_a: AdminContext) {
    const c = await col<PushDeviceDoc>(C.pushDevices);
    return (await c.find({}).sort({ createdAt: -1 }).limit(50).toArray()).map((d) => ({
      id: d._id,
      label: d.label,
      createdAt: d.createdAt.toISOString(),
      lastOkAt: d.lastOkAt?.toISOString() ?? null,
    }));
  },
  async remove(_a: AdminContext, id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw new ApiError('NOT_FOUND', 'Not found.');
    const r = await (await col<PushDeviceDoc>(C.pushDevices)).deleteOne({ _id: id });
    if (!r.deletedCount) throw new ApiError('NOT_FOUND', 'That device is no longer registered.');
  },
  /** SYSTEM: all tokens for sending. */
  async tokens(): Promise<Array<{ id: string; token: string }>> {
    const c = await col<PushDeviceDoc>(C.pushDevices);
    return (
      await c
        .find({}, { projection: { token: 1 } })
        .limit(50)
        .toArray()
    ).map((d) => ({ id: d._id, token: d.token }));
  },
  /** SYSTEM: how many phones are registered and when one last received a push. */
  async summary(): Promise<{ count: number; lastOkAt: Date | null }> {
    const c = await col<PushDeviceDoc>(C.pushDevices);
    const [count, last] = await Promise.all([
      c.countDocuments(),
      c
        .find({ lastOkAt: { $ne: null } })
        .sort({ lastOkAt: -1 })
        .limit(1)
        .next(),
    ]);
    return { count, lastOkAt: last?.lastOkAt ?? null };
  },
  async markOk(ids: string[]) {
    if (ids.length)
      await (
        await col<PushDeviceDoc>(C.pushDevices)
      ).updateMany({ _id: { $in: ids } }, { $set: { lastOkAt: new Date() } });
  },
  async drop(ids: string[]) {
    if (ids.length) await (await col<PushDeviceDoc>(C.pushDevices)).deleteMany({ _id: { $in: ids } });
  },
};
