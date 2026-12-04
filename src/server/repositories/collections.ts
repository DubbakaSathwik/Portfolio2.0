import 'server-only';
import type { Collection, Document } from 'mongodb';
import { db } from '../db/mongo';
import type { SiteContent } from '@/lib/content/schema';

/** Collection names and stored document shapes. See DATABASE.md. */
export const C = {
  content: 'content',
  snapshots: 'snapshots',
  messages: 'messages',
  notes: 'notes',
  media: 'media',
  analytics: 'analytics_daily',
  activity: 'activity',
  rateLimits: 'rate_limits',
  migrations: '_migrations',
} as const;

export type ContentDoc = {
  _id: 'draft' | 'published';
  version: number;
  data: SiteContent;
  updatedAt: Date;
  updatedBy: string;
  publishedAt?: Date;
};
export type SnapshotDoc = { _id?: import('mongodb').ObjectId; reason: string; data: SiteContent; createdAt: Date; createdBy: string };
export const MESSAGE_STATUS = ['New', 'Read', 'Replied', 'Archived'] as const;
export type DeliveryState = 'sent' | 'failed' | 'skipped';
export type MessageDoc = {
  _id?: import('mongodb').ObjectId;
  name: string;
  email: string;
  reason: string;
  body: string;
  source: 'form' | 'bot';
  status: (typeof MESSAGE_STATUS)[number];
  delivery: { email: DeliveryState; telegram: DeliveryState };
  createdAt: Date;
  updatedAt: Date;
};
export const NOTE_TYPES = ['Note', 'Prompt', 'Snippet', 'Reminder'] as const;
export type NoteDoc = {
  _id?: import('mongodb').ObjectId;
  type: (typeof NOTE_TYPES)[number];
  title: string;
  body: string;
  tags: string[];
  pin: boolean;
  due: Date | null;
  done: boolean;
  createdAt: Date;
  updatedAt: Date;
};
export type MediaDoc = {
  _id: string; // the blob key, e.g. "img/2026/12/<random>.webp"
  mime: string;
  size: number;
  name: string;
  alt: string;
  createdAt: Date;
  createdBy: string;
};
export type AnalyticsDoc = {
  _id?: import('mongodb').ObjectId;
  day: string; // YYYY-MM-DD (UTC)
  path: string;
  views: number;
  uniques: number;
  downloads: number;
};
export type ActivityDoc = { _id?: import('mongodb').ObjectId; at: Date; actor: string; action: string; detail: string };
export type RateLimitDoc = { _id: string; n: number; expiresAt: Date };
export type MigrationDoc = { _id: string; appliedAt: Date };

export async function col<T extends Document>(name: (typeof C)[keyof typeof C]): Promise<Collection<T>> {
  return (await db()).collection<T>(name);
}
