import type { Metadata } from "next";
import { LoginPage } from "@/components/pages/LoginPage";
import { SITE, loginNotice } from "@/lib/config";
import { DEFAULT_REDIRECT, signInReturn } from "@/lib/safeRedirect";

export const metadata: Metadata = { title: "Sign in · Feasibility.Earth" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** GET /login: the query and settings the backend's login_page read, handed to the page component. */
export default async function Login({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const wanted = signInReturn(first(q.next));
  return (
    <LoginPage
      linksOn={SITE.signInLinks}
      notice={loginNotice(first(q.notice))}
      linkError={first(q.error) ?? null}
      nextPath={wanted ?? DEFAULT_REDIRECT}
      linkNext={wanted ?? ""}
      support={SITE.support}
      privacyUrl={SITE.privacyUrl}
    />
  );
}
