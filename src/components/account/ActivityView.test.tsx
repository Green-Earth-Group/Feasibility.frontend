/**
 * /account/activity (FET-86; ISO/IEC 27001:2022 A.8.3, GDPR Art. 5(1)(e)): the account's own lines grouped by day,
 * paging back, an empty account, and a session that ended.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ActivityView } from "./ActivityView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ME = { name: "Jay Customer", initials: "JC", email: "jay@example.org", role: "Customer" };
const today = new Date();
const LINE = (id: string, at: Date, summary: string) => ({ id, at: at.toISOString(), action: "report_released", summary, ref: null });

function api(pages: Record<string, unknown>, status = 200) {
  const calls: string[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    calls.push(path);
    if (path === "/api/auth/me") return json(200, { success: true, data: ME });
    if (path.startsWith("/api/notifications")) return json(200, { items: [], unread: 0, topic: null });
    if (path.startsWith("/api/activity")) return json(status, pages[path] ?? { success: false });
    throw new Error(`unexpected ${path}`);
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

const view = (fetcher: typeof fetch) => render(<ActivityView role="customer" support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} />);

describe("ActivityView", () => {
  it("lists the account's activity by day and pages back", async () => {
    const older = new Date(today.getTime() - 40 * 86400000);
    const { fetcher, calls } = api({
      "/api/activity?limit=30": { items: [LINE("a1", today, "Report for FE-TEST0001 released")], next_before: today.toISOString() },
      [`/api/activity?limit=30&before=${encodeURIComponent(today.toISOString())}`]: { items: [LINE("a2", older, "Order FE-TEST0001 submitted")], next_before: null },
    });
    view(fetcher);
    expect(await screen.findByText("Report for FE-TEST0001 released")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Today" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show older" }));
    expect(await screen.findByText("Order FE-TEST0001 submitted")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show older" })).toBeNull();
    expect(calls.filter((c) => c.startsWith("/api/activity"))).toHaveLength(2);
    expect(screen.getByRole("link", { name: /Activity/ })).toHaveAttribute("aria-current", "page");
  });

  it("says so when there is nothing yet", async () => {
    view(api({ "/api/activity?limit=30": { items: [], next_before: null } }).fetcher);
    expect(await screen.findByText("No activity yet.")).toBeInTheDocument();
  });

  it("sends an ended session to sign in and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api({}, 401).fetcher);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Faccount%2Factivity"));
    vi.unstubAllGlobals();
  });
});
