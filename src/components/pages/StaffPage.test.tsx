import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StaffPage } from "./StaffPage";

const apiFetch = vi.fn();
vi.mock("@/lib/api/client", () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

const view = () => render(<StaffPage support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" />);

describe("StaffPage", () => {
  afterEach(() => {
    apiFetch.mockReset();
    vi.unstubAllGlobals();
  });

  it("tells a staff session this app is for clients, shows no client data, and offers to sign out", () => {
    view();
    expect(screen.getByRole("heading", { level: 1, name: "This app is for clients." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "info@feasibility.earth" })).toHaveAttribute("href", "mailto:info@feasibility.earth");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("links to the admin app on the backend's host", () => {
    view();
    expect(screen.getByRole("link", { name: "admin app" })).toHaveAttribute("href", "https://apis.feasibility.earth/admin");
  });

  it("signs out through the API and goes to the sign-in page", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    apiFetch.mockResolvedValue(new Response(null, { status: 204 }));
    view();
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?notice=signed_out"));
    expect(apiFetch).toHaveBeenCalledWith("/api/auth/logout", { method: "POST" });
  });

  it("still goes to the sign-in page when the sign-out call fails", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    apiFetch.mockRejectedValue(new Error("offline"));
    view();
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?notice=signed_out"));
  });
});
