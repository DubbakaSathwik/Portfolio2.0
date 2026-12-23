import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { C, col, type AdminOtpDoc, type AdminSessionDoc } from './collections';

/**
 * Telegram sign-in codes and the browser sessions they unlock. Only hashes are stored: the code
 * as a keyed hash (see services/admin-otp.ts), the session cookie as a plain SHA-256 (it is a
 * 256-bit random value, so it cannot be guessed from its hash).
 */
export const SESSION_HOURS = 12;
export const MAX_SESSIONS = 10;
const sha = (v: string) => createHash('sha256').update(v).digest('hex');
/** The part of a session's id that may be shown and used to refer to it (not enough to use it). */
const publicId = (id: string) => id.slice(0, 16);

export const otpStore = {
  async put(uid: string, hash: string, ttlSec: number) {
    const now = new Date();
    await (
      await col<AdminOtpDoc>(C.adminOtp)
    ).replaceOne(
      { _id: uid },
      { hash, expiresAt: new Date(now.getTime() + ttlSec * 1000), attempts: 0, sentAt: now },
      { upsert: true },
    );
  },
  async get(uid: string) {
    return (await col<AdminOtpDoc>(C.adminOtp)).findOne({ _id: uid });
  },
  /** Counts one wrong/any try and returns the new count. */
  async bump(uid: string): Promise<number> {
    const d = await (
      await col<AdminOtpDoc>(C.adminOtp)
    ).findOneAndUpdate({ _id: uid }, { $inc: { attempts: 1 } }, { returnDocument: 'after' });
    return d?.attempts ?? 99;
  },
  async clear(uid: string) {
    await (await col<AdminOtpDoc>(C.adminOtp)).deleteOne({ _id: uid });
  },
};

export type SessionView = {
  id: string;
  device: string;
  place: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
};

export const adminSessions = {
  /** Creates a session and returns its secret (set it as the cookie; it is shown only once). */
  async create(uid: string, email: string, meta: { device: string; place: string }): Promise<string> {
    const c = await col<AdminSessionDoc>(C.adminSessions);
    const now = new Date();
    await c.deleteMany({ expiresAt: { $lt: now } });
    const token = randomBytes(32).toString('base64url');
    await c.insertOne({
      _id: sha(token),
      uid,
      email,
      createdAt: now,
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + SESSION_HOURS * 3600_000),
      device: meta.device.slice(0, 160),
      place: meta.place.slice(0, 120),
    });
    // keep the newest MAX_SESSIONS per admin
    const extra = await c
      .find({ uid }, { projection: { _id: 1 } })
      .sort({ createdAt: -1 })
      .skip(MAX_SESSIONS)
      .toArray();
    if (extra.length) await c.deleteMany({ _id: { $in: extra.map((d) => d._id) } });
    return token;
  },
  /** The session id (hash) if this secret is a live session of this admin, else null. */
  async verify(token: string, uid: string): Promise<string | null> {
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
    const c = await col<AdminSessionDoc>(C.adminSessions);
    const id = sha(token);
    const d = await c.findOne({ _id: id, uid });
    if (!d || d.expiresAt.getTime() <= Date.now()) return null;
    if (Date.now() - d.lastSeenAt.getTime() > 60_000)
      await c.updateOne({ _id: id }, { $set: { lastSeenAt: new Date() } });
    return id;
  },
  async list(uid: string, currentId: string | null): Promise<SessionView[]> {
    const docs = await (
      await col<AdminSessionDoc>(C.adminSessions)
    )
      .find({ uid, expiresAt: { $gt: new Date() } })
      .sort({ lastSeenAt: -1 })
      .toArray();
    return docs.map((d) => ({
      id: publicId(d._id),
      device: d.device,
      place: d.place,
      createdAt: d.createdAt.toISOString(),
      lastSeenAt: d.lastSeenAt.toISOString(),
      current: d._id === currentId,
    }));
  },
  async count(): Promise<number> {
    return (await col<AdminSessionDoc>(C.adminSessions)).countDocuments({ expiresAt: { $gt: new Date() } });
  },
  /** Ends one session by its public id; true if it existed. */
  async revoke(uid: string, id: string): Promise<boolean> {
    if (!/^[a-f0-9]{16}$/.test(id)) return false;
    const r = await (
      await col<AdminSessionDoc>(C.adminSessions)
    ).deleteOne({ uid, _id: { $regex: `^${id}` } });
    return r.deletedCount > 0;
  },
  /** Ends every session of every admin, except `keepId` when given. Returns the uids that had one. */
  async revokeAll(keepId: string | null): Promise<string[]> {
    const c = await col<AdminSessionDoc>(C.adminSessions);
    const filter = keepId ? { _id: { $ne: keepId } } : {};
    const uids = await c.distinct('uid', filter);
    await c.deleteMany(filter);
    return uids;
  },
  async endOne(id: string) {
    await (await col<AdminSessionDoc>(C.adminSessions)).deleteOne({ _id: id });
  },
};
