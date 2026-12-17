/**
 * The signed-in account's notifications and activity (FET-86; backend src/api/notifications.py).
 *
 * - GET /api/notifications: the newest notifications, the unread count and the live topic (`inbox:<account id>`) the
 *   bell follows over the shared socket (src/lib/realtime.ts) to refetch when one arrives.
 * - POST /api/notifications/read: `{ids}` or `{all: true}`; the backend marks only the viewer's own.
 * - GET /api/activity: the viewer's own activity, newest first, paged by `before`.
 *
 * Every read is the backend's scoped answer; this file only reads its whitelisted fields and refuses a link that would
 * leave the app (ISO/IEC 27001:2022 A.8.3; GDPR Art. 5(1)(c)). The texts are rendered as text, never as HTML.
 */
import { arr, obj, str } from "@/lib/dashboard";

export interface Notice {
  id: string;
  event: string;
  title: string;
  body: string;
  /** A same-app path, or null when the backend sent none or one this app will not follow. */
  link: string | null;
  createdAt: string | null;
  read: boolean;
}

export interface Inbox {
  items: Notice[];
  unread: number;
  topic: string | null;
}

export interface ActivityLine {
  id: string;
  at: string | null;
  action: string;
  summary: string;
  ref: string | null;
}

export interface ActivityPage {
  items: ActivityLine[];
  nextBefore: string | null;
}

const TOPIC = /^inbox:[0-9a-f]{24}$/;

/** A path inside this app: "/…" but never "//…" (another host) or "/\…" (read as one by some browsers). */
export function safeLink(value: unknown): string | null {
  const s = str(value);
  if (!s.startsWith("/") || s.startsWith("//") || s.startsWith("/\\")) return null;
  return s;
}

export function readNotice(value: unknown): Notice | null {
  const d = obj(value);
  const id = str(d.id);
  const title = str(d.title);
  if (!id || !title) return null;
  return {
    id,
    event: str(d.event),
    title,
    body: str(d.body),
    link: safeLink(d.link),
    createdAt: str(d.created_at) || null,
    read: d.read === true,
  };
}

export function readInbox(value: unknown): Inbox {
  const d = obj(value);
  const unread = typeof d.unread === "number" && Number.isFinite(d.unread) ? Math.max(0, Math.floor(d.unread)) : 0;
  const topic = str(d.topic);
  return {
    items: arr(d.items).map(readNotice).filter((n): n is Notice => n !== null),
    unread,
    topic: TOPIC.test(topic) ? topic : null,
  };
}

export function readActivity(value: unknown): ActivityPage {
  const d = obj(value);
  const items = arr(d.items)
    .map((v): ActivityLine | null => {
      const a = obj(v);
      const id = str(a.id);
      const summary = str(a.summary);
      if (!id || !summary) return null;
      return { id, at: str(a.at) || null, action: str(a.action), summary, ref: str(a.ref) || null };
    })
    .filter((a): a is ActivityLine => a !== null);
  return { items, nextBefore: str(d.next_before) || null };
}

/** The badge: "99+" past 99; "" for none. */
export function badge(unread: number): string {
  if (unread <= 0) return "";
  return unread > 99 ? "99+" : String(unread);
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "just now", "5 min ago", "3 h ago", "2 days ago", then the date ("4 Dec 2026"). */
export function ago(iso: string | null, now: Date = new Date()): string {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const s = Math.max(0, Math.round((now.getTime() - at.getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const days = Math.floor(s / 86400);
  if (days < 7) return days === 1 ? "yesterday" : `${days} days ago`;
  return DAY.format(at);
}

/** The activity page's day headings: "Today", "Yesterday", else the date. */
export function dayLabel(iso: string | null, now: Date = new Date()): string {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const start = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((start(now) - start(at)) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return DAY.format(at);
}
