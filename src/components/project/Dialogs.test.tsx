import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parsePreviewMd } from "@/lib/report/render";
import { settle } from "@/lib/report/runs";
import { BASE_CARDS, board } from "./cards";
import type { ProjectData } from "./data";
import { GenerateReportDialog, ReportPreviewDialog, downloadPdf, reportMarkdown } from "./ReportDialogs";
import { RunModal, runForm } from "./RunModal";

const P: ProjectData = {
  _id: "p1",
  project_name: "Test site",
  viewer_audience: "admin",
  intro_report_md: "# Intro\n\nHello <script>x</script>",
  analysis: [
    { _id: "a1", type: "Eligibility", status: "Completed", eligibility_report_md: "## Eligible\n\n| A | B |\n|---|---|\n| 1 | 2 |" },
    { _id: "a3", type: "Soil", status: "Failed", error: "Timed out" },
  ],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("run dialog", () => {
  it("reads each form's payload", () => {
    const div = document.createElement("div");
    div.innerHTML = '<input id="rf_analysis_year" value="2023"><input id="rf_analysis_period" value="8"><input type="checkbox" id="rf_include_wetland" checked><input type="checkbox" id="rf_exclude_recent_loss">';
    expect(runForm("Eligibility", P, false).payload(div)).toEqual({ project_id: "p1", analysis_year: 2023, analysis_period: 8, include_wetland: true, exclude_recent_loss: false });
    expect(runForm("Comparables", P, true).payload(div)).toEqual({ project_id: "p1", rerun: true });
    expect(runForm("Soil", P, false).payload(div)).toEqual({ project_id: "p1" });
  });
  it("posts the form and shows the server's refusal", async () => {
    const user = userEvent.setup();
    const fetcher = vi.fn(async () => json({ detail: { message: "Boundary missing" } }, 400)) as unknown as typeof fetch;
    render(<RunModal cfg={BASE_CARDS[1]} project={P} hasDoc={false} onClose={() => {}} fetcher={fetcher} onQueued={() => {}} />);
    await user.click(screen.getByRole("button", { name: /Initialize/ }));
    expect(fetcher).toHaveBeenCalledWith("/api/analysis/add-topography-analysis", expect.objectContaining({ body: JSON.stringify({ project_id: "p1" }) }));
    expect(await screen.findByText("Boundary missing")).toHaveClass("modal-error", "visible");
  });
});

describe("run dialog title", () => {
  const carbon = BASE_CARDS.find((c) => c.key === "CarbonSequestration")!;
  const noop = (async () => json({})) as unknown as typeof fetch;
  it("says Run <analysis> from a card", () => {
    render(<RunModal cfg={carbon} project={P} hasDoc={false} onClose={() => {}} fetcher={noop} onQueued={() => {}} />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(`Run ${carbon.title}`);
  });
  it("says New carbon study when the comparison opens it (carbon_compare.js)", () => {
    render(<RunModal cfg={carbon} project={P} hasDoc studyMode onClose={() => {}} fetcher={noop} onQueued={() => {}} />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("New carbon study");
  });
});

describe("report runs", () => {
  it("follows a 202 run to its end", async () => {
    const answers = [json({ run: { status: "Queued" } }), json({ run: { status: "Completed" }, data: { intro_report_md: "x" } })];
    const seen: string[] = [];
    const out = await settle(json({ run: { id: "r1" } }, 202), { fetcher: (async () => answers.shift()!) as unknown as typeof fetch, sleep: async () => {}, onStatus: (s) => seen.push(s) });
    expect(out?.data).toEqual({ intro_report_md: "x" });
    expect(seen).toEqual(["Queued"]);
  });
  it("reports a failed run and ignores other answers", async () => {
    const fetcher = (async () => json({ run: { status: "Failed", error: "LLM down" } })) as unknown as typeof fetch;
    await expect(settle(json({ run: { id: "r1" } }, 202), { fetcher, sleep: async () => {} })).rejects.toThrow("LLM down");
    expect(await settle(json({}, 200))).toBeNull();
  });
});

describe("Update Report", () => {
  it("selects completed analyses, sends the tone, and reports success", async () => {
    const user = userEvent.setup();
    const calls: Array<[string, RequestInit | undefined]> = [];
    const fetcher = (async (url: string, init?: RequestInit) => { calls.push([url, init]); return json({ data: { intro_report_md: "y" } }); }) as unknown as typeof fetch;
    const onDone = vi.fn();
    const b = board(P);
    render(<GenerateReportDialog project={P} board={b} configs={b.cards} generated={false} carbonOnly={false} fetcher={fetcher} onClose={() => {}} onDone={onDone} onProject={() => {}} />);
    expect(document.getElementById("genSelSummary")).toHaveTextContent("1 of 1 selected · 1 failed");
    await user.click(screen.getByRole("button", { name: /Investor/ }));
    await user.click(screen.getByRole("button", { name: /Update Report/ }));
    expect(calls[0][0]).toBe("/api/report/generate-report/p1");
    expect(JSON.parse(String(calls[0][1]?.body))).toEqual({ report_tone: "investor", extra_context: "", include_types: ["Eligibility"] });
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(screen.getByText("✓ Report generated successfully")).toBeInTheDocument();
  });
  it("shows a failure with Retry", async () => {
    const user = userEvent.setup();
    const fetcher = (async () => json({ detail: "No analyses" }, 400)) as unknown as typeof fetch;
    const b = board(P);
    render(<GenerateReportDialog project={P} board={b} configs={b.cards} generated={false} carbonOnly={false} fetcher={fetcher} onClose={() => {}} onDone={() => {}} onProject={() => {}} />);
    await user.click(screen.getByRole("button", { name: /Update Report/ }));
    expect(await screen.findByText("No analyses")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});

describe("preview and PDF", () => {
  it("renders the sections in order, escaped, with classes not styles", () => {
    const md = reportMarkdown(P, Object.fromEntries((P.analysis ?? []).map((a) => [a.type, a])));
    expect(md.indexOf("Intro")).toBeLessThan(md.indexOf("Eligible"));
    const html = parsePreviewMd(md);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("style=");
    expect(html).toContain('<td class="rpv-td">1</td>');
  });
  it("shows the admin copy only to admins and opens the PDF link", async () => {
    render(<ReportPreviewDialog project={{ ...P, viewer_audience: "client" }} analyses={{}} fetcher={fetch} onClose={() => {}} />);
    expect(screen.queryByText(/Admin copy/)).toBeNull();
    const win = { location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(win as unknown as Window);
    await downloadPdf(P, "admin", (async () => json({ data: { url: "https://example.com/r.pdf" } })) as unknown as typeof fetch);
    expect(win.location.href).toBe("https://example.com/r.pdf");
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    await downloadPdf(P, "client", (async () => json({}, 409)) as unknown as typeof fetch);
    expect(alert).toHaveBeenCalledWith("Please generate the report before downloading the PDF.");
    vi.restoreAllMocks();
  });
});
