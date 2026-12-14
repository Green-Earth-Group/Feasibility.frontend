import type { ReactNode } from "react";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { WORKSPACE_SHEETS, type StylesheetName } from "@/lib/stylesheets";
import type { Identity } from "./identity";
import { Sidebar } from "./Sidebar";
import { UserMenu } from "./UserMenu";

/** A workspace page: sidebar, the topbar (title, subtitle, actions, account menu) and the content. */
export function WorkspaceShell({
  identity, path, title, subtitle, actions, sheets = [], children,
}: {
  identity: Identity;
  path: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
  sheets?: readonly StylesheetName[];
  children: ReactNode;
}) {
  return (
    <>
      <Stylesheets sheets={[...WORKSPACE_SHEETS, ...sheets, "sidebarInline", "userMenuInline"]} />
      <Sidebar identity={identity} path={path} />
      <div className="main">
        <div className="topbar">
          <div className="topbar-left">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          <div className="topbar-right">
            {actions}
            <UserMenu identity={identity} />
          </div>
        </div>
        <div className="content">{children}</div>
      </div>
    </>
  );
}
