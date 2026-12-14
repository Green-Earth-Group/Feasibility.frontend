import { Fragment } from "react";
import type { ReactNode } from "react";
import { Stylesheets } from "@/components/layout/Stylesheets";
import type { Identity } from "@/components/workspace/identity";
import { Sidebar } from "@/components/workspace/Sidebar";
import { UserMenu } from "@/components/workspace/UserMenu";
import type { Link } from "./read";

/**
 * The admin order pages' frame (admin_orders.html, admin_order.html, admin_lead.html, admin_reviews.html): their head
 * links fonts.css, project_list.css and order_admin.css, then the sidebar and the topbar; the content is .ao-content
 * straight under .main (no .content wrapper, unlike WorkspaceShell).
 */
export function AdminShell({ identity, path, title, subtitle, documentTitle, children }: {
  identity: Identity;
  path: string;
  title: string;
  subtitle: string;
  documentTitle: string;
  children: ReactNode;
}) {
  return (
    <>
      <title>{documentTitle}</title>
      <Stylesheets sheets={["fonts", "projectList", "orderAdmin", "sidebarInline", "userMenuInline"]} />
      <Sidebar identity={identity} path={path} />
      <div className="main">
        <div className="topbar">
          <div className="topbar-left">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          <div className="topbar-right">
            <UserMenu identity={identity} />
          </div>
        </div>
        <div className="ao-content">{children}</div>
      </div>
    </>
  );
}

/** The links of a row's last cell (the Stripe ones in a new tab). */
export function Links({ links }: { links: Link[] }) {
  return (
    <td className="ao-links">
      {/* The template separates the links with whitespace, which the table's column widths depend on. */}
      {links.map((l, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          {l.external ? <a href={l.href} target="_blank" rel="noopener">{l.label}</a> : <a href={l.href}>{l.label}</a>}
        </Fragment>
      ))}
    </td>
  );
}

/** A cell's text with its detail line (<br /><span class="ao-detail">) when there is one. */
export function WithDetail({ main, detail, className = "ao-detail" }: { main: string; detail: string; className?: string }) {
  return (
    <>
      {main}
      {detail && <><br /><span className={className}>{detail}</span></>}
    </>
  );
}
