import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReportsPage } from "@/components/pages/ReportsPage";
import type { Identity } from "@/components/workspace/identity";
import { bucket, carbon, generated, listQuery, range, readList } from "./reports";

const identity: Identity = { name: "Test Admin", email: "admin@example.com", initials: "TA", role: "Admin", roleKey: "admin", canCreate: true, projectCount: "2" };

const LIST = {
  data: [
    { _id: "p1", project_name: "Hill site", country: "Kenya", project_type: "Reforestation", eligible_area_ha: 6000, carbon_mtco2e: 1.234, report_status: "Completed", generated_at: "2026-12-03T10:00:00" },
    { _id: "p2", project_name: "", country: null, project_type: "Afforestation", report_status: "Failed" },
  ],
  counts: { all: 2, Completed: 1, Failed: 1 },
  pagination: { page: 1, page_size: 20, total: 2, pages: 1 },
};
const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("the reports logic", () => {
  it("buckets statuses, formats values and builds the query", () => {
    expect([bucket("Pending"), bucket("Completed"), bucket(null)]).toEqual(["Generating", "Completed", "Not generated"]);
    expect(carbon(1.234)).toBe("1.23 MtCO₂e");
    expect(generated("None")).toBe("—");
    expect(generated("2026-12-03T10:00:00")).toBe("Dec 3, 2026");
    expect(listQuery(2, "  kenya ", "Failed")).toBe("page=2&q=kenya&status=Failed");
    expect(listQuery(1, "", "all")).toBe("page=1");
    expect(range({ page: 2, page_size: 20, total: 45, pages: 3 })).toBe("21–40 of 45");
    expect(readList({ data: [] }).pagination).toEqual({ page: 1, page_size: 0, total: 0, pages: 1 });
  });
});

describe("ReportsPage", () => {
  it("lists the reports with their action and counts", async () => {
    render(<ReportsPage identity={identity} fetcher={answer(LIST)} />);
    expect(await screen.findByText("Hill site")).toBeInTheDocument();
    expect(screen.getByText("Untitled")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download" })).toHaveClass("rp-btn", "primary");
    expect(screen.getByRole("button", { name: "Regenerate" })).toHaveClass("retry");
    expect(screen.getByRole("button", { name: "Completed 1" })).toBeInTheDocument();
    expect(document.getElementById("rpPager")).not.toBeVisible();
  });
  it("filters by status from the server", async () => {
    const user = userEvent.setup();
    const fetcher = answer(LIST);
    render(<ReportsPage identity={identity} fetcher={fetcher} />);
    await user.click(await screen.findByRole("button", { name: "Failed 1" }));
    await waitFor(() => expect(fetcher).toHaveBeenLastCalledWith("/api/report/list?page=1&status=Failed", expect.anything()));
  });
  it("says when nothing is found, or the list fails", async () => {
    const { unmount } = render(<ReportsPage identity={identity} fetcher={answer({ ...LIST, data: [] })} />);
    expect(await screen.findByText("No reports found")).toBeInTheDocument();
    unmount();
    render(<ReportsPage identity={identity} fetcher={answer({}, 500)} />);
    expect(await screen.findByText(/Unable to load reports/)).toHaveClass("rp-msg");
  });
});
