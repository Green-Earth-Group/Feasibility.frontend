/**
 * Reading GET /api/account/orders (ISO/IEC 27001:2022 A.8.28): an order's public id goes into a link only when it has
 * the shape the backend gives them, and odd values show less, never break the page.
 */
import {
  type OrderCard,
  portfolio,
  readFigures,
  sumCarbonByYear,
  eventTime,
  groupCounts,
  groupOf,
  isPublicId,
  longDate,
  needsAction,
  orderAction,
  overview,
  railStep,
  readEvent,
  readOrderDetail,
  readOrders,
  readTimeline,
  reportHref,
  shortDate,
  weekdayDate,
} from "./orders";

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
      {
        publicId: ID,
        ref: "FE-2026-0042",
        projectName: "Test Hills",
        tier: "Full Feasibility Study",
        amount: "€1,500",
        placedAt: "2026-10-12",
        stage: "analysing",
        expectedBy: "",
        releasedAt: "",
        stalled: false,
        latest: null,
        results: false,
        figures: null,
      },
    ]);
  });

  it("reads the overview's fields: the due date, the release date, lateness and the latest step", () => {
    const [card] = readOrders([
      row({ expected_by: "2026-10-19", released_at: "2026-10-20", stalled: true, latest: { label: "Analysis started", at: "2026-10-12T09:30:00Z" } }),
    ]);
    expect(card).toMatchObject({ expectedBy: "2026-10-19", releasedAt: "2026-10-20", stalled: true, latest: { label: "Analysis started", at: "2026-10-12T09:30:00Z" } });
    const [odd] = readOrders([row({ expected_by: "soon", stalled: "yes", latest: { label: "x", at: "yesterday" } })]);
    expect(odd).toMatchObject({ expectedBy: "", stalled: false, latest: null, results: false });
    // Only a true ``results`` opens the results page (FET-83).
    expect(readOrders([row({ results: true })])[0].results).toBe(true);
    expect(readOrders([row({ results: "yes" })])[0].results).toBe(false);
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
  const card = (stage: OrderCard["stage"]): OrderCard => ({
    publicId: "AbCdEfGhIjKlMnOp",
    ref: "",
    projectName: "Test",
    tier: "",
    amount: "",
    placedAt: "",
    stage,
    expectedBy: "",
    releasedAt: "",
    stalled: false,
    latest: null,
    results: false,
    figures: null,
  });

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

describe("the history", () => {
  it("keeps only steps with a label and a UTC time, oldest first as answered", () => {
    expect(
      readTimeline([
        { label: "Payment received", at: "2026-12-17T10:19:00Z" },
        { label: "", at: "2026-12-17T10:20:00Z" },
        { label: "Report released", at: "17 December" },
        { label: "Report released", at: "2026-12-17T10:38:00Z", actor: "reviewer@example.org" },
        "x",
      ]),
    ).toEqual([
      { label: "Payment received", at: "2026-12-17T10:19:00Z" },
      { label: "Report released", at: "2026-12-17T10:38:00Z" },
    ]);
    expect(readTimeline(null)).toEqual([]);
    expect(readEvent({ label: "<b>x</b>", at: "2026-12-17T10:38:00Z" })).toEqual({ label: "<b>x</b>", at: "2026-12-17T10:38:00Z" });
  });

  it("writes a step's time in UTC", () => {
    expect(eventTime("2026-12-17T10:38:00Z")).toBe("17 Dec 2026, 10:38 UTC");
    expect(eventTime("soon")).toBe("");
  });

  it("is read with the order", () => {
    const detail = readOrderDetail({ ref: "FE-1", stage: "released", timeline: [{ label: "Report released", at: "2026-12-17T10:38:00Z" }] });
    expect(detail?.timeline).toEqual([{ label: "Report released", at: "2026-12-17T10:38:00Z" }]);
    expect(readOrderDetail({ ref: "FE-1", stage: "released" })?.timeline).toEqual([]);
  });
});

describe("the overview", () => {
  const card = (stage: OrderCard["stage"], releasedAt = ""): OrderCard => ({
    publicId: `AbCdEfGhIjKlMnOp${stage ?? "none"}${releasedAt}`,
    ref: "",
    projectName: "Test",
    tier: "",
    amount: "",
    placedAt: "",
    stage,
    expectedBy: "",
    releasedAt,
    stalled: false,
    latest: null,
    results: false,
    figures: null,
  });

  it("sorts orders into what needs the customer, analysing, in review and ready (refunds only on the full list)", () => {
    const board = overview([
      card("awaiting_payment"),
      card("order_received"),
      card("analysing"),
      card("in_review"),
      card("released", "2026-10-01"),
      card("released", "2026-12-01"),
      card("refunded"),
    ]);
    expect([board.needs.length, board.analysing.length, board.review.length, board.ready.length]).toEqual([1, 2, 1, 2]);
    expect(board.ready.map((o) => o.releasedAt)).toEqual(["2026-12-01", "2026-10-01"]);
  });

  it("downloads only the released copy, through the account API", () => {
    expect(reportHref(card("released"))).toBe("/api/account/orders/AbCdEfGhIjKlMnOpreleased/pdf");
  });
});

describe("the released studies' figures (FET-85)", () => {
  const FIG = {
    hectares: 56.2,
    eligible_ha: 40.1,
    not_eligible_ha: 16.1,
    eligible_pct: 71.4,
    eligible: true,
    carbon: { low: 4600, avg: 9200, high: 18400 },
    carbon_by_year: [
      { year: 1, low: 10, avg: 20, high: 40 },
      { year: 2, low: 20, avg: 40, high: 80 },
    ],
  };

  it("reads figures defensively", () => {
    expect(readFigures(FIG)).toMatchObject({ hectares: 56.2, eligibleHa: 40.1, eligible: true, carbon: { avg: 9200 } });
    expect(readFigures(null)).toBeNull();
    expect(readFigures([])).toBeNull();
    const odd = readFigures({ hectares: "56", carbon: { low: 1, avg: "x", high: 3 }, carbon_by_year: [{ year: 0, low: 1, avg: 1, high: 1 }, { year: 1.5 }, "x"] });
    expect(odd).toEqual({ hectares: null, eligibleHa: null, notEligibleHa: null, eligiblePct: null, eligible: null, carbon: null, carbonByYear: [] });
  });

  it("adds up carbon by year, a finished study keeping its final total", () => {
    const a = [
      { year: 1, low: 1, avg: 2, high: 3 },
      { year: 2, low: 2, avg: 4, high: 6 },
    ];
    const b = [
      { year: 1, low: 10, avg: 20, high: 30 },
      { year: 2, low: 20, avg: 40, high: 60 },
      { year: 3, low: 30, avg: 60, high: 90 },
    ];
    expect(sumCarbonByYear([a, b])).toEqual([
      { year: 1, low: 11, avg: 22, high: 33 },
      { year: 2, low: 22, avg: 44, high: 66 },
      { year: 3, low: 32, avg: 64, high: 96 },
    ]);
    expect(sumCarbonByYear([])).toEqual([]);
  });

  it("adds up only released studies with figures", () => {
    const base = { ref: "FE-1", tier: "Full Feasibility Study", project_name: "P", released_at: "2026-12-01" };
    const orders = readOrders([
      { ...base, public_id: "AbCdEfGhIjKlMnOpQrSt01", stage: "released", results: true, figures: FIG },
      { ...base, public_id: "AbCdEfGhIjKlMnOpQrSt02", stage: "released", results: true, figures: { ...FIG, hectares: 100, eligible_ha: 0, not_eligible_ha: 50, carbon: null, carbon_by_year: [] } },
      { ...base, public_id: "AbCdEfGhIjKlMnOpQrSt03", stage: "released" },
      { ...base, public_id: "AbCdEfGhIjKlMnOpQrSt04", stage: "analysing", figures: FIG },
    ]);
    const p = portfolio(orders);
    expect(p.studies.map((o) => o.publicId)).toEqual(["AbCdEfGhIjKlMnOpQrSt01", "AbCdEfGhIjKlMnOpQrSt02"]);
    expect(p.hectares).toBeCloseTo(156.2);
    expect(p.eligibleHa).toBeCloseTo(40.1);
    expect(p.notEligibleHa).toBeCloseTo(66.1);
    expect(p.notAssessedHa).toBeCloseTo(50);
    expect(p.eligiblePct).toBeCloseTo((40.1 / 156.2) * 100);
    expect(p.carbon).toEqual({ low: 4600, avg: 9200, high: 18400 });
    expect(p.withCarbon).toBe(1);
    expect(p.carbonByYear.at(-1)).toEqual({ year: 2, low: 20, avg: 40, high: 80 });
    expect(portfolio([]).eligiblePct).toBe(0);
  });
});
