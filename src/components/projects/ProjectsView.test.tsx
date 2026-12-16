/**
 * The client's projects list (ISO/IEC 27001:2022 A.5.15 access control, A.8.28 secure coding): the account's own
 * projects from the API, filtered and paged; a delete only after the visitor confirms it, in the page; a session that
 * ended goes to sign-in and comes back with its filters. GDPR Art. 5(1)(c): rows show project data only.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectsView } from "./ProjectsView";
import { DEFAULT_QUERY } from "@/lib/projects";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const ROWS = [
  {
    _id: "p1", project_name: "Zambia Reforestation", project_type: "Reforestation", country: "Zambia", total_hectares: 274.67, status: "done",
    created_at: "2026-12-01 09:14:00", steps: { Eligibility: "done", LULC: "done", Topography: "done", Soil: "done", Climatology: "done", Species: "done", CarbonSequestration: "done" },
    eligible_ha: 165.4, eligible_pct: 60.2, carbon_tco2e: 41700,
  },
  { _id: "p2", project_name: "Kenya Agroforestry", project_type: "Agroforestry", country: "Kenya", total_hectares: 12, status: "pending", created_at: "2026-12-10 10:00:00", steps: {}, eligible_ha: null, eligible_pct: null, carbon_tco2e: null },
];
const ME = { name: "Jay Ndungu", initials: "JN", email: "jay@example.org", role: "Client" };
const LIST = "/api/project/list?page=1&limit=20&sort_field=created_at&sort_dir=desc";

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

const page = (rows: unknown[], total = rows.length, pages = 1, p = 1) =>
  json(200, { success: true, data: rows, pagination: { page: p, limit: 20, total, total_pages: pages } });

const view = (fetcher: typeof fetch, initialQuery = DEFAULT_QUERY) =>
  render(<ProjectsView support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} initialQuery={initialQuery} searchDelay={0} />);

const calls = (fetcher: ReturnType<typeof vi.fn>) => fetcher.mock.calls.map(([input, init]) => `${(init as RequestInit | undefined)?.method ?? "GET"} ${String(input)}`);

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("ProjectsView", () => {
  it("lists each project with its eligibility, carbon, study progress and report", async () => {
    view(api((path) => (path === LIST ? page(ROWS) : undefined)));
    const zambia = (await screen.findByRole("link", { name: "Zambia Reforestation" })).closest("tr")!;
    expect(zambia).toHaveTextContent("Reforestation · Zambia · 1 Dec 2026");
    expect(zambia).toHaveTextContent("60.2%");
    expect(zambia).toHaveTextContent("41.7k t");
    expect(zambia).toHaveTextContent("7/7");
    expect(zambia).toHaveTextContent("Report ready");
    expect(screen.getByRole("link", { name: "Zambia Reforestation" })).toHaveAttribute("href", "/project/p1");
    expect(screen.getByText("Kenya Agroforestry").closest("tr")).toHaveTextContent("Pending");
    expect(screen.getByText("2 projects")).toBeInTheDocument();
  });

  it("links New project to its own page", async () => {
    view(api((path) => (path === LIST ? page(ROWS) : undefined)));
    await screen.findByText("2 projects");
    expect(screen.getByRole("link", { name: "New project" })).toHaveAttribute("href", "/projects/new");
  });

  it("searches by name once typing pauses, and keeps the search in the address", async () => {
    const fetcher = api((path) => (path.includes("search=hill") ? page([ROWS[1]], 1) : path === LIST ? page(ROWS) : undefined));
    view(fetcher);
    await screen.findByText("2 projects");
    await userEvent.type(screen.getByRole("searchbox", { name: "Search by project name" }), "hill");
    expect(await screen.findByText("1 project found")).toBeInTheDocument();
    expect(calls(fetcher)).toContain("GET /api/project/list?page=1&limit=20&sort_field=created_at&sort_dir=desc&search=hill");
    expect(window.location.search).toBe("?q=hill");
  });

  it("filters by type and changes the order", async () => {
    const fetcher = api((path) => (path.startsWith("/api/project/list") ? page(ROWS) : undefined));
    view(fetcher);
    await screen.findByText("2 projects");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Type" }), "Agroforestry");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Order" }), "Largest area");
    await waitFor(() =>
      expect(calls(fetcher)).toContain("GET /api/project/list?page=1&limit=20&sort_field=total_hectares&sort_dir=desc&project_type=Agroforestry"),
    );
  });

  it("pages through the projects", async () => {
    const fetcher = api((path) =>
      path.includes("page=2") ? page([ROWS[1]], 21, 2, 2) : path.startsWith("/api/project/list") ? page([ROWS[0]], 21, 2, 1) : undefined,
    );
    view(fetcher);
    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByText("Kenya Agroforestry")).toBeInTheDocument();
  });

  it("deletes a project only after the visitor confirms it", async () => {
    let deleted = false;
    const fetcher = api((path, init) => {
      if (init?.method === "DELETE" && path === "/api/project/p2") {
        deleted = true;
        return json(200, { success: true });
      }
      if (path === LIST) return page(deleted ? [ROWS[0]] : ROWS);
      return undefined;
    });
    view(fetcher);
    await userEvent.click(await screen.findByRole("button", { name: "Delete Kenya Agroforestry" }));
    const dialog = screen.getByRole("alertdialog", { name: "Delete Kenya Agroforestry?" });
    expect(calls(fetcher).some((c) => c.startsWith("DELETE"))).toBe(false);

    await userEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(calls(fetcher).some((c) => c.startsWith("DELETE"))).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Delete Kenya Agroforestry" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete project" }));
    await waitFor(() => expect(screen.queryByText("Kenya Agroforestry")).not.toBeInTheDocument());
    expect(calls(fetcher)).toContain("DELETE /api/project/p2");
    expect(screen.getByRole("status")).toHaveTextContent("Kenya Agroforestry was deleted.");
  });

  it("keeps the dialog open and says so when the delete fails", async () => {
    const fetcher = api((path, init) =>
      init?.method === "DELETE" ? json(500, { success: false, code: "INTERNAL", msg: "x" }) : path === LIST ? page(ROWS) : undefined,
    );
    view(fetcher);
    await userEvent.click(await screen.findByRole("button", { name: "Delete Zambia Reforestation" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete project" }));
    expect(await screen.findByText(/couldn't delete it/)).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("invites a first project when there are none, and offers to clear filters that match nothing", async () => {
    const { unmount } = view(api((path) => (path === LIST ? page([]) : undefined)));
    expect(await screen.findByRole("heading", { name: "No projects yet" })).toBeInTheDocument();
    unmount();
    view(api((path) => (path.startsWith("/api/project/list") ? page([]) : undefined)), { ...DEFAULT_QUERY, type: "Agroforestry" });
    expect(await screen.findByRole("heading", { name: "No projects match" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear the filters" })).toBeInTheDocument();
  });

  it("offers to try again when the list cannot load", async () => {
    let fail = true;
    view(api((path) => (path === LIST ? (fail ? json(500, { success: false }) : page(ROWS)) : undefined)));
    await screen.findByRole("alert");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Zambia Reforestation")).toBeInTheDocument();
  });

  it("sends a session that ended to sign-in, coming back with its filters", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api((path) => (path.startsWith("/api/project/list") ? json(401, { success: false, code: "NOT_AUTHENTICATED" }) : undefined)), { ...DEFAULT_QUERY, search: "hill" });
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Fprojects-list%3Fq%3Dhill"));
  });
});
