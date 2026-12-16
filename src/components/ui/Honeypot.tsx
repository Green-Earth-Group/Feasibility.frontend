import { forwardRef } from "react";

/**
 * The bot trap of the sign-in forms (the backend's src/engine/signin_guard.py): a text field people never see or
 * reach (off-screen, out of the tab order, hidden from screen readers, no autofill). A bot that fills every field
 * fills this one; the backend then answers as it always does and does nothing. Send its value as `website_url`.
 */
export const HONEYPOT_FIELD = "website_url";

export const Honeypot = forwardRef<HTMLInputElement>(function Honeypot(_props, ref) {
  return (
    <div className="auth-hp" aria-hidden="true">
      <label htmlFor={HONEYPOT_FIELD}>Leave this field empty</label>
      <input ref={ref} id={HONEYPOT_FIELD} name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" />
    </div>
  );
});

/** The trap's value for the request body: what a bot typed, else nothing. */
export function honeypotValue(input: HTMLInputElement | null): string {
  return input?.value ?? "";
}
