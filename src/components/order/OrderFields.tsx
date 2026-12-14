import type { ReactNode } from "react";

/**
 * The order forms' fields, as the template's macros render them (templates/order_intake.html ``text_field``,
 * ``select_field``, ``error``): a .fe-field box carrying its name and message, the label, an optional hint, the
 * control described by its hint and its error line. The error line is shown by the form (useOrderForm).
 */
export interface OrderOption {
  value: string;
  label: string;
}

export function FieldError({ name, message }: { name: string; message?: string }) {
  return (
    <p className="fe-field-error" id={`${name}-error`} hidden={!message}>
      {message}
    </p>
  );
}

function describedBy(name: string, hint?: ReactNode, extra?: string) {
  return [hint ? `${name}-hint` : "", `${name}-error`, extra ?? ""].filter(Boolean).join(" ");
}

interface BaseProps {
  name: string;
  label: ReactNode;
  msg: string;
  hint?: ReactNode;
  error?: string;
}

export interface TextFieldProps extends BaseProps {
  type?: "text" | "email" | "tel" | "url" | "number";
  maxLength?: number;
  required?: boolean;
  autoComplete?: string;
  inputMode?: "email" | "tel" | "url" | "numeric" | "decimal" | "text";
  spellCheck?: boolean;
  defaultValue?: string;
  optional?: boolean;
}

export function OrderTextField({
  name,
  label,
  msg,
  hint,
  error,
  type = "text",
  maxLength = 200,
  required = true,
  autoComplete = "off",
  inputMode,
  spellCheck,
  defaultValue,
  optional,
}: TextFieldProps) {
  return (
    <div className="fe-field" data-field={name} data-msg={msg}>
      <label htmlFor={name}>
        {label}
        {optional && (
          <>
            {" "}
            <span className="order-optional">(optional)</span>
          </>
        )}
      </label>
      {hint && (
        <p className="order-hint" id={`${name}-hint`}>
          {hint}
        </p>
      )}
      <input
        className="fe-input"
        type={type}
        id={name}
        name={name}
        maxLength={maxLength}
        required={required}
        autoComplete={autoComplete}
        inputMode={inputMode}
        spellCheck={spellCheck === false ? false : undefined}
        defaultValue={defaultValue}
        aria-describedby={describedBy(name, hint)}
        aria-invalid={error ? true : undefined}
      />
      <FieldError name={name} message={error} />
    </div>
  );
}

export interface SelectFieldProps extends BaseProps {
  placeholder: string;
  options: readonly OrderOption[];
  defaultValue?: string;
  autoComplete?: string;
  /** Values whose option carries the scope line (data-scope-hint), and the line. */
  flagged?: readonly string[];
  after?: string;
  /** Values that are about land (data-land). */
  land?: readonly string[];
  /** The scope line shown now (the form decides from the chosen option). */
  scope?: string;
  onChange?: (value: string) => void;
}

export function OrderSelectField({
  name,
  label,
  msg,
  hint,
  error,
  placeholder,
  options,
  defaultValue = "",
  autoComplete,
  flagged = [],
  after,
  land = [],
  scope,
  onChange,
}: SelectFieldProps) {
  return (
    <div className="fe-field" data-field={name} data-msg={msg}>
      <label htmlFor={name}>{label}</label>
      {hint && (
        <p className="order-hint" id={`${name}-hint`}>
          {hint}
        </p>
      )}
      <select
        className="fe-input"
        id={name}
        name={name}
        required
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        aria-describedby={describedBy(name, hint, after ? `${name}-scope` : undefined)}
        aria-invalid={error ? true : undefined}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option
            key={o.value}
            value={o.value}
            data-scope-hint={flagged.includes(o.value) ? "" : undefined}
            data-land={land.includes(o.value) ? "" : undefined}
          >
            {o.label}
          </option>
        ))}
      </select>
      <FieldError name={name} message={error} />
      {after && (
        <p className="order-hint order-type-scope" id={`${name}-scope`} aria-live="polite" data-text={after}>
          {scope}
        </p>
      )}
    </div>
  );
}
