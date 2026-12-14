import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * The brand button (static/css/brand.css .fe-btn). Variants as the old pages used them:
 * - amber: the main call to action ("Email me a sign-in link", the order pages' "Continue")
 * - primary: a confirming action ("Sign in")
 * - outline: a secondary action ("Sign in with a password", "Use another address")
 * The header's small button is NavButton (.fe-btn-nav).
 */
export type ButtonVariant = "amber" | "primary" | "outline";

interface CommonProps {
  variant?: ButtonVariant;
  /** Full width (.fe-btn-block), as on the sign-in card. */
  block?: boolean;
  /** The right arrow the order pages put after "Continue". */
  arrow?: boolean;
  className?: string;
  children: ReactNode;
}

export function buttonClassName({ variant = "amber", block, className }: Pick<CommonProps, "variant" | "block" | "className">) {
  return cx("fe-btn", `fe-btn-${variant}`, block && "fe-btn-block", className);
}

export function ArrowIcon() {
  return (
    <svg className="fe-btn-arrow" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export type ButtonProps = CommonProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">;

export function Button({ variant, block, arrow, className, children, type = "button", ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClassName({ variant, block, className })} {...rest}>
      {children}
      {arrow && <ArrowIcon />}
    </button>
  );
}

export type ButtonLinkProps = CommonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "children" | "href"> & {
    href: string;
    /** An unfinished step: shown disabled and not followed. */
    disabled?: boolean;
  };

/** A link that looks like a button (the old pages' <a class="fe-btn ...">). */
export function ButtonLink({ variant, block, arrow, className, children, href, disabled, ...rest }: ButtonLinkProps) {
  const cls = buttonClassName({ variant, block, className });
  if (disabled) {
    return (
      <a className={cls} aria-disabled="true" role="link" {...rest}>
        {children}
        {arrow && <ArrowIcon />}
      </a>
    );
  }
  return (
    <Link className={cls} href={href} {...rest}>
      {children}
      {arrow && <ArrowIcon />}
    </Link>
  );
}

export interface NavButtonProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "href"> {
  href: string;
  /** Solid ("Start here") rather than outlined ("Sign in"). */
  primary?: boolean;
  className?: string;
}

/** The header's button (.fe-btn-nav). */
export function NavButton({ href, primary, className, children, ...rest }: NavButtonProps) {
  return (
    <a className={cx("fe-btn-nav", primary && "is-primary", className)} href={href} {...rest}>
      {children}
    </a>
  );
}
