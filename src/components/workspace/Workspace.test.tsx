import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parse } from "node-html-parser";
import { MethodologyPage } from "@/components/pages/MethodologyPage";
import { readIdentity, type Identity } from "./identity";
import { activeLabel, menuSignOut, watchSession } from "./session";

// The sidebar and menu as the backend renders them, for a fake account.
const HTML = `
<div class="sb-avatar" id="sbAvatar">TA</div>
<div class="sb-user-name" id="sbUserName" data-ssr>Test Admin</div>
<div class="sb-user-role" id="sbUserRole" data-role="admin" data-can-create="1">Admin</div>
<span class="sb-badge" id="sbProjectCount">4</span>
<div class="um-mail" id="umMail">admin@example.com</div>`;

const admin = readIdentity(parse(HTML));
const customer: Identity = { ...admin, roleKey: "user", role: "User", canCreate: false };

describe("the workspace identity", () => {
  it("is read from the backend's sidebar and menu", () => {
    expect(admin).toEqual({ name: "Test Admin", email: "admin@example.com", initials: "TA", role: "Admin", roleKey: "admin", canCreate: true, projectCount: "4" });
  });
  it("highlights the item of the path", () => {
    expect(activeLabel("/project/abc")).toBe("Projects");
    expect(activeLabel("/methodology")).toBe("VM0047 Methodology");
    expect(activeLabel("/elsewhere")).toBeNull();
  });
});

describe("MethodologyPage", () => {
  it("shows an admin's sidebar items, marks this page, and the reference text", () => {
    render(<MethodologyPage identity={admin} content="<p>Reference</p>" />);
    expect(screen.getByRole("heading", { level: 1, name: "VM0047 Methodology" })).toBeInTheDocument();
    expect(screen.getByText("Reference")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Species Catalog" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "VM0047 Methodology" })).toHaveClass("sb-item", "active");
    expect(screen.getByText("4")).toHaveClass("sb-badge");
  });
  it("hides the admin items from a customer", () => {
    render(<MethodologyPage identity={customer} content="" />);
    expect(screen.queryByRole("button", { name: "Species Catalog" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Orders/ })).toBeNull();
  });
  it("collapses the sidebar and keeps it so", async () => {
    const user = userEvent.setup();
    render(<MethodologyPage identity={admin} content="" />);
    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(document.getElementById("appSidebar")).toHaveClass("collapsed");
    expect(localStorage.getItem("sb_collapsed")).toBe("1");
    localStorage.clear();
  });
  it("opens the account menu, and closes it on Escape", async () => {
    const user = userEvent.setup();
    render(<MethodologyPage identity={admin} content="" />);
    await user.click(screen.getByRole("button", { name: "TA" }));
    expect(document.getElementById("umMenu")).toHaveClass("open");
    await user.keyboard("{Escape}");
    expect(document.getElementById("umMenu")).not.toHaveClass("open");
  });
});

describe("the session", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("signs out from the menu, forgetting the identity and kept order answers", async () => {
    localStorage.setItem("user_email", "x");
    localStorage.setItem("fe_intake_draft_v1:details:o", "{}");
    localStorage.setItem("keep", "1");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null)));
    const go = vi.fn();
    await menuSignOut(go);
    expect(localStorage.getItem("user_email")).toBeNull();
    expect(localStorage.getItem("fe_intake_draft_v1:details:o")).toBeNull();
    expect(localStorage.getItem("keep")).toBe("1");
    expect(go).toHaveBeenCalledWith("/login");
    localStorage.clear();
  });
  it("sends to sign in on a 401 from the API, not from /api/auth/", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 })));
    const go = vi.fn();
    const undo = watchSession(go);
    await fetch("/api/auth/me");
    expect(go).not.toHaveBeenCalled();
    await fetch("/api/projects");
    expect(go).toHaveBeenCalledWith("/login");
    undo();
  });
});
