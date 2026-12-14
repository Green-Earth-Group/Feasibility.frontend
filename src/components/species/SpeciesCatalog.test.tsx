import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SpeciesCatalogPage } from "@/components/pages/SpeciesCatalogPage";
import type { Identity } from "@/components/workspace/identity";
import { collect, emptyForm, errorText, formFrom, listQuery, pageRange, readCatalog, shown, validate } from "./catalog";

const identity: Identity = { name: "Test Admin", email: "admin@example.com", initials: "TA", role: "Admin", roleKey: "admin", canCreate: true, projectCount: "2" };

const SP = { _id: "s1", species_name: "Testus exampleus", common_name: "Example tree", family: "Fakeaceae", wood_density: 0.5, growth_rate_class: "fast", height_average_m: 14, dbh_average_cm: 22, data_source: "manual", is_active: true, countries: ["Kenya", "Uganda"], biome_tags: [] };
const LIST = { success: true, data: { items: [SP, { _id: "s2", species_name: "Otherus", is_active: false }], total: 2, total_pages: 1 } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Answers the list with LIST and anything else with `other`. */
function backend(other: (url: string, init?: RequestInit) => Response = () => json({ success: true })) {
  return vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => (!init?.method ? json(LIST) : other(String(url), init)));
}

describe("the catalog logic", () => {
  it("builds the query, the page range and the shown range", () => {
    expect(listQuery(2, 25, "acacia")).toBe("page=2&page_size=25&search=acacia");
    expect(listQuery(1, 50, "")).toBe("page=1&page_size=50");
    expect(pageRange(1, 3)).toEqual([1, 2, 3]);
    expect(pageRange(5, 10)).toEqual([1, "…", 4, 5, 6, "…", 10]);
    expect(shown(2, 50, 120)).toEqual([51, 100]);
    expect(shown(1, 50, 0)).toEqual([0, 0]);
  });
  it("fills, collects and validates the form as the original", () => {
    const f = formFrom(SP);
    expect(f.fCountries).toBe("Kenya, Uganda");
    expect(f.fDataSource).toBe("manual");
    const body = collect({ ...f, fCrK: " 0.2 ", fNotes: "  " });
    expect(body).toMatchObject({ species_name: "Testus exampleus", wood_density: 0.5, countries: ["Kenya", "Uganda"], biome_tags: [], cr_k: 0.2, notes: null, height_conservative_m: null });
    expect(validate(collect(emptyForm()))?.message).toBe("Scientific name is required.");
    expect(validate(collect({ ...emptyForm(), fSpeciesName: "X" }))?.field).toBe("fWoodDensity");
    expect(validate(collect({ ...f, fCrShape: "1" }))?.field).toBe("fCrShape");
    expect(validate(collect({ ...f, fCrK: "-1" }))?.field).toBe("fCrK");
    expect(validate(body)).toBeNull();
  });
  it("reads the list and the errors", () => {
    expect(readCatalog(LIST).total).toBe(2);
    expect(() => readCatalog({})).toThrow();
    expect(errorText({ detail: "Species 'X' already exists" }, "Request failed")).toBe("Error: Species 'X' already exists");
    expect(errorText({ detail: [{ msg: "bad value" }] }, "Request failed")).toBe("Error: bad value");
    expect(errorText(null, "Delete failed")).toBe("Error: Delete failed");
  });
});

describe("SpeciesCatalogPage", () => {
  afterEach(() => vi.restoreAllMocks());

  it("lists the species with their badges and the count", async () => {
    const fetcher = backend();
    render(<SpeciesCatalogPage identity={identity} fetcher={fetcher} />);
    expect(await screen.findByText("Testus exampleus")).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith("/api/species-catalog?page=1&page_size=50", expect.objectContaining({ headers: { "Content-Type": "application/json" } }));
    expect(screen.getByText("2 species in catalog")).toHaveAttribute("id", "headSub");
    expect(screen.getByText("0.500")).toHaveClass("sc-td-strong");
    expect(screen.getByText("fast")).toHaveClass("badge", "badge-fast");
    expect(screen.getByText("Inactive")).toHaveClass("badge-inactive");
    expect(document.querySelector("[style]")).toBeNull();
  });

  it("says when the list fails or is empty", async () => {
    const { unmount } = render(<SpeciesCatalogPage identity={identity} fetcher={vi.fn(async () => json({ detail: "Not allowed" }, 403))} />);
    expect(await screen.findByText("Could not load catalog")).toBeInTheDocument();
    expect(screen.getByText("Error: Not allowed")).toBeInTheDocument();
    unmount();
    render(<SpeciesCatalogPage identity={identity} fetcher={vi.fn(async () => json({ data: { items: [], total: 0, total_pages: 0 } }))} />);
    expect(await screen.findByText("No species found")).toBeInTheDocument();
  });

  it("searches after a pause", async () => {
    const fetcher = backend();
    render(<SpeciesCatalogPage identity={identity} fetcher={fetcher} />);
    await screen.findByText("Testus exampleus");
    fireEvent.change(screen.getByPlaceholderText("Search species or common name…"), { target: { value: " acacia " } });
    await waitFor(() => expect(fetcher).toHaveBeenLastCalledWith("/api/species-catalog?page=1&page_size=50&search=acacia", expect.anything()));
  });

  it("adds a species with POST, and shows a validation message first", async () => {
    const user = userEvent.setup();
    const fetcher = backend(() => json({ success: true }, 201));
    render(<SpeciesCatalogPage identity={identity} fetcher={fetcher} />);
    await screen.findByText("Testus exampleus");
    await user.click(screen.getByRole("button", { name: "Add Species" }));
    expect(document.getElementById("formModal")).toHaveClass("open");
    await user.click(screen.getByRole("button", { name: "Save Species" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Scientific name is required.");
    expect(screen.getByLabelText("Scientific Name *")).toHaveFocus();
    await user.type(screen.getByLabelText("Scientific Name *"), "Newus");
    await user.type(screen.getByLabelText("Wood Density (g/cm³) *"), "0.6");
    await user.click(screen.getByRole("button", { name: "Save Species" }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledWith("/api/species-catalog", expect.objectContaining({ method: "POST" })));
    const body = JSON.parse(String(fetcher.mock.calls.find((c) => c[1]?.method === "POST")![1]!.body));
    expect(body).toMatchObject({ species_name: "Newus", wood_density: 0.6, data_source: "manual", countries: [] });
    await waitFor(() => expect(document.getElementById("formModal")).not.toHaveClass("open"));
    await waitFor(() => expect(screen.getByText("Species created")).toHaveAttribute("id", "toast"));
  });

  it("edits with PUT and shows the server's error", async () => {
    const user = userEvent.setup();
    const fetcher = backend(() => json({ detail: "Species not found" }, 404));
    render(<SpeciesCatalogPage identity={identity} fetcher={fetcher} />);
    await screen.findByText("Testus exampleus");
    await user.click(screen.getAllByTitle("Edit")[0]!);
    expect(screen.getByRole("heading", { name: "Edit Species" })).toBeInTheDocument();
    expect(screen.getByLabelText("Scientific Name *")).toHaveValue("Testus exampleus");
    await user.click(screen.getByRole("button", { name: "Update Species" }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledWith("/api/species-catalog/s1", expect.objectContaining({ method: "PUT" })));
    expect(await screen.findByText("Error: Species not found")).toHaveClass("modal-error", "visible");
  });

  it("deactivates with DELETE after confirming, and shows a failure", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const fetcher = backend(() => json({ detail: "Species not found" }, 404));
    render(<SpeciesCatalogPage identity={identity} fetcher={fetcher} />);
    await screen.findByText("Testus exampleus");
    await act(async () => user.click(screen.getAllByTitle("Delete")[0]!));
    expect(window.confirm).toHaveBeenCalledWith('Deactivate "Testus exampleus"?\nThe species will be hidden from search but not permanently deleted.');
    expect(fetcher).toHaveBeenCalledWith("/api/species-catalog/s1", expect.objectContaining({ method: "DELETE" }));
    await waitFor(() => expect(document.getElementById("toast")).toHaveTextContent("Error: Species not found"));
    expect(document.getElementById("toast")).toHaveClass("error");
  });
});
