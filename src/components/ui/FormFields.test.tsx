import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Checkbox } from "./Checkbox";
import { Field } from "./Field";
import { PasswordInput } from "./PasswordInput";
import { TextInput } from "./TextInput";

describe("Field + TextInput", () => {
  it("labels the control and hides the empty error", () => {
    render(<Field label="Email address" id="email">{(p) => <TextInput type="email" {...p} />}</Field>);
    const input = screen.getByLabelText("Email address");
    expect(input).toHaveAttribute("id", "email");
    expect(input).toHaveClass("fe-input");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(document.getElementById("emailError")).not.toBeVisible();
  });

  it("marks the control invalid and describes it with the error", () => {
    render(
      <Field label="Email address" id="email" error="Enter a valid email address.">
        {(p) => <TextInput {...p} />}
      </Field>,
    );
    const input = screen.getByLabelText("Email address");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter a valid email address.");
    expect(screen.getByText("Enter a valid email address.")).toHaveClass("fe-field-error");
  });

  it("can leave the control untied to its error, as some original pages do", () => {
    render(<Field label="Mail" error="Bad" linked={false}>{(p) => <TextInput {...p} />}</Field>);
    const input = screen.getByLabelText("Mail");
    expect(input).not.toHaveAttribute("aria-describedby");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(screen.getByText("Bad")).toBeVisible();
  });

  it("makes up a stable id when none is given", () => {
    render(<Field label="Name">{(p) => <TextInput {...p} />}</Field>);
    const input = screen.getByLabelText("Name");
    expect(input.id).toMatch(/^f/);
    expect(input.getAttribute("aria-describedby")).toBe(`${input.id}Error`);
  });

  it("TextInput takes typing", async () => {
    render(<TextInput aria-label="x" />);
    await userEvent.type(screen.getByLabelText("x"), "hello");
    expect(screen.getByLabelText("x")).toHaveValue("hello");
  });
});

describe("PasswordInput", () => {
  it("hides the password until the eye is pressed, and says what the eye will do", async () => {
    render(<PasswordInput aria-label="Password" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    const eye = screen.getByRole("button", { name: "Show password" });
    expect(eye).toHaveAttribute("aria-pressed", "false");
    expect(eye).toHaveAttribute("type", "button");

    await userEvent.click(eye);
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("renders the original row and eye classes", () => {
    const { container } = render(<PasswordInput aria-label="Password" />);
    expect(container.querySelector(".auth-password-row > input.fe-input")).not.toBeNull();
    expect(container.querySelector(".auth-password-row > button.auth-eye svg")).not.toBeNull();
  });
});

describe("Checkbox", () => {
  it("toggles when its label is clicked", async () => {
    render(<Checkbox id="remember" label="Keep me signed in" />);
    const box = screen.getByRole("checkbox", { name: "Keep me signed in" });
    expect(box.closest("label")).toHaveClass("fe-check");
    await userEvent.click(screen.getByText("Keep me signed in"));
    expect(box).toBeChecked();
  });
});
