import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ProjectStepForm, firstToFocus, inPageOrder } from "@/components/forms/ProjectStepForm";
import { readStartPage } from "@/lib/api/startContext";
import check from "./__fixtures__/boundary-two-areas.json";

const ctx = readStartPage(readFileSync(join(__dirname, "__fixtures__/start-project.html"), "utf8")).context;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function withList() {
  const fetcher = vi.fn(async (url: string) => (url.endsWith("boundary-check") ? json(200, check) : json(500, {})));
  const utils = render(<ProjectStepForm context={ctx} fetcher={fetcher as unknown as typeof fetch} />);
  await act(async () => {
    fireEvent.change(utils.container.querySelector("#kml_file")!, { target: { files: [new File(["<kml/>"], "two.kml")] } });
  });
  await waitFor(() => expect(utils.container.querySelector("#zonesBox")).toBeVisible());
  return { ...utils, fetcher };
}

describe("the list of areas in the form", () => {
  it("appears after the check, with each area's number, name, facts and suggested role", async () => {
    const { container } = await withList();
    expect(container.querySelector("#kmlCheck")).toHaveTextContent("Boundary OK: 2 areas, about 1,108 ha in all. Tell us below what each area is.");
    const items = within(container.querySelector("#zonesList") as HTMLElement).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Area 1: Outline");
    expect(items[1].querySelector(".order-zone-facts")).toHaveTextContent("about 123 ha · inside area 1");
    expect(within(items[0]).getByLabelText("What is this area?")).toHaveValue("outline");
    expect(within(items[1]).getByLabelText("What is this area?")).toHaveValue("intervention");
    expect(items[0].querySelector(".order-zone-rows-box")).not.toBeVisible();
    expect(container.querySelectorAll("#zonesMap path")).toHaveLength(2);
    expect(container.querySelector('#zonesMap [data-zone-shape="1"]')).toHaveClass("order-zone-shape", "is-intervention");
  });

  it("writes the answers into zones_json as the user answers", async () => {
    const user = userEvent.setup();
    const { container } = await withList();
    const item = container.querySelector("#zone-1") as HTMLElement;
    await user.selectOptions(within(item).getByLabelText("Treatment"), "restoration");
    await user.type(within(item).getByLabelText("Trees per hectare"), "600");
    const sent = JSON.parse((container.querySelector("#zones_json") as HTMLInputElement).value);
    expect(sent.parts[1]).toMatchObject({ index: 1, role: "intervention", rows: [{ treatment: "restoration", trees_per_ha: "600", trees_unknown: false }] });
    expect(sent.standard).toBe("not_decided");
  });

  it("adds and removes treatments, up to the limit, and moves the focus", async () => {
    const user = userEvent.setup();
    const { container } = await withList();
    const item = container.querySelector("#zone-1") as HTMLElement;
    await user.click(within(item).getByRole("button", { name: "Add another treatment in this area" }));
    expect(item.querySelectorAll(".order-zone-row")).toHaveLength(2);
    expect(document.activeElement).toBe(document.getElementById("zf-zone-1-1-treatment"));
    await user.click(within(item).getByRole("button", { name: "Remove this treatment" }));
    expect(item.querySelectorAll(".order-zone-row")).toHaveLength(1);
    expect(document.activeElement).toBe(document.getElementById("zf-zone-1-0-treatment"));
  });

  it("shows the system for agroforestry and the length for a hedgerow", async () => {
    const user = userEvent.setup();
    const { container } = await withList();
    const item = container.querySelector("#zone-1") as HTMLElement;
    const system = within(item).getByLabelText("System (IPCC agroforestry type)");
    expect(system.closest(".order-zone-field")).not.toBeVisible();
    await user.selectOptions(within(item).getByLabelText("Treatment"), "agroforestry");
    expect(system.closest(".order-zone-field")).toBeVisible();
    await user.selectOptions(system, "hedgerow");
    expect(within(item).getByLabelText("Length of the hedgerow (km)").closest(".order-zone-field")).toBeVisible();
  });

  it("asks a land project's areas before sending, focusing the area's own field", async () => {
    const user = userEvent.setup();
    const { container, fetcher } = await withList();
    await user.selectOptions(screen.getByLabelText("Project type"), "Reforestation");
    await user.click(screen.getByRole("button", { name: ctx.cta }));
    expect(container.querySelector("#zones-error")).toHaveTextContent(JSON.parse(ctx.zones!.options).messages.summary);
    expect(document.activeElement?.id).toBe("project_title"); // the project name comes first on the page
    expect(fetcher).toHaveBeenCalledTimes(1); // only the boundary check
  });

  it("hides the list again when another file is chosen", async () => {
    const { container } = await withList();
    await act(async () => {
      fireEvent.change(container.querySelector("#kml_file")!, { target: { files: [new File(["x"], "site.txt")] } });
    });
    expect(container.querySelector("#zonesBox")).not.toBeVisible();
    expect(container.querySelector("#zones_json")).toHaveValue("");
  });
});

describe("page order of fields", () => {
  it("puts area fields with the list, after the file, and focuses an area's field before the summary", () => {
    expect(inPageOrder(["email", "zone-1-0-trees", "zones", "project_title", "kml_file"])).toEqual([
      "project_title",
      "kml_file",
      "zones",
      "zone-1-0-trees",
      "email",
    ]);
    expect(firstToFocus(["zones", "zone-1-0-trees"])).toBe("zone-1-0-trees");
    expect(firstToFocus(["email"])).toBe("email");
  });
});
