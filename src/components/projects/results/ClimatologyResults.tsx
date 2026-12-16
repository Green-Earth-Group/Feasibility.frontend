/**
 * The climatology results: rainfall and temperature by season, averaged over every year on record and year by year.
 * Ported from the old page's pop-up (project_detail_climatology_result.js); same sections, in the same order.
 */
import {
  BarList,
  LineChart,
  Note,
  ResultSection,
  Stats,
  arr,
  fixed,
  n,
  obj,
  type Json,
  type ResultProps,
  type Series,
  type Tone,
} from "./Primitives";

const SEASONS = ["DJF", "MAM", "JJA", "SON"] as const;
type Season = (typeof SEASONS)[number];

const SEASON_LABEL: Record<Season, string> = { DJF: "Dec–Feb", MAM: "Mar–May", JJA: "Jun–Aug", SON: "Sep–Nov" };
const SEASON_TONE: Record<Season, Tone> = { DJF: "blue", MAM: "green", JJA: "amber", SON: "orange" };

type Field = "precipitation" | "temperature";

interface Reading {
  year: string;
  season: Season;
  value: number;
}

const isSeason = (v: unknown): v is Season => typeof v === "string" && (SEASONS as readonly string[]).includes(v);

/** The `stats` rows of one block (top level, or under `result` in older documents), keeping only usable ones. */
function readings(doc: Json, block: string, field: Field): Reading[] {
  const top = obj(doc[block]);
  const source = Object.keys(top).length ? top : obj(obj(doc.result)[block]);
  const out: Reading[] = [];
  for (const raw of arr(source.stats)) {
    const r = obj(raw);
    const value = n(r[field]);
    const year = typeof r.year === "number" || typeof r.year === "string" ? String(r.year).trim() : "";
    if (value === null || !year || !isSeason(r.season)) continue;
    out.push({ year, season: r.season, value });
  }
  return out;
}

/** Mean per season over all years (rounded to 2 dp as the old page did), or null when a season has no readings. */
function seasonMeans(rows: Reading[]): Record<Season, number | null> {
  const out = {} as Record<Season, number | null>;
  for (const s of SEASONS) {
    const vals = rows.filter((r) => r.season === s).map((r) => r.value);
    out[s] = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null;
  }
  return out;
}

function sortedYears(rows: Reading[]): string[] {
  return [...new Set(rows.map((r) => r.year))].sort((a, b) => (Number(a) || 0) - (Number(b) || 0) || a.localeCompare(b));
}

/** One line per season across the years; gaps where a year has no reading. */
function seasonSeries(rows: Reading[], years: string[]): Series[] {
  return SEASONS.map((s) => ({
    name: SEASON_LABEL[s],
    tone: SEASON_TONE[s],
    values: years.map((y) => rows.find((r) => r.year === y && r.season === s)?.value ?? null),
  }));
}

const rain = (v: number | null) => fixed(v, 0, " mm");
const temp = (v: number | null) => fixed(v, 1, "°C");

function SeasonBars({ means, format }: { means: Record<Season, number | null>; format: (v: number | null) => string }) {
  const values = SEASONS.map((s) => means[s]).filter((v): v is number => v !== null);
  const top = Math.max(0, ...values);
  return (
    <BarList
      max={top}
      rows={SEASONS.map((s) => ({ label: SEASON_LABEL[s], value: means[s] ?? 0, display: format(means[s]), tone: SEASON_TONE[s] }))}
    />
  );
}

export function ClimatologyResults({ doc }: ResultProps) {
  const rainRows = readings(doc, "precipitation_stats", "precipitation");
  const tempRows = readings(doc, "temperature_stats", "temperature");
  const rainMeans = seasonMeans(rainRows);
  const tempMeans = seasonMeans(tempRows);
  const rainYears = sortedYears(rainRows);
  const tempYears = sortedYears(tempRows);

  const allYears = sortedYears([...rainRows, ...tempRows]);
  const span = allYears.length ? (allYears.length > 1 ? `${allYears[0]}–${allYears[allYears.length - 1]}` : allYears[0]) : "";
  const since = span ? ` (${span})` : "";

  return (
    <div className="rs-results">
      <ResultSection title={`Average for each season${since}`} sub="Rainfall that falls in each three-month season, and the average temperature, over all the years on record.">
        <Stats
          items={SEASONS.map((s) => ({
            label: SEASON_LABEL[s],
            value: rain(rainMeans[s]),
            note: tempMeans[s] !== null ? `${temp(tempMeans[s])} average temperature` : undefined,
          }))}
        />
      </ResultSection>

      <ResultSection title="Average rainfall by season">
        <SeasonBars means={rainMeans} format={rain} />
      </ResultSection>

      <ResultSection title={`Rainfall by season, year by year${since}`}>
        {rainYears.length ? (
          <LineChart title="Rainfall in each season, year by year" labels={rainYears} series={seasonSeries(rainRows, rainYears)} unit="mm per season" />
        ) : (
          <Note>No yearly rainfall figures in this analysis.</Note>
        )}
      </ResultSection>

      <ResultSection title="Average temperature by season">
        <SeasonBars means={tempMeans} format={temp} />
      </ResultSection>

      <ResultSection title={`Temperature by season, year by year${since}`}>
        {tempYears.length ? (
          <LineChart title="Average temperature in each season, year by year" labels={tempYears} series={seasonSeries(tempRows, tempYears)} unit="°C" />
        ) : (
          <Note>No yearly temperature figures in this analysis.</Note>
        )}
      </ResultSection>
    </div>
  );
}
