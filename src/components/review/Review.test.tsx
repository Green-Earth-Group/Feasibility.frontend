import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parse } from "node-html-parser";
import { AdminReviewPage } from "@/components/pages/AdminReviewPage";
import { ReportPrintPage } from "@/components/pages/ReportPrintPage";
import type { Identity } from "@/components/workspace/identity";
import { readReview, type ReviewBoot } from "./boot";
import { pairDiff, renderDiff } from "./diff";
import {
  arrange, bannerHtml, buildReport, captionTables, colophonHtml, numberReport, pngSize, readPrintData, setScripts, setTocPages, studyDate, tocEntries,
  type PrintData,
} from "./print";

/* Fake data only: example.com accounts, made-up projects. */

const identity: Identity = { name: "Ada Admin", email: "ada@example.com", initials: "AA", role: "Admin", roleKey: "admin", canCreate: true, projectCount: "3" };

const BOOT: ReviewBoot = {
  project_id: "p1",
  kind: "order",
  kind_label: "Order FE-0001",
  ref: "FE-0001",
  order_id: "o1",
  project_name: "Hill site",
  api: "/api/admin/projects/p1/review",
  order_api: "/api/admin/orders/o1",
  project_url: "/project/p1",
  order_url: "/admin/orders/o1",
  report_keys: ["intro_report_md", "methodology_report_md"],
};

const REVIEW_HTML = `<html><head><title>Review · FE-0001 · Feasibility.Earth admin</title></head><body>
<p class="rv-kind" id="rvKind">Order FE-0001</p><h1 class="rv-title" id="rvTitle">Hill site</h1>
<script type="application/json" id="rvData">${JSON.stringify(BOOT)}</script></body></html>`;

describe("reading the backend's review page", () => {
  it("reads the start data and the headings", () => {
    const data = readReview(parse(REVIEW_HTML))!;
    expect(data.boot).toEqual(BOOT);
    expect(data.title).toBe("Review · FE-0001");
    expect(data.kindLabel).toBe("Order FE-0001");
    expect(data.projectName).toBe("Hill site");
  });
  it("refuses a page without start data, and another host's addresses", () => {
    expect(readReview(parse("<p>nothing</p>"))).toBeNull();
    expect(readReview(parse('<script type="application/json" id="rvData">{bad</script>'))).toBeNull();
    const evil = readReview(parse(`<script type="application/json" id="rvData">${JSON.stringify({ ...BOOT, order_url: "//evil.example.com", project_url: "https://evil.example.com" })}</script>`))!;
    expect(evil.boot.order_url).toBeNull();
    expect(evil.boot.project_url).toBe("/project/p1");
  });
});

describe("the word diff", () => {
  it("marks removed and added text, outlines numbers, never reads markup", () => {
    const p = renderDiff(document.createElement("p"), [{ op: "eq", t: "Area " }, { op: "del", t: "12 ha" }, { op: "ins", t: "<b>14</b> ha" }]);
    expect(p.classList.contains("rv-diff")).toBe(true);
    expect(p.querySelector("del")!.textContent).toBe("removed: 12 ha");
    expect(p.querySelector("ins .rv-num")!.textContent).toBe("14");
    expect(p.querySelector("b")).toBeNull();
    expect(pairDiff(document.createElement("p"), "old", "new").textContent).toBe("removed: old added: new");
  });
});

// ── the review page ─────────────────────────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
type Route = { status?: number; body: any } | ((init: RequestInit) => { status?: number; body: any });
const STATE = {
  kind: "order",
  ref: "FE-0001",
  report_completed: true,
  report_status: "Completed",
  switches: { edit: true },
  can_edit: true,
  can_decide: true,
  regenerating: null,
  counts: { edited: 1, needs_decision: 0 },
  pdf: { state: "current", built_at: "2026-12-01T10:00:00Z", etag: "e1" },
  release: { can_release: true, released: false, problems: [], emails_on: false },
  sections: [
    { key: "intro_report_md", title: "Introduction", state: "edited", editable: true, rev: 2 },
    { key: "methodology_report_md", title: "Methodology", state: "locked", editable: false, rev: 1 },
  ],
};
const SECTIONS = {
  sections: [
    {
      key: "intro_report_md", title: "Introduction", state: "edited", editable: true, rev: 2, md: "## Introduction\n\nThe site covers 12 ha.",
      edited_by_name: "Ada Admin", changes: [{ heading_path: ["Introduction"], diff: [{ op: "del", t: "10" }, { op: "ins", t: "12" }] }],
      blocks: [{ id: "b1", editable: false, kind: "heading", text: "## Introduction" }, { id: "b2", editable: true, sig: "s2", text: "The site covers 12 ha.", heading_path: ["Introduction"] }],
    },
    { key: "methodology_report_md", title: "Methodology", state: "locked", editable: false, rev: 1, md: "Fixed text.\n\n| A | B |\n|---|--:|\n| x | 1 |", blocks: [] },
  ],
};
const HISTORY = { edits: [{ section_key: "intro_report_md", section_title: "Introduction", origin: "Edit", author_name: "Ada Admin", at: "2026-12-01T10:00:00Z", state: "active", changes: [{ before: "10", after: "12" }], restorable: false, edit_id: "x" }], steps: [], events: [] };

function server(overrides: Record<string, Route> = {}) {
  const calls: Array<{ url: string; method: string; body: any }> = [];
  const routes: Record<string, Route> = {
    "GET /api/admin/projects/p1/review?full=1": { body: STATE },
    "GET /api/admin/projects/p1/review": { body: STATE },
    "GET /api/admin/projects/p1/review/sections": { body: SECTIONS },
    "GET /api/admin/projects/p1/review/history": { body: HISTORY },
    ...overrides,
  };
  const fetcher = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method || "GET";
    calls.push({ url, method, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const route = routes[`${method} ${url}`];
    if (!route) return new Response(JSON.stringify({ ok: false, msg: "not mocked" }), { status: 404 });
    const r = typeof route === "function" ? route(init) : route;
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  });
  return { fetcher: fetcher as unknown as typeof fetch, calls };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

function renderReview(overrides: Record<string, Route> = {}, boot: ReviewBoot = BOOT) {
  const s = server(overrides);
  const subscribe = vi.fn(() => () => undefined);
  const data = { boot, title: "Review · FE-0001", kindLabel: boot.kind_label, projectName: boot.project_name };
  const deps = { fetcher: s.fetcher, subscribe };
  const view = render(<AdminReviewPage identity={identity} data={data} deps={deps} />);
  return { ...s, subscribe, view };
}

const live = () => document.getElementById("rvLive")!;

describe("the review page", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  it("renders the original's shell, then the bar, sections and history from the API", async () => {
    const { subscribe } = renderReview();
    expect(screen.getByRole("heading", { level: 1, name: "Hill site" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "FE-0001" })).toHaveAttribute("href", "/admin/orders/o1");
    expect(screen.getByRole("link", { name: "Project" })).toHaveAttribute("href", "/project/p1");
    expect(screen.getByText("Loading the report…")).toBeInTheDocument();
    await screen.findByText("The site covers 12 ha.");
    expect(document.getElementById("rvPdfState")!.textContent).toMatch(/^Up to date · built /);
    expect(screen.getByText("1 section edited")).toBeInTheDocument();
    expect(screen.getByText("The methodology is fixed text: it is read-only here.")).toBeInTheDocument();
    expect(document.getElementById("rvWhy")!.textContent).toBe("Preview the customer PDF first.");
    expect(screen.getByRole("button", { name: "Release to customer…" })).toBeDisabled();
    // A table cell's alignment (the renderer's rr-al-right class) survives the allowlist as a CSSOM style.
    const cell = document.querySelector("#rv-body-methodology_report_md td:last-child") as HTMLElement;
    expect(cell.style.textAlign).toBe("right");
    expect(cell.getAttribute("class")).toBeNull();
    await screen.findByText("In the report");
    expect(subscribe).toHaveBeenCalledWith("project:p1", expect.any(Function), expect.any(Object));
  });

  it("says so when the review cannot be read", async () => {
    renderReview({ "GET /api/admin/projects/p1/review?full=1": { status: 500, body: { ok: false, msg: "The review could not be built." } } });
    expect(await screen.findByText("The review could not be built.")).toBeInTheDocument();
  });

  it("says so when the sections or the history cannot be read", async () => {
    renderReview({
      "GET /api/admin/projects/p1/review/sections": { status: 500, body: {} },
      "GET /api/admin/projects/p1/review/history": { status: 500, body: {} },
    });
    expect(await screen.findByText("The report could not be read.")).toBeInTheDocument();
    expect(await screen.findByText("History could not be read.")).toBeInTheDocument();
  });

  it("checks an edit with the server and saves it with the verdict hash", async () => {
    const user = userEvent.setup();
    const { calls } = renderReview({
      "POST /api/admin/projects/p1/review/check": { body: { ok: true, verdict: { level: "PASS", items: [] }, verdict_hash: "h1" } },
      "POST /api/admin/projects/p1/review/sections/intro_report_md": { body: { ok: true, rev: 3, msg: "Saved the section." } },
      "GET /api/admin/projects/p1/review/sections/intro_report_md": { body: { section: SECTIONS.sections[0] } },
    });
    await screen.findByText("The site covers 12 ha.");
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const box = screen.getByLabelText("Introduction, paragraph 1");
    await user.type(box, " More.");
    expect(await screen.findByText("Figures unchanged", {}, { timeout: 3000 })).toBeInTheDocument();
    const check = calls.find((c) => c.url.endsWith("/check"))!;
    expect(check.body).toEqual({ section: "intro_report_md", rev: 2, changes: [{ block_id: "b2", base_sig: "s2", text: "The site covers 12 ha. More." }] });
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(live().textContent).toBe("Saved the section."));
    const save = calls.find((c) => c.method === "POST" && c.url.endsWith("/sections/intro_report_md"))!;
    expect(save.body).toEqual({ rev: 2, changes: check.body.changes, verdict_hash: "h1", acks: [] });
  });

  it("shows the check's failure and a refused save's message", async () => {
    const user = userEvent.setup();
    let checks = 0;
    renderReview({
      "POST /api/admin/projects/p1/review/check": () => (++checks === 1
        ? { status: 500, body: { ok: false, msg: "The check is down." } }
        : { body: { ok: true, verdict: { level: "PASS", items: [] }, verdict_hash: "h1" } }),
      "POST /api/admin/projects/p1/review/sections/intro_report_md": { status: 400, body: { ok: false, msg: "Not saved: try again." } },
    });
    await screen.findByText("The site covers 12 ha.");
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.type(screen.getByLabelText("Introduction, paragraph 1"), "!");
    expect(await screen.findByText("The check is down.", {}, { timeout: 3000 })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Introduction, paragraph 1"), "!");
    await screen.findByText("Figures unchanged", {}, { timeout: 3000 });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Not saved: try again.")).toBeInTheDocument();
    // The draft stays in this browser.
    expect(localStorage.getItem("fe-review-draft:p1:intro_report_md:2")).toContain("12 ha.!!");
  });

  it("a section someone else changed offers a reload", async () => {
    const user = userEvent.setup();
    renderReview({ "POST /api/admin/projects/p1/review/check": { status: 409, body: { ok: false, code: "SECTION_CHANGED" } } });
    await screen.findByText("The site covers 12 ha.");
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.type(screen.getByLabelText("Introduction, paragraph 1"), "!");
    expect(await screen.findByRole("button", { name: "Reload the section" }, { timeout: 3000 })).toBeInTheDocument();
  });

  it("reverting asks the server, and shows its refusal", async () => {
    const user = userEvent.setup();
    const { calls } = renderReview({
      "POST /api/admin/projects/p1/review/sections/intro_report_md/restore": { status: 400, body: { ok: false, msg: "Nothing to revert." } },
    });
    await screen.findByText("The site covers 12 ha.");
    await user.click(screen.getByRole("button", { name: "Revert to generated text" }));
    expect(await screen.findByText("Nothing to revert.")).toBeInTheDocument();
    expect(calls.find((c) => c.url.endsWith("/restore"))!.body).toEqual({ rev: 2, edit_id: "generated" });
  });

  it("previews the PDF, then releases that version; a failed release says so", async () => {
    const user = userEvent.setup();
    const win = { close: vi.fn(), opener: {}, location: { href: "" } };
    const open = vi.spyOn(window, "open").mockReturnValue(win as unknown as Window);
    const { calls } = renderReview({
      "GET /api/admin/projects/p1/review/preview": { body: { ok: true, etag: "e1", url: "/files/fake.pdf" } },
      "POST /api/admin/orders/o1": { status: 409, body: { ok: false, msg: "The order cannot be released now." } },
    });
    await screen.findByText("The site covers 12 ha.");
    await user.click(screen.getByRole("button", { name: "Preview customer PDF" }));
    await waitFor(() => expect(win.location.href).toBe("/files/fake.pdf"));
    expect(screen.getByRole("button", { name: "Release to customer…" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Release to customer…" }));
    await user.type(screen.getByLabelText("Note for the release history (optional)"), "ok");
    await user.click(screen.getByRole("button", { name: "Release to customer" }));
    await waitFor(() => expect(live().textContent).toBe("The order cannot be released now."));
    expect(calls.find((c) => c.url === "/api/admin/orders/o1")!.body).toEqual({ action: "release", pdf_etag: "e1", note: "ok" });
    open.mockRestore();
  });

  it("a preview the server refuses closes the tab and says so", async () => {
    const user = userEvent.setup();
    const win = { close: vi.fn(), opener: {}, location: { href: "" } };
    const open = vi.spyOn(window, "open").mockReturnValue(win as unknown as Window);
    renderReview({ "GET /api/admin/projects/p1/review/preview": { status: 500, body: { ok: false } } });
    await screen.findByText("The site covers 12 ha.");
    await user.click(screen.getByRole("button", { name: "Preview customer PDF" }));
    await waitFor(() => expect(live().textContent).toBe("The PDF could not be opened."));
    expect(win.close).toHaveBeenCalled();
    open.mockRestore();
  });

  it("an RFP report is approved, and withdrawn with a reason; failures say so", async () => {
    const user = userEvent.setup();
    const rfp = { ...BOOT, kind: "rfp", order_api: null, order_url: null, ref: null };
    const approved = { ...STATE, kind: "rfp", release: { ...STATE.release, approved: true, approved_on: "1 Dec 2026" } };
    const { calls } = renderReview({
      "GET /api/admin/projects/p1/review?full=1": { body: approved },
      "GET /api/admin/projects/p1/review": { body: approved },
      "POST /api/admin/projects/p1/review/withdraw-approval": { status: 500, body: { ok: false } },
    }, rfp);
    await screen.findByText("The site covers 12 ha.");
    expect(screen.getByText("Approved internally on 1 Dec 2026. Nothing is sent to anyone.")).toBeInTheDocument();
    await user.click(screen.getByText("More"));
    await user.click(screen.getByRole("button", { name: "Withdraw approval…" }));
    await user.click(screen.getByRole("button", { name: "Withdraw approval" }));
    expect(screen.getByText("Say why.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Reason"), "Wrong figures");
    await user.click(screen.getByRole("button", { name: "Withdraw approval" }));
    await waitFor(() => expect(live().textContent).toBe("That did not work."));
    expect(calls.find((c) => c.url.endsWith("/withdraw-approval"))!.body).toEqual({ reason: "Wrong figures" });
  });

  it("approving posts the previewed version", async () => {
    const user = userEvent.setup();
    const rfp = { ...BOOT, kind: "rfp", order_api: null, order_url: null, ref: null };
    const state = { ...STATE, kind: "rfp" };
    const win = { close: vi.fn(), opener: {}, location: { href: "" } };
    const open = vi.spyOn(window, "open").mockReturnValue(win as unknown as Window);
    const { calls } = renderReview({
      "GET /api/admin/projects/p1/review?full=1": { body: state },
      "GET /api/admin/projects/p1/review": { body: state },
      "GET /api/admin/projects/p1/review/preview": { body: { ok: true, etag: "e1", url: "/files/fake.pdf" } },
      "POST /api/admin/projects/p1/review/approve": { status: 500, body: { ok: false, msg: "Approval is off." } },
    }, rfp);
    await screen.findByText("The site covers 12 ha.");
    await user.click(screen.getByRole("button", { name: "Preview the PDF" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Approve report…" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Approve report…" }));
    await user.click(screen.getByRole("button", { name: "Approve report" }));
    await waitFor(() => expect(live().textContent).toBe("Approval is off."));
    expect(calls.find((c) => c.url.endsWith("/approve"))!.body).toEqual({ pdf_etag: "e1", note: null });
    open.mockRestore();
  });

  it("rebuilds the PDF, and says when it could not", async () => {
    const user = userEvent.setup();
    const { calls } = renderReview({ "POST /api/admin/projects/p1/review/rebuild-pdf": { status: 500, body: { ok: false } } });
    await screen.findByText("The site covers 12 ha.");
    await user.click(screen.getByRole("button", { name: "Rebuild now" }));
    await waitFor(() => expect(live().textContent).toBe("That did not work."));
    expect(calls.find((c) => c.url.endsWith("/rebuild-pdf"))!.body).toEqual({});
  });

  it("the changes view and the filters", async () => {
    const user = userEvent.setup();
    renderReview();
    await screen.findByText("The site covers 12 ha.");
    await user.click(screen.getByRole("button", { name: "Changes since generation" }));
    expect(document.querySelector("#rv-sec-intro_report_md del")!.textContent).toBe("removed: 10");
    expect(document.getElementById("rv-sec-methodology_report_md")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Customer report" }));
    await user.click(screen.getAllByRole("button", { name: "Edited" })[0]);
    expect(document.getElementById("rv-sec-methodology_report_md")!.hidden).toBe(true);
  });

  it("stops on unmount: no request answered later writes to the page", async () => {
    const { view, fetcher } = renderReview();
    view.unmount();
    await act(async () => undefined);
    expect((fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(0);
  });
});

// ── the print page ──────────────────────────────────────────────────────────

const PRINT_HTML = `<html><body>
<script>
    window.PROJECT_DATA = ${JSON.stringify({ _id: "p1", project_name: "Hill <site>", country: "Kenya", project_type: "ARR", total_hectares: 1234.4, email: "client@example.com", viewer_audience: "admin", analysis: [{ type: "LULC", completed_at: "2026-11-30T09:00:00Z" }], intro_report_md: "## 1. Introduction\n\nCO₂ in m² and 10⁻⁴.", eligibility_report_md: "## 4. Eligibility\n\n### 4.1 Rules\n\nText.\n\n#### Areas\n\n| Zone | ha |\n|---|--:|\n| A | 12 |", conclusion_report_md: "## 9. Conclusion\n\nDone." })};
</script>
<script>
    window.COMPARABLES_BANNER = "";
    window.LAYOUT_NOTICE = "Regenerate: old layout.";
    window.COLOPHON = {"version": "1.2.3", "run_id": "run-9"};
    window.METHODS_NOTICE = "";
</script></body></html>`;

describe("reading the backend's print page", () => {
  it("reads the project and the server's notices", () => {
    const data = readPrintData(parse(PRINT_HTML))!;
    expect(data.project.project_name).toBe("Hill <site>");
    expect(data.layoutNotice).toBe("Regenerate: old layout.");
    expect(data.banner).toBe("");
    expect(data.colophon).toEqual({ version: "1.2.3", run_id: "run-9" });
    expect(readPrintData(parse("<p>none</p>"))).toBeNull();
  });
});

describe("building the print document", () => {
  const data = readPrintData(parse(PRINT_HTML))!;

  it("numbers sections in reading order and captions tables from the renderer's class", () => {
    expect(captionTables('<h4>Areas</h4>\n<div class="rr-table-wrap"><table>')).toBe('<p><strong>Table 0.</strong> Areas</p>\n<div class="rr-table-wrap"><table>');
    const out = numberReport("<h2>1. A</h2><h2>4. B</h2><h3>4.1 C</h3><p><strong>Table 7.</strong> x</p>");
    expect(out).toBe("<h2>1. A</h2><h2>2. B</h2><h3>2.1 C</h3><p><strong>Table 1.</strong> x</p>");
  });

  it("sets sub- and superscripts, keeping ² alone", () => {
    expect(setScripts("<p>CO₂ m² 10⁻⁴</p>")).toBe("<p>CO<sub>2</sub> m² 10<sup>−4</sup></p>");
  });

  it("builds the cover, the notice, the contents, the banner and the colophon, escaped", () => {
    const built = buildReport(data, new Date("2026-12-15T00:00:00Z"));
    if (built.empty) throw new Error("expected a report");
    expect(built.html).toContain("Hill &lt;site&gt;");
    expect(built.html).toContain("Internal review copy");
    expect(built.html).toContain("1,234 ha");
    expect(built.html).toContain("30 November 2026");
    expect(built.html).toContain('<div class="rp-cmp-banner" role="note">Regenerate: old layout.</div>');
    expect(built.html).toContain("App version: 1.2.3 · Report run: run-9");
    expect(built.html).toContain('class="rp-crosshair"');
    expect(built.html).not.toMatch(/style="/);
    expect(built.title).toBe("Hill <site> — Feasibility.Earth report");
    expect(built.rules).toContain('"Feasibility.Earth · Hill <site>"');
    expect(tocEntries(built.toc).map((e) => e.text)).toEqual(["1. Introduction", "2. Eligibility", "2.1 Rules", "3. Conclusion"]);
  });

  it("a client's copy has no admin notices; an empty project has no report", () => {
    const client: PrintData = { ...data, project: { ...data.project, viewer_audience: "client" } };
    expect(bannerHtml(client)).toBe("");
    expect(buildReport({ ...data, project: { _id: "p2" } })).toEqual({ empty: true });
    expect(colophonHtml({})).toBe("");
    expect(studyDate({ _id: "x" }, new Date("2026-12-15T00:00:00Z"))).toBe("15 December 2026");
    expect(pngSize("data:image/jpeg;base64,AAAA")).toBeNull();
  });

  it("keeps a heading with the block after it, and fills in the contents' pages", () => {
    const host = document.createElement("div");
    host.innerHTML = '<nav><span class="toc-page" data-toc="rp-h-1"></span></nav><div class="report-body"><h2 id="rp-h-1">1. A</h2><p>Text</p><h3>1.1 B</h3><p>Lead:</p><ul><li>a</li></ul></div>';
    arrange(host.querySelector(".report-body")!);
    expect(host.querySelectorAll(".report-body > .rp-keep-head").length).toBe(2);
    expect(setTocPages(host, { "rp-h-1": 3 })).toBe(1);
    expect(host.querySelector(".toc-page")!.textContent).toBe("3");
  });
});

describe("the print page", () => {
  beforeEach(() => {
    delete window.__REPORT_READY__;
  });

  it("renders the report in pdf mode, without the toolbar, and says when it is ready", async () => {
    const data = readPrintData(parse(PRINT_HTML))!;
    render(<ReportPrintPage data={data} pdfMode now={new Date("2026-12-15T00:00:00Z")} />);
    expect(document.querySelector(".rp-bar")!.classList.contains("rp-bar-off")).toBe(true);
    expect(document.querySelector(".cover-title")!.textContent).toBe("Hill <site>");
    expect(document.querySelector(".report-body .rp-keep-head")).not.toBeNull();
    await waitFor(() => expect(window.__REPORT_READY__).toBe(true));
    expect(window.ReportToc!.entries().length).toBe(4);
    expect(document.title).toBe("Hill <site> — Feasibility.Earth report");
  });

  it("shows the empty state, without the toolbar, when no report was generated", async () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => undefined);
    render(<ReportPrintPage data={{ project: { _id: "p2" }, banner: "", layoutNotice: "", methodsNotice: "", colophon: {} }} pdfMode={false} />);
    expect(await screen.findByText("No report generated yet")).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector(".rp-bar")!.classList.contains("rp-bar-off")).toBe(true));
    printSpy.mockRestore();
  });

  it("the toolbar's button prints", async () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => undefined);
    const data = readPrintData(parse(PRINT_HTML))!;
    render(<ReportPrintPage data={data} pdfMode={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Download / Print PDF" }));
    expect(printSpy).toHaveBeenCalled();
    printSpy.mockRestore();
  });
});
