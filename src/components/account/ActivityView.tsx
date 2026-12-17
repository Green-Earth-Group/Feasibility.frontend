"use client";

import { useCallback, useEffect, useState } from "react";
import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import { type ActivityLine, dayLabel, readActivity } from "@/lib/notifications";

/**
 * GET /account/activity (FET-86): what happened to the signed-in account's orders and projects, newest first and
 * grouped by day, for clients and customers alike. Loads from GET /api/activity, which returns only this account's
 * own lines meant for it (internal review steps stay with Green Earth; ISO/IEC 27001:2022 A.8.3) and keeps them a year
 * (GDPR Art. 5(1)(e)). "Show older" pages back with the answer's `next_before`.
 */
export interface ActivityViewProps {
  role: "client" | "customer";
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
}

type Load = { state: "loading" } | { state: "error" } | { state: "ready" };

export function ActivityView({ role, support, privacyUrl, fetcher }: ActivityViewProps) {
  const account = useAccount(fetcher);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [items, setItems] = useState<ActivityLine[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [more, setMore] = useState(false);

  const fetchPage = useCallback(
    async (before: string | null) => {
      const query = before ? `?limit=30&before=${encodeURIComponent(before)}` : "?limit=30";
      return readActivity(await apiFetch(`/api/activity${query}`, {}, fetcher));
    },
    [fetcher],
  );

  const first = useCallback(async () => {
    setLoad({ state: "loading" });
    try {
      const page = await fetchPage(null);
      setItems(page.items);
      setNext(page.nextBefore);
      setLoad({ state: "ready" });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent("/account/activity")}`);
        return;
      }
      setLoad({ state: "error" });
    }
  }, [fetchPage]);

  useEffect(() => {
    void first();
  }, [first]);

  async function older() {
    if (!next) return;
    setMore(true);
    try {
      const page = await fetchPage(next);
      setItems((prev) => [...prev, ...page.items.filter((a) => !prev.some((p) => p.id === a.id))]);
      setNext(page.nextBefore);
    } catch {
      // The button stays; the next click tries again.
    } finally {
      setMore(false);
    }
  }

  const days: { label: string; lines: ActivityLine[] }[] = [];
  for (const line of items) {
    const label = dayLabel(line.at) || "Earlier";
    const last = days[days.length - 1];
    if (last && last.label === label) last.lines.push(line);
    else days.push({ label, lines: [line] });
  }

  return (
    <DashboardShell current="/account/activity" page="Activity" account={account} support={support} privacyUrl={privacyUrl} menu={role}>
      <div className="dash-head">
        <h1 className="dash-title">Activity</h1>
        <p className="dash-sub">What happened to your orders and reports, newest first. Kept for a year.</p>
      </div>

      {load.state === "loading" && (
        <div className="dash-skeleton" aria-busy="true">
          <span className="fe-visually-hidden">Loading your activity…</span>
          <div className="dash-card is-ghost" />
        </div>
      )}

      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>We couldn&apos;t load your activity just now.</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void first()}>
            Try again
          </button>
        </div>
      )}

      {load.state === "ready" && items.length === 0 && (
        <div className="dash-card dash-empty">
          <p>Nothing yet. When you order a study, and when its report is released, it shows here.</p>
        </div>
      )}

      {load.state === "ready" && items.length > 0 && (
        <div className="dash-card dash-activity">
          {days.map((day) => (
            <section key={day.label} aria-label={day.label}>
              <h2 className="dash-activity-day">{day.label}</h2>
              <ol className="dash-activity-list">
                {day.lines.map((line) => (
                  <li key={line.id}>
                    <span className="dash-activity-dot" aria-hidden="true" />
                    <span className="dash-activity-text">{line.summary}</span>
                    <time className="dash-activity-time" dateTime={line.at ?? undefined}>
                      {line.at ? new Date(line.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : ""}
                    </time>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          {next && (
            <button type="button" className="dash-btn" onClick={() => void older()} disabled={more}>
              {more ? "Loading…" : "Show older"}
            </button>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
