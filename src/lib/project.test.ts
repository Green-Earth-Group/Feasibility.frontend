/**
 * One project's page data (ISO/IEC 27001:2022 A.8.28 secure coding): the backend's answer read defensively, the
 * cards' figures as the backend page shows them, and only well-formed ids sent to the API.
 */
import { isProjectId, readProjectDetail, readiness } from "./project";

const PROJECT = {
  _id: "6b12c0609434c670b1286937",
  project_name: "Test Hills",
  project_type: "Reforestation",
  country: "Zambia",
  project_size: "Less than 1,000 hectares",
  created_at: "2026-12-04 10:00:00",
  total_hectares: 274.67,
  method: { label: "ARR – Reforestation" },
  full_name: "Jane Tester",
  job_title: "Lead",
  company_name: "Test Org",
  is_project_eligible: false,
  eligibility_reasons: ["Eligible area (165.31 ha) is below the 5,000 ha screening line.", "Average slope (3.57) is within acceptable limit (<30°)."],
  report_status: "Completed",
  analysis: [
    { type: "Eligibility", status: "Completed", created_at: "2026-12-01", result: { eligibility_stats: { eligible_area_ha: 120, eligible_pct: 40 } } },
    { type: "Eligibility", status: "Completed", created_at: "2026-12-04", updated_at: "2026-12-04 11:00:00", result: { eligibility_stats: { eligible_area_ha: 165.31, eligible_pct: 60.18 }, forest_cover_stats: { percent: { forest: 0.5 } }, wetland_stats: { wetlands_ha: 20 } } },
    { type: "Topography", status: "Completed", elevation_stats: { mean_elevation_m: 789.2, min_elevation_m: 766, max_elevation_m: 843 }, slope_stats: { verdict: "Excellent", stats: { slope_mean: 3.57 } } },
    { type: "Climatology", status: "Completed", precipitation_stats: { stats: [{ season: "DJF", precipitation: 690 }, { season: "DJF", precipitation: 706 }] }, temperature_stats: { stats: [{ season: "SON", temperature: 35.2 }] } },
    { type: "CarbonSequestration", status: "Completed", carbon_seq_stats: { growth_model: "ipcc_tier1", projection_years: 40, cumulative: { low_MtCO2e: 0.0042, avg_MtCO2e: 0.0417, high_MtCO2e: 0.0793 } } },
    { type: "Soil", status: "Failed" },
    { type: "Species", status: "Pending" },
  ],
};

describe("readProjectDetail", () => {
  const p = readProjectDetail(PROJECT);

  it("reads the project and its newest analysis of each type", () => {
    expect(p).toMatchObject({ id: PROJECT._id, name: "Test Hills", hectares: 274.67, method: "ARR – Reforestation", eligible: false, eligibleHa: 165.31, eligiblePct: 60.18 });
    expect(p.contact).toMatchObject({ name: "Jane Tester", title: "Lead · Test Org" });
    expect(p.carbon).toEqual({ low: 4200, avg: 41700, high: 79300 });
  });

  it("gives each analysis its state and, once done, the backend page's figures", () => {
    const card = (key: string) => p.analyses.find((a) => a.key === key)!;
    expect(card("Eligibility").metrics.map((m) => m.value)).toEqual(["165 ha", "60.2%", "0.5%", "20 ha"]);
    expect(card("Topography").metrics.map((m) => m.value)).toEqual(["789 m", "766–843 m", "3.6°", "Excellent"]);
    expect(card("Climatology").metrics[0].value).toBe("698 mm");
    expect(card("CarbonSequestration").metrics.map((m) => m.value)).toEqual(["41.7k tCO₂e", "4.2k tCO₂e", "79.3k tCO₂e", "IPCC Tier-1 · 40 yr"]);
    expect(card("Soil")).toMatchObject({ state: "failed", metrics: [] });
    expect(card("Species").state).toBe("running");
    expect(card("LULC").state).toBe("not_started");
    expect(p.pending).toBe(true);
  });

  it("marks each check met or not, with the slope's unit", () => {
    expect(p.checks).toEqual([
      { text: "Eligible area (165.31 ha) is below the 5,000 ha screening line.", passed: false },
      { text: "Average slope (3.57°) is within acceptable limit (<30°).", passed: true },
    ]);
  });

  it("reads an odd answer as an empty project", () => {
    const empty = readProjectDetail(null);
    expect(empty.analyses.every((a) => a.state === "not_started")).toBe(true);
    expect(empty).toMatchObject({ eligible: null, carbon: null, eligibleHa: null, pending: false, progress: 0 });
  });
});

describe("report readiness", () => {
  const read = (report: Record<string, unknown>) => {
    const { reportReady, earlierPdf } = readProjectDetail({ _id: "x", analysis: [], ...report });
    return { reportReady, earlierPdf };
  };

  it.each(["Failed", "Generating", "Pending"])("a PDF on file is an earlier report while the latest run is %s", (report_status) => {
    expect(read({ report_status, report_pdf_key: "k", report_pdf_generated_at: "2026-10-13 19:16:44" })).toEqual({ reportReady: false, earlierPdf: { madeAt: "2026-10-13 19:16:44" } });
    expect(read({ report_status })).toEqual({ reportReady: false, earlierPdf: null });
  });

  it("a completed report, or a PDF with no run recorded, is ready", () => {
    expect(read({ report_status: "Completed", report_pdf_key: "k" })).toEqual({ reportReady: true, earlierPdf: null });
    expect(read({ report_pdf_key: "k" })).toEqual({ reportReady: true, earlierPdf: null });
  });

  it.each([["Pending", true], ["Generating", true], ["Failed", false], ["Completed", false]])("keeps the page checking only while a report is owed: %s", (report_status, pending) => {
    expect(readProjectDetail({ _id: "x", analysis: [], report_status }).pending).toBe(pending);
  });

  it("an earlier PDF whose date the API does not send is still offered", () => {
    expect(read({ report_status: "Failed", report_pdf_key: "k" }).earlierPdf).toEqual({ madeAt: "" });
  });
});

describe("readiness", () => {
  it("weights the analyses by how long they take, then the report", () => {
    const cards = readProjectDetail({}).analyses.map((a) => ({ ...a, state: "done" as const }));
    expect(readiness(cards, "", false)).toBe(85);
    expect(readiness(cards, "Generating", false)).toBe(93);
    expect(readiness(cards, "Completed", true)).toBe(100);
  });
});

describe("ids and links", () => {
  it("sends only MongoDB ids", () => {
    expect(isProjectId("6b12c0609434c670b1286937")).toBe(true);
    expect(isProjectId("../admin")).toBe(false);
    expect(isProjectId("6b12c0609434c670b128693")).toBe(false);
  });
});
