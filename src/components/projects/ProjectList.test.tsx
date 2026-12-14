import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectListPage } from "@/components/pages/ProjectListPage";
import type { Identity } from "@/components/workspace/identity";
import { INITIAL, listQuery, loadList, paginate, sortBy, sorted } from "./projectList";

const admin: Identity = { name: "Test Admin", email: "admin@example.com", initials: "TA", role: "Admin", roleKey: "admin", canCreate: true, projectCount: "—" };
const LIST = {
  data: [
    { _id: "p1", project_name: "Hill site", project_type: "Afforestation", country: "Kenya", total_hectares: 1200, status: "done", company_name: "Example Ltd", created_at: "2026-12-03T10:00:00" },
    { _id: "p2", project_name: "Bay site", project_type: "Reforestation", country: "Peru", status: "running", created_at: "2026-12-01T10:00:00" },
  ],
  pagination: { total: 2, total_pages: 1 },
};
const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("the projects list logic", () => {
  it("asks for the page, sort and filters (not the size)", () => {
    expect(listQuery({ ...INITIAL, search: "hill", projectType: "Reforestation", projectSize: "x" })).toBe("page=1&limit=10&sort_field=created_at&sort_dir=desc&search=hill&project_type=Reforestation");
  });
  it("turns a column's direction, starts another ascending", () => {
    expect(sortBy(INITIAL, "created_at").sortDir).toBe("asc");
    expect(sortBy(INITIAL, "country")).toMatchObject({ sortField: "country", sortDir: "asc" });
    expect(sorted(LIST.data, "project_name", "asc").map((p) => p.project_name)).toEqual(["Bay site", "Hill site"]);
  });
  it("pages with ellipses past 7", () => {
    expect(paginate(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(paginate(5, 10)).toEqual([1, "…", 4, 5, 6, "…", 10]);
  });
  it("gives no stand-in projects when the list fails", async () => {
    expect(await loadList(INITIAL, answer({}, 500))).toBeNull();
  });
});

describe("ProjectListPage", () => {
  it("lists the projects and switches to the grid", async () => {
    const user = userEvent.setup();
    render(<ProjectListPage identity={admin} override={null} fetcher={answer(LIST)} />);
    expect(await screen.findByText("Example Ltd")).toBeInTheDocument();
    expect(screen.getByText("2 projects")).toBeInTheDocument();
    expect(document.getElementById("sbProjectCount")).toHaveTextContent("2");
    await user.click(screen.getByTitle("Grid view"));
    expect(document.getElementById("gridView")).toBeVisible();
    expect(document.getElementById("tableView")).not.toBeVisible();
  });
  it("says the list failed, with no made-up projects", async () => {
    render(<ProjectListPage identity={admin} override={null} fetcher={answer({}, 500)} />);
    expect((await screen.findAllByText("Unable to load projects. Please refresh or sign in again."))[0]).toHaveClass("pl-msg");
    expect(screen.queryByText(/Amazon Basin/)).toBeNull();
  });
  it("asks before deleting, then deletes", async () => {
    const user = userEvent.setup();
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "DELETE" ? {} : LIST))) as unknown as typeof fetch;
    render(<ProjectListPage identity={admin} override={null} fetcher={fetcher} />);
    await screen.findByText("Example Ltd");
    await user.click(screen.getAllByTitle("Delete")[0]);
    expect(document.getElementById("deleteModalOverlay")).toHaveClass("open");
    expect(document.getElementById("deleteProjectName")!.textContent).toMatch(/^".+ site"$/);
    await user.click(screen.getByRole("button", { name: "Delete Project" }));
    expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/project\/p\d$/), { method: "DELETE" });
    expect(document.getElementById("deleteModalOverlay")).not.toHaveClass("open");
  });
});
