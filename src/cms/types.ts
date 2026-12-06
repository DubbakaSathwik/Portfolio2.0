'use client';
/** Shapes returned by /api/v1/admin/* (see src/server/repositories/records.ts), plus a loader hook. */
import { useCallback, useEffect, useState } from 'react';
import type { DeliveryState, MessageStatus, NoteType } from '@/lib/records';
import { api, errMsg } from './api';

export type Note = {
  id: string;
  type: NoteType;
  title: string;
  body: string;
  tags: string[];
  pin: boolean;
  done: boolean;
  due: string | null;
  createdAt: string;
  updatedAt: string;
};
export type Message = {
  id: string;
  name: string;
  email: string;
  reason: string;
  phone: string;
  body: string;
  source: 'form' | 'bot';
  status: MessageStatus;
  delivery: { email: DeliveryState; telegram: DeliveryState };
  createdAt: string;
  updatedAt: string;
};
export type Snapshot = { id: string; reason: string; createdAt: string; createdBy: string };
export type Activity = { at: string; actor: string; action: string; detail: string };
export type AnalyticsRow = { day: string; path: string; views: number; uniques: number; downloads: number };
export type MediaItem = {
  key: string;
  mime: string;
  size: number;
  name: string;
  alt: string;
  createdAt: string;
};
export type Health = {
  database: 'up' | 'down';
  storage: 'ok' | 'error';
  /** e.g. "weekly/2026-12-01.json" (sorted, so the last is the newest) */
  lastBackup: string | null;
  integrations: {
    email: boolean;
    telegram: boolean;
    ai: boolean;
    siteAi?: boolean;
    humanCheck: boolean;
    storage: string;
  };
  messages: { unread: number; total: number } | null;
  content: {
    draftVersion: number | null;
    publishedVersion: number | null;
    publishedAt: string | null;
  } | null;
};

/** GET a JSON endpoint, with loading / error state and a reload function. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(Boolean(path));
  const fetchInto = useCallback(
    (alive: () => boolean) =>
      path
        ? api<T>(path).then(
            (d) => {
              if (!alive()) return;
              setData(d);
              setErr('');
              setLoading(false);
            },
            (e: unknown) => {
              if (!alive()) return;
              setErr(errMsg(e));
              setLoading(false);
            },
          )
        : Promise.resolve(),
    [path],
  );
  useEffect(() => {
    let alive = true;
    void fetchInto(() => alive);
    return () => {
      alive = false;
    };
  }, [fetchInto]);
  const reload = useCallback(async () => {
    setLoading(true);
    await fetchInto(() => true);
  }, [fetchInto]);
  return { data, setData, err, loading, reload };
}

export const fmtWhen = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  if (mins < 60 * 24 * 7) return `${Math.round(mins / 1440)} days ago`;
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};
export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
