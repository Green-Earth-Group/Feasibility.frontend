"use client";

import type { ReactNode } from "react";
import { Mark } from "@/components/layout/Brand";
import { SkipLink } from "@/components/layout/PublicPage";
import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";

/**
 * The order pages' frame: a signed-in visitor's own console (their menu), or, for anyone else, the console's plain
 * frame with the logo and a way to sign in that comes back to ``back`` (a path on this site).
 */
export interface OrderFrameProps {
  signedIn: boolean;
  menu: "client" | "customer";
  current: string;
  page: string;
  back: string;
  support: string;
  privacyUrl: string;
  fetcher?: typeof fetch;
  children: ReactNode;
}

export function OrderFrame({ signedIn, ...props }: OrderFrameProps) {
  return signedIn ? <SignedInFrame {...props} /> : <PublicFrame {...props} />;
}

function SignedInFrame({ menu, current, page, support, privacyUrl, fetcher, children }: Omit<OrderFrameProps, "signedIn">) {
  const account = useAccount(fetcher);
  return (
    <DashboardShell current={current} page={page} account={account} support={support} privacyUrl={privacyUrl} menu={menu}>
      {children}
    </DashboardShell>
  );
}

function PublicFrame({ back, support, privacyUrl, children }: Omit<OrderFrameProps, "signedIn">) {
  return (
    <div className="dash is-public">
      <SkipLink>Skip to the page</SkipLink>
      <header className="dash-public-top">
        <a className="dash-public-logo" href="https://www.feasibility.earth" aria-label="Feasibility.Earth">
          <Mark />
          <span className="dash-wordmark">
            feasibility<span>.earth</span>
          </span>
        </a>
        <p className="dash-public-signin">
          Already have an account? <a href={`/login?next=${encodeURIComponent(back)}`}>Sign in</a>
        </p>
      </header>
      <main id="main" className="dash-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="dash-public-foot">
        © 2026 Green Earth Group NV ·{" "}
        <a href={privacyUrl} target="_blank" rel="noopener">
          Privacy
        </a>{" "}
        · <a href={`mailto:${support}`}>{support}</a>
      </footer>
    </div>
  );
}
