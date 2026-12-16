/**
 * Reading GET /api/account/orders (ISO/IEC 27001:2022 A.8.28): an order's public id goes into a link only when it has
 * the shape the backend gives them, and odd values show less, never break the page.
 */
import { type OrderCard, groupCounts, groupOf, isPublicId, longDate, needsAction, orderAction, railStep, readOrderDetail, readOrders, shortDate, weekdayDate } from "./orders";

const ID = "AbCdEfGhIjKlMnOpQrStUv";
const row = (extra: Record<string, unknown> = {}) => ({
  public_id: ID,
  ref: "FE-2026-0042",
  project_name: "Test Hills",
  tier: "Full Feasibility Study",
  amount_label: "€1,500",
  placed_at: "2026-10-12",
  stage: "analysing",
  ...extra,
});

describe("readOrders", () => {
  it("reads each card", () => {
    expect(readOrders([row()])).toEqual([
      { publicId: ID, ref: "FE-2026-0042", projectName: "Test Hills", tier: "Full Feasibility Study", amount: "€1,500", placedAt: "2026-10-12", stage: "analysing" },
    ]);
  });

  it("drops an order whose id could not be the backend's, and reads odd fields as blank", () => {
    const out = readOrders([row({ public_id: "../../admin" }), row({ public_id: "short" }), row({ stage: "hacked", placed_at: "soon", amount_label: "—", project_name: 7 }), null, "x"]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ stage: null, placedAt: "", amount: "", projectName: "Your project" });
  });

  it("reads the bare list the API answers, or one in an envelope, and anything else as no orders", () => {
    expect(readOrders({ success: true, data: [row()] })).toHaveLength(1);
    expect(readOrders({ orders: [row()] })).toEqual([]);
    expect(readOrders(null)).toEqual([]);
  });
});

describe("orderAction", () => {
  const [order] = readOrders([row()]);
  it("goes on to payment while an order awaits one", () => {
    expect(orderAction({ ...order, stage: "awaiting_payment" })).toEqual({ href: `/order/${ID}`, label: "Continue to payment", primary: true });
  });
  it("opens the order's page otherwise", () => {
    expect(orderAction(order)).toMatchObject({ href: `/account/orders/${ID}`, label: "View order" });
    expect(orderAction({ ...order, stage: "released" }).label).toBe("Get the report");
  });
});

describe("stages", () => {
  it("says which orders need the customer, and how far a paid one is", () => {
    expect(needsAction({ ...readOrders([row({ stage: "action_needed" })])[0] })).toBe(true);
    expect(needsAction(readOrders([row()])[0])).toBe(false);
    expect([railStep("order_received"), railStep("released"), railStep("awaiting_payment"), railStep(null)]).toEqual([1, 4, null, null]);
  });

  it("writes dates as the backend's pages do", () => {
    expect(longDate("2026-10-12")).toBe("12 October 2026");
    expect(longDate("")).toBe("");
  });
});

describe("the list's groups", () => {
  const card = (stage: OrderCard["stage"]): OrderCard => ({ publicId: "AbCdEfGhIjKlMnOp", ref: "", projectName: "Test", tier: "", amount: "", placedAt: "", stage });

  it("puts each order where it belongs", () => {
    expect(["awaiting_payment", "action_needed", "order_received", "analysing", "in_review", "released", "refunded", null].map((s) => groupOf(card(s as OrderCard["stage"])))).toEqual([
      "needs", "needs", "progress", "progress", "progress", "ready", "closed", "progress",
    ]);
  });

  it("counts them", () => {
    expect(groupCounts([card("awaiting_payment"), card("released"), card("released"), card("analysing")])).toEqual({ needs: 1, progress: 1, ready: 2, closed: 0 });
  });

  it("writes a short date for the table", () => {
    expect(shortDate("2026-10-12")).toBe("12 Oct 2026");
    expect(shortDate("")).toBe("");
  });
});

describe("readOrderDetail", () => {
  const body = {
    ref: "FE-1",
    project_name: "Test Hills",
    hectares: 1240.4,
    stage: "released",
    amount_label: "—",
    placed_at: "2026-10-12",
    expected_by: "not a date",
    invoice_url: "javascript:alert(1)",
    stalled: "yes",
    upgrade: true,
    email: "someone@example.org",
  };

  it("reads the whitelisted fields defensively and keeps nothing else", () => {
    const d = readOrderDetail(body)!;
    expect(d).toMatchObject({ ref: "FE-1", projectName: "Test Hills", hectares: "1,240", stage: "released", amount: "", placedAt: "2026-10-12", expectedBy: "", invoiceUrl: "", stalled: false, upgrade: true });
    expect(JSON.stringify(d)).not.toContain("someone@example.org");
  });

  it("is null for an answer that is not an order, and an unknown stage is no stage", () => {
    expect(readOrderDetail(null)).toBeNull();
    expect(readOrderDetail({ success: false })).toBeNull();
    expect(readOrderDetail({ ref: "FE-2", stage: "lost" })!.stage).toBeNull();
  });

  it("keeps only Stripe's hosted invoice links", () => {
    expect(readOrderDetail({ ...body, invoice_url: "https://invoice.stripe.com/i/x" })!.invoiceUrl).toBe("https://invoice.stripe.com/i/x");
    expect(readOrderDetail({ ...body, invoice_url: "https://invoice.stripe.com.evil.org/i/x" })!.invoiceUrl).toBe("");
  });
});

describe("isPublicId and weekdayDate", () => {
  it("accepts only an order's public id", () => {
    expect(isPublicId("AbCdEfGhIjKlMnOpQrStUv")).toBe(true);
    expect(isPublicId("../../api")).toBe(false);
    expect(isPublicId("short")).toBe(false);
  });

  it("writes the expected date as the backend's page does", () => {
    expect(weekdayDate("2026-10-14")).toBe("Wednesday 14 October");
    expect(weekdayDate("")).toBe("");
  });
});
