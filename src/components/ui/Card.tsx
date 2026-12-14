import type { HTMLAttributes } from "react";
import { cx } from "@/lib/cx";

/** The white panel (static/css/brand.css .fe-card): 16px radius, card shadow, 22/18px padding, 28px from 481px. */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx("fe-card", className)} {...rest} />;
}
