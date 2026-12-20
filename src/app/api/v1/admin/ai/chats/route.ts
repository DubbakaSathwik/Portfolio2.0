import { savedChatSchema } from '@/lib/ai-chat';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { aiChats } from '@/server/repositories/aichats';

export const dynamic = 'force-dynamic';

/** Saved AI assistant conversations: the list (newest first) and a new one. */
export const GET = adminRoute('ai.chats.list', {}, async (_req, admin) =>
  json({ items: await aiChats.list(admin) }),
);

export const POST = adminRoute('ai.chats.create', {}, async (req, admin) => {
  const id = await aiChats.create(admin, await readJson(req, savedChatSchema, 1024 * 1024));
  return json({ id }, { status: 201 });
});
