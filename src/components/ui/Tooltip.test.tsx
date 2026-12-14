import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InfoTip, Tooltip } from "./Tooltip";

describe("Tooltip", () => {
  it("is hidden until the trigger is hovered, then hidden again on leave", async () => {
    render(
      <Tooltip content="Slope above 30% is excluded.">
        <button>Why?</button>
      </Tooltip>,
    );
    const tip = screen.getByRole("tooltip", { hidden: true });
    expect(tip).not.toBeVisible();
    await userEvent.hover(screen.getByRole("button", { name: "Why?" }));
    expect(tip).toBeVisible();
    await userEvent.unhover(screen.getByRole("button", { name: "Why?" }));
    expect(tip).not.toBeVisible();
  });

  it("opens on keyboard focus and closes with Escape", async () => {
    render(
      <Tooltip content="Hint">
        <button>Trigger</button>
      </Tooltip>,
    );
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Trigger" })).toHaveFocus();
    expect(screen.getByRole("tooltip")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("tooltip", { hidden: true })).not.toBeVisible();
  });

  it("describes the trigger, keeping an existing description", () => {
    render(
      <>
        <p id="own">Own</p>
        <Tooltip content="Extra">
          <button aria-describedby="own">B</button>
        </Tooltip>
      </>,
    );
    const button = screen.getByRole("button", { name: "B" });
    const ids = button.getAttribute("aria-describedby")!.split(" ");
    expect(ids[0]).toBe("own");
    expect(document.getElementById(ids[1])).toHaveAttribute("role", "tooltip");
  });

  it("still calls the trigger's own handlers", async () => {
    const onFocus = vi.fn();
    const onMouseEnter = vi.fn();
    render(
      <Tooltip content="x">
        <button onFocus={onFocus} onMouseEnter={onMouseEnter}>
          B
        </button>
      </Tooltip>,
    );
    await userEvent.hover(screen.getByRole("button"));
    await userEvent.tab();
    expect(onMouseEnter).toHaveBeenCalled();
    expect(onFocus).toHaveBeenCalled();
  });

  it("can sit below the trigger", () => {
    render(
      <Tooltip content="x" placement="bottom">
        <button>B</button>
      </Tooltip>,
    );
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveAttribute("data-placement", "bottom");
  });
});

describe("InfoTip", () => {
  it("is a labelled button described by its hint", async () => {
    render(<InfoTip label="About eligible area">Land under 30% slope.</InfoTip>);
    const button = screen.getByRole("button", { name: "About eligible area" });
    expect(button).toHaveAttribute("type", "button");
    await userEvent.hover(button);
    expect(button).toHaveAccessibleDescription("Land under 30% slope.");
  });
});
