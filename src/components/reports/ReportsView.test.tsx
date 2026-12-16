/**
 * The feasibility reports list (ISO/IEC 27001:2022 A.5.15 access control, A.8.3 information access restriction):
 * the account's own reports from the API, filtered and paged; a PDF only through the API's checked, short-lived link;
 * a session that ended goes to sign-in and comes back with its filters. GDPR Art. 5(1)(c): rows show project data only.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReportsView } from "./ReportsView";
import { DEFAULT_REPORT_QUERY } from "@/lib/reports";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const ROWS = [
  { _id: "p1", project_name: "Test Hills", country: "Kenya", project_type: "Reforestation", eligible_area_ha: 80.4, carbon_mtco2e: 0.0417, report_status: "Completed", generated_at: "2026-12-01 09:14:00" },
  { _id: "p2", project_name: "Test Valley", country: "Ghana", project_type: "Agroforestry", eligible_area_ha: null, carbon_mtco2e: null, report_status: "Generating", generated_at: null },
  { _id: "p3", project_name: "Test Ridge", country: "Peru", project_type: "Afforestation", eligible_area_ha: 12, carbon_mtco2e: 0.002, report_status: "Failed", generated_at: null },
  { _id: "p4", project_name: "Test Plain", country: "Chile", project_type: "Reforestation", eligible_area_ha: null, carbon_mtco2e: null, report_status: "Not generated", generated_at: null },
];
const COUNTS = { all: 4, Completed: 1, Generating: 1, Failed: 1, "Not generated": 1 };
const ME = { name: "Test User", initials: "TU", email: "tester@example.org", role: "Client" };
const LIST = "/api/report/list?page=1&page_size=20";

type Handler = (path: string, init?: RequestInit) => Response | undefined;

function api(handler: Handler) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path === "/api/auth/me") return json(200, { success: true, data: ME });
    const answer = handler(path, init);
    if (!answer) throw new Error(`unexpected ${init?.method ?? "GET"} ${path}`);
    return answer;
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const page = (rows: unknown[], { total = rows.length, pages = 1, p = 1, counts = COUNTS } = {}) =>
  json(200, { success: true, data: rows, pagination: { page: p, page_size: 20, total, pages }, counts });

const view = (fetcher: typeof fetch, initialQuery = DEFAULT_REPORT_QUERY) =>
  render(<ReportsView support="info@example.org" privacyUrl="https://example.org/privacy" fetcher={fetcher} initialQuery={initialQuery} searchDelay={0} />);

const calls = (fetcher: ReturnType<typeof vi.fn>) => fetcher.mock.calls.map(([input]) => String(input));

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("ReportsView", () => {
  it("lists each project's report with its figures, status and next step", async () => {
    view(api((path) => (path === LIST ? page(ROWS) : undefined)));
    const hills = (await screen.findByRole("link", { name: "Test Hills" })).closest("tr")!;
    expect(hills).toHaveTextContent("Reforestation · Kenya");
    expect(hills).toHaveTextContent("80 ha");
    expect(hills).toHaveTextContent("41.7k t");
    expect(hills).toHaveTextContent("Ready");
    expect(hills).toHaveTextContent("1 Dec 2026");
    expect(screen.getByRole("button", { name: "Download the PDF of Test Hills" })).toBeInTheDocument();
    expect(screen.getByText("Test Valley").closest("tr")).toHaveTextContent("Being written…");
    expect(screen.getByRole("link", { name: "Try again: the report of Test Ridge" })).toHaveAttribute("href", "/project/p3");
    expect(screen.getByRole("link", { name: "Generate: the report of Test Plain" })).toHaveAttribute("href", "/project/p4");
    expect(screen.getByText("1 of 4 reports ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Failed/ })).toHaveTextContent("1");
  });

  it("downloads a ready report through the API's link only", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const fetcher = api((path) => {
      if (path === LIST) return page(ROWS);
      if (path === "/api/report/p1/pdf?download=1") return json(200, { success: true, data: { url: "https://bucket.example.org/report.pdf?sig=test" } });
      return undefined;
    });
    view(fetcher);
    await userEvent.click(await screen.findByRole("button", { name: "Download the PDF of Test Hills" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://bucket.example.org/report.pdf?sig=test"));
  });

  it("says when a PDF is not ready yet, in its row", async () => {
    view(api((path) => (path === LIST ? page(ROWS) : path.startsWith("/api/report/p1/pdf") ? json(409, { success: false, code: "REPORT_NOT_READY" }) : undefined)));
    await userEvent.click(await screen.findByRole("button", { name: "Download the PDF of Test Hills" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The PDF isn't ready yet");
  });

  it("filters by status and search, and keeps them in the address", async () => {
    const fetcher = api((path) => (path.startsWith("/api/report/list") ? page(path.includes("status=Failed") ? [ROWS[2]] : ROWS) : undefined));
    view(fetcher);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Failed/ }));
    expect(await screen.findByRole("button", { name: /Failed/ })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(screen.queryByText("Test Hills")).not.toBeInTheDocument());
    await user.type(screen.getByRole("searchbox"), "peru");
    await waitFor(() => expect(calls(fetcher)).toContain("/api/report/list?page=1&page_size=20&q=peru&status=Failed"));
    expect(window.location.search).toBe("?q=peru&status=Failed");
  });

  it("offers to clear filters that match nothing", async () => {
    const fetcher = api((path) => (path.startsWith("/api/report/list") ? page(path.includes("q=") ? [] : ROWS) : undefined));
    view(fetcher, { ...DEFAULT_REPORT_QUERY, search: "nothing" });
    await userEvent.click(await screen.findByRole("button", { name: "Clear the filters" }));
    expect(await screen.findByText("Test Hills")).toBeInTheDocument();
  });

  it("pages through", async () => {
    const fetcher = api((path) => (path.startsWith("/api/report/list") ? page(ROWS, { total: 24, pages: 2, p: path.includes("page=2") ? 2 : 1 }) : undefined));
    view(fetcher);
    expect(await screen.findByText("1–4 of 24")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(calls(fetcher)).toContain("/api/report/list?page=2&page_size=20"));
  });

  it("sends an ended session to sign-in and back with its filters", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api((path) => (path.startsWith("/api/report/list") ? json(401, { success: false, code: "NOT_AUTHENTICATED" }) : undefined)), { ...DEFAULT_REPORT_QUERY, status: "Completed" });
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Freports%3Fstatus%3DCompleted"));
  });

  it("says when the list does not load, and tries again", async () => {
    let fail = true;
    view(api((path) => (path === LIST ? (fail ? json(500, {}) : page(ROWS)) : undefined)));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load your reports");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Test Hills")).toBeInTheDocument();
  });

  it("invites a first project when there are none", async () => {
    view(api((path) => (path === LIST ? page([], { counts: { all: 0, Completed: 0, Generating: 0, Failed: 0, "Not generated": 0 } }) : undefined)));
    expect(await screen.findByRole("heading", { name: "No reports yet" })).toBeInTheDocument();
    expect(screen.getByText("No projects yet")).toBeInTheDocument();
  });
});
