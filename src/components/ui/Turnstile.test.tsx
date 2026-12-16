import { act, render } from "@testing-library/react";
import { createRef } from "react";
import { Turnstile, type TurnstileHandle } from "./Turnstile";

function fakeApi() {
  const calls: { options?: Record<string, (...a: unknown[]) => void> } = {};
  const api = {
    render: vi.fn((_el: HTMLElement, options: Record<string, (...a: unknown[]) => void>) => {
      calls.options = options;
      return "w1";
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  return { api, calls };
}

describe("Turnstile", () => {
  it("renders the original's widget box and the widget into it, reporting its token", async () => {
    const { api, calls } = fakeApi();
    const onToken = vi.fn();
    const ref = createRef<TurnstileHandle>();
    const { container } = render(
      <Turnstile ref={ref} className="order-turnstile" siteKey="site-1" action="intake" nonce="n" onToken={onToken} onExpired={vi.fn()} onError={vi.fn()} load={async () => api as unknown as Window["turnstile"]} />,
    );
    const box = container.querySelector(".order-turnstile.cf-turnstile")!;
    expect(box).toHaveAttribute("data-sitekey", "site-1");
    expect(box).toHaveAttribute("data-action", "intake");
    await act(async () => {});
    expect(api.render).toHaveBeenCalledWith(box, expect.objectContaining({ sitekey: "site-1", action: "intake", theme: "light", size: "flexible" }));
    calls.options!.callback("tok");
    expect(onToken).toHaveBeenCalledWith("tok");
    ref.current!.reset();
    expect(api.reset).toHaveBeenCalledWith("w1");
  });

  it("says when the script did not load", async () => {
    const onMissing = vi.fn();
    render(<Turnstile siteKey="s" action="intake" onToken={vi.fn()} onExpired={vi.fn()} onError={vi.fn()} onMissing={onMissing} load={async () => undefined} />);
    await act(async () => {});
    expect(onMissing).toHaveBeenCalled();
  });
});
