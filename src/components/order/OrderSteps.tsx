import { cx } from "@/lib/cx";

/**
 * The order's progress (templates/components/order_steps.html): done steps get a tick, the current one
 * aria-current="step". Five steps get .is-five. Shared by every order page.
 */
export function OrderSteps({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className={cx("order-steps", steps.length > 4 && "is-five")} aria-label="Order progress">
      {steps.map((step, i) => {
        const n = i + 1;
        const done = n < current;
        const now = n === current;
        return (
          <li key={step} className={cx("order-step", done && "is-done", now && "is-current")} aria-current={now ? "step" : undefined}>
            <span className="order-step-dot" aria-hidden="true">
              {done ? (
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" focusable="false">
                  <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                n
              )}
            </span>
            <span className="order-step-label">
              <span className="fe-visually-hidden">Step {n}: </span>
              {step}
              {done && <span className="fe-visually-hidden"> (done)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
