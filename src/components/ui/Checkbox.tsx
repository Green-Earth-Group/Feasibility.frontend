import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "@/lib/cx";

/** A checkbox with its label (static/css/brand.css .fe-check): the whole line is the click target. */
export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
  labelClassName?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, labelClassName, ...rest },
  ref,
) {
  return (
    <label className={cx("fe-check", labelClassName)}>
      <input ref={ref} type="checkbox" {...rest} /> <span>{label}</span>
    </label>
  );
});
