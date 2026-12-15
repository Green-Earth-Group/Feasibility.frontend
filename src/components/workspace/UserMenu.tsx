"use client";

import { useEffect, useRef, useState } from "react";
import type { Identity } from "./identity";
import { menuSignOut } from "./session";

/** The top-right account menu (templates/components/user_menu.html): avatar, dropdown, Sign out. */
export function UserMenu({ identity }: { identity: Identity }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // React's own listener sits on document in this app, so stopPropagation cannot keep a click on the avatar from
    // reaching this one: a click inside the menu is ignored here instead (user_menu.html closes on clicks outside).
    const close = (e: MouseEvent) => {
      if (wrap.current && e.target instanceof Node && wrap.current.contains(e.target)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("click", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  return (
    <div className="um-wrap" ref={wrap}>
      <button
        className="um-avatar"
        id="umAvatar"
        aria-haspopup="true"
        aria-expanded={open}
        title="Account"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        {identity.initials || "—"}
      </button>
      <div className={open ? "um-menu open" : "um-menu"} id="umMenu" role="menu">
        <div className="um-head">
          <div className="um-head-av" id="umHeadAv">{identity.initials || "—"}</div>
          <div className="um-head-info">
            <div className="um-name" id="umName">{identity.name || "Account"}</div>
            <div className="um-mail" id="umMail">{identity.email}</div>
            <span className="um-role" id="umRole">{identity.role}</span>
          </div>
        </div>
        <div className="um-list">
          <button className="um-item danger" role="menuitem" onClick={() => void menuSignOut()}>
            <svg viewBox="0 0 20 20" fill="none"><path d="M13 7l4 3-4 3M17 10H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M9 4H5a1 1 0 00-1 1v10a1 1 0 001 1h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
