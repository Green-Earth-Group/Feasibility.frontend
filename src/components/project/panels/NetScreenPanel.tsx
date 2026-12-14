"use client";

import { useState } from "react";
import type { subscribe as realtimeSubscribe } from "@/lib/realtime";
import type { NetScreenData } from "./read";
import { message as runMessage, settle as settleRun } from "@/lib/report/runs";

/**
 * "Net screening deductions" on /project/{id}, for admins (templates/components/net_screen_panel.html +
 * static/js/net_screen_panel.js). GET /api/admin/projects/{id}/net-screen gives the values in use, the options and the
 * net range; POST sends {"chosen": {...}} (only values that differ from their defaults). "Rewrite the carbon sections
 * now" calls POST /api/report/regenerate-carbon/{id} and follows the run.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
const LEAKAGE_LABELS: Record<string, string> = {
  vmd0054: "VMD0054 defaults (from the order form's land use)",
  registry_median: "Registry median of ARR projects",
  registry_p75: "Registry 75th percentile of ARR projects",
  custom: "A percentage of the stock change",
};
const tonnes = (value: unknown) => (Number(value || 0) / 1e6).toFixed(3) + " MtCO₂e";
const NUMBERS = ["uncertainty_pct", "buffer_pct", "establishment_pct"] as const;
type Inputs = Record<string, string>;

function inputsOf(state: any): Inputs {
  const v = state.values.base;
  return {
    performance_benchmark: String(v.performance_benchmark.value),
    uncertainty_pct: String(v.uncertainty_pct.value ?? ""),
    buffer_pct: String(v.buffer_pct.value ?? ""),
    leakage: String(v.leakage.value),
    leakage_pct: v.leakage.value === "custom" ? String(v.leakage.pct ?? "") : "",
    establishment_pct: String(v.establishment_pct.value ?? ""),
  };
}

/** The values that differ from their defaults (chosen() in net_screen_panel.js). */
export function chosenValues(state: any, inputs: Inputs): Record<string, unknown> {
  const v = state.values.base;
  const out: Record<string, unknown> = {};
  if (inputs.performance_benchmark !== v.performance_benchmark.default) out.performance_benchmark = inputs.performance_benchmark;
  for (const key of NUMBERS) {
    const raw = inputs[key].trim();
    if (raw !== "" && Number(raw) !== Number(v[key].default)) out[key] = Number(raw);
  }
  if (inputs.leakage !== "vmd0054") out.leakage = inputs.leakage;
  if (inputs.leakage === "custom") {
    // Empty is no value (the server refuses it), never 0%.
    const raw = inputs.leakage_pct.trim();
    out.leakage_pct = raw === "" ? null : Number(raw);
  }
  return out;
}

export interface NetScreenPanelProps {
  data: NetScreenData;
  fetcher?: typeof fetch;
  /** The live socket (default: src/lib/realtime's shared one), used while a rewrite runs. */
  subscribe?: typeof realtimeSubscribe;
}

export function NetScreenPanel({ data, fetcher = fetch, subscribe }: NetScreenPanelProps) {
  const [state, setState] = useState<any>(null);
  const [inputs, setInputs] = useState<Inputs>({});
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [regenShown, setRegenShown] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const url = `/api/admin/projects/${encodeURIComponent(data.projectId)}/net-screen`;

  const show = (body: any) => {
    setState(body);
    setInputs(inputsOf(body));
  };

  async function load() {
    setMessage("Loading…");
    setError("");
    try {
      const res = await fetcher(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.ok) {
        setMessage("");
        setError(body.msg || "The values could not be read.");
        return;
      }
      show(body);
      setOpen(true);
      setMessage("");
    } catch {
      setMessage("");
      setError("The values could not be read.");
    }
  }

  async function regen() {
    setRegenBusy(true);
    setError("");
    setMessage("Rewriting the carbon sections… this takes a minute.");
    try {
      const res = await fetcher(`/api/report/regenerate-carbon/${encodeURIComponent(data.projectId)}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      let finished;
      try {
        finished = await settleRun(res, { projectId: data.projectId, fetcher, subscribe });
      } catch (e) {
        setMessage("");
        setError((e as Error).message || "The carbon sections could not be rewritten.");
        return;
      }
      if (!finished) {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setMessage("");
          setError(runMessage(body, "The carbon sections could not be rewritten."));
          return;
        }
      }
      setRegenShown(false);
      setMessage("The carbon sections now print the new values.");
    } catch {
      setMessage("");
      setError("The carbon sections could not be rewritten. Try again.");
    } finally {
      setRegenBusy(false);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("Saving…");
    try {
      const res = await fetcher(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ chosen: chosenValues(state, inputs) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.ok) {
        setMessage("");
        const details = (body.errors || []).map((e: any) => e.field + ": " + e.msg).join(" ");
        setError((body.msg || "That did not work.") + (details ? " " + details : ""));
        return;
      }
      show(body);
      setMessage(body.msg || "Saved.");
      setRegenShown(true);
    } catch {
      setMessage("");
      setError("That did not work. Try again.");
    }
  }

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setInputs((i) => ({ ...i, [key]: e.target.value }));
  const label = (key: string) => key.replace(/_/g, " ");
  const number = (key: string, limits: { min?: number; max?: number }, hidden = false) => (
    <input type="number" min={limits.min} max={limits.max} step="1" inputMode="decimal" aria-label={label(key)} value={inputs[key] ?? ""} hidden={hidden} onChange={set(key)} />
  );
  const choice = (key: string, options: { value: string; label: string }[]) => (
    <select aria-label={label(key)} value={inputs[key] ?? ""} onChange={set(key)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  const row = (step: string, control: React.ReactNode, entry: any, defaultText: string) => (
    <tr key={step}>
      <th scope="row">{step}</th>
      <td>{control}</td>
      <td>{defaultText}</td>
      <td>{entry.source || ""}</td>
    </tr>
  );

  let caption = "The values for the selected carbon study.";
  let rows: React.ReactNode = null;
  if (state) {
    const v = state.values.base;
    const o = state.options;
    const r = state.range_tCO2e;
    caption =
      "The values for the selected carbon study" +
      (state.study && state.study.name ? " (" + state.study.name + ")" : "") +
      ". Net screening range now: " + tonnes(r.low) + " to " + tonnes(r.high) + ", " + tonnes(r.mid) +
      " on average (gross average " + tonnes(state.gross_avg_tCO2e) + ").";
    rows = [
      row(
        "Performance benchmark",
        choice("performance_benchmark", o.performance_benchmark),
        v.performance_benchmark,
        (o.performance_benchmark.find((p: any) => p.value === v.performance_benchmark.default) || {}).label || "",
      ),
      row("Uncertainty deduction (%)", number("uncertainty_pct", o.uncertainty_pct), v.uncertainty_pct, v.uncertainty_pct.default + "%"),
      row("Non-permanence buffer (%)", number("buffer_pct", o.buffer_pct), v.buffer_pct, v.buffer_pct.default + "%"),
      row(
        "Leakage",
        <>
          {choice("leakage", o.leakage.map((k: string) => ({ value: k, label: LEAKAGE_LABELS[k] || k })))}
          {number("leakage_pct", { min: 0, max: 100 }, inputs.leakage !== "custom")}
        </>,
        v.leakage,
        LEAKAGE_LABELS.vmd0054,
      ),
      row("Establishment loss (% of years 1-5 growth)", number("establishment_pct", o.establishment_pct), v.establishment_pct, v.establishment_pct.default + "%"),
    ];
  }

  return (
    <section className="pz-panel" id="netScreen" aria-labelledby="nsTitle" data-project-id={data.projectId}>
      <div className="pz-head">
        <h2 id="nsTitle">Net screening deductions</h2>
        <span className="pz-chip" id="nsChip">Section 8.5</span>
      </div>
      <p className="pz-summary">The report&apos;s headline stays gross. Section 8.5 deducts these values from the selected carbon study&apos;s gross figures; each one has a default and a source. Choices are kept with the study.</p>
      <div className="pz-actions">
        <button type="button" className="pz-btn" id="nsOpen" hidden={open} onClick={load}>Choose the values</button>
        <button type="button" className="pz-btn pz-btn-primary" id="nsRegen" hidden={!regenShown} disabled={regenBusy} onClick={regen}>Rewrite the carbon sections now</button>
      </div>
      <p className="pz-message" id="nsMessage" role="status" aria-live="polite">{message}</p>
      {/* The original writes a load or rewrite failure into the closed form, where nobody sees it; shown here instead. */}
      {!open && error && <p className="pz-error" role="alert">{error}</p>}
      <form className="pz-form" id="nsForm" hidden={!open} noValidate onSubmit={save}>
        <div className="pz-table-wrap">
          <table className="pz-table">
            <caption className="pz-caption" id="nsCaption">{caption}</caption>
            <thead>
              <tr><th scope="col">Step</th><th scope="col">Value</th><th scope="col">Default</th><th scope="col">Source</th></tr>
            </thead>
            <tbody id="nsRows">{rows}</tbody>
          </table>
        </div>
        <p className="pz-error" id="nsError" role="alert" hidden={!error}>{error}</p>
        <div className="pz-actions">
          <button type="submit" className="pz-btn pz-btn-primary" id="nsSave">Save for this study</button>
          <button type="button" className="pz-btn" id="nsCancel" onClick={() => { setOpen(false); setError(""); }}>Cancel</button>
        </div>
      </form>
    </section>
  );
}
/* eslint-enable @typescript-eslint/no-explicit-any */
