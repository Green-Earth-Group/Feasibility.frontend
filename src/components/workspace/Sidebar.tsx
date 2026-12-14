"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Identity } from "./identity";
import { activeLabel, onWorkspacePage, sidebarSignOut, watchSession } from "./session";

/** The workspace sidebar (templates/components/sidebar.html): items by role, collapse kept in localStorage. */
const COLLAPSED_KEY = "sb_collapsed";
const go = (href: string) => () => window.location.assign(href);

function Item({ label, href, active, icon, children }: { label: string; href: string; active: boolean; icon: ReactNode; children?: ReactNode }) {
  return (
    <button className={active ? "sb-item active" : "sb-item"} onClick={go(href)}>
      {icon}
      <span className="sb-label">{label}</span>
      {children}
    </button>
  );
}

export function Sidebar({ identity, path }: { identity: Identity; path: string }) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    onWorkspacePage();
    try {
      setCollapsed(localStorage.getItem(COLLAPSED_KEY) === "1");
    } catch {
      /* storage off */
    }
    return watchSession();
  }, []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      /* storage off */
    }
  };
  const active = activeLabel(path);
  const is = (label: string) => active !== null && label.startsWith(active);
  const role = identity.roleKey;
  return (
    <aside className={collapsed ? "sidebar collapsed" : "sidebar"} id="appSidebar">
      <div className="sb-header">
        <a className="sb-logo" href="/dashboard" aria-label="Feasibility.Earth, overview">
          <div className="sb-icon sb-mark">
            <svg viewBox="0 0 32 26" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
              <polygon points="0,0 32,0 32,7 0,8" fill="#E04020" />
              <polygon points="0,9 32,8 32,15 0,16" fill="#E87020" />
              <polygon points="0,17 32,16 32,23 0,24" fill="#E8A020" />
            </svg>
          </div>
          <span className="sb-name sb-wordmark">feasibility<span>.earth</span></span>
        </a>
        <button className="sb-collapse" id="sbCollapse" onClick={toggle} aria-label="Collapse sidebar" title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          <svg className="sb-chev" viewBox="0 0 16 16" fill="none"><path d="M10 4l-4 4 4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <div className="sb-section">Main</div>
      <nav className="sb-nav">
        <Item label="Overview" href="/dashboard" active={is("Overview")} icon={
          <svg viewBox="0 0 20 20" fill="none">
            <rect x="2" y="2" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
            <rect x="11" y="2" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
            <rect x="2" y="11" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
            <rect x="11" y="11" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        } />
        <Item label="Projects" href="/projects-list" active={is("Projects")} icon={
          <svg viewBox="0 0 20 20" fill="none">
            <path d="M3 17V7l7-4 7 4v10" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
            <rect x="7" y="11" width="6" height="6" rx="0.5" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        }>
          <span className="sb-badge" id="sbProjectCount">{identity.projectCount}</span>
        </Item>
      </nav>
      {(role === "admin" || role === "client") && (
        <nav className="sb-nav" aria-label="Orders">
          <Item label={role === "admin" ? "Orders" : "Your orders"} href={role === "admin" ? "/admin/orders" : "/account"} active={is(role === "admin" ? "Orders" : "Your orders")} icon={
            <svg viewBox="0 0 20 20" fill="none">
              <rect x="3" y="4" width="14" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M6 8h8M6 11h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          } />
        </nav>
      )}
      {role === "admin" && (
        <>
          <div className="sb-section">Catalog</div>
          <nav className="sb-nav">
            <Item label="Species Catalog" href="/species-catalog" active={is("Species Catalog")} icon={
              <svg viewBox="0 0 20 20" fill="none">
                <path d="M4 4h12M4 8h12M4 12h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <circle cx="15" cy="14" r="3" stroke="currentColor" strokeWidth="1.3" />
                <path d="M15 13v2M14 14h2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
            } />
          </nav>
        </>
      )}
      <div className="sb-section">Reports</div>
      <nav className="sb-nav">
        <Item label="Feasibility Reports" href="/reports" active={is("Feasibility Reports")} icon={
          <svg viewBox="0 0 20 20" fill="none">
            <path d="M5 3h10a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.4" />
            <path d="M7 8h6M7 11h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        } />
        <Item label="VM0047 Methodology" href="/methodology" active={is("VM0047 Methodology")} icon={
          <svg viewBox="0 0 20 20" fill="none">
            <path d="M4 4h12v2H4zM4 9h9M4 14h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        } />
      </nav>
      <div className="sb-footer">
        <div className="sb-user">
          <div className="sb-avatar" id="sbAvatar">{identity.initials || "—"}</div>
          <div className="sb-user-info">
            <div className="sb-user-name" id="sbUserName">{identity.name || "Loading…"}</div>
            <div className="sb-user-role" id="sbUserRole" data-role={identity.roleKey || undefined} data-can-create={identity.canCreate ? "1" : "0"}>
              {identity.role || "—"}
            </div>
          </div>
          <button className="sb-logout" title="Sign out" onClick={() => void sidebarSignOut()}>
            <svg viewBox="0 0 20 20" fill="none">
              <path d="M13 7l4 3-4 3M17 10H8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9 4H5a1 1 0 00-1 1v10a1 1 0 001 1h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
    </aside>
  );
}
