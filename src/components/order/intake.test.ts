import { INTAKE_MESSAGES, boundaryOkLine, formatSize, hectares, kmlProblem, submitOutcome, textProblem } from "./intake";

const kml = { max_bytes: 5_000_000, limit: "5 MB", missing: "Upload it.", extension: "Only kml.", too_large: "Too large." };

describe("kmlProblem", () => {
  it("asks for a file unless the server decides or the order keeps one", () => {
    expect(kmlProblem(null, kml, { state: "none" }, false)).toBe("Upload it.");
    expect(kmlProblem(null, kml, { state: "none" }, true)).toBe("");
    expect(kmlProblem(null, kml, { state: "kept" }, false)).toBe("");
  });
  it("refuses other extensions, files without one, and large files", () => {
    expect(kmlProblem({ name: "site.shp", size: 10 }, kml, { state: "none" }, true)).toBe("Only kml.");
    expect(kmlProblem({ name: "kml", size: 10 }, kml, { state: "none" }, true)).toBe("Only kml.");
    expect(kmlProblem({ name: "Site.KMZ", size: 10 }, kml, { state: "none" }, true)).toBe("");
    expect(kmlProblem({ name: "a.kml", size: 5_000_001 }, kml, { state: "none" }, true)).toBe("Too large.");
  });
  it("keeps the check's refusal", () => {
    expect(kmlProblem({ name: "a.kml", size: 1 }, kml, { state: "refused", message: "No polygon." }, true)).toBe("No polygon.");
  });
});

describe("formatting", () => {
  it("formats sizes and hectares as the original", () => {
    expect(formatSize(999)).toBe("999 bytes");
    expect(formatSize(12_345)).toBe("12 KB");
    expect(formatSize(2_345_678)).toBe("2.3 MB");
    expect(hectares(1239.6)).toBe("1,240");
    expect(hectares("x")).toBe("0");
  });
});

describe("boundaryOkLine", () => {
  it("says one area, the largest of several, or the listed areas", () => {
    expect(boundaryOkLine({ polygons: 1, hectares: 12.4 }, false)).toBe("Boundary OK: one area, about 12 ha.");
    expect(boundaryOkLine({ polygons: 3, hectares: 50, largest_used: true }, false)).toMatch(/^Several areas found: we analyse the largest one, about 50 ha\./);
    const zones = { parts: [{ polygons: 1 }, { polygons: 1 }] };
    expect(boundaryOkLine({ polygons: 2, hectares: 9, zones }, true)).toBe("Boundary OK: 2 areas, about 9 ha in all. Tell us below what each area is.");
    expect(boundaryOkLine({ polygons: 2, hectares: 9, zones }, false)).toBe("Boundary OK: one area, about 9 ha.");
  });
});

describe("textProblem", () => {
  it("requires a value and a valid one", () => {
    expect(textProblem("  ", true, "Enter it.")).toBe("Enter it.");
    expect(textProblem("", false, "Enter it.")).toBe("");
    expect(textProblem("x", true, "Enter it.", { valid: false })).toBe("Enter it.");
    expect(textProblem("x", true, "Enter it.", { valid: true })).toBe("");
  });
});

describe("submitOutcome", () => {
  it("goes on only to an order address", () => {
    expect(submitOutcome(201, { ok: true, next: "/order/abc#method", order: "abc" })).toEqual({ kind: "next", to: "/order/abc#method", order: "abc" });
    expect(submitOutcome(201, { ok: true, next: "https://evil.example/order/x" })).toEqual({ kind: "alert", msg: INTAKE_MESSAGES.server });
  });
  it("places 422 field errors, says 409 with its code, and the rest above the form", () => {
    expect(submitOutcome(422, { errors: [{ field: "email", msg: "Bad." }] })).toEqual({ kind: "fields", errors: [{ field: "email", msg: "Bad." }] });
    expect(submitOutcome(409, { msg: "Reload.", code: "FORM_CHANGED" })).toMatchObject({ kind: "conflict", code: "FORM_CHANGED" });
    expect(submitOutcome(503, { msg: "Down." })).toEqual({ kind: "alert", msg: "Down." });
    expect(submitOutcome(429, null)).toEqual({ kind: "alert", msg: INTAKE_MESSAGES.tooMany });
    expect(submitOutcome(404, null)).toEqual({ kind: "alert", msg: INTAKE_MESSAGES.closed });
    expect(submitOutcome(500, null)).toEqual({ kind: "alert", msg: INTAKE_MESSAGES.server });
  });
});
