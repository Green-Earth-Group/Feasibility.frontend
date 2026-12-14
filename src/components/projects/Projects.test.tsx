import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectsPage } from "@/components/pages/ProjectsPage";
import { loadInventory, matches } from "./inventory";

const LIST = {
  data: [
    { _id: "p1", project_name: "Hill site", project_type: "Afforestation", country: "Kenya", project_size: "Less than 1,000 hectares", status: "done", project_description: "A test.", full_name: "Test Person", company_name: "Example Ltd" },
    { _id: "p2", project_name: "Bay site", project_type: "Reforestation", country: "Peru", project_size: "30,000+ hectares", status: "running" },
  ],
};
const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("/projects logic", () => {
  it("filters by text, type and scale", () => {
    expect(matches(LIST.data[0], "kenya", "", "small")).toBe(true);
    expect(matches(LIST.data[1], "", "", "large")).toBe(true);
    expect(matches(LIST.data[1], "", "Afforestation", "")).toBe(false);
  });
  it("gives no list when it cannot load", async () => {
    expect(await loadInventory(answer({}, 500))).toBeNull();
  });
});

describe("ProjectsPage", () => {
  it("lists, filters and shows the chosen project", async () => {
    const user = userEvent.setup();
    render(<ProjectsPage fetcher={answer(LIST)} />);
    await user.click(await screen.findByText("Hill site"));
    expect(document.getElementById("detailPaneActiveView")).toHaveClass("active");
    expect(screen.getByText("System Project ID: p1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open project" })).toHaveAttribute("href", "/project/p1");
    await user.selectOptions(document.getElementById("sizeFilter")!, "large");
    expect(screen.queryByText("UID: [p1]")).toBeNull();
    expect(document.getElementById("sbProjectCount")).toHaveTextContent("2");
  });
  it("says the list failed", async () => {
    render(<ProjectsPage fetcher={answer({}, 500)} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load projects.");
  });
});
