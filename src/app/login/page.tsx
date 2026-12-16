import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginPage } from "@/components/pages/LoginPage";
import { SITE, loginNotice } from "@/lib/config";
import { DEFAULT_REDIRECT, signInReturn } from "@/lib/safeRedirect";
import { STAFF_PAGE, signedInHome } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in · Feasibility.Earth" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * GET /login: the query and settings the backend's login_page read, handed to the page component. A visitor who is
 * signed in already is sent on, as the backend's page does: to `next` when a sign-in may lead there, else to their
 * own page. Not while the page has something to say (a notice, or an error from an old link).
 */
export default async function Login({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const wanted = signInReturn(first(q.next));
  const notice = loginNotice(first(q.notice));
  const linkError = first(q.error) ?? null;
  if (notice === null && !linkError) {
    const home = await signedInHome((await headers()).get("cookie"));
    // A staff session goes to STAFF_PAGE whatever `next` asks: never into a client page.
    if (home) redirect(home === STAFF_PAGE ? home : (wanted ?? home));
  }
  return (
    <LoginPage
      linksOn={SITE.signInLinks}
      notice={notice}
      linkError={linkError}
      nextPath={wanted ?? DEFAULT_REDIRECT}
      linkNext={wanted ?? ""}
      support={SITE.support}
      privacyUrl={SITE.privacyUrl}
    />
  );
}
