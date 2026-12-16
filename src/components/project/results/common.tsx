"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * The building blocks of the results view (the markup each static/js/project_detail_*_result.js buildHTML writes).
 * The view renders only in the browser, after a click: its style values are set through the DOM, which the CSP
 * allows, never served as attributes.
 */
export const Section = ({ title, children, style }: { title?: ReactNode; children: ReactNode; style?: CSSProperties }) => (
  <div className="modal-section" style={style}>
    {title != null && <div className="modal-section-title">{title}</div>}
    {children}
  </div>
);

export const Grid = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => <div className="result-grid" style={style}>{children}</div>;

export function Stat({ label, value, sub, valueStyle }: { label: ReactNode; value: ReactNode; sub?: ReactNode; valueStyle?: CSSProperties }) {
  return (
    <div className="result-stat">
      <div className="result-stat-label">{label}</div>
      <div className="result-stat-value" style={valueStyle}>{value}</div>
      {sub !== undefined && <div className="result-stat-sub">{sub}</div>}
    </div>
  );
}

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <table className="modal-table">
      <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  );
}

/** A bar that grows to its share once the view is open (the original sets data-pct widths after 100 ms). */
export function Bar({ pct, color }: { pct: number | string; color: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      if (!ref.current) return;
      ref.current.style.width = `${pct}%`;
      ref.current.style.transition = "width 0.9s cubic-bezier(.4,0,.2,1)";
    }, 100);
    return () => clearTimeout(t);
  }, [pct]);
  return (
    <div className="modal-bar-wrap">
      <div className="modal-bar-fill" data-pct={pct} ref={ref} style={{ background: color, width: 0 }} />
    </div>
  );
}

export const ha0 = (n: number) => `${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })} ha`;
