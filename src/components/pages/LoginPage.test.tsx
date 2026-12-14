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
  it("has the original title, lede, header call to action and card", () => {
    const { container } = render(<LoginPage {...base} />);
    expect(screen.getByRole("heading", { level: 1, name: "Sign in." })).toBeInTheDocument();
    expect(screen.getByText("Follow your orders and download your released reports.")).toHaveClass("fe-lede");
    expect(screen.getByRole("link", { name: "Start here" })).toHaveClass("fe-btn-nav", "is-primary");
    expect(container.querySelector("main#main .fe-card.auth-card")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Skip to sign in" })).toHaveAttribute("href", "#main");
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

  it("has the footnote with the start link and the privacy policy in a new tab", () => {
    render(<LoginPage {...base} />);
    expect(screen.getByRole("link", { name: "New project? Start here" })).toHaveAttribute("href", "/");
    const privacy = screen.getByRole("link", { name: "Privacy Policy" });
    expect(privacy).toHaveAttribute("href", "https://www.feasibility.earth/privacy");
    expect(privacy).toHaveAttribute("target", "_blank");
    expect(privacy).toHaveAttribute("rel", "noopener");
  });

  it("puts Contact in the footer", () => {
    render(<LoginPage {...base} />);
    expect(screen.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "mailto:info@feasibility.earth");
  });
});
