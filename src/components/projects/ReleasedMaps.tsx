"use client";

import { useState } from "react";

/**
 * The maps of one analysis in a released study (FET-83): the images the analysis drew (slope, elevation, land cover,
 * soil, rainfall…), each with its legend, copied when Green Earth released the report. The API serves each one on this
 * site (GET /api/account/orders/{id}/results/maps/{type}/{field}: feasibility-earth-app src/engine/orders/results.py),
 * under the order's checks, so the page's Content-Security-Policy stays img-src 'self'.
 */
export interface ReleasedMapsProps {
  kind: string;
  /** The analysis's map fields (``slope_image_path``, ``slope_legend_filepath``…) → their paths on this site. */
  maps: Record<string, string>;
}

/** What each map shows, by the field's stem. */
export const MAP_TITLES: Record<string, string> = {
  slope: "Slope",
  elevation: "Elevation",
  aspect: "Aspect",
  eligibility: "Eligible area",
  lulc: "Land cover",
  soil_carbon: "Soil organic carbon",
  soil_texture: "Soil texture",
  precipitation: "Rainfall",
  temperature: "Temperature",
  carbon_seq: "Carbon over time",
};

/** Only this site's released-map paths are ever put in an image. */
const MAP_PATH = /^\/api\/account\/orders\/[A-Za-z0-9_-]+\/results\/maps\/[A-Za-z]+\/[a-z_]+$/;
const PART = /^(.+?)_(image_path|chart_path|legend_filepath|legend_path|season_filepath)$/;

export interface MapFigure {
  key: string;
  title: string;
  image: string;
  legend: string;
}

/** The figures to show, in the order of ``MAP_TITLES``: a map with its legend, and a season chart on its own. */
export function mapFigures(maps: Record<string, string>): MapFigure[] {
  const byStem = new Map<string, { image?: string; legend?: string; season?: string }>();
  for (const [field, url] of Object.entries(maps)) {
    const m = PART.exec(field);
    if (!m || typeof url !== "string" || !MAP_PATH.test(url)) continue;
    const entry = byStem.get(m[1]) ?? {};
    if (m[2] === "image_path" || m[2] === "chart_path") entry.image = url;
    else if (m[2] === "season_filepath") entry.season = url;
    else entry.legend = url;
    byStem.set(m[1], entry);
  }
  const order = Object.keys(MAP_TITLES);
  const stems = [...byStem.keys()].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  return stems.flatMap((stem) => {
    const e = byStem.get(stem) ?? {};
    const title = MAP_TITLES[stem] ?? stem.replace(/_/g, " ");
    const out: MapFigure[] = [];
    if (e.image) out.push({ key: stem, title, image: e.image, legend: e.legend ?? "" });
    if (e.season) out.push({ key: `${stem}-season`, title: `${title} through the year`, image: e.season, legend: "" });
    return out;
  });
}

export function ReleasedMaps({ kind, maps }: ReleasedMapsProps) {
  const figures = mapFigures(maps);
  if (!figures.length) return null;
  return (
    <section className="dash-maps" aria-label={`Maps of the ${kind} analysis`}>
      <h3 className="dash-section-title">Maps</h3>
      <div className="dash-maps-grid">
        {figures.map((f) => (
          <Figure key={f.key} figure={f} />
        ))}
      </div>
    </section>
  );
}

function Figure({ figure: f }: { figure: MapFigure }) {
  const [broken, setBroken] = useState(false);
  return (
    <figure className="dash-map">
      {broken ? (
        <p className="dash-map-broken">This map could not be loaded. Reload the page to try again.</p>
      ) : (
        // Plain images, not the Next image optimiser: each request goes to the API with the session's checks.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={f.image} alt={`${f.title} map of the project area`} loading="lazy" onError={() => setBroken(true)} />
      )}
      {f.legend && !broken && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="dash-map-legend" src={f.legend} alt={`${f.title} legend`} loading="lazy" />
      )}
      <figcaption>{f.title}</figcaption>
    </figure>
  );
}
