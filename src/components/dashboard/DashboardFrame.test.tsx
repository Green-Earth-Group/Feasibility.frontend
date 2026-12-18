/**
 * FET-88: the signed-in pages share one frame (app/(app)/layout.tsx). Moving from one page to another keeps the
 * sidebar on screen, the same element, with the account's name and role in it, asked once; only the page area changes.
 * ISO/IEC 27001:2022 A.8.28 secure coding. GDPR Art. 5(1)(c): the frame shows only the signed-in account's own name
 * and role, as before.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { DashboardFrame, DashboardShell, PageLoading, currentFor, forgetAccount } from "./DashboardShell";

vi.mock("@/components/dashboard/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/dashboard") }));

const ME = { name: "Jay Ndungu", first_name: "Jay", last_name: "Ndungu", initials: "JN", email: "jay.ndungu@example.test", role: "Client", role_key: "client" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  forgetAccount();
  fetchMock = vi.fn(async (url: string) => (String(url).endsWith("/api/auth/me") ? json(200, { success: true, data: ME }) : json(404, {})));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const meCalls = () => fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/api/auth/me")).length;

function Page({ current, page }: { current: string; page: string }) {
  return (
    <DashboardShell current={current} page={page} account={null} support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy">
      <p>{page} content</p>
    </DashboardShell>
  );
}

const frame = (children: React.ReactNode, menu: "client" | "customer" = "client") => (
  <DashboardFrame menu={menu} support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy">
    {children}
  </DashboardFrame>
);

describe("DashboardFrame", () => {
  it("keeps the same sidebar, with the account in it, when the page changes; asks for the account once", async () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard");
    const view = render(frame(<Page current="/dashboard" page="Overview" />));
    const side = screen.getByRole("complementary", { name: "Menu" });
    await waitFor(() => expect(within(side).getByText("Jay Ndungu")).toBeInTheDocument());
    expect(within(side).getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");

    vi.mocked(usePathname).mockReturnValue("/account/activity");
    view.rerender(frame(<Page current="/account/activity" page="Activity" />));

    expect(screen.getByText("Activity content")).toBeInTheDocument();
    expect(screen.queryByText("Overview content")).not.toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Menu" })).toBe(side);
    expect(within(side).getByText("Jay Ndungu")).toBeInTheDocument();
    expect(within(side).getByRole("link", { name: "Activity" })).toHaveAttribute("aria-current", "page");
    expect(within(side).getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current");
    expect(screen.getAllByRole("complementary", { name: "Menu" })).toHaveLength(1);
    expect(meCalls()).toBe(1);
  });

  it("shows the account at once on a page opened later in the same visit", async () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard");
    const first = render(frame(<Page current="/dashboard" page="Overview" />));
    await waitFor(() => expect(screen.getAllByText("Jay Ndungu").length).toBeGreaterThan(0));
    first.unmount();
    render(frame(<Page current="/dashboard" page="Overview" />));
    expect(within(screen.getByRole("complementary", { name: "Menu" })).getByText("Jay Ndungu")).toBeInTheDocument();
    expect(meCalls()).toBe(1);
  });

  it("draws one top bar and one page area in the frame, and the trail names the page", () => {
    render(frame(<Page current="/dashboard" page="Overview" />));
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(within(screen.getByRole("navigation", { name: "You are here" })).getByText("Overview")).toHaveAttribute("aria-current", "page");
  });

  it("draws a customer's menu for a customer", () => {
    vi.mocked(usePathname).mockReturnValue("/account");
    render(frame(<Page current="/account" page="Overview" />, "customer"));
    const side = screen.getByRole("complementary", { name: "Menu" });
    expect(within(side).getByRole("link", { name: "Reports" })).toHaveAttribute("href", "/account/reports");
    expect(within(side).queryByRole("link", { name: "All projects" })).not.toBeInTheDocument();
  });

  it("keeps the frame and shows a placeholder while the next page loads", () => {
    render(frame(<PageLoading />));
    expect(screen.getByRole("complementary", { name: "Menu" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Loading the page…");
  });

  it("works out the lit entry from the address before the page says", () => {
    expect(currentFor("/dashboard", "client")).toBe("/dashboard");
    expect(currentFor("/account/orders/6b2303e393445e4943229991", "client")).toBe("/account/orders");
    expect(currentFor("/account/orders/6b2303e393445e4943229991/results", "customer")).toBe("/account/orders");
    expect(currentFor("/project/6b2303e393445e4943229991", "client")).toBe("/projects-list");
    expect(currentFor("/account/settings", "customer")).toBe("/account/settings");
    expect(currentFor("/somewhere", "client")).toBe("");
  });
});
