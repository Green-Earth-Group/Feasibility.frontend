import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parse } from "node-html-parser";
import { ProjectPage } from "@/components/pages/ProjectPage";
import type { Identity } from "@/components/workspace/identity";
import { BASE_CARDS, COMPARABLES, activeCards, board, isActive, progress, shownCard, studyCard } from "./cards";
import { readExtras, readProjectData, type ProjectData } from "./data";
import { fmtNum, roundLikeReport } from "./format";
import { refreshStatus } from "./status";

const admin: Identity = { name: "Test Admin", email: "admin@example.com", initials: "TA", role: "Admin", roleKey: "admin", canCreate: true, projectCount: "1" };

// A made-up project in the shape present_project sends.
const PROJECT: ProjectData = {
  _id: "p1",
  project_name: "Test site",
  project_type: "Reforestation",
  country: "Kenya",
  project_size: "Less than 1,000 hectares",
  total_hectares: 275.4,
  created_at: "2026-12-04T10:00:00",
  full_name: "Test Person",
  job_title: "Tester",
  company_name: "Example Ltd",
  email: "test@example.com",
  is_project_eligible: false,
  eligibility_reasons: ["Eligible area (165 ha) is below the 5,000 ha screening line", "Average slope (3.57) is within the limit"],
  viewer_audience: "admin",
  analysis: [
    { _id: "a1", type: "Eligibility", status: "Completed", updated_at: "2026-12-04T11:00:00", result: { eligibility_stats: { eligible_area_ha: 165, eligible_pct: 59.9 }, forest_cover_stats: { percent: { forest: 2 } }, wetland_stats: { wetlands_ha: 0 } } },
    { _id: "a2", type: "Climatology", status: "Running" },
    { _id: "a3", type: "Soil", status: "Failed", error: "Earth Engine timed out" },
    { _id: "a4", type: "CarbonSequestration", status: "Completed", carbon_seq_stats: { growth_model: "chapman_richards", projection_years: 30, cumulative: { avg_MtCO2e: 0.04 }, chapman_richards: { b_max: 120 } } },
    { _id: "s1", type: "CarbonSequestrationStudy", status: "Completed", growth_model: "ipcc_tier1", study_label: "Tier-1 check", carbon_seq_stats: { cumulative: { avg_MtCO2e: 0.05 } } },
  ],
};

describe("the project page's data", () => {
  it("reads PROJECT_DATA and the admin notices from the backend's page", () => {
    const root = parse(`<div id="methodsNotice">Re-run before release.</div><div id="methodNotice" class="method-notice is-warn"><strong>Method: ARR</strong><span class="method-notice-line">one</span></div>
      <a id="heroReviewLink" href="/admin/reviews/r1"></a><script>
  window.PROJECT_DATA = {"_id": "p1", "project_name": "Test site"};
</script>`);
    expect(readProjectData(root)).toEqual({ _id: "p1", project_name: "Test site" });
    expect(readExtras(root)).toEqual({ methodsNotice: "Re-run before release.", methodNotice: { text: "Method: ARR", lines: ["one"], warn: true }, reviewUrl: "/admin/reviews/r1", orderAdmin: false });
    expect(readProjectData(parse("<p></p>"))).toBeNull();
  });
  it("rounds as the report does (ties to even)", () => {
    expect(roundLikeReport(72.5, 0)).toBe(72);
    expect(roundLikeReport(0.25, 1)).toBe(0.2);
    expect(fmtNum(1234.5)).toBe("1,234");
  });
});

describe("the cards and progress", () => {
  const b = board(PROJECT);
  it("keys analyses by type, lists studies, and shows Similar Projects only when visible", () => {
    expect(Object.keys(b.analyses)).toContain("Eligibility");
    expect(b.studies).toHaveLength(1);
    expect(b.cards).toHaveLength(BASE_CARDS.length);
    expect(board({ ...PROJECT, comparables_visible: true }).cards).toContain(COMPARABLES);
    expect(activeCards(board({ ...PROJECT, comparables_visible: true })).map((c) => c.key)).not.toContain("Comparables");
  });
  it("summarises a completed card, and names the carbon model", () => {
    expect(BASE_CARDS[0].summary(b.analyses.Eligibility)).toEqual([
      { label: "Eligible Area", value: "165 ha" },
      { label: "Eligible %", value: "59.9%" },
      { label: "Forest Cover", value: "2.0%" },
      { label: "Wetlands", value: "0 ha" },
    ]);
    const carbon = BASE_CARDS.find((c) => c.key === "CarbonSequestration")!;
    expect(shownCard(carbon, b.analyses.CarbonSequestration).subtitle).toBe("Chapman-Richards · 30-yr");
    expect(carbon.summary(b.analyses.CarbonSequestration)[3]).toEqual({ label: "b_max", value: "120 tCO₂e/ha" });
    expect(studyCard(b.studies[0])).toMatchObject({ key: "study:s1", title: "Tier-1 check", subtitle: "IPCC Tier-1 · 40-yr", isStudy: true });
  });
  it("weighs the progress by analysis, then the report", () => {
    // Settled: Eligibility 1, Soil 2, Carbon 2 of 22 → 85% × 5/22
    expect(progress(b, PROJECT)).toEqual({ pct: 19, label: "Running analyses…" });
    expect(progress(b, { ...PROJECT, intro_report_md: "# x" }).label).toBe("Generating report…");
    expect(isActive(b, PROJECT)).toBe(true);
  });
  it("lays the selected carbon study over the baseline", () => {
    const sel = board({ ...PROJECT, selected_carbon_study_id: "s1" });
    expect(sel.analyses.CarbonSequestration.carbon_seq_stats.cumulative.avg_MtCO2e).toBe(0.05);
  });
});

describe("following the project", () => {
  it("fetches the whole project only when its status changed", async () => {
    const calls: string[] = [];
    const fetcher = (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({ data: url.endsWith("status") ? { s: 1 } : { ...PROJECT, report_status: "Completed", analysis: [] } }));
    }) as unknown as typeof fetch;
    const last = { status: null as string | null };
    expect((await refreshStatus(PROJECT, last, fetcher))?.report_status).toBe("Completed");
    expect(await refreshStatus(PROJECT, last, fetcher)).toBeNull();
    expect(calls).toEqual(["/api/project/p1?view=status", "/api/project/p1", "/api/project/p1?view=status"]);
  });
});

describe("ProjectPage", () => {
  it("shows the hero, the pre-feasibility checks, the cards and the contact", () => {
    render(<ProjectPage identity={admin} initial={PROJECT} extras={{ methodsNotice: "", methodNotice: null, reviewUrl: "", orderAdmin: false }} />);
    expect(document.getElementById("bcTitle")).toHaveTextContent("Test site");
    expect(document.getElementById("heroHa")).toHaveTextContent("275 ha");
    expect(document.getElementById("heroEligible")).toHaveTextContent("165 ha");
    expect(screen.getByText("1 of 2 checks failed")).toBeInTheDocument();
    expect(document.getElementById("analysesCount")).toHaveTextContent("2 of 7 completed");
    expect(screen.getByText("Earth Engine timed out")).toHaveClass("ac-error-text");
    expect(screen.getByText("Processing…")).toHaveClass("pd-processing");
    expect(screen.getByText("Tier-1 check")).toBeInTheDocument();
    expect(document.getElementById("contactAvatar")).toHaveTextContent("TP");
    expect(document.getElementById("contactTitle")).toHaveTextContent("Tester · Example Ltd");
    expect(screen.getByRole("button", { name: /View Report/ })).toBeDisabled();
  });
  it("retries a failed analysis after asking", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const fetcher = vi.fn(async () => new Response("{}")) as unknown as typeof fetch;
    render(<ProjectPage identity={admin} initial={PROJECT} extras={{ methodsNotice: "", methodNotice: null, reviewUrl: "", orderAdmin: false }} fetcher={fetcher} />);
    await user.click(screen.getByRole("button", { name: /Retry Soil Analysis/ }));
    expect(fetcher).toHaveBeenCalledWith("/api/analysis/retry", expect.objectContaining({ method: "POST", body: JSON.stringify({ analysis_id: "a3" }) }));
    vi.restoreAllMocks();
  });
});
