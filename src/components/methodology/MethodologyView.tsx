"use client";

import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";

/**
 * GET /methodology: what the platform screens a project against and how each analysis relates to VM0047. Reference
 * text only, the same facts as the backend's templates/methodology.html; nothing is loaded but the signed-in account.
 *
 * The thresholds are the platform's own screening choices (src/engine/analysis/eligibility.py and topography.py):
 * change them there first, then here.
 */
export interface MethodologyViewProps {
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
}

export const CRITERIA: { label: string; value: string; note?: string }[] = [
  { label: "Minimum eligible area", value: "> 5,000 ha" },
  { label: "Maximum average slope", value: "< 30°" },
  { label: "Forest-cover threshold", value: "≥ 30%", note: "Canopy cover in 2000 (Hansen) that counts as existing forest" },
  { label: "Analysis resolution", value: "30 m", note: "Pixel size for land cover, slope and forest" },
  { label: "Wetlands", value: "Excluded", note: "By default; can be changed per run" },
  { label: "Recent forest loss", value: "Excluded", note: "By default; can be changed per run" },
];

export const ANALYSES: { name: string; role: string }[] = [
  {
    name: "Eligibility",
    role: "Screens the land against the platform's own criteria: the minimum eligible area, the default wetland exclusion and the recent-loss exclusion.",
  },
  {
    name: "Topography",
    role: "Derives elevation, slope and aspect. A site over the platform's average-slope limit does not pass.",
  },
  { name: "Land Cover (LULC)", role: "Establishes the baseline land-cover classes and confirms land is non-forest / suitable for ARR." },
  { name: "Deforestation", role: "Detects historical forest loss (Hansen) to enforce the no-recent-clearance requirement." },
  { name: "Soil", role: "Provides soil organic carbon context that informs the baseline carbon stock." },
  {
    name: "Climatology",
    role: "Supplies temperature and precipitation context for the site. The species screen reads its own climate data (TerraClimate and CHIRPS, 2000–2020).",
  },
  {
    name: "Species",
    role: "Shortlists tree species recorded in GBIF in the project's country and ranks them by projected standing carbon, from wood density and a reference (mature) tree size. Only values from published sources rank a species; one without them is listed as requiring verification, with no carbon figure. Before ranking, each species is screened at desk level against the site's rainfall, dry season, temperature and habitat, from cited sources and fixed rules: suitable, potentially suitable (requires verification) or unsuitable (screened out, no rank). The screen is not a field survey; soil, drainage and native status are not assessed.",
  },
  {
    name: "Carbon Sequestration",
    role: "Projects CO₂e removals over the projection period (IPCC Tier-1 or Chapman-Richards growth models). These are screening estimates from desk data, not a forecast of the credits a registry would issue.",
  },
];

export function MethodologyView({ support, privacyUrl, fetcher }: MethodologyViewProps) {
  const account = useAccount(fetcher);
  return (
    <DashboardShell
      current="/methodology"
      page="VM0047 methodology"
      account={account}
      support={support}
      privacyUrl={privacyUrl}
    >
      <div className="dash-head">
        <h1 className="dash-title">VM0047 methodology</h1>
      </div>

      <div className="dash-mth">
        <div className="dash-stack">
          <section className="dash-card" aria-labelledby="mth-arr">
            <h2 id="mth-arr" className="dash-card-title">
              Afforestation, Reforestation &amp; Revegetation (ARR)
            </h2>
            <p className="dash-mth-text">
              VM0047 is Verra&apos;s methodology for quantifying greenhouse-gas removals from establishing and restoring tree and vegetation
              cover on eligible land. This platform screens each project against its own pre-feasibility criteria, informed by VM0047: land
              eligibility, terrain and baseline land cover. It then projects the carbon the project could sequester over the projection period
              (40 years by default), as screening estimates from desk data.
            </p>
          </section>

          <section className="dash-card" aria-labelledby="mth-criteria">
            <h2 id="mth-criteria" className="dash-card-title">
              Eligibility criteria
            </h2>
            <ul className="dash-mth-criteria">
              {CRITERIA.map((c) => (
                <li key={c.label}>
                  <span>
                    {c.label}
                    {c.note && <span className="dash-mth-note">{c.note}</span>}
                  </span>
                  <strong>{c.value}</strong>
                </li>
              ))}
            </ul>
            <p className="dash-mth-note" role="note">
              These are the platform&apos;s current screening criteria for pre-feasibility. Formal project validation must follow the full Verra
              VM0047 methodology and VCS Standard requirements, which may include additional or updated criteria.
            </p>
          </section>
        </div>

        <section className="dash-card" aria-labelledby="mth-analyses">
          <h2 id="mth-analyses" className="dash-card-title">
            How each analysis relates to VM0047
          </h2>
          <div className="dash-table-wrap">
            <table className="dash-table dash-mth-table is-plain">
              <thead>
                <tr>
                  <th scope="col">Analysis</th>
                  <th scope="col">What it informs</th>
                </tr>
              </thead>
              <tbody>
                {ANALYSES.map((a) => (
                  <tr key={a.name}>
                    <th scope="row">{a.name}</th>
                    <td>{a.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
