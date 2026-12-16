"use client";

import { useState } from "react";
import { ApiError, apiFetch } from "@/lib/api/client";

type PdfState = "idle" | "busy" | "not-ready" | "failed";

/**
 * The report's PDF, from the top right of the project page. GET /api/report/{id}/pdf?download=1 answers a short-lived
 * link (ISO/IEC 27001:2022 A.8.3: the API checks the session and the ownership first) that saves the file, named after
 * the project, so this page stays open. The link is used at once and never kept.
 */
export function DownloadPdf({ projectId, fetcher }: { projectId: string; fetcher?: typeof fetch }) {
  const [state, setState] = useState<PdfState>("idle");

  async function download() {
    setState("busy");
    try {
      const body = await apiFetch<{ url?: string }>(`/api/report/${encodeURIComponent(projectId)}/pdf?download=1`, {}, fetcher);
      const url = body.data?.url;
      if (!url || !/^https?:\/\//.test(url)) throw new Error("no url");
      window.location.assign(url);
      setState("idle");
    } catch (err) {
      setState(err instanceof ApiError && err.status === 409 ? "not-ready" : "failed");
    }
  }

  return (
    <div className="dash-head-action">
      <button type="button" className="dash-btn is-solid" onClick={() => void download()} disabled={state === "busy"}>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
        </svg>
        {state === "busy" ? "Preparing the PDF…" : "Download PDF"}
      </button>
      {state === "not-ready" && (
        <p className="dash-form-error" role="alert">
          The PDF isn&apos;t ready yet. Try again in a minute.
        </p>
      )}
      {state === "failed" && (
        <p className="dash-form-error" role="alert">
          We couldn&apos;t prepare the PDF. Please try again.
        </p>
      )}
    </div>
  );
}
