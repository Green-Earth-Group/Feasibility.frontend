/**
 * /order/{id}/details, "Your details" (ISO/IEC 27001:2022 A.5.15 / A.8.3, A.8.28; GDPR Art. 5(1)(c), Art. 25): the
 * backend decides who sees the form; the page asks only what step 1 did not; saved details are refilled from the
 * order; the answers go to POST /api/intake/submit with the order and form_part=details, never in the address; and
 * the page goes on only to this order's own pages. Every value here is made up.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formBody } from "@/lib/orderForm.fixture";
import { OrderDetailsView, detailsGoTo } from "./OrderDetailsView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ID = "ordTest01";
const STEPS = ["Your project", "Method", "Your details", "Your study", "Payment"];

function details(overrides: Record<string, unknown> = {}, recap: Record<string, unknown> = {}) {
  return formBody({
    state: "form",
    ok: true,
    part: "details",
    edit: ID,
    zones: null,
    steps: STEPS,
    step_current: 3,
    page_heading: "Your details.",
    lede: "A few more questions about your project and your organisation.",
    cta: "Continue: choose your study",
    details_contact: false,
    details_back: "Back to the method",
    details_back_url: `/order/${ID}`,
    recap: { ref: "FE-TEST1", project_name: "Test Hills", country: "Kenya", hectares: "56", method: "Reforestation (VM0047)", saved: false, error_field: "", error_msg: "", ...recap },
    ...overrides,
  });
}

type Sent = { path: string; method: string; body?: BodyInit | null };

function api(routes: Record<string, () => Response>) {
  const sent: Sent[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    sent.push({ path, method: init?.method ?? "GET", body: init?.body });
    const route = routes[path];
    if (!route) throw new Error(`unexpected ${path}`);
    return route();
  }) as unknown as typeof fetch;
  return { fetcher, sent };
}

function view(fetcher: typeof fetch) {
  const navigate = vi.fn();
  render(<OrderDetailsView publicId={ID} signedIn={false} support="info@example.org" privacyUrl="https://example.org/privacy" fetcher={fetcher} navigate={navigate} />);
  return navigate;
}

const cont = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Continue" }));

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Project description"), "Planting native trees on test land.");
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
  await user.type(screen.getByLabelText("Job title"), "Lead");
  await user.type(screen.getByLabelText("VAT or tax registration number"), "BE0123456789");
  await user.type(screen.getByLabelText("Phone"), "+32 470 00 00 00");
  await user.type(screen.getByLabelText("Website or LinkedIn"), "example.org");
  await user.selectOptions(screen.getByLabelText("Country of your organisation"), "Belgium");
  await user.selectOptions(screen.getByLabelText("Size of your organisation"), "1–10");
  await cont(user);
}

describe("OrderDetailsView", () => {
  it("asks only what step 1 did not, with the order's line and the method, step 3 of 5", async () => {
    view(api({ [`/api/order/${ID}/details/page`]: () => json(200, details()) }).fetcher);
    await screen.findByLabelText("Project description");
    expect(screen.getByRole("heading", { level: 1, name: "Your details" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← Back to the method" })).toHaveAttribute("href", `/order/${ID}`);
    const order = screen.getByRole("complementary", { name: "Your order" });
    expect(order).toHaveTextContent("Order FE-TEST1 · Test Hills · Kenya · about 56 ha");
    expect(order).toHaveTextContent("Method: Reforestation (VM0047)");
    expect(within(order).getByText("Your details")).toHaveAttribute("aria-current", "step");
    const steps = screen.getByRole("list", { name: "Steps" });
    expect(within(steps).getAllByRole("listitem").map((li) => li.textContent?.replace(/^\d/, ""))).toEqual(["More about your project", "Scale and impact", "Land and rights", "Your organisation and you", "Anything else and send"]);
    expect(screen.queryByLabelText("Project name")).toBeNull();
    expect(screen.queryByLabelText("Project boundary (KML or KMZ)")).toBeNull();
  });

  it("sends the details with the order and their part, nothing of step 1, then goes on to the study", async () => {
    const user = userEvent.setup();
    const { fetcher, sent } = api({
      [`/api/order/${ID}/details/page`]: () => json(200, details()),
      "/api/intake/submit": () => json(201, { ok: true, order: ID, next: `/order/${ID}#study` }),
    });
    const navigate = view(fetcher);
    await fill(user);
    expect(screen.queryByLabelText("Email")).toBeNull();
    await user.type(screen.getByLabelText(/anything else/), "Nothing more.");
    await user.click(screen.getByRole("button", { name: "Continue: choose your study" }));
    expect(navigate).toHaveBeenCalledWith(`/order/${ID}#study`);
    const post = sent.find((s) => s.path === "/api/intake/submit")!;
    expect(post.method).toBe("POST");
    const body = post.body as FormData;
    expect(body.get("order")).toBe(ID);
    expect(body.get("form_part")).toBe("details");
    expect(body.get("project_description")).toBe("Planting native trees on test land.");
    expect(body.get("phone")).toBe("+32 470 00 00 00");
    for (const name of ["project_title", "kml_file", "email", "firstname", "study", "code", "utm_source"]) expect(body.has(name)).toBe(false);
  });

  it("asks the contact when the draft has none, and only then", async () => {
    const user = userEvent.setup();
    const draft = () => json(200, { answers: { project_description: "Test." }, business: {}, communications_consent: false });
    view(api({ [`/api/order/${ID}/details/page`]: () => json(200, details({ details_contact: true }, { saved: true })), [`/api/order/${ID}/draft`]: draft }).fetcher);
    await screen.findByLabelText("Project description");
    await user.click(screen.getByRole("button", { name: /Your organisation and you/ }));
    for (const label of ["Company or organisation name", "First name", "Last name", "Email", "Job title", "Phone"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
  });

  it("refills saved details from the order, and opens the field a refused text sits in", async () => {
    const { fetcher, sent } = api({
      [`/api/order/${ID}/details/page`]: () => json(200, details({}, { saved: true, error_field: "project_description", error_msg: "We do not study peat restoration." })),
      [`/api/order/${ID}/draft`]: () => json(200, { answers: { project_description: "Restoring peat on test land.", phone: "+32 470 11 11 11" }, business: { organisation: "Test Org", jobtitle: "Lead" }, communications_consent: true }),
    });
    view(fetcher);
    const text = await screen.findByLabelText("Project description");
    expect(text).toHaveValue("Restoring peat on test land.");
    expect(screen.getByText("We do not study peat restoration.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Some answers need another look.");
    expect(sent.map((s) => s.path)).toEqual([`/api/order/${ID}/details/page`, `/api/order/${ID}/draft`]);
  });

  it("goes back to step 2 while the method is not confirmed, and to the account for a paid order", async () => {
    const navigate = view(api({ [`/api/order/${ID}/details/page`]: () => json(200, { ok: false, state: "step", to: `/order/${ID}` }) }).fetcher);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(`/order/${ID}`));
    expect(detailsGoTo(`/account/orders/${ID}`, ID)).toBe(`/account/orders/${ID}`);
    expect(detailsGoTo("https://evil.example/order", ID)).toBeNull();
    expect(detailsGoTo("/order/another", ID)).toBeNull();
  });

  it("shows the same notice as step 2 to anyone else, and nothing of the order", async () => {
    view(
      api({
        [`/api/order/${ID}/details/page`]: () => json(404, { ok: false, state: "missing", kind: "missing", heading: "We could not find this order.", text: "The link may be old.", support: "info@example.org", signed_in: false }),
      }).fetcher,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "We could not find this order." })).toBeInTheDocument();
    expect(screen.queryByLabelText("Project description")).toBeNull();
  });

  it("says when the page could not load", async () => {
    view(api({ [`/api/order/${ID}/details/page`]: () => json(500, {}) }).fetcher);
    expect(await screen.findByRole("alert")).toHaveTextContent("Your details did not load.");
  });
});
