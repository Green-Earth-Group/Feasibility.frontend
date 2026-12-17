"use client";

/**
 * The species analysis results (the old page's Species modal, project_detail_species_result.js buildHTML): overview,
 * size warnings, standing carbon and wood density per shortlisted species, the shortlist, the suitability screen and
 * the full species pool from GBIF. Every field may be missing.
 */
import { useState } from "react";
import {
  BarList,
  DataTable,
  Legend,
  Note,
  ResultSection,
  Stats,
  Tag,
  arr,
  fixed,
  n,
  num,
  obj,
  str,
  type Json,
  type ResultProps,
  type Tone,
} from "./Primitives";

/** The shortlist shows this many rows until the visitor asks for all of them. */
const FIRST_ROWS = 10;

/** A number, or a numeric string (the old page read these with Number()). */
function nb(v: unknown): number | null {
  if (typeof v === "string" && v.trim() !== "") {
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
  }
  return n(v);
}

const f1 = (v: unknown, unit = "") => fixed(nb(v), 1, unit);
const f3 = (v: unknown) => fixed(nb(v), 3);

/** The shortlist rows with a carbon value (the old page's _carbonRows): rows marked not rankable have none. */
function carbonRows(list: Json[]): Json[] {
  return list.filter((s) => nb(s.standing_tC_ha) !== null && !("carbon_rankable" in s && !s.carbon_rankable));
}

/** "Genus species" for chart labels. */
const shortName = (s: Json) => str(s.species, "—").split(/\s+/).slice(0, 2).join(" ");

const LEVEL: Record<string, { label: string; tone: Tone }> = {
  full: { label: "Full data", tone: "green" },
  partial: { label: "Partial data", tone: "amber" },
  none: { label: "No data", tone: "orange" },
};

const DBH_SOURCE: Record<string, { label: string; tone: Tone }> = {
  species_catalog: { label: "Catalogue", tone: "green" },
  text_quote: { label: "Quoted", tone: "green" },
  llm_text: { label: "From text", tone: "green" },
  feldpausch_fallback: { label: "From height", tone: "blue" },
  llm_knowledge: { label: "Model estimate", tone: "amber" },
};

const GROWTH_TONE: Record<string, Tone> = { fast: "green", medium: "amber", slow: "grey" };
const CONFIDENCE_MARK: Record<string, string> = { explicit: "●", inferred: "◐" };

const SUITABILITY: Record<string, { label: string; tone: Tone }> = {
  suitable: { label: "Suitable", tone: "green" },
  potentially_suitable: { label: "Potentially suitable", tone: "amber" },
  // suitability_v2: no rainfall, dry-season or temperature range from any source, so the site check could not run
  // (feasibility-earth-app #307, Angel Armas's review of 20-11-2026). Never read as "potentially suitable".
  insufficient_data: { label: "Not assessed: no climate data", tone: "grey" },
};

const CRITERION: Record<string, string> = {
  rainfall: "rainfall",
  dry_season: "dry season",
  temperature: "temperature",
  tidal_habitat: "tidal habitat",
  wet_habitat: "wet habitat",
  evidence: "evidence",
};

const K_SOURCE: Record<string, string> = {
  growth_rate_explicit: "stated growth rate",
  growth_rate_inferred: "inferred growth rate",
  wood_density_proxy: "from wood density",
  regional_default: "regional default",
};

const capitalise = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function SuitabilityTag({ row }: { row: Json }) {
  const screen = obj(row.screen);
  const st = SUITABILITY[str(screen.category)];
  if (!st) return null;
  const open = arr(screen.verify).map((c) => CRITERION[str(c)] ?? str(c)).filter(Boolean);
  const conflicts = arr(screen.conflicts).map((c) => str(c)).filter(Boolean);
  const title = st.label + (open.length ? `: check ${open.join(", ")}` : "") + (conflicts.length ? ` (sources disagree: ${conflicts.join("; ")})` : "");
  return (
    <span title={title}>
      <Tag tone={st.tone}>{st.label}</Tag>
    </span>
  );
}

/** The tags under a shortlisted species' name. */
function SpeciesTags({ row }: { row: Json }) {
  const level = LEVEL[str(row.data_level)];
  const unranked = "carbon_rankable" in row && !row.carbon_rankable;
  return (
    <span className="sp-tags">
      {level && <Tag tone={level.tone}>{level.label}</Tag>}
      <SuitabilityTag row={row} />
      {unranked && (
        <span title="No carbon value from published sources, so no carbon rank">
          <Tag tone="amber">Needs checking</Tag>
        </span>
      )}
      {row.anomaly_flag === true && (
        <span title={str(row.anomaly_note)}>
          <Tag tone="orange">Unusual size</Tag>
        </span>
      )}
    </span>
  );
}

function Growth({ row }: { row: Json }) {
  const cls = str(row.growth_rate_class);
  const k = nb(row.k);
  const kSource = str(row.k_source);
  const confidence = str(row.growth_rate_confidence);
  return (
    <>
      {cls ? (
        <span className="sp-growth">
          <Tag tone={GROWTH_TONE[cls] ?? "grey"}>{capitalise(cls)}</Tag>
          <span className="sp-mark" title={`Confidence: ${confidence || "unknown"}`}>
            {CONFIDENCE_MARK[confidence] ?? "○"}
          </span>
        </span>
      ) : (
        "—"
      )}
      {k !== null && (
        <span className="sp-sub">
          rate {num(k)}
          {kSource ? ` · ${K_SOURCE[kSource] ?? kSource}` : ""}
        </span>
      )}
    </>
  );
}

/** Standing carbon per species, over the most it could hold (b-max): two bars on one row. */
function CarbonBars({ list }: { list: Json[] }) {
  const top = Math.max(0, ...list.flatMap((s) => [nb(s.standing_tC_ha) ?? 0, nb(s.b_max) ?? 0]));
  const w = (v: number | null) => (v === null || top <= 0 ? 0 : Math.max(0, Math.min(100, (v / top) * 100)));
  return (
    <figure className="rs-chart">
      <ul className="rs-barlist" aria-label="Standing carbon per shortlisted species">
        {list.map((s, i) => {
          const standing = nb(s.standing_tC_ha);
          const bmax = nb(s.b_max);
          return (
            <li key={i}>
              <span className="rs-barlist-label sp-name" title={str(s.species)}>
                {shortName(s)}
              </span>
              <svg className="rs-barlist-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
                <rect x="0" y="0" width="100" height="8" rx="2" className="rs-track" />
                <rect x="0" y="0" width={w(bmax)} height="8" rx="2" className="rs-fill is-green sp-bmax" />
                <rect x="0" y="0" width={w(standing)} height="8" rx="2" className="rs-fill is-green" />
              </svg>
              <span className="rs-barlist-value">{standing === null ? "no figure" : `${f1(standing)} · max ${f1(bmax)}`}</span>
            </li>
          );
        })}
      </ul>
      <ul className="rs-legend">
        <li>
          <span className="rs-swatch is-green" aria-hidden="true" />
          Standing carbon (t C/ha)
        </li>
        <li>
          <span className="rs-swatch is-green sp-bmax" aria-hidden="true" />
          Most it could hold (t C/ha)
        </li>
      </ul>
    </figure>
  );
}

const densityTone = (v: number | null): Tone => (v === null ? "grey" : v >= 0.8 ? "ink" : v >= 0.65 ? "green" : "teal");

/** Labels for BarList, made unique (it keys its rows by label). */
function uniqueLabels(list: Json[]): string[] {
  const seen = new Map<string, number>();
  return list.map((s) => {
    const base = shortName(s);
    const k = (seen.get(base) ?? 0) + 1;
    seen.set(base, k);
    return k > 1 ? `${base} (${k})` : base;
  });
}

function screenedOutReason(row: Json): string {
  const kind = (c: Json, side: string) => {
    const src = obj(c.source);
    return str(obj(obj(src.bounds)[side]).kind) || str(src.kind);
  };
  return arr(row.criteria)
    .map(obj)
    .filter((c) => c.status === "fail")
    .map((c) => {
      const site = obj(c.site);
      const sp = obj(c.species);
      switch (c.criterion) {
        case "rainfall":
          return kind(c, "min") === "reported"
            ? `rainfall ${num(site.rainfall_mm)} mm is below ${num(sp.min_mm)} mm, the lowest its source reports it at`
            : `rainfall ${num(site.rainfall_mm)} mm is below its ${num(sp.min_mm)} mm minimum`;
        case "temperature":
          return `average temperature ${fixed(site.mat_c, 1)} °C is outside ${n(sp.min_c) === null ? "" : num(sp.min_c)}–${n(sp.max_c) === null ? "" : num(sp.max_c)} °C`;
        case "dry_season":
          return `${num(site.dry_months)} dry months, more than the ${num(sp.max_months)} its source gives`;
        case "tidal_habitat":
          return "grows only in tidal habitats, and the site has no mangroves";
        default:
          return CRITERION[str(c.criterion)] ?? str(c.criterion, "did not pass");
      }
    })
    .join("; ");
}

function SuitabilityScreen({ doc }: { doc: Json }) {
  if (!obj(doc.species_method).screen) return null;
  const out = arr(doc.species_screened_out).map(obj);
  const site = obj(doc.site_climate);
  const facts: string[] = [];
  if (nb(site.rainfall_mm) !== null) facts.push(`rainfall ${num(nb(site.rainfall_mm))} mm a year`);
  if (nb(site.dry_months) !== null) facts.push(`${num(nb(site.dry_months))} dry months`);
  if (nb(site.mat_c) !== null) facts.push(`average temperature ${f1(site.mat_c)} °C`);
  return (
    <ResultSection
      title="Suitability check"
      sub="A desk check against cited sources, not a field survey. Soil, drainage and whether a species is native were not assessed."
    >
      <p className="sp-text">The site: {facts.length ? facts.join(" · ") : "climate not available"}.</p>
      <p className="sp-text">
        <strong>Ruled out ({out.length})</strong>
        {out.length ? "" : ": none"}
      </p>
      {out.length > 0 && (
        <ul className="sp-list">
          {out.map((r, i) => (
            <li key={i}>
              <em>{str(r.species, "—")}</em> — {screenedOutReason(r) || "did not pass"}
            </li>
          ))}
        </ul>
      )}
    </ResultSection>
  );
}

export function SpeciesResults({ doc }: ResultProps) {
  const [showAll, setShowAll] = useState(false);
  const [showPool, setShowPool] = useState(false);

  const list = arr(doc.species_vcs_short_list).map(obj);
  const all = arr(doc.species).map(obj);
  const ranked = carbonRows(list);
  const top = ranked[0] ?? {};
  const gated = list.some((s) => "carbon_rankable" in s);
  const anomalies = list.filter((s) => s.anomaly_flag === true);
  const fromHeight = list.filter((s) => s.dbh_source === "feldpausch_fallback").length;
  const modelEstimate = list.filter((s) => s.dbh_source === "llm_knowledge").length;
  const avg = ranked.length ? ranked.reduce((a, s) => a + (nb(s.standing_tC_ha) ?? 0), 0) / ranked.length : null;
  const topName = str(top.species);
  const shown = showAll ? list : list.slice(0, FIRST_ROWS);
  const densityLabels = uniqueLabels(list);

  return (
    <div className="rs-results">
      <ResultSection title="Overview">
        <Stats
          items={[
            {
              label: "Top species",
              value: topName || "—",
              note: topName ? `Rank ${nb(top.rank) ?? 1} · ${f1(top.standing_tC_ha, " t C/ha")}` : "No species with a carbon rank",
              tone: "teal",
            },
            {
              label: "Average standing carbon",
              value: fixed(avg, 1, " t C/ha"),
              note: gated ? `Across the ${ranked.length} species with a carbon rank` : "Across the shortlist",
            },
            { label: "Shortlisted", value: `${list.length}`, note: gated ? `Species, ${ranked.length} with a carbon rank` : "Ranked species" },
            { label: "Species found", value: `${all.length}`, note: "In GBIF records for the area" },
            { label: "Diameter from height", value: `${fromHeight}`, note: "Worked out with a height equation" },
            { label: "Diameter estimated", value: `${modelEstimate}`, note: "Model estimate, no published source" },
          ]}
        />
      </ResultSection>

      {anomalies.length > 0 && (
        <ResultSection title="Check before relying on these figures">
          <div className="sp-warning" role="note">
            <p className="sp-text">
              <strong>
                {anomalies.length} {anomalies.length === 1 ? "species has" : "species have"} an unusual trunk diameter for its height
              </strong>
            </p>
            <ul className="sp-list">
              {anomalies.map((s, i) => (
                <li key={i}>
                  <em>{str(s.species, "—")}</em>
                  {str(s.anomaly_note) ? ` — ${str(s.anomaly_note)}` : ""}
                </li>
              ))}
            </ul>
            <Note>Measure these in the field before relying on the projections.</Note>
          </div>
        </ResultSection>
      )}

      <ResultSection title="Carbon each species could store" sub="Standing carbon at the projection horizon (Chapman-Richards growth, Chave et al. 2014 biomass equations).">
        {list.length ? <CarbonBars list={list} /> : <Note>No species were shortlisted.</Note>}
      </ResultSection>

      <ResultSection title="Wood density" sub="Denser wood stores more carbon for the same size of tree (g/cm³).">
        {list.length ? (
          <>
            <BarList
              rows={list.map((s, i) => {
                const v = nb(s.wood_density);
                return { label: densityLabels[i], value: v ?? 0, display: v === null ? "no data" : f3(v), tone: densityTone(v) };
              })}
            />
            <Legend
              items={[
                { label: "0.80 and above", tone: "ink" },
                { label: "0.65 to 0.80", tone: "green" },
                { label: "Below 0.65", tone: "teal" },
              ]}
            />
          </>
        ) : (
          <Note>No species were shortlisted.</Note>
        )}
      </ResultSection>

      <ResultSection title={`Shortlisted species (${list.length})`}>
        {list.length ? (
          <>
            <DataTable<Json>
              caption="Shortlisted species"
              rows={shown}
              rowKey={(_, i) => `${i}`}
              columns={[
                { label: "Rank", cell: (s) => (nb(s.rank) === null ? "—" : num(nb(s.rank))) },
                {
                  label: "Species",
                  cell: (s) => (
                    <>
                      <em className="sp-species">{str(s.species, "—")}</em>
                      <SpeciesTags row={s} />
                    </>
                  ),
                },
                {
                  label: "Standing carbon (t C/ha)",
                  numeric: true,
                  cell: (s) => (
                    <>
                      <strong>{f1(s.standing_tC_ha)}</strong>
                      <span className="sp-sub">max {f1(s.b_max)}</span>
                    </>
                  ),
                },
                { label: "Wood density", numeric: true, cell: (s) => f3(s.wood_density) },
                {
                  label: "Trunk diameter",
                  cell: (s) => {
                    if (nb(s.dbh_average_cm) === null) return "—";
                    const src = DBH_SOURCE[str(s.dbh_source)];
                    return (
                      <>
                        {f1(s.dbh_average_cm, " cm")}
                        <span className="sp-sub">
                          {f1(s.dbh_conservative_cm)}–{f1(s.dbh_optimistic_cm)} cm
                        </span>
                        {src && <Tag tone={src.tone}>{src.label}</Tag>}
                      </>
                    );
                  },
                },
                {
                  label: "Height",
                  cell: (s) =>
                    nb(s.height_average_m) === null ? (
                      "—"
                    ) : (
                      <>
                        {f1(s.height_average_m, " m")}
                        <span className="sp-sub">
                          {f1(s.height_conservative_m)}–{f1(s.height_optimistic_m)} m
                        </span>
                      </>
                    ),
                },
                { label: "Growth", cell: (s) => <Growth row={s} /> },
                { label: "GBIF records", numeric: true, cell: (s) => (nb(s.gbif_occurrences) === null ? "—" : num(nb(s.gbif_occurrences))) },
              ]}
            />
            {list.length > FIRST_ROWS && (
              <button type="button" className="sp-toggle" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                {showAll ? `Show the first ${FIRST_ROWS} only` : `Show all ${list.length} species`}
              </button>
            )}
            <Note>
              Diameter and height: average, with the low–high range below. Trunk diameter source: <strong>Catalogue</strong>, <strong>Quoted</strong> or{" "}
              <strong>From text</strong> = taken from published sources (ICRAF, Wikipedia); <strong>From height</strong> = worked out from the height
              (Feldpausch et al. 2012); <strong>Model estimate</strong> = an AI model&apos;s estimate that cannot be traced to a source.
            </Note>
            <Note>Growth confidence: ● stated by a source · ◐ inferred · ○ unknown.</Note>
          </>
        ) : (
          <Note>No species were shortlisted.</Note>
        )}
      </ResultSection>

      <SuitabilityScreen doc={doc} />

      <ResultSection title={`All species found in GBIF (${all.length})`}>
        {all.length ? (
          <>
            <button type="button" className="sp-toggle" aria-expanded={showPool} onClick={() => setShowPool((v) => !v)}>
              {showPool ? "Hide the list" : `Show all ${all.length} species`}
            </button>
            {showPool && (
              <DataTable<{ i: number; s: Json }>
                caption="All species found in GBIF"
                rows={all.map((s, i) => ({ i, s }))}
                rowKey={(r) => `${r.i}`}
                columns={[
                  { label: "#", cell: (r) => r.i + 1 },
                  { label: "Species", cell: (r) => <em>{str(r.s.species, "—")}</em> },
                  { label: "Wood density", numeric: true, cell: (r) => f3(r.s.wood_density) },
                  { label: "Trunk diameter", numeric: true, cell: (r) => f1(r.s.dbh_average_cm, " cm") },
                  { label: "Height", numeric: true, cell: (r) => f1(r.s.height_average_m, " m") },
                  { label: "GBIF records", numeric: true, cell: (r) => (nb(r.s.gbif_occurrences) === null ? "—" : num(nb(r.s.gbif_occurrences))) },
                ]}
              />
            )}
          </>
        ) : (
          <Note>No species were found.</Note>
        )}
      </ResultSection>
    </div>
  );
}
