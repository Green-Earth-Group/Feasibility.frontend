import { ATTRIBUTION_KEY, BASE_KEY, DETAILS_PREFIX, fill, forget, forgetKept, keepAttribution, restorable, save, storedFields, withoutAttribution } from "./kept";

const DAY = 86_400_000;

function formWith(html: string): HTMLFormElement {
  const f = document.createElement("form");
  f.innerHTML = html;
  return f;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("storedFields", () => {
  it("keeps typed answers, never the email, file, hidden fields, honeypot or disabled controls", () => {
    const f = formWith(`
      <input name="project_title" value="Hill" />
      <input name="email" value="a@example.com" />
      <input type="file" name="kml_file" />
      <input type="hidden" name="study" value="x" />
      <input name="website_url" value="spam" />
      <input name="lastname" value="P" disabled />
      <select name="type_of_project"><option value="Reforestation" selected>R</option></select>
      <input type="checkbox" name="agree" checked />`);
    expect(storedFields(f)).toEqual({ project_title: "Hill", type_of_project: "Reforestation", agree: true });
  });
});

describe("restorable", () => {
  it("gives back fresh answers, minus prefilled fields and the marketing box", () => {
    save(localStorage, { project_title: "Hill", firstname: "T", communications_consent: true });
    expect(restorable(localStorage, ["firstname"])).toEqual({ project_title: "Hill" });
  });
  it("drops answers older than 7 days", () => {
    save(localStorage, { project_title: "Hill" }, Date.now() - 8 * DAY);
    expect(restorable(localStorage, [])).toBeNull();
    expect(localStorage.getItem(BASE_KEY)).toBeNull();
  });
  it("never gives back a field that must not be kept, even from an older copy", () => {
    localStorage.setItem(BASE_KEY, JSON.stringify({ at: Date.now(), fields: { email: "a@example.com", project_title: "Hill" } }));
    expect(restorable(localStorage, [])).toEqual({ project_title: "Hill" });
  });
  it("ignores unreadable copies", () => {
    localStorage.setItem(BASE_KEY, "{not json");
    expect(restorable(localStorage, [])).toBeNull();
  });
});

describe("forget and forgetKept", () => {
  it("forget drops step 1's copy; forgetKept drops stale details, or everything on sign out", () => {
    save(localStorage, { a: "1" });
    localStorage.setItem(`${DETAILS_PREFIX}old`, JSON.stringify({ at: Date.now() - 8 * DAY, fields: {} }));
    localStorage.setItem(`${DETAILS_PREFIX}new`, JSON.stringify({ at: Date.now(), fields: {} }));
    localStorage.setItem("other_app", "x");
    forgetKept(localStorage);
    expect(localStorage.getItem(`${DETAILS_PREFIX}old`)).toBeNull();
    expect(localStorage.getItem(`${DETAILS_PREFIX}new`)).not.toBeNull();
    expect(localStorage.getItem(BASE_KEY)).not.toBeNull();
    forgetKept(localStorage, true);
    expect(localStorage.getItem(`${DETAILS_PREFIX}new`)).toBeNull();
    expect(localStorage.getItem(BASE_KEY)).toBeNull();
    expect(localStorage.getItem("other_app")).toBe("x");
    save(localStorage, { a: "1" });
    forget(localStorage);
    expect(localStorage.getItem(BASE_KEY)).toBeNull();
  });
});

describe("fill", () => {
  it("puts values back into text, select, radio and checkbox controls", () => {
    const f = formWith(`
      <input name="t" />
      <select name="s"><option value="">-</option><option value="b">b</option></select>
      <input type="radio" name="r" value="1" /><input type="radio" name="r" value="2" />
      <input type="checkbox" name="c" />`);
    fill(f, { t: "x", s: "b", r: "2", c: true });
    expect((f.elements.namedItem("t") as HTMLInputElement).value).toBe("x");
    expect((f.elements.namedItem("s") as HTMLSelectElement).value).toBe("b");
    expect((f.querySelectorAll('input[name="r"]')[1] as HTMLInputElement).checked).toBe(true);
    expect((f.elements.namedItem("c") as HTMLInputElement).checked).toBe(true);
  });
});

describe("attribution", () => {
  it("keeps what the address gave for the session, and brings it back on a later page without it", () => {
    expect(keepAttribution(sessionStorage, { utm_source: "news", gclid: "" })).toEqual({ utm_source: "news", gclid: "" });
    expect(JSON.parse(sessionStorage.getItem(ATTRIBUTION_KEY)!)).toEqual({ utm_source: "news" });
    expect(keepAttribution(sessionStorage, { utm_source: "", gclid: "" })).toEqual({ utm_source: "news", gclid: "" });
  });
  it("takes the attribution out of the address", () => {
    expect(withoutAttribution("http://x/?utm_source=a&study=full#k", ["utm_source"])).toBe("/?study=full#k");
    expect(withoutAttribution("http://x/?study=full", ["utm_source"])).toBeNull();
  });
});
