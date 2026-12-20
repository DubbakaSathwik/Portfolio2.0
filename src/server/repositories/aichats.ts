import 'server-only';
import { ObjectId } from 'mongodb';
import { MAX_CHATS, type SavedChat } from '@/lib/ai-chat';
import type { AdminContext } from '../auth/admin';
import { ApiError } from '../http/errors';
import { C, col, type AiChatDoc } from './collections';

/**
 * Saved conversations of the CMS AI assistant, so the owner can resume where they left off.
 * Every operation is scoped to the calling admin's uid: one admin can never read or change
 * another's chats, even with a valid id. At most MAX_CHATS are kept; the oldest go first.
 */
const oid = (id: string) => {
  if (!/^[a-f0-9]{24}$/.test(id)) throw new ApiError('NOT_FOUND', 'That chat no longer exists.');
  return new ObjectId(id);
};
const gone = () => new ApiError('NOT_FOUND', 'That chat no longer exists.');

export const aiChats = {
  async list(admin: AdminContext) {
    const c = await col<AiChatDoc>(C.aiChats);
    const docs = await c
      .find({ uid: admin.uid }, { projection: { title: 1, updatedAt: 1, msgs: { $slice: 0 }, secs: 1 } })
      .sort({ updatedAt: -1 })
      .limit(MAX_CHATS)
      .toArray();
    // message counts need the array length: a second cheap aggregation over the same few documents
    const counts = new Map(
      (
        await c
          .aggregate<{ _id: ObjectId; n: number }>([
            { $match: { uid: admin.uid } },
            { $project: { n: { $size: '$msgs' } } },
          ])
          .toArray()
      ).map((x) => [x._id.toHexString(), x.n]),
    );
    return docs.map((d) => ({
      id: d._id!.toHexString(),
      title: d.title,
      updatedAt: d.updatedAt.toISOString(),
      count: counts.get(d._id!.toHexString()) ?? 0,
    }));
  },
  async get(admin: AdminContext, id: string) {
    const d = await (await col<AiChatDoc>(C.aiChats)).findOne({ _id: oid(id), uid: admin.uid });
    if (!d) throw gone();
    return {
      id: d._id!.toHexString(),
      title: d.title,
      secs: d.secs,
      msgs: d.msgs,
      updatedAt: d.updatedAt.toISOString(),
    };
  },
  async create(admin: AdminContext, v: SavedChat): Promise<string> {
    const c = await col<AiChatDoc>(C.aiChats);
    const now = new Date();
    const r = await c.insertOne({
      uid: admin.uid,
      title: v.title,
      secs: v.secs,
      msgs: v.msgs,
      createdAt: now,
      updatedAt: now,
    });
    // keep the newest MAX_CHATS
    const old = await c
      .find({ uid: admin.uid }, { projection: { _id: 1 } })
      .sort({ updatedAt: -1 })
      .skip(MAX_CHATS)
      .toArray();
    if (old.length) await c.deleteMany({ uid: admin.uid, _id: { $in: old.map((d) => d._id!) } });
    return r.insertedId.toHexString();
  },
  async update(admin: AdminContext, id: string, v: SavedChat) {
    const r = await (
      await col<AiChatDoc>(C.aiChats)
    ).updateOne(
      { _id: oid(id), uid: admin.uid },
      { $set: { title: v.title, secs: v.secs, msgs: v.msgs, updatedAt: new Date() } },
    );
    if (!r.matchedCount) throw gone();
  },
  async remove(admin: AdminContext, id: string) {
    const r = await (await col<AiChatDoc>(C.aiChats)).deleteOne({ _id: oid(id), uid: admin.uid });
    if (!r.deletedCount) throw gone();
  },
};
