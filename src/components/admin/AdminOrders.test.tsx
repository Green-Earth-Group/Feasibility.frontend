import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parse } from "node-html-parser";
import { AdminLeadPage } from "@/components/pages/AdminLeadPage";
import { AdminOrderPage } from "@/components/pages/AdminOrderPage";
import { AdminOrdersPage } from "@/components/pages/AdminOrdersPage";
import { AdminReviewsPage } from "@/components/pages/AdminReviewsPage";
import { readOrderAdmin } from "@/components/project/panels/read";
import type { Identity } from "@/components/workspace/identity";
import { readAdminLead, readAdminOrderHead, readAdminOrders, readAdminReviews } from "./read";

// Made-up pages in the shape the backend's admin templates render (fake data only).
const identity: Identity = { name: "Test Admin", email: "admin@example.com", initials: "TA", role: "Admin", roleKey: "admin", canCreate: true, projectCount: "3" };

const tabs = (current: string) => `<nav class="ao-tabs" aria-label="Order lists">
${[["attention", "Needs attention"], ["ready", "Ready for review"], ["leads", "Not supported / clarify"], ["kept", "Kept leads"]]
  .map(([k, l]) => `<a class="ao-tab" href="/admin/orders?tab=${k}"${k === current ? ' aria-current="page"' : ""}>${l}</a>`)
  .join("\n")}
<a class="ao-tab" href="/admin/reviews">Reviews</a></nav>`;

const ORDERS = `<div class="ao-content">${tabs("ready")}
<div class="ao-table-wrap"><table class="ao-table"><thead><tr><th scope="col">Order</th><th scope="col">Study</th></tr></thead><tbody>
<tr>
  <td><strong><a href="/admin/orders/o1">FE-TEST-1</a></strong><br />1 Dec 2026</td>
  <td>Full Feasibility Study</td><td>€ 1,000.00</td><td>Example Org</td><td>Kenya</td>
  <td>Paid<br />Ready for review</td><td>done</td><td>yes</td>
  <td class="ao-overdue">5 Dec 2026 (overdue)</td>
  <td class="ao-links">
    <a href="/admin/orders/o1">Order</a>
    <a href="/project/p1">Project</a>
    <a href="/admin/orders/o1/review">Review</a>
    <a href="https://dashboard.stripe.com/test/payments/pi_fake" target="_blank" rel="noopener">Payment</a>
  </td>
</tr></tbody></table></div></div>`;

const LEADS = `${tabs("leads")}<p class="ao-note" id="aoTabNote">Open orders the method check stopped.</p>
<div class="ao-table-wrap"><table class="ao-table"><thead><tr><th scope="col">Order</th><th scope="col">Declared type</th></tr></thead><tbody>
<tr><td><strong><a href="/admin/orders/o2">FE-TEST-2</a></strong><br />2 Dec 2026</td><td>REDD+</td>
<td>Not supported<br /><span class="ao-detail">Forest on the land</span></td><td>Peru</td><td class="ao-nowrap">40 ha</td><td>Fake Ltd</td>
<td>Jane Doe<br /><span class="ao-detail">jane@example.com</span></td><td class="ao-nowrap">9 Dec 2026</td>
<td class="ao-links"><a href="/admin/orders/o2">Order</a></td></tr></tbody></table></div>`;

const KEPT = `${tabs("kept")}<div class="ao-table-wrap"><table class="ao-table"><thead><tr><th scope="col">Lead</th><th scope="col">Project</th></tr></thead><tbody>
<tr><td><strong><a href="/admin/leads/l1">FE-LEAD-1</a></strong><br />3 Dec 2026<br /><span class="ao-returning">Returning</span></td>
<td>Hill site<br /><span class="ao-detail">Reforestation</span></td><td>Clarify</td><td>Ghana</td><td class="ao-nowrap">12 ha</td><td>Fake Co</td>
<td>John Roe</td><td>Order deleted</td></tr></tbody></table></div>`;

const EMPTY = `${tabs("kept")}<div class="ao-table-wrap"><p class="ao-empty">No leads kept yet.</p></div>`;

const REVIEWS = `<div class="ao-content"><nav class="ao-tabs"></nav>
<h2 class="ao-heading" id="aoOrdersTitle">Customer orders ready for review</h2>
<div class="ao-table-wrap"><p class="ao-empty">No order is waiting for review.</p></div>
<h2 class="ao-heading" id="aoRfpTitle">RFP reports, internal approval</h2>
<p class="ao-note">An RFP report is approved inside Green Earth only. Nothing is sent to the submitter.</p>
<div class="ao-table-wrap"><table class="ao-table"><tbody>
<tr><td><strong>River &amp; Hill</strong><br />13 Oct 2026</td><td>Cameroon</td><td class="ao-nowrap">5 ha</td>
<td>Changed since approval<br /><span class="ao-detail">2 need a decision</span></td><td>2</td>
<td class="ao-links"><a href="/admin/projects/p9/review">Review</a> <a href="/project/p9">Project</a></td></tr>
</tbody></table></div></div>`;

const ORDER = `<div class="topbar-left"><h1>Order FE-TEST-1</h1></div>
<div class="ao-content"><p class="ao-order-links"><a href="/admin/orders">All orders</a> · No project yet</p>
<section class="oa-panel" id="orderAdmin" aria-labelledby="oaTitle" data-order-id="o1" data-ref="FE-TEST-1" data-emails-on="0" data-pdf-etag="">
  <div class="oa-head"><h2 id="oaTitle">Customer order <span class="oa-ref">FE-TEST-1</span></h2><span class="oa-chip oa-chip-review">Paid · In review</span></div>
  <div class="oa-grid"><dl class="oa-facts"><dt>Study</dt><dd>Standard study</dd></dl></div>
  <div class="oa-area">Area 10 ha</div>
  <div class="oa-release"><h3>Release</h3><p>Not released.</p><div class="oa-checklist"><ul><li>Read it</li></ul></div>
    <div class="oa-actions"><button type="button" class="btn-outline" data-oa-action="retry-fulfilment">Retry fulfilment</button></div></div>
  <div class="oa-more"><h3>Order fixes</h3></div>
  <p class="oa-status" id="oaStatus" role="status" aria-live="polite"></p>
</section></div>`;

const lead = (later: boolean, earlier: boolean) => `<div class="ao-content">
<p class="ao-order-links"><a href="/admin/orders?tab=kept">All kept leads</a> · The draft was deleted; the lead stays</p>
<section class="oa-panel" id="leadAdmin" aria-labelledby="leadTitle" data-lead-id="l1" data-ref="FE-LEAD-1">
  <div class="oa-head"><h2 id="leadTitle">Lead <span class="oa-ref">FE-LEAD-1</span></h2><span class="oa-chip">Clarify</span></div>
  <div class="oa-grid">
    <dl class="oa-facts"><dt>Contact</dt><dd>John Roe</dd><dt>Email</dt><dd>john@example.com</dd></dl>
    <dl class="oa-facts"><dt>Described as</dt><dd class="oa-lead-description">Trees on old pasture</dd></dl>
  </div>
  <section class="oa-submissions" aria-labelledby="leadEarlierTitle">
    <h3 id="leadEarlierTitle">Earlier submissions from this contact</h3>
    ${earlier ? `<ul class="oa-earlier"><li><a href="/admin/leads/l0">FE-LEAD-0</a> · 1 Nov 2026 · Old site · Eligible · Kept</li></ul>` : `<p class="oa-note">None: this is the first submission from this contact.</p>`}
    ${later ? `<h3>Later submissions from this contact</h3><ul class="oa-earlier"><li><a href="/admin/leads/l2">FE-LEAD-2</a> · 9 Dec 2026 · New site · Clarify · Open</li></ul>` : ""}
  </section>
</section></div>`;

describe("reading the admin pages", () => {
  it("reads an order table: tabs, cells, overdue and links", () => {
    const d = readAdminOrders(parse(ORDERS));
    expect(d.tabs.map((t) => t.key)).toEqual(["attention", "ready", "leads", "kept"]);
    expect(d.tabs.find((t) => t.current)?.key).toBe("ready");
    expect(d.reviews).toEqual({ href: "/admin/reviews", label: "Reviews", external: false });
    expect(d.table.kind).toBe("orders");
    if (d.table.kind !== "orders") return;
    expect(d.table.rows[0]).toMatchObject({ ref: "FE-TEST-1", orderUrl: "/admin/orders/o1", date: "1 Dec 2026", status: "Paid", stage: "Ready for review", expectedBy: "5 Dec 2026", overdue: true });
    expect(d.table.rows[0].links.map((l) => [l.label, l.external])).toEqual([["Order", false], ["Project", false], ["Review", false], ["Payment", true]]);
  });
  it("reads the method check's leads and the kept leads", () => {
    const l = readAdminOrders(parse(LEADS));
    expect(l.note).toBe("Open orders the method check stopped.");
    expect(l.table.kind === "leads" && l.table.rows[0]).toMatchObject({ checkLabel: "Not supported", checkDetail: "Forest on the land", contactName: "Jane Doe", contactEmail: "jane@example.com", deletedOn: "9 Dec 2026" });
    const k = readAdminOrders(parse(KEPT));
    expect(k.table.kind === "kept" && k.table.rows[0]).toMatchObject({ ref: "FE-LEAD-1", leadUrl: "/admin/leads/l1", date: "3 Dec 2026", returning: true, projectName: "Hill site", declaredType: "Reforestation", contactEmail: "" });
    expect(readAdminOrders(parse(EMPTY)).table).toEqual({ kind: "empty", message: "No leads kept yet." });
  });
  it("reads the reviews", () => {
    const r = readAdminReviews(parse(REVIEWS));
    expect(r.orders).toEqual([]);
    expect(r.ordersEmpty).toBe("No order is waiting for review.");
    expect(r.rfpNote).toMatch(/^An RFP report/);
    expect(r.rfp[0]).toMatchObject({ projectName: "River & Hill", date: "13 Oct 2026", status: "Changed since approval", needsDecision: "2 need a decision", edited: "2" });
  });
  it("reads the order page's head and a lead", () => {
    expect(readAdminOrderHead(parse(ORDER))).toEqual({ ref: "FE-TEST-1", projectUrl: "", noProject: "No project yet" });
    const a = readAdminLead(parse(lead(true, false)))!;
    expect(a).toMatchObject({ leadId: "l1", ref: "FE-LEAD-1", orderUrl: "", noOrder: "The draft was deleted; the lead stays", chip: "Clarify", earlier: [], earlierNone: "None: this is the first submission from this contact." });
    expect(a.later).toEqual([{ href: "/admin/leads/l2", ref: "FE-LEAD-2", rest: " · 9 Dec 2026 · New site · Clarify · Open" }]);
    expect(a.facts[1][0]).toEqual({ term: "Described as", value: "Trees on old pasture", className: "oa-lead-description" });
    const b = readAdminLead(parse(lead(false, true)))!;
    expect(b.earlier.map((s) => s.ref)).toEqual(["FE-LEAD-0"]);
    expect(b.later).toEqual([]);
    expect(readAdminLead(parse("<p>nothing</p>"))).toBeNull();
  });
});

describe("rendering the admin pages", () => {
  it("renders the orders table as the template does", () => {
    const { container } = render(<AdminOrdersPage identity={identity} data={readAdminOrders(parse(ORDERS))} />);
    expect(screen.getByRole("heading", { name: "Orders" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ready for review" })).toHaveAttribute("aria-current", "page");
    expect(container.querySelector("td.ao-overdue")?.textContent).toBe("5 Dec 2026 (overdue)");
    expect(screen.getByRole("link", { name: "Payment" })).toHaveAttribute("target", "_blank");
    expect(container.querySelector(".main > .ao-content")).not.toBeNull();
  });
  it("renders the kept leads and the empty list", () => {
    const { container, unmount } = render(<AdminOrdersPage identity={identity} data={readAdminOrders(parse(KEPT))} />);
    expect(container.querySelector(".ao-returning")?.textContent).toBe("Returning");
    unmount();
    render(<AdminOrdersPage identity={identity} data={readAdminOrders(parse(EMPTY))} />);
    expect(screen.getByText("No leads kept yet.")).toHaveClass("ao-empty");
  });
  it("renders the reviews", () => {
    render(<AdminReviewsPage identity={identity} data={readAdminReviews(parse(REVIEWS))} />);
    expect(screen.getByText("No order is waiting for review.")).toBeInTheDocument();
    expect(screen.getByText("2 need a decision")).toHaveClass("ao-detail");
    expect(screen.getByRole("link", { name: "Review" })).toHaveAttribute("href", "/admin/projects/p9/review");
  });
});

const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("the order page's actions", () => {
  beforeEach(() => vi.spyOn(window, "confirm").mockReturnValue(true));
  afterEach(() => vi.restoreAllMocks());

  it("posts the action to /api/admin/orders/{id} and prints the refusal", async () => {
    const fetcher = vi.fn(() => json(409, { ok: false, msg: "Nothing to retry." }));
    const root = parse(ORDER);
    render(<AdminOrderPage identity={identity} head={readAdminOrderHead(root)} panel={readOrderAdmin(root)!} fetcher={fetcher as unknown as typeof fetch} />);
    expect(screen.getByText(/No project yet/)).toHaveClass("ao-order-links");
    await userEvent.click(screen.getByRole("button", { name: "Retry fulfilment" }));
    expect(fetcher).toHaveBeenCalledWith("/api/admin/orders/o1", expect.objectContaining({ method: "POST", body: JSON.stringify({ action: "retry-fulfilment" }) }));
    expect(await screen.findByText("Nothing to retry.")).toHaveClass("is-bad");
  });
  it("says so when the request fails", async () => {
    const fetcher = vi.fn(() => Promise.reject(new Error("offline")));
    const root = parse(ORDER);
    render(<AdminOrderPage identity={identity} head={readAdminOrderHead(root)} panel={readOrderAdmin(root)!} fetcher={fetcher as unknown as typeof fetch} />);
    await userEvent.click(screen.getByRole("button", { name: "Retry fulfilment" }));
    expect(await screen.findByText("The request did not reach the server. Try again.")).toHaveClass("is-bad");
  });
});

describe("deleting a lead", () => {
  afterEach(() => vi.restoreAllMocks());
  const data = () => readAdminLead(parse(lead(false, false)))!;

  it("asks first and sends nothing when cancelled", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const fetcher = vi.fn();
    render(<AdminLeadPage identity={identity} lead={data()} fetcher={fetcher as unknown as typeof fetch} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete this lead" }));
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("posts {action: delete} and prints the answer, then goes back", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const fetcher = vi.fn(() => json(200, { ok: true, msg: "Lead deleted." }));
    const onDone = vi.fn();
    render(<AdminLeadPage identity={identity} lead={data()} fetcher={fetcher as unknown as typeof fetch} onDone={onDone} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete this lead" }));
    expect(fetcher).toHaveBeenCalledWith("/api/admin/orders/leads/l1", expect.objectContaining({ method: "POST", body: JSON.stringify({ action: "delete" }) }));
    expect(await screen.findByText("Lead deleted.")).not.toHaveClass("is-bad");
    expect(onDone).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Delete this lead" })).toBeDisabled();
  });
  it("prints the server's refusal, or a fallback message, and allows a retry", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const fetcher = vi.fn().mockReturnValueOnce(json(404, { ok: false, msg: "Lead not found." })).mockReturnValueOnce(json(500, {})).mockRejectedValueOnce(new Error("x"));
    render(<AdminLeadPage identity={identity} lead={data()} fetcher={fetcher as unknown as typeof fetch} />);
    const button = screen.getByRole("button", { name: "Delete this lead" });
    await userEvent.click(button);
    expect(await screen.findByText("Lead not found.")).toHaveClass("is-bad");
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    expect(await screen.findByText("That did not work.")).toHaveClass("is-bad");
    await userEvent.click(button);
    expect(await screen.findByText("The request did not reach the server. Try again.")).toHaveClass("is-bad");
  });
});
