/**
 * The soil analysis results (the old page's Soil modal, project_detail_soil_result.js buildHTML): soil organic carbon,
 * its spread and classes, soil texture, the data sources and the assumptions. Every field may be missing.
 */
import {
  DataTable,
  Donut,
  BarList,
  Note,
  ResultSection,
  Stats,
  arr,
  fixed,
  ha,
  n,
  num,
  obj,
  pct,
  str,
  type Json,
  type ResultProps,
  type Tone,
} from "./Primitives";

/** The SOC classes, lightest to richest (the old page's green ramp, as tones). */
const SOC_TONE: Record<string, Tone> = {
  "Very Low": "grey",
  Low: "amber",
  Moderate: "green",
  High: "teal",
  "Very High": "ink",
};
const socTone = (label: string): Tone => SOC_TONE[label] ?? "grey";

/** Texture classes have no fixed order: one tone per class, in the order the analysis lists them. */
const TEXTURE_TONES: readonly Tone[] = ["amber", "green", "teal", "blue", "violet", "orange", "grey", "ink"];

interface SocClass {
  key: string;
  label: string;
  min: number | null;
  max: number | null;
  area: number | null;
  pct: number | null;
}

interface TextureClass {
  key: string;
  label: string;
  area: number | null;
  pct: number | null;
  tone: Tone;
}

function socClasses(sc: Json): SocClass[] {
  return arr(sc.class_distribution)
    .map(obj)
    .map((c, i) => ({ key: `${i}`, label: str(c.label, "Unnamed class"), min: n(c.min_ppm), max: n(c.max_ppm), area: n(c.area_ha), pct: n(c.pct) }));
}

function textureClasses(st: Json): TextureClass[] {
  return arr(st.classes)
    .map(obj)
    .map((c, i) => ({ key: `${i}`, label: str(c.label, "Unnamed class"), area: n(c.area_ha), pct: n(c.pct), tone: TEXTURE_TONES[i % TEXTURE_TONES.length] }));
}

/** "10–20 g/kg"; an open top class reads "20 g/kg and above". */
function range(min: number | null, max: number | null): string {
  if (min === null && max === null) return "—";
  if (max === null) return `${num(min)} g/kg and above`;
  return `${min === null ? "—" : num(min)}–${num(max)} g/kg`;
}

/** A class's share of the area as a small bar (the old table's "Pattern" column). */
function ShareBar({ value, tone }: { value: number | null; tone: Tone }) {
  const w = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <svg className="soil-sharebar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="100" height="8" rx="2" className="rs-track" />
      <rect x="0" y="0" width={w} height="8" rx="2" className={`rs-fill is-${tone}`} />
    </svg>
  );
}

/** The SOC percentiles from the site's lowest to its highest value, on the class colour ramp. */
function SocScale({ min, max }: { min: unknown; max: unknown }) {
  return (
    <div className="soil-scale">
      <div className="soil-scale-bar" aria-hidden="true" />
      <div className="soil-scale-ends">
        <span>Lowest {fixed(min, 1, " g/kg")}</span>
        <span>Highest {fixed(max, 1, " g/kg")}</span>
      </div>
    </div>
  );
}

export function SoilResults({ doc }: ResultProps) {
  const sc = obj(doc.soil_carbon_stats);
  const st = obj(doc.soil_texture_stats);
  const soc = socClasses(sc);
  const tex = textureClasses(st);
  const socDominant = obj(sc.dominant_class);
  const texDominant = obj(st.dominant_class);
  const depth = n(sc.assumed_depth_m);
  const carbonSource = str(sc.data_source);
  const textureSource = str(st.data_source);

  return (
    <div className="rs-results">
      <ResultSection title="Soil organic carbon" sub="Carbon held in the topsoil, from global soil maps.">
        <Stats
          items={[
            { label: "Average soil carbon", value: fixed(sc.mean_soc_g_kg, 1, " g/kg"), note: `Median ${fixed(sc.median_soc_g_kg, 1, " g/kg")}` },
            { label: "Carbon stock", value: fixed(sc.carbon_stock_mean_mg_ha, 1, " t C/ha"), note: "Average per hectare", tone: "teal" },
            { label: "As CO₂ equivalent", value: fixed(sc.co2e_mean_mg_ha, 1, " t CO₂e/ha"), note: "Average per hectare" },
            { label: "Range", value: `${fixed(sc.min_soc_g_kg, 1)}–${fixed(sc.max_soc_g_kg, 1, " g/kg")}`, note: "Lowest to highest" },
            { label: "Variation", value: `± ${fixed(sc.std_dev_g_kg, 1, " g/kg")}`, note: "Standard deviation" },
            { label: "Most common class", value: str(socDominant.label, "—"), note: `${fixed(socDominant.pct, 1, "%")} of the area` },
          ]}
        />
      </ResultSection>

      <ResultSection title="How soil carbon varies across the site" sub="The share of the site below each value: a tenth of it is below the 10th percentile, half below the median.">
        <Stats
          items={[
            { label: "10th percentile", value: fixed(sc.p10_g_kg, 1, " g/kg") },
            { label: "25th percentile", value: fixed(sc.p25_g_kg, 1, " g/kg") },
            { label: "Median", value: fixed(sc.median_soc_g_kg, 1, " g/kg") },
            { label: "75th percentile", value: fixed(sc.p75_g_kg, 1, " g/kg") },
            { label: "90th percentile", value: fixed(sc.p90_g_kg, 1, " g/kg") },
          ]}
        />
        <SocScale min={sc.min_soc_g_kg} max={sc.max_soc_g_kg} />
      </ResultSection>

      <ResultSection title="Soil carbon classes">
        {soc.length ? (
          <DataTable<SocClass>
            caption="Soil carbon classes"
            rowKey={(r) => r.key}
            rows={soc}
            columns={[
              {
                label: "Class",
                cell: (r) => (
                  <span className="soil-class">
                    <span className={`rs-swatch is-${socTone(r.label)}`} aria-hidden="true" />
                    {r.label}
                  </span>
                ),
              },
              { label: "Soil carbon", cell: (r) => range(r.min, r.max) },
              { label: "Area", cell: (r) => ha(r.area), numeric: true },
              { label: "Share", cell: (r) => pct(r.pct, 2), numeric: true },
              { label: "Share of the site", cell: (r) => <ShareBar value={r.pct} tone={socTone(r.label)} /> },
            ]}
          />
        ) : (
          <Note>No soil carbon classes were recorded.</Note>
        )}
      </ResultSection>

      <ResultSection title="Share of each soil carbon class">
        {soc.length ? (
          <Donut
            title="Share of the site in each soil carbon class"
            parts={soc.map((c) => ({ label: c.label, value: c.pct ?? 0, display: pct(c.pct, 1), tone: socTone(c.label) }))}
          />
        ) : (
          <Note>No soil carbon classes were recorded.</Note>
        )}
      </ResultSection>

      <ResultSection title="Soil texture" sub="The mix of sand, silt and clay in the topsoil.">
        <Stats
          items={[
            { label: "Main texture", value: str(texDominant.label, "—"), note: `${fixed(texDominant.pct, 1, "%")} of the area`, tone: "teal" },
            { label: "Total area", value: ha(st.total_area_ha) },
            { label: "Texture classes", value: String(tex.length) },
          ]}
        />
        {tex.length ? (
          <BarList max={100} rows={tex.map((c) => ({ label: c.label, value: c.pct ?? 0, display: `${pct(c.pct, 2)} · ${ha(c.area)}`, tone: c.tone }))} />
        ) : (
          <Note>No soil texture classes were recorded.</Note>
        )}
      </ResultSection>

      <ResultSection title="Share of each soil texture">
        {tex.length ? (
          <Donut
            title="Share of the site in each soil texture class"
            parts={tex.map((c) => ({ label: c.label, value: c.pct ?? 0, display: pct(c.pct, 1), tone: c.tone }))}
          />
        ) : (
          <Note>No soil texture classes were recorded.</Note>
        )}
      </ResultSection>

      <ResultSection title="Where the data come from">
        {carbonSource || textureSource ? (
          <dl className="soil-sources">
            {carbonSource && (
              <div>
                <dt>Soil carbon</dt>
                <dd>{carbonSource}</dd>
              </div>
            )}
            {textureSource && (
              <div>
                <dt>Soil texture</dt>
                <dd>{textureSource}</dd>
              </div>
            )}
          </dl>
        ) : (
          <Note>No data sources were recorded.</Note>
        )}
      </ResultSection>

      <ResultSection title="Assumptions behind the carbon stock">
        <Stats
          items={[
            { label: "Soil bulk density", value: fixed(sc.assumed_bulk_density_g_cm3, 2, " g/cm³") },
            { label: "Soil depth counted", value: depth === null ? "—" : num(Math.round(depth * 1000) / 10, "cm") },
          ]}
        />
      </ResultSection>
    </div>
  );
}
