/**
 * The bell (FET-86; ISO/IEC 27001:2022 A.8.3, GDPR Art. 5(1)(c)): the unread count, the panel, marking read, the live
 * refetch on the account's own inbox topic, and a quiet failure when the service is down.
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationBell } from "./NotificationBell";

const ID = "6b12c0609434c670b1286937";
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const N1 = { id: "n1", event: "report_released", title: "Your report for FE-TEST0001 is ready", body: "Green Earth has reviewed and released your report.", link: "/account/orders/pub_test", created_at: new Date().toISOString(), read: false };
const N2 = { id: "n2", event: "order_submitted", title: "Order FE-TEST0002 received", body: "Your study has started.", link: "//evil.example", created_at: new Date().toISOString(), read: true };

function api(inbox: () => unknown) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = String(input);
    const method = init.method ?? "GET";
    calls.push({ path, method, body: init.body ? JSON.parse(String(init.body)) : undefined });
    if (method === "GET" && path.startsWith("/api/notifications")) return json(200, inbox());
    if (method === "POST" && path === "/api/notifications/read") return json(200, { success: true, changed: 1 });
    throw new Error(`unexpected ${method} ${path}`);
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

describe("NotificationBell", () => {
  it("shows the unread count and the notifications, with no link that leaves the app", async () => {
    const { fetcher } = api(() => ({ items: [N1, N2], unread: 1, topic: `inbox:${ID}` }));
    render(<NotificationBell fetcher={fetcher} follow={() => () => {}} />);
    const bell = await screen.findByRole("button", { name: "Notifications, 1 unread" });
    expect(screen.getByText("1")).toBeInTheDocument();
    await userEvent.click(bell);
    expect(bell).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: /Your report for FE-TEST0001 is ready/ })).toHaveAttribute("href", "/account/orders/pub_test");
    // A link the backend sent that would leave the app falls back to the activity page.
    expect(screen.getByRole("link", { name: /Order FE-TEST0002 received/ })).toHaveAttribute("href", "/account/activity");
    expect(screen.getByRole("link", { name: "See all activity" })).toHaveAttribute("href", "/account/activity");
  });

  it("marks all as read", async () => {
    const { fetcher, calls } = api(() => ({ items: [N1], unread: 1, topic: null }));
    render(<NotificationBell fetcher={fetcher} follow={() => () => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Notifications, 1 unread" }));
    await userEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
    await waitFor(() => expect(calls.find((c) => c.method === "POST")?.body).toEqual({ all: true }));
  });

  it("marks one read before following its link", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const { fetcher, calls } = api(() => ({ items: [N1], unread: 1, topic: null }));
    render(<NotificationBell fetcher={fetcher} follow={() => () => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Notifications, 1 unread" }));
    await userEvent.click(screen.getByRole("link", { name: /Your report for FE-TEST0001 is ready/ }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/account/orders/pub_test"));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ ids: ["n1"] });
    vi.unstubAllGlobals();
  });

  it("follows the account's own inbox and refetches when it fires", async () => {
    let unread = 0;
    const { fetcher, calls } = api(() => ({ items: unread ? [N1] : [], unread, topic: `inbox:${ID}` }));
    let fire: (() => void) | null = null;
    const follow = vi.fn((topic: string, handler: () => void) => {
      fire = handler;
      return () => {};
    });
    render(<NotificationBell fetcher={fetcher} follow={follow as never} />);
    await waitFor(() => expect(follow).toHaveBeenCalledWith(`inbox:${ID}`, expect.any(Function), expect.any(Function)));
    unread = 1;
    await act(async () => fire?.());
    expect(await screen.findByRole("button", { name: "Notifications, 1 unread" })).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "GET")).toHaveLength(2);
  });

  it("stays quiet when the service is down", async () => {
    const fetcher = vi.fn(async () => json(503, { success: false, code: "NOTIFICATIONS_UNAVAILABLE" })) as unknown as typeof fetch;
    render(<NotificationBell fetcher={fetcher} follow={() => () => {}} />);
    await waitFor(() => expect(fetcher).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText(/Nothing yet/)).toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    const { fetcher } = api(() => ({ items: [], unread: 0, topic: null }));
    render(<NotificationBell fetcher={fetcher} follow={() => () => {}} />);
    const bell = screen.getByRole("button", { name: "Notifications" });
    await userEvent.click(bell);
    await userEvent.keyboard("{Escape}");
    expect(bell).toHaveAttribute("aria-expanded", "false");
  });
});
