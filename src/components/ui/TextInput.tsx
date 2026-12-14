import { forwardRef, type InputHTMLAttributes } from "react";
import { cx } from "@/lib/cx";

/** The brand text box (static/css/brand.css .fe-input): red border and ring while aria-invalid. */
export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextInput(
  { className, type = "text", ...rest },
  ref,
) {
  return <input ref={ref} type={type} className={cx("fe-input", className)} {...rest} />;
});
