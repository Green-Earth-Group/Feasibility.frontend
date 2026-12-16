/**
 * Step 2's rules in the browser (ISO/IEC 27001:2022 A.8.28 secure coding): the browser goes on only to Stripe's
 * checkout (or the server's own stub address), and the owner's redirect only into the account.
 */
import { method, stepBody } from "./orderStep.fixture";
import { confirmLabel, dollars, followable, heading, pollDelay, readPage, readQuote } from "./orderStep";

describe("readPage", () => {
  it("reads the study choice with its method check", () => {
    const page = readPage(stepBody());
    expect(page?.state).toBe("choose");
    if (page?.state !== "choose") return;
    expect(page.step.tiers.map((t) => t.key)).toEqual(["eligibility", "full_study"]);
    expect(page.step.method?.checkId).toBe("chk1");
    expect(page.step.method?.options[1].warnings).toEqual([{ code: "W1", text: "Trees must stay." }]);
  });

  it("reads a notice, and follows the owner only into the account", () => {
    expect(readPage({ ok: false, state: "missing", kind: "missing", heading: "We could not open this order here.", text: "x" })?.state).toBe("notice");
    expect(readPage({ state: "owner", to: "/account/orders/ord1" })).toEqual({ state: "owner", to: "/account/orders/ord1" });
    expect(readPage({ state: "owner", to: "https://evil.example/" })).toBeNull();
    expect(readPage(null)).toBeNull();
  });
});

describe("heading", () => {
  it("names the method step, or the study alone without the check", () => {
    const with_ = readPage(stepBody());
    const without = readPage(stepBody({ method: null }));
    if (with_?.state !== "choose" || without?.state !== "choose") throw new Error("not read");
    expect(heading(with_.step).title).toBe("Which method fits your project?");
    expect(heading(without.step)).toEqual({ title: "Choose your study.", lede: "Pick the study for Test Hills. You pay securely through Stripe in the next step." });
  });
});

describe("confirmLabel", () => {
  it("says which method when it is not the suggested one", () => {
    const page = readPage(stepBody({ method: method() }));
    if (page?.state !== "choose" || !page.step.method) throw new Error("not read");
    expect(confirmLabel(page.step.method, "arr_reforestation")).toBe("Yes, this is my project – continue");
    expect(confirmLabel(page.step.method, "arr_agroforestry")).toBe("Continue with Test agroforestry");
  });
});

describe("followable", () => {
  const OWN = "https://app.example.org";
  it.each([
    ["https://checkout.stripe.com/c/pay/cs_test_1", "https://checkout.stripe.com/", true],
    ["https://app.example.org/stub/checkout/1", "https://app.example.org/stub/checkout/", true],
    // A prefix on another host is never followed, even when the server names it (review of #36).
    ["https://stub.example.org/checkout/1", "https://stub.example.org/", false],
    ["https://evil.example/pay", "https://evil.example/", false],
    ["https://evil.example/checkout.stripe.com/", "https://checkout.stripe.com/", false],
    ["javascript:alert(1)", "javascript:", false],
    ["/order/x", "/", false],
    [42, "https://checkout.stripe.com/", false],
  ])("follows %s with the prefix %s: %s", (url, prefix, ok) => expect(followable(url, prefix, OWN)).toBe(ok));
});

describe("helpers", () => {
  it("formats cents as dollars", () => {
    expect(dollars(750000)).toBe("$7,500");
    expect(dollars(0)).toBe("$0");
  });

  it("reads fast, then slower, and as the server asks", () => {
    expect(pollDelay(1000, null)).toBe(2000);
    expect(pollDelay(30000, null)).toBe(5000);
    expect(pollDelay(0, 3)).toBe(3000);
    expect(pollDelay(0, 999)).toBe(20000);
  });

  it("reads a quote", () => {
    expect(readQuote({ code_status: "valid", code_kind: "invitation", tier: "full_study", total: 0 }).status).toBe("invitation");
    expect(readQuote({ code_status: "wrong_tier", code_tier: "eligibility" })).toMatchObject({ status: "wrong_tier", codeTier: "eligibility" });
    expect(readQuote({}).status).toBe("none");
  });
});
