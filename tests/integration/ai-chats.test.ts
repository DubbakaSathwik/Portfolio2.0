/**
 * CMS AI assistant: saved conversations (History) and follow-ups. Real MongoDB and Auth emulator;
 * only the AI provider's HTTP is stubbed.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as chat from '@/app/api/v1/admin/ai/chat/route';
import * as chats from '@/app/api/v1/admin/ai/chats/route';
import * as one from '@/app/api/v1/admin/ai/chats/[id]/route';
import { MAX_CHATS, type SavedMsg } from '@/lib/ai-chat';
import { resetEnvCache } from '@/server/env';
import { bearer, tokenFor } from '../support/auth';
import { call, stubFetch } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

const GROQ = /^https:\/\/api\.groq\.com\//;
const sse = (text: string) =>
  new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, {
    headers: { 'content-type': 'text/event-stream' },
  });
const q = (content: string): SavedMsg => ({ role: 'user', content });
const a = (content: string): SavedMsg => ({ role: 'assistant', content });

let H: Record<string, string>; // the owner
let H2: Record<string, string>; // another admin
let restore = () => {};
beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
  H2 = bearer((await tokenFor({ admin: true })).token);
});
afterEach(async () => {
  restore();
  restore = () => {};
  delete process.env.GROQ_API_KEY;
  resetEnvCache();
  await (await testDb()).collection('ai_chats').deleteMany({});
});

const create = async (headers = H, body: Record<string, unknown> = {}) =>
  call(chats.POST, {
    method: 'POST',
    headers,
    body: { title: 'Bio', secs: ['about'], msgs: [q('Write a bio'), a('Here it is')], ...body },
  });

describe('saved chats', () => {
  it('need an admin, and validate what they store', async () => {
    expect((await call(chats.GET)).status).toBe(401);
    expect((await call(chats.POST, { method: 'POST', body: {} })).status).toBe(401);
    expect((await create(H, { msgs: [] })).status).toBe(400);
    expect((await create(H, { secs: ['nope'] })).status).toBe(400);
    expect((await create(H, { msgs: [{ role: 'system', content: 'x' }] })).status).toBe(400);
    expect((await create(H, { extra: 1 })).status).toBe(400);
  });

  it('create → list → open → update → delete', async () => {
    const made = await create();
    expect(made.status).toBe(201);
    const id = made.json.id as string;
    expect(id).toMatch(/^[a-f0-9]{24}$/);

    const l = (await call(chats.GET, { headers: H })).json.items as Array<{
      id: string;
      title: string;
      count: number;
    }>;
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ id, title: 'Bio', count: 2 });
    expect(JSON.stringify(l)).not.toContain('Here it is'); // the list carries no message text

    const g = await call(one.GET, { headers: H, params: { id } });
    expect(g.json).toMatchObject({ id, title: 'Bio', secs: ['about'] });
    expect(g.json.msgs).toEqual([q('Write a bio'), a('Here it is')]);

    const upd = await call(one.PUT, {
      method: 'PUT',
      headers: H,
      params: { id },
      body: {
        title: 'Bio',
        secs: ['about', 'hero'],
        msgs: [q('Write a bio'), a('Here it is'), { ...q('Shorter'), fu: 1 }, a('Short')],
      },
    });
    expect(upd.status).toBe(200);
    const g2 = await call(one.GET, { headers: H, params: { id } });
    expect(g2.json.secs).toEqual(['about', 'hero']);
    expect((g2.json.msgs as SavedMsg[])[2]).toEqual({ role: 'user', content: 'Shorter', fu: 1 });

    expect((await call(one.DELETE, { method: 'DELETE', headers: H, params: { id } })).status).toBe(204);
    expect((await call(one.GET, { headers: H, params: { id } })).status).toBe(404);
    expect((await call(one.DELETE, { method: 'DELETE', headers: H, params: { id } })).status).toBe(404);
  });

  it('lists the newest first', async () => {
    const first = (await create(H, { title: 'First' })).json.id as string;
    await new Promise((r) => setTimeout(r, 15));
    await create(H, { title: 'Second' });
    await new Promise((r) => setTimeout(r, 15));
    await call(one.PUT, {
      method: 'PUT',
      headers: H,
      params: { id: first },
      body: { title: 'First', secs: [], msgs: [q('x')] },
    });
    const titles = ((await call(chats.GET, { headers: H })).json.items as Array<{ title: string }>).map(
      (x) => x.title,
    );
    expect(titles).toEqual(['First', 'Second']); // an updated chat moves to the top
  });

  it('are private to their admin: another admin cannot list, read, change or delete them', async () => {
    const id = (await create()).json.id as string;
    expect(((await call(chats.GET, { headers: H2 })).json.items as unknown[]).length).toBe(0);
    expect((await call(one.GET, { headers: H2, params: { id } })).status).toBe(404);
    expect(
      (
        await call(one.PUT, {
          method: 'PUT',
          headers: H2,
          params: { id },
          body: { title: 'Hacked', secs: [], msgs: [q('x')] },
        })
      ).status,
    ).toBe(404);
    expect((await call(one.DELETE, { method: 'DELETE', headers: H2, params: { id } })).status).toBe(404);
    expect((await call(one.GET, { headers: H, params: { id } })).json.title).toBe('Bio'); // untouched
  });

  it('refuse a malformed id (no database lookup with it)', async () => {
    for (const id of ['x', '..', '{"$ne":1}', 'a'.repeat(23), 'g'.repeat(24)])
      expect((await call(one.GET, { headers: H, params: { id } })).status).toBe(404);
  });

  it(`keep the newest ${MAX_CHATS} per admin, and never prune another admin's`, async () => {
    const d = await testDb();
    const now = Date.now();
    await d.collection('ai_chats').insertMany(
      Array.from({ length: MAX_CHATS }, (_, i) => ({
        uid: 'someone',
        title: `old ${i}`,
        secs: [],
        msgs: [q('x')],
        createdAt: new Date(now - 100_000 + i),
        updatedAt: new Date(now - 100_000 + i),
      })),
    );
    // creating chats for this admin never prunes another admin's
    for (let i = 0; i < 3; i++) await create(H, { title: `mine ${i}` });
    expect(await d.collection('ai_chats').countDocuments({ uid: 'someone' })).toBe(MAX_CHATS);
    expect(((await call(chats.GET, { headers: H })).json.items as unknown[]).length).toBe(3);
  });
});

describe('the assistant takes a question plus at most 3 chosen answers', () => {
  const ask = (messages: unknown[]) =>
    call(chat.POST, { method: 'POST', headers: H, body: { messages, sections: ['about'] } });
  const withKey = () => {
    process.env.GROQ_API_KEY = 'g';
    resetEnvCache();
    const sent: { messages: Array<{ role: string; content: string }> }[] = [];
    const s = stubFetch([
      {
        match: GROQ,
        respond: (_u, init) => {
          sent.push(JSON.parse(String(init?.body)));
          return sse('ok');
        },
      },
    ]);
    restore = s.restore;
    return sent;
  };

  it('sends only the question and the chosen pairs to the AI', async () => {
    const sent = withKey();
    const r = await ask([q('Q1'), a('A1'), q('Q3'), a('A3'), q('Follow up please')]);
    expect(r.status).toBe(200);
    const m = sent[0]!.messages;
    expect(m[0]!.role).toBe('system');
    expect(m.slice(1)).toEqual([
      { role: 'user', content: 'Q1' },
      { role: 'assistant', content: 'A1' },
      { role: 'user', content: 'Q3' },
      { role: 'assistant', content: 'A3' },
      { role: 'user', content: 'Follow up please' },
    ]);
  });

  it('a lone question carries no history', async () => {
    const sent = withKey();
    expect((await ask([q('Hello')])).status).toBe(200);
    expect(sent[0]!.messages.slice(1)).toEqual([{ role: 'user', content: 'Hello' }]);
  });

  it('refuses a fourth pair, an answer as the last message, and messages out of order', async () => {
    const sent = withKey();
    const four = [q('1'), a('1'), q('2'), a('2'), q('3'), a('3'), q('4'), a('4'), q('new')];
    expect((await ask(four)).status).toBe(400);
    expect((await ask([q('1'), a('1')])).status).toBe(400);
    expect((await ask([q('1'), q('2')])).status).toBe(400);
    expect((await ask([a('1'), q('2'), a('3')])).status).toBe(400);
    expect((await ask([])).status).toBe(400);
    expect(sent).toHaveLength(0); // nothing reached the AI
  });
});
