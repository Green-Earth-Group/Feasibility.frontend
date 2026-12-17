/**
 * The sidebar is never hidden behind a button on a tablet or small laptop: from 641px to 1023px it is a rail of
 * icons (public/static/css/dashboard.css). There each entry's name is hidden, so every entry carries it as a tooltip
 * (title), and keeps it in the page for screen readers.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { DashboardShell } from "./DashboardShell";

vi.mock("@/components/dashboard/NotificationBell", () => ({ NotificationBell: () => null }));

const shell = () =>
  render(
    <DashboardShell menu="customer" current="/x" page="Test" account={{ name: "Test User", firstName: "Test", lastName: "User", email: "test.user@example.test", initials: "TU", role: "Test" }} support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy">
      <p>page</p>
    </DashboardShell>,
  );

describe("DashboardShell", () => {
  it("names every menu entry as a tooltip, the same as its accessible name", () => {
    shell();
    const side = screen.getByRole("complementary", { name: "Menu" });
    const entries = [...within(side).getAllByRole("link"), ...within(side).getAllByRole("button")].filter((e) => e.classList.contains("dash-nav-item"));
    expect(entries.length).toBeGreaterThan(4);
    for (const e of entries) expect(e).toHaveAttribute("title", e.textContent?.trim());
    expect(within(side).getByRole("link", { name: "Your orders" })).toHaveAttribute("title", "Your orders");
    for (const name of ["Your account", "Help and support", "Sign out"]) expect(within(side).getByTitle(name)).toBeInTheDocument();
    expect(within(side).getByTitle("Test User")).toBeInTheDocument();
  });

  it("keeps the sidebar as a rail of icons from 641px to 1023px, the menu button only on a phone", () => {
    const css = readFileSync(join(process.cwd(), "public/static/css/dashboard.css"), "utf8");
    const rail = css.slice(css.indexOf("@media (min-width: 641px) and (max-width: 1023px)"));
    expect(rail.length).toBeLessThan(css.length);
    const block = rail.slice(0, rail.indexOf("\n}\n"));
    expect(block).toMatch(/\.dash-side \{ transform: none;/);
    expect(block).toMatch(/\.dash-menu-btn, \.dash\.is-menu-open \.dash-scrim \{ display: none; \}/);
    expect(block).toMatch(/\.dash-nav-item > span \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\);/);
  });
});
