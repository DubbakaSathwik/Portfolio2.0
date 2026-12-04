/** Shared constants for stored records (used by the API, repositories and the CMS UI). */
export const MESSAGE_STATUS = ['New', 'Read', 'Replied', 'Archived'] as const;
export type MessageStatus = (typeof MESSAGE_STATUS)[number];
export const NOTE_TYPES = ['Note', 'Prompt', 'Snippet', 'Reminder'] as const;
export type NoteType = (typeof NOTE_TYPES)[number];
export const CONTACT_REASONS = ['Internship', 'Freelance project', 'Collaboration', 'Event', 'Just saying hi', 'Other'] as const;
export type DeliveryState = 'sent' | 'failed' | 'skipped';
