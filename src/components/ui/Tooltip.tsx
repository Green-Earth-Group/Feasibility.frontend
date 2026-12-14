"use client";

import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import styles from "./Tooltip.module.css";

/**
 * A short hint shown while its trigger is hovered or has keyboard focus, and hidden with Escape (WCAG 1.4.13).
 * The trigger is described by the tip (aria-describedby), so screen readers read it too. The tip never holds
 * anything interactive: use a dialog for that.
 *
 *   <Tooltip content="Slope above 30% is excluded."><button>Why?</button></Tooltip>
 *   <InfoTip label="About eligible area">Land under 30% slope that is not forest.</InfoTip>
 */
export interface TooltipProps {
  content: ReactNode;
  placement?: "top" | "bottom";
  children: ReactElement<{
    "aria-describedby"?: string;
    onMouseEnter?: (e: MouseEvent) => void;
    onMouseLeave?: (e: MouseEvent) => void;
    onFocus?: (e: FocusEvent) => void;
    onBlur?: (e: FocusEvent) => void;
  }>;
}

export function Tooltip({ content, placement = "top", children }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const tipId = `tip${useId().replace(/:/g, "")}`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!isValidElement(children)) return children;
  const p = children.props;

  const trigger = cloneElement(children, {
    "aria-describedby": [p["aria-describedby"], tipId].filter(Boolean).join(" "),
    onMouseEnter: (e: MouseEvent) => {
      p.onMouseEnter?.(e);
      setOpen(true);
    },
    onMouseLeave: (e: MouseEvent) => {
      p.onMouseLeave?.(e);
      setOpen(false);
    },
    onFocus: (e: FocusEvent) => {
      p.onFocus?.(e);
      setOpen(true);
    },
    onBlur: (e: FocusEvent) => {
      p.onBlur?.(e);
      setOpen(false);
    },
  });

  return (
    <span className={styles.wrap}>
      {trigger}
      <span id={tipId} role="tooltip" className={styles.tip} data-placement={placement} hidden={!open}>
        {content}
      </span>
    </span>
  );
}

/** The round "i" button most hints hang off. */
export function InfoTip({ label, children, placement }: { label: string; children: ReactNode; placement?: "top" | "bottom" }) {
  return (
    <Tooltip content={children} placement={placement}>
      <button type="button" className={styles.info} aria-label={label}>
        i
      </button>
    </Tooltip>
  );
}
