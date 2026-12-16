/**
 * Writing the report from the project page (ISO/IEC 27001:2022 A.8.28): the run is started and followed through the
 * API, and a report a reviewer edited is never rewritten from here.
 */
import { ReportError, collectSections, generateReport } from "./report";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const RUN = "0123456789abcdef0123456789abcdef";

describe("collectSections", () => {
  it("finds each section on the project or its analyses, in reading order", () => {
    const sections = collectSections({
      conclusion_report_md: "End.",
      intro_report_md: "Start.",
      analysis: [{ soil_report_md: "Soil." }, { result: { eligibility_report_md: "Eligible." } }],
    });
    expect(sections.map((s) => s.title)).toEqual(["Introduction", "Eligibility", "Soil", "Conclusion"]);
  });

  it("finds nothing in an odd answer", () => {
    expect(collectSections(null)).toEqual([]);
  });
});

describe("generateReport", () => {
  const sleep = () => Promise.resolve();

  it("starts a run and follows it until it is done", async () => {
    const answers = [json(202, { run: { id: RUN, status: "Queued" } }), json(200, { run: { status: "Running" } }), json(200, { run: { status: "Completed" } })];
    const fetcher = vi.fn(async () => answers.shift()!) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
    const seen: string[] = [];
    await generateReport("p1", { tone: "investor", context: " note ", include: ["Soil"] }, (s) => seen.push(s), fetcher, sleep);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("/api/report/generate-report/p1");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ report_tone: "investor", extra_context: "note", include_types: ["Soil"] });
    expect(fetcher.mock.calls[1][0]).toBe(`/api/report/runs/${RUN}`);
    expect(seen).toEqual(["Queued", "Running"]);
  });

  it("follows a run already going", async () => {
    const answers = [json(409, { code: "REPORT_RUN_ACTIVE", run: { id: RUN, status: "Running" } }), json(200, { run: { status: "Completed" } })];
    const fetcher = vi.fn(async () => answers.shift()!) as unknown as typeof fetch;
    await expect(generateReport("p1", { tone: "technical", context: "", include: [] }, () => {}, fetcher, sleep)).resolves.toBeUndefined();
  });

  it("leaves a reviewed report alone and says why", async () => {
    const fetcher = vi.fn(async () => json(409, { code: "EDITS_PRESENT", sections: ["Soil"] })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
    await expect(generateReport("p1", { tone: "technical", context: "", include: [] }, () => {}, fetcher, sleep)).rejects.toThrow(/reviewed and edited/);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("reports a run that failed", async () => {
    const answers = [json(202, { run: { id: RUN, status: "Queued" } }), json(200, { run: { status: "Failed", error: "x" } })];
    const fetcher = vi.fn(async () => answers.shift()!) as unknown as typeof fetch;
    await expect(generateReport("p1", { tone: "technical", context: "", include: [] }, () => {}, fetcher, sleep)).rejects.toBeInstanceOf(ReportError);
  });
});
