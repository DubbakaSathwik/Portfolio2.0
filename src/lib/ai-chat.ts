/**
 * CMS AI assistant: saved conversations and follow-ups (owner request 2026-12-20).
 * The AI keeps no memory between calls, so every question is sent on its own. To continue from an
 * earlier answer the owner presses "Follow up" on it (at most MAX_FOLLOWUPS at a time): those
 * question + answer pairs are attached to the next call, and nothing else.
 */
import { z } from 'zod';
import { PAGE_SECTIONS } from './content/schema';

export const MAX_FOLLOWUPS = 3;
export const MAX_CHATS = 50;
export const MAX_SAVED_MESSAGES = 100;
export const CHAT_MSG_MAX = 8_000;
/** What one message may carry into a call (longer answers are cut). */
export const SEND_MSG_MAX = 6_000;

export const savedMsgSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: z.string().min(1).max(CHAT_MSG_MAX),
    /** an error shown in place of an answer: never sent back to the AI */
    error: z.boolean().optional(),
    /** on a question: how many earlier answers it followed up on */
    fu: z.number().int().min(1).max(MAX_FOLLOWUPS).optional(),
  })
  .strict();
export type SavedMsg = z.infer<typeof savedMsgSchema>;

export const savedChatSchema = z
  .object({
    title: z.string().trim().max(80),
    secs: z.array(z.enum(PAGE_SECTIONS)).max(PAGE_SECTIONS.length),
    msgs: z.array(savedMsgSchema).min(1).max(MAX_SAVED_MESSAGES),
  })
  .strict();
export type SavedChat = z.infer<typeof savedChatSchema>;

export const chatTitle = (firstQuestion: string) =>
  firstQuestion.replace(/\s+/g, ' ').trim().slice(0, 60) || 'New chat';

/** Which assistant messages can be followed up: a real answer that has its question right before it. */
export const canFollowUp = (msgs: Array<Pick<SavedMsg, 'role' | 'content' | 'error'>>, i: number) => {
  const a = msgs[i];
  const q = msgs[i - 1];
  return Boolean(a && q && a.role === 'assistant' && a.content && !a.error && q.role === 'user' && !q.error);
};

/**
 * The messages for the next call: the picked question + answer pairs in chat order (at most
 * MAX_FOLLOWUPS, the most recent ones if more were given), then the new question. Picks that
 * are not a real answer are ignored. With nothing picked the question goes alone.
 */
export function buildContext(
  msgs: SavedMsg[],
  picked: number[],
  question: string,
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const idx = [...new Set(picked)]
    .filter((i) => Number.isInteger(i) && canFollowUp(msgs, i))
    .sort((a, b) => a - b)
    .slice(-MAX_FOLLOWUPS);
  const out: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const i of idx) {
    out.push({ role: 'user', content: msgs[i - 1]!.content.slice(0, SEND_MSG_MAX) });
    out.push({ role: 'assistant', content: msgs[i]!.content.slice(0, SEND_MSG_MAX) });
  }
  out.push({ role: 'user', content: question.slice(0, SEND_MSG_MAX) });
  return out;
}

/** A request is valid when it is 0–3 question/answer pairs followed by the new question. */
export function validFollowUpShape(messages: Array<{ role: string }>): boolean {
  const n = messages.length;
  if (n < 1 || n % 2 === 0 || n > MAX_FOLLOWUPS * 2 + 1) return false;
  return messages.every((m, i) => m.role === (i % 2 === 0 ? 'user' : 'assistant'));
}
