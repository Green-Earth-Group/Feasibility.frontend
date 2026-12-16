/**
 * The new-project page (ISO/IEC 27001:2022 A.8.12 data leakage prevention, A.8.28 secure coding; GDPR Art. 5(1)(f),
 * Art. 32): the contact's name, email and phone go to POST /api/project/create in the multipart body with the
 * boundary file, never in the address; nothing is sent until the form is complete; the backend's answers show under
 * the fields they are about.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewProjectView } from "./NewProjectView";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const ME = { name: "Jane Tester", initials: "JT", email: "jane@example.org", role: "Client" };

function api(create: () => Response) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path === "/api/auth/me") return json(200, { success: true, data: ME });
    if (path === "/api/project/create") return create();
    throw new Error(`unexpected ${path}`);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const view = (fetcher: typeof fetch, navigate = vi.fn()) => {
  render(<NewProjectView support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} navigate={navigate} />);
  return navigate;
};

const kml = (size = 10, name = "site.kml") => new File([new Uint8Array(size)], name, { type: "application/vnd.google-earth.kml+xml" });

async function fill(file: File = kml()) {
  const user = userEvent.setup({ applyAccept: false });
  await user.type(screen.getByLabelText("Project name"), "Test Hills");
  await user.selectOptions(screen.getByLabelText("Project type"), "Reforestation");
  await user.selectOptions(screen.getByLabelText("Country"), "Kenya");
  await user.selectOptions(screen.getByLabelText("Size"), "Less than 1,000 hectares");
  await user.type(screen.getByLabelText("Description"), "Restoring a test hillside.");
  await user.selectOptions(screen.getByLabelText("Ownership"), "Community / Indigenous");
  await user.selectOptions(screen.getByLabelText("Tenure"), "30–50 years");
  await user.selectOptions(screen.getByLabelText("Legal rights"), "Leasehold");
  await user.type(screen.getByLabelText("Phone"), "700 000000");
  await user.type(screen.getByLabelText("Job title"), "Programme Lead");
  await user.type(screen.getByLabelText("Organisation"), "Test Org");
  await user.upload(document.querySelector<HTMLInputElement>('input[name="kml_file"]')!, file);
  return user;
}

describe("NewProjectView", () => {
  it("starts the contact as the signed-in account", async () => {
    view(api(() => json(201, { success: true, data: { _id: "p9" } })));
    await waitFor(() => expect(screen.getByLabelText("Full name")).toHaveValue("Jane Tester"));
    expect(screen.getByLabelText("Email")).toHaveValue("jane@example.org");
  });

  it("sends nothing until the form is complete, and marks what is missing", async () => {
    const fetcher = api(() => json(201, { success: true, data: { _id: "p9" } }));
    view(fetcher);
    await userEvent.click(screen.getByRole("button", { name: "Create project" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/fields need another look/);
    expect(screen.getByLabelText("Project name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Project name")).toHaveFocus();
    expect(screen.getByText("Add the project's boundary as a .kml or .kmz file.")).toBeVisible();
    expect(fetcher.mock.calls.some(([path]) => String(path) === "/api/project/create")).toBe(false);
  });

  it("refuses a boundary file over 20 MB before sending anything", async () => {
    view(api(() => json(201, { success: true })));
    await fill(kml(20 * 1024 * 1024 + 1, "big.kmz"));
    expect(screen.getByText(/larger than 20 MB/)).toBeVisible();
  });

  it("sends every field in the body with the file, nothing in the address, then opens the project", async () => {
    const fetcher = api(() => json(201, { success: true, data: { _id: "p9" } }));
    const navigate = view(fetcher);
    await waitFor(() => expect(screen.getByLabelText("Email")).toHaveValue("jane@example.org"));
    const user = await fill();
    await user.click(screen.getByRole("button", { name: "Create project" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/project/p9"));

    const [path, init] = fetcher.mock.calls.find(([p]) => String(p).startsWith("/api/project/create"))!;
    expect(String(path)).toBe("/api/project/create");
    expect((init as RequestInit).method).toBe("POST");
    const body = (init as RequestInit).body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("full_name")).toBe("Jane Tester");
    expect(body.get("email")).toBe("jane@example.org");
    expect(body.get("phone_number")).toBe("+254 700 000000");
    expect(body.get("country")).toBe("Kenya");
    expect((body.get("kml_file") as File).name).toBe("site.kml");
  });

  it("shows the backend's answers under the fields they are about", async () => {
    view(
      api(() =>
        json(422, { success: false, code: "VALIDATION_ERROR", msg: "Invalid request.", data: { errors: [{ field: "email", msg: "value is not a valid email address" }] } }),
      ),
    );
    await waitFor(() => expect(screen.getByLabelText("Email")).toHaveValue("jane@example.org"));
    const user = await fill();
    await user.click(screen.getByRole("button", { name: "Create project" }));
    expect(await screen.findByText("value is not a valid email address")).toBeVisible();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Create project" })).toBeEnabled();
  });

  it("puts a duplicate name on the project name", async () => {
    const message = "You already have a project with this name. Choose another name.";
    view(api(() => json(409, { success: false, code: "PROJECT_ALREADY_EXISTS", msg: message })));
    await waitFor(() => expect(screen.getByLabelText("Email")).toHaveValue("jane@example.org"));
    const user = await fill();
    await user.click(screen.getByRole("button", { name: "Create project" }));
    await waitFor(() => expect(screen.getByLabelText("Project name")).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });
});
