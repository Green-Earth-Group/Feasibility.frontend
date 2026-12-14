import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parse } from "node-html-parser";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AccountPage } from "@/components/pages/AccountPage";
import { fetchBackendPage, sitePath } from "@/lib/api/backendPage";
import { readAccount } from "./account";

const empty = readAccount(parse(readFileSync(join(__dirname, "__fixtures__/account-empty.html"), "utf8")));

// Two cards as templates/account.html renders them: one waiting for payment, one paid.
const CARDS = `
<p class="fe-header-cta"><a class="fe-btn-nav is-primary" href="/">Start a new study</a></p>
<p class="fe-lede account-who">Signed in as client@example.com · <button id="signOutBtn">Sign out</button></p>
<ul class="account-cards">
  <li class="fe-card account-card">
    <div class="account-card-main"><h2 class="account-card-title">Hill site</h2>
    <p class="account-card-meta">Eligibility Check · <span class="order-ref">FE-0001</span></p></div>
    <span class="order-chip is-warn">Waiting for payment</span>
    <div class="account-card-actions"><a class="fe-btn fe-btn-amber" href="/order/abc#study">Continue to payment</a></div>
  </li>
  <li class="fe-card account-card">
    <div class="account-card-main"><h2 class="account-card-title">River site</h2>
    <p class="account-card-meta">Full Feasibility Study · ordered 3 Dec 2026 · <span class="order-ref">FE-0002</span></p></div>
    <span class="order-chip is-ok">In progress</span>
    <div class="account-card-actions"><a class="fe-btn fe-btn-outline" href="/account/orders/def">View order<span class="fe-visually-hidden"> FE-0002</span></a></div>
  </li>
</ul>
<div class="account-footer-actions"><a class="fe-btn fe-btn-primary" href="/">Start a new study</a><a class="fe-btn fe-btn-outline" href="/dashboard">Go to your workspace</a></div>
<p class="order-note order-help">Need help? … <a href="mailto:info@feasibility.earth">info@feasibility.earth</a>.</p>`;
const withCards = readAccount(parse(CARDS));

describe("reading /account", () => {
  it("reads the empty page of a customer", () => {
    expect(empty).toMatchObject({ email: "local.tester@example.com", cards: [], isClient: false, support: "info@feasibility.earth" });
    expect(empty.cta).toEqual({ href: "/", text: undefined, label: "Start a new study", primary: true });
  });
  it("reads each card, and a client's workspace link", () => {
    expect(withCards.isClient).toBe(true);
    expect(withCards.cards).toEqual([
      { projectName: "Hill site", meta: "Eligibility Check", ref: "FE-0001", stageTone: "warn", stageLabel: "Waiting for payment", continueUrl: "/order/abc#study", url: "" },
      {
        projectName: "River site",
        meta: "Full Feasibility Study · ordered 3 Dec 2026",
        ref: "FE-0002",
        stageTone: "ok",
        stageLabel: "In progress",
        continueUrl: "",
        url: "/account/orders/def",
      },
    ]);
  });
});

describe("AccountPage", () => {
  it("says no orders yet, with Start a study", () => {
    render(<AccountPage view={empty} />);
    expect(screen.getByRole("heading", { level: 1, name: "Your orders." })).toBeInTheDocument();
    expect(screen.getByText(/Signed in as local.tester@example.com/)).toHaveClass("fe-lede", "account-who");
    expect(screen.getByRole("heading", { name: "No orders yet." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start a study" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("link", { name: "Go to your workspace" })).toBeNull();
  });

  it("lists the cards: payment to continue, or the order to view", () => {
    render(<AccountPage view={withCards} />);
    expect(screen.getByRole("link", { name: "Continue to payment" })).toHaveAttribute("href", "/order/abc#study");
    expect(screen.getByRole("link", { name: /^View order\s*FE-0002$/ })).toHaveAttribute("href", "/account/orders/def");
    expect(screen.getByText("Waiting for payment")).toHaveClass("order-chip", "is-warn");
    expect(screen.getByRole("link", { name: "Go to your workspace" })).toHaveAttribute("href", "/dashboard");
  });

  it("signs out, forgetting every kept order answer", async () => {
    const user = userEvent.setup();
    localStorage.setItem("fe_intake_draft_v1", "{}");
    localStorage.setItem("fe_intake_draft_v1:details:o1", "{}");
    localStorage.setItem("other", "x");
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const fetcher = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    render(<AccountPage view={empty} />);
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(localStorage.getItem("fe_intake_draft_v1")).toBeNull();
    expect(localStorage.getItem("fe_intake_draft_v1:details:o1")).toBeNull();
    expect(localStorage.getItem("other")).toBe("x");
    expect(fetcher).toHaveBeenCalledWith("/api/auth/logout", expect.objectContaining({ method: "POST" }));
    expect(assign).toHaveBeenCalledWith("/login?notice=signed_out");
    vi.unstubAllGlobals();
  });
});

describe("backend pages", () => {
  it("pass on only this site's redirects", async () => {
    expect(sitePath("/login?next=%2Faccount")).toBe("/login?next=%2Faccount");
    expect(sitePath("http://localhost:8000/admin/orders")).toBe("/admin/orders");
    expect(sitePath("https://evil.example/x")).toBe("");
    const fetcher = vi.fn(async () => new Response(null, { status: 302, headers: { Location: "/login?next=%2Faccount" } }));
    const page = await fetchBackendPage("/account", "c=1", fetcher as unknown as typeof fetch);
    expect(page.location).toBe("/login?next=%2Faccount");
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.redirect).toBe("manual");
    expect((init.headers as Record<string, string>).Cookie).toBe("c=1");
  });
});
