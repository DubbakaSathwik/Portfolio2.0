import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { MESSAGE_STATUS } from '@/lib/records';
import { messages } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

const q = z
  .object({
    status: z.enum([...MESSAGE_STATUS, 'Inbox']).optional(),
    before: z
      .string()
      .regex(/^[a-f0-9]{24}$/)
      .optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

/** Paginated (newest first, cursor = `before` id). */
export const GET = adminRoute('messages.list', {}, async (req, admin) => {
  const query = q.parse(Object.fromEntries(new URL(req.url).searchParams));
  const [items, counts] = await Promise.all([messages.list(admin, query), messages.counts(admin)]);
  return json({
    items,
    ...counts,
    next: items.length === (query.limit ?? 50) ? (items.at(-1)?.id ?? null) : null,
  });
});
