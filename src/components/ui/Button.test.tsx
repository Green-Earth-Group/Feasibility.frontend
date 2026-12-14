import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button, ButtonLink, NavButton, buttonClassName } from "./Button";

describe("Button", () => {
  it("renders the original classes for each variant", () => {
    expect(buttonClassName({})).toBe("fe-btn fe-btn-amber");
    expect(buttonClassName({ variant: "primary", block: true })).toBe("fe-btn fe-btn-primary fe-btn-block");
    expect(buttonClassName({ variant: "outline", className: "order-cta" })).toBe("fe-btn fe-btn-outline order-cta");
  });

  it("is a type=button by default so it never submits a form by accident", () => {
    render(<Button>Go</Button>);
    expect(screen.getByRole("button", { name: "Go" })).toHaveAttribute("type", "button");
  });

  it("submits when asked to", () => {
    render(<Button type="submit">Sign in</Button>);
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveAttribute("type", "submit");
  });

  it("calls onClick, and not when disabled", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Go</Button>);
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<Button onClick={onClick} disabled>Go</Button>);
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("adds the decorative arrow, hidden from assistive tech", () => {
    render(<Button arrow>Continue</Button>);
    const button = screen.getByRole("button", { name: "Continue" });
    const svg = button.querySelector("svg.fe-btn-arrow");
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });
});

describe("ButtonLink", () => {
  it("is a link styled as a button", () => {
    render(<ButtonLink href="/order" variant="primary">Order</ButtonLink>);
    const link = screen.getByRole("link", { name: "Order" });
    expect(link).toHaveAttribute("href", "/order");
    expect(link).toHaveClass("fe-btn", "fe-btn-primary");
  });

  it("when disabled has no href and says so", () => {
    render(<ButtonLink href="/order" disabled>Order</ButtonLink>);
    const link = screen.getByRole("link", { name: "Order" });
    expect(link).not.toHaveAttribute("href");
    expect(link).toHaveAttribute("aria-disabled", "true");
  });
});

describe("NavButton", () => {
  it("is outlined by default and solid when primary", () => {
    const { rerender } = render(<NavButton href="/login">Sign in</NavButton>);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveClass("fe-btn-nav");
    expect(screen.getByRole("link")).not.toHaveClass("is-primary");
    rerender(<NavButton href="/" primary>Start here</NavButton>);
    expect(screen.getByRole("link", { name: "Start here" })).toHaveClass("fe-btn-nav", "is-primary");
  });
});
