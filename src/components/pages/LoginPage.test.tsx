import { render, screen } from "@testing-library/react";
import { LoginPage, type LoginPageProps } from "./LoginPage";

const base: LoginPageProps = {
  linksOn: false,
  notice: null,
  linkError: null,
  nextPath: "/dashboard",
  linkNext: "",
  support: "info@feasibility.earth",
  privacyUrl: "https://www.feasibility.earth/privacy",
};

describe("LoginPage", () => {
  it("is the framed split: main with the logo, title, intro and form, then the picture panel with its caption", () => {
    const { container } = render(<LoginPage {...base} />);
    expect(screen.getByRole("heading", { level: 1, name: "Welcome back." })).toBeInTheDocument();
    expect(container.querySelector(".auth-frame > main#main.auth-panel h1#pageTitle")).not.toBeNull();
    expect(screen.getByText("Sign in to your Feasibility.Earth account.")).toHaveClass("auth-intro");
    const visual = container.querySelector(".auth-frame > aside.auth-visual")!;
    expect(visual).toHaveTextContent("Follow your orders and download your released reports.");
    expect(visual.closest("main")).toBeNull();
    expect(container.querySelector("main#main .fe-card.auth-card")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Skip to sign in" })).toHaveAttribute("href", "#main");
  });

  it("has no header or footer, and links the sign-in sheets with this app's auth.css last", () => {
    const { container } = render(<LoginPage {...base} />);
    expect(container.querySelector("header, footer, .fe-header, .fe-footer, .fe-hero")).toBeNull();
    const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute("href"));
    expect(sheets).toEqual([
      "/static/css/fonts.css",
      "/static/css/brand.css",
      "/static/css/login.css",
      "/static/css/auth.css",
    ]);
  });

  it("says links are off, with the support address, while they are", () => {
    render(<LoginPage {...base} />);
    const off = document.getElementById("linksOff")!;
    expect(off).toHaveTextContent(
      "Sign-in links are not available right now. Sign in with your password, or write to info@feasibility.earth for help.",
    );
    expect(screen.getAllByRole("link", { name: "info@feasibility.earth" })[0]).toHaveAttribute(
      "href",
      "mailto:info@feasibility.earth",
    );
  });

  it("drops the links-off notice while links are on", () => {
    render(<LoginPage {...base} linksOn />);
    expect(document.getElementById("linksOff")).toBeNull();
    expect(screen.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
  });

  it.each([
    ["order_linked", "Your order is linked to your account. Sign in to see it."],
    ["staff", "This address belongs to a Green Earth staff account. Sign in with your password."],
    ["signed_out", "You are signed out."],
  ] as const)("shows the %s notice", (notice, text) => {
    render(<LoginPage {...base} notice={notice} />);
    expect(screen.getByText(text)).toHaveClass("fe-alert", "fe-alert-info");
  });

  it("ends with the start link, then the copyright and the privacy policy in a new tab", () => {
    const { container } = render(<LoginPage {...base} />);
    // /start, not "/": "/" now sends everyone to /login, so a link there would loop back to this page.
    expect(screen.getByRole("link", { name: "Start here" })).toHaveAttribute("href", "/?study=");
    expect(container.querySelector(".auth-footnote")).toHaveTextContent("New project? Start here");
    expect(container.querySelector("main .auth-legal")).toHaveTextContent("© 2026 Green Earth Group NV");
    const privacy = screen.getByRole("link", { name: "Privacy Policy" });
    expect(privacy).toHaveAttribute("href", "https://www.feasibility.earth/privacy");
    expect(privacy).toHaveAttribute("target", "_blank");
    expect(privacy).toHaveAttribute("rel", "noopener");
  });
});
