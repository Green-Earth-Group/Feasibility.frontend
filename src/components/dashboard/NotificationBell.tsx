"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ApiError, apiFetch } from "@/lib/api/client";
import { type Inbox, ago, badge, readInbox } from "@/lib/notifications";
import { subscribe } from "@/lib/realtime";

/**
 * The bell in the top bar of every signed-in client page (FET-86): the unread count, and a panel with the newest
 * notifications (an order received, a report released or withdrawn, a legacy report finished). It loads from
 * GET /api/notifications, follows the account's own `inbox:<id>` topic to refetch the moment one arrives, and polls
 * once a minute while the socket is down or refused. Opening one marks it read; "Mark all as read" marks them all.
 * The texts are the backend's fixed wordings, rendered as text.
 */
const POLL_MS = 60_000;
export const ACTIVITY_HREF = "/account/activity";

export interface NotificationBellProps {
  /** For tests: what the bell asks the API. */
  fetcher?: typeof fetch;
  /** For tests: the live topic's subscription (src/lib/realtime.ts `subscribe`). */
  follow?: typeof subscribe;
}

export function NotificationBell({ fetcher, follow = subscribe }: NotificationBellProps) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const load = useCallback(async () => {
    try {
      setInbox(readInbox(await apiFetch("/api/notifications?limit=15", {}, fetcher)));
    } catch (err) {
      // Signed out (the page itself handles that) or the service is down: the bell stays as it was.
      if (err instanceof ApiError && err.status === 401) setInbox(null);
    }
  }, [fetcher]);

  useEffect(() => {
    void load();
  }, [load]);

  const topic = inbox?.topic ?? null;
  useEffect(() => {
    if (!topic) return;
    let stop = () => {};
    try {
      stop = follow(topic, () => void load(), (state) => setLive(state === "live"));
    } catch {
      setLive(false);
    }
    return stop;
  }, [topic, follow, load]);

  // The fallback while the socket is not live.
  useEffect(() => {
    if (live) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [live, load]);

  // Escape and a click elsewhere close the panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => root.current && !root.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  async function markRead(body: { ids: string[] } | { all: true }) {
    setInbox((prev) => {
      if (!prev) return prev;
      const ids = "ids" in body ? new Set(body.ids) : null;
      const items = prev.items.map((n) => (ids === null || ids.has(n.id) ? { ...n, read: true } : n));
      const marked = prev.items.filter((n) => !n.read && (ids === null || ids.has(n.id))).length;
      return { ...prev, items, unread: ids === null ? 0 : Math.max(0, prev.unread - marked) };
    });
    try {
      await apiFetch("/api/notifications/read", { method: "POST", json: body }, fetcher);
    } catch {
      void load(); // put the count back as the server has it
    }
  }

  const unread = inbox?.unread ?? 0;
  const count = badge(unread);
  const items = inbox?.items ?? [];

  return (
    <div className="dash-bell" ref={root}>
      <button
        type="button"
        className="dash-bell-btn"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => setOpen((v) => !v)}
      >
        <svg className="dash-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15L6 16z" />
          <path d="M10 20.5a2 2 0 004 0" />
        </svg>
        {count && (
          <span className="dash-bell-count" aria-hidden="true">
            {count}
          </span>
        )}
      </button>

      <div className="dash-bell-panel" id={panelId} hidden={!open} role="region" aria-label="Notifications">
        <div className="dash-bell-head">
          <h2>Notifications</h2>
          {unread > 0 && (
            <button type="button" className="dash-bell-all" onClick={() => void markRead({ all: true })}>
              Mark all as read
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="dash-bell-empty">Nothing yet. We&rsquo;ll tell you here when one of your orders moves on.</p>
        ) : (
          <ul className="dash-bell-list">
            {items.map((n) => (
              <li key={n.id} className={n.read ? "dash-bell-item" : "dash-bell-item is-unread"}>
                <a
                  href={n.link ?? ACTIVITY_HREF}
                  onClick={async (e) => {
                    if (n.read || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    // Mark it read before leaving, so the next page's bell does not show it again.
                    e.preventDefault();
                    const href = e.currentTarget.getAttribute("href") ?? ACTIVITY_HREF;
                    await markRead({ ids: [n.id] });
                    window.location.assign(href);
                  }}
                >
                  <span className="dash-bell-title">{n.title}</span>
                  {n.body && <span className="dash-bell-body">{n.body}</span>}
                  <span className="dash-bell-when">{ago(n.createdAt)}</span>
                  {!n.read && <span className="fe-visually-hidden">Unread.</span>}
                </a>
              </li>
            ))}
          </ul>
        )}
        <a className="dash-bell-foot" href={ACTIVITY_HREF}>
          See all activity
        </a>
      </div>
    </div>
  );
}
