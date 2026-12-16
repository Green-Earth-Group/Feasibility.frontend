"use client";

/**
 * The carbon sequestration results (the old page's results modal, static/js/project_detail_carbon_result.js
 * buildHTML and renderCharts), for every growth model: IPCC Tier-1, Chapman-Richards, species-optimised and
 * user-selected species. Totals are shown in tonnes CO₂e (the document stores them in MtCO₂e); per-hectare rates
 * are shown as stored. Results only: the run forms (growth model, sliders, species search) stay on the old page.
 */
import { useState, type ReactNode } from "react";
import {
  ColumnChart,
  DataTable,
  LineChart,
  Note,
  ResultSection,
  Stats,
  Tag,
  arr,
  ha,
  n,
  num,
  obj,
  str,
  type Column,
  type Json,
  type ResultProps,
} from "./Primitives";

const T = "tCO₂e";
const RATE = "tCO₂e/ha/yr";

const MODEL_LABELS: Record<string, string> = {
  ipcc_tier1: "IPCC Tier-1",
  chapman_richards: "Chapman-Richards",
  species_optimized: "Species-optimised",
  user_selected_species: "User-selected species",
};

const AREA_SOURCES: Record<string, string> = {
  eligibility_analysis: "the eligible area from the eligibility analysis",
  full_aoi: "the whole project boundary",
  user_override: "an area entered for this study",
  treatment_units: "the planted areas of the project",
};

const plainFmt = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 4 });

/** A value as stored (up to 4 decimals, no rounding to a scale): per-hectare rates and model parameters. */
function plain(v: unknown, unit = ""): string {
  const x = n(v);
  if (x === null) return "—";
  const s = plainFmt.format(x);
  return unit ? `${s} ${unit}` : s;
}

/** MtCO₂e (as stored) to tonnes. */
function mtToT(v: unknown): number | null {
  const x = n(v);
  return x === null ? null : x * 1_000_000;
}

/** "growth_rate_inferred" → "growth rate inferred". */
function words(v: unknown): string {
  return str(v).replace(/_/g, " ");
}

interface YearRow {
  year: number;
  low: number | null;
  avg: number | null;
  high: number | null;
  annual: number | null;
  rateLow: number | null;
  rate: number | null;
  rateHigh: number | null;
}

function readRecords(v: unknown): YearRow[] {
  return arr(v)
    .map((r) => obj(r))
    .filter((r) => n(r.year) !== null)
    .map((r) => ({
      year: n(r.year) as number,
      low: n(r.cum_low),
      avg: n(r.cum_avg),
      high: n(r.cum_high),
      annual: n(r.total_avg),
      rateLow: n(r.low_tCO2_per_ha),
      rate: n(r.avg_tCO2_per_ha),
      rateHigh: n(r.high_tCO2_per_ha),
    }))
    .sort((a, b) => a.year - b.year);
}

/** Facts as label / value pairs (the old modal's two-column grids). Rows without a value are left out. */
function Facts({ items }: { items: { label: string; value: ReactNode }[] }) {
  const shown = items.filter((i) => i.value !== "" && i.value !== null && i.value !== undefined && i.value !== "—");
  if (!shown.length) return null;
  return (
    <dl className="rs-carbon-facts">
      {shown.map((i) => (
        <div key={i.label}>
          <dt>{i.label}</dt>
          <dd>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The existing canopy as measured; an older study stored only a forest status (as the old view words it). */
function existingCanopy(eco: Json): string {
  const stored = str(eco.existing_canopy);
  if (stored) return stored;
  const status = str(eco.forest_status);
  if (!status || status === "Unknown") return "";
  return status === "Primary"
    ? "primary-like (mean tree cover above 70% in 2000, no recorded loss)"
    : "not primary forest (mean tree cover in 2000 of 70% or less, or recorded forest loss)";
}

function SpeciesName({ name, extra }: { name: string; extra?: ReactNode }) {
  return (
    <>
      <em>{name || "—"}</em>
      {extra}
    </>
  );
}

// ── Model-specific parameter blocks ────────────────────────────────────────────────────────────────────────────

function Tier1Rates({ s }: { s: Json }) {
  const young = n(s.young_years) ?? 20;
  const rows = obj(s.tier1_rows);
  const band = obj(s.tier1_band);
  const periods = [
    { key: "young", label: `Years 1–${young}`, row: obj(rows.young), band: arr(band.young) },
    { key: "older", label: `After year ${young}`, row: obj(rows.older), band: arr(band.older) },
  ].filter((p) => Object.keys(p.row).length > 0);
  const columns: Column<(typeof periods)[number]>[] = [
    { label: "Period", cell: (p) => p.label },
    { label: "Low", numeric: true, cell: (p) => plain(p.row.rate_low_tCO2e_ha_yr ?? p.band[0]) },
    { label: "Expected", numeric: true, cell: (p) => <strong>{plain(p.row.rate_tCO2e_ha_yr)}</strong> },
    { label: "High", numeric: true, cell: (p) => plain(p.row.rate_high_tCO2e_ha_yr ?? p.band[1]) },
    { label: "Uncertainty", cell: (p) => str(p.row.rate_uncertainty_type, "—") },
  ];
  const rule = obj(s.age_rule);
  return (
    <ResultSection title="Growth rates used" sub={`IPCC Tier-1 removal rates for regrowing forest, in ${RATE} (above ground).`}>
      {n(s.rate_after_young_tCO2e_ha) !== null ? (
        <Stats
          items={[
            { label: `Years 1–${young}`, value: plain(s.base_rate_tCO2e_ha, RATE), tone: "teal" },
            { label: `After year ${young}`, value: plain(s.rate_after_young_tCO2e_ha, RATE) },
          ]}
        />
      ) : (
        <Stats items={[{ label: "Base rate", value: plain(s.base_rate_tCO2e_ha, RATE), note: "IPCC Tier-1", tone: "teal" }]} />
      )}
      {periods.length > 0 && <DataTable caption="IPCC Tier-1 rates by period" columns={columns} rows={periods} rowKey={(p) => p.key} />}
      {rule.applied === true && (
        <Note>
          The rate after year {young} was capped at the early rate: the table gives {plain(rule.older_table_rate_tCO2e_ha_yr, RATE)}, the projection uses{" "}
          {plain(rule.older_rate_used_tCO2e_ha_yr, RATE)}.
        </Note>
      )}
    </ResultSection>
  );
}

function ChapmanRichards({ s }: { s: Json }) {
  const cr = obj(s.chapman_richards);
  return (
    <ResultSection title="Growth curve settings" sub="The Chapman-Richards curve the projection follows.">
      <Stats
        items={[
          { label: "Maximum carbon", value: plain(cr.b_max, "tCO₂e/ha"), note: "b_max", tone: "teal" },
          { label: "Growth rate", value: plain(cr.k), note: "k" },
          { label: "Shape", value: plain(cr.shape) },
          { label: "Starting carbon", value: plain(n(cr.intercept) ?? 0, "tCO₂e/ha"), note: "intercept" },
        ]}
      />
      <Note>Carbon at year t: b_max × (1 − e^(−k·t))^shape + intercept.</Note>
    </ResultSection>
  );
}

function StandNote({ s }: { s: Json }) {
  const stand = obj(s.stand_inputs);
  const trees = n(stand.trees_per_ha);
  const density = n(stand.stand_density_correction);
  if (trees === null && density === null) return null;
  return (
    <Note>
      Stand: {trees !== null ? `${num(trees)} trees per hectare` : "trees per hectare not recorded"}
      {density !== null ? `, stand density correction ${plain(density)}` : ""}.
    </Note>
  );
}

function SpeciesOptimised({ s }: { s: Json }) {
  const stored = arr(s.species_selections).map(obj);
  const top = obj(s.top_species);
  const rows = stored.length ? stored : Object.keys(top).length ? [top] : [];
  const multi = rows.length > 1;
  const columns: Column<Json>[] = [
    {
      label: "Species",
      cell: (r) => <SpeciesName name={str(r.species)} extra={n(r.rank) !== null ? <span className="rs-carbon-muted"> #{num(r.rank)}</span> : null} />,
    },
    ...(multi ? [{ label: "Area", numeric: true, cell: (r: Json) => ha(r.area_ha) }] : []),
    {
      label: "Standing carbon (tC/ha)",
      numeric: true,
      cell: (r) => (
        <>
          {plain(r.standing_tC_ha)}
          {r.ceiling_hit === true && (
            <>
              {" "}
              <Tag tone="amber">ceiling</Tag>
            </>
          )}
        </>
      ),
    },
    { label: "Maximum (tCO₂e/ha)", numeric: true, cell: (r) => plain(r.b_max_tCO2e_ha) },
    {
      label: "Growth rate k",
      numeric: true,
      cell: (r) => (
        <>
          {plain(r.k)}
          {str(r.k_source) && <span className="rs-carbon-muted"> ({words(r.k_source)})</span>}
        </>
      ),
    },
    { label: "Shape", numeric: true, cell: (r) => plain(r.shape) },
  ];
  const ceiling = rows.some((r) => r.ceiling_hit === true);
  return (
    <ResultSection title="Species used" sub={multi ? `${rows.length} species blended, with growth parameters from the species analysis.` : "Growth parameters from the species analysis."}>
      {rows.length ? (
        <DataTable caption="Species and their growth parameters" columns={columns} rows={rows} rowKey={(r, i) => `${str(r.species)}-${i}`} />
      ) : (
        <Note>No species recorded for this study.</Note>
      )}
      {multi && <Note>Total area: {ha(s.area_ha)}.</Note>}
      {ceiling && <Note>“Ceiling”: the species’ maximum was capped at the 250 tC/ha ceiling, so the value shown is the ceiling’s, not the species’.</Note>}
      <StandNote s={s} />
    </ResultSection>
  );
}

function UserSpecies({ s }: { s: Json }) {
  const list = arr(s.user_species_selections).map(obj);
  const legacy = obj(s.selected_species);
  const rows = list.length ? list : Object.keys(legacy).length ? [legacy] : [];
  if (!rows.length) {
    return (
      <ResultSection title="Species used">
        <Note>No species recorded for this study.</Note>
      </ResultSection>
    );
  }
  if (rows.length > 1) {
    const columns: Column<Json>[] = [
      {
        label: "Species",
        cell: (r) => <SpeciesName name={str(r.species)} extra={str(r.common_name) ? <span className="rs-carbon-muted"> · {str(r.common_name)}</span> : null} />,
      },
      { label: "Area", numeric: true, cell: (r) => ha(r.area_ha) },
      { label: "Maximum (tCO₂e/ha)", numeric: true, cell: (r) => plain(r.b_max_tCO2e_ha) },
      {
        label: "Growth rate k",
        numeric: true,
        cell: (r) => (
          <>
            {plain(r.k)}
            {str(r.k_source) && <span className="rs-carbon-muted"> ({words(r.k_source)})</span>}
          </>
        ),
      },
      { label: "Wood density (g/cm³)", numeric: true, cell: (r) => plain(r.wood_density) },
    ];
    return (
      <ResultSection title="Species used" sub={`${rows.length} species blended, chosen from the species catalogue.`}>
        <DataTable caption="Selected species and their growth parameters" columns={columns} rows={rows} rowKey={(r, i) => `${str(r.species)}-${i}`} />
        <Note>Total area: {ha(s.area_ha)}.</Note>
        <StandNote s={s} />
      </ResultSection>
    );
  }
  const sp = rows[0];
  const ksrc = str(sp.k_source);
  return (
    <ResultSection title="Species used" sub="Chosen from the species catalogue.">
      <Facts
        items={[
          { label: "Species", value: str(sp.species) ? <em>{str(sp.species)}</em> : "" },
          { label: "Common name", value: str(sp.common_name) },
          { label: "Family", value: str(sp.family) },
          { label: "Wood density", value: plain(sp.wood_density, "g/cm³") },
          { label: "Height", value: plain(sp.height_m, "m") },
          { label: "Trunk diameter (DBH)", value: plain(sp.dbh_cm, "cm") },
          { label: "Maximum carbon", value: plain(sp.b_max_tC_ha, "tC/ha") },
          { label: "Maximum CO₂e", value: plain(sp.b_max_tCO2e_ha, "tCO₂e/ha") },
          { label: "Growth rate k", value: n(sp.k) !== null ? `${plain(sp.k)}${ksrc ? ` (${words(ksrc)})` : ""}` : "" },
          { label: "Shape", value: plain(sp.shape) },
          { label: "Biomass model", value: str(sp.agb_model) },
        ]}
      />
      {(n(sp.b_max_tC_ha) !== null || n(sp.b_max_tCO2e_ha) !== null) && (
        <Note>
          Carbon to CO₂e: {plain(sp.b_max_tC_ha, "tC/ha")} × 44/12 = {plain(sp.b_max_tCO2e_ha, "tCO₂e/ha")}.
        </Note>
      )}
      <StandNote s={s} />
    </ResultSection>
  );
}

// ── Year-by-year table ─────────────────────────────────────────────────────────────────────────────────────────

function YearTable({ records }: { records: YearRow[] }) {
  const [all, setAll] = useState(false);
  const last = records.length ? records[records.length - 1].year : null;
  const marked = records.filter((r) => r.year === 1 || r.year % 5 === 0 || r.year === last);
  const rows = all ? records : marked;
  const columns: Column<YearRow>[] = [
    { label: "Year", cell: (r) => num(r.year) },
    { label: "Low (cumulative)", numeric: true, cell: (r) => num(r.low, T) },
    { label: "Expected (cumulative)", numeric: true, cell: (r) => <strong>{num(r.avg, T)}</strong> },
    { label: "High (cumulative)", numeric: true, cell: (r) => num(r.high, T) },
    { label: "Removed that year", numeric: true, cell: (r) => num(r.annual, T) },
    { label: "Rate per hectare", numeric: true, cell: (r) => plain(r.rate, RATE) },
  ];
  return (
    <ResultSection title="Year by year" sub={all ? `All ${records.length} years.` : "Selected years; show every year for the full table."}>
      <DataTable caption="Carbon removals year by year" columns={columns} rows={rows} rowKey={(r) => String(r.year)} />
      {marked.length < records.length && (
        <div className="rs-carbon-actions">
          <button type="button" className="dash-btn is-quiet is-small" aria-expanded={all} onClick={() => setAll((v) => !v)}>
            {all ? "Show selected years" : "Show every year"}
          </button>
        </div>
      )}
    </ResultSection>
  );
}

// ── The result ─────────────────────────────────────────────────────────────────────────────────────────────────

export function CarbonResults({ doc }: ResultProps) {
  const d = obj(doc);
  const s = obj(d.carbon_seq_stats);
  const c = obj(s.cumulative);
  const eco = obj(s.ecosystem);
  const records = readRecords(s.annual_records);
  const model = str(s.growth_model) || str(d.growth_model) || "ipcc_tier1";
  const isCR = model === "chapman_richards";
  const isSO = model === "species_optimized";
  const isUS = model === "user_selected_species";
  const isTier1 = !isCR && !isSO && !isUS;
  const years = n(s.projection_years) ?? n(d.projection_years) ?? (records.length ? records[records.length - 1].year : null);
  const lastRec = records.length ? records[records.length - 1] : null;

  // Cumulative totals: the stored MtCO₂e, in tonnes; failing that, the last year of the projection.
  const low = mtToT(c.low_MtCO2e) ?? lastRec?.low ?? null;
  const avg = mtToT(c.avg_MtCO2e) ?? lastRec?.avg ?? null;
  const high = mtToT(c.high_MtCO2e) ?? lastRec?.high ?? null;

  const modelLabel = isTier1
    ? str(s.tier1_method)
      ? "IPCC Tier-1, by forest age"
      : "IPCC Tier-1"
    : MODEL_LABELS[model] ?? words(model);

  const speciesStat = (() => {
    if (isSO) {
      const sels = arr(s.species_selections).map(obj);
      if (sels.length > 1) return { label: "Species", value: `${sels.length} blended`, note: sels.slice(0, 2).map((x) => str(x.species, "?")).join(", ") + (sels.length > 2 ? "…" : "") };
      const sp = sels[0] ?? obj(s.top_species);
      return { label: "Top species", value: str(sp.species, "—"), note: `Rank ${num(n(sp.rank) ?? 1)} by carbon potential` };
    }
    if (isUS) {
      const list = arr(s.user_species_selections).map(obj);
      const rows = list.length ? list : Object.keys(obj(s.selected_species)).length ? [obj(s.selected_species)] : [];
      if (rows.length > 1) return { label: "Species", value: `${rows.length} blended`, note: rows.slice(0, 2).map((x) => str(x.species, "?")).join(", ") + (rows.length > 2 ? "…" : "") };
      const sp = rows[0] ?? {};
      return { label: "Selected species", value: str(sp.species, "—"), note: str(sp.common_name, "Chosen from the catalogue") };
    }
    return null;
  })();

  const areaSource = AREA_SOURCES[str(s.area_source)];
  const labels = records.map((r) => String(r.year));

  const ecoItems = isTier1
    ? [
        { label: "Biome", value: str(eco.biome) },
        { label: "Ecoregion", value: str(eco.eco_name) },
        { label: "Existing canopy", value: existingCanopy(eco) },
        { label: "Realm", value: str(eco.realm) },
        { label: "Continent", value: str(eco.continent) },
        { label: "IPCC ecological zone", value: str(eco.ipcc_ecological_zone) },
        { label: "Why this zone", value: str(eco.ipcc_zone_basis) },
        { label: "Ecoregion share", value: n(eco.ecoregion_share_pct) !== null ? `${plain(eco.ecoregion_share_pct)}% of the site` : "" },
        { label: "Rates from", value: str(s.tier1_source) },
        {
          label: "Notes on the rates",
          value: [str(s.tier1_unavailable), ...arr(s.tier1_fallbacks).map((x) => str(x))].filter(Boolean).join("; "),
        },
      ]
    : [
        { label: "Biome", value: str(eco.biome) },
        { label: "Ecoregion", value: str(eco.eco_name) },
        { label: "Realm", value: str(eco.realm) },
        { label: "Site features", value: arr(eco.feature_notes).map((x) => str(x)).filter(Boolean).join("; ") },
      ];
  const roots = obj(s.roots);
  if (n(roots.r) !== null) ecoItems.push({ label: "Root-to-shoot ratio", value: `${plain(roots.r)}${str(roots.source) ? ` (${str(roots.source)})` : ""}` });
  if (areaSource) ecoItems.push({ label: "Area used", value: `${ha(s.area_ha)}, ${areaSource}` });

  return (
    <div className="rs-results">
      <ResultSection
        title={years !== null ? `Carbon removed over ${num(years)} years` : "Carbon removed"}
        sub={
          <>
            Cumulative removals over the projection, in tonnes of CO₂ equivalent. <Tag tone="teal">{modelLabel}</Tag>
          </>
        }
      >
        <Stats
          items={[
            { label: "Low", value: num(low, T), note: "Cautious case" },
            { label: "Expected", value: num(avg, T), note: "Central case", tone: "teal" },
            { label: "High", value: num(high, T), note: "Optimistic case" },
          ]}
        />
        <Stats
          items={[
            ...(speciesStat ? [speciesStat] : []),
            ...(isCR ? [{ label: "Maximum carbon", value: plain(obj(s.chapman_richards).b_max, "tCO₂e/ha"), note: "b_max" }] : []),
            ...(isTier1 && n(s.base_rate_tCO2e_ha) !== null
              ? [
                  n(s.rate_after_young_tCO2e_ha) !== null
                    ? { label: "Tier-1 rates", value: `${plain(s.base_rate_tCO2e_ha)} → ${plain(s.rate_after_young_tCO2e_ha)}`, note: `${RATE}, years 1–${num(n(s.young_years) ?? 20)}, then after` }
                    : { label: "Base rate", value: plain(s.base_rate_tCO2e_ha), note: RATE },
                ]
              : []),
            { label: "Area", value: ha(s.area_ha), note: areaSource ? `From ${areaSource}` : undefined },
            { label: "Projection", value: years !== null ? `${num(years)} years` : "—", note: modelLabel },
          ]}
        />
      </ResultSection>

      {isTier1 && <Tier1Rates s={s} />}
      {isCR && <ChapmanRichards s={s} />}
      {isSO && <SpeciesOptimised s={s} />}
      {isUS && <UserSpecies s={s} />}

      {records.length > 0 && (
        <ResultSection title="Cumulative removals" sub="The expected path, with the range between the low and high cases shaded.">
          <LineChart
            title="Cumulative carbon removals by year, with the low to high range"
            labels={labels}
            series={[
              { name: "Expected", values: records.map((r) => r.avg), tone: "teal" },
              { name: "Low", values: records.map((r) => r.low), tone: "amber", dashed: true },
              { name: "High", values: records.map((r) => r.high), tone: "blue", dashed: true },
            ]}
            band={{ low: records.map((r) => r.low), high: records.map((r) => r.high), tone: "teal" }}
            unit={`${T}, cumulative, by year`}
          />
        </ResultSection>
      )}

      {records.length > 0 && (
        <ResultSection title="Removals each year" sub="CO₂e removed per hectare in each year of the projection.">
          <LineChart
            title="Annual removals per hectare by year, with the low to high range"
            labels={labels}
            series={[
              { name: "Expected", values: records.map((r) => r.rate), tone: "green" },
              { name: "Low", values: records.map((r) => r.rateLow), tone: "amber", dashed: true },
              { name: "High", values: records.map((r) => r.rateHigh), tone: "blue", dashed: true },
            ]}
            band={{ low: records.map((r) => r.rateLow), high: records.map((r) => r.rateHigh), tone: "green" }}
            unit={`${RATE}, by year`}
          />
          {records.some((r) => r.annual !== null) && (
            <ColumnChart
              title="Expected carbon removed across the whole area each year"
              labels={labels}
              series={[{ name: "Expected", values: records.map((r) => r.annual), tone: "teal" }]}
              unit={`${T} removed each year, whole area`}
            />
          )}
        </ResultSection>
      )}

      {records.length > 0 && <YearTable records={records} />}

      <ResultSection title="Site and sources" sub="Where the site sits and where the figures come from.">
        <Facts items={ecoItems} />
        {ecoItems.every((i) => !i.value) && <Note>No site details recorded for this study.</Note>}
      </ResultSection>

      {records.length === 0 && avg === null && <Note>No carbon projection has been recorded for this analysis yet.</Note>}
    </div>
  );
}
