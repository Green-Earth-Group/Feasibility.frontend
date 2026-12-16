"use client";

import { useState } from "react";
import { cx } from "@/lib/cx";
import type { ZonesData } from "./read";

/**
 * "Treatment areas" on /project/{id}, for admins (templates/components/project_zones_panel.html +
 * static/js/project_zones.js). GET /api/admin/projects/{id}/zones lists the boundary file's areas, the answers the
 * project holds and the options; POST sends them as the order form does ({"zones_json": "..."}).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Option = { value: string; label: string };
type Treatment = Option & { systems?: string[]; trees?: boolean };
interface Part { index: number; number: number; name?: string; hectares: number; suggested_role?: string }
interface ZonesState {
  zones: { parts: Part[] };
  interventions?: { answered?: boolean; rows?: any[]; parts?: { index: number; role: string }[]; standard?: string };
  options: { roles?: Option[]; treatments?: Treatment[]; systems?: Record<string, string> };
}
interface Row { role: string; treatment: string; system: string; keep: string; trees: string; unknown: boolean }

function rowsOf(state: ZonesState, index: number): any[] {
  const stored = (state.interventions && state.interventions.answered && state.interventions.rows) || [];
  return stored.filter((r) => r.part === index);
}

function roleOf(state: ZonesState, part: Part): string {
  const stored = state.interventions && state.interventions.answered ? state.interventions.parts || [] : [];
  const found = stored.find((p) => p.index === part.index);
  return (found ? found.role : part.suggested_role) ?? "";
}

/** What syncRow in project_zones.js decides for a row: the systems offered, the system shown, what is disabled. */
function derive(state: ZonesState, row: Row) {
  const on = row.role === "intervention";
  const found = (state.options.treatments || []).find((t) => t.value === row.treatment) || null;
  const systems = (found && found.systems) || [];
  const want = row.system || row.keep;
  const system = systems.includes(want) ? want : "";
  const unknownDisabled = !on || (!!found && !found.trees);
  return { on, systems, system, systemDisabled: !on || !systems.length, unknownDisabled, treesDisabled: unknownDisabled || row.unknown };
}

export function ZonesPanel({ data, fetcher = fetch }: { data: ZonesData; fetcher?: typeof fetch }) {
  const [state, setState] = useState<ZonesState | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const url = `/api/admin/projects/${encodeURIComponent(data.projectId)}/zones`;

  async function load() {
    setMessage("Reading the areas of the boundary file…");
    setError("");
    let body: any = null;
    try {
      const response = await fetcher(url, { headers: { Accept: "application/json" }, credentials: "same-origin" });
      body = await response.json();
    } catch {
      body = null;
    }
    if (!body || !body.ok || !body.zones || !Array.isArray(body.zones.parts)) {
      setMessage((body && body.msg) || "The areas could not be read. Try again.");
      return;
    }
    const s = body as ZonesState;
    setState(s);
    setRows(
      s.zones.parts.map((part) => {
        const first = rowsOf(s, part.index)[0] || {};
        return { role: roleOf(s, part), treatment: first.treatment ?? "", system: "", keep: first.system || "", trees: first.trees_per_ha != null ? String(first.trees_per_ha) : "", unknown: !!first.trees_unknown };
      }),
    );
    setOpen(true);
    setMessage("");
  }

  function answers(s: ZonesState) {
    const parts = s.zones.parts.map((part, i) => {
      const row = rows[i];
      const out: any = { index: part.index, role: row.role };
      if (out.role !== "intervention") return out;
      const d = derive(s, row);
      const kept = rowsOf(s, part.index);
      const first = { ...(kept[0] || {}) };
      first.treatment = row.treatment;
      first.system = d.system || null;
      first.trees_unknown = !d.unknownDisabled && row.unknown;
      first.trees_per_ha = d.treesDisabled ? null : row.trees;
      out.rows = [first].concat(kept.slice(1));
      return out;
    });
    const standard = s.interventions && s.interventions.answered ? s.interventions.standard : null;
    return { parts, standard: standard || "not_decided" };
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!state) return;
    setError("");
    setMessage("Saving…");
    let response: Response | null = null;
    let body: any = null;
    try {
      response = await fetcher(url, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ zones_json: JSON.stringify(answers(state)) }),
      });
      body = await response.json();
    } catch {
      body = null;
    }
    if (response && response.ok && body && body.ok) {
      setMessage(body.msg + (body.summary ? " " + body.summary : ""));
      setOpen(false);
      return;
    }
    setMessage("");
    const lines = ((body && body.errors) || [])
      .filter((e: any) => e.field !== "zones")
      .map((e: any) => {
        const match = /^zone-(\d+)/.exec(e.field || "");
        return (match ? "Area " + (Number(match[1]) + 1) + ": " : "") + e.msg;
      });
    setError([(body && body.msg) || "That did not work. Try again."].concat(lines).join(" "));
  }

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <section className="pz-panel" id="projectZones" aria-labelledby="pzTitle" data-project-id={data.projectId}>
      <div className="pz-head">
        <h2 id="pzTitle">Treatment areas</h2>
        <span className={cx("pz-chip", data.chip.warn && "pz-chip-warn")}>{data.chip.text}</span>
      </div>
      <p className="pz-summary">{data.summary}</p>
      <div className="pz-actions">
        <button type="button" className="pz-btn" id="pzOpen" hidden={open} onClick={load}>Set roles and treatments</button>
      </div>
      <p className="pz-message" id="pzMessage" role="status" aria-live="polite">{message}</p>
      <form className="pz-form" id="pzForm" hidden={!open} noValidate onSubmit={save}>
        <div className="pz-table-wrap">
          <table className="pz-table">
            <caption className="pz-caption">Each area of the boundary file: its role and, for an intervention area, its treatment and trees per hectare. Names are read from the file for this page only.</caption>
            <thead>
              <tr><th scope="col">Area</th><th scope="col">Role</th><th scope="col">Treatment</th><th scope="col">System</th><th scope="col">Trees per hectare</th></tr>
            </thead>
            <tbody id="pzRows">
              {state &&
                state.zones.parts.map((part, i) => {
                  const row = rows[i];
                  if (!row) return null;
                  const d = derive(state, row);
                  const n = part.number;
                  return (
                    <tr key={part.index} data-zone={part.index}>
                      <th scope="row">
                        <span className="pz-number">{String(n)}</span>
                        {" " + (part.name || "Area " + n)}
                        <span className="pz-ha">{" · " + Math.round(part.hectares).toLocaleString("en-GB") + " ha"}</span>
                      </th>
                      <td>
                        <select aria-label={`Role of area ${n}`} data-k="role" value={row.role} onChange={(e) => update(i, { role: e.target.value })}>
                          <option value="">Choose</option>
                          {(state.options.roles || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      </td>
                      <td>
                        <select aria-label={`Treatment of area ${n}`} data-k="treatment" value={row.treatment} disabled={!d.on} onChange={(e) => update(i, { treatment: e.target.value })}>
                          <option value="">Choose</option>
                          {(state.options.treatments || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      </td>
                      <td>
                        <select aria-label={`System of area ${n}`} data-k="system" value={d.system} disabled={d.systemDisabled} onChange={(e) => update(i, { system: e.target.value, keep: "" })}>
                          <option value="">{d.systems.length ? "Not chosen" : "—"}</option>
                          {d.systems.map((key) => <option key={key} value={key}>{(state.options.systems || {})[key] || key}</option>)}
                        </select>
                      </td>
                      <td className="pz-trees">
                        <input type="number" min={1} max={100000} step={1} inputMode="numeric" data-k="trees_per_ha" aria-label={`Trees per hectare of area ${n}`} value={row.trees} disabled={d.treesDisabled} onChange={(e) => update(i, { trees: e.target.value })} />
                        <label className="pz-unknown">
                          <input type="checkbox" data-k="trees_unknown" checked={row.unknown} disabled={d.unknownDisabled} onChange={(e) => update(i, { unknown: e.target.checked })} />
                          {" I don't know"}
                        </label>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        <p className="pz-error" id="pzError" role="alert" hidden={!error}>{error}</p>
        <div className="pz-actions">
          <button type="submit" className="pz-btn pz-btn-primary" id="pzSave">Save the areas</button>
          <button type="button" className="pz-btn" id="pzCancel" onClick={() => { setOpen(false); setMessage(""); }}>Cancel</button>
        </div>
      </form>
    </section>
  );
}
/* eslint-enable @typescript-eslint/no-explicit-any */
