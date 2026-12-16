import { render, screen, within } from "@testing-library/react";
import { StartClosedPage } from "@/components/pages/StartClosedPage";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fetchStartContext, readStartPage, servedHere, type OrderIntakeContext, type StartContext } from "@/lib/api/startContext";
import { OrderSteps } from "./OrderSteps";

const STEPS = ["Your project", "Choose your study", "Your details", "Pay", "Confirm your email"];

describe("OrderSteps", () => {
  it("marks done, current and upcoming steps as the original", () => {
    render(<OrderSteps steps={STEPS} current={3} />);
    const list = screen.getByRole("list", { name: "Order progress" });
    expect(list).toHaveClass("order-steps", "is-five");
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveClass("order-step", "is-done");
    expect(items[0]).toHaveTextContent("Step 1: Your project (done)");
    expect(items[0].querySelector(".order-step-dot svg")).not.toBeNull();
    expect(items[2]).toHaveClass("is-current");
    expect(items[2]).toHaveAttribute("aria-current", "step");
    expect(items[2].querySelector(".order-step-dot")).toHaveTextContent("3");
    expect(items[4]).not.toHaveClass("is-done");
    expect(items[4]).not.toHaveClass("is-current");
  });

  it("has no is-five with four steps", () => {
    render(<OrderSteps steps={STEPS.slice(0, 4)} current={1} />);
    expect(screen.getByRole("list")).not.toHaveClass("is-five");
  });
});

const closed = {
  orders_open: false,
  header_link: ["/login", "Already have an account?", "Sign in"],
  support: "info@feasibility.earth",
  rfp_url: "https://www.green.earth/projects/rfp",
  steps: [],
  step_current: 1,
  eyebrow: "",
  page_heading: "",
  lede: "",
  edit_title: "",
  part: "all",
} as unknown as OrderIntakeContext;

describe("StartClosedPage", () => {
  it("says orders open soon, with sign in, the marketing site and the RFP form", () => {
    const { container } = render(<StartClosedPage context={closed} />);
    expect(screen.getByRole("heading", { level: 1, name: "New orders open soon." })).toBeInTheDocument();
    expect(screen.getByText("Feasibility.Earth", { selector: ".fe-eyebrow" })).toBeInTheDocument();
    expect(container.querySelector(".fe-lede")).toBeNull();
    expect(container.querySelector('.fe-card.order-narrow[data-state="closed"]')).not.toBeNull();
    const signIns = screen.getAllByRole("link", { name: "Sign in" });
    expect(signIns.map((a) => a.className)).toEqual(["fe-btn-nav", "fe-btn fe-btn-primary"]);
    expect(screen.getByText("Already have an account?")).toHaveClass("fe-long");
    expect(screen.getByRole("link", { name: "Visit feasibility.earth" })).toHaveClass("fe-btn", "fe-btn-outline");
    expect(screen.getByRole("link", { name: "green.earth project form" })).toHaveAttribute("href", closed.rfp_url);
  });

  it("links the order and account stylesheets in the original order", () => {
    render(<StartClosedPage context={closed} />);
    const sheets = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.getAttribute("href"));
    expect(sheets).toEqual(["/static/css/fonts.css", "/static/css/brand.css", "/static/css/order.css"]);
  });
});

describe("start context", () => {
  const start = (page: StartContext["page"], open: boolean): StartContext => ({ page, context: { ...closed, orders_open: open } });

  it("serves only the closed order intake here", () => {
    expect(servedHere(start("order_intake", false))).toBe(true);
    expect(servedHere(start("order_intake", true))).toBe(false);
    expect(servedHere(start("submit_project", false))).toBe(true);
    expect(servedHere(start("submit_project", false), false, false)).toBe(false);
  });

  it("asks the backend's own GET / with the visitor's query and cookie, never cached", async () => {
    const html = readFileSync(join(__dirname, "__fixtures__/start-closed.html"), "utf8");
    const fetcher = vi.fn(async () => new Response(html, { status: 200 }));
    const got = await fetchStartContext("?study=x", "fe_order=abc", fetcher as unknown as typeof fetch);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/:\/\/[^/]+\/\?study=x$/);
    expect((init.headers as Record<string, string>).Cookie).toBe("fe_order=abc");
    expect(init.cache).toBe("no-store");
    expect(init.redirect).toBe("manual");
    expect(got.page).toBe("order_intake");
  });

  it("reads the closed page's values from its HTML", () => {
    const { page, context } = readStartPage(readFileSync(join(__dirname, "__fixtures__/start-closed.html"), "utf8"));
    expect(page).toBe("order_intake");
    expect(context.orders_open).toBe(false);
    expect(context.header_link).toEqual(["/login", "Already have an account?", "Sign in"]);
    expect(context.support).toBe("info@feasibility.earth");
    expect(context.rfp_url).toBe("https://www.green.earth/projects/rfp");
  });

  it("reads the free submission page as submit_project", () => {
    expect(readStartPage('<main><form id="submitForm"></form></main>').page).toBe("submit_project");
  });

  it("throws when the backend does not answer 200", async () => {
    const fetcher = vi.fn(async () => new Response("", { status: 404 }));
    await expect(fetchStartContext("", null, fetcher as unknown as typeof fetch)).rejects.toThrow(/404/);
  });
});
