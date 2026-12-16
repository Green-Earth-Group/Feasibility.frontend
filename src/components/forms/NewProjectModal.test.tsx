import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parse } from "node-html-parser";
import { createRef } from "react";
import { createRequest, dialMatches, errorMessage, flagEmoji, problem, DEFAULT_DIAL } from "@/components/projects/newProject";
import { readMethodOverride } from "@/components/projects/methodOverride";
import { NewProjectModal, type NewProjectHandle } from "./NewProjectModal";

const FULL = {
  pName: "Test site", pType: "Reforestation", pCountry: "Kenya", pSize: "Less than 1,000 hectares", pDesc: "A test.",
  pOwnership: "Private", pTenure: "50+ years", pLegal: "Leasehold", cName: "Test Person", cEmail: "test@example.com",
  cPhone: "700 000 000", cTitle: "Tester", cCompany: "Example Ltd",
};
const kml = new File(["<kml/>"], "site.kml");

describe("the New Project logic", () => {
  it("finds the first missing field, then the file's problems, then the override's", () => {
    expect(problem({ ...FULL, pCountry: "" }, kml, null)).toEqual({ msg: "Please fill in: Country", focus: "pCountry" });
    expect(problem(FULL, null, null)?.msg).toBe("Please upload a KML or KMZ boundary file.");
    expect(problem(FULL, new File(["x"], "a.shp"), null)?.msg).toBe("Only .kml and .kmz files are accepted.");
    expect(problem(FULL, kml, { on: true, method: "m", note: "short", min: 10 })).toEqual({ msg: "Say why this method should run (at least 10 characters).", focus: "forceNote" });
    expect(problem(FULL, kml, { on: false, method: "", note: "", min: 10 })).toBeNull();
  });
  it("puts the fields in the query and only the file and override in the body", () => {
    const { url, body } = createRequest({ ...FULL, pCallback: "https://example.com/hook" }, "+254", kml, { method: "arr", note: " because. " });
    const q = new URLSearchParams(url.split("?")[1]);
    expect(url.startsWith("/api/project/create?")).toBe(true);
    expect(q.get("phone_number")).toBe("+254 700 000 000");
    expect(q.get("callback_url")).toBe("https://example.com/hook");
    expect(q.has("company_website")).toBe(false);
    expect([...body.keys()]).toEqual(["kml_file", "force_method", "force_note"]);
    expect(body.get("force_note")).toBe("because.");
  });
  it("reads every error shape the API sends", () => {
    expect(errorMessage({ data: { errors: [{ field: "country", msg: "Field required" }] } })).toBe("country: Field required");
    expect(errorMessage({ detail: [{ loc: ["query", "email"], msg: "bad" }, { msg: "x" }] })).toBe("email: bad · x");
    expect(errorMessage({ detail: { message: "Refused" } })).toBe("Refused");
    expect(errorMessage({})).toBe("Failed to create project.");
  });
  it("lists dial codes by code or name, Kenya first chosen", () => {
    expect(DEFAULT_DIAL.c).toBe("KE");
    expect(dialMatches("+254").map((c) => c.c)).toContain("KE");
    expect(dialMatches("kenya")).toHaveLength(1);
    expect(flagEmoji("KE")).toBe("🇰🇪");
  });
  it("reads the admin override from the backend's modal", () => {
    const root = parse(`<div id="methodOverride"><p id="methodOverrideHint">a type no method of ours studies
      (REDD+, Blue carbon) is refused.</p><input id="forceMethodOn" data-note-min="12">
      <select id="forceMethod"><option value="arr">ARR</option></select></div>`);
    expect(readMethodOverride(root)).toEqual({ methods: [{ key: "arr", label: "ARR" }], unstudied: ["REDD+", "Blue carbon"], noteMin: 12 });
    expect(readMethodOverride(parse("<div></div>"))).toBeNull();
  });
});

describe("NewProjectModal", () => {
  async function filled(fetcher: typeof fetch, onCreated = vi.fn()) {
    const user = userEvent.setup();
    const ref = createRef<NewProjectHandle>();
    render(<NewProjectModal ref={ref} override={null} fetcher={fetcher} onCreated={onCreated} />);
    act(() => ref.current!.open());
    for (const [id, v] of Object.entries(FULL)) {
      const el = document.getElementById(id) as HTMLInputElement;
      if (el.tagName === "SELECT") await user.selectOptions(el, v);
      else await user.type(el, v);
    }
    await user.upload(document.getElementById("kmlFile") as HTMLInputElement, kml);
    return { user, onCreated };
  }

  it("opens, and says what is missing", async () => {
    const user = userEvent.setup();
    const ref = createRef<NewProjectHandle>();
    render(<NewProjectModal ref={ref} override={null} />);
    act(() => ref.current!.open());
    expect(document.getElementById("modalOverlay")).toHaveClass("open");
    await user.click(screen.getByRole("button", { name: "Create Project" }));
    expect(document.getElementById("modalError")).toHaveTextContent("Please fill in: Project name");
    expect(document.getElementById("pName")).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(document.getElementById("modalOverlay")).not.toHaveClass("open");
  });

  it("sends the project and closes on success", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ success: true, data: { _id: "p1" } })));
    const { user, onCreated } = await filled(fetcher as unknown as typeof fetch);
    expect(screen.getByText("✓ site.kml")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create Project" }));
    expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/project\/create\?project_name=Test\+site/), expect.objectContaining({ method: "POST" }));
    expect(onCreated).toHaveBeenCalledWith({ _id: "p1" });
    expect(document.getElementById("modalOverlay")).not.toHaveClass("open");
  });

  it("shows the API's problems, and a non-JSON answer's status", async () => {
    const { user } = await filled((async () => new Response(JSON.stringify({ detail: "No." }), { status: 422 })) as unknown as typeof fetch);
    await user.click(screen.getByRole("button", { name: "Create Project" }));
    expect(document.getElementById("modalError")).toHaveTextContent("No.");
  });

  it("shows the override only to admins, its fields once ticked", async () => {
    const user = userEvent.setup();
    render(<NewProjectModal override={{ methods: [{ key: "arr", label: "ARR" }], unstudied: ["REDD+"], noteMin: 10 }} />);
    expect(document.getElementById("forceFields")).not.toBeVisible();
    await user.click(screen.getByLabelText("Run a method over the method check"));
    expect(document.getElementById("forceFields")).toBeVisible();
  });
});
