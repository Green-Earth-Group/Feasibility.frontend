import type { ReactNode } from "react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicHeader, type HeaderCta } from "@/components/layout/PublicHeader";
import { SkipLink } from "@/components/layout/PublicPage";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { ORDER_SHEETS } from "@/lib/stylesheets";

/**
 * The order and account pages' frame (components/fe_head.html, fe_header.html, fe_footer.html) for pages whose hero
 * PublicPage's Hero cannot render (a link in the eyebrow, a lede the method check rewrites): the document title,
 * fonts.css, brand.css and order.css, the skip link, header, the page's own hero, <main id="main"> and the footer.
 */
export function OrderFrame({ title, skip, cta, hero, support, children }: { title: string; skip: string; cta?: HeaderCta; hero: ReactNode; support?: string; children: ReactNode }) {
  return (
    <>
      <title>{title}</title>
      <Stylesheets sheets={ORDER_SHEETS} />
      <SkipLink>{skip}</SkipLink>
      <PublicHeader cta={cta} />
      <section className="fe-hero" aria-labelledby="pageTitle">
        <div className="fe-hero-inner">{hero}</div>
      </section>
      <main id="main" className="fe-main">
        {children}
      </main>
      <PublicFooter support={support} />
    </>
  );
}
