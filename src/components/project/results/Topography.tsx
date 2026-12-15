"use client";

import type { AnalysisDoc } from "../data";
import { obj, list } from "../format";
import { Bar, Grid, Section, Stat, Table, ha0 } from "./common";

/** Topography results (static/js/project_detail_topography_result.js buildHTML). */
export function TopographyResults({ d }: { d: AnalysisDoc }) {
  const e = obj(d.elevation_stats);
  const sl = obj(d.slope_stats);
  const ss = obj(sl.stats);
  const sc = list<Record<string, any>>(sl.class_distribution); // eslint-disable-line @typescript-eslint/no-explicit-any
  const a = obj(d.aspect_stats);
  const ac = list<Record<string, any>>(a.classes); // eslint-disable-line @typescript-eslint/no-explicit-any
  const ec = list<Record<string, any>>(e.classes); // eslint-disable-line @typescript-eslint/no-explicit-any
  const f1 = (x: unknown) => (x != null ? Number(x).toFixed(1) : "—");
  return (
    <>
      <Section title="Elevation">
        <Grid>
          <Stat label="Min" value={`${e.min_elevation_m ?? "—"} m`} />
          <Stat label="Mean" value={`${e.mean_elevation_m != null ? e.mean_elevation_m.toFixed(0) : "—"} m`} />
          <Stat label="Max" value={`${e.max_elevation_m ?? "—"} m`} />
          <Stat label="Std Dev" value={`${e.std_dev_m != null ? `± ${e.std_dev_m}` : "—"} m`} />
        </Grid>
      </Section>
      {ec.length > 0 && (
        <Section title="Elevation Distribution">
          <Table head={["Class", "Area", "%", "Pattern"]}>
            {ec.map((c, i) => (
              <tr key={i}>
                <td>{c.label}</td>
                <td><strong>{ha0(c.area_ha)}</strong></td>
                <td><strong>{c.pct}%</strong></td>
                <td style={{ width: 160 }}><Bar pct={c.pct} color="var(--forest-sage)" /></td>
              </tr>
            ))}
          </Table>
        </Section>
      )}
      <Section title="Slope">
        <Grid>
          <Stat label="Min Slope" value={`${f1(ss.slope_min)}°`} />
          <Stat label="Mean Slope" value={`${f1(ss.slope_mean)}°`} />
          <Stat label="Max Slope" value={`${f1(ss.slope_max)}°`} />
          <Stat label="Suitability" value={sl.verdict || "—"} valueStyle={{ color: "var(--forest-sage)" }} />
        </Grid>
      </Section>
      {sc.length > 0 && (
        <Section title="Slope Distribution">
          <Table head={["Class", "Range", "Area", "%", "Pattern"]}>
            {sc.map((c, i) => (
              <tr key={i}>
                <td>{c.label}</td>
                <td style={{ color: "var(--text-muted)", fontSize: "0.78rem" }}>{c.range}°</td>
                <td><strong>{ha0(c.area_ha)}</strong></td>
                <td><strong>{c.percent}%</strong></td>
                <td style={{ width: 140 }}><Bar pct={c.percent} color="var(--earth-clay)" /></td>
              </tr>
            ))}
          </Table>
        </Section>
      )}
      <Section title="Aspect Overview">
        <Grid>
          <Stat label="Dominant Direction" value={a.dominant_direction || "—"} sub={a.dominant_pct != null ? `${a.dominant_pct}% of area` : ""} />
          <Stat label="North-Facing" value={a.north_facing_pct != null ? `${a.north_facing_pct}%` : "—"} />
          <Stat label="South-Facing" value={a.south_facing_pct != null ? `${a.south_facing_pct}%` : "—"} />
          <Stat label="West-Facing" value={a.west_facing_pct != null ? `${a.west_facing_pct}%` : "—"} />
        </Grid>
      </Section>
      <Section title="Aspect Distribution">
        <Table head={["Direction", "Area", "Coverage", "Pattern"]}>
          {ac.length ? (
            ac.map((c, i) => (
              <tr key={i}>
                <td>
                  <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: c.color, display: "inline-block", flexShrink: 0 }} />
                    {c.label}
                  </span>
                </td>
                <td><strong>{ha0(c.area_ha)}</strong></td>
                <td><strong>{c.pct}%</strong></td>
                <td style={{ width: 140 }}><Bar pct={c.pct} color={c.color} /></td>
              </tr>
            ))
          ) : (
            <tr><td colSpan={4} style={{ color: "var(--text-muted)" }}>No aspect data available</td></tr>
          )}
        </Table>
      </Section>
    </>
  );
}
