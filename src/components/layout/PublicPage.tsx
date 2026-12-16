import type { ReactNode } from "react";
import type { StylesheetName } from "@/lib/stylesheets";
import { BRAND_SHEETS } from "@/lib/stylesheets";
import { PublicFooter } from "./PublicFooter";
import { PublicHeader, type HeaderCta } from "./PublicHeader";
import { Stylesheets } from "./Stylesheets";

/** The skip link every public page starts with (.fe-skip-link). */
export function SkipLink({ to = "main", children }: { to?: string; children: ReactNode }) {
  return (
    <a className="fe-skip-link" href={`#${to}`}>
      {children}
    </a>
  );
}

/** The page title band (.fe-hero): eyebrow, h1 (id pageTitle, which the hero is labelled by) and lede. */
export interface HeroProps {
  eyebrow?: string;
  title: ReactNode;
  lede?: ReactNode;
  /** The h1 can take focus (tabindex -1), for a page that moves focus to its title (reset password). */
  focusableTitle?: boolean;
  /** An id for the lede, and whether it is hidden (the /link page changes both as its state changes). */
  ledeId?: string;
  ledeHidden?: boolean;
  /** An extra class on the lede (/account: .account-who). */
  ledeClassName?: string;
}

export function Hero({ eyebrow = "Feasibility.Earth", title, lede, focusableTitle, ledeId, ledeHidden, ledeClassName }: HeroProps) {
  return (
    <section className="fe-hero" aria-labelledby="pageTitle">
      <div className="fe-hero-inner">
        <p className="fe-eyebrow">{eyebrow}</p>
        <h1 id="pageTitle" tabIndex={focusableTitle ? -1 : undefined}>
          {title}
        </h1>
        {lede && (
          <p className={ledeClassName ? `fe-lede ${ledeClassName}` : "fe-lede"} id={ledeId} hidden={ledeHidden}>
            {lede}
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * The public pages' frame (login, forgot and reset password, link, order pages): their stylesheets, the skip
 * link, header, hero, <main id="main" class="fe-main"> and footer, in the original order.
 */
export interface PublicPageProps {
  /** The page's own sheets, linked after fonts.css and brand.css. */
  sheets?: readonly StylesheetName[];
  skipLabel: string;
  cta?: HeaderCta;
  hero: HeroProps;
  support?: string;
  children: ReactNode;
}

export function PublicPage({ sheets = [], skipLabel, cta, hero, support, children }: PublicPageProps) {
  return (
    <>
      <Stylesheets sheets={[...BRAND_SHEETS, ...sheets]} />
      <SkipLink>{skipLabel}</SkipLink>
      <PublicHeader cta={cta} />
      <Hero {...hero} />
      <main id="main" className="fe-main">
        {children}
      </main>
      <PublicFooter support={support} />
    </>
  );
}
