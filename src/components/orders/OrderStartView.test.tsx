/**
 * The order page (ISO/IEC 27001:2022 A.8.28 secure coding, A.8.12 data leakage prevention; GDPR Art. 5(1)(c),
 * Art. 13, Art. 25): the privacy notice is shown before anything is sent; the answers and the boundary file go to
 * POST /api/intake/submit in the multipart body, never in the address; nothing is sent until the form is complete;
 * the backend's errors show under their fields; and a sent form goes on only to the order's own pages.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BOUNDARY, formBody } from "@/lib/orderForm.fixture";
import { OrderStartView } from "./OrderStartView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (init?: RequestInit) => Response;

function api(routes: Record<string, Handler>) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    const route = Object.keys(routes).find((r) => path === r || path.startsWith(`${r}?`));
    if (!route) throw new Error(`unexpected ${path}`);
    return routes[route](init);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const kml = (size = 100, name = "site.kml") => new File([new Uint8Array(size)], name, { type: "application/vnd.google-earth.kml+xml" });

function view(fetcher: typeof fetch, { signedIn = false, navigate = vi.fn(), search = "?study=" } = {}) {
  render(<OrderStartView search={search} signedIn={signedIn} support="info@example.org" privacyUrl="https://example.org/privacy" fetcher={fetcher} navigate={navigate} />);
  return navigate;
}

const cont = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Continue" }));

/** Fills every step with test answers, ending on the last step. */
async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Project name"), "Test Hills");
  await user.selectOptions(screen.getByLabelText("Project type"), "Reforestation");
  await user.type(screen.getByLabelText("Describe your project in one or two sentences"), "Planting on test land.");
  await user.selectOptions(screen.getByLabelText("Country of the project"), "Kenya");
  await user.type(screen.getByLabelText("Project description"), "A test project.");
  await cont(user);

  await user.upload(screen.getByLabelText("Project boundary (KML or KMZ)"), kml());
  await screen.findByText(/Boundary OK: 2 areas/);
  await user.selectOptions(screen.getByLabelText("Treatment"), "restoration");
  await user.type(screen.getByLabelText("Trees per hectare"), "800");
  await cont(user);

  await user.selectOptions(screen.getByLabelText("Project size"), "Less than 1,000 hectares");
  await user.selectOptions(screen.getByLabelText("Project track"), "Full Project Development (End-to-End)");
  await user.type(screen.getByLabelText(/Funding requested/), "0");
  await user.type(screen.getByLabelText("Project life (years)"), "30");
  await user.selectOptions(screen.getByLabelText("Primary unit of impact"), "CO2 Removal");
  await user.type(screen.getByLabelText(/Expected impact/), "1000");
  await user.click(screen.getByLabelText("5"));
  await cont(user);

  await user.selectOptions(screen.getByLabelText("Ownership status"), "Privately Owned");
  await user.selectOptions(screen.getByLabelText("Legal rights"), "Yes");
  await user.selectOptions(screen.getByLabelText("Tenure duration"), "More than 40 years");
  await cont(user);

  await user.type(screen.getByLabelText("Company or organisation name"), "Test Org");
  await user.type(screen.getByLabelText("First name"), "Test");
  await user.type(screen.getByLabelText("Last name"), "Tester");
  await user.type(screen.getByLabelText("Job title"), "Lead");
  await user.type(screen.getByLabelText("VAT or tax registration number"), "BE0123456789");
  await user.type(screen.getByLabelText("Email"), "tester@example.org");
  await user.type(screen.getByLabelText("Phone"), "+32 470 00 00 00");
  await user.type(screen.getByLabelText("Website or LinkedIn"), "example.org");
  await user.selectOptions(screen.getByLabelText("Country of your organisation"), "Belgium");
  await user.selectOptions(screen.getByLabelText("Size of your organisation"), "1–10");
  await cont(user);
}

describe("OrderStartView", () => {
  it("asks the backend for the form with the address's query, in the console's plain frame when signed out", async () => {
    const fetcher = api({ "/api/intake/form": () => json(200, formBody()) });
    view(fetcher, { search: "?code=TEST1&utm_source=mail" });
    expect(await screen.findByLabelText("Project name")).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith("/api/intake/form?code=TEST1&utm_source=mail", expect.objectContaining({ credentials: "same-origin" }));
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", `/login?next=${encodeURIComponent("/?code=TEST1&utm_source=mail")}`);
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
  });

  it("shows the signed-in visitor's own menu", async () => {
    const fetcher = api({
      "/api/intake/form": () => json(200, formBody({ signed_in_email: "account@example.org" })),
      "/api/auth/me": () => json(200, { success: true, data: { name: "Test Tester", initials: "TT", email: "account@example.org", role: "Customer" } }),
    });
    view(fetcher, { signedIn: true });
    expect(await screen.findByLabelText("Project name")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start a new study" })).toHaveAttribute("aria-current", "page");
  });

  it("says when orders are closed, and when the form does not load", async () => {
    view(api({ "/api/intake/form": () => json(200, { ok: true, orders_open: false, support: "info@example.org", rfp_url: "" }) }));
    expect(await screen.findByRole("heading", { name: "New orders open soon" })).toBeInTheDocument();
  });

  it("says when the form does not load", async () => {
    view(api({ "/api/intake/form": () => json(500, {}) }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The order form did not load");
  });

  it("checks only the step on screen, with the backend's messages, and sends nothing", async () => {
    const fetcher = api({ "/api/intake/form": () => json(200, formBody()) });
    view(fetcher);
    const user = userEvent.setup();
    await screen.findByLabelText("Project name");
    await cont(user);
    expect(screen.getByText("Enter the name of the project.")).toBeInTheDocument();
    expect(screen.getByLabelText("Project name")).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Your project" })).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("refuses a file that is not a boundary, without sending it", async () => {
    const fetcher = api({ "/api/intake/form": () => json(200, formBody()) });
    view(fetcher);
    const user = userEvent.setup({ applyAccept: false });
    await user.type(await screen.findByLabelText("Project name"), "Test Hills");
    await user.selectOptions(screen.getByLabelText("Project type"), "Reforestation");
    await user.type(screen.getByLabelText("Describe your project in one or two sentences"), "Planting.");
    await user.selectOptions(screen.getByLabelText("Country of the project"), "Kenya");
    await user.type(screen.getByLabelText("Project description"), "A test project.");
    await cont(user);
    await user.upload(screen.getByLabelText("Project boundary (KML or KMZ)"), kml(10, "notes.pdf"));
    expect(screen.getByText("Only .kml and .kmz files are accepted.")).toBeInTheDocument();
    await user.upload(screen.getByLabelText("Project boundary (KML or KMZ)"), kml(6000));
    expect(screen.getByText("The file is too large.")).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("asks what each area of the file is before going on", async () => {
    const fetcher = api({ "/api/intake/form": () => json(200, formBody()), "/api/intake/boundary-check": () => json(200, BOUNDARY) });
    view(fetcher);
    const user = userEvent.setup({ applyAccept: false });
    await user.type(await screen.findByLabelText("Project name"), "Test Hills");
    await user.selectOptions(screen.getByLabelText("Project type"), "Reforestation");
    await user.type(screen.getByLabelText("Describe your project in one or two sentences"), "Planting.");
    await user.selectOptions(screen.getByLabelText("Country of the project"), "Kenya");
    await user.type(screen.getByLabelText("Project description"), "A test project.");
    await cont(user);
    await user.upload(screen.getByLabelText("Project boundary (KML or KMZ)"), kml());
    const list = await screen.findByRole("list", { name: "The areas in your file" });
    expect(within(list).getAllByLabelText("What is this area?").map((s) => (s as HTMLSelectElement).value)).toEqual(["outline", "intervention"]);
    await cont(user);
    expect(screen.getByText("Some areas of your file need an answer.")).toBeInTheDocument();
    expect(screen.getByText("Choose a treatment.")).toBeInTheDocument();
    expect(screen.getByLabelText("Treatment")).toHaveFocus();
  });

  it("sends the whole form in the body, then goes on to the order's page", async () => {
    let sent: FormData | null = null;
    const fetcher = api({
      "/api/intake/form": () => json(200, formBody()),
      "/api/intake/boundary-check": () => json(200, BOUNDARY),
      "/api/intake/submit": (init) => {
        sent = init?.body as FormData;
        return json(201, { ok: true, order: "ord1", next: "/order/ord1" });
      },
    });
    const navigate = view(fetcher);
    const user = userEvent.setup({ applyAccept: false });
    await fill(user);

    expect(screen.getByRole("heading", { name: "Privacy and send" })).toBeInTheDocument();
    expect(screen.getByText(/We use your details to create your account/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue: check my project" }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/order/ord1"));
    const call = fetcher.mock.calls.find(([p]) => p === "/api/intake/submit");
    expect(call?.[1]).toMatchObject({ method: "POST" });
    expect(String(call?.[0])).not.toContain("example.org");
    const body = sent as unknown as FormData;
    expect(body.get("email")).toBe("tester@example.org");
    expect(body.get("kml_file")).toBeInstanceOf(File);
    expect(body.get("project_readiness_level_prl")).toBe("5");
    expect(body.get("communications_consent")).toBeNull();
    expect(JSON.parse(String(body.get("zones_json")))).toMatchObject({ parts: [{ index: 0, role: "outline" }, { index: 1, role: "intervention", rows: [{ treatment: "restoration", trees_per_ha: "800" }] }] });
  });

  it("shows the backend's errors under their fields, on their step", async () => {
    const fetcher = api({
      "/api/intake/form": () => json(200, formBody()),
      "/api/intake/boundary-check": () => json(200, BOUNDARY),
      "/api/intake/submit": () => json(422, { ok: false, code: "VALIDATION", msg: "Check the form.", errors: [{ field: "phone", msg: "That phone number does not work." }] }),
    });
    const navigate = view(fetcher);
    const user = userEvent.setup({ applyAccept: false });
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Continue: check my project" }));
    expect(await screen.findByText("That phone number does not work.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your organisation and you" })).toBeInTheDocument();
    expect(screen.getByLabelText("Phone")).toHaveFocus();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("never follows an answer to a page that is not the order's", async () => {
    const fetcher = api({
      "/api/intake/form": () => json(200, formBody()),
      "/api/intake/boundary-check": () => json(200, BOUNDARY),
      "/api/intake/submit": () => json(201, { ok: true, order: "ord1", next: "https://evil.example/order/x" }),
    });
    const navigate = view(fetcher);
    const user = userEvent.setup({ applyAccept: false });
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Continue: check my project" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong on our side");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("says why a send was refused (too many tries)", async () => {
    const fetcher = api({
      "/api/intake/form": () => json(200, formBody()),
      "/api/intake/boundary-check": () => json(200, BOUNDARY),
      "/api/intake/submit": () => json(429, {}),
    });
    view(fetcher);
    const user = userEvent.setup({ applyAccept: false });
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Continue: check my project" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts");
  });
});
