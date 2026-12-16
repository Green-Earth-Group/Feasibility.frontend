"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import {
  MORE_SELECTS,
  areaText,
  givenUp,
  overlapNote,
  partName,
  rowView,
  withTreatment,
  type Choice,
  type Row,
  type ZonePart,
  type ZoneSettings,
  type ZoneState,
  type ZoneView,
} from "./zones";

/**
 * The list of the boundary file's areas (#zonesBox, templates/order_intake.html; static/js/order_intake.js): hidden
 * until the boundary check lists the file's parts, then per part its number on the outline (an SVG of the file's own
 * parts, no map tiles), its name (shown here only), a role and, per intervention area, its treatments. The answers
 * go as one hidden JSON field, written by the form.
 */
export interface ZonesContext {
  title: string;
  hint: string;
  names_note: string;
  caption: string;
  standard_label: string;
  field: string;
  options: string;
  standards: Choice[];
}

export interface ZonesBoxProps {
  zones: ZonesContext;
  settings: ZoneSettings;
  view: ZoneView | null;
  state: ZoneState | null;
  /** Shown without a list: the server asked for answers the page has no list for. */
  forced?: boolean;
  value: string;
  errors: Record<string, string>;
  onChange: (state: ZoneState, field?: string) => void;
}

const fid = (field: string) => `zf-${field}`;

function ErrorLine({ field, errors }: { field: string; errors: Record<string, string> }) {
  return (
    <p className="fe-field-error" id={`${field}-error`} hidden={!errors[field]}>
      {errors[field]}
    </p>
  );
}

function Options({ list, placeholder }: { list: Choice[]; placeholder?: string | null }) {
  return (
    <>
      {placeholder != null && <option value="">{placeholder}</option>}
      {list.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </>
  );
}

function Field(props: {
  field: string;
  label: string;
  extra?: string;
  hidden?: boolean;
  children: ReactNode;
  after?: ReactNode;
  tail?: ReactNode;
  errors: Record<string, string>;
}) {
  return (
    <div className={cx("order-zone-field", props.extra)} hidden={props.hidden}>
      <label htmlFor={fid(props.field)}>{props.label}</label>
      {props.children}
      {props.after}
      <ErrorLine field={props.field} errors={props.errors} />
      {props.tail}
    </div>
  );
}

function control(field: string, key: string, errors: Record<string, string>) {
  return {
    id: fid(field),
    "data-zone-field": field,
    "data-zone-key": key,
    "aria-describedby": `${field}-error`,
    "aria-invalid": errors[field] ? (true as const) : undefined,
  };
}

export function ZonesBox({ zones, settings: s, view, state, forced, value, errors, onChange }: ZonesBoxProps) {
  const [focusZone, setFocusZone] = useState<number | null>(null);
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingFocus.current) return;
    document.getElementById(pendingFocus.current)?.focus();
    pendingFocus.current = null;
  });

  const parts = view?.parts ?? [];
  const shown = !!(view && state && parts.length) || !!forced;

  function setRow(index: number, r: number, row: Row, field: string) {
    const rows = [...(state!.rows[index] ?? [])];
    rows[r] = row;
    onChange({ ...state!, rows: { ...state!.rows, [index]: rows } }, field);
  }

  function rowFields(part: ZonePart, row: Row, r: number) {
    const base = `zone-${part.index}-${r}`;
    const v = rowView(row, s);
    const set = (key: string, field: string) => (val: string | boolean) => setRow(part.index, r, { ...row, [key]: val }, field);
    const str = (key: string) => (typeof row[key] === "string" ? (row[key] as string) : "");
    return (
      <div className="order-zone-row" data-row={r} key={r}>
        <Field
          field={`${base}-treatment`}
          label="Treatment"
          errors={errors}
          after={<p className="order-hint order-zone-option-hint" data-hint-for="treatment">{v.treatmentHint}</p>}
        >
          <select
            className="fe-input"
            {...control(`${base}-treatment`, "treatment", errors)}
            value={str("treatment")}
            onChange={(e) => setRow(part.index, r, withTreatment(row, e.target.value), `${base}-treatment`)}
          >
            <Options list={s.treatments} placeholder="Choose a treatment" />
          </select>
        </Field>
        <Field
          field={`${base}-system`}
          label="System (IPCC agroforestry type)"
          extra="order-zone-system"
          hidden={!v.systems.length}
          errors={errors}
          after={<p className="order-hint order-zone-option-hint" data-hint-for="system">{v.systemHint}</p>}
        >
          <select
            className="fe-input"
            {...control(`${base}-system`, "system", errors)}
            disabled={!v.systems.length}
            value={v.system}
            onChange={(e) => set("system", `${base}-system`)(e.target.value)}
          >
            <Options list={v.systems.map((k) => ({ value: k, label: s.systems[k] ?? k }))} placeholder={v.systems.length ? v.systemPlaceholder : null} />
          </select>
        </Field>
        <div className="order-zone-pair">
          <Field
            field={`${base}-trees`}
            label="Trees per hectare"
            extra="order-zone-trees"
            hidden={!v.treesShown}
            errors={errors}
            after={
              <label className="fe-check order-zone-unknown" htmlFor={fid(`${base}-trees_unknown`)}>
                <input
                  type="checkbox"
                  id={fid(`${base}-trees_unknown`)}
                  data-zone-key="trees_unknown"
                  disabled={!v.treesShown}
                  checked={!!row.trees_unknown}
                  onChange={(e) => set("trees_unknown", `${base}-trees`)(e.target.checked)}
                />
                <span>I don&apos;t know</span>
              </label>
            }
          >
            <input
              className="fe-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={100000}
              step={1}
              {...control(`${base}-trees`, "trees_per_ha", errors)}
              disabled={v.treesDisabled}
              value={str("trees_per_ha")}
              onChange={(e) => set("trees_per_ha", `${base}-trees`)(e.target.value)}
            />
          </Field>
          <Field field={`${base}-area`} label="Hectares (optional)" extra="order-zone-area" errors={errors}>
            <input
              className="fe-input"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              placeholder="Whole area"
              {...control(`${base}-area`, "area_ha", errors)}
              value={str("area_ha")}
              onChange={(e) => set("area_ha", `${base}-area`)(e.target.value)}
            />
          </Field>
        </div>
        <Field field={`${base}-km`} label="Length of the hedgerow (km)" extra="order-zone-km" hidden={!v.kmShown} errors={errors}>
          <input
            className="fe-input"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            {...control(`${base}-km`, "hedgerow_km", errors)}
            disabled={!v.kmShown}
            value={str("hedgerow_km")}
            onChange={(e) => set("hedgerow_km", `${base}-km`)(e.target.value)}
          />
        </Field>
        <details
          className="order-zone-more"
          open={[...MORE_SELECTS.map(([k]) => k), "share_stopping_pct", "start_year"].some((k) => str(k) !== "") || undefined}
        >
          <summary>More about this treatment (optional)</summary>
          <div className="order-zone-more-grid">
            {MORE_SELECTS.map(([key, label, list]) => (
              <Field key={key} field={`${base}-${key}`} label={label} errors={errors}>
                <select className="fe-input" {...control(`${base}-${key}`, key, errors)} value={str(key)} onChange={(e) => set(key, `${base}-${key}`)(e.target.value)}>
                  <Options list={s[list]} placeholder="Not answered" />
                </select>
              </Field>
            ))}
            <Field field={`${base}-share`} label="If it stops: share of production that stops (%)" errors={errors}>
              <input
                className="fe-input"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="any"
                placeholder="100"
                {...control(`${base}-share`, "share_stopping_pct", errors)}
                value={str("share_stopping_pct")}
                onChange={(e) => set("share_stopping_pct", `${base}-share`)(e.target.value)}
              />
            </Field>
            <Field field={`${base}-start_year`} label="Planned start year" errors={errors}>
              <input
                className="fe-input"
                type="number"
                inputMode="numeric"
                min={1950}
                max={2100}
                step={1}
                {...control(`${base}-start_year`, "start_year", errors)}
                value={str("start_year")}
                onChange={(e) => set("start_year", `${base}-start_year`)(e.target.value)}
              />
            </Field>
          </div>
        </details>
        {r > 0 && (
          <button
            type="button"
            className="order-link-button order-zone-remove"
            onClick={() => {
              const rows = (state!.rows[part.index] ?? []).filter((_, i) => i !== r);
              // The button goes with its row: the focus goes to the area's last treatment (WCAG 2.4.3).
              pendingFocus.current = fid(`zone-${part.index}-${rows.length - 1}-treatment`);
              onChange({ ...state!, rows: { ...state!.rows, [part.index]: rows } });
            }}
          >
            Remove this treatment
          </button>
        )}
      </div>
    );
  }

  function item(part: ZonePart) {
    const role = state!.roles[part.index] ?? "";
    const rows = state!.rows[part.index] ?? [{}];
    const parent = part.inside_of != null ? parts.find((p) => p.index === part.inside_of) : null;
    const facts = [`about ${areaText(part.hectares)}`, ...(parent ? [`inside area ${parent.number}`] : [])].join(" · ");
    const roleHint = s.roles.find((x) => x.value === role)?.hint ?? "";
    return (
      <li
        key={part.index}
        className="order-zone"
        data-zone={part.index}
        id={`zone-${part.index}`}
        data-hash={part.hash}
        onFocus={() => setFocusZone(part.index)}
        onBlur={() => setFocusZone(null)}
      >
        <div className="order-zone-head">
          <span className="order-zone-number" aria-hidden="true">
            {part.number}
          </span>
          <p className="order-zone-name">
            <span className="fe-visually-hidden">Area {part.number}: </span>
            {partName(part, parts.length)}
          </p>
          <p className="order-zone-facts">{facts}</p>
        </div>
        {(part.polygons ?? 0) > 1 && <p className="order-hint">{s.messages.merged ?? ""}</p>}
        <div className="order-zone-overlaps">
          {givenUp(part, view!, state!.roles).map((g) => {
            const other = parts.find((p) => p.index === g.to);
            return other ? (
              <p key={g.to} className="order-hint order-zone-overlap">
                {overlapNote(g.hectares, other)}
              </p>
            ) : null;
          })}
        </div>
        <Field
          field={`zone-${part.index}-role`}
          label="What is this area?"
          errors={errors}
          tail={<p className="order-hint order-zone-role-hint">{roleHint}</p>}
        >
          <select
            className="fe-input"
            {...control(`zone-${part.index}-role`, "role", errors)}
            value={role}
            onChange={(e) => onChange({ ...state!, roles: { ...state!.roles, [part.index]: e.target.value } }, `zone-${part.index}-role`)}
          >
            <Options list={s.roles} placeholder="Choose what this area is" />
          </select>
        </Field>
        <div className="order-zone-rows-box" hidden={role !== "intervention"}>
          <div className="order-zone-rows">{role === "intervention" && rows.map((row, r) => rowFields(part, row, r))}</div>
          <button
            type="button"
            className="order-link-button order-zone-add"
            data-zone-add=""
            hidden={rows.length >= s.max_rows}
            onClick={() => {
              pendingFocus.current = fid(`zone-${part.index}-${rows.length}-treatment`);
              onChange({ ...state!, rows: { ...state!.rows, [part.index]: [...rows, {}] } });
            }}
          >
            Add another treatment in this area
          </button>
        </div>
      </li>
    );
  }

  // The largest first, so an area drawn inside an outline stays on top of it.
  const drawn = parts.slice().sort((a, b) => b.hectares - a.hectares);
  return (
    <div className="fe-field order-zones" data-field="zones" id="zonesBox" data-options={zones.options} hidden={!shown}>
      <h3 className="order-zones-title" id="zonesTitle" tabIndex={-1}>
        {zones.title}
      </h3>
      <p className="order-hint" id="zones-hint">
        {zones.hint}
      </p>
      <p className="order-hint order-zones-private">{zones.names_note}</p>
      <ErrorLine field="zones" errors={errors} />
      <div className="order-zones-layout">
        <figure className="order-zones-map">
          <svg id="zonesMap" viewBox={view?.view_box || "0 0 1000 1000"} role="img" aria-labelledby="zonesMapCaption" focusable="false">
            {state &&
              drawn.map((p) =>
                p.path ? (
                  <path
                    key={`s${p.index}`}
                    d={p.path}
                    fillRule="evenodd"
                    data-zone-shape={p.index}
                    className={cx("order-zone-shape", `is-${(state.roles[p.index] || "none").replace("_", "-")}`, focusZone === p.index && "is-focus")}
                  />
                ) : null,
              )}
            {drawn.map((p) =>
              p.label_x != null ? (
                <text key={`l${p.index}`} x={p.label_x} y={p.label_y ?? 0} className="order-zone-label" textAnchor="middle" dominantBaseline="central">
                  {p.number}
                </text>
              ) : null,
            )}
          </svg>
          <figcaption id="zonesMapCaption">{zones.caption}</figcaption>
        </figure>
        <ol className="order-zones-list" id="zonesList" aria-labelledby="zonesTitle">
          {state && parts.map(item)}
        </ol>
      </div>
      <div className="order-zones-standard">
        <label htmlFor="zonesStandard">
          {/* One text node with its space, as the original: React would split it in two, which shifts a pixel. */}
          {`${zones.standard_label} `}
          <span className="order-optional">(optional)</span>
        </label>
        <select
          className="fe-input"
          id="zonesStandard"
          data-zone-standard=""
          value={state?.standard ?? "not_decided"}
          onChange={(e) => state && onChange({ ...state, standard: e.target.value })}
        >
          <Options list={zones.standards} />
        </select>
      </div>
      <input type="hidden" name={zones.field} id={zones.field} value={value} />
    </div>
  );
}
