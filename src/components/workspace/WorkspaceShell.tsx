import type { ReactNode } from "react";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { WORKSPACE_SHEETS, type StylesheetName } from "@/lib/stylesheets";
import type { Identity } from "./identity";
import { Sidebar } from "./Sidebar";
import { UserMenu } from "./UserMenu";

/** A workspace page: sidebar, the topbar (title, subtitle, actions, account menu) and the content. */
export function WorkspaceShell({
  identity, path, title, subtitle, subtitleId, head, rightClass, actions, base = WORKSPACE_SHEETS, sheets = [], after, children,
}: {
  identity: Identity;
  path: string;
  title: string;
  subtitle: string;
  subtitleId?: string;
  /** In place of the title block (a breadcrumb). */
  head?: ReactNode;
  rightClass?: string;
  actions?: ReactNode;
  /** What the template puts after .main (a modal). */
  after?: ReactNode;
  /** The template's own head sheets (most: fonts, main, sidebar; project_list.html: fonts, project_list). */
  base?: readonly StylesheetName[];
  sheets?: readonly StylesheetName[];
  children: ReactNode;
}) {
  return (
    <>
      <Stylesheets sheets={[...base, ...sheets, "sidebarInline", "userMenuInline"]} />
      <Sidebar identity={identity} path={path} />
      <div className="main">
        <div className="topbar">
          {head ?? (
            <div className="topbar-left">
              <h1>{title}</h1>
              <p id={subtitleId}>{subtitle}</p>
            </div>
          )}
          <div className={rightClass ? `topbar-right ${rightClass}` : "topbar-right"}>
            {actions}
            <UserMenu identity={identity} />
          </div>
        </div>
        <div className="content">{children}</div>
      </div>
      {after}
    </>
  );
}
