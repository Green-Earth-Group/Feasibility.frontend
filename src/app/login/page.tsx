import type { Metadata } from "next";
import { headers } from "next/headers";
import { fetchLoginContext } from "@/lib/api/loginContext";
import { LoginPage } from "@/components/pages/LoginPage";
import { SITE, loginNotice } from "@/lib/config";
import { DEFAULT_REDIRECT, signInReturn } from "@/lib/safeRedirect";

export const metadata: Metadata = { title: "Sign in · Feasibility.Earth" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** GET /login: the query, and what the backend's own login page shows (links on, spam check), handed to the page. */
export default async function Login({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const wanted = signInReturn(first(q.next));
  // No fallback: if the backend cannot say whether links are on, the page fails (error.tsx) rather than guess.
  const [login, nonce] = await Promise.all([fetchLoginContext(), headers().then((h) => h.get("x-nonce") ?? undefined)]);
  return (
    <LoginPage
      linksOn={login.linksOn}
      turnstileSiteKey={login.turnstileSiteKey}
      nonce={nonce}
      notice={loginNotice(first(q.notice))}
      linkError={first(q.error) ?? null}
      nextPath={wanted ?? DEFAULT_REDIRECT}
      linkNext={wanted ?? ""}
      support={SITE.support}
      privacyUrl={SITE.privacyUrl}
    />
  );
}
