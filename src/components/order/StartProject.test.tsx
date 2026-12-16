import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectStepForm } from "@/components/forms/ProjectStepForm";
import { StartProjectPage } from "@/components/pages/StartProjectPage";
import { isProjectStep, servedHere, type OrderIntakeContext, type StartContext } from "@/lib/api/startContext";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readStartPage } from "@/lib/api/startContext";

const start: StartContext = readStartPage(readFileSync(join(__dirname, "__fixtures__/start-project.html"), "utf8"));
const ctx = start.context as OrderIntakeContext;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Project name"), "Hillside");
  await user.selectOptions(screen.getByLabelText("Project type"), "Reforestation");
  await user.type(screen.getByLabelText(ctx.describe.label), "Planting natives.");
  await user.selectOptions(screen.getByLabelText("Country of the project"), ctx.options.country_detail_for_carbon_credit[0].value);
  await user.type(screen.getByLabelText("First name"), "Test");
  await user.type(screen.getByLabelText("Last name"), "Person");
  await user.type(screen.getByLabelText("Company or organisation name"), "Example Org");
  await user.type(screen.getByLabelText("Email"), "test@example.com");
}

describe("StartProjectPage", () => {
  it("renders step 1 of 5 with the stepper, strip, form and support line", () => {
    const { container } = render(<StartProjectPage context={ctx} />);
    expect(screen.getByText("Step 1 of 5", { selector: ".fe-eyebrow" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Start your feasibility study." })).toBeInTheDocument();
    expect(container.querySelector(".fe-lede")).toHaveTextContent(ctx.lede);
    expect(within(screen.getByRole("list", { name: "Order progress" })).getAllByRole("listitem")).toHaveLength(5);
    expect(container.querySelector("#studyStrip")).toHaveTextContent(ctx.study_strip);
    expect(screen.getByRole("link", { name: ctx.support })).toHaveAttribute("href", `mailto:${ctx.support}`);
  });

  it("renders the form's fields, hidden fields and the hidden list of areas as the original", () => {
    const { container } = render(<ProjectStepForm context={ctx} />);
    const form = container.querySelector("form#orderForm")!;
    expect(form).toHaveAttribute("data-part", "project");
    expect(form).toHaveAttribute("novalidate");
    const type = screen.getByLabelText("Project type") as HTMLSelectElement;
    expect(type.options[0]).toHaveTextContent("Choose a project type");
    expect(type.querySelectorAll("[data-land]")).toHaveLength(ctx.land_types.length);
    expect(type.querySelectorAll("[data-scope-hint]")).toHaveLength(Object.keys(ctx.scope_hints).length);
    expect(container.querySelector('[data-field="kml_file"]')).toHaveAttribute("data-server-decides");
    expect(container.querySelector("#zonesBox")).not.toBeVisible();
    expect(container.querySelector("#zonesBox")).toHaveAttribute("data-options", ctx.zones!.options);
    expect(container.querySelector('input[name="form_part"]')).toHaveValue("project");
    expect(container.querySelectorAll("[data-attribution]")).toHaveLength(Object.keys(ctx.attribution).length);
    expect(screen.getByRole("link", { name: /Privacy Policy/ })).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("button", { name: ctx.cta })).toHaveClass("fe-btn", "fe-btn-amber", "order-cta");
  });

  it("shows the scope line only for the flagged types", async () => {
    const user = userEvent.setup();
    const { container } = render(<ProjectStepForm context={ctx} />);
    const scope = container.querySelector("#type_of_project-scope")!;
    expect(scope).toHaveTextContent("");
    const flagged = Object.keys(ctx.scope_hints)[0];
    await user.selectOptions(screen.getByLabelText("Project type"), flagged);
    expect(scope).toHaveTextContent(ctx.scope_hint);
    await user.selectOptions(screen.getByLabelText("Project type"), "Reforestation");
    expect(scope).toHaveTextContent("");
  });
});

describe("ProjectStepForm sending", () => {
  it("marks every missing answer with the server's message and focuses the first", async () => {
    const user = userEvent.setup();
    const fetcher = vi.fn();
    render(<ProjectStepForm context={ctx} fetcher={fetcher as unknown as typeof fetch} />);
    await user.click(screen.getByRole("button", { name: ctx.cta }));
    expect(fetcher).not.toHaveBeenCalled();
    expect(screen.getByText(ctx.messages.project_title)).toBeVisible();
    expect(screen.getByText(ctx.messages.email)).toBeVisible();
    expect(screen.getByLabelText("Project name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Project name")).toHaveFocus();
    // the method check's form leaves the file to the server
    expect(document.getElementById("kml_file-error")).not.toBeVisible();
    await user.type(screen.getByLabelText("Project name"), "X");
    expect(screen.queryByText(ctx.messages.project_title)).toBeNull();
  });

  it("posts the form and goes on to the method step", async () => {
    const user = userEvent.setup();
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const fetcher = vi.fn(async () => json(201, { ok: true, order: "ord123", next: "/order/ord123#method" }));
    render(<ProjectStepForm context={ctx} fetcher={fetcher as unknown as typeof fetch} />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: ctx.cta }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/order/ord123#method"));
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/intake/submit");
    const sent = init.body as FormData;
    expect(sent.get("form_part")).toBe("project");
    expect(sent.get("email")).toBe("test@example.com");
    vi.unstubAllGlobals();
  });

  it("puts the server's 422 messages under their fields and the rest above the form", async () => {
    const user = userEvent.setup();
    const fetcher = vi.fn(async () =>
      json(422, { ok: false, errors: [{ field: "email", msg: "Use a work address." }, { field: "mystery", msg: "Something else." }] }),
    );
    render(<ProjectStepForm context={ctx} fetcher={fetcher as unknown as typeof fetch} />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: ctx.cta }));
    expect(await screen.findByText("Use a work address.")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("Something else.");
    expect(screen.getByLabelText("Project name")).toHaveValue("Hillside");
  });

  it("offers Reload on FORM_CHANGED and says a network failure", async () => {
    const user = userEvent.setup();
    let call = 0;
    const fetcher = vi.fn(async () => {
      call += 1;
      if (call === 1) return json(409, { ok: false, code: "FORM_CHANGED", msg: "The form changed." });
      throw new TypeError("offline");
    });
    render(<ProjectStepForm context={ctx} fetcher={fetcher as unknown as typeof fetch} />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: ctx.cta }));
    expect(await screen.findByRole("button", { name: "Reload the page" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: ctx.cta }));
    expect(await screen.findByText(/The form did not reach us/)).toBeVisible();
  });

  it("checks a chosen file: refuses a wrong type at once, checks a KML with the backend", async () => {
    const fetcher = vi.fn(async () => json(200, { ok: true, polygons: 1, hectares: 1239.6 }));
    const { container } = render(<ProjectStepForm context={ctx} fetcher={fetcher as unknown as typeof fetch} />);
    const input = container.querySelector<HTMLInputElement>("#kml_file")!;
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(["x"], "site.shp")] } });
    });
    expect(container.querySelector("#kmlCheck")).toHaveTextContent(ctx.kml.extension);
    expect(container.querySelector("#kmlCheck")).toHaveClass("is-bad");
    expect(fetcher).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(["<kml/>"], "site.kml")] } });
    });
    await waitFor(() => expect(container.querySelector("#kmlCheck")).toHaveTextContent("Boundary OK: one area, about 1,240 ha."));
    expect(container.querySelector("#kmlStatus")).toHaveTextContent("site.kml · 6 bytes");
    expect(screen.getByRole("button", { name: "Choose another file" })).toBeInTheDocument();
  });
});

describe("reading the backend's short step 1", () => {
  it("reads the form's values from its HTML", () => {
    expect(start.page).toBe("order_intake");
    expect(ctx.orders_open).toBe(true);
    expect(ctx.part).toBe("project");
    expect(ctx.method_check).toBe(true);
    expect(ctx.steps).toEqual(["Your project", "Method", "Your details", "Study and payment", "Confirm your email"]);
    expect(ctx.step_current).toBe(1);
    expect(ctx.eyebrow).toBe("Step 1 of 5");
    expect(ctx.cta).toBe("Continue: check my project");
    expect(ctx.options.type_of_project[0]).toEqual({ value: "I don't know", label: expect.stringMatching(/^I don't know — /) });
    expect(ctx.options.country_detail_for_carbon_credit.length).toBeGreaterThan(200);
    expect(ctx.messages.project_title).toBe("Enter the name of the project.");
    expect(ctx.land_types).toContain("Reforestation");
    expect(Object.keys(ctx.scope_hints)).toHaveLength(3);
    expect(JSON.parse(ctx.zones!.options).field).toBe("zones_json");
    expect(ctx.zones!.standards.at(-1)).toEqual({ value: "not_decided", label: "Not decided yet" });
    expect(ctx.privacy_notice).toMatch(/^We keep your name.*is the controller\.$/);
    expect(ctx.privacy_url).toBe("https://www.feasibility.earth/privacy");
    expect(Object.keys(ctx.attribution)).toEqual(["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "cta"]);
    expect(ctx.signed_in_email).toBe("");
  });
});

describe("which start page this app serves", () => {
  it("serves the short step 1 only when switched on and only for a new, anonymous order", () => {
    expect(isProjectStep(start)).toBe(true);
    expect(servedHere(start, false)).toBe(false);
    expect(servedHere(start, true)).toBe(true);
    const signedIn = { ...start, context: { ...ctx, signed_in_email: "a@example.com" } };
    const edit = { ...start, context: { ...ctx, edit: "ord123" } };
    const long = { ...start, context: { ...ctx, part: "all" as const } };
    for (const s of [signedIn, edit, long]) expect(servedHere(s, true)).toBe(false);
    expect(servedHere({ ...start, context: { ...ctx, turnstile_site_key: "key" } }, true)).toBe(true);
  });
});
