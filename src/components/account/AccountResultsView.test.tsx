/**
 * /account/orders/{id}/results (FET-83; ISO/IEC 27001:2022 A.5.15, A.8.28; GDPR Art. 5(1)(c)): a released study read
 * from the copy frozen at release, the same pages a project's owner sees but read only (no retry, no report writing, no
 * contact card), its maps only from this site's paths, the released PDF as the one download, a release without a copy
 * offered as PDF only, another account's order the same "nothing to show", and a session that ended sent to sign-in.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountResultsView } from "./AccountResultsView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ID = "AbCdEfGhIjKlMnOpQrStUv";
const MAPS = `/api/account/orders/${ID}/results/maps/Eligibility`;

const RESULTS = {
  public_id: ID,
  ref: "FE-2026-0042",
  released_at: "2026-12-17T10:38:00",
  project: {
    _id: "6b12c0609434c670b1286937",
    project_name: "Test Hills",
    project_type: "Reforestation",
    country: "Kenya",
    total_hectares: 56.2,
    is_project_eligible: true,
    eligibility_reasons: ["Average slope (3.57) is within acceptable limit (<30°)."],
    report_status: "Completed",
    intro_report_md: "The land suits planting.",
    analysis: [
      { _id: "a1", type: "Eligibility", status: "Completed", result: { eligibility_stats: { eligible_area_ha: 40.1, eligible_pct: 71.4 } } },
      { _id: "a2", type: "Soil", status: "Failed" },
    ],
  },
  figures: {
    Eligibility: { eligibility_image_path: `${MAPS}/eligibility_image_path`, eligibility_legend_path: "https://bucket.s3.example/legend.png" },
  },
};

function api(results: () => Response) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path === "/api/auth/me") return json(200, { success: true, data: { name: "Jay Customer", initials: "JC", role: "Customer" } });
    if (path === `/api/account/orders/${ID}/results`) return results();
    throw new Error(`unexpected ${path}`);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const view = (fetcher: typeof fetch, publicId = ID) =>
  render(<AccountResultsView publicId={publicId} role="customer" support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} />);

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = "";
});

describe("AccountResultsView", () => {
  it("shows the released study with its verdict, figures and the released PDF, and goes back to the order", async () => {
    view(api(() => json(200, RESULTS)));
    expect(await screen.findByRole("heading", { level: 1, name: "Test Hills" })).toBeInTheDocument();
    expect(screen.getByText(/Reforestation · Kenya · Released 17 Dec 2026|Reforestation · Kenya · Released/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Order FE-2026-0042/ })).toHaveAttribute("href", `/account/orders/${ID}`);
    expect(screen.getByRole("link", { name: "Download the released report (PDF)" })).toHaveAttribute("href", `/api/account/orders/${ID}/pdf`);
    expect(screen.getByRole("heading", { name: "This land passes the pre-feasibility checks" })).toBeInTheDocument();
    expect(screen.getByText("Our experts reviewed this study and released its report.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Write the report/ })).toBeNull();
  });

  it("shows each analysis read only, with its maps from this site only", async () => {
    const user = userEvent.setup();
    view(api(() => json(200, RESULTS)));
    await user.click(await screen.findByRole("tab", { name: /Analyses/ }));
    const maps = await screen.findByRole("region", { name: "Maps of the Eligibility analysis" });
    const map = within(maps).getByRole("img", { name: "Eligible area map of the project area" });
    expect(map).toHaveAttribute("src", `${MAPS}/eligibility_image_path`);
    // A link to anywhere but this site's released maps is never put in an image.
    expect(within(maps).getAllByRole("img").map((i) => i.getAttribute("src"))).toEqual([`${MAPS}/eligibility_image_path`]);
    await user.click(screen.getByRole("button", { name: /Soil/ }));
    expect(screen.getByText(/This analysis did not finish/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run it again" })).toBeNull();
  });

  it("reads the released report without offering to write it again, and shows no contact card", async () => {
    const user = userEvent.setup();
    view(api(() => json(200, RESULTS)));
    await user.click(await screen.findByRole("tab", { name: "Report" }));
    expect(screen.getByRole("article", { name: "Feasibility report" })).toHaveTextContent("The land suits planting.");
    expect(screen.queryByRole("button", { name: "Write it again" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: "About" }));
    expect(screen.queryByRole("heading", { name: "Contact" })).toBeNull();
    expect(screen.getByRole("link", { name: "Email our team" })).toHaveAttribute("href", "mailto:info@feasibility.earth");
  });

  it("offers the PDF for a release made before results could be read here", async () => {
    view(api(() => json(404, { success: false, code: "RESULTS_NOT_KEPT", msg: "This report's results can only be downloaded as a PDF." })));
    expect(await screen.findByRole("heading", { name: "Your report is a PDF" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download the released report (PDF)" })).toHaveAttribute("href", `/api/account/orders/${ID}/pdf`);
  });

  it("shows nothing for an order that is not released or not this account's", async () => {
    view(api(() => json(404, { success: false, code: "ORDER_NOT_FOUND", msg: "Order not found." })));
    expect(await screen.findByRole("heading", { name: "No results to show" })).toBeInTheDocument();
    expect(screen.queryByText("Test Hills")).toBeNull();
  });

  it("never sends a malformed id to the API", async () => {
    const fetcher = api(() => json(200, RESULTS));
    view(fetcher, "../admin");
    expect(await screen.findByRole("heading", { name: "No results to show" })).toBeInTheDocument();
    expect(fetcher.mock.calls.map(([p]) => String(p))).not.toContain("/api/account/orders/../admin/results");
  });

  it("sends an ended session to sign in and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign, hash: "", pathname: "/" });
    view(api(() => json(401, { success: false, code: "UNAUTHORIZED", msg: "Sign in" })));
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith(`/login?next=${encodeURIComponent(`/account/orders/${ID}/results`)}`));
  });

  it("offers to try again when the results cannot be read", async () => {
    let calls = 0;
    const user = userEvent.setup();
    view(api(() => (++calls === 1 ? json(502, { success: false, code: "RESULTS_UNAVAILABLE", msg: "Please try again in a minute." }) : json(200, RESULTS))));
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Test Hills" })).toBeInTheDocument();
  });
});
