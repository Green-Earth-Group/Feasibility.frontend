/**
 * One project's page (ISO/IEC 27001:2022 A.5.15 access control, A.8.28 secure coding): the account's own project from
 * the API, someone else's or a deleted one as not found, a session that ended to sign-in and back, every result read
 * in the app (never the old page), and the report's PDF only through the API's short-lived link. GDPR Art. 5(1)(c): the contact shown is the project's own.
 */
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectView } from "./ProjectView";

const ID = "6b12c0609434c670b1286937";
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const PROJECT = {
  _id: ID,
  project_name: "Test Hills",
  project_type: "Reforestation",
  country: "Zambia",
  total_hectares: 274.67,
  full_name: "Jane Tester",
  email: "jane@example.org",
  is_project_eligible: true,
  eligibility_reasons: ["Average slope (3.57) is within acceptable limit (<30°)."],
  report_status: "Completed",
  analysis: [{ type: "Eligibility", status: "Completed", result: { eligibility_stats: { eligible_area_ha: 165.31, eligible_pct: 60.18 } } }],
};

function api(project: () => Response, extra: Record<string, () => Response> = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path === "/api/auth/me") return json(200, { success: true, data: { name: "Jay Client", initials: "JC", role: "Client" } });
    if (path === `/api/project/${ID}?view=status`) return project();
    const route = extra[path];
    if (route) return route();
    throw new Error(`unexpected ${path}`);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

/** A stand-in for the live socket: the test says when it is live and when the project changed. */
function fakeLive(initial: "live" | "down" | "off" = "down") {
  let handler: (why: "connected" | "changed" | "resync") => void = () => {};
  let onState: ((s: "live" | "down" | "off") => void) | undefined;
  const topics: string[] = [];
  const live = vi.fn((topic: string, h: typeof handler, s?: typeof onState) => {
    topics.push(topic);
    handler = h;
    onState = s;
    s?.(initial);
    return () => {};
  });
  return { live, topics, changed: () => act(() => handler("changed")), state: (s: "live" | "down" | "off") => act(() => onState?.(s)) };
}

const view = (fetcher: typeof fetch, opts: { pollMs?: number; safetyMs?: number; live?: ReturnType<typeof fakeLive> } = {}) =>
  render(
    <ProjectView
      id={ID}
      support="info@feasibility.earth"
      privacyUrl="https://www.feasibility.earth/privacy"
      fetcher={fetcher}
      pollMs={opts.pollMs}
      safetyMs={opts.safetyMs}
      live={(opts.live ?? fakeLive()).live}
    />,
  );

afterEach(() => vi.unstubAllGlobals());

describe("ProjectView", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("leads with the verdict, the key figures and the study", async () => {
    view(api(() => json(200, { success: true, data: PROJECT })));
    expect(await screen.findByRole("heading", { level: 1, name: /Test Hills/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "This land passes the pre-feasibility checks" })).toBeInTheDocument();
    expect(screen.getByText(/Met:/).parentElement).toHaveTextContent("Average slope (3.57°) is within acceptable limit (<30°).");
    const band = within(document.querySelector<HTMLElement>(".dash-band")!);
    const figure = (label: string) => band.getByText(label, { selector: "dt" }).parentElement;
    expect(figure("Total area")).toHaveTextContent("275 ha");
    expect(figure("Eligible for credits")).toHaveTextContent("165 ha");
    expect(screen.getByRole("tab", { name: /Analyses/ })).toHaveTextContent("1/7");
  });

  it("says which analyses failed, and never claims the report is unwritten when it only lacks a PDF", async () => {
    const types = ["Eligibility", "Topography", "LULC", "Soil", "CarbonSequestration"].map((type) => ({ type, status: "Completed" }));
    const analysis = [...types, { type: "Climatology", status: "Failed" }, { type: "Species", status: "Failed" }];
    view(api(() => json(200, { success: true, data: { ...PROJECT, analysis, report_status: "" } })));
    expect(await screen.findByText("Climate and Species did not finish.")).toBeInTheDocument();
    expect(screen.queryByText(/analyses are done/)).toBeNull();
    expect(screen.getByText("No PDF yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go to the report" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Write the report" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Open Climate" }));
    expect(window.location.hash).toBe("#analyses/Climatology");
  });

  it.each([
    ["Analysing", [{ type: "Eligibility", status: "Completed" }, { type: "Species", status: "Pending" }]],
    ["Not started", []],
  ])("shows the report as %s before there is anything to write", async (label, analysis) => {
    view(api(() => json(200, { success: true, data: { ...PROJECT, analysis, report_status: "" } })));
    await screen.findByRole("heading", { level: 1, name: /Test Hills/ });
    const band = within(document.querySelector<HTMLElement>(".dash-band")!);
    expect(band.getByText("Report", { selector: "dt" }).parentElement).toHaveTextContent(label);
  });

  it("never sends the client to the old page: no links into the backend's project view", async () => {
    view(api(() => json(200, { success: true, data: PROJECT })));
    await screen.findByRole("heading", { level: 1, name: /Test Hills/ });
    for (const name of ["Overview", "Analyses", "About"]) {
      await userEvent.click(screen.getByRole("tab", { name: new RegExp(name) }));
      const links = Array.from(document.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
      expect(links.filter((h) => h.includes("?view="))).toEqual([]);
    }
  });

  it("opens an analysis from the study list and shows its results in the page", async () => {
    view(api(() => json(200, { success: true, data: PROJECT })));
    await userEvent.click(await screen.findByRole("button", { name: /^Eligibility/ }));
    expect(screen.getByRole("tab", { name: /Analyses/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { level: 2, name: "Eligibility" })).toBeInTheDocument();
    expect(document.querySelector(".dash-detail .rs-results")).not.toBeNull();
    expect(window.location.hash).toBe("#analyses/Eligibility");
  });

  it("runs a failed analysis again in place", async () => {
    const failed = { ...PROJECT, analysis: [{ _id: "a1", type: "Soil", status: "Failed" }] };
    const retry = vi.fn(() => json(200, { success: true }));
    const fetcher = api(() => json(200, { success: true, data: failed }), { "/api/analysis/retry": retry });
    window.history.replaceState(null, "", `/project/${ID}#analyses/Soil`);
    view(fetcher);
    await userEvent.click(await screen.findByRole("button", { name: "Run it again" }));
    await waitFor(() => expect(retry).toHaveBeenCalled());
    const call = fetcher.mock.calls.find(([u]) => u === "/api/analysis/retry")!;
    expect(JSON.parse((call[1] as RequestInit).body as string)).toEqual({ analysis_id: "a1" });
  });

  it("keeps contact details on the About tab", async () => {
    view(api(() => json(200, { success: true, data: PROJECT })));
    await userEvent.click(await screen.findByRole("tab", { name: "About" }));
    expect(screen.getByText("Jane Tester")).toBeInTheDocument();
    expect(screen.getByText("jane@example.org")).toBeInTheDocument();
  });

  it("reads the report in the page and downloads the PDF through the API's link", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const full = { ...PROJECT, intro_report_md: "## Purpose\n\nThis study looks at **Test Hills**." };
    view(
      api(() => json(200, { success: true, data: PROJECT }), {
        [`/api/project/${ID}`]: () => json(200, { success: true, data: full }),
        [`/api/report/${ID}/pdf?download=1`]: () => json(200, { success: true, data: { url: "https://files.example/report.pdf" } }),
      }),
    );
    await userEvent.click(await screen.findByRole("tab", { name: "Report" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Introduction" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Feasibility report" })).toHaveTextContent("This study looks at Test Hills.");
    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://files.example/report.pdf"));
  });

  it("offers the PDF at the top right, from any tab, once the report is ready", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const { unmount } = view(api(() => json(200, { success: true, data: { ...PROJECT, report_status: "", report_pdf_key: null } })));
    await screen.findByRole("heading", { level: 1, name: /Test Hills/ });
    expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();
    unmount();

    view(api(() => json(200, { success: true, data: PROJECT }), { [`/api/report/${ID}/pdf?download=1`]: () => json(200, { success: true, data: { url: "https://files.example/r.pdf" } }) }));
    const button = await screen.findByRole("button", { name: "Download PDF" });
    expect(button.closest(".dash-head-row")).not.toBeNull();
    await userEvent.click(button);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://files.example/r.pdf"));
  });

  it.each([
    ["Failed", "Did not finish", "The latest report did not finish. You can write it again."],
    ["Generating", "Being written", "The report is being written. This page updates by itself."],
    ["Pending", "Waiting to start", "The report starts in a moment. This page updates by itself."],
  ])("does not call a report ready when its latest run is %s, and dates the earlier PDF", async (report_status, figure, next) => {
    const analysis = ["Topography", "Eligibility", "LULC", "Soil", "Species", "CarbonSequestration", "Climatology"].map((type) => ({ type, status: "Completed" }));
    view(api(() => json(200, { success: true, data: { ...PROJECT, analysis, report_status, report_pdf_key: "k", report_pdf_generated_at: "2026-10-13 19:16:44.312000" } })));
    expect(await screen.findByText(figure)).toBeInTheDocument();
    expect(screen.getByText(next)).toBeInTheDocument();
    expect(screen.queryByText("Ready")).toBeNull();
    expect(screen.queryByText("Your report is ready.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();
    expect(screen.getByRole("button", { name: /^Download PDF from 13 Oct/ })).toBeInTheDocument();
  });

  it("offers an earlier PDF without a date when the API sends none", async () => {
    view(api(() => json(200, { success: true, data: { ...PROJECT, report_status: "Failed", report_pdf_key: "k" } })));
    expect(await screen.findByRole("button", { name: "Download earlier PDF" })).toBeInTheDocument();
  });

  it("offers no PDF when a failed report never had one", async () => {
    view(api(() => json(200, { success: true, data: { ...PROJECT, report_status: "Failed", report_pdf_key: null } })));
    expect(await screen.findByText("Did not finish")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Download/ })).toBeNull();
  });

  it("stays on the page and says so when the PDF cannot be prepared", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const full = { ...PROJECT, intro_report_md: "Text." };
    view(
      api(() => json(200, { success: true, data: PROJECT }), {
        [`/api/project/${ID}`]: () => json(200, { success: true, data: full }),
        [`/api/report/${ID}/pdf?download=1`]: () => json(502, { detail: "Could not generate the report PDF" }),
      }),
    );
    await userEvent.click(await screen.findByRole("tab", { name: "Report" }));
    await userEvent.click(await screen.findByRole("button", { name: "Download PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't prepare the PDF");
    expect(assign).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });

  it("shows a project it may not see, or a deleted one, as not found", async () => {
    view(api(() => json(404, { success: false, code: "PROJECT_NOT_FOUND", msg: "Project not found." })));
    expect(await screen.findByRole("heading", { name: "Project not found" })).toBeInTheDocument();
  });

  it("sends a session that ended to sign-in and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api(() => json(401, { success: false, code: "NOT_AUTHENTICATED" })));
    await waitFor(() => expect(assign).toHaveBeenCalledWith(`/login?next=%2Fproject%2F${ID}`));
  });

  it("asks again while an analysis is running, and stops once all is settled", async () => {
    let calls = 0;
    const fetcher = api(() => {
      calls += 1;
      const running = calls < 2;
      return json(200, { success: true, data: { ...PROJECT, analysis: [{ type: "Eligibility", status: running ? "Pending" : "Completed" }] } });
    });
    view(fetcher, { pollMs: 20 });
    expect(await screen.findByText(/The analyses are running/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/The analyses are running/)).not.toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 80));
    expect(calls).toBe(2);
  });

  it("follows the project on the live socket and reads it again when told it changed", async () => {
    let calls = 0;
    const socket = fakeLive("live");
    const fetcher = api(() => {
      calls += 1;
      return json(200, { success: true, data: { ...PROJECT, analysis: [{ type: "Eligibility", status: calls < 2 ? "Pending" : "Completed" }] } });
    });
    view(fetcher, { pollMs: 20, safetyMs: 60_000, live: socket });
    expect(await screen.findByText(/The analyses are running/)).toBeInTheDocument();
    expect(socket.topics).toEqual([`project:${ID}`]);
    // Live: no 40-second polling, however long the work runs.
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
    await socket.changed();
    await waitFor(() => expect(screen.queryByText(/The analyses are running/)).not.toBeInTheDocument());
    expect(calls).toBe(2);
  });

  it("falls back to polling when the socket drops", async () => {
    let calls = 0;
    const socket = fakeLive("live");
    const fetcher = api(() => {
      calls += 1;
      return json(200, { success: true, data: { ...PROJECT, analysis: [{ type: "Eligibility", status: "Pending" }] } });
    });
    view(fetcher, { pollMs: 20, safetyMs: 60_000, live: socket });
    await screen.findByText(/The analyses are running/);
    await new Promise((r) => setTimeout(r, 60));
    expect(calls).toBe(1);
    await socket.state("down");
    await waitFor(() => expect(calls).toBeGreaterThanOrEqual(3));
  });
});
