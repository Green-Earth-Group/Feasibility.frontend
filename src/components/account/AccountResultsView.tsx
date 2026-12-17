"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";
import { ProjectBody, type Released } from "@/components/projects/ProjectView";
import { ApiError, apiFetch } from "@/lib/api/client";
import { isPublicId, reportHref } from "@/lib/orders";
import { type ProjectDetail, readProjectDetail } from "@/lib/project";
import { collectSections } from "@/lib/report";

/**
 * GET /account/orders/{id}/results (FET-83): the study of a released order, as its customer may see it once Green
 * Earth has reviewed and released the report: the overview, every analysis with its figures and maps, and the report
 * to read, the same pages a project's owner sees, read only.
 *
 * The data is the copy frozen at release (GET /api/account/orders/{id}/results, feasibility-earth-app
 * src/engine/orders/results.py), never the live project: what the customer reads is what was reviewed. The API scopes
 * it to this account and to an active release (ISO/IEC 27001:2022 A.5.15: anything else is the order's 404) and the
 * copy holds no contact details, paths or internal ids (GDPR Art. 5(1)(c)). A release made before the copy existed
 * answers RESULTS_NOT_KEPT: the page then offers the PDF.
 */
export interface AccountResultsViewProps {
  publicId: string;
  role: "client" | "customer";
  support: string;
  privacyUrl: string;
  fetcher?: typeof fetch;
}

type Figures = Record<string, Record<string, string>>;
type Load =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "pdf-only" }
  | { state: "error" }
  | { state: "ready"; project: ProjectDetail; released: Omit<Released, "back" | "download">; ref: string };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The maps as the API names them: analysis type → field → this site's path (ReleasedMaps checks each path again). */
export function readFigures(value: unknown): Figures {
  const out: Figures = {};
  for (const [kind, fields] of Object.entries(obj(value))) {
    for (const [field, path] of Object.entries(obj(fields))) {
      if (typeof path === "string") (out[kind] ??= {})[field] = path;
    }
  }
  return out;
}

const noWait = () => Promise.resolve();
const noChange = () => {};

export function AccountResultsView({ publicId, role, support, privacyUrl, fetcher }: AccountResultsViewProps) {
  const account = useAccount(fetcher);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const id = encodeURIComponent(publicId);

  const fetchResults = useCallback(async () => {
    if (!isPublicId(publicId)) {
      setLoad({ state: "missing" });
      return;
    }
    setLoad({ state: "loading" });
    try {
      const body = obj(await apiFetch(`/api/account/orders/${id}/results`, {}, fetcher));
      const data = obj(body.project);
      if (!Object.keys(data).length) {
        setLoad({ state: "error" });
        return;
      }
      setLoad({
        state: "ready",
        project: readProjectDetail(data),
        ref: typeof body.ref === "string" ? body.ref : "",
        released: {
          releasedAt: typeof body.released_at === "string" ? body.released_at : "",
          sections: collectSections(data),
          figures: readFigures(body.figures),
        },
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent(`/account/orders/${id}/results`)}`);
        return;
      }
      if (err instanceof ApiError && err.status === 404) {
        setLoad({ state: err.code === "RESULTS_NOT_KEPT" ? "pdf-only" : "missing" });
        return;
      }
      setLoad({ state: "error" });
    }
  }, [fetcher, id, publicId]);

  useEffect(() => {
    void fetchResults();
  }, [fetchResults]);

  const orderHref = `/account/orders/${id}`;
  const download = (
    <a className="dash-btn is-solid" href={reportHref({ publicId })} aria-label="Download the released report (PDF)">
      Download PDF
    </a>
  );

  return (
    <DashboardShell
      current="/account/orders"
      page={load.state === "ready" ? load.project.name : "Your results"}
      account={account}
      support={support}
      privacyUrl={privacyUrl}
      menu={role}
    >
      {load.state === "loading" && (
        <div className="dash-skeleton" aria-busy="true">
          <span className="fe-visually-hidden">Loading your results…</span>
          <div className="dash-band is-ghost" />
          <div className="dash-card is-ghost" />
        </div>
      )}
      {load.state === "missing" && (
        <div className="dash-card dash-empty">
          <h1 className="dash-card-title">No results to show</h1>
          <p>Results appear here once our experts have reviewed and released your report.</p>
          <Link className="dash-btn" href="/account">
            Your overview
          </Link>
        </div>
      )}
      {load.state === "pdf-only" && (
        <div className="dash-card dash-empty">
          <h1 className="dash-card-title">Your report is a PDF</h1>
          <p>This report was released before results could be read here. Download it, or ask our team to release it again.</p>
          <div className="dash-actions">
            {download}
            <Link className="dash-btn" href={orderHref}>
              Your order
            </Link>
          </div>
        </div>
      )}
      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>We couldn&apos;t load your results just now.</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void fetchResults()}>
            Try again
          </button>
        </div>
      )}
      {load.state === "ready" && (
        <ProjectBody
          project={load.project}
          support={support}
          fetcher={fetcher}
          sleep={noWait}
          onChanged={noChange}
          released={{ ...load.released, back: { href: orderHref, label: load.ref ? `Order ${load.ref}` : "Your order" }, download }}
        />
      )}
    </DashboardShell>
  );
}
