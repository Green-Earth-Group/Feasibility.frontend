/**
 * One project's page (ISO/IEC 27001:2022 A.5.15 access control, A.8.28 secure coding): the account's own project from
 * the API, someone else's or a deleted one as not found, a session that ended to sign-in and back, and the report's
 * PDF only through the API's short-lived link. GDPR Art. 5(1)(c): the contact shown is the project's own.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectView } from "./ProjectView";

const ID = "6b12c0609434c670b1286937";
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const PROJECT = {
  _id: ID,
  project_name: "Test Hills",
  project_type: "Reforestation",
  country: "Zambia",
  total_hectares: 274.67,
  full_name: "Jane Tester",
  email: "jane@example.org",
  is_project_eligible: true,
  eligibility_reasons: ["Average slope (3.57) is within acceptable limit (<30°)."],
  report_status: "Completed",
  analysis: [{ type: "Eligibility", status: "Completed", result: { eligibility_stats: { eligible_area_ha: 165.31, eligible_pct: 60.18 } } }],
};

function api(project: () => Response, extra: Record<string, () => Response> = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path === "/api/auth/me") return json(200, { success: true, data: { name: "Jay Client", initials: "JC", role: "Client" } });
    if (path === `/api/project/${ID}?view=status`) return project();
    const route = extra[path];
    if (route) return route();
    throw new Error(`unexpected ${path}`);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const view = (fetcher: typeof fetch, pollMs?: number) =>
  render(<ProjectView id={ID} support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} pollMs={pollMs} />);

afterEach(() => vi.unstubAllGlobals());

describe("ProjectView", () => {
  it("shows the project's figures, checks, analyses, details and contact", async () => {
    view(api(() => json(200, { success: true, data: PROJECT })));
    expect(await screen.findByRole("heading", { level: 1, name: /Test Hills/ })).toBeInTheDocument();
    expect(screen.getByText("Pre-feasible")).toBeInTheDocument();
    const band = within(document.querySelector<HTMLElement>(".dash-band")!);
    const figure = (label: string) => band.getByText(label, { selector: "dt" }).parentElement;
    expect(figure("Total area")).toHaveTextContent("275 ha");
    expect(figure("Eligible area")).toHaveTextContent("165 ha");
    expect(screen.getByText("All 1 checks met")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View the eligibility results" })).toHaveAttribute("href", `/project/${ID}?view=Eligibility`);
    expect(screen.getByText("Jane Tester")).toBeInTheDocument();
    expect(screen.getByText("jane@example.org")).toBeInTheDocument();
  });

  it("opens the report on the backend's page and downloads the PDF through the API's link", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api(() => json(200, { success: true, data: PROJECT }), { [`/api/report/${ID}/pdf`]: () => json(200, { success: true, data: { url: "https://files.example/report.pdf" } }) }));
    expect(await screen.findByRole("link", { name: "Open report" })).toHaveAttribute("href", `/project/${ID}?view=report`);
    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://files.example/report.pdf"));
  });

  it("shows a project it may not see, or a deleted one, as not found", async () => {
    view(api(() => json(404, { success: false, code: "PROJECT_NOT_FOUND", msg: "Project not found." })));
    expect(await screen.findByRole("heading", { name: "Project not found" })).toBeInTheDocument();
  });

  it("sends a session that ended to sign-in and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api(() => json(401, { success: false, code: "NOT_AUTHENTICATED" })));
    await waitFor(() => expect(assign).toHaveBeenCalledWith(`/login?next=%2Fproject%2F${ID}`));
  });

  it("asks again while an analysis is running, and stops once all is settled", async () => {
    let calls = 0;
    const fetcher = api(() => {
      calls += 1;
      const running = calls < 2;
      return json(200, { success: true, data: { ...PROJECT, analysis: [{ type: "Eligibility", status: running ? "Pending" : "Completed" }] } });
    });
    view(fetcher, 20);
    expect(await screen.findByText("Running")).toBeInTheDocument();
    expect(await screen.findByText("Completed")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 80));
    expect(calls).toBe(2);
  });
});
