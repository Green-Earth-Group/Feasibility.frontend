"use client";

import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * A message box (static/css/brand.css .fe-alert). The old pages' roles, kept:
 * - info / warn: role="status" (announced politely: "You are signed out.", "Sign-in links are not available…")
 * - error: role="alert" with tabindex -1, so a page can move focus to it after a failed submit (login.js does).
 */
export type AlertTone = "info" | "error" | "warn";

export interface AlertProps extends Omit<HTMLAttributes<HTMLDivElement>, "role"> {
  tone?: AlertTone;
  children?: ReactNode;
}

export const Alert = forwardRef<HTMLDivElement, AlertProps>(function Alert(
  { tone = "info", className, children, ...rest },
  ref,
) {
  const isError = tone === "error";
  return (
    <div
      ref={ref}
      className={cx("fe-alert", `fe-alert-${tone}`, className)}
      role={isError ? "alert" : "status"}
      tabIndex={isError ? -1 : undefined}
      {...rest}
    >
      {children}
    </div>
  );
});
