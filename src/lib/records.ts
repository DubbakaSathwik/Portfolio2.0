/** Shared constants for stored records (used by the API, repositories and the CMS UI). */
export const MESSAGE_STATUS = ['New', 'Read', 'Replied', 'Archived'] as const;
export type MessageStatus = (typeof MESSAGE_STATUS)[number];
export const NOTE_TYPES = ['Note', 'Prompt', 'Snippet', 'Reminder'] as const;
export type NoteType = (typeof NOTE_TYPES)[number];
/** Inquiry types: the website form's options (design) plus the Wilder chat flow's quick reasons. */
export const CONTACT_REASONS = [
  'Internship opportunity',
  'Web development',
  'AI tool',
  'Poster or creative design',
  'Video editing',
  'College event',
  'Internship',
  'Freelance project',
  'Collaboration',
  'Just saying hi',
] as const;
export type DeliveryState = 'sent' | 'failed' | 'skipped';
