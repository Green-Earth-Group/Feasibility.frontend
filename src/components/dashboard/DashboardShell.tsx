"use client";

import { NEW_STUDY_HREF } from "@/lib/routes";

import type { ReactNode } from "react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Mark } from "@/components/layout/Brand";
import { SkipLink } from "@/components/layout/PublicPage";
import { NotificationBell } from "@/components/dashboard/NotificationBell";
import { apiFetch } from "@/lib/api/client";
import { type Account, readAccount } from "@/lib/dashboard";

/**
 * The signed-in client pages' frame (static/css/dashboard.css), laid out as a console: a full-height sidebar on
 * the left (the logo, the signed-in account, the menu in labelled groups, help and sign out at the foot), a slim top
 * bar over the content (where you are, then the page's actions), and the page itself on the plain background.
 * From 641px to 1023px the sidebar is a rail of icons (each name a tooltip); on a phone it slides in from a menu button.
 */
export interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { href: "/dashboard", label: "Overview", icon: <IconGrid /> },
      { href: "/account/activity", label: "Activity", icon: <IconPulse /> },
    ],
  },
  {
    label: "Projects",
    items: [
      { href: "/projects-list", label: "All projects", icon: <IconPin /> },
      { href: "/account/orders", label: "Your orders", icon: <IconBag /> },
    ],
  },
  {
    label: "Reports",
    items: [
      { href: "/reports", label: "Feasibility reports", icon: <IconChart /> },
      { href: "/methodology", label: "VM0047 methodology", icon: <IconBook /> },
    ],
  },
];

/** The order form for a new study (the backend's "/" with ?study=: both studies, as plain "/" now signs in). */
export { NEW_STUDY_HREF } from "@/lib/routes";

/** A customer's menu: they order studies but have no project workspace. */
export const CUSTOMER_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { href: "/account", label: "Overview", icon: <IconGrid /> },
      { href: "/account/orders", label: "Your orders", icon: <IconBag /> },
      { href: "/account/activity", label: "Activity", icon: <IconPulse /> },
    ],
  },
  {
    label: "Studies",
    items: [
      { href: "/account/reports", label: "Reports", icon: <IconChart /> },
      { href: NEW_STUDY_HREF, label: "Start a new study", icon: <IconPlus /> },
    ],
  },
];

/**
 * The pages this app serves itself. A link to one of them changes only the content (Next.js client navigation: the
 * sidebar stays, nothing reloads). Every other menu entry is still a backend page reached through the fallback
 * rewrite (next.config.ts), so it loads as a whole page; add each path here when it is ported.
 */
export const APP_ROUTES: readonly string[] = ["/dashboard", "/projects-list", "/projects/new", "/reports", "/methodology", "/account", "/account/orders", "/account/settings", "/account/activity", "/account/reports"];

/** The account settings page (name and password), reached from the sidebar's foot in every menu. (/account is the
 * customer's overview of their orders.) */
export const ACCOUNT_HREF = "/account/settings";

/** title: the entry's name as a tooltip, for the icon rail (641–1023px) where the name itself is hidden. */
function MenuLink({ href, className, current, title, children }: { href: string; className: string; current: boolean; title?: string; children: ReactNode }) {
  const props = { className, title, "aria-current": current ? ("page" as const) : undefined };
  return APP_ROUTES.includes(href) ? (
    <Link href={href} {...props}>
      {children}
    </Link>
  ) : (
    <a href={href} {...props}>
      {children}
    </a>
  );
}

/** The signed-in account for the sidebar and the greeting (GET /api/auth/me); null until it loads, or if it fails. */
export function useAccount(fetcher?: typeof fetch): Account | null {
  const [account, setAccount] = useState<Account | null>(null);
  useEffect(() => {
    let live = true;
    apiFetch("/api/auth/me", {}, fetcher)
      .then((body) => live && setAccount(readAccount(body.data)))
      .catch(() => live && setAccount(null));
    return () => {
      live = false;
    };
  }, [fetcher]);
  return account;
}

export interface DashboardShellProps {
  current: string;
  /** The page's name in the top bar's trail. */
  page: string;
  account: Account | null;
  support: string;
  privacyUrl: string;
  /** The page's own buttons, at the right of the top bar. */
  actions?: ReactNode;
  /** Whose menu: a client's workspace (the default) or a customer's orders. */
  menu?: "client" | "customer";
  children: ReactNode;
}

export function DashboardShell({ current, page, account, support, privacyUrl, actions, menu = "client", children }: DashboardShellProps) {
  const nav = menu === "customer" ? CUSTOMER_NAV : NAV;
  const home = menu === "customer" ? "/account" : "/dashboard";
  const [open, setOpen] = useState(false);

  // Escape closes the slide-in menu on small screens.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={open ? "dash is-menu-open" : "dash"}>
      <SkipLink>Skip to the page</SkipLink>

      <aside className="dash-side" id="dash-menu" aria-label="Menu">
        <Link className="dash-logo" href={home} aria-label="Feasibility.Earth, overview">
          <Mark />
          <span className="dash-wordmark">
            feasibility<span>.earth</span>
          </span>
        </Link>

        <div className="dash-account" title={account?.name || undefined}>
          <span className="dash-avatar" aria-hidden="true">
            {account?.initials ?? ""}
          </span>
          <span className="dash-account-text">
            <span className="dash-account-name">{account?.name ?? " "}</span>
            <span className="dash-account-role">{account?.role ? `${account.role} account` : " "}</span>
          </span>
        </div>

        <nav className="dash-nav" aria-label="Main">
          {nav.map((group) => (
            <div key={group.label ?? "home"} className="dash-nav-group">
              {group.label && <p className="dash-nav-heading">{group.label}</p>}
              <ul>
                {group.items.map((item) => (
                  <li key={item.href}>
                    <MenuLink className="dash-nav-item" href={item.href} current={item.href === current} title={item.label}>
                      {item.icon}
                      <span>{item.label}</span>
                    </MenuLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="dash-side-foot">
          <MenuLink className="dash-nav-item" href={ACCOUNT_HREF} current={current === ACCOUNT_HREF} title="Your account">
            <IconUser />
            <span>Your account</span>
          </MenuLink>
          <a className="dash-nav-item" href={`mailto:${support}`} title="Help and support">
            <IconHelp />
            <span>Help and support</span>
          </a>
          <SignOut />
          <p className="dash-side-legal">
            © 2026 Green Earth Group NV ·{" "}
            <a href={privacyUrl} target="_blank" rel="noopener">
              Privacy
            </a>
          </p>
        </div>
      </aside>
      <button type="button" className="dash-scrim" aria-hidden="true" tabIndex={-1} onClick={() => setOpen(false)} />

      <div className="dash-main">
        <header className="dash-top">
          <button
            type="button"
            className="dash-menu-btn"
            aria-controls="dash-menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <IconMenu />
            <span className="fe-visually-hidden">Menu</span>
          </button>
          <nav className="dash-trail" aria-label="You are here">
            <ol>
              <li>{account?.name ?? "Your account"}</li>
              <li aria-current="page">{page}</li>
            </ol>
          </nav>
          <div className="dash-top-actions">
            {actions}
            <NotificationBell />
          </div>
        </header>

        <main id="main" className="dash-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}

/** Ends the session on the server (POST /api/auth/logout), then the sign-in page says so. */
function SignOut() {
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Signed out or not, the sign-in page is where to go; a stale cookie is refused by the backend anyway.
    }
    window.location.assign("/login?notice=signed_out");
  }
  return (
    <button type="button" className="dash-nav-item" onClick={signOut} disabled={busy} title="Sign out">
      <IconExit />
      <span>{busy ? "Signing out…" : "Sign out"}</span>
    </button>
  );
}

// ── Icons (decorative: the text beside each names it) ─────────────────────────────────────────────────────────

export function Svg({ children }: { children: ReactNode }) {
  return (
    <svg className="dash-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

function IconGrid() {
  return (
    <Svg>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </Svg>
  );
}
function IconPin() {
  return (
    <Svg>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1113 0C18.5 15.4 12 21 12 21z" />
      <circle cx="12" cy="10" r="2.5" />
    </Svg>
  );
}
function IconBag() {
  return (
    <Svg>
      <path d="M5 8h14l-1 12H6L5 8z" />
      <path d="M9 8V6a3 3 0 016 0v2" />
    </Svg>
  );
}
function IconChart() {
  return (
    <Svg>
      <path d="M4 20V4M4 20h16" />
      <path d="M8 16v-4M12 16V8M16 16v-6" />
    </Svg>
  );
}
function IconBook() {
  return (
    <Svg>
      <path d="M5 4.5h9a3 3 0 013 3V20H8a3 3 0 01-3-3V4.5z" />
      <path d="M5 17a3 3 0 013-3h9" />
    </Svg>
  );
}
function IconUser() {
  return (
    <Svg>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20a7 7 0 0114 0" />
    </Svg>
  );
}
function IconHelp() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17h.01" />
    </Svg>
  );
}
function IconExit() {
  return (
    <Svg>
      <path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4" />
      <path d="M10 8l-4 4 4 4M6 12h10" />
    </Svg>
  );
}
function IconPulse() {
  return (
    <Svg>
      <path d="M3 12h4l2.5-6 5 12 2.5-6h4" />
    </Svg>
  );
}
function IconMenu() {
  return (
    <Svg>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Svg>
  );
}
export function IconPlus() {
  return (
    <Svg>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}
