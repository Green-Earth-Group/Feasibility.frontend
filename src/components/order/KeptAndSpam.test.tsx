import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ProjectStepForm } from "@/components/forms/ProjectStepForm";
import { readStartPage, type OrderIntakeContext } from "@/lib/api/startContext";
import { BASE_KEY, save } from "./kept";

const html = readFileSync(join(__dirname, "__fixtures__/start-project.html"), "utf8");
const ctx = readStartPage(html).context;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Project name"), "Hillside");
  await user.selectOptions(screen.getByLabelText("Project type"), "I don't know");
  await user.type(screen.getByLabelText(ctx.describe.label), "Cookstoves.");
  await user.selectOptions(screen.getByLabelText("Country of the project"), "Kenya");
  await user.type(screen.getByLabelText("First name"), "Test");
  await user.type(screen.getByLabelText("Last name"), "Person");
  await user.type(screen.getByLabelText("Company or organisation name"), "Example Org");
  await user.type(screen.getByLabelText("Email"), "test@example.com");
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  delete window.turnstile;
});
afterEach(() => vi.unstubAllGlobals());

describe("answers kept in this browser", () => {
  it("come back on a new visit, without the email; the scope line follows the kept type", async () => {
    save(localStorage, { project_title: "Kept hill", type_of_project: "Other, please specify below.", email: "a@example.com" });
    const { container } = render(<ProjectStepForm context={ctx} />);
    await waitFor(() => expect(screen.getByLabelText("Project name")).toHaveValue("Kept hill"));
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(container.querySelector("#type_of_project-scope")).toHaveTextContent(ctx.scope_hint);
  });

  it("are saved as typed (never the email) and dropped once the order is created", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.stubGlobal("location", { ...window.location, href: "http://localhost/", assign: vi.fn() });
    const fetcher = vi.fn(async () => json(201, { ok: true, order: "o1", next: "/order/o1#method" }));
    render(<ProjectStepForm context={ctx} fetcher={fetcher as unknown as typeof fetch} />);
    await fill(user);
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    const savedNow = JSON.parse(localStorage.getItem(BASE_KEY)!);
    expect(savedNow.fields).toMatchObject({ project_title: "Hillside", firstname: "Test" });
    expect(savedNow.fields.email).toBeUndefined();
    await user.click(screen.getByRole("button", { name: ctx.cta }));
    await waitFor(() => expect(localStorage.getItem(BASE_KEY)).toBeNull());
    vi.useRealTimers();
  });

  it("are not kept for an order being edited (the server keeps them)", async () => {
    save(localStorage, { project_title: "Kept hill" });
    render(<ProjectStepForm context={{ ...ctx, edit: "ord1" } as OrderIntakeContext} />);
    await act(async () => {});
    expect(screen.getByLabelText("Project name")).toHaveValue("");
  });
});

describe("the spam check", () => {
  const withKey = { ...ctx, turnstile_site_key: "site-1" } as OrderIntakeContext;

  function fakeTurnstile() {
    let options: Record<string, (t?: string) => void> = {};
    window.turnstile = {
      render: vi.fn((_el: HTMLElement, o: Record<string, unknown>) => {
        options = o as typeof options;
        return "w";
      }),
      reset: vi.fn(),
      remove: vi.fn(),
    };
    return () => options;
  }

  it("waits for the widget's token before sending, then sends it", async () => {
    const user = userEvent.setup();
    const options = fakeTurnstile();
    const fetcher = vi.fn(async () => json(503, { ok: false, msg: "Down." }));
    const { container } = render(<ProjectStepForm context={withKey} fetcher={fetcher as unknown as typeof fetch} />);
    expect(container.querySelector(".order-turnstile.cf-turnstile")).toHaveAttribute("data-sitekey", "site-1");
    await fill(user);
    await user.click(screen.getByRole("button", { name: withKey.cta }));
    expect(screen.getByRole("alert")).toHaveTextContent("Wait a moment for the spam check below to finish");
    expect(fetcher).not.toHaveBeenCalled();
    await act(async () => options().callback("tok-1"));
    await user.click(screen.getByRole("button", { name: withKey.cta }));
    await waitFor(() => expect(fetcher).toHaveBeenCalled());
    // a used token is spent: the widget is reset for the next try
    await waitFor(() => expect(window.turnstile!.reset).toHaveBeenCalledWith("w"));
  });

  it("says when the widget fails", async () => {
    const options = fakeTurnstile();
    render(<ProjectStepForm context={withKey} />);
    await act(async () => {});
    await act(async () => options()["error-callback"]());
    expect(document.getElementById("turnstileError")).toHaveTextContent("The spam check could not run.");
  });
});

describe("attribution", () => {
  it("comes back from the session when the address has none", async () => {
    sessionStorage.setItem("fe_attribution_v1", JSON.stringify({ utm_source: "newsletter" }));
    const { container } = render(<ProjectStepForm context={ctx} />);
    await waitFor(() => expect(container.querySelector('input[name="utm_source"]')).toHaveValue("newsletter"));
  });
});
