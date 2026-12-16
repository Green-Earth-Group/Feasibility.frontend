/**
 * The client dashboard's data layer (src/lib/dashboard.ts). Whatever the API sends, the page gets numbers it can
 * draw: a missing or malformed figure is 0, never NaN or a crash (ISO/IEC 27001:2022 A.8.28 secure coding).
 * GDPR Art. 5(1)(c): the account read keeps display fields only.
 */
import {
  donutSegments,
  formatNumber,
  formatTonnes,
  markedYears,
  niceScale,
  readAccount,
  readStats,
  statusLabel,
} from "./dashboard";

const STATS = {
  counts: { projects: 2, analyses: 7, users: null },
  recent_projects: [
    { _id: "p1", project_name: "Zambia Reforestation", project_type: "Reforestation", country: "Zambia", total_hectares: 274.67, status: "done" },
    { _id: "p2", project_name: "", status: "running" },
  ],
  overview: {
    portfolio: {
      assessed_ha: 300,
      eligible_ha: 165.4,
      eligible_pct: 55.1,
      carbon_mtco2e: 0.04,
      not_eligible_ha: 109.3,
      not_assessed_ha: 25.3,
      carbon_tco2e: { low: 4200, avg: 41700, high: 79300 },
    },
    eligibility: { eligible: 0, not_eligible: 1, not_assessed: 0 },
    by_country: [{ country: "Zambia", count: 2 }, { country: null, count: 1 }, { country: "Kenya", count: 0 }],
    carbon_by_year: [
      { year: 2, low: 2, avg: 20, high: 200 },
      { year: 1, low: 1, avg: 10, high: 100 },
    ],
  },
};

describe("readStats", () => {
  it("reads the stats answer into the page's figures", () => {
    const d = readStats(STATS);
    expect(d).toMatchObject({ projects: 2, analyses: 7, assessedHa: 300, eligibleHa: 165.4, notEligibleHa: 109.3, notAssessedHa: 25.3 });
    expect(d.carbon).toEqual({ low: 4200, avg: 41700, high: 79300 });
    expect(d.byCountry).toEqual([
      { country: "Zambia", count: 2 },
      { country: "Unknown", count: 1 },
    ]);
    expect(d.carbonByYear.map((p) => p.year)).toEqual([1, 2]);
    expect(d.recent[1]).toEqual({ id: "p2", name: "Untitled project", type: "—", country: "—", hectares: 0, status: "running" });
  });

  it("never shows the platform's account count", () => {
    expect(JSON.stringify(readStats(STATS))).not.toMatch(/users/i);
  });

  it("works with an older backend: carbon in megatonnes only, no area split", () => {
    const d = readStats({ counts: { projects: 1 }, overview: { portfolio: { assessed_ha: 100, eligible_ha: 60, carbon_mtco2e: 0.02 } } });
    expect(d.carbon).toEqual({ low: 20000, avg: 20000, high: 20000 });
    expect(d.notAssessedHa).toBe(40);
    expect(d.carbonByYear).toEqual([]);
  });

  it("turns anything malformed into zeros and empty lists", () => {
    for (const junk of [null, undefined, "x", 5, [], { counts: "no", overview: { portfolio: { assessed_ha: "300", eligible_ha: Number.NaN } } }]) {
      const d = readStats(junk);
      expect(d.projects).toBe(0);
      expect(d.assessedHa).toBe(0);
      expect(d.eligibleHa).toBe(0);
      expect(d.recent).toEqual([]);
    }
  });
});

describe("readAccount", () => {
  it("keeps the display fields", () => {
    expect(readAccount({ name: "Jay Ndungu", initials: "JN", email: "jay@example.org", role: "Client", role_key: "client", id: "x" })).toEqual({
      name: "Jay Ndungu",
      initials: "JN",
      email: "jay@example.org",
      role: "Client",
    });
  });
  it("is null without a name", () => {
    expect(readAccount({})).toBeNull();
    expect(readAccount(null)).toBeNull();
  });
});

describe("formats", () => {
  it("shortens tonnes consistently", () => {
    expect(formatTonnes(950)).toBe("950");
    expect(formatTonnes(4200)).toBe("4.2k");
    expect(formatTonnes(79300)).toBe("79.3k");
    expect(formatTonnes(3_200_000)).toBe("3.2M");
  });
  it("rounds hectares", () => {
    expect(formatNumber(274.67)).toBe("275");
    expect(formatNumber(7.46)).toBe("7.5");
    expect(formatNumber(12345)).toBe("12,345");
  });
  it("labels the backend's report statuses", () => {
    expect(statusLabel("done")).toBe("Report ready");
    expect(statusLabel("running")).toBe("Report in progress");
    expect(statusLabel("pending")).toBe("Analysing");
    expect(statusLabel("something-new")).toBe("Analysing");
  });
});

describe("chart geometry", () => {
  it("picks a round axis top", () => {
    expect(niceScale(79300)).toEqual({ top: 80000, step: 20000 });
    expect(niceScale(0)).toEqual({ top: 1, step: 0.25 });
    expect(niceScale(7)).toEqual({ top: 8, step: 2 });
  });

  it("splits a donut into segments that fill the circle", () => {
    const segs = donutSegments([165, 109, 26], 300);
    expect(segs.reduce((t, s) => t + s.dash, 0)).toBeCloseTo(300);
    expect(segs[1].offset).toBeCloseTo(-165);
    expect(donutSegments([0, 0], 300).every((s) => s.dash === 0)).toBe(true);
  });

  it("marks at most the asked number of years, ending with the last", () => {
    const points = Array.from({ length: 40 }, (_, i) => ({ year: i + 1, low: 0, avg: 0, high: 0 }));
    expect(markedYears(points, 8).map((p) => p.year)).toEqual([5, 10, 15, 20, 25, 30, 35, 40]);
    expect(markedYears(points, 5).map((p) => p.year)).toEqual([10, 20, 30, 40]);
    expect(markedYears(points.slice(0, 4), 8).map((p) => p.year)).toEqual([1, 2, 3, 4]);
  });
});
