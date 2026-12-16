import type { ReactNode } from "react";
import type { StylesheetName } from "@/lib/stylesheets";
import { BRAND_SHEETS } from "@/lib/stylesheets";
import { Logo } from "./Brand";
import { SkipLink } from "./PublicPage";
import { Stylesheets } from "./Stylesheets";

/**
 * The sign-in pages' frame (static/css/auth.css): one framed panel on a full-screen backdrop, with no site header
 * or footer. On the left is <main id="main"> with the logo, the page's h1, an intro line, the page's own content,
 * then the copyright and the privacy link. On the right is the picture panel with its contour lines, the logo
 * bands as the seam, and its caption. The picture panel is
 * decoration, so it sits outside <main>; below 900px it is hidden.
 */
export interface AuthSplitProps {
  skipLabel: string;
  title: ReactNode;
  intro?: ReactNode;
  /** The caption's headline on the picture panel. */
  caption: ReactNode;
  privacyUrl: string;
  children: ReactNode;
}

const SHEETS: readonly StylesheetName[] = [...BRAND_SHEETS, "login", "auth"];

export function AuthSplit({ skipLabel, title, intro, caption, privacyUrl, children }: AuthSplitProps) {
  return (
    <>
      <Stylesheets sheets={SHEETS} />
      <SkipLink>{skipLabel}</SkipLink>
      <div className="auth-split">
        <div className="auth-frame">
          <main id="main" className="auth-panel" aria-labelledby="pageTitle">
            <div className="auth-panel-inner">
              <Logo />
              <h1 id="pageTitle">{title}</h1>
              {intro && <p className="auth-intro">{intro}</p>}
              {children}
            </div>
            <p className="auth-legal">
              <span>© 2026 Green Earth Group NV</span>
              <a href={privacyUrl} target="_blank" rel="noopener">
                Privacy Policy
              </a>
            </p>
          </main>
          <aside className="auth-visual" aria-label="About Feasibility.Earth">
            <div className="auth-caption">
              <p className="auth-caption-eyebrow">Feasibility.Earth</p>
              <p className="auth-caption-title">{caption}</p>
              <p className="auth-caption-meta">A Green Earth Group NV platform</p>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
