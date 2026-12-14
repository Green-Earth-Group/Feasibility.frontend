"use client";

import { useEffect, useState, type ReactNode } from "react";

/** A dialog overlay as main.css styles it: mounted closed, opened on the next frame so it fades in; the page under it does not scroll. */
export function Overlay({ id, children }: { id: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOpen(true));
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = before;
    };
  }, []);
  return <div className={open ? "modal-overlay open" : "modal-overlay"} id={id}>{children}</div>;
}
