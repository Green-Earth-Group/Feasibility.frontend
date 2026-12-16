/**
 * The topography analysis's results, in the order of the old page's pop-up: height above sea level and how it is
 * spread, how steep the land is and how that is spread, and which way the slopes face. Every field may be missing:
 * nothing here throws on an odd document.
 */
import { DataTable, Note, ResultSection, Stats, arr, fixed, ha, n, num, obj, pct, str, type Column, type Json, type ResultProps, type Tone } from "./Primitives";

/** A share of the whole as a short bar, for a table cell. */
function ShareBar({ value, tone }: { value: unknown; tone: Tone }) {
  const v = n(value) ?? 0;
  return (
    <svg className="rs-barlist-bar rs-share-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="100" height="8" rx="2" className="rs-track" />
      <rect x="0" y="0" width={Math.max(0, Math.min(100, v))} height="8" rx="2" className={`rs-fill is-${tone}`} />
    </svg>
  );
}

const rows = (v: unknown): Json[] => arr(v).map(obj);

/** "0-5" → "0–5°". */
function range(v: unknown): string {
  const r = str(v);
  return r ? `${r.replace(/-/g, "–")}°` : "—";
}

export function TopographyResults({ doc }: ResultProps) {
  const e = obj(doc.elevation_stats);
  const sl = obj(doc.slope_stats);
  const ss = obj(sl.stats);
  const a = obj(doc.aspect_stats);
  const elevation = rows(e.classes);
  const slopes = rows(sl.class_distribution);
  const aspects = rows(a.classes);
  const sd = n(e.std_dev_m);

  const elevationColumns: Column<Json>[] = [
    { label: "Height band", cell: (r) => str(r.label, "—") },
    { label: "Area", cell: (r) => ha(r.area_ha), numeric: true },
    { label: "Share", cell: (r) => pct(r.pct), numeric: true },
    { label: "Share of site", cell: (r) => <ShareBar value={r.pct} tone="teal" /> },
  ];
  const slopeColumns: Column<Json>[] = [
    { label: "Steepness", cell: (r) => str(r.label, "—") },
    { label: "Range", cell: (r) => range(r.range) },
    { label: "Area", cell: (r) => ha(r.area_ha), numeric: true },
    { label: "Share", cell: (r) => pct(r.percent), numeric: true },
    { label: "Share of site", cell: (r) => <ShareBar value={r.percent} tone="amber" /> },
  ];
  const aspectColumns: Column<Json>[] = [
    { label: "Facing", cell: (r) => str(r.label, "—") },
    { label: "Area", cell: (r) => ha(r.area_ha), numeric: true },
    { label: "Share", cell: (r) => pct(r.pct), numeric: true },
    { label: "Share of site", cell: (r) => <ShareBar value={r.pct} tone="blue" /> },
  ];

  return (
    <div className="rs-results">
      <ResultSection title="Height above sea level">
        <Stats
          items={[
            { label: "Lowest", value: num(e.min_elevation_m, "m") },
            { label: "Average", value: num(e.mean_elevation_m, "m") },
            { label: "Highest", value: num(e.max_elevation_m, "m") },
            { label: "Typical variation", value: sd === null ? "—" : `± ${num(sd, "m")}`, note: "Standard deviation" },
          ]}
        />
      </ResultSection>

      {elevation.length > 0 && (
        <ResultSection title="How the land is spread by height">
          <DataTable caption="Area in each height band" columns={elevationColumns} rows={elevation} rowKey={(r, i) => str(r.label) + i} />
        </ResultSection>
      )}

      <ResultSection title="How steep the land is">
        <Stats
          items={[
            { label: "Gentlest", value: fixed(ss.slope_min, 1, "°") },
            { label: "Average", value: fixed(ss.slope_mean, 1, "°") },
            { label: "Steepest", value: fixed(ss.slope_max, 1, "°") },
            { label: "Suitability for planting", value: str(sl.verdict, "—"), tone: "teal" },
          ]}
        />
      </ResultSection>

      {slopes.length > 0 && (
        <ResultSection title="How the land is spread by steepness">
          <DataTable caption="Area in each steepness class" columns={slopeColumns} rows={slopes} rowKey={(r, i) => str(r.label) + i} />
        </ResultSection>
      )}

      <ResultSection title="Which way the slopes face">
        <Stats
          items={[
            { label: "Most common direction", value: str(a.dominant_direction, "—"), note: n(a.dominant_pct) !== null ? `${pct(a.dominant_pct)} of the area` : undefined },
            { label: "Facing north", value: pct(a.north_facing_pct) },
            { label: "Facing south", value: pct(a.south_facing_pct) },
            { label: "Facing west", value: pct(a.west_facing_pct) },
          ]}
        />
      </ResultSection>

      <ResultSection title="How the land is spread by direction">
        {aspects.length > 0 ? (
          <DataTable caption="Area facing each direction" columns={aspectColumns} rows={aspects} rowKey={(r, i) => str(r.label) + i} />
        ) : (
          <Note>No direction data in this result.</Note>
        )}
      </ResultSection>
    </div>
  );
}
