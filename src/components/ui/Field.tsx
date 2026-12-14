import { useId, type ReactElement, type ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * A labelled form field (static/css/brand.css .fe-field): the label, the control, then the error under it
 * (.fe-field-error). The control gets the id, aria-invalid and aria-describedby, so the error is read with it.
 *
 *   <Field label="Email address" error={err}>{(p) => <TextInput type="email" {...p} />}</Field>
 */
export interface FieldControlProps {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

export interface FieldProps {
  label: ReactNode;
  error?: string | null;
  /** The control's id; one is made up when left out. */
  id?: string;
  className?: string;
  children: (control: FieldControlProps) => ReactElement;
}

export function Field({ label, error, id, className, children }: FieldProps) {
  const auto = useId();
  const controlId = id ?? `f${auto.replace(/:/g, "")}`;
  const errorId = `${controlId}Error`;
  return (
    <div className={cx("fe-field", className)}>
      <label htmlFor={controlId}>{label}</label>
      {children({
        id: controlId,
        "aria-describedby": errorId,
        ...(error ? { "aria-invalid": true as const } : {}),
      })}
      <p className="fe-field-error" id={errorId} hidden={!error}>
        {error}
      </p>
    </div>
  );
}
