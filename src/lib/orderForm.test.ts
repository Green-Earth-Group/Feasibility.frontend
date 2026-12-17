/**
 * The order form's rules in the browser (ISO/IEC 27001:2022 A.8.28 secure coding; GDPR Art. 5(1)(c) data
 * minimisation): the page sends only the fields the backend asks for, never a hidden field's stale answer, keeps the
 * backend's own messages, and goes on only to the order's own pages.
 */
import { BOUNDARY, ZONE_OPTIONS, formBody } from "./orderForm.fixture";
import {
  type ZoneAnswer,
  changeTreatment,
  emptyRow,
  fieldProblem,
  givenUp,
  needsBoundary,
  nextStep,
  readBoundary,
  readOrderForm,
  rowAnswer,
  stepOfField,
  submitBody,
  takenBy,
  wizardSteps,
  zoneProblems,
  zonesJson,
  draftValues, sentFields,
} from "./orderForm";

const form = readOrderForm(formBody());
const opts = form.zones!.options;
const view = readBoundary(BOUNDARY).zones!;

describe("readOrderForm", () => {
  it("reads the backend's answer, the zones' options included", () => {
    expect(form.ordersOpen).toBe(true);
    expect(form.methodCheck).toBe(true);
    expect(opts.roles).toHaveLength(4);
    expect(opts.treatments.find((t) => t.value === "agroforestry")?.system_required).toBe(true);
    expect(form.kml.maxBytes).toBe(5000);
  });

  it("survives a broken answer", () => {
    const empty = readOrderForm({ zones: { options: "{not json" } });
    expect(empty.ordersOpen).toBe(false);
    expect(empty.zones?.options.roles).toEqual([]);
    expect(readOrderForm(null).steps).toEqual([]);
  });
});

describe("wizardSteps", () => {
  it("asks the whole form in six steps, the short first step in four", () => {
    expect(wizardSteps(form).map((s) => s.key)).toEqual(["project", "boundary", "scale", "land", "about", "send"]);
    const short = readOrderForm(formBody({ part: "project" }));
    expect(wizardSteps(short).map((s) => s.key)).toEqual(["project", "boundary", "about", "send"]);
    expect(wizardSteps(short)[2].fields).toEqual(["firstname", "lastname", "organisation_name", "email"]);
  });

  it("places the backend's errors, a zone's on the boundary step", () => {
    const steps = wizardSteps(form);
    expect(stepOfField(steps, "zone-1-0-trees")).toBe(1);
    expect(stepOfField(steps, "phone")).toBe(4);
    expect(stepOfField(steps, "nonsense")).toBe(-1);
  });
});

describe("fieldProblem", () => {
  it("checks a field as the backend form does", () => {
    expect(fieldProblem(form, {}, "project_title")).toBe("Enter the name of the project.");
    expect(fieldProblem(form, { project_title: "  " }, "project_title")).not.toBe("");
    expect(fieldProblem(form, { phone: "+254 712 345 678" }, "phone")).toBe("");
    expect(fieldProblem(form, { phone: "12345" }, "phone")).not.toBe("");
    expect(fieldProblem(form, { company_website: "example.org" }, "company_website")).toBe("");
    expect(fieldProblem(form, { company_website: "example" }, "company_website")).not.toBe("");
    expect(fieldProblem(form, { tax_registration_number: "BE0123456789" }, "tax_registration_number")).toBe("");
    expect(fieldProblem(form, { tax_registration_number: "ABCDEF" }, "tax_registration_number")).not.toBe("");
    expect(fieldProblem(form, { total_estimated_project_life_years: "201" }, "total_estimated_project_life_years")).not.toBe("");
    expect(fieldProblem(form, { total_funding_requested_from_green_earth: "0" }, "total_funding_requested_from_green_earth")).toBe("");
  });

  it("asks the description always with the method check, else only for Other", () => {
    expect(fieldProblem(form, {}, "project_type__other")).not.toBe("");
    const plain = readOrderForm(formBody({ method_check: false }));
    expect(fieldProblem(plain, { type_of_project: "Reforestation" }, "project_type__other")).toBe("");
    expect(fieldProblem(plain, { type_of_project: "Other, please specify below." }, "project_type__other")).not.toBe("");
  });

  it("needs a boundary for a land project, and leaves the rest to the server with the method check", () => {
    expect(needsBoundary(form, { type_of_project: "Reforestation" })).toBe(true);
    expect(needsBoundary(form, { type_of_project: "Cookstoves" })).toBe(false);
    expect(needsBoundary(readOrderForm(formBody({ method_check: false })), { type_of_project: "Cookstoves" })).toBe(true);
  });
});

describe("zones", () => {
  const answers = (over: Record<number, ZoneAnswer> = {}): Record<number, ZoneAnswer> => ({
    0: { role: "outline", rows: [emptyRow()] },
    1: { role: "intervention", rows: [{ ...emptyRow(), treatment: "restoration", trees_per_ha: "800" }] },
    ...over,
  });

  it("are complete when every area has a role and each treatment its answers", () => {
    expect(zoneProblems(opts, view, answers())).toEqual([]);
  });

  it("name what is missing, under the area and treatment it belongs to", () => {
    const found = zoneProblems(opts, view, answers({ 0: { role: "", rows: [] }, 1: { role: "intervention", rows: [{ ...emptyRow(), treatment: "agroforestry" }, emptyRow()] } }));
    expect(found.map(([f]) => f)).toEqual(["zones", "zone-0-role", "zone-1-0-system", "zone-1-0-trees", "zone-1-0-area", "zone-1-1-treatment"]);
  });

  it("refuse an intervention area that another area covers", () => {
    const overlapped = { ...view, overlaps: [{ a: 0, b: 1, hectares: 20 }] };
    const both = answers({ 0: { role: "no_planting", rows: [] } });
    expect(givenUp(overlapped, both, view.parts[1])).toEqual([{ to: 0, hectares: 20 }]);
    expect(takenBy(overlapped, both, view.parts[1])?.number).toBe(1);
    expect(zoneProblems(opts, overlapped, both)).toContainEqual(["zone-1-role", "Nothing of this area is left: area 1 covers it."]);
  });

  it("preset a single default system, and treat an unknown treatment's density as unknown", () => {
    expect(changeTreatment(opts, emptyRow(), "boundary").system).toBe("hedgerow");
    expect(changeTreatment(opts, emptyRow(), "agroforestry").system).toBe("");
    expect(changeTreatment(opts, emptyRow(), "unknown").trees_unknown).toBe(true);
  });

  it("send only what a treatment asks", () => {
    const row = { ...emptyRow(), treatment: "grassland", trees_per_ha: "500", system: "alley", hedgerow_km: "2", land_use: "grazing" };
    expect(rowAnswer(opts, row)).toEqual({ treatment: "grassland", land_use: "grazing" });
    const unknown = { ...emptyRow(), treatment: "restoration", trees_per_ha: "500", trees_unknown: true };
    expect(rowAnswer(opts, unknown)).toEqual({ treatment: "restoration", trees_unknown: true });
    const hedge = { ...emptyRow(), treatment: "boundary", system: "hedgerow", trees_per_ha: "300", hedgerow_km: "1.5" };
    expect(rowAnswer(opts, hedge)).toEqual({ treatment: "boundary", system: "hedgerow", trees_per_ha: "300", hedgerow_km: "1.5", trees_unknown: false });
  });

  it("are written as the backend's zones_json, with each area's hash", () => {
    const json = JSON.parse(zonesJson(opts, view, answers(), "vcs"));
    expect(json).toEqual({
      parts: [
        { index: 0, role: "outline", hash: "h0" },
        { index: 1, role: "intervention", hash: "h1", rows: [{ treatment: "restoration", trees_per_ha: "800", trees_unknown: false }] },
      ],
      standard: "vcs",
    });
    expect(zonesJson(opts, null, {}, "vcs")).toBe("");
  });

  it("use the test options' messages", () => expect(opts.messages.summary).toBe(ZONE_OPTIONS.messages.summary));
});

describe("submitBody", () => {
  const values = {
    project_title: "Test Hills",
    type_of_project: "Reforestation",
    project_type__other: "Planting on test land",
    ownership_status: "Privately Owned",
    ownership_status__other: "stale answer",
    email: "tester@example.org",
  };

  it("sends the answers, the hidden fields and the honeypot, and no answer to a question not asked", () => {
    const body = submitBody({ form, values, file: null, zonesJson: "{}", communications: true, turnstileToken: "", honeypot: "" });
    expect(body.get("project_title")).toBe("Test Hills");
    expect(body.get("ownership_status__other")).toBeNull();
    expect(body.get("communications_consent")).toBe("true");
    expect(body.get("zones_json")).toBe("{}");
    expect(body.get("website_url")).toBe("");
    expect(body.get("utm_source")).toBe("mail");
    expect(body.get("form_part")).toBeNull();
    expect(body.get("cf-turnstile-response")).toBeNull();
  });

  it("sends the signed-in email, and the short first step's part", () => {
    const short = readOrderForm(formBody({ part: "project", signed_in_email: "account@example.org", turnstile_site_key: "test-key" }));
    const body = submitBody({ form: short, values, file: null, zonesJson: "", communications: true, turnstileToken: "tok", honeypot: "" });
    expect(body.get("email")).toBe("account@example.org");
    expect(body.get("form_part")).toBe("project");
    expect(body.get("project_description")).toBeNull();
    expect(body.get("communications_consent")).toBeNull();
    expect(body.get("cf-turnstile-response")).toBe("tok");
  });
});

describe("nextStep", () => {
  it.each([
    ["/order/abc123", "/order/abc123"],
    ["https://evil.example/order/x", null],
    ["//evil.example/order/x", null],
    ["/order//evil.example", null],
    ["/login", null],
    [42, null],
  ])("goes on from %s to %s", (input, out) => expect(nextStep(input)).toBe(out));
});

describe("the details part (\"Your details\", step 3 of a split order)", () => {
  const details = (extra: Record<string, unknown> = {}) =>
    readOrderForm(formBody({ part: "details", edit: "ordTest01", zones: null, details_contact: false, recap: { ref: "FE-TEST1", saved: false }, ...extra }));

  it("reads the part, the order it saves and its line, and refuses an order id that is not one", () => {
    const form = details();
    expect(form.part).toBe("details");
    expect(form.edit).toBe("ordTest01");
    expect(form.recap?.ref).toBe("FE-TEST1");
    expect(readOrderForm(formBody({ part: "details", edit: "../x" })).edit).toBe("");
    expect(readOrderForm(formBody({ part: "details", details_back_url: "https://evil.example" })).detailsBackUrl).toBe("");
  });

  it("asks every question step 1 did not, the contact only when the draft has none", () => {
    const fields = sentFields(details());
    expect(fields).toContain("project_description");
    expect(fields).toContain("phone");
    for (const f of ["project_title", "type_of_project", "country_detail_for_carbon_credit", "email", "firstname", "organisation_name"]) expect(fields).not.toContain(f);
    expect(sentFields(details({ details_contact: true }))).toEqual(expect.arrayContaining(["organisation_name", "firstname", "lastname", "email"]));
  });

  it("refills saved answers from the order under the form's names", () => {
    const { values, communications } = draftValues(details(), { answers: { phone: "+32 470 00 00 00", n: 3 }, business: { organisation: "Test Org", tax_registration_number: "BE0123456789" }, communications_consent: true });
    expect(values).toEqual({ phone: "+32 470 00 00 00", organisation_name: "Test Org", tax_registration_number: "BE0123456789" });
    expect(communications).toBe(true);
  });
});
