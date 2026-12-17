"use client";

import { useState } from "react";
import { AuthSplit } from "@/components/layout/AuthSplit";
import { buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { apiFetch } from "@/lib/api/client";
import { SITE } from "@/lib/config";

/**
 * GET /staff: where a staff session lands in the client app. This app serves clients and customers; Green Earth staff
 * use the admin app (sign-in refuses a staff password here: feasibility-earth-app signin_guard WRONG_APP). A staff
 * session that reaches a client page anyway (a cookie from the admin pages) is sent here instead of being shown a
 * client's workspace, and may sign out to use a client account.
 */
export function StaffPage({ support, privacyUrl }: { support: string; privacyUrl: string }) {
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
    <AuthSplit
      skipLabel="Skip to the content"
      title="This app is for clients."
      intro="You are signed in with a Green Earth staff account. Staff work in the admin app."
      caption="Follow your orders and download your released reports."
      privacyUrl={privacyUrl}
    >
      <Card className="auth-card">
        <p>
          Staff pages are in the <a href={SITE.adminUrl}>admin app</a>. To use a client account here, sign out first.
        </p>
        <button type="button" className={buttonClassName({ variant: "primary", block: true })} onClick={() => void signOut()} disabled={busy}>
          {busy ? "Signing out…" : "Sign out"}
        </button>
        <p className="auth-footnote">
          Questions? Write to <a href={`mailto:${support}`}>{support}</a>.
        </p>
      </Card>
    </AuthSplit>
  );
}
