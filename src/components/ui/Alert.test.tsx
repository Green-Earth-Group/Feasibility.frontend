import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { Alert } from "./Alert";

describe("Alert", () => {
  it("is an info status by default", () => {
    render(<Alert>You are signed out.</Alert>);
    const el = screen.getByRole("status");
    expect(el).toHaveClass("fe-alert", "fe-alert-info");
    expect(el).toHaveTextContent("You are signed out.");
    expect(el).not.toHaveAttribute("tabindex");
  });

  it("is a focusable alert for errors", () => {
    const ref = createRef<HTMLDivElement>();
    render(<Alert tone="error" ref={ref}>Invalid email or password.</Alert>);
    const el = screen.getByRole("alert");
    expect(el).toHaveClass("fe-alert-error");
    expect(el).toHaveAttribute("tabindex", "-1");
    ref.current?.focus();
    expect(el).toHaveFocus();
  });

  it("renders warn with the warn style", () => {
    render(<Alert tone="warn">Heads up</Alert>);
    expect(screen.getByRole("status")).toHaveClass("fe-alert-warn");
  });

  it("can be hidden and keeps extra classes and ids", () => {
    render(
      <Alert id="errorBanner" tone="error" className="extra" hidden>
        x
      </Alert>,
    );
    const el = document.getElementById("errorBanner")!;
    expect(el).toHaveClass("fe-alert", "extra");
    expect(el).not.toBeVisible();
  });

  it("holds links, as the links-off notice does", () => {
    render(
      <Alert>
        write to <a href="mailto:info@feasibility.earth">info@feasibility.earth</a>
      </Alert>,
    );
    expect(screen.getByRole("link", { name: "info@feasibility.earth" })).toHaveAttribute("href", "mailto:info@feasibility.earth");
  });
});
