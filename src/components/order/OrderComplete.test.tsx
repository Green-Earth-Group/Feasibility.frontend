import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "node-html-parser";
import { OrderCompletePage } from "@/components/pages/OrderCompletePage";
import { readOrderComplete } from "./complete";
import { RESEND_MESSAGES, RESEND_WAIT_MS, requestResend } from "./ResendLink";

/* Fixtures: the backend's own templates rendered with fake values (example.com, made-up refs). */
const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");
const root = (name: string) => parse(fixture(name));
const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
/** The original's text, to compare with what this app renders (the whitespace between blocks and flex items aside). */
const cardText = (name: string, sel: string) => norm(root(name).querySelector(sel)?.textContent).replace(/\s+/g, "");
const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, "");

afterEach(() => vi.restoreAllMocks());

describe("readOrderComplete", () => {
  it("reads a visitor's completed order", () => {
    const v = readOrderComplete(root("complete-visitor.html"));
    expect(v).toMatchObject({
      state: "completed",
      eyebrow: "Step 4 of 4",
      title: "Order FE-0001 received.",
      steps: ["Your project", "Your study", "Payment", "Confirm your email"],
      stepCurrent: 4,
      signedInOwner: false,
      confirmationMail: true,
      email: "j***@example.com",
      ref: "FE-0001",
      free: false,
      method: { label: "ARR (VM0047)", when: "checked 1 Dec 2026" },
      publicId: "ord_fake123",
      support: "help@example.com",
    });
    expect(v.next).toHaveLength(3);
    expect(v.cta).toMatchObject({ href: "/login", label: "Sign in", text: "Already have an account?" });
  });

  it("reads the owner's, the no-mail, the open and the generic states", () => {
    expect(readOrderComplete(root("complete-owner.html"))).toMatchObject({ signedInOwner: true, confirmationMail: true, publicId: "ord_fake789", email: "jane@example.com" });
    expect(readOrderComplete(root("complete-nomail.html"))).toMatchObject({ confirmationMail: false, ref: "FE-0002", publicId: "" });
    expect(readOrderComplete(root("complete-open.html"))).toMatchObject({ state: "open", ref: "FE-0004", title: "We are confirming your payment." });
    expect(readOrderComplete(root("complete-generic.html"))).toMatchObject({ state: "generic", confirmationMail: true, title: "Thank you." });
  });
});

describe("OrderCompletePage", () => {
  it.each(["complete-visitor.html", "complete-owner.html", "complete-nomail.html", "complete-open.html", "complete-generic.html"])(
    "renders %s with the original's text, classes and state",
    (name) => {
      const { container } = render(<OrderCompletePage view={readOrderComplete(root(name))} />);
      const sel = ".fe-main .fe-card";
      expect(flat(container.querySelector(sel)?.textContent)).toBe(cardText(name, sel));
      expect(container.querySelector(sel)?.className).toBe(root(name).querySelector(sel)?.getAttribute("class"));
      expect(container.querySelector(sel)?.getAttribute("data-state")).toBe(root(name).querySelector(sel)?.getAttribute("data-state"));
      expect(!!container.querySelector(".order-steps")).toBe(!!root(name).querySelector(".order-steps"));
      expect(!!container.querySelector("#resendBtn")).toBe(!!root(name).querySelector("#resendBtn"));
      expect(flat(container.querySelector("#pageTitle")?.textContent)).toBe(cardText(name, "#pageTitle"));
    },
  );

  it("the owner follows the order in the account", () => {
    render(<OrderCompletePage view={readOrderComplete(root("complete-owner.html"))} />);
    expect(screen.getByRole("link", { name: "Follow your order" })).toHaveAttribute("href", "/account/orders/ord_fake789");
    expect(screen.getAllByRole("link", { name: "Your orders" })[0]).toHaveAttribute("href", "/account");
  });
});

describe("Send the link again", () => {
  const ok = () => new Response(JSON.stringify({ ok: true, msg: "We have sent a new link." }), { status: 202 });

  it("posts to the order's resend endpoint and shows the backend's words", async () => {
    const fetcher = vi.fn().mockResolvedValue(ok());
    expect(await requestResend("ord_fake123", fetcher)).toBe("We have sent a new link.");
    expect(fetcher).toHaveBeenCalledWith("/api/order/ord_fake123/resend", expect.objectContaining({ method: "POST", credentials: "same-origin" }));
  });

  it("says so when the server cannot be reached, or answers without words", async () => {
    expect(await requestResend("x", vi.fn().mockRejectedValue(new TypeError("offline")))).toBe(RESEND_MESSAGES.network);
    expect(await requestResend("x", vi.fn().mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 })))).toBe(RESEND_MESSAGES.failed);
  });

  it("the button sends once, shows the answer and waits a minute", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(ok());
    render(<OrderCompletePage view={readOrderComplete(root("complete-visitor.html"))} />);
    const button = screen.getByRole("button", { name: "Send the link again" });
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByText("We have sent a new link.")).toHaveAttribute("id", "resendStatus"));
    expect(button).toBeDisabled();
    expect(spy).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(RESEND_WAIT_MS);
    });
    expect(button).not.toBeDisabled();
    vi.useRealTimers();
  });

  it("shows the failure in the status line", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    render(<OrderCompletePage view={readOrderComplete(root("complete-visitor.html"))} />);
    fireEvent.click(screen.getByRole("button", { name: "Send the link again" }));
    await waitFor(() => expect(document.getElementById("resendStatus")).toHaveTextContent(RESEND_MESSAGES.network));
  });
});
