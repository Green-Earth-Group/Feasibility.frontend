/**
 * The VM0047 methodology reference page: the screening thresholds and the analyses, in the signed-in dashboard.
 * Nothing is loaded but the account (GDPR Art. 5(1)(c)); the page is text only.
 */
import { render, screen, within } from "@testing-library/react";
import { ANALYSES, CRITERIA, MethodologyView } from "./MethodologyView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ME = { name: "Test User", initials: "TU", email: "tester@example.org", role: "Client" };

function api() {
  return vi.fn(async (input: RequestInfo | URL) => {
    if (String(input) === "/api/auth/me") return json(200, { success: true, data: ME });
    throw new Error(`unexpected ${String(input)}`);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("MethodologyView", () => {
  it("shows the screening thresholds the platform applies", () => {
    render(<MethodologyView support="info@example.org" privacyUrl="https://example.org/privacy" fetcher={api()} />);
    expect(screen.getByRole("heading", { level: 1, name: "VM0047 methodology" })).toBeInTheDocument();
    const tiles = within(screen.getByRole("region", { name: "Eligibility criteria" })).getAllByRole("listitem");
    expect(tiles.map((t) => t.querySelector("strong")?.textContent)).toEqual(["> 5,000 ha", "< 30°", "≥ 30%", "30 m", "Excluded", "Excluded"]);
    expect(CRITERIA).toHaveLength(6);
  });

  it("explains what each analysis informs, in the pipeline's order", () => {
    render(<MethodologyView support="info@example.org" privacyUrl="https://example.org/privacy" fetcher={api()} />);
    const table = within(screen.getByRole("region", { name: "How each analysis relates to VM0047" })).getByRole("table");
    expect(within(table).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(ANALYSES.map((a) => a.name));
    expect(within(table).getByRole("row", { name: /Carbon Sequestration/ })).toHaveTextContent("not a forecast of the credits a registry would issue");
    expect(screen.getByRole("note")).toHaveTextContent("Formal project validation must follow the full Verra VM0047 methodology");
  });

  it("marks the menu's methodology link as the current page, and only asks for the account", async () => {
    const fetcher = api();
    render(<MethodologyView support="info@example.org" privacyUrl="https://example.org/privacy" fetcher={fetcher} />);
    expect(await screen.findByRole("link", { name: "VM0047 methodology" })).toHaveAttribute("aria-current", "page");
    expect(fetcher.mock.calls.map(([p]) => String(p))).toEqual(["/api/auth/me"]);
  });
});
