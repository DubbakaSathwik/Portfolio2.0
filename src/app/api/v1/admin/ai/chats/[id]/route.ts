import { savedChatSchema } from '@/lib/ai-chat';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { aiChats } from '@/server/repositories/aichats';

export const dynamic = 'force-dynamic';

export const GET = adminRoute<{ id: string }>('ai.chats.get', {}, async (_req, admin, { id }) =>
  json(await aiChats.get(admin, id)),
);
export const PUT = adminRoute<{ id: string }>('ai.chats.update', {}, async (req, admin, { id }) => {
  await aiChats.update(admin, id, await readJson(req, savedChatSchema, 1024 * 1024));
  return json({ ok: true });
});
export const DELETE = adminRoute<{ id: string }>('ai.chats.delete', {}, async (_req, admin, { id }) => {
  await aiChats.remove(admin, id);
  return new Response(null, { status: 204 });
});
