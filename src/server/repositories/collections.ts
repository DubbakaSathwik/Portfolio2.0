import 'server-only';
import type { Collection, Document } from 'mongodb';
import { db } from '../db/mongo';
import type { SiteContent } from '@/lib/content/schema';
import { MESSAGE_STATUS, NOTE_TYPES, type DeliveryState } from '@/lib/records';

export { MESSAGE_STATUS, NOTE_TYPES, type DeliveryState };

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
  visitors: 'visitors',
  visits: 'visits',
  settings: 'settings',
  alertQueue: 'alert_queue',
  pushDevices: 'push_devices',
  usage: 'usage',
  serverErrors: 'server_errors',
  aiChats: 'ai_chats',
  adminOtp: 'admin_otp',
  adminSessions: 'admin_sessions',
} as const;

export type ContentDoc = {
  _id: 'draft' | 'published';
  version: number;
  data: SiteContent;
  updatedAt: Date;
  updatedBy: string;
  publishedAt?: Date;
};
export type SnapshotDoc = {
  _id?: import('mongodb').ObjectId;
  reason: string;
  data: SiteContent;
  createdAt: Date;
  createdBy: string;
};
export type MessageDoc = {
  _id?: import('mongodb').ObjectId;
  name: string;
  email: string;
  reason: string;
  phone?: string;
  body: string;
  source: 'form' | 'bot';
  status: (typeof MESSAGE_STATUS)[number];
  delivery: { email: DeliveryState; telegram: DeliveryState };
  createdAt: Date;
  updatedAt: Date;
};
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
export type ActivityDoc = {
  _id?: import('mongodb').ObjectId;
  at: Date;
  actor: string;
  action: string;
  detail: string;
};
export type RateLimitDoc = { _id: string; n: number; expiresAt: Date };
/** One kind of server error, counted (System check → Diagnostics). Kept 14 days by TTL. */
export type ServerErrorDoc = {
  _id: string; // fingerprint of route + kind + message
  route: string;
  kind: 'unhandled' | 'config' | 'upstream';
  error: string; // name, code and first line, secrets removed
  count: number;
  firstAt: Date;
  lastAt: Date;
  expiresAt: Date;
};
export type MigrationDoc = { _id: string; appliedAt: Date };

type GeoFields = {
  country: string;
  countryCode: string;
  region: string;
  city: string;
  lat: number | null;
  lon: number | null;
  timezone: string;
};
type DeviceFields = {
  type: 'desktop' | 'mobile' | 'tablet' | 'bot';
  browser: string;
  browserVersion: string;
  os: string;
  osVersion: string;
  screen: string;
  viewport: string;
  lang: string;
  tz: string;
};
/** One per browser (id kept in the visitor's localStorage). Deleted 180 days after the last visit. */
export type VisitorDoc = {
  _id: string; // "v-…"
  firstSeen: Date;
  lastSeen: Date;
  visits: number; // sessions
  pageViews: number;
  kind: 'human' | 'bot' | 'automated';
  engaged: boolean; // ever interacted with a page
  ip: string;
  geo: GeoFields;
  device: DeviceFields;
  ua: string;
  firstReferrer: string;
  label: string; // the owner's tag, e.g. "Recruiter · Acme"
  notifiedDay: string; // IST day of the last "genuine visitor" alert
};
/** One per browser session. Deleted 180 days after it started. */
export type VisitDoc = {
  _id: string; // "<visitorId>:<sessionId>"
  visitorId: string;
  n: number; // this visitor's visit number
  startedAt: Date;
  lastAt: Date;
  pages: Array<{ path: string; at: Date }>;
  referrer: string;
  ip: string;
  geo: GeoFields;
  device: DeviceFields;
  kind: 'human' | 'bot' | 'automated';
  reasons: string[];
  engaged: boolean;
};
/** The one pending Telegram sign-in code of an admin (only its keyed hash is stored). */
export type AdminOtpDoc = {
  _id: string; // uid
  hash: string;
  expiresAt: Date;
  attempts: number;
  sentAt: Date;
};
/** A signed-in browser: `_id` is the SHA-256 of its secret cookie value (the value itself is never stored). */
export type AdminSessionDoc = {
  _id: string;
  uid: string;
  email: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  device: string;
  place: string;
};
/** A saved CMS AI assistant conversation (one admin's own). */
export type AiChatDoc = {
  _id?: import('mongodb').ObjectId;
  uid: string;
  title: string;
  secs: string[];
  msgs: Array<{ role: 'user' | 'assistant'; content: string; error?: boolean; fu?: number }>;
  createdAt: Date;
  updatedAt: Date;
};
export type SettingsDoc = { _id: string; value: unknown; updatedAt: Date; updatedBy: string };
/** Telegram alerts waiting for the next digest. */
export type AlertQueueDoc = {
  _id?: import('mongodb').ObjectId;
  event: string;
  text: string; // Telegram HTML, already escaped
  at: Date;
};
/** Monthly usage counters (System check → Usage). `_id` is the month in India time, e.g. "2026-12". */
export const USAGE_FIELDS = ['email', 'telegram', 'push', 'ai', 'beacon', 'siteai'] as const;
export type UsageField = (typeof USAGE_FIELDS)[number];
export type UsageDoc = { _id: string; updatedAt: Date } & Partial<Record<UsageField, number>>;

export type PushDeviceDoc = {
  _id: string; // SHA-256 of the FCM token
  token: string;
  label: string;
  createdAt: Date;
  lastOkAt: Date | null;
  createdBy: string;
};

export async function col<T extends Document>(name: (typeof C)[keyof typeof C]): Promise<Collection<T>> {
  return (await db()).collection<T>(name);
}
