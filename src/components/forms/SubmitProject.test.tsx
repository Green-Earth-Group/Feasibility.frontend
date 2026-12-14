import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "node-html-parser";
import { SubmitProjectPage } from "@/components/pages/SubmitProjectPage";
import { fetchSubmitContext, readSubmitPage } from "@/lib/api/submitContext";
import { readStartPage } from "@/lib/api/startContext";
import { SUBMIT_MESSAGES, formatSize, kmlProblem, sendSubmission } from "./submitProject";

/* Fixtures: templates/submit_project.html rendered by the backend's own context (option lists shortened). */
const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");
const OPEN = fixture("submit-open.html");
const CLOSED = fixture("submit-closed.html");
const ctx = readSubmitPage(OPEN);

afterEach(() => vi.restoreAllMocks());

describe("readSubmitPage", () => {
  it("reads the open page's options, messages, KML rules and consent texts", () => {
    expect(ctx.intake_open).toBe(true);
    expect(ctx.options.type_of_project.at(-1)).toEqual({ value: "Other, please specify below.", label: "Other" });
    expect(ctx.options.company_size[0]).toEqual({ value: "1–10", label: "1–10 people" });
    expect(ctx.options.project_readiness_level_prl.length).toBeGreaterThan(0);
    expect(ctx.messages.project_title).toBe("Enter the name of the project.");
    expect(ctx.show_values).toEqual({ project_type__other: "Other, please specify below.", ownership_status__other: "Other" });
    expect(ctx.readiness_hint).toContain(" ");
    expect(ctx.kml.max_bytes).toBe(5000000);
    expect(ctx.kml.hint).toContain("up to 5 MB");
    expect(ctx.consent.privacy_link_text).toBe("Privacy Policy");
    expect(ctx.consent.privacy_url).toMatch(/^https:\/\//);
    expect(ctx.consent.communications_label).not.toMatch(/optional/);
  });

  it("reads the closed page", () => {
    expect(readSubmitPage(CLOSED)).toMatchObject({ intake_open: false, rfp_url: "https://www.green.earth/projects/rfp" });
  });

  it("is the start page's submit_project state", () => {
    expect(readStartPage(OPEN).page).toBe("submit_project");
    expect(readStartPage(CLOSED).page).toBe("submit_project");
  });

  it("fetchSubmitContext answers null for another start state, and fails on an error", async () => {
    const answer = (body: string, status = 200) => vi.fn().mockResolvedValue(new Response(body, { status }));
    expect(await fetchSubmitContext("", null, answer(OPEN))).toMatchObject({ intake_open: true });
    expect(await fetchSubmitContext("", null, answer('<main id="main" class="fe-main"><div data-state="closed"></div></main>'))).toBeNull();
    await expect(fetchSubmitContext("", null, answer("", 500))).rejects.toThrow("500");
  });
});

describe("SubmitProjectPage", () => {
  it("renders the original's fields: every name, id, type and class", () => {
    const { container } = render(<SubmitProjectPage context={ctx} />);
    const original = parse(OPEN);
    const sig = (els: Array<{ getAttribute(n: string): string | null | undefined; tagName: string }>) =>
      els.map((e) => [e.tagName.toLowerCase(), e.getAttribute("id"), e.getAttribute("name") ?? null, e.getAttribute("type") ?? null, e.getAttribute("class") ?? null].join("|"));
    const sel = "form#submitForm input, form#submitForm select, form#submitForm textarea, form#submitForm button, form#submitForm [data-field]";
    expect(sig(Array.from(container.querySelectorAll(sel)))).toEqual(sig(original.querySelectorAll(sel)));
    const labels = (r: { querySelectorAll(s: string): ArrayLike<{ textContent: string | null }> }) => Array.from(r.querySelectorAll("form label, form legend, form .hint, form .legal")).map((l) => (l.textContent ?? "").replace(/\s+/g, " ").trim());
    expect(labels(container)).toEqual(labels(original as never));
    expect(container.querySelectorAll("option")).toHaveLength(original.querySelectorAll("option").length);
    expect(container.querySelector("[style]")).toBeNull();
  });

  it("renders the closed page", () => {
    render(<SubmitProjectPage context={readSubmitPage(CLOSED)} />);
    expect(screen.getByText(/Submissions are closed for now/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://www.green.earth/projects/rfp" })).toBeInTheDocument();
    expect(document.querySelector("form")).toBeNull();
  });

  it("shows the Other description only for Other", async () => {
    render(<SubmitProjectPage context={ctx} />);
    const other = document.getElementById("project_type__other") as HTMLInputElement;
    expect(other.closest(".field")).toHaveAttribute("hidden");
    expect(other).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText("Project type"), "Other, please specify below.");
    expect(other.closest(".field")).not.toHaveAttribute("hidden");
    expect(other).toBeEnabled();
  });
});

describe("checks", () => {
  it("KML: missing, wrong extension, too large", () => {
    const k = { max_bytes: 10, missing: "m", extension: "e", too_large: "t" };
    expect(kmlProblem(null, k)).toBe("m");
    expect(kmlProblem(new File(["x"], "a.shp"), k)).toBe("e");
    expect(kmlProblem(new File(["x".repeat(11)], "a.kml"), k)).toBe("t");
    expect(kmlProblem(new File(["x"], "a.KMZ"), k)).toBe("");
    expect(formatSize(999)).toBe("999 bytes");
    expect(formatSize(2500)).toBe("3 KB");
    expect(formatSize(2_500_000)).toBe("2.5 MB");
  });

  it("an empty submit marks every required field, focuses the first and sends nothing", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    render(<SubmitProjectPage context={ctx} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit project" }));
    expect(document.getElementById("project_title-error")).toHaveTextContent(ctx.messages.project_title);
    expect(document.getElementById("project_title-error")).not.toHaveAttribute("hidden");
    expect(document.getElementById("kml_file-error")).toHaveTextContent(ctx.kml.missing);
    expect(document.getElementById("kmlDrop")).toHaveClass("is-invalid");
    expect(document.getElementById("lastname-error")).toHaveAttribute("hidden");
    expect(screen.getByLabelText("Project name")).toHaveAttribute("aria-invalid", "true");
    expect(document.activeElement).toBe(screen.getByLabelText("Project name"));
    expect(spy).not.toHaveBeenCalled();
  });
});

async function fillIn() {
  const u = userEvent.setup();
  const pick = (label: string) => u.selectOptions(screen.getByLabelText(label), (screen.getByLabelText(label) as HTMLSelectElement).options[1].value);
  await u.type(screen.getByLabelText("Project name"), "Test Forest");
  await pick("Project type");
  await pick("Country of the project");
  await u.upload(document.getElementById("kml_file") as HTMLInputElement, new File(["<kml/>"], "site.kml", { type: "application/vnd.google-earth.kml+xml" }));
  await u.type(screen.getByLabelText("Project description"), "Planting on degraded land.");
  await pick("Project size");
  await pick("Project track");
  await u.type(screen.getByLabelText("Funding requested from Green Earth (€)"), "1000");
  await u.type(screen.getByLabelText("Project life (years)"), "30");
  await pick("Primary unit of impact");
  await u.type(screen.getByLabelText("Expected impact over the project life (units)"), "500");
  await u.click(document.querySelector('input[name="project_readiness_level_prl"]') as HTMLInputElement);
  await pick("Ownership status");
  await pick("Legal rights");
  await pick("Tenure duration");
  await u.type(screen.getByLabelText("First name"), "Ada");
  await u.type(screen.getByLabelText("Email"), "ada@example.com");
  await u.type(screen.getByLabelText("Phone"), "+31 20 123 4567");
  await u.type(screen.getByLabelText("Job title"), "Tester");
  await u.type(screen.getByLabelText("Organisation"), "Example Org");
  await u.type(screen.getByLabelText("Website or LinkedIn"), "example.com");
  await pick("Country of your organisation");
  await pick("Size of your organisation");
  await u.click(document.getElementById("consent_to_process") as HTMLInputElement);
  return u;
}

describe("sending", () => {
  const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });

  it("201: the thank-you with the reference replaces the form; the file and answers are posted once", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(json({ ok: true, reference: "FE-REF-1" }, 201));
    render(<SubmitProjectPage context={ctx} />);
    const u = await fillIn();
    expect(screen.getByText("site.kml · 6 bytes")).toHaveAttribute("id", "kmlStatus");
    await u.click(screen.getByRole("button", { name: "Submit project" }));
    await waitFor(() => expect(document.getElementById("thanks")).not.toHaveAttribute("hidden"));
    expect(document.getElementById("thanksName")).toHaveTextContent("Test Forest");
    expect(document.getElementById("thanksRef")).toHaveTextContent("FE-REF-1");
    expect(document.getElementById("submitForm")).toHaveAttribute("hidden");
    expect(document.getElementById("intro")).toHaveAttribute("hidden");
    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0];
    expect(url).toBe("/api/intake/submit");
    expect(init?.method).toBe("POST");
    const body = init?.body as FormData;
    expect(body.get("project_title")).toBe("Test Forest");
    // jsdom builds FormData from its own file list, which user-event cannot fill: the field is there, as in a browser.
    expect(body.has("kml_file")).toBe(true);
    expect(body.get("project_type__other")).toBeNull();
  });

  it("422: each message under its field, others above the form", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      json({ errors: [{ field: "email", msg: "Enter a real address." }, { field: "turnstile", msg: "Spam check failed." }] }, 422),
    );
    render(<SubmitProjectPage context={ctx} />);
    const u = await fillIn();
    await u.click(screen.getByRole("button", { name: "Submit project" }));
    await waitFor(() => expect(document.getElementById("email-error")).toHaveTextContent("Enter a real address."));
    expect(document.getElementById("formAlert")).toHaveTextContent("Spam check failed.");
    expect(screen.getByLabelText("Project name")).toHaveValue("Test Forest");
  });

  it.each([
    [429, SUBMIT_MESSAGES.tooMany],
    [404, SUBMIT_MESSAGES.closed],
    [500, SUBMIT_MESSAGES.server],
  ])("%i: one message above the form, answers kept", async (status, message) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(json({}, status));
    render(<SubmitProjectPage context={ctx} />);
    const u = await fillIn();
    await u.click(screen.getByRole("button", { name: "Submit project" }));
    await waitFor(() => expect(document.getElementById("formAlert")).toHaveTextContent(message));
    expect(document.getElementById("formAlert")).not.toHaveAttribute("hidden");
    expect(screen.getByLabelText("First name")).toHaveValue("Ada");
    expect(screen.getByRole("button", { name: "Submit project" })).toBeEnabled();
  });

  it("no network: says so", async () => {
    expect(await sendSubmission(new FormData(), vi.fn().mockRejectedValue(new TypeError("offline")))).toEqual({ kind: "alert", message: SUBMIT_MESSAGES.network });
    expect(await sendSubmission(new FormData(), vi.fn().mockResolvedValue(new Response("not json", { status: 502 })))).toEqual({ kind: "alert", message: SUBMIT_MESSAGES.server });
  });
});
