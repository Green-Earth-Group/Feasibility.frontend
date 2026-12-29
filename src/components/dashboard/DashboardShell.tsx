"use client";

import { NEW_STUDY_HREF } from "@/lib/routes";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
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

/**
 * The signed-in account, asked once per page load (GET /api/auth/me) and kept while the visitor moves between pages,
 * so the sidebar's name and role never go blank on the way (FET-88). A sign-in or sign-out loads a whole new page,
 * which starts afresh. A test passes its own fetcher and gets its own request, nothing kept.
 */
let keptAccount: Account | null = null;
let accountRequest: Promise<Account | null> | null = null;

function sharedAccount(): Promise<Account | null> {
  accountRequest ??= apiFetch("/api/auth/me")
    .then((body) => (keptAccount = readAccount(body.data)))
    .catch(() => {
      accountRequest = null;
      return null;
    });
  return accountRequest;
}

/** For tests: forget the kept account. */
export function forgetAccount(): void {
  keptAccount = null;
  accountRequest = null;
}

/** The signed-in account for the sidebar and the greeting; null until it loads, or if it fails. */
export function useAccount(fetcher?: typeof fetch): Account | null {
  const shared = !fetcher;
  const [account, setAccount] = useState<Account | null>(shared ? keptAccount : null);
  useEffect(() => {
    let live = true;
    const request = shared ? sharedAccount() : apiFetch("/api/auth/me", {}, fetcher).then((body) => readAccount(body.data));
    request.then((a) => live && setAccount(a)).catch(() => live && setAccount(null));
    return () => {
      live = false;
    };
  }, [fetcher, shared]);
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

type Menu = "client" | "customer";

const navOf = (menu: Menu) => (menu === "customer" ? CUSTOMER_NAV : NAV);
const homeOf = (menu: Menu) => (menu === "customer" ? "/account" : "/dashboard");

/**
 * The menu entry an address belongs to, before its page says (the first paint of a page in the frame): the entry
 * itself, else the longest entry it sits under (/account/orders/{id} is "Your orders"), else a project's page is
 * "All projects".
 */
export function currentFor(pathname: string, menu: Menu): string {
  const hrefs = [...navOf(menu).flatMap((g) => g.items.map((i) => i.href)), ACCOUNT_HREF];
  if (hrefs.includes(pathname)) return pathname;
  const under = hrefs.filter((h) => h !== "/" && pathname.startsWith(`${h}/`)).sort((a, b) => b.length - a.length);
  if (under[0]) return under[0];
  return pathname.startsWith("/project/") ? "/projects-list" : "";
}

interface Frame {
  open: boolean;
  setOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  /** A page in the frame says which entry is its own and whose menu it is. */
  declare: (pathname: string, current: string, menu: Menu | undefined) => void;
}

const FrameContext = createContext<Frame | null>(null);

/**
 * The frame the signed-in pages share (FET-88): the sidebar and the page area, kept on screen while the visitor moves
 * between pages, so only the page itself changes. A layout renders it once (app/(app)/layout.tsx); each page still
 * renders its own DashboardShell, which in the frame draws just the top bar and the page.
 */
export function DashboardFrame({ menu, support, privacyUrl, children }: { menu: Menu; support: string; privacyUrl: string; children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [declared, setDeclared] = useState<{ pathname: string; current: string; menu: Menu | undefined } | null>(null);
  const own = declared && declared.pathname === pathname ? declared : null;
  const shown: Menu = own?.menu ?? menu;
  const current = own ? own.current : currentFor(pathname, shown);

  // A new page closes the slide-in menu; Escape closes it too.
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const declare = useCallback(
    (p: string, c: string, m: Menu | undefined) =>
      setDeclared((d) => (d && d.pathname === p && d.current === c && d.menu === m ? d : { pathname: p, current: c, menu: m })),
    [],
  );
  const frame = useMemo<Frame>(() => ({ open, setOpen, declare }), [open, declare]);

  return (
    <FrameContext.Provider value={frame}>
      <div className={open ? "dash is-menu-open" : "dash"}>
        <SkipLink>Skip to the page</SkipLink>
        <Sidebar menu={shown} current={current} account={account} support={support} privacyUrl={privacyUrl} />
        <button type="button" className="dash-scrim" aria-hidden="true" tabIndex={-1} onClick={() => setOpen(false)} />
        <div className="dash-main">{children}</div>
      </div>
    </FrameContext.Provider>
  );
}

/**
 * A signed-in page: in the shared frame, its top bar and content; on its own (the order pages, which signed-out
 * visitors see too, and tests), the whole frame around them as before.
 */
export function DashboardShell(props: DashboardShellProps) {
  const frame = useContext(FrameContext);
  return frame ? <FramedPage frame={frame} {...props} /> : <StandaloneShell {...props} />;
}

function FramedPage({ frame, current, page, account, actions, menu, children }: DashboardShellProps & { frame: Frame }) {
  const pathname = usePathname() ?? "";
  const { declare } = frame;
  // Before the browser paints, so the right entry is lit with the page.
  useLayoutEffect(() => declare(pathname, current, menu), [declare, pathname, current, menu]);
  return (
    <>
      <TopBar open={frame.open} onMenu={() => frame.setOpen((v) => !v)} account={account} page={page} actions={actions} />
      <main id="main" className="dash-content" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}

/** Shown in the frame while the next page loads (app/(app)/loading.tsx): the top bar and a quiet placeholder. */
export function PageLoading() {
  const frame = useContext(FrameContext);
  const account = useAccount();
  return (
    <>
      <TopBar open={frame?.open ?? false} onMenu={() => frame?.setOpen((v) => !v)} account={account} page="Loading…" />
      <main id="main" className="dash-content" tabIndex={-1} aria-busy="true">
        <div className="dash-skeleton" role="status">
          <span className="fe-visually-hidden">Loading the page…</span>
          <div className="dash-band is-ghost" />
          <div className="dash-card is-ghost" />
        </div>
      </main>
    </>
  );
}

function StandaloneShell({ current, page, account, support, privacyUrl, actions, menu = "client", children }: DashboardShellProps) {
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
      <Sidebar menu={menu} current={current} account={account} support={support} privacyUrl={privacyUrl} />
      <button type="button" className="dash-scrim" aria-hidden="true" tabIndex={-1} onClick={() => setOpen(false)} />

      <div className="dash-main">
        <TopBar open={open} onMenu={() => setOpen((v) => !v)} account={account} page={page} actions={actions} />
        <main id="main" className="dash-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}

function Sidebar({ menu, current, account, support, privacyUrl }: { menu: Menu; current: string; account: Account | null; support: string; privacyUrl: string }) {
  const nav = navOf(menu);
  const home = homeOf(menu);
  return (
    <aside className="dash-side" id="dash-menu" aria-label="Menu">
      <Link className="dash-logo" href={home} aria-label="Feasibility.Earth, overview">
        <Mark />
        {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing to optimise; the link names it */}
        <img className="dash-wordmark" src="/static/wordmark-on-dark.svg" alt="" />
      </Link>

      <div className="dash-account" title={account?.name || undefined}>
        <span className="dash-avatar" aria-hidden="true">
          {account?.initials ?? ""}
        </span>
        <span className="dash-account-text">
          <span className="dash-account-name">{account?.name ?? " "}</span>
          <span className="dash-account-role">{account?.role ? `${account.role} account` : " "}</span>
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
  );
}

function TopBar({ open, onMenu, account, page, actions }: { open: boolean; onMenu: () => void; account: Account | null; page: string; actions?: ReactNode }) {
  return (
    <header className="dash-top">
      <button type="button" className="dash-menu-btn" aria-controls="dash-menu" aria-expanded={open} onClick={onMenu}>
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
