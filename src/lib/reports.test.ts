/**
 * The reports list's address and answer (ISO/IEC 27001:2022 A.8.28 secure coding): only known statuses and a bounded
 * search reach the API; anything else in the address falls back to the default.
 */
import { bucketOf, readReportPage, readReportQuery, reportListPath, reportQueryString } from "./reports";

describe("the reports query", () => {
  it("reads the page's address, dropping what it does not know", () => {
    expect(readReportQuery(new URLSearchParams("q=hill&status=Failed&page=3"))).toEqual({ search: "hill", status: "Failed", page: 3 });
    expect(readReportQuery(new URLSearchParams("status=$ne&page=-2"))).toEqual({ search: "", status: "", page: 1 });
    expect(readReportQuery(new URLSearchParams(`q=${"x".repeat(300)}`)).search).toHaveLength(100);
  });

  it("writes only what differs from the default", () => {
    expect(reportQueryString({ search: "", status: "", page: 1 })).toBe("");
    expect(reportQueryString({ search: " hill ", status: "Not generated", page: 2 })).toBe("?q=hill&status=Not+generated&page=2");
  });

  it("asks the API for one page", () => {
    expect(reportListPath({ search: "", status: "", page: 1 })).toBe("/api/report/list?page=1&page_size=20");
    expect(reportListPath({ search: "kenya", status: "Completed", page: 2 })).toBe("/api/report/list?page=2&page_size=20&q=kenya&status=Completed");
  });
});

describe("readReportPage", () => {
  it("reads rows, paging and counts; carbon in tonnes", () => {
    const page = readReportPage({
      data: [
        { _id: "p1", project_name: "Test Hills", country: "Kenya", project_type: "Reforestation", eligible_area_ha: 80, carbon_mtco2e: 0.0417, report_status: "Completed", generated_at: "2026-12-01 09:14:00" },
        { _id: "p2", project_name: null, report_status: "Pending", generated_at: "None" },
      ],
      pagination: { page: 1, page_size: 20, total: 2, pages: 1 },
      counts: { all: 2, Completed: 1, Generating: 1, Failed: 0, "Not generated": 0 },
    });
    expect(page.rows[0]).toMatchObject({ id: "p1", eligibleHa: 80, bucket: "Completed", generatedAt: "2026-12-01 09:14:00" });
    expect(page.rows[0].carbonT).toBeCloseTo(41700);
    expect(page.rows[1]).toMatchObject({ name: "Untitled project", eligibleHa: null, carbonT: null, bucket: "Generating", generatedAt: "" });
    expect(page.counts).toEqual({ all: 2, Completed: 1, Generating: 1, Failed: 0, "Not generated": 0 });
    expect(readReportPage(null)).toMatchObject({ rows: [], page: 1, totalPages: 1, total: 0 });
  });

  it("groups the statuses as the backend counts them", () => {
    expect(["Completed", "Generating", "Pending", "Failed", "", "Draft"].map(bucketOf)).toEqual(["Completed", "Generating", "Generating", "Failed", "Not generated", "Not generated"]);
  });
});
