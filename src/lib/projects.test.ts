/**
 * The projects pages' data (ISO/IEC 27001:2022 A.8.12 data leakage prevention, A.8.28 secure coding).
 * GDPR Art. 5(1)(f) and Art. 32: the new project's contact details travel in the request body, never in the URL.
 */
import { ApiError } from "@/lib/api/client";
import {
  DEFAULT_QUERY,
  EMPTY_PROJECT,
  MAX_BOUNDARY_BYTES,
  type NewProject,
  checkBoundaryFile,
  createErrorMessage,
  createForm,
  formatDate,
  listPath,
  phoneNumber,
  queryString,
  readProjectPage,
  readQuery,
  serverFieldErrors,
  validateProject,
} from "./projects";

const kml = (size = 10, name = "site.kml") => new File([new Uint8Array(size)], name, { type: "application/vnd.google-earth.kml+xml" });

const FILLED: NewProject = {
  ...EMPTY_PROJECT,
  project_name: "Test Hills",
  project_type: "Reforestation",
  project_description: "Restoring a test hillside.",
  country: "Kenya",
  project_size: "Less than 1,000 hectares",
  ownership_type: "Community / Indigenous",
  ownership_tenure_duration: "30–50 years",
  legal_rights: "Leasehold",
  full_name: "Jane Tester",
  email: "jane@example.org",
  dial: "KE",
  phone: "700 000000",
  job_title: "Programme Lead",
  company_name: "Test Org",
};

describe("the list's query", () => {
  it("reads the page's address, refusing anything it does not know", () => {
    expect(readQuery(new URLSearchParams("q=hill&type=Agroforestry&sort=project_name:asc&page=3"))).toEqual({
      search: "hill",
      type: "Agroforestry",
      sort: "project_name:asc",
      page: 3,
    });
    expect(readQuery(new URLSearchParams("type=Nope&sort=password:asc&page=-2"))).toEqual(DEFAULT_QUERY);
  });

  it("writes only what differs from the default into the address", () => {
    expect(queryString(DEFAULT_QUERY)).toBe("");
    expect(queryString({ ...DEFAULT_QUERY, search: " hill ", page: 2 })).toBe("?q=hill&page=2");
  });

  it("asks the API for one page in the chosen order", () => {
    expect(listPath({ search: "hill", type: "Agroforestry", sort: "total_hectares:desc", page: 2 })).toBe(
      "/api/project/list?page=2&limit=20&sort_field=total_hectares&sort_dir=desc&search=hill&project_type=Agroforestry",
    );
  });
});

describe("readProjectPage", () => {
  it("reads the rows with their progress and the paging", () => {
    const page = readProjectPage({
      data: [{ _id: "p1", project_name: "Hill", created_at: "2026-12-01 09:14:00", steps: { Eligibility: "done" }, eligible_pct: 50, carbon_tco2e: null }],
      pagination: { page: 2, total_pages: 3, total: 41 },
    });
    expect(page).toMatchObject({ page: 2, totalPages: 3, total: 41 });
    expect(page.rows[0]).toMatchObject({ id: "p1", name: "Hill", createdAt: "2026-12-01 09:14:00", eligiblePct: 50, carbon: null });
    expect(page.rows[0].steps.Eligibility).toBe("done");
    expect(page.rows[0].steps.Soil).toBe("not_started");
  });

  it("reads an odd answer as one empty page", () => {
    expect(readProjectPage(null)).toEqual({ rows: [], page: 1, totalPages: 1, total: 0 });
  });

  it("formats the backend's dates, and nothing else", () => {
    expect(formatDate("2026-12-01 09:14:00.123000")).toBe("1 Dec 2026");
    expect(formatDate("None")).toBe("");
  });
});

describe("validateProject", () => {
  it("passes a complete form", () => {
    expect(validateProject(FILLED, kml())).toEqual({});
  });

  it("names every missing field and the missing boundary", () => {
    const errors = validateProject(EMPTY_PROJECT, null);
    expect(Object.keys(errors).sort()).toEqual(
      [
        "company_name",
        "country",
        "email",
        "full_name",
        "job_title",
        "kml_file",
        "legal_rights",
        "ownership_tenure_duration",
        "ownership_type",
        "phone",
        "project_description",
        "project_name",
        "project_size",
        "project_type",
      ].sort(),
    );
  });

  it("checks the email, phone, website, callback and country", () => {
    const errors = validateProject(
      { ...FILLED, email: "jane@", phone: "+254 700", company_website: "example", callback_url: "http://example.org/hook", country: "Atlantis" },
      kml(),
    );
    expect(Object.keys(errors).sort()).toEqual(["callback_url", "company_website", "country", "email", "phone"]);
  });

  it("refuses a boundary that is not .kml or .kmz, empty, or over 20 MB", () => {
    expect(checkBoundaryFile(kml(10, "site.shp"))).toMatch(/\.kml or \.kmz/);
    expect(checkBoundaryFile(kml(0))).toMatch(/empty/);
    expect(checkBoundaryFile(kml(MAX_BOUNDARY_BYTES + 1, "big.KMZ"))).toMatch(/20 MB/);
    expect(checkBoundaryFile(kml(10, "SITE.KMZ"))).toBeNull();
  });
});

describe("createForm", () => {
  it("puts every field and the file in the body, with the dial code in front of the phone", () => {
    const form = createForm(FILLED, kml());
    expect(form.get("full_name")).toBe("Jane Tester");
    expect(form.get("email")).toBe("jane@example.org");
    expect(form.get("phone_number")).toBe("+254 700 000000");
    expect(form.get("project_type")).toBe("Reforestation");
    expect((form.get("kml_file") as File).name).toBe("site.kml");
  });

  it("leaves out optional fields that are empty", () => {
    const form = createForm(FILLED, kml());
    expect(form.has("company_website")).toBe(false);
    expect(form.has("callback_url")).toBe(false);
    expect(form.has("dial")).toBe(false);
  });

  it("sends a phone without a known country as typed", () => {
    expect(phoneNumber({ ...FILLED, dial: "" })).toBe("700 000000");
  });
});

describe("the backend's answers", () => {
  const invalid = new ApiError(422, "VALIDATION_ERROR", "Invalid request.", {
    errors: [
      { field: "email", msg: "value is not a valid email address" },
      { field: "phone_number", msg: "too long" },
      { field: "force_method", msg: "not for you" },
    ],
  });

  it("puts each field's error under that field, the phone number's under the phone", () => {
    expect(serverFieldErrors(invalid)).toEqual({ email: "value is not a valid email address", phone: "too long" });
  });

  it("says what went wrong over the form", () => {
    expect(createErrorMessage(invalid)).toMatch(/marked below/);
    expect(createErrorMessage(new ApiError(413, "PAYLOAD_TOO_LARGE", "x"))).toMatch(/20 MB/);
    expect(createErrorMessage(new ApiError(409, "PROJECT_ALREADY_EXISTS", "You already have a project with this name.", {}, "You already have a project with this name."))).toBe(
      "You already have a project with this name.",
    );
    expect(createErrorMessage(new Error("boom"))).toMatch(/couldn't create/);
  });
});
