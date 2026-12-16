"use client";

import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { TextInput } from "./TextInput";

/**
 * A password box with the show/hide eye (static/css/login.css .auth-password-row, .auth-eye; behaviour from
 * static/js/login.js): the button says what it will do ("Show password" / "Hide password") and is a toggle
 * (aria-pressed). Needs the login stylesheet.
 */
export type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { eyeId?: string };

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput({ eyeId, ...props }, ref) {
  const [shown, setShown] = useState(false);
  return (
    <div className="auth-password-row">
      <TextInput ref={ref} type={shown ? "text" : "password"} {...props} />
      <button
        type="button"
        id={eyeId}
        className="auth-eye"
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        onClick={() => setShown((s) => !s)}
      >
        <svg viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M1 10s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="10" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
    </div>
  );
});
