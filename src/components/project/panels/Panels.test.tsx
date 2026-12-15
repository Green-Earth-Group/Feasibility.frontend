import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parse } from "node-html-parser";
import { createRealtime } from "@/lib/realtime";
import { NetScreenPanel } from "./NetScreenPanel";
import { OrderAdminPanel } from "./OrderAdminPanel";
import { readNetScreen, readOrderAdmin, readZones } from "./read";
import { ZonesPanel } from "./ZonesPanel";

// Made-up pages in the shape the backend's templates render (fake data only).
const ORDER_PAGE = `<div class="content">
<section class="oa-panel" id="orderAdmin" aria-labelledby="oaTitle" data-order-id="o1" data-ref="FE-TEST-1" data-emails-on="0" data-pdf-etag="etag1">
  <div class="oa-head">
    <h2 id="oaTitle">Customer order <span class="oa-ref">FE-TEST-1</span></h2>
    <span class="oa-chip oa-chip-review">Paid · In review</span>
  </div>
  <div class="oa-grid">
    <dl class="oa-facts">
      <dt>Study</dt><dd>Standard study</dd>
      <dt>Duplicate payments</dt><dd class="oa-warn">1 (refund in the Stripe Dashboard)</dd>
    </dl>
    <dl class="oa-facts">
      <dt>Email</dt><dd>test@example.com</dd>
      <dt>Email Stripe saw</dt><dd>other@example.com <span class="oa-warn">(differs from the order's address)</span></dd>
    </dl>
  </div>
  <section class="oa-submissions" aria-labelledby="oaEarlierTitle">
    <h3 id="oaEarlierTitle">Earlier submissions from this contact</h3>
    <ul class="oa-earlier">
      <li><a href="/project/p0">FE-TEST-0</a> · 2026-11-01 · Old site · Eligible · Released</li>
    </ul>
  </section>
  <div class="oa-area is-warn">
    <strong>Area check:</strong> ordered boundary 100 ha · analysed 120 ha
    <span class="oa-warn"> Differs by 20%.</span>
  </div>
  <section class="oa-method" id="oaMethod" aria-labelledby="oaMethodTitle">
    <h3 id="oaMethodTitle">Method check</h3>
    <div class="oa-grid"><dl class="oa-facts"><dt>Form type</dt><dd>ARR</dd></dl></div>
    <details class="oa-method-details"><summary>Rule table and guards</summary>
      <div class="oa-table-wrap"><table class="oa-rules"><tbody>
        <tr class="is-hit"><td>Forest cover</td><td>12% <span class="oa-near" title="Within the near-threshold margin">near</span></td><td>10%</td><td>Hit</td></tr>
      </tbody></table></div>
    </details>
  </section>
  <div class="oa-release">
    <h3>Release</h3>
    <p>Not released. The customer sees status only.</p>
    <div class="oa-checklist"><p><strong>Before you release:</strong></p><ul><li>✓ Area check passed.</li></ul></div>
    <div class="oa-actions">
      <a class="btn-outline" href="/review/o1" id="oaReviewLink">Review and edit report</a>
      <button type="button" class="btn-primary" data-oa-action="release">Release report to customer</button>
    </div>
  </div>
  <div class="oa-more">
    <h3>Order fixes</h3>
    <div class="oa-review-method" id="oaReviewMethod">
      <p><strong>Method for this payment:</strong> the payment is in review.</p>
      <label for="oaMethodKey">Method the study runs</label>
      <select id="oaMethodKey"><option value="">Choose a method</option><option value="arr">ARR (VM0047)</option></select>
      <label for="oaMethodNote">Why this method fits (at least 10 characters)</label>
      <textarea id="oaMethodNote" rows="2" maxlength="500" data-min="10"></textarea>
    </div>
    <div class="oa-actions">
      <button type="button" class="btn-outline" data-oa-action="resend-confirmation">Resend confirmation</button>
      <button type="button" class="btn-outline" data-oa-action="resolve-review" data-decision="accept" data-method-choice="1">Accept payment</button>
    </div>
    <p class="oa-note">Automated emails are off (EMAIL_ENABLED is false): releases and links are recorded, the emails they owe are held and nothing is emailed.</p>
  </div>
  <p class="oa-status" id="oaStatus" role="status" aria-live="polite"></p>
</section>
<section class="pz-panel" id="projectZones" data-project-id="p1">
  <div class="pz-head"><h2 id="pzTitle">Treatment areas</h2><span class="pz-chip pz-chip-warn">Not answered</span></div>
  <p class="pz-summary">Every area at an assumed treatment.</p>
</section>
<section class="pz-panel" id="netScreen" data-project-id="p1"></section>
</div>`;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("the panel readers", () => {
  it("read the order panel from the backend's page", () => {
    const d = readOrderAdmin(parse(ORDER_PAGE))!;
    expect(d.error).toBe(false);
    expect(d).toMatchObject({ orderId: "o1", ref: "FE-TEST-1", emailsOn: false, pdfEtag: "etag1", chip: { className: "oa-chip oa-chip-review", text: "Paid · In review" } });
    expect(d.facts[0][1]).toEqual({ term: "Duplicate payments", className: "oa-warn", parts: [{ tag: "text", text: "1 (refund in the Stripe Dashboard)" }] });
    expect(d.facts[1][1].parts[1]).toMatchObject({ tag: "span", className: "oa-warn" });
    expect(d.submissions?.earlier[0]).toEqual({ href: "/project/p0", ref: "FE-TEST-0", rest: " · 2026-11-01 · Old site · Eligible · Released" });
    expect(d.area.warn).toBe(true);
    expect(d.method?.rules[0]).toMatchObject({ className: "is-hit" });
    expect(d.method?.rules[0].cells[1][1]).toMatchObject({ className: "oa-near", title: "Within the near-threshold margin" });
    expect(d.release.actions.map((a) => a.kind)).toEqual(["link", "button"]);
    expect(d.fixes.review).toMatchObject({ needed: true, noteMin: 10, options: [{ value: "arr", label: "ARR (VM0047)" }] });
    expect(d.fixes.actions[1]).toMatchObject({ action: "resolve-review", decision: "accept", methodChoice: true });
    expect(d.fixes.emailsOffNote).toMatch(/^Automated emails are off/);
  });

  it("read the error panel, the zones and net screen panels, and null when absent", () => {
    expect(readOrderAdmin(parse('<section class="oa-panel"><h2 id="oaTitle">Customer order</h2></section>'))?.error).toBe(true);
    expect(readZones(parse(ORDER_PAGE))).toEqual({ projectId: "p1", chip: { text: "Not answered", warn: true }, summary: "Every area at an assumed treatment." });
    expect(readNetScreen(parse(ORDER_PAGE))).toEqual({ projectId: "p1" });
    const empty = parse("<div></div>");
    expect(readOrderAdmin(empty)).toBeNull();
    expect(readZones(empty)).toBeNull();
    expect(readNetScreen(empty)).toBeNull();
  });
});

describe("the order panel", () => {
  afterEach(() => vi.restoreAllMocks());

  it("renders the order and shows the server's refusal", async () => {
    const data = readOrderAdmin(parse(ORDER_PAGE))!;
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const fetcher = vi.fn(async () => json({ ok: false, msg: "The order changed. Reload the page." }, 409)) as unknown as typeof fetch;
    const { container } = render(<OrderAdminPanel data={data} fetcher={fetcher} />);
    expect(screen.getByRole("heading", { name: /Customer order/ })).toHaveTextContent("FE-TEST-1");
    expect(container.querySelector(".oa-area.is-warn")).toHaveTextContent("Area check: ordered boundary 100 ha · analysed 120 ha Differs by 20%.");
    await userEvent.click(screen.getByRole("button", { name: "Resend confirmation" }));
    expect(fetcher).toHaveBeenCalledWith("/api/admin/orders/o1", expect.objectContaining({ method: "POST", body: JSON.stringify({ action: "resend-confirmation" }) }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("The order changed. Reload the page."));
    expect(screen.getByRole("status")).toHaveClass("is-bad");
  });

  it("asks for a method before accepting a payment in review", async () => {
    const fetcher = vi.fn() as unknown as typeof fetch;
    render(<OrderAdminPanel data={readOrderAdmin(parse(ORDER_PAGE))!} fetcher={fetcher} />);
    await userEvent.click(screen.getByRole("button", { name: "Accept payment" }));
    expect(screen.getByRole("status")).toHaveTextContent("Choose the method the study runs first.");
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("the treatment areas panel", () => {
  it("loads the areas and shows the save error", async () => {
    const zones = {
      ok: true,
      zones: { parts: [{ index: 0, number: 1, name: "North", hectares: 12.4, suggested_role: "intervention" }] },
      interventions: { answered: false },
      options: { roles: [{ value: "intervention", label: "Intervention" }, { value: "exclusion", label: "Exclusion" }], treatments: [{ value: "planting", label: "Planting", systems: ["block"], trees: true }], systems: { block: "Block planting" } },
    };
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "POST" ? json({ ok: false, msg: "Check the areas.", errors: [{ field: "zone-0-treatment", msg: "Choose a treatment." }] }, 422) : json(zones),
    ) as unknown as typeof fetch;
    render(<ZonesPanel data={{ projectId: "p1", chip: { text: "Not answered", warn: true }, summary: "Summary" }} fetcher={fetcher} />);
    await userEvent.click(screen.getByRole("button", { name: "Set roles and treatments" }));
    expect(await screen.findByLabelText("Role of area 1")).toHaveValue("intervention");
    expect(screen.getByRole("rowheader")).toHaveTextContent("1 North · 12 ha");
    await userEvent.click(screen.getByRole("button", { name: "Save the areas" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Check the areas. Area 1: Choose a treatment.");
    const post = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[1];
    expect(post[0]).toBe("/api/admin/projects/p1/zones");
    expect(JSON.parse(JSON.parse(post[1].body).zones_json)).toEqual({ parts: [{ index: 0, role: "intervention", rows: [{ treatment: "", system: null, trees_unknown: false, trees_per_ha: "" }] }], standard: "not_decided" });
  });
});

describe("the net screening panel", () => {
  it("shows the read error, never default values", async () => {
    const fetcher = vi.fn(async () => json({ ok: false, msg: "No carbon study is selected." }, 404)) as unknown as typeof fetch;
    render(<NetScreenPanel data={{ projectId: "p1" }} fetcher={fetcher} />);
    await userEvent.click(screen.getByRole("button", { name: "Choose the values" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No carbon study is selected.");
    expect(fetcher).toHaveBeenCalledWith("/api/admin/projects/p1/net-screen", expect.objectContaining({ headers: { Accept: "application/json" } }));
    expect(document.querySelectorAll("#nsRows tr")).toHaveLength(0);
  });
});

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  send(s: string) {
    this.sent.push(JSON.parse(s));
  }
  close(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(msg: unknown) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

describe("the live socket client", () => {
  beforeEach(() => {
    FakeSocket.all = [];
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("subscribes, fires on changes, reconnects with backoff and unsubscribes", () => {
    const rt = createRealtime({ WebSocket: FakeSocket as unknown as new (u: string) => WebSocket, url: () => "wss://example.com/ws" });
    const handler = vi.fn();
    const states: string[] = [];
    const stop = rt.subscribe("project:p1", handler, { onState: (s) => states.push(s) });
    const first = FakeSocket.all[0];
    expect(first.url).toBe("wss://example.com/ws");
    first.open();
    expect(first.sent).toEqual([{ op: "subscribe", topic: "project:p1" }]);
    first.receive({ op: "subscribed", topic: "project:p1" });
    first.receive({ op: "changed", topic: "project:p1" });
    first.receive({ op: "changed", topic: "project:other" });
    expect(handler.mock.calls.map((c) => c[0])).toEqual(["connected", "changed"]);

    first.close();
    expect(states).toEqual(["down", "live", "down"]);
    vi.advanceTimersByTime(999);
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(1);
    const second = FakeSocket.all[1];
    second.close();
    vi.advanceTimersByTime(2000); // second retry waits 2 s
    const third = FakeSocket.all[2];
    expect(third).toBeDefined();
    third.open();
    third.receive({ op: "subscribed", topic: "project:p1" });
    expect(handler).toHaveBeenLastCalledWith("connected");

    stop();
    expect(third.sent).toContainEqual({ op: "unsubscribe", topic: "project:p1" });
    expect(third.readyState).toBe(3);
  });

  it("stops for good on a refusal close code", () => {
    const rt = createRealtime({ WebSocket: FakeSocket as unknown as new (u: string) => WebSocket, url: () => "wss://example.com/ws" });
    const states: string[] = [];
    rt.subscribe("project:p1", () => {}, { onState: (s) => states.push(s) });
    FakeSocket.all[0].close(4403);
    vi.advanceTimersByTime(60000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(states.at(-1)).toBe("off");
  });
});
