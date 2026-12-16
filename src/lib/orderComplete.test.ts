/**
 * The return from Stripe (ISO/IEC 27001:2022 A.8.28 secure coding; GDPR Art. 25): the server's answer is read
 * defensively, a generic answer carries nothing about any order, and only a Stripe session id is passed on.
 */
import { COMPLETE_POLLS, completeDelay, completePath, completeTitle, readComplete, sessionIdOf } from "./orderComplete";

const completed = {
  state: "completed",
  public_id: "ord1",
  ref: "FE-TEST",
  email: "j***@example.org",
  signed_in_owner: false,
  study: "Eligibility Check",
  days: 3,
  support: "info@example.org",
  steps: ["Your project", "Your study", "Payment (Stripe)", "Confirm your email"],
  step_current: 4,
  method_line: { label: "Test ARR", when: "confirmed on 1 Dec" },
  confirmation_mail: true,
  release_mail: true,
  free: false,
};

describe("readComplete", () => {
  it("reads a completed order", () => {
    const c = readComplete(completed, "fallback@example.org")!;
    expect(c).toMatchObject({ state: "completed", publicId: "ord1", ref: "FE-TEST", email: "j***@example.org", days: 3, stepCurrent: 4, confirmationMail: true, releaseMail: true });
    expect(c.methodLine).toEqual({ label: "Test ARR", when: "confirmed on 1 Dec" });
    expect(completeTitle(c)).toBe("Order FE-TEST received.");
  });

  it("keeps nothing about an order from a generic answer, even if the body held some", () => {
    const c = readComplete({ ...completed, state: "generic" }, "fallback@example.org")!;
    expect(c).toMatchObject({ state: "generic", publicId: "", ref: "", email: "", steps: [], methodLine: null, support: "info@example.org", confirmationMail: true });
    expect(completeTitle(c)).toBe("Thank you.");
  });

  it("refuses anything that is not one of the three states, and falls back to the site's support address", () => {
    expect(readComplete({ state: "paid" }, "x@example.org")).toBeNull();
    expect(readComplete(null, "x@example.org")).toBeNull();
    expect(readComplete("<html>", "x@example.org")).toBeNull();
    expect(readComplete({ state: "open", ref: "FE-1" }, "x@example.org")).toMatchObject({ state: "open", support: "x@example.org", days: null, methodLine: null });
  });

  it("keeps the current step within the steps", () => {
    expect(readComplete({ ...completed, step_current: 9 }, "")!.stepCurrent).toBe(4);
    expect(readComplete({ ...completed, step_current: "4" }, "")!.stepCurrent).toBe(4);
  });
});

describe("sessionIdOf", () => {
  it.each([
    ["cs_test_a1B2c3", "cs_test_a1B2c3"],
    [["cs_live_x", "cs_test_y"], "cs_live_x"],
    ["javascript:alert(1)", ""],
    ["cs_test_x&state=y", ""],
    ["../../api", ""],
    [undefined, ""],
    [`cs_${"a".repeat(251)}`, ""],
  ])("passes on %j as %j", (raw, want) => {
    expect(sessionIdOf(raw)).toBe(want);
  });
});

describe("completePath and polling", () => {
  it("asks the order's own status path, with the session id only when there is one", () => {
    expect(completePath("ord 1", "cs_test_a")).toBe("/api/order/ord%201/complete?session_id=cs_test_a");
    expect(completePath("ord1", "")).toBe("/api/order/ord1/complete");
  });

  it("waits longer each time and stops well inside the backend's hourly limit", () => {
    expect([0, 1, 2, 3, 11].map(completeDelay)).toEqual([2000, 3000, 5000, 8000, 8000]);
    expect(COMPLETE_POLLS).toBeLessThanOrEqual(20);
  });
});
