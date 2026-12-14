import { render, screen, within } from "@testing-library/react";
import { Logo, Mark } from "./Brand";
import { PublicFooter } from "./PublicFooter";
import { PublicHeader } from "./PublicHeader";
import { Hero, PublicPage, SkipLink } from "./PublicPage";

describe("Brand", () => {
  it("Mark is decorative", () => {
    const { container } = render(<Mark />);
    expect(container.querySelector(".fe-mark")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelectorAll("polygon")).toHaveLength(3);
  });

  it("Logo links home with an accessible name", () => {
    render(<Logo />);
    const link = screen.getByRole("link", { name: /feasibility\.earth.*\(Feasibility\.Earth home\)/ });
    expect(link).toHaveAttribute("href", "https://www.feasibility.earth");
    expect(link).toHaveClass("fe-logo");
  });
});

describe("PublicHeader", () => {
  it("has only the logo without a call to action", () => {
    render(<PublicHeader />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("shows the solid Start here button with its words", () => {
    render(<PublicHeader cta={{ href: "/", label: "Start here", text: "New project?", primary: true }} />);
    const button = screen.getByRole("link", { name: "Start here" });
    expect(button).toHaveClass("fe-btn-nav", "is-primary");
    expect(screen.getByText("New project?")).toHaveClass("fe-long");
  });
});

describe("PublicFooter", () => {
  it("has Privacy and Terms, and Contact only with a support address", () => {
    const { rerender } = render(<PublicFooter />);
    const nav = screen.getByRole("navigation", { name: "Legal and contact" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(["Privacy", "Terms"]);
    rerender(<PublicFooter support="info@feasibility.earth" />);
    expect(within(nav).getByRole("link", { name: "Contact" })).toHaveAttribute("href", "mailto:info@feasibility.earth");
  });

  it("carries the credit line", () => {
    render(<PublicFooter />);
    expect(screen.getByText("A Green Earth Group NV platform")).toBeInTheDocument();
  });
});

describe("Hero and SkipLink", () => {
  it("Hero is labelled by its h1", () => {
    render(<Hero title="Sign in." lede="Follow your orders." />);
    expect(screen.getByRole("region", { name: "Sign in." })).toHaveClass("fe-hero");
    expect(screen.getByRole("heading", { level: 1 })).toHaveAttribute("id", "pageTitle");
    expect(screen.getByText("Feasibility.Earth")).toHaveClass("fe-eyebrow");
  });

  it("SkipLink points at main", () => {
    render(<SkipLink>Skip to sign in</SkipLink>);
    expect(screen.getByRole("link", { name: "Skip to sign in" })).toHaveAttribute("href", "#main");
  });
});

describe("PublicPage", () => {
  it("lays out skip link, header, hero, main and footer in order, with brand sheets first", () => {
    const { container } = render(
      <PublicPage sheets={["login"]} skipLabel="Skip" hero={{ title: "T" }} cta={{ href: "/", label: "Start here" }}>
        <p>content</p>
      </PublicPage>,
    );
    const order = Array.from(container.children)
      .filter((el) => el.tagName !== "LINK")
      .map((el) => el.tagName.toLowerCase() + (el.className ? `.${el.className.split(" ")[0]}` : ""));
    expect(order).toEqual(["a.fe-skip-link", "header.fe-header", "section.fe-hero", "main.fe-main", "footer.fe-footer"]);
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    const sheets = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.getAttribute("href"));
    expect(sheets).toEqual(["/static/css/fonts.css", "/static/css/brand.css", "/static/css/login.css"]);
  });
});
