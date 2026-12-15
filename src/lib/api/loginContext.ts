import { attr, fetchBackendPage } from "./backendPage";

/**
 * What the backend's own GET /login shows (templates/login.html, src/api/pages.py login_page): whether sign-in links
 * can be sent now (body[data-links], which depends on the mailer, not on a setting of this app) and the spam
 * check's site key, which the template renders only with links on. Read on every request, as the backend decides.
 */
export interface LoginContext {
  linksOn: boolean;
  turnstileSiteKey: string;
}

export function readLoginPage(root: import("node-html-parser").HTMLElement): LoginContext {
  const linksOn = attr(root.querySelector("body"), "data-links") === "1";
  return { linksOn, turnstileSiteKey: linksOn ? attr(root.querySelector("#linkPanel .cf-turnstile"), "data-sitekey") : "" };
}

export async function fetchLoginContext(fetcher: typeof fetch = fetch): Promise<LoginContext> {
  const page = await fetchBackendPage("/login", null, fetcher);
  if (page.status !== 200) throw new Error(`the backend's sign-in page answered ${page.status}`);
  return readLoginPage(page.root);
}
