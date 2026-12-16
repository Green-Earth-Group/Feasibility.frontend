"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";

/**
 * GET /methodology: what the platform screens a project against and how each analysis relates to VM0047. Reference
 * text only, the same as the backend's templates/methodology.html; nothing is loaded but the signed-in account.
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

interface Criterion {
  label: string;
  value: string;
  note: string;
  icon: ReactNode;
}

export const CRITERIA: Criterion[] = [
  {
    label: "Minimum eligible area",
    value: "> 5,000 ha",
    note: "Eligible area must exceed 5,000 hectares to pass screening.",
    icon: (
      <>
        <rect x="3" y="3" width="14" height="14" rx="2" />
        <path d="M3 12l4-4 3 3 3-4 4 5" />
      </>
    ),
  },
  {
    label: "Maximum average slope",
    value: "< 30°",
    note: "Average terrain slope of 30° or steeper disqualifies the parcel.",
    icon: <path d="M2 16l6-9 4 4 3-5 3 10H2z" />,
  },
  {
    label: "Forest-cover threshold",
    value: "≥ 30%",
    note: "Canopy cover (Hansen tree-cover 2000) defining existing forest for exclusion.",
    icon: <path d="M10 3c3 3 4 6 4 8a4 4 0 01-8 0c0-2 1-5 4-8z" />,
  },
  {
    label: "Analysis resolution",
    value: "30 m",
    note: "Land-cover, slope and forest metrics computed at 30-metre pixel scale.",
    icon: (
      <>
        <path d="M3 10h14M10 3v14" />
        <rect x="3" y="3" width="14" height="14" rx="2" />
      </>
    ),
  },
  {
    label: "Wetlands",
    value: "Excluded",
    note: "Wetland areas are removed from eligible land by default (configurable per run).",
    icon: <path d="M4 14c2-3 4-3 6 0s4 3 6 0M4 10c2-3 4-3 6 0s4 3 6 0" />,
  },
  {
    label: "Recent forest loss",
    value: "Excluded",
    note: "Recently deforested land can be excluded to respect the no-recent-clearance rule.",
    icon: (
      <>
        <circle cx="10" cy="10" r="7" />
        <path d="M10 6v4l3 2" />
      </>
    ),
  },
];

export const ANALYSES: { name: string; role: string }[] = [
  {
    name: "Eligibility",
    role: "Screens land eligibility against the platform's own criteria — the eligible-area minimum (> 5,000 ha), the default wetland exclusion, and recent-loss exclusion — the platform's pre-feasibility gate.",
  },
  {
    name: "Topography",
    role: "Derives elevation, slope and aspect; the platform's average-slope screen (< 30°) is a hard pre-feasibility filter.",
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
      actions={
        <Link className="dash-btn" href="/dashboard">
          Back to overview
        </Link>
      }
    >
      <div className="dash-head">
        <h1 className="dash-title">VM0047 methodology</h1>
        <p className="dash-sub">Feasibility.Earth · Reference</p>
      </div>

      <section className="dash-card dash-mth-hero" aria-labelledby="mth-arr">
        <p className="dash-mth-eyebrow">Verra VCS · Methodology VM0047</p>
        <h2 id="mth-arr" className="dash-mth-hero-title">
          Afforestation, Reforestation &amp; Revegetation (ARR)
        </h2>
        <p>
          VM0047 is Verra&apos;s methodology for quantifying greenhouse-gas removals from establishing and restoring tree and vegetation cover
          on eligible land. This platform screens each project against its own pre-feasibility criteria — land eligibility, terrain, and
          baseline land cover — informed by VM0047, and projects the carbon it could sequester over the projection period (40 years by
          default), as screening estimates from desk data.
        </p>
      </section>

      <section className="dash-mth-section" aria-labelledby="mth-criteria">
        <h2 id="mth-criteria" className="dash-mth-title">
          Eligibility criteria
        </h2>
        <p className="dash-muted">The screening thresholds this platform applies to determine pre-feasibility.</p>
        <ul className="dash-mth-grid">
          {CRITERIA.map((c) => (
            <li key={c.label} className="dash-card dash-mth-tile">
              <svg className="dash-mth-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false">
                {c.icon}
              </svg>
              <span className="dash-mth-label">{c.label}</span>
              <strong className="dash-mth-value">{c.value}</strong>
              <span className="dash-mth-note">{c.note}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="dash-mth-section" aria-labelledby="mth-analyses">
        <h2 id="mth-analyses" className="dash-mth-title">
          How each analysis relates to VM0047
        </h2>
        <p className="dash-muted">What each analysis in the pipeline informs. The area, wetland and slope thresholds are the platform&apos;s own screening choices.</p>
        <div className="dash-card">
          <div className="dash-table-wrap">
            <table className="dash-table dash-mth-table">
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
        </div>
      </section>

      <div className="dash-card dash-mth-note-card" role="note">
        <strong>Note:</strong> The thresholds shown reflect the screening criteria currently applied by this platform for pre-feasibility.
        Formal project validation must follow the full Verra VM0047 methodology and VCS Standard requirements, which may include additional or
        updated criteria.
      </div>
    </DashboardShell>
  );
}
