import { describe, expect, it } from 'vitest';
import {
  buildContext,
  canFollowUp,
  chatTitle,
  MAX_FOLLOWUPS,
  savedChatSchema,
  SEND_MSG_MAX,
  validFollowUpShape,
  type SavedMsg,
} from '@/lib/ai-chat';

const u = (content: string, extra: Partial<SavedMsg> = {}): SavedMsg => ({ role: 'user', content, ...extra });
const a = (content: string, extra: Partial<SavedMsg> = {}): SavedMsg => ({
  role: 'assistant',
  content,
  ...extra,
});
/** Q1 A1 Q2 A2 Q3 A3 Q4 A4 → answers sit at 1, 3, 5, 7 */
const chat = [u('Q1'), a('A1'), u('Q2'), a('A2'), u('Q3'), a('A3'), u('Q4'), a('A4')];

describe('buildContext: only the chosen answers travel with a question', () => {
  it('sends a question alone when nothing is picked', () => {
    expect(buildContext(chat, [], 'Next?')).toEqual([{ role: 'user', content: 'Next?' }]);
  });
  it('attaches each picked question + answer pair, oldest first, then the new question', () => {
    expect(buildContext(chat, [5, 1], 'More on these')).toEqual([
      { role: 'user', content: 'Q1' },
      { role: 'assistant', content: 'A1' },
      { role: 'user', content: 'Q3' },
      { role: 'assistant', content: 'A3' },
      { role: 'user', content: 'More on these' },
    ]);
  });
  it('never attaches more than 3 pairs (the most recent ones) and ignores repeats', () => {
    const out = buildContext(chat, [1, 3, 5, 7, 7, 1], 'x');
    expect(out).toHaveLength(MAX_FOLLOWUPS * 2 + 1);
    expect(out.map((m) => m.content)).toEqual(['Q2', 'A2', 'Q3', 'A3', 'Q4', 'A4', 'x']);
  });
  it('ignores picks that are not a real answer: a question, an error, out of range, not a number', () => {
    const withError = [u('Q1'), a('A1'), u('Q2'), a('It failed', { error: true })];
    expect(buildContext(withError, [0, 2, 3, 99, -1, 1.5, Number.NaN], 'x')).toEqual([
      { role: 'user', content: 'x' },
    ]);
  });
  it('cuts very long messages to what one call may carry', () => {
    const long = 'z'.repeat(SEND_MSG_MAX + 500);
    const out = buildContext([u(long), a(long)], [1], long);
    expect(out.every((m) => m.content.length === SEND_MSG_MAX)).toBe(true);
  });
});

describe('canFollowUp', () => {
  it('is true only for an answer that has its question right before it', () => {
    expect(canFollowUp(chat, 1)).toBe(true);
    expect(canFollowUp(chat, 0)).toBe(false); // a question
    expect(canFollowUp([a('orphan')], 0)).toBe(false); // no question before it
    expect(canFollowUp([u('Q'), a('err', { error: true })], 1)).toBe(false);
    expect(canFollowUp([u('Q'), a('')], 1)).toBe(false); // still streaming
    expect(canFollowUp(chat, 42)).toBe(false);
  });
});

describe('validFollowUpShape (what the server accepts)', () => {
  const roles = (...r: Array<'u' | 'a'>) => r.map((x) => ({ role: x === 'u' ? 'user' : 'assistant' }));
  it('accepts a lone question and up to three pairs before it', () => {
    expect(validFollowUpShape(roles('u'))).toBe(true);
    expect(validFollowUpShape(roles('u', 'a', 'u'))).toBe(true);
    expect(validFollowUpShape(roles('u', 'a', 'u', 'a', 'u', 'a', 'u'))).toBe(true);
  });
  it('refuses four pairs, an answer last, nothing, and out-of-order roles', () => {
    expect(validFollowUpShape(roles('u', 'a', 'u', 'a', 'u', 'a', 'u', 'a', 'u'))).toBe(false);
    expect(validFollowUpShape(roles('u', 'a'))).toBe(false);
    expect(validFollowUpShape([])).toBe(false);
    expect(validFollowUpShape(roles('u', 'u', 'u'))).toBe(false);
    expect(validFollowUpShape(roles('a', 'u', 'a'))).toBe(false);
  });
});

describe('saved chat schema and title', () => {
  const ok = { title: 'Bio', secs: ['about'], msgs: [u('Hi'), a('Hello', {})] };
  it('accepts a normal chat and a follow-up marker', () => {
    expect(savedChatSchema.safeParse(ok).success).toBe(true);
    expect(savedChatSchema.safeParse({ ...ok, msgs: [u('Q', { fu: 2 })] }).success).toBe(true);
  });
  it('rejects empty chats, empty messages, unknown sections, extra keys, bad roles and too many follow-ups', () => {
    const bad = (p: Record<string, unknown>) => savedChatSchema.safeParse({ ...ok, ...p }).success;
    expect(bad({ msgs: [] })).toBe(false);
    expect(bad({ msgs: [{ role: 'user', content: '' }] })).toBe(false);
    expect(bad({ secs: ['nope'] })).toBe(false);
    expect(bad({ extra: 1 })).toBe(false);
    expect(bad({ msgs: [{ role: 'system', content: 'x' }] })).toBe(false);
    expect(bad({ msgs: [u('Q', { fu: 4 })] })).toBe(false);
    expect(bad({ msgs: Array.from({ length: 101 }, () => u('x')) })).toBe(false);
    expect(bad({ msgs: [u('x'.repeat(8001))] })).toBe(false);
  });
  it('titles a chat by its first question, on one line, cut at 60 characters', () => {
    expect(chatTitle('  Write\n a   bio  ')).toBe('Write a bio');
    expect(chatTitle('y'.repeat(100))).toHaveLength(60);
    expect(chatTitle('   ')).toBe('New chat');
  });
});
