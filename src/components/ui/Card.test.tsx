import { render, screen } from "@testing-library/react";
import { Card } from "./Card";

describe("Card", () => {
  it("renders .fe-card with extra classes and children", () => {
    render(
      <Card className="auth-card" data-testid="card">
        <h2>Check your email.</h2>
      </Card>,
    );
    const card = screen.getByTestId("card");
    expect(card).toHaveClass("fe-card", "auth-card");
    expect(screen.getByRole("heading", { name: "Check your email." })).toBeInTheDocument();
  });
});
